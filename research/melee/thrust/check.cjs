'use strict';
// Only the generated private comparison and its review page are written.
// Never read a profile, stage a mod, touch a save or open Empire.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const archive=require('../../../coordination/variant.cjs');
const {decode,encode}=require('../../../animation/codec.cjs');
const src=require('../build.cjs');
const {validate}=require('../validate.cjs');
const {author,eased,clearCoat,wideGuard,sub,len,rotate,world,binds}=require('../motion.cjs');
const {inspectEquipment,showcase,itemLayout,endpoint}=require('./gear.cjs');
const {compare,at,arc,shared,verifyRoute}=require('./measure.cjs');
const secondReader=require('../../naval/pack.cjs');
const home=path.resolve(src.home,'thrust');
const data=process.argv[2]||path.join(process.env['ProgramFiles(x86)'],'Steam','steamapps','common','Empire Total War','data');
const files=['A','B','C','D'].map(t=>'Svea_Thrust_'+t+'_TEST.pack');
const motionHash=['7debb1659a239d92cbc424ebcd9d54ceb3fb4aebcb500948bcec095918e6d4ac',
  'd2409fbebf1e849757d38b5cda9c9f5e140aabdcd5ca86b13c308653e7e55a8c',
  '1265a9f38f4ca8a2e2f2516ef9d2a6047a92ce8ca84c31e29e41c17ab321db9d',
  '594a04eca32257d80cfd190361042057f5db767c363fa6051357e98747794915'];

function prepare(){
  const handles=[];
  try{
    const base=src.source(handles);
    const gear=inspectEquipment(data,base,handles);
    const takes=[author(base.spec),eased(base.spec),clearCoat(base.spec),wideGuard(base.spec)].map((motion,i)=>{
      const bytes=encode(base.spec,motion.frames),clip=decode(bytes);
      const sha=archive.digest(bytes);
      assert.equal(sha,motionHash[i]);
      const {metrics}=validate(base.spec,motion,clip);
      const pack=src.trialBytes(base,bytes);
      const inside=archive.unpack(pack);
      src.verify(inside,base,true);
      assert(inside.get(src.motionKey).equals(bytes));
      return {clip,motion,pack,metrics,receipt:{name:files[i],sha256:archive.digest(pack),bytes:pack.length,motion:sha}};
    });
    const [a,b,c,d]=takes;
    // A is byte-for-byte Bayonet 01 Trial. This is not the stock control.
    assert.equal(a.receipt.sha256,'b546358c4f51c4e9576764daf223030de04f172472a644483ee879a650a827f8');
    for(const [left,right] of [[a,b],[b,c],[c,d],[a,d],[a,c],[b,d]]){
      assert.deepEqual(archive.diff(left.pack,right.pack),{changed:[src.motionKey],added:[],removed:[]});
    }
    const exhibition=showcase(gear.clipKey,gear.coats,base,takes);
    const report=compare(base.spec,a,b,gear.blades);
    report.gear=gear.summary;
    report.showcase=exhibition;
    report.receipts=takes.map(t=>t.receipt);
    report.cues=base.audioTiming;
    report.guard=require('./guard.cjs').audit(base.spec,takes,gear);
    report.coat=require('./coat.cjs').audit(takes,gear.coats,at);
    const corrected=require('./measure.cjs').analyze(base.spec,c.clip,c.motion,gear.blades,false);
    report.coat.metrics=corrected.summary;
    for(const [j,p] of corrected.points.entries()){
      assert.deepEqual(p.cue,report.points[j].cue);
      assert.deepEqual(p.distances.slice(200),report.points[j].distances.slice(200));
    }
    const studio=require('./studio.cjs').prepare(takes,gear,report);
    report.studio=studio?.summary||null;
    return {base,gear,takes,report,studio};
  }finally{for(const fd of handles)fs.closeSync(fd);}
}

