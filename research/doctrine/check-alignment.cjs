// Offline model and manual-mark checks. Use the same sources as the two
// existing studies and write a single standalone, untracked comparison.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {randomUUID}=require('node:crypto');
const file=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replace(/\r/g,'');
function build(){
  const parts={
    kernel:file('index.html').match(/<script id="doctrine">([\s\S]+?)<\/script>/)[1],
    study:file('alignment.js'),signal:file('../contact/signal.js'),
    program:file('alignment-view.js'),skin:file('alignment.css')
  };
  const used=new Set();
  const page=file('alignment.html').replace(/\/\*\[(\w+)\]\*\//g,(_,k)=>{
    assert(Object.hasOwn(parts,k)&&!used.has(k));
    used.add(k);
    assert(!/<\/(?:script|style)/i.test(parts[k]));
    return parts[k];
  });
  assert.equal(used.size,Object.keys(parts).length);
  assert.doesNotMatch(page,/<(?:script|img|link|iframe)\b[^>]+(?:src|href)=|\/\*\[\w+\]\*\//i);
  assert(page.includes('default-src \'none\''));
  const context=vm.createContext({});
  for(const [,key,code] of page.matchAll(/<script id="(\w+)">([\s\S]+?)<\/script>/g)){
    const script=new vm.Script(code,{filename:key});
    if(key!=='ui')script.runInContext(context);
  }
  const {D,M}=vm.runInContext('({D:Drill,M:Alignment})',context);
  return {D,M,page};
}
function save(page,output='alignment.html'){
  assert(['alignment.html','release.html'].includes(output));
  const root=fs.realpathSync(path.resolve(__dirname,'../..'));
  let dir=root;
  for(const name of ['local','coordination']){
    dir=path.join(dir,name);
    if(!fs.existsSync(dir))fs.mkdirSync(dir);
    assert(fs.lstatSync(dir).isDirectory()&&fs.realpathSync(dir)===dir);
  }
  const dest=path.join(dir,output),previous=fs.lstatSync(dest,{throwIfNoEntry:false});
  if(previous){
    assert(previous.isFile()&&previous.nlink===1&&previous.size<1024*1024);
    if(fs.readFileSync(dest,'utf8')===page)return;
  }
  const tmp=path.join(dir,randomUUID()+'.tmp');
  fs.writeFileSync(tmp,page,{flag:'wx'});
  try{fs.renameSync(tmp,dest);}catch(e){fs.unlinkSync(tmp);throw e;}
  assert.equal(fs.readFileSync(dest,'utf8'),page);
}

