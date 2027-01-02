'use strict';
const assert=require('node:assert/strict');
const {study}=require('./source.cjs'),{report,save}=require('../company/local.cjs');
const {build,recipes,encode,verify}=require('./build.cjs');
const {inspect,trace}=require('./voices.cjs');
const {states,training,oneStep,command,contact,gunnery,timers,rally,sector,gates}=require('./rules.js');
const csv=require('../../coordination/csv.cjs');

function thresholds(tables){
  let steps=0;
  for(const [side,variants] of Object.entries(tables))for(const t of Object.values(variants)){
    const names=side==='land'?states:states.slice(1);
    assert.deepEqual(t.states.map(r=>r.name),names);
    for(const [i,{name,lower,upper}] of t.states.entries()){
      assert.equal(oneStep(t,name,lower).next,name);
      if(i)assert.equal(oneStep(t,name,upper).next,name);
      for(let score=-40;score<=40;score++)for(let mask=0;mask<8;mask++){
        const [holding,impetuous,canBreak]=[1,2,4].map(n=>Boolean(mask&n));
        let change=score<lower?1:i&&score>upper?-1:0;
        if(holding&&i>=names.length-2)change=0;
        if(t.land&&i===1&&change===-1&&!impetuous)change=0;
        if(t.land&&i===5&&change===1&&!canBreak)change=0;
        const out=oneStep(t,name,score,{holding,impetuous,canBreak});
        assert.equal(out.next,names[i+change]??null);
        steps++;
      }
    }
    for(const xp of [0,1,2,3,4,5,6,7,8,9]){
      const clock=timers(t,xp);
      assert.equal(clock.waver,40+xp*5);
      assert.equal(clock.broken,Math.max(t.broken-xp*20,0));
    }
    const distinct=new Set(Array.from({length:10},(_,xp)=>timers({...t,broken:180},xp).broken));
    assert.equal(distinct.size,10);
  }
  const {DME:d,patch2:p}=tables.land,s=tables.sea.DME;
  assert.deepEqual([p.broken,tables.sea.patch2.broken,d.broken,s.broken],[600,600,60,150]);
  assert.deepEqual([0,3,9].map(n=>timers(d,n).broken),[60,0,0]);
  assert.deepEqual([0,3,9].map(n=>timers(s,n).broken),[150,90,0]);
  assert.equal(oneStep(d,'Steady',2).next,'Steady');
  assert.equal(oneStep(d,'Shaken',2).next,'Shaken');
  assert.equal(oneStep(d,'Shaken',3).next,'Shaken');
  assert.equal(oneStep(p,'Shaken',3).next,'Steady');
  assert.equal(oneStep(d,'Broken',-31).next,null);
  assert.equal(oneStep(s,'Eager',31).next,'Eager');
  assert.equal(oneStep(d,'Eager',31).reason,'eligibility');
  assert.equal(oneStep(d,'Wavering',-31,{holding:true}).reason,'counter');
  assert.equal(oneStep(d,'Wavering',-31,{canBreak:false}).reason,'breakCheck');
  assert.throws(()=>oneStep(s,'Impetuous',0));
  assert.throws(()=>oneStep(d,'Steady',NaN));
  assert.throws(()=>timers(s,10));
  return steps;
}