const near=(a,b,eps=.001)=>assert(Math.abs(a-b)<eps,a+' differs from '+b);
function checkProof({base,gear,takes,report}){
  const [a,b]=takes,{spec}=base;
  const x=report.a.summary,y=report.b.summary;
  assert.deepEqual(report.cues,[716,770,1519,1913]);
  assert.deepEqual(report.changed,[3,4,5,6,7,8,9,10,11,12,13,16,17,18,19,20,21,22,23,24,25]);
  for(const [r,t] of [[x,a],[y,b],[report.coat.metrics,takes[2]],[report.guard.metrics,takes[3]]]){
    near(r.rotation.value,t.metrics.maxAngularStepDegrees);
    near(r.grip.value,r.normalized.value);
    assert(r.elbowAxis>200&&r.armTorso>220);
    assert(t.metrics.maximumGripSolveError<.000001&&t.metrics.minimumReachSlack>.027);
  }
  near(x.rotation.value,35.221);near(y.rotation.value,24.573);
  assert.deepEqual([x.rotation.joint,y.rotation.joint],['RightHand','LeftArm']);
  assert(y.rightPeak.value<24.5&&y.rotation.value<.70*x.rotation.value);
  assert(y.elbowBend.value<.84*x.elbowBend.value&&y.elbowAxis>x.elbowAxis);
  assert(x.grip.value>10.99&&y.grip.value<6&&y.rms<.66*x.rms);
  assert.deepEqual([x.grip.ms,y.grip.ms],[975,625]);
  assert.deepEqual(x.support,y.support);
  assert.equal(report.elbow.ms,450);near(report.elbow.value,69.738);
  for(const track of [report.a.body,report.b.elbow,report.a.grip,report.b.grip,...report.points.map(p=>p.distances)]){
    assert.equal(track.length,801);
    assert(track.flat(2).every(Number.isFinite));
  }
  assert.equal(report.a.body[0].length,27);
  for(const i of [0,14,15,40]){
    const j=i*20;
    assert.deepEqual(report.b.elbow[j],[15,17,20].map(k=>report.a.body[j][k]));
  }
  const {ref}=binds(spec);
  // Independently recover the 730 ms endpoints with a straight chord
  // between stored coordinates, then check the two interpolation methods.
  const p=world(a.clip.rig,a.clip.frames[14]),q=world(a.clip.rig,a.clip.frames[15]);
  const shaft=({p,q},t)=>rotate(q[1],t).map((v,j)=>v+p[1][j]);
  for(const [j,t] of [[1.57,0,0],...gear.blades.map(v=>v.point)].entries()){
    const point=shaft(p,t).map((v,k)=>.4*v+.6*shaft(q,t)[k]);
    const item=report.points[j];
    near(1000*len(sub(point,ref)),item.chord);
    near(item.error,item.chord,.02);
    near(item.error,item.normalized,.001);
    near(item.error,Math.hypot(...item.cue));
    assert.equal(item.distances[292],item.error);
    assert.equal(item.advance.ms,750);
    assert.equal(item.closest.value,item.distances[item.closest.ms/2.5]);
    near(item.error,[10.798,38.793,56.686,127.844][j]);
    near(item.proxy,[0,36.022,63.682,135.277][j]);
  }
  assert.deepEqual(report.points.map(p=>p.closest.ms),[750,770,687.5,877.5]);
  const [now,relative,balanced,plug,ring,socket]=report.fits;
  assert.deepEqual(now.residuals,report.points.slice(1).map(p=>p.error));
  for(const row of report.fits){
    assert(row.room>150&&row.angle<30&&row.reach>10);
    row.xyz.forEach((v,i)=>near(len(v),row.residuals[i]));
  }
  const [u,v,w]=now.xyz;
  const ratio=len(sub(u,v))/(len(u)+len(v));
  near(Math.max(...relative.residuals.map((x,i)=>x/now.residuals[i])),ratio,.00001);
  near(Math.max(...balanced.residuals),len(sub(w,u))/2);
  assert(balanced.residuals[0]>now.residuals[0]&&balanced.residuals[2]<now.residuals[2]);
  for(const [i,row] of [plug,ring,socket].entries())near(row.residuals[i],0);
  assert(plug.pure>150&&ring.pure<150&&socket.pure<150);
  assert.deepEqual(report.fits.map(row=>row.yaw),[0,0,0,0,-.25,-.25]);
  assert.equal(report.gear.sameTag,230);
  if(report.showcase){
    assert.deepEqual(report.showcase.rehearsal,{kept:252,entries:257,rows:10,pikes:2,privatePaths:4});
  }
  if(report.studio){
    assert.equal(report.showcase.revision,report.studio.revision);
    assert.deepEqual(report.studio.shown,[motionHash[0],motionHash[3]]);
    assert.deepEqual(report.studio.crossings,[194,0]);
  }
  checkCoat(report);
  require('./guard.cjs').verify(report.guard);
}
function checkCoat(report){
  const {series,counts,stored,parts,metrics}=report.coat;
  const sum=values=>values.reduce((a,b)=>a+b,0);
  const active=series.filter(r=>r.n);
  assert.equal(series.length,801);
  assert.deepEqual([active[0].t,active.at(-1).t,active.length],[112.5,400,116]);
  assert.deepEqual([counts.length,Math.min(...counts),Math.max(...counts),sum(counts)],[96,70,110,8808]);
  assert.deepEqual([stored.length,Math.min(...stored),Math.max(...stored),sum(stored)],[96,3,6,432]);
  const tight=series.reduce((p,q)=>p.c<q.c?p:q);
  near(tight.c,7.617);assert.equal(tight.t,250);
  assert.equal(tight.n,96);
  assert.equal(tight.b,0);
  near(tight.shift,25);
  for(const [i,row] of series.entries()){
    assert.equal(row.t,2.5*i);
    assert(row.b>=0&&row.c>=7.6&&row.c<=15);
    if(row.t>=500)assert(row.shift===0&&row.b===row.c);
    if(row.t<=500){
      assert.equal(row.masks.length,16);
      assert.deepEqual(row.fixedMasks,Array(16).fill(0));
      assert(row.masks.every(n=>Number.isInteger(n)&&n>=0&&n<64));
      assert.equal(row.masks.reduce((n,v)=>n+v.toString(2).replaceAll('0','').length,0),row.n);
      assert.equal(row.pose.length,6);
      assert(row.pose.flat().every(Number.isSafeInteger));
    }
  }
  assert.deepEqual(parts[0],parts[1]);
  assert.deepEqual(parts[0].legs,[200,250]);
  assert.equal(parts[0].contacts.legs,48);
  assert.equal(parts[2].contacts.legs,0);
  for(const row of parts){
    assert.deepEqual(row.totals,{legs:3936,clothing:25584,left:1968,right:1968});
    assert.equal(row.contacts.clothing,0);
    for(const side of ['left','right'])assert.equal(row.contacts[side],row.totals[side]);
  }
  assert.deepEqual(metrics.rotation,report.b.summary.rotation);
  assert.deepEqual(metrics.grip,report.b.summary.grip);
}