const plain=v=>JSON.parse(JSON.stringify(v));
function verifyModel(D,M){
  const {file,charge,lane,reload}=M.scenes;
  const extra=[
    {...file,order:'hold'},{...file,order:'rank'},{...file,order:'volley'},
    {...file,rank:3},{...file,files:'straight'},{...file,files:'offset'},
    {...file,loading:8},{...file,target:'horse'},{...file,target:'turn',travel:1},
    {...file,target:'rush'},{...file,target:'charge',travel:1},{...lane,travel:8}
  ];
  const presets=Object.values(M.scenes);
  let rows=0,waits=0,shots=0,added=0;
  const picked=[];
  for(const p of [...presets,...extra]){
    const plan=M.sweep(p);
    if(presets.includes(p))picked.push(plan);
    const {id,s}=M.parameters(p);
    assert.equal(plan.rows.length,81);
    const start=plan.rows[0][0];
    assert.deepEqual(D.simulate({...s,forming:0},'formed').fired,start.fired);
    const base=D.simulate({...s,forming:0});
    const view=n=>n<plan.cut?n:null;
    const loads=base.men.map(m=>view(m.loaded));
    const arrives=base.men.map(m=>view(m.formed));
    assert.equal(base.men.filter(m=>m.loaded>0).length,s.loading);
    assert.equal(base.men[id].loaded,0);
    assert.equal(base.men[id].file,6);
    assert.equal(base.men[id].rank,p.rank);
    assert.equal(plan.losses,0);
    for(const [at,line] of plan.rows.entries()){
      rows++;
      const [a,b,c,d]=line;
      assert.equal(a,start);
      if(!at)for(const r of line)assert.deepEqual(r,start);
      assert.equal(plan.breaks.includes(at),!at||line.some((r,j)=>r.count!==plan.rows[at-1][j].count));
      assert.equal(b.before,0);
      assert.equal(c.first,d.first);
      assert.deepEqual(b.aim,c.aim);assert.deepEqual(c.aim,d.aim);
      if(!d.held)assert.deepEqual(c,d);
      else{
        assert.equal(s.order,'auto');assert(s.target==='foot'||s.target==='turn'&&p.risk);
        assert.equal(p.rank,2);assert.equal(p.files,'kneel');
        assert(d.held>0&&d.held<=3);
        assert.equal(c.bursts[1][0].at,d.pause);
        assert.equal(d.bursts[1][0].at,d.pause+d.held);
        assert.equal(d.fired[id],d.aim[id]);
        assert.equal(d.low[id],view(d.fired[id]+6));
        assert.equal(c.fired[id+12],null);
        if(s.target==='foot')assert(d.low[id]!==null&&d.fired[id+12]>=d.low[id]);
        assert(d.count>c.count);
        waits++;added+=d.count-c.count;
      }
      for(const r of line){
        assert.deepEqual(r.load,loads);
        const formed=arrives.slice();
        if(r!==a)formed[id]=view(at);
        assert.deepEqual(r.arrival,formed);
        assert.equal(r.lastArrival,view(r===a?0:at));
        assert.equal(r.lastLoad,view(Math.max(...base.men.map(m=>m.loaded))));
        assert.equal(r.count,r.fired.filter(v=>v!==null).length);
        assert.equal(r.before,r.fired.filter(v=>v!==null&&v<(r===a?0:at)).length);
        assert.equal(r.first,r.count?Math.min(...r.fired.filter(v=>v!==null)):null);
        assert.equal(r.count,r.bursts.flat().reduce((sum,g)=>sum+g.count,0));
        shots+=r.count;
        for(const [i,shot] of r.fired.entries()){
          const finish=Math.max(base.men[i].loaded,r===a||i!==id?0:at)+base.command.aim+i%3;
          assert.equal(r.aim[i],view(finish));
          if(r.low[i]!==null){
            assert(s.kneel&&shot!==null&&i<24);
            assert.equal(r.low[i],shot+6);assert(r.low[i]<plan.cut);
          }
          if(shot===null)continue;
          assert(shot>=finish&&shot<plan.cut);
          if(!s.stagger)for(let front=i-12;front>=0;front-=12){
            assert(r.low[front]!==null&&r.low[front]<=shot);
          }
          const group=r.bursts[Math.floor(i/12)].find(b=>b.at===shot);
          assert(group&&group.count===r.fired.filter((n,j)=>n===shot&&Math.floor(i/12)===Math.floor(j/12)).length);
        }
      }
    }
  }
  const [f,g,k,l,sudden]=picked;
  const counts=line=>Array.from(line,r=>r.count);
  assert.deepEqual(counts(f.rows[25]),[36,36,34,36]);
  assert.deepEqual(Array.from(f.rows[25],r=>r.first),[11,25,11,11]);
  assert.deepEqual(Array.from(f.rows[25],r=>r.selected),[32,46,null,34]);
  assert.deepEqual(plain(f.breaks),[0,24,27]);
  assert.deepEqual(plain(f.rows.flatMap((line,i)=>line[3].held?[[i,line[3].held]]:[])),[[24,1],[25,2],[26,3]]);
  assert.equal(f.rows[25][3].fired[29],55);
  assert.deepEqual(counts(g.rows[33]),[36,35,35,35]);
  assert.deepEqual(counts(g.rows[34]),[36,0,35,35]);
  assert.equal(g.rows[34][1].lastArrival,null);
  assert.equal(g.rows[34][2].before,35);
  assert.equal(k.rows[10][3].selected,32);
  assert.equal(k.rows[10][3].low[5],null);
  assert.deepEqual(counts(l.rows[59]),[27,30,24,24]);
  assert.equal(l.rows[59][1].lastLoad,75);
  assert.equal(l.rows[59][1].before,0);
  assert.equal(l.rows[59][3].before,17);

  assert.deepEqual(counts(sudden.rows[21]),[24,12,23,24]);
  assert.deepEqual(Array.from(sudden.rows[21],r=>r.early),[24,12,23,12]);
  assert.equal(sudden.rows[21][3].fired[17],29);
  for(const bad of [{crew:'experienced'},{risk:1}])assert.throws(()=>M.parameters({...file,...bad}),/Invalid/);

  // The horse stands through tick 29. Plans must match up to the change
  // of course. No remaining pause or second closing pause at tick 30.
  const change=target=>D.simulate({target,training:'veteran',travel:1,forming:1,loading:0,
    stagger:false,kneel:true},'fileRisk',{id:17,at:23});
  const turn=change('turn'),still=change('horse');
  assert.deepEqual(turn.frames.slice(0,30),still.frames.slice(0,30));
  assert.equal(turn.frames[29].phase,'file');
  assert.equal(turn.frames[30].phase,'fire');
  assert.equal(still.frames[30].phase,'file');
  assert.equal(turn.fired[17],null);
  assert.equal(still.fired[17],31);
  for(const patch of [{rank:0},{rank:4},{rank:'2'},{files:'open'},{loading:9},{loading:2.1}])
    assert.throws(()=>M.parameters({...file,...patch}),/Invalid/);
  for(const arrival of [null,{},{id:36,at:0},{id:2,at:-1},{id:-1,at:1},{id:1,at:81},{id:1,at:2.2}])
    assert.throws(()=>D.simulate({forming:1},'responsive',arrival),/Invalid single/);
  assert.throws(()=>D.simulate({forming:0},'file',{id:17,at:2}),/Invalid single/);
  assert.throws(()=>D.simulate({forming:1,loading:8},'file',{id:2,at:3}),/overlaps/);
  assert.equal(rows,1377);
  assert.equal(waits,9);assert.equal(added,15);
  return rows+' matched arrivals, '+shots+' modeled shots across four lines. '+waits+
    ' bounded pauses added '+added+' shots. No changed first discharge between C and D.';
}

