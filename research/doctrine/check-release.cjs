// Run the same controlled formations as the alignment study. Reuse the three
// existing simulations and evaluate the new rule on each identical input.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const alignment=require('./check-alignment.cjs');
const R=require('./release.js');
const file=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replace(/\r/g,'');

function exercise(M,key){
  assert(R.keys.includes(key));
  const spec=M.scenes[key==='cancel'?'surprise':key];
  const {s,id}=M.parameters(spec);
  if(key==='cancel')s.morale=80;
  return {s,id,start:key==='cancel'?22:spec.at,early:key==='surprise'?5:0};
}
function audit(D,current,next){
  const {s,men,crouch,decisions,volleys,frames,fired}=next;
  assert.equal(next.rule,'fileSingle');
  assert.equal(current.volleys[0]?.at,volleys[0]?.at);
  assert.equal(current.frames.length,frames.length);
  for(let t=0;t<frames.length;t++)assert.equal(frames[t].due,current.frames[t].due);
  const seen=new Set();
  for(const e of volleys)for(const id of e.ids){
    assert(!seen.has(id));
    seen.add(id);
    const m=men[id],t=e.at;
    assert.equal(fired[id],t);
    assert(m.formed<=t&&m.loaded<=t&&m.aim<=t);
    assert(D.eta(s,t)>D.BRACE);
    assert(!D.blocker(men,m,crouch,t));
    assert.equal(D.inspect(next,t,id).state,'flash');
  }
  assert.equal(seen.size,next.count);
  fired.forEach((t,i)=>{
    if(current.fired[i]!==null)assert(t!==null&&t<=current.fired[i]);
    assert.equal(seen.has(i),t!==null);
  });
  const permit=decisions.filter(e=>e.kind==='permit'),cancel=decisions.filter(e=>e.kind==='cancel');
  const lone=volleys.filter(e=>e.trigger==='single');
  assert(permit.length<=1);
  assert.equal(permit.length,cancel.length+lone.length);
  if(!permit.length){
    assert.deepEqual(fired,current.fired);
    return {permit:0,cancel:0,single:0};
  }
  const {id,at,issued,until,mode}=permit[0],m=men[id];
  assert(s.order==='auto'&&s.rank&&s.volley&&s.kneel&&mode==='rank');
  assert.equal(at,issued);assert.equal(until,issued+3);
  assert.equal(D.eta(s,at),Infinity);
  assert.equal(m.rank,2);
  assert(m.formed>0&&m.formed<=at&&m.loaded<=at&&m.aim>at);
  assert.equal(D.inspect(next,at,id).state,'aim');
  assert(!D.blocker(men,m,crouch,at));
  assert(men.some(r=>r.rank===3&&r.aim<=at&&D.blocker(men,r,crouch,at)?.id===id));
  const signal=volleys.find(e=>e.at===at&&e.rank===2);
  assert(signal&&signal.ids.length>0&&!signal.ids.includes(id));
  if(lone.length){
    const shot=lone[0],t=shot.at;
    assert.equal(shot.issued,issued);
    assert(t>at&&t<=until&&t===m.aim);
    assert.equal(shot.ids.length,1);assert.equal(shot.ids[0],id);
    assert.equal(D.eta(s,t),Infinity);
    assert.equal(crouch[id],t+6);
    assert.equal(frames[t].due,frames[t-1].due);
  }else{
    const stop=cancel[0];
    assert.equal(stop.id,id);assert.equal(stop.at,D.TURN);
    assert.equal(s.target,'turn');assert(m.aim>=stop.at);
    assert.deepEqual(fired,current.fired);
  }
  return {permit:1,cancel:cancel.length,single:lone.length};
}