function rejectChanges({takes,base,report}){
  const g=report.guard,verify=require('./guard.cjs').verify;
  assert.throws(()=>verify({...g,series:g.series.with(101,{...g.series[101],d:0})}));
  assert.throws(()=>verify({...g,entry:[g.entry[0],g.entry[0]]}));
  assert.throws(()=>verify({...g,series:g.series.with(54,{...g.series[54],n:99})}));
  const [a,b]=takes;
  function wrong(change){
    const c=structuredClone(b.clip);
    change(c);
    assert.throws(()=>verifyRoute(a.clip,c));
  }
  wrong(c=>{c.frames[4][1][2]+=.001;}); // stock moved
  wrong(c=>{c.frames[15][30][5]+=.001;}); // contact changed
  wrong(c=>{c.frames[8][20][4]+=.1;}); // wrong side
  wrong(c=>{c.frames[8][30][4]+=.1;}); // palm twists
  wrong(c=>{c.events[0][1]='0.75';});
  wrong(c=>{c.frames[3]=a.clip.frames[3];});
  const other=archive.unpack(b.pack);
  other.set(src.motionKey+'_sound_event',Buffer.from([1]));
  assert.throws(()=>src.verify(other,base,true));
  assert.throws(()=>eased(base.spec,[.15,0,0]));
  assert.throws(()=>eased(base.spec,[0,0,0],.5));
  assert.throws(()=>eased(base.spec,[NaN,0,0]));
  for(const ms of [NaN,-1,2001])assert.throws(()=>at(b.clip,ms));
  const unit=[0,0,0,1],flip=[0,0,0,-1];
  near(len(sub(arc(unit,flip,.4,false),unit)),0);
  near(len(sub(arc(unit,[0,1,0,0],.5,false),[0,Math.SQRT1_2,0,Math.SQRT1_2])),0);
  assert.throws(()=>shared([[0,1,0],[-Math.sqrt(.75),-.5,0],[Math.sqrt(.75),-.5,0]],false),/three-point/);
  assert.throws(()=>itemLayout({pack:'main',read:()=>Buffer.from([1,76,0,0,0,1])}));
  const shape={bone:1,vertices:[1.6,1.61,1.51].map(x=>({weights:[{id:1,p:[x,0,0],w:1}]})),indices:[0,1,2]};
  assert.throws(()=>endpoint(shape));
  assert.throws(()=>endpoint({...shape,bone:3}));
}

