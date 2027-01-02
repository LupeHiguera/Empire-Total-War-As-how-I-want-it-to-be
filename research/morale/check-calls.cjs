'use strict';
// Test the local timing model with synthetic English strings and timestamps.
// Optional source verification executes no game, observer UI or audio player.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const {states,gateTrace,gates}=require('./rules.js');
const api=require('./calls.js');
const {cases,inputs,analyze,plans,decode,read,edit}=api;
const file=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replace(/\r/g,'');
const format=plan=>plan.calls.map(c=>c.name+' '+c.ms).join(', ');
const fixture=(ms,key)=>({ms,kind:inputs[key].kind||'read',text:inputs[key].text||''});
const label=(ms,text)=>({ms,kind:'read',text});

function boundaries(){
  // The companion uses .NET Framework TimeSpan.TotalSeconds. Compare
  // complete decisions including the next read after the exact boundary.
  const marks=[];
  for(let start=520;start<10520;start++){
    const rows=[-520,0,5479,5999,6000,6001].map(d=>({ms:start+d,name:d<=0?'Steady':'Shaken'}));
    const old=gateTrace(rows),timed=gateTrace(rows,api.limit);
    for(const v of [old,timed]){
      assert.equal(v[1].reason,'call');assert.equal(v[3].reason,'cooldown');
      assert.equal(v.filter(r=>r.reason==='call').length,2);
    }
    const exact=old[4].reason==='call';
    assert.equal(timed[4].reason,'call');
    if(!exact){
      assert.equal(old[4].reason,'rounded');
      assert.equal(old[5].reason,'call');
    }
    marks.push(exact?'1':'0');
  }
  assert.equal(marks.filter(m=>m==='0').length,2942);
  return marks.join('');
}

