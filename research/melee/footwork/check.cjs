'use strict';
// Silent, offline test of the same private high attack against four timing
// references. No profile access, activation, launcher, audio or video output.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const {game}=require('../../company/local.cjs');
const archive=require('../../../coordination/variant.cjs');
const second=require('../../naval/pack.cjs');
const {encode,decode}=require('../../../animation/codec.cjs');
const src=require('../build.cjs');
const {author,wideGuard,threeBeats}=require('../motion.cjs');
const {validate}=require('../validate.cjs');
const {inspectEquipment}=require('../thrust/gear.cjs');
const studio=require('../thrust/studio.cjs');
const wool=require('./wool.cjs');
const cues=require('./events.cjs'),foley=require('./foley.cjs'),steps=require('./steps.cjs');
const root=path.join(src.home,'footwork');
const key='Svea_Thrust_E_TEST.pack';
const identities=[
  ['A',author,'7debb1659a239d92cbc424ebcd9d54ceb3fb4aebcb500948bcec095918e6d4ac'],
  ['D',wideGuard,'594a04eca32257d80cfd190361042057f5db767c363fa6051357e98747794915'],
  ['E',threeBeats,'4fbd97c4646bf0a5ea9be8267ae2d8dab7638d4fb4df7c8d98be4702a8f8bbf9']
];
function takes(base){
  const [a,d,e]=identities.map(([tag,f,sha])=>{
    const motion=f(base.spec),bytes=encode(base.spec,motion.frames),clip=decode(bytes);
    assert.equal(archive.digest(bytes),sha);
    const {metrics}=validate(base.spec,motion,clip);
    const pack=src.trialBytes(base,bytes),contents=archive.unpack(pack);
    src.verify(contents,base,true);
    assert(contents.get(src.motionKey).equals(bytes));
    return {motion,clip,pack,bytes,metrics,receipt:{tag,motion:sha,pack:archive.digest(pack),bytes:pack.length}};
  });
  for(const other of [a,d])assert.deepEqual(archive.diff(other.pack,e.pack),{changed:[src.motionKey],added:[],removed:[]});
  assert.equal(e.receipt.pack,'f697ea6f50db1d6511069756230967d1239a74bc8ed04f20fb167608ed86b3d7');
  return {a,d,e};
}
function checkResults({events,sound,info,feet,marks,gearTest,movement,poses,times,receipts,metrics}){
  assert.deepEqual([events.distinct,events.same],[2638,1221]);
  assert.equal(events.high[1].sha,'a04b92dd516b29c0150dbf881f827feb266fa8ca1126b4029410584c893e3513');
  assert.deepEqual(receipts.map(r=>r.motion),identities.map(r=>r[2]));
  assert.deepEqual([info[0].reach.ms,info[1].reach.ms],[900,750]);
  assert.equal(info[1].reach.back,5.0826);
  for(const i of [1,2]){
    assert(info[i].offsets.flat().every(v=>Math.abs(v)<.2));
    assert.deepEqual(info[i].readings.map(t=>t.cues.map(c=>c.t??null)),[[700,1500,null],[700,1500,null],[700,1500,null]]);
  }
  assert(info[2].late.every(n=>n<.001));
  assert(info[3].late[0]>140&&info[3].late[2]>146);
  for(const row of info[3].readings){
    assert.deepEqual(row.cues.map(r=>r.t),[700,1500,1900]);
    assert.deepEqual(row.cues.map(r=>r.offset),[16,19,13]);
  }
  assert.equal(feet.parts,24);
  assert.deepEqual(feet.tally.map(rows=>rows.map(r=>r.n)),[[20,20,20],[20,20,24],[24,20,24]]);
  assert(feet.edgeDrift<1&&feet.interpolation<.02);
  assert(feet.rightFloor.every(n=>Math.abs(n)<4));
  assert(feet.leftPlanted.every(n=>Math.abs(n)<8));
  assert(feet.rightHeel[0]>53&&feet.rightHeel[1]<64&&feet.leftReturn[0]>67);
  assert.equal(gearTest.bounds[0],15);
  assert(gearTest.bounds[1]>9.22&&gearTest.bounds[1]<9.23);
  assert.deepEqual(gearTest.extra.map(g=>g.totals.legs),[3936,1968]);
  assert.deepEqual(marks.map(r=>r[1]),[10.7984,38.7926,56.6857,127.8435]);
  assert(metrics.minimumReachSlack>.027&&metrics.minimumShaftToTorsoAxis>.168);
  assert(movement.grip.value<5.83&&movement.support.value<6.18&&movement.rotation.value<24.58);
  assert.equal(sound.compiled,3579);
  for(const r of sound.modules){
    const i=['Footfalls','Accoutrements','Arms'].indexOf(r.name);
    const v=sound.pools[i];
    assert.equal(v.n,[262,45,28][i]);
    assert.equal(v.soft[1],[15,65,20][i]);
    assert.equal(v.firm[1],[20,100,25][i]);
    assert.equal(v.tail[1],[135,380,110][i]);
    assert.equal(v.past87,[195,45,20][i]);
  }
  if(sound.modules.length===3)assert.equal(sound.analysed,345);
  assert.deepEqual(times,steps.times);
  assert.equal(times.length,404);
  for(const t of [...events.keys,730])assert(times.includes(t));
  assert.equal(poses.length,2);
  for(const list of poses){
    assert.equal(list.length,times.length);
    for(const row of list)assert(row.length===26&&row.every(p=>p.length===3&&p.every(Number.isSafeInteger)));
  }
}