const delta=()=>({better:0,worse:0,net:0});
function compare(d,n){
  if(n>0)d.better++;
  if(n<0)d.worse++;
  d.net+=n;
}
function counts(){
  return {n:0,permit:0,single:0,cancel:0,cuts:Array.from({length:11},()=>({pause:delta(),one:delta(),direct:{...delta(),won:0,lost:0,least:0,most:0}}))};
}
function evaluate(D,s,arrival,current,pause,bank){
  const next=D.simulate(s,'fileSingle',arrival),row=bank[s.target];
  const sampled=audit(D,current,next);
  row.n++;
  for(const key in sampled)row[key]+=sampled[key];
  for(let early=0;early<=(next.impact===null?0:10);early++){
    const total=r=>D.margin(r,early)?.count??r.count;
    const base=total(current),sample=row.cuts[early],c=total(pause),d=total(next);
    compare(sample.pause,c-base);
    compare(sample.one,d-base);
    // The two margins against B do not tell us how often D actually beat C.
    const direct=sample.direct;
    compare(direct,d-c);
    direct.won+=Math.max(0,d-c);
    direct.lost+=Math.max(0,c-d);
    direct.most=Math.max(direct.most,d-c);
    direct.least=Math.min(direct.least,d-c);
  }
}
function validate(bank){
  const {foot,horse,turn}=bank;
  for(const row of [foot,horse]){
    assert.deepEqual([row.n,row.permit,row.single,row.cancel],[360,120,120,0]);
    assert.deepEqual(row.cuts[0].one,{better:120,worse:0,net:240});
    row.cuts.length=1;
  }
  assert.deepEqual([turn.n,turn.permit,turn.single,turn.cancel],[2160,288,216,72]);
  assert.deepEqual(turn.cuts[0].one,{better:216,worse:0,net:312});
  assert.deepEqual(turn.cuts[5].one,{better:200,worse:0,net:296});
  assert.deepEqual(turn.cuts[5].pause,{better:232,worse:40,net:-100});
  assert(turn.cuts.every(row=>row.one.worse===0));
  assert.deepEqual(turn.cuts[5].direct,{better:40,worse:32,net:396,won:444,lost:48,least:-2,most:12});
  assert.deepEqual(turn.cuts.map(s=>s.direct.net),[-64,-64,-64,-64,220,396,364,256,88,232,-56]);
}
function negatives(D,M){
  const {s,id,start:at}=exercise(M,'file');
  for(const change of [{order:'rank'},{order:'hold'},{order:'volley'},{kneel:false},
    {stagger:true},{rank:false},{volley:false},{target:'charge',travel:10},{target:'rush',travel:9}]){
    const p={...s,...change};
    const a=D.simulate(p,'responsive',{id,at}),b=D.simulate(p,'fileSingle',{id,at});
    assert.equal(audit(D,a,b).permit,0);
    assert.deepEqual(a.decisions,b.decisions);
  }
  assert.throws(()=>R.read({},-1,5));assert.throws(()=>R.read({},1,11));
  assert.throws(()=>R.read({impact:null},1,1));
}
function sweep(D,M,key){
  const {s,id,start,early}=exercise(M,key);
  const base=D.simulate(s);
  const scene={id,start,early,loads:base.men.map(m=>m.loaded),cut:base.impact===null?base.end+1:base.impact-D.BRACE,
    impact:base.impact,aim:base.command.aim+id%3,rows:[]};
  for(let at=0;at<=80;at++){
    const runs=R.rules.map(rule=>D.simulate(s,rule,{id,at})),one=runs[3];
    audit(D,runs[1],one);
    const tick=k=>one.decisions.find(e=>e.kind===k)?.at??null;
    scene.rows.push({plans:runs.map(r=>r.fired),low:runs.map(r=>r.crouch.map(t=>t<=r.end?t:null)),
      permit:tick('permit'),cancel:tick('cancel'),
      shot:one.volleys.find(e=>e.trigger==='single')?.at??null});
    for(let e=0;e<=(scene.impact===null?0:10);e++){
      const view=R.read(scene,at,e);
      view.panels.forEach((p,i)=>{
        const r=runs[i];
        assert.equal(p.total,D.margin(r,e)?.count??r.count);
        assert.equal(p.total+p.late,r.count);
        assert.equal(p.waves.reduce((a,b)=>a+b[1],0),p.total);
        assert.equal(p.picked,r.fired[id]);
      });
    }
  }
  const grid=R.grid(scene);
  grid.forEach((row,e)=>row.forEach((v,at)=>{
    const n=R.read(scene,at,e).panels.map(p=>p.total);
    assert.deepEqual(v,n.slice(0,3).map(x=>n[3]-x));
  }));
  return scene;
}
// Hold out a separate, reproducible sequence with other men still loading.
// A moving file cannot also be one of the shuffled late loaders in this model.
function mixed(D){
  const bank={turn:counts(),foot:counts(),horse:counts()};
  const crews=[{training:'veteran',morale:100},{training:'veteran',morale:80},{},
    {training:'trained',officers:1,ncos:4,morale:55},{training:'recruit',officers:2,ncos:6,morale:20}];
  let seed=21121,excluded=0;
  function pick(n){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return Math.floor(seed/2**32*n);
  }
  for(let i=0;i<1632;i++){
    const crew=crews[pick(5)],target=['foot','horse','turn','turn'][i%4],id=12+pick(12);
    const s=D.settings({...crew,travel:1+pick(8),target,draw:pick(99),
      forming:1,loading:1+pick(12),stagger:false,kneel:true});
    const st=D.staff(s),at=st.signal+st.cadence-st.aim-id%3+pick(5);
    let current;
    try{current=D.simulate(s,'responsive',{id,at});}
    catch(error){
      if(error.message!=='Arrival overlaps a reload')throw error;
      excluded++;
      continue;
    }
    evaluate(D,s,{id,at},current,D.simulate(s,'fileRisk',{id,at}),bank);
  }
  const {foot,horse,turn}=bank;
  assert.deepEqual([excluded,foot.n,horse.n,turn.n],[283,341,335,673]);
  assert.deepEqual(turn.cuts[5].one,{better:9,worse:0,net:14});
  assert.deepEqual(turn.cuts[5].pause,{better:11,worse:2,net:-2});
  assert.deepEqual(turn.cuts[5].direct,{better:2,worse:3,net:16,won:21,lost:5,least:-2,most:11});
  for(const row of [foot,horse,turn])assert(row.cuts.every(c=>!c.one.worse));
  foot.cuts.length=horse.cuts.length=1;
  return {excluded,...bank};
}
function makePage(data){
  const parts={data:JSON.stringify(data),library:file('release.js'),program:file('release-view.js'),skin:file('release.css')};
  const used=new Set();
  const page=file('release.html').replace(/\/\*\[(\w+)\]\*\//g,(_,k)=>{
    assert(Object.hasOwn(parts,k)&&!used.has(k));
    used.add(k);
    assert(!/<\/(?:script|style)/i.test(parts[k]));
    return parts[k];
  });
  assert.equal(used.size,Object.keys(parts).length);
  assert.doesNotMatch(page,/<(?:script|img|link|iframe)\b[^>]+(?:src|href)=|\/\*\[\w+\]\*\//i);
  assert(page.includes('default-src \'none\''));
  assert(Buffer.byteLength(page)<1024*1024);
  new vm.Script(parts.library+'\n'+parts.program);
  return page;
}
function check(){
  const bank={foot:counts(),horse:counts(),turn:counts()};
  const {D,M}=alignment.check((...args)=>evaluate(...args,bank));
  validate(bank);negatives(D,M);
  const scenes=Object.fromEntries(R.keys.map(key=>[key,sweep(D,M,key)]));
  const test=(name,expected,e=scenes[name].early)=>{
    const view=R.read(scenes[name],scenes[name].start,e);
    assert.deepEqual(view.panels.map(p=>p.total),expected);
    return view;
  };
  const result=test('surprise',[12,23,12,23]);
  assert.equal(result.line.shot,result.cut);assert.equal(result.panels[3].late,1);
  test('surprise',[12,23,24,24],0);
  assert.equal(test('file',[36,34,36,36]).line.shot,34);
  test('charge',[0,35,35,35]);test('reload',[30,24,24,24]);test('lane',[23,23,23,23]);
  assert.equal(scenes.cancel.rows[22].cancel,30);
  const second=mixed(D);
  for(const series of [bank,second])for(const key of ['turn','foot','horse']){
    const row=series[key];
    for(const {direct,one,pause} of row.cuts){
      assert.equal(direct.net,one.net-pause.net);
      assert.equal(direct.net,direct.won-direct.lost);
      assert(direct.better+direct.worse<=row.n);
    }
  }
  alignment.save(makePage({bank,scenes,mixed:second}),'release.html');
  console.log('Single release • 2160 sudden turns, 288 grants, 216 shots and 72 cancellations. '+
    'With 0.5 s less time, 200 plans gained 296 shots total and none lost shots versus responsive ranks. '+
    'No delayed shots across the 2880 boundary cases and 1349 mixed-load cases. '+
    'Directly versus the rank pause at that cutoff, 40 gains, 32 losses, 2088 ties. Local release.html ready.');
}
if(require.main===module)check();
module.exports={check,exercise,audit,evaluate,counts,sweep,mixed,makePage};