function page(report){
  const view=fs.readFileSync(path.join(__dirname,'compare.html'),'utf8');
  const script=fs.readFileSync(path.join(__dirname,'compare.js'),'utf8');
  const html=view.replace('/*DATA*/',()=>JSON.stringify(report).replaceAll('<','\\u003c'))
    .replace('/*VIEW*/',()=>script);
  assert(!/\/\*(DATA|VIEW)\*\/|https?:\/\/|<script[^>]*\bsrc=|<iframe|<video|<audio|<img/i.test(html));
  const tag='<script type="application/json" id="trial">';
  const start=html.indexOf(tag);
  assert(start>0);
  assert.deepEqual(JSON.parse(html.slice(start+tag.length,html.indexOf('</script>',start))),report);
  return Buffer.from(html);
}

function save(name,bytes){
  assert([...files,'guard.html','index.html','report.json'].includes(name));
  const file=path.join(home,name);
  if(fs.existsSync(file)){
    const stat=fs.lstatSync(file);
    assert(stat.isFile()&&stat.nlink===1&&stat.size<8*1024*1024);
    if(fs.readFileSync(file).equals(bytes))return file;
  }
  const tmp=file+'.'+randomUUID()+'.tmp';
  fs.writeFileSync(tmp,bytes,{flag:'wx'});
  fs.renameSync(tmp,file);
  assert(fs.readFileSync(file).equals(bytes));
  return file;
}

function run(){
  const os=require('node:os');
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL);}catch{}
  const set=prepare();
  checkProof(set);
  rejectChanges(set);
  const {report,takes,base}=set;
  const html=page(report);
  for(const dir of [path.dirname(src.home),src.home,home]){
    if(!fs.existsSync(dir))fs.mkdirSync(dir);
    assert(fs.lstatSync(dir).isDirectory()&&fs.realpathSync(dir)===dir);
  }
  for(const [i,take] of takes.entries()){
    const file=save(files[i],take.pack),check=secondReader.unpack(file);
    src.verify(check,base,true);
    assert.equal(archive.digest(check.get(src.motionKey)),motionHash[i]);
    assert.equal(archive.digest(archive.read(file)),take.receipt.sha256);
  }
  if(set.studio){
    assert.equal(archive.digest(set.studio.html),report.studio.html);
    save('guard.html',set.studio.html);
    console.log('Grenadier 3D • Exhibition and study on one rig. 401 samples per motion. Stock crossings in A and D, 194 and 0.');
  }
  save('report.json',Buffer.from(JSON.stringify(report)+'\n'));
  save('index.html',html);
  const [a,b]=[report.a.summary,report.b.summary];
  console.log('Thrust pair • Same blade trajectory, 21 poses adjusted in the right arm. Peak joint step',
    a.rotation.value.toFixed(2),'to',b.rotation.value.toFixed(2),'degrees. Estimated grip drift',
    a.grip.value.toFixed(2),'to',b.grip.value.toFixed(2),'mm. Only the private attack clip changed.');
  console.log('Coat clearance • 96 combinations at 801 instants each. A and B touch in 432 stored comparisons.',
    'C leaves at least 7.61 mm in the samples. Both hands meet the musket at every stored pose.');
  console.log('Grenadier guard • 48 more coat and musket pairs. At 250 ms, A touches 48, C touches 42, D touches none.',
    'Smallest D gap 9.25 mm. Right elbow gap to the transition pose drops from 228.6 to 21.1 mm.');
  console.log('At 730 ms •',report.points.map(p=>p.key+' '+p.error.toFixed(1)).join(', '),
    'mm from the cue. Six aim checks in memory. No live selection or contact inferred.');
  console.log(report.showcase?'Exhibition checked against A • six musket cards and four grenadier cards share equipment fields. Private alternative planned for those 10 cards only.':
    'No local exhibition manifest. Checked the Swedish line and grenadier source rows.');
  console.log('Local review • local/melee/thrust/index.html');
}
module.exports={prepare,checkProof,rejectChanges,page,run};
if(require.main===module)run();