function suite(){
  const lines=[],expected=[];
  let traces=0;
  function run(rows){
    traces++;
    // A reset between examples clears both last and pending labels.
    const events=[fixture(0,'reset'),...rows];
    const labels=events.map(r=>decode(r.ms,r.kind,r.text));
    const checks=plans(labels);
    for(const [i,e] of events.entries()){
      assert(!/[\t|\r]/.test(e.text));
      lines.push([e.ms,e.kind,e.text.replaceAll('\n','|')].join('\t'));
      const bits=checks.reduce((mask,p,k)=>mask|(p.rows[i].reason==='call'?1<<k:0),0);
      expected.push([states.indexOf(labels[i].raw),states.indexOf(labels[i].filtered),bits].join(','));
    }
    for(const p of checks)p.rows.shift();
    return checks;
  }
  for(const [key,c] of Object.entries(cases)){
    const test=run(c.steps.map(([ms,name])=>fixture(ms,name)));
    assert.deepEqual(test,analyze(c.steps).variants,key);
  }
  const scene=key=>analyze(cases[key].steps).variants;
  assert.deepEqual(scene('gap').map(format),['Steady 1560','Steady 1560','Broken 2600','Broken 2600']);
  assert.deepEqual(scene('mixed').map(format),['Steady 520','Wavering 1560','Steady 520','Wavering 1560']);
  assert.deepEqual(scene('both').map(format),['Steady 1560','Steady 1560','Shaken 2600','Wavering 3640']);
  assert.equal(scene('boundary')[0].rows[3].reason,'rounded');
  assert.equal(scene('boundary')[2].calls[1].ms,8040);
  for(const v of scene('decline')){
    assert.equal(format(v),'Steady 520, Wavering 6760');
    assert.equal(v.rows[12].reason,'cooldown');assert.equal(v.rows[13].count,6);
  }
  for(const v of scene('focus')){
    assert.equal(format(v),'Steady 520, Steady 8780');
    assert.equal(v.rows[4].reason,'repeat');
  }
  const accepted=api.ages.map(()=>0);
  let ambiguous=0,mixed=0;
  for(const s of states){
    for(const text of [s,'Unit morale – '+s+'!',s.toUpperCase(),s+'\n'+s,'  Morale: '+s+'.  ']){
      assert.deepEqual(read(text),{raw:s,filtered:s});
      assert(run([label(0,text),label(520,text)]).every(p=>p.calls.length===1));
    }
    for(const text of ['Morale is '+s,'Not '+s,s+' infantry',s+'?','',...api.other])
      assert(run([label(0,text),label(520,text)]).every(p=>!p.calls.length));
    for(const other of states.filter(n=>n!==s)){
      const text=s+'\n'+other;
      assert(run([label(0,text),label(520,text)]).every(p=>!p.calls.length));ambiguous++;
      const transition=run([label(0,s),label(520,s),label(5998,other),label(6519,other),label(6521,other)]);
      for(const p of transition)assert.deepEqual(p.calls,[{ms:520,name:s},{ms:6521,name:other}]);
      for(const kind of ['outside','blank','conflict','reset']){
        const series=run([label(0,s),fixture(520,kind),label(1040,s),label(1560,other),label(2080,other)]);
        for(const p of series)assert.deepEqual(p.calls,[{ms:2080,name:other}]);
      }
    }
    for(const other of api.other)for(const text of [s+'\n'+other,'Morale: '+other+'!\n'+s]){
      const result=run([label(0,text),label(520,text)]);
      assert.deepEqual(result.map(p=>p.calls.length),[1,0,1,0]);mixed++;
    }
    for(let n=1;n<=6;n++){
      const rows=Array.from({length:n+1},(_,i)=>i===0||i===n?label(i*520,s):fixture(i*520,'skip'));
      const result=run(rows);
      assert.equal(result[0].calls.length,1);
      assert.equal(result[2].calls.length,Number(n<=2));
      for(const [i,ms] of api.ages.entries()){
        const steps=rows.map(r=>[r.ms,r.kind==='skip'?'skip':s]);
        accepted[i]+=analyze(steps,ms).variants[2].calls.length;
      }
    }
    for(const gap of [0,519,520,1040,1041,1300,1301,6001]){
      const v=run([label(0,s),label(gap,s)]);
      assert.equal(v[0].calls.length,1);
      assert.equal(v[2].calls.length,Number(gap>0&&gap<=api.limit));
    }
  }
  assert.deepEqual(accepted,[7,14,14,21,28]);
  assert.equal(scene('jitter')[2].calls[0].ms,1140);
  assert.equal(analyze(cases.jitter.steps,1040).variants[2].calls[0].ms,2180);
  const latency=[];
  // Vary the two completion times independently. No actual OCR is run.
  for(const step of [40,80]){
    const grid=api.ages.map(()=>[0,0,0]);
    for(const s of states)for(let n=1;n<=3;n++)for(let a=0;a<7;a++)for(let b=0;b<7;b++){
      const start=20+a*step,end=520*n+20+b*step;
      const rows=[label(start,s)];
      for(let i=1;i<n;i++)rows.push(fixture(520*i,'skip'));
      rows.push(label(end,s));
      const variants=run(rows);
      assert.equal(variants[0].calls.length,1);
      assert.equal(variants[2].calls.length,Number(end-start<=api.limit));
      if(step===40)assert.equal(variants[2].calls.length,Number(n<=2));
      // The same 49 timing combinations repeat for each label.
      if(s!==states[0])continue;
      for(const [j,max] of api.ages.entries()){
        const marks=rows.map(r=>[r.ms,r.kind==='skip'?'skip':s]);
        grid[j][n-1]+=analyze(marks,max).variants[2].calls.length;
      }
    }
    latency.push(grid);
  }
  assert.deepEqual(latency,[
    [[28,0,0],[49,28,0],[49,49,0],[49,49,28],[49,49,49]],
    [[28,0,0],[49,28,0],[49,43,6],[49,49,28],[49,49,49]]
  ]);
  assert.deepEqual(api.intervals(),{accepted,latency});
  assert.equal(ambiguous,42);assert.equal(mixed,56);

  // Exercise missing frames, false friends, focus changes and switches
  // in longer mixed sequences. None of these are observed game timings.
  let seed=476;
  const pick=n=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return Math.floor(seed/2**32*n);};
  const choices=Object.keys(inputs);
  for(let j=0;j<512;j++){
    let ms=0,key=states[pick(7)];
    const rows=Array.from({length:16},()=>{
      ms+=[1,519,520,521,1040,1041,1300,1301,1560,5999,6000,6001][pick(10)];
      if(pick(4)<3)key=choices[pick(choices.length)];
      return fixture(ms,key);
    });
    for(const [i,p] of run(rows).entries()){
      let heard=null,when=null;
      for(const r of p.rows){
        if(r.reason==='reset'){heard=null;when=null;}
        if(r.reason!=='call')continue;
        assert(r.count>=2&&r.name!==null&&r.name!==heard);
        assert(when===null||r.ms-when>=6000);
        if(i>=2)assert(r.age>0&&r.age<=api.limit);
        heard=r.name;when=r.ms;
      }
    }
  }
  // Keep the earlier morale notebook example as an independent regression.
  const oldExample=run([[0,'Steady'],[520,'Steady'],[770,''],[1210,'Steady'],[6600,'Steady'],
    [7200,'Broken'],[7720,'Broken'],[8300,'Steady'],[13719,'Steady'],[13720,'Steady'],[13721,'Steady']]
    .map(([ms,name])=>label(ms,name)));
  assert.equal(oldExample[0].rows[9].reason,'rounded');
  assert.equal(oldExample[0].calls.at(-1).ms,13721);
  assert.equal(oldExample[2].calls.at(-1).ms,13720);
  const base=cases.gap.steps;
  assert.deepEqual(edit(base,1,'set','Steady',24)[2],[544,'skip']);
  assert.deepEqual(edit(edit(base,1,'add'),2,'remove'),base);
  assert.equal(base[1][0],520);
  for(const rows of [[],[[1,'unknown']],[[0,'constructor']],[[0,'Steady'],[0,'Steady']],
    [[-1,'Steady']],[[.1,'Steady']],[[12001,'Steady']],[[0,'skip','extra']]])
    assert.throws(()=>analyze(rows));
  for(const action of [()=>edit(base,-1,'set','skip',20),()=>edit(base,1,'other'),
    ()=>edit([[0,'skip']],0,'remove'),()=>edit(Array.from({length:24},(_,i)=>[i,'skip']),0,'add'),
    ()=>analyze(base,0),()=>read('x'.repeat(513)),
    ()=>gateTrace([{ms:1,name:'Steady',kind:'reset'}]),()=>gateTrace([{ms:1,name:null,kind:'disappear'}])])
    assert.throws(action);
  assert.deepEqual(gates([{ms:1520,name:'Steady'},{ms:2040,name:'Steady'},
    {ms:7520,name:'Shaken'},{ms:8040,name:'Shaken'}]),[{ms:2040,name:'Steady'}]);
  return {lines,expected,traces,mixed,ambiguous,accepted,latency,boundary:boundaries()};
}