function exercises(base,d,e){
  const text='Marker name: footstep_walk\r\nPosition: 716 ms\r\nType: Generic\r\n';
  const labels=new Map([['anim',()=>Buffer.from(text)]]);
  const table=Buffer.alloc(16);
  table.writeUInt32LE(1);table.writeUInt32LE(1,4);table.writeFloatLE(.716,8);table.writeUInt32LE(22,12);
  const before=cues.pair(labels,'patch',table);
  assert.equal(before.from,'anim');
  assert.equal(cues.pair(new Map([['patch',()=>Buffer.from(text)]]),'sounds_animation_triggers',table),null);
  const changed=new Map(labels).set('patch',()=>Buffer.from(text.replace('footstep_walk','equipment_rattle')));
  assert.equal(cues.compare(before,cues.pair(changed,'patch',table)),null);
  table.writeFloatLE(.719,8);
  assert.throws(()=>cues.pair(labels,'patch',table),/times disagree/);
  assert.throws(()=>cues.pair(labels,'unrelated',table));
  assert.throws(()=>cues.pair(labels,'patch',table.subarray(0,15)));
  const wrong=archive.unpack(e.pack);
  const copy=Buffer.from(base.triggers);copy.writeUInt32LE(31,20);
  wrong.set(src.motionKey+'_sound_event',copy);
  assert.throws(()=>src.verify(wrong,base,true));
  for(const [i,bone,index] of [[14,1,2],[14,4,3],[30,26,4],[36,1,1],[20,18,2],[40,8,4]]){
    const clip=structuredClone(e.clip);
    clip.frames[i][bone][index]+=.001;
    assert.throws(()=>steps.route(d.clip,clip));
  }
  for(const v of [[2,2,1,0],[40,0,0,0],[40,40,10,4],[45,45,0,40,0]])
    assert.deepEqual(steps.landings(v,6),[]);
  const land=Array(19).fill(0);land[12]=land[13]=32;
  assert.deepEqual(steps.landings(land,6),[{t:700,peak:32}]);
  assert(steps.score(land,land,6).cues[0].ambiguous);
  assert.throws(()=>steps.landings([0,NaN,0],6));
  // Analytic pulses in memory. The arms release also contains stereo.
  const pcm=Buffer.alloc(44+4*4800);
  pcm.write('RIFF');pcm.writeUInt32LE(pcm.length-8,4);pcm.write('WAVEfmt ',8);
  pcm.writeUInt32LE(16,16);pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(2,22);
  pcm.writeUInt32LE(48000,24);pcm.writeUInt32LE(192000,28);pcm.writeUInt16LE(4,32);
  pcm.writeUInt16LE(16,34);pcm.write('data',36);pcm.writeUInt32LE(pcm.length-44,40);
  assert.throws(()=>foley.attack(pcm));
  for(const [ms,amp] of [[10,150],[30,400],[50,1000]])for(let j=0;j<240;j++){
    const i=44+(ms*48+j)*4;pcm.writeInt16LE(amp,i);pcm.writeInt16LE(-amp,i+2);
  }
  assert.deepEqual(foley.attack(pcm),{soft:10,firm:30,peak:50,tail:55,duration:100});
  for(const n of [0,4,12,16,20,22,24,28,32,34,36,40]){
    const bad=Buffer.from(pcm);bad[n]^=1;
    assert.throws(()=>foley.attack(bad));
  }
}