// Deliberately place each late musketeer close to the release threshold.
// These are boundary cases, not estimates of their frequency in Empire.
function checkCavalry(D,observe){
  const crews=[{training:'veteran',morale:100},{training:'veteran',morale:80},{},
    {training:'trained',officers:1,ncos:4,morale:55},
    {training:'recruit',officers:2,ncos:6,morale:20}];
  const stats={foot:{},horse:{},turn:{}};
  const count=(row,k)=>{row[k]=(row[k]||0)+1;};
  for(const crew of crews){
    const staff=D.staff(D.settings(crew)),release=staff.signal+staff.cadence;
    for(let id=12;id<24;id++)for(let offset=-1;offset<=4;offset++){
      const at=release-staff.aim-id%3+offset;
      const test=(target,travel)=>{
        const row=stats[target];
        const s={...crew,target,travel,forming:1,loading:0,stagger:false,kneel:true};
        const plan=rule=>D.simulate(s,rule,{id,at});
        const current=plan('responsive'),guarded=plan('file'),open=plan('fileRisk');
        observe?.(D,s,{id,at},current,open);
        count(row,'cases');
        assert.equal(current.volleys[0]?.at,guarded.volleys[0]?.at);
        assert.equal(current.volleys[0]?.at,open.volleys[0]?.at);
        assert.deepEqual(guarded.fired,target==='foot'?open.fired:current.fired);
        assert(open.count>=current.count);
        if(open.count>current.count)count(row,'more');
        if(guarded.count>current.count)count(row,'kept');
        const hold=open.frames.filter(f=>f.phase==='file').length;
        assert(hold<=3);
        if(hold)count(row,'wait');
        if(target==='turn'){
          const early=r=>D.margin(r,5).count;
          assert.equal(early(current),early(guarded));
          if(early(open)<early(current))count(row,'earlyLoss');
          if(early(open)>early(current))count(row,'earlyGain');
          row.earlyBalance=(row.earlyBalance||0)+early(open)-early(current);
        }
      };
      test('foot',5);test('horse',5);
      for(let travel=1;travel<=6;travel++)test('turn',travel);
    }
  }
  assert.deepEqual(stats,{
    foot:{cases:360,more:120,kept:120,wait:120},
    horse:{cases:360,more:120,wait:120},
    turn:{cases:2160,more:264,wait:288,earlyLoss:40,earlyGain:232,earlyBalance:-100}
  });
  return 'Cavalry • 40 of 2160 early turn cases lost shots with the optional pause. The protected rule avoids all 40 and gives up 264 on-time gains.';
}