function compareSource(test){
  assert.equal(process.platform,'win32','The optional companion comparison uses Windows PowerShell.');
  const {spawnSync}=require('node:child_process');
  const exe=path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');
  const r=spawnSync(exe,['-NoProfile','-NonInteractive','-File',path.join(__dirname,'check-calls.ps1')],{
    windowsHide:true,encoding:'utf8',timeout:30000,maxBuffer:1024*1024,input:test.lines.join('\n')+'\n'
  });
  if(r.error)throw r.error;
  assert.equal(r.status,0,r.stderr.slice(0,1400));
  const [edge,...values]=r.stdout.trimEnd().split(/\r?\n/);
  assert.equal(edge.length,test.boundary.length);
  for(let i=0;i<edge.length;i++)assert.equal(edge[i],test.boundary[i],'Boundary '+(520+i));
  assert.equal(values.length,test.expected.length);
  for(const [i,v] of values.entries())assert.equal(v,test.expected[i],'Detector or timing mismatch at fixture row '+i);
}

function check(source=false){
  require('./read-pairs.cjs').test();
  require('./check-conflicts.cjs').test();
  const test=suite();
  if(source)compareSource(test);
  const held=test.boundary.replaceAll('1','').length;
  const summary={source,held,traces:test.traces,rows:test.lines.length,mixed:test.mixed,
    ambiguous:test.ambiguous,accepted:test.accepted,latency:test.latency,phases:test.boundary.length};
  console.log('Company calls • '+summary.traces+' traces, '+summary.rows+' fixture rows including resets, four policies. '+
    (source?'Matched pinned C# methods and both candidates.':'Portable rules only.')+
    ' '+held+' of '+summary.phases+' exact six-second changes deferred by clock rounding.');
  return summary;
}