function kit(){
  const manifest=path.resolve(root,'../../coordination/showcase/manifest.json');
  if(!fs.existsSync(manifest))return null;
  const {files,revision}=require('../../showcase/compat/read.cjs').load();
  assert.match(revision,/^[a-f0-9]{16}$/);
  require('../../showcase/attack.cjs').verifyAttack(files);
  return {files,revision};
}
function fitted(report,d,e,revision,handles){
  if(!revision||!fs.existsSync(path.join(studio.root,'report.json')))return null;
  const {actor,cloth,kit,musket,coats,torso,stamp}=studio.dressing(revision);
  const rig=[d,e].map((take,k)=>studio.bake(take,report.times,(pose,i)=>{
    for(const [j,v] of [0,4,5,8,9,11,12,15,18,13,16,19,20,21,25,26,29,30,23].entries()){
      assert.deepEqual(pose.p[v].map(n=>Math.round(n*10000)||0),report.poses[k][i][j]);
    }
  }));
  const hose=wool.mask(actor,game,handles);
  assert.equal(hose.sha,'471455e8846e33d462baba72b48c4c0ca9ee541b52a17e92fcb8e4e1cba609c3');
  return {actor,cloth,kit,musket,coats,torso,hose,d:rig[0],e:rig[1],stamp};
}

function prepare(){
  const handles=[];
  try{
    const base=src.source(handles),{a,d,e}=takes(base);
    exercises(base,d,e);
    const {stock,events}=cues.audit(game,base,handles);
    const gear=inspectEquipment(game,base,handles),show=kit();
    const sound=foley.study(game,handles,show?.files);
    const proof=steps.examine({a,d,e,stock,spec:base.spec,gear});
    const previous=fs.existsSync(path.join(src.home,'thrust','index.html'))&&
      fs.existsSync(path.join(src.home,'thrust','report.json'));
    const report={revision:show?.revision??null,previous,receipts:[a,d,e].map(t=>t.receipt),
      metrics:e.metrics,events,sound,...proof};
    checkResults(report);
    const model=fitted(report,d,e,report.revision,handles);
    report.wool=model?.hose.sha??null;
    report.fitted=model?.stamp??null;
    if(show)assert.equal(show.revision,kit().revision);
    return {base,report,model,pack:e.pack};
  }finally{for(const fd of handles)fs.closeSync(fd);}
}

function page(report,model){
  checkResults(report);
  assert.equal(report.fitted,model?.stamp??null);
  assert.equal(report.wool,model?.hose.sha??null);
  const data=JSON.stringify({report,model}).replaceAll('<','\\u003c');
  const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
  const html=read('index.html').replace('/*DATA*/',()=>data)
    .replace('/*RENDER*/',()=>model?wool.shade(studio.renderer()):studio.renderer()).replace('/*VIEW*/',()=>read('view.js'));
  assert(!/\/\*(DATA|RENDER|VIEW)\*\/|https?:\/\/|<script[^>]*\bsrc=|<iframe|<video|<audio|<img|\b(?:eval|fetch)\s*\(/i.test(html));
  const match=html.match(/<script type="application\/json" id="evidence">([^<]+)<\/script>/);
  assert(match&&match[1]===data);
  return Buffer.from(html);
}
function folder(p){
  const installation=fs.realpathSync(game).toLowerCase(),lower=p.toLowerCase();
  assert(lower!==installation&&!lower.startsWith(installation+path.sep));
  assert.equal(fs.realpathSync(path.dirname(p)),path.dirname(p));
  if(!fs.existsSync(p))fs.mkdirSync(p);
  assert(fs.lstatSync(p).isDirectory()&&fs.realpathSync(p)===p);
}
function save(name,bytes){
  assert([key,'report.json','index.html'].includes(name));
  const file=path.join(root,name);
  if(fs.existsSync(file)){
    const st=fs.lstatSync(file);
    assert(st.isFile()&&st.nlink===1&&st.size<12*1024*1024);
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
  const {base,report,model,pack}=prepare();
  const html=page(report,model);
  for(const dir of [path.dirname(src.home),src.home,root])folder(dir);
  const file=save(key,pack);
  assert(archive.read(file).equals(pack));
  const data=second.unpack(file);
  src.verify(data,base,true);
  assert.equal(archive.digest(data.get(src.motionKey)),report.receipts[2].motion);
  save('index.html',html);
  save('report.json',Buffer.from(JSON.stringify({...report,page:archive.digest(html)})+'\n'));
  console.log('Three steps • D has two left ankle returns. E has left, right and left at 700, 1500 and 1900 ms.');
  console.log('Four cues • 716, 770, 1519 and 1913 ms preserved. Equipment rattle changes ID from 31 to 29.');
  console.log('Boot check • At 6 mm, 20, 20 and 24 of 24 heel sets agree. Four distant line fittings need a closer look.');
  console.log('Sound paths •',report.sound.analysed,'local recordings measured. No playback or engine routing inferred.');
  console.log(model?'Fitted footwork • 404 samples on each grenadier.':'Motion diagram only. The fitted gallery is optional.');
  console.log('Silent comparison • local/melee/footwork/index.html');
}
module.exports={takes,prepare,checkResults,exercises,fitted,folder,root,key,page,run};
if(require.main===module)run();