function encounters(data){
  assert.equal(data.rows,794);assert.equal(data.distinct,792);
  assert.deepEqual(data.flags,[242,104]);
  assert.equal(data.roster.filter(r=>r.disciplined).length,10);
  assert.deepEqual(data.grades.map(r=>r.rows),[171,12,70,243,139,158]);
  assert.deepEqual(data.otherLabels,['Routing','Running amok','Shattered','Surrendered']);
  const {DME:d,patch2:p}=data.tables.land,s=data.tables.sea.DME;
  assert.deepEqual([d.horse,p.horse,d.direction,p.direction],[-7,-4,
    {front:0,flank:0,rear:0},{front:0,flank:-3,rear:-6}]);
  const first={mounted:true,square:false,fresh:true,double:false,side:'front'};
  for(const [index,grade] of training.entries()){
    const c=(t,options)=>contact(t,{...first,grade,...options});
    assert.equal(c(d,{}).total,[-4,-4,-2,0,0,0][index]);
    assert.equal(c(d,{fresh:false}).total,[-7,-7,-3,-1,0,0][index]);
    assert.equal(c(d,{fresh:false,square:true}).total,0);
    assert.equal(c(d,{fresh:false,mounted:false}).total,0);
    assert.equal(c(p,{side:'rear'}).total,c(p,{}).total-12);
    assert.equal(c(p,{side:'rear',double:true}).total,c(p,{}).total-18);
    assert.equal(c(p,{square:true,side:'rear'}).total,c(p,{}).total);
    assert.equal(c(p,{side:'flank',fresh:false}).total,c(p,{fresh:false}).total-3);
  }
  for(const width of [1,2,6,20]){
    assert.equal(sector(0,10,width,1,false),'front');
    assert.equal(sector(0,-10,width,1,false),'rear');
    assert.equal(sector(10,0,width,1,false),'flank');
    assert.equal(sector(-10,0,width,1,false),'flank');
    assert.equal(sector(3*width,3,width,1,false),'front');
    assert.equal(sector(3*width,-3,width,1,false),'rear');
    assert.equal(sector(3*width,2,width,1,false),'flank');
    assert.equal(sector(0,-10,width,1,true),'front');
  }
  assert.equal(sector(1,0,8,1,false),'front');
  assert.equal(sector(2,0,8,1,false),'flank');
  for(const {men} of data.roster){
    for(const n of [1,2]){
      const floor=Math.floor(men*(n===1?.25:.5));
      assert.equal(rally(men,floor,n).possible,true);
      assert.equal(rally(men,floor-1,n).possible,false);
    }
    assert.equal(rally(men,men,3).possible,false);
  }
  assert.equal(rally(303,75,1).floor,75);
  assert.equal(command(d,'recent',true),-2);
  assert.equal(command(d,'recent',false),-7);
  assert.equal(command(p,'recent',false),-6);
  assert.equal(command(s,'recent',true),-4);
  assert.equal(command(s,'dead',false),-4);
  assert.equal(command(data.tables.sea.patch2,'dead',true),-2);
  assert.deepEqual(gunnery(s,25,100),[-10]);
  assert.deepEqual(gunnery(s,26,100),[-6]);
  assert.deepEqual(gunnery(s,42,70),[-6,0]);
  assert.deepEqual(gunnery(s,43,70),[0]);
  assert.deepEqual(gunnery(s,17,70),[-10]);
  assert.deepEqual(gunnery(s,18,70),[-6]);
  assert.throws(()=>gunnery(s,0,0));
  assert.throws(()=>gunnery(d,10,10));
  assert.throws(()=>contact(d,{...first,grade:'well_tained'}));
}

function readings(){
  const sample=([ms,name])=>({ms,name});
  const events=[[0,'Steady'],[520,'Steady'],[770,null],[1210,'Steady'],[6600,'Steady'],
    [7200,'Broken'],[7720,'Broken'],[8300,'Steady'],[13719,'Steady'],[13720,'Steady']].map(sample);
  // The .NET seconds conversion rounds the 7.720 to 13.720 interval
  // below six. The tick candidate accepts the last read at exactly six.
  assert.deepEqual(gates(events),[events[1],events[6]]);
  const after={ms:13721,name:'Steady'};
  assert.deepEqual(gates([...events,after]),[events[1],events[6],after]);
  assert.deepEqual(trace(6).map(r=>r.ms),[520,6760,13000,19240]);
  assert.deepEqual(trace(14).map(r=>r.name),states);
  assert.equal(trace(1).length,0);
  assert.throws(()=>gates(events.reverse()));
  assert.throws(()=>gates([{ms:1,name:'Routing'}]));
  assert.deepEqual(csv(Buffer.from('a,b,c\n1,"two, too","""quote"""'),'sample',1),
    [{a:'1',b:'two, too',c:'"quote"'}]);
  assert.throws(()=>csv(Buffer.from('a,b\n1,"unfinished'),'sample',1));
  assert.throws(()=>csv(Buffer.from('a,a\n1,2'),'sample',1));
}
function trials(){
  const plans=recipes();
  assert.equal(plans.length,12);
  for(const plan of plans){
    const b=encode(plan),bad=Buffer.from(b);
    bad[bad.length-1]^=1;
    assert.throws(()=>verify(bad,plan));
    assert.throws(()=>verify(b.subarray(0,b.length-1),plan));
    const wrong=plans.find(p=>p.name===plan.name&&p.suffix!==plan.suffix);
    assert.throws(()=>verify(b,wrong));
  }
  return build();
}
const data=study();
const steps=thresholds(data.tables);
encounters(data);
readings();
const voices=inspect(data.tables);
const manifest=trials();
require('./check-calls.cjs').publish(voices,save);
report('morale',{...data,steps,voices,version:manifest.version});
console.log(steps+' visits to the ordinary state tables checked. 12 line regiments, six training levels and two ship gun thresholds.');
console.log('Verified '+manifest.packs.length+' uninstalled local comparisons in '+manifest.version+
  '. One unrecognized training key in '+data.rows+' land rows.');
if(voices)console.log('Verified '+Object.keys(voices.frames).length+' observer slots for '+voices.armies.length+
  ' armies. '+voices.over+' exceed the six-second gap. '+(voices.ocr?'Silent OCR evidence included.':'OCR probe optional.'));
else console.log('Optional private voice library absent. Core study complete.');