function fixture(){
  const slot=marks=>({source:'video',mode:'ranks',marks});
  return {schema:1,units:'media milliseconds',mediaPair:'different',
    a:slot({'In range':0,'Fire order':700,'First aim':900,'First flash':1500,'Reload end':4800,'End cycle':5300}),
    b:slot({'In range':500,Halt:700,'Line formed':2150,'Fire order':900,'First aim':1050,
      'First flash':1900,'End cycle':6100})};
}
function verifyNotes(M){
  const doc=fixture(),all=[true,true,true],yes=M.read(doc);
  assert.equal(yes.reason,'');
  const pair=M.compare(yes,50,all);
  assert.equal(pair.clean,true);
  assert.deepEqual(plain(pair.delay),{value:200,lo:0,hi:400,sign:0});
  assert.deepEqual(plain(pair.flash),{value:-250,lo:-350,hi:-150,sign:-1});
  assert.equal(pair.settled.value,1250);
  assert.equal(pair.aim.value,-1100);
  assert.equal(pair.movement.value,1450);
  assert.equal(pair.left.reload.value,3300);assert.equal(pair.right.reload,null);
  assert.equal(M.compare(yes,34,all).delay.sign,1);
  assert.equal(M.compare(yes,125,all).flash.sign,0);
  assert.equal(M.compare(yes,250,all).flash.sign,0);
  for(let i=0;i<3;i++){
    const partial=all.slice();partial[i]=false;
    assert.equal(M.compare(yes,50,partial),null);
  }
  for(const bad of [[],[true,true,1],true,null])assert.equal(M.compare(yes,50,bad),null);
  for(const error of [NaN,-1,0,251,1.5,'20'])assert.throws(()=>M.compare(yes,error,all),/Invalid/);
  // Moving the origin of either clip cannot change the measurements.
  const moved=fixture();
  for(const k of Object.keys(moved.a.marks))moved.a.marks[k]+=12700;
  moved.b.result={events:['ignored']};moved.a.summary={unknown:'ignored'};
  assert.deepEqual(M.compare(M.read(moved),50,all),pair);
  const other=fixture();
  delete other.b.marks['First aim'];
  other.b.marks['Line formed']=1200;
  other.b.marks['First flash']=1400;
  const earlier=M.compare(M.read(other),50,all);
  assert.equal(earlier.flash.sign,1);assert.equal(earlier.delay.sign,-1);assert.equal(earlier.aim,null);
  for(const [key,value] of [['First flash',1000],['End cycle',2000]]){
    const edge=fixture();
    delete edge.b.marks['First aim'];
    edge.b.marks['Line formed']=950;
    edge.b.marks[key]=value;
    const result=M.compare(M.read(edge),50,all);
    assert.equal(result.clean,false);assert.equal(result.delay,null);assert.equal(result.flash,null);
  }
  const invalid=[
    d=>d.schema=2,d=>d.units='seconds',d=>d.mediaPair='unknown',d=>delete d.mediaPair,d=>d.a=null,
    d=>d.b.mode='decks',d=>d.a.source='sample',d=>d.a.example='rally',d=>d.a.marks=null,
    d=>d.b.marks={},d=>delete d.b.marks['Line formed'],d=>delete d.b.marks.Halt,
    d=>delete d.a.marks['In range'],d=>delete d.a.marks['Fire order'],d=>delete d.a.marks['First flash'],
    d=>delete d.b.marks['End cycle'],d=>d.b.marks.Halt=1000,d=>d.a.marks['Line formed']=850,
    d=>d.b.marks['Line formed']=500,d=>d.b.marks['Line formed']=6100,d=>d.b.marks['First aim']=2001,
    d=>d.a.marks['First flash']=699,d=>d.b.marks['First flash']=6100,d=>d.a.marks['Reload end']=1499,
    d=>d.a.marks.Contact=4700,d=>d.a.marks['In range']=701,d=>d.b.marks['In range']=-1,
    d=>d.a.marks['In range']='0',d=>d.b.marks.Halt=2.5,d=>d.b.marks.Unknown=0,
    d=>d.b.marks['End cycle']=86400001
  ];
  for(const edit of invalid){
    const test=fixture();edit(test);
    const rejected=M.read(test);
    assert(rejected.reason,edit.toString());assert.equal(M.compare(rejected,50,all),null);
  }
  return invalid.length;
}
function check(observe){
  const {D,M,page}=build(),result=verifyModel(D,M),rejected=verifyNotes(M);
  console.log(checkCavalry(D,observe));
  save(page);
  console.log('Alignment • '+result+' '+rejected+' invalid movement notes withheld. Local alignment.html ready.');
  return {D,M};
}
if(require.main===module)check();
module.exports={check,build,fixture,save};
