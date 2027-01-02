'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const {textEvents,eventList,comparison,census}=require('./cues.cjs');
const {measure,statistics}=require('./clearance.cjs');
const settling=require('./check-settling.cjs');
const {u32,str}=require('../../build.cjs');
const archive=require('../../coordination/variant.cjs');
const folder=path.resolve(__dirname,'../../local/coordination');
function negativeTests(){
  const tag=(name,time)=>'Marker name: '+name+'\r\nPosition: '+time+'\r\nType: Generic\r\n\r\n';
  const names=textEvents(tag('Footstep_Run','0 s')+tag('','87 ms')+tag('Example','1 s 9 ms')+tag('Hand','2 s'));
  assert.deepEqual(names.map(m=>m.time),[0,87,1009,2000]);
  assert.deepEqual(names.map(m=>m.name),['footstep_run','','example','hand']);
  assert.throws(()=>textEvents(tag('invalid','1 minute')));
  assert.throws(()=>textEvents(tag('invalid','')));
  const bytes=Buffer.alloc(24);bytes.writeUInt32LE(1);bytes.writeUInt32LE(2,4);
  bytes.writeUInt32LE(10,12);bytes.writeFloatLE(.087,16);bytes.writeUInt32LE(5,20);
  const events=eventList(bytes);
  assert.deepEqual(events,[{id:10,time:0},{id:5,time:87}]);
  assert.equal(comparison(names.slice(0,2),events,events)[0].changed,false);
  const alt=events.with(0,{id:23,time:0});
  const choice=comparison(names.slice(0,2),events,alt);
  assert.equal(choice[0].changed,true);assert.equal(choice[0].id,23);
  assert.equal(comparison(names)[0].id,null);
  assert.throws(()=>comparison(names,events));
  for(let n=0;n<bytes.length;n++)assert.throws(()=>eventList(bytes.subarray(0,n)));
  for(const v of [NaN,Infinity,-1]){
    const copy=Buffer.from(bytes);copy.writeFloatLE(v,16);assert.throws(()=>eventList(copy));
  }
  const bad=Buffer.from(bytes);bad.writeUInt32LE(511,4);assert.throws(()=>eventList(bad));
  // A tiny mathematical hierarchy with a trunk, two limbs and a prop.
  const skeleton=['Hips','Weapon1','Spine','Spine1','Spine2','Neck','Head',
    ...['Left','Right'].flatMap(hand=>['UpLeg','Leg','Foot','ToeBase','Shoulder','Arm','Forearm','ForearmRoll','Hand'].map(b=>hand+b))];
  while(skeleton.length<41)skeleton.push('joint'+skeleton.length);
  const duration=Buffer.alloc(8);duration.writeFloatLE(20);duration.writeFloatLE(.1,4);
  const head=Buffer.concat([duration,u32(41),...skeleton.flatMap((name,i)=>[str(name),u32(i<2?0xffffffff:0)]),u32(3)]);
  const poses=Buffer.alloc(3*41*40);
  for(let f=0;f<3;f++)for(let i=0;i<41;i++){
    const at=(f*41+i)*40;
    poses.writeFloatLE(1,at+24);
    poses.writeFloatLE(i===0?[1,.5,.2][f]:0,at+4);
  }
  const b=Buffer.concat([head,poses,u32(0)]);
  const data=measure(b,90,[{pitch:.85,depth:2,speed:0}]);
  assert.equal(data.land[1],10);
  assert.equal(data.spacing[0].body.min,.85);
  assert.equal(data.spacing[0].musket.min,0);
  assert.throws(()=>measure(b,101,[]));
  // A rotating pelvis and offset shoulders exercise the alternate traversal
  // even in a source-only checkout without the optional private comparison.
  const extended=Buffer.from(head);
  extended.writeFloatLE(.45,4);extended.writeUInt32LE(10,extended.length-4);
  const frames=Buffer.concat(Array(4).fill(poses)).subarray(0,10*41*40);
  for(let f=0;f<10;f++){
    const p=f*41*40,yaw=Math.min(6,f)*.12;
    frames.writeFloatLE(1,4+p);frames.writeFloatLE(f/10,p+8);
    frames.writeFloatLE(Math.sin(yaw),p+16);frames.writeFloatLE(Math.cos(yaw),p+24);
    frames.writeFloatLE(.27,p+40*skeleton.indexOf('LeftArm'));
    frames.writeFloatLE(-.27,p+40*skeleton.indexOf('RightArm'));
  }
  const spun=Buffer.concat([extended,frames,u32(0)]);
  const observed=measure(spun,88,[]).rest;
  assert.deepEqual(settling.verifyClip(spun,88,observed),{frames:10,windows:30,travelChecks:2});
  observed.follow[0].shift+=.1;
  assert.throws(()=>settling.verifyClip(spun,88,observed));
  poses.writeFloatLE(0,24);
  assert.throws(()=>measure(Buffer.concat([head,poses,u32(0)]),90,[]));
  assert.deepEqual(statistics([{stock:{land:[null,100,10]},trial:{land:[5,-25,70]}}]).map(r=>r.closer),[0,1,0]);
}
function validate(result){
  const {summary,missing,focus,issues,pair}=result;
  assert.deepEqual(summary,{slots:577,paths:557,eventPaths:404,labels:2583,events:2570,dual:231,changed:682,
    silent:151,over:6,late:8,moreThanFrame:5});
  assert.equal(focus.length,11);
  const at=key=>focus.filter(r=>r.slots.includes(key));
  assert.deepEqual(at('KNEEL_RELOAD').map(x=>[x.duration,x.details.length]),[[1100,1],[400,0]]);
  assert.deepEqual(at('KNEEL_RELOAD')[0].details.map(t=>[t.name,t.time]),[['musket_ram_long',202]]);
  for(const name of ['FIRE','KNEEL_FIRE']){
    const [shot]=at(name);
    assert.equal(shot.tags.FIRE_TIME,undefined);
    assert.equal(shot.blend,.5);assert.equal(shot.stockBlend,0);
    assert.deepEqual(shot.details.map(t=>t.name),['equipment_rattle']);
  }
  assert.deepEqual(missing.map(r=>[r.slots.join(),r.named,r.mapped]),[['TURN_LEFT_180',0,0],['DEATH_STAND_TRAINED_3',9,9]]);
  const ready=at('COMBAT_READY_TO_RELOAD_1')[0];
  assert.deepEqual(ready.late.map(t=>t.time),[5412,6509,10936]);
  assert.equal(ready.duration,4900);
  assert(issues.every(r=>r.late.every(t=>t.time>r.duration)));
  if(pair){
    settling.validate(pair);
    assert.equal(pair.slots,102);assert.equal(pair.paths,99);
    assert.equal(pair.jobs.length,9);assert.equal(pair.eventCount,48);assert.equal(pair.changed,32);
    for(const j of pair.jobs){
      assert(Number.isFinite(j.impact)&&j.impact>=0&&j.impact<j.landing);
      assert.equal(j.stock.spacing.length,6);assert.equal(j.trial.spacing.length,6);
      for(const obs of [j.stock,j.trial]){
        assert(Math.abs(obs.nearest.ms-j.landing)<=25);
        assert(obs.spacing.every(r=>r.body.min>=0&&r.musket.min>=0));
      }
    }
  }
}
function verifyPacks(){
  const dir=path.resolve(folder,'../animation/line-transitions');
  const f=path.join(dir,'manifest.json');
  if(!fs.existsSync(f))return null;
  const m=JSON.parse(fs.readFileSync(f,'utf8'));
  assert.equal(m.trials.length,9);
  const reference=mode=>{
    const file='Svea_OsterMotion_'+mode+'_TEST.pack';
    const r=m.trials.find(t=>t.file===file);
    const b=archive.read(path.join(dir,file));
    assert.equal(archive.digest(b),r.sha256);
    return b;
  };
  const before=reference('Control');
  const changed=['animations\\battleconfiguration\\svea_ost_motion_fragment.txt'];
  for(const mode of ['FireBlend','ReloadBlend','KneelLong','KneelShort','MatchedLong','MatchedShort']){
    assert.deepEqual(archive.diff(before,reference(mode)),{changed,added:[],removed:[]});
  }
  return m.trials.length;
}
function write(data){
  fs.mkdirSync(folder,{recursive:true});
  const source=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
  const tokens={data:JSON.stringify(data).replaceAll('<','\\u003c'),view:source('cue-view.js'),
    restView:source('settling-view.js'),restStyle:source('settling.css')};
  const html=source('cue-view.html').replace(/\{\{(\w+)\}\}/g,(_,k)=>{assert(Object.hasOwn(tokens,k));return tokens[k];});
  for(const [name,text] of [['musket.html',html],['musket.json',JSON.stringify(data,null,2)+'\n']]){
    const temp=path.join(folder,randomUUID()+'.tmp');
    fs.writeFileSync(temp,text,{flag:'wx'});
    fs.renameSync(temp,path.join(folder,name));
  }
}
function check(){
  negativeTests();
  const cases=settling.test();
  const reviews=[];
  const result=census((bytes,cue,...args)=>{
    const observed=measure(bytes,cue,...args);
    reviews.push(settling.verifyClip(bytes,cue,observed.rest));
    return observed;
  });
  validate(result);
  result.motionPacks=verifyPacks();
  result.reel=!!result.pair&&fs.existsSync(path.join(folder,'../animation/casualties/Review.html'));
  console.log('577 references, 557 distinct clips, 2,570 timed events across 404 paths. Eight markers after six nominal clip ends.');
  console.log('The 4.90 s reload preparation has three later cues. Kneeling ram motions last 1.10 s and 0.40 s. Runtime selection unverified.');
  console.log(cases+' synthetic settling windows and private preview integrity checks passed.');
  if(result.pair){
    const {rest,reel}=result.pair;
    assert.equal(reviews.length,result.pair.jobs.length*2);
    const total=key=>reviews.reduce((n,r)=>n+r[key],0);
    console.log('Matrix cross-check • '+total('frames')+' clip samples, '+total('windows')+
      ' timing bands and '+total('travelChecks')+' movement windows.');
    console.log('Sustained pose • '+rest.trial.length+' of nine slots closer to the cue in Trial across six settings. '+
      (reel?reel.count+' illustrated coordinates checked.':'No matching private illustration.'));
    const stats=result.pair.stats[1];
    console.log('Two private land rows, 102 death slots, nine altered performances, 48 patch events. Median absolute cue gap at the middle threshold '+
      stats.stock+' ms to '+stats.trial+' ms. Sensitivity values in the local report.');
  }else console.log('Optional private casualty assets absent. Skipped their measurements.');
  return result;
}
module.exports={check,validate};
if(require.main===module)write(check());