function publish(voices,save){
  const result=check(!!voices&&process.platform==='win32');
  let lengths=null;
  if(voices){
    assert(voices.armies.some(([army,bank])=>army==='Sweden'&&bank==='sw'));
    assert.equal(voices.roles[1],'Line infantry');
    lengths=states.map((_,i)=>{
      const frames=voices.frames['sw_1_'+(i+1)];
      assert(Number.isSafeInteger(frames)&&frames>0);
      return frames;
    });
  }
  const conflicts=voices?require('./check-conflicts.cjs').cached():null;
  if(conflicts)console.log('Separate context study • 1008 synthetic reads. No listener or capture.');
  const data=JSON.stringify({result,lengths,measurement:voices?.measurement??null,conflicts}).replaceAll('<','\\u003c');
  // The checked-in page opens straight from a downloaded source folder.
  // Replace its local dependencies with inline, verified copies for the desk.
  const parts={rules:file('rules.js'),calls:file('calls.js'),app:file('calls-view.js'),styles:file('calls.css'),data};
  for(const part of Object.values(parts))assert(!/<\/(?:script|style)/i.test(part));
  let page=file('calls.html');
  function replace(from,to){
    assert.equal(page.split(from).length,2,'Unexpected template for '+from);
    page=page.replace(from,()=>to);
  }
  replace("style-src 'self' file: 'unsafe-inline'; script-src 'self' file:",
    "style-src 'unsafe-inline'; script-src 'unsafe-inline'");
  replace('<link rel="stylesheet" href="calls.css">','<style>'+parts.styles+'</style>');
  replace('<a href="README.md">Research notes</a>','<a href="morale.html">Morale study</a>');
  replace('type="application/json">null</script>','type="application/json">'+data+'</script>');
  for(const [id,source,key] of [['rules','rules.js','rules'],['callsCode','calls.js','calls'],['interface','calls-view.js','app']])
    replace('<script id="'+id+'" src="'+source+'"></script>','<script id="'+id+'">'+parts[key]+'</script>');
  assert.doesNotMatch(page,/<(?:script|img|audio|video|iframe|link)\b[^>]+(?:src|href)=|\/\*\[\w+\]\*\//i);
  const context=vm.createContext({});
  for(const name of ['rules','calls','app']){
    const program=new vm.Script(parts[name],{filename:name});
    if(name!=='app')program.runInContext(context);
  }
  const demo=vm.runInContext('companyCalls.analyze(companyCalls.cases.gap.steps).variants',context);
  assert.deepEqual(Array.from(demo,format),['Steady 1560','Steady 1560','Broken 2600','Broken 2600']);
  save('coordination/calls.html',page);
}
if(require.main===module)check(process.argv.includes('--source'));
module.exports={check,publish};
