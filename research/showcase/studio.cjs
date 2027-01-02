'use strict';
// Generate the private dressing-room proofs from the exact reviewed archive.
// Only rasterised stills leave memory. This is not a game capture.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const {readStable}=require('../replays/reader.cjs');
const {unpack,digest}=require('../../coordination/variant.cjs');
const {catalog}=require('../animation/audit.cjs');
const {local,game}=require('../company/local.cjs');
const {dds,solid,render}=require('./raster.cjs');
const {pose}=require('./rig.cjs');
const {texture,mesh}=require('./wardrobe.cjs');
const {file,limit}=require('./plan.cjs');
const {props}=require('./props.cjs');
const {studioKit}=require('../melee/fitted/equipment.cjs');
const api=require('../../build.cjs');
const out=path.join(local,'showcase/studio');
const kit=require('./session.cjs');
const angles={front:0,quarter:39,back:153};
const acts={musket:'musket/mus_stand_trained/mus_t_idle_1',pike:'pike/pik_stand_ordered/pik_stando_idle_1',
  sword:'campaign/cam_officer_on_foot/cam_o_stand',ensign:'flag_bearer/fla_stand/fla_idle1',
  drum:'musician/drummer/drummer_cycle',fife:'musician/flutist/flautist_cycle'};
const lineup=[
  {id:'rank',head:1,pose:'musket',coat:1,hat:2},{id:'corporal',head:2,pose:'musket',coat:2,hat:1},
  {id:'pike',head:4,pose:'pike',coat:1,hat:3},{id:'gren',head:3,pose:'musket',coat:1},
  {id:'captain',head:3,pose:'sword',coat:1},{id:'lieutenant',head:2,pose:'sword',coat:1},
  {id:'ensign',head:1,pose:'ensign',coat:1},{id:'fife',head:3,pose:'fife',coat:1},
  {id:'drum',head:1,pose:'drum',coat:1}
];
function archive(){
  const dir=path.join(local,'coordination/showcase');
  const manifest=JSON.parse(readStable(path.join(dir,'manifest.json'),8192));
  const revision=kit.verifyList(manifest.items);
  assert.equal(revision,manifest.revision);
  const b=readStable(path.join(dir,revision,file),limit);
  assert.equal(digest(b),manifest.items[0].sha256);
  return {files:unpack(b),revision};
}
function resources(files){
  const equip=studioKit(game);
  const handles=[],animations=Object.fromEntries(Object.entries(acts)
    .map(([k,v])=>[k,'animations\\men\\'+v.replaceAll('/','\\')+'.anim']));
  const roles=lineup.map(r=>['corporal','pike'].includes(r.id)?'rank':r.id);
  const models=new Set(roles.map(role=>mesh(role,1).replaceAll('/','\\')));
  const poses=new Set(Object.values(animations));
  const mats=['diffuse','normal','gloss_map'];
  try{
    const all=catalog(api,game,['models','anim'],handles,k=>models.has(k)||poses.has(k));
    const stock=new Map(all.map(e=>[e.key,e.read()]));
    return ({id,head,coat,hat=1,pose:action})=>{
      const role=['corporal','pike'].includes(id)?'rank':id;
      const body=mesh(role,1).replaceAll('/','\\');
      const b=files.get(body)||stock.get(body);
      const maps=Object.fromEntries(mats.map(k=>[k,dds(files.get(texture(role,k)))]));
      const rig=pose(stock.get(animations[action]));
      const used=[];
      const select=n=>{
        const index=Number(n.match(/\d+$/)?.[0]||1);
        const part=/head/i.test(n)?head:/hat/i.test(n)?hat:/(?:arms|legs|body|cuffs)/i.test(n)?coat:1;
        if(index===part)used.push(n);
        return index===part;
      };
      const faces=solid(b,rig,select);
      for(const key of ['head','hat','arm','hands','body','legs'])assert.equal(used.filter(s=>s.toLowerCase().includes(key)).length,1,id+' '+key);
      const vertices=new Set(faces.flat());
      // Front-facing uniform-plate convention. The equipment study uses the
      // same axes as the model team's static pose plates.
      for(const v of vertices){
        for(const i of [0,5,8,11])v[i]=-v[i];
        assert(v.every(Number.isFinite));
      }
      const ground=Math.min(...Array.from(vertices,v=>v[1]));
      assert(Math.abs(ground)<.25,id+' ground');
      const mounted=equip(faces,id,rig);
      if(!mounted)props(faces,id);
      return {faces,maps,ground,used,mounted};
    };
  }finally{handles.forEach(fd=>fs.closeSync(fd));}
}
function storeFile(name,bytes){
  assert(/^[a-z0-9-]+\.(?:webp|png|json)$/.test(name));
  fs.mkdirSync(out,{recursive:true});
  for(const d of [local,path.dirname(out),out])assert(fs.lstatSync(d).isDirectory()&&!fs.lstatSync(d).isSymbolicLink());
  const dest=path.join(out,name);
  const old=fs.lstatSync(dest,{throwIfNoEntry:false});
  if(old)assert(old.isFile()&&!old.isSymbolicLink()&&old.nlink===1);
  fs.writeFileSync(dest,bytes);
}
function reduce(canvas,w,h){
  const c=createCanvas(w,h),g=c.getContext('2d');
  g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
  g.drawImage(canvas,0,0,w,h);
  return c;
}
async function roundtrip(dir){
  const c=createCanvas(9*215,478),g=c.getContext('2d');
  g.fillStyle='#637785';g.fillRect(0,0,c.width,c.height);
  for(const [i,r] of lineup.entries()){
    const img=await loadImage(path.join(dir,r.id+'-front.webp'));
    assert.equal(img.width,560);assert.equal(img.height,1040);
    g.drawImage(img,215*i-20,0,255,474);
  }
  storeFile('lineup.png',c.toBuffer('image/png'));
}
async function build(){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL);}catch{}
  const {files,revision}=archive(),make=resources(files);
  const report={revision,roles:[],views:Object.keys(angles),origin:'In-memory costume fitting. Studio props and static poses. No in-game playback claim.'};
  for(const row of lineup){
    const {faces,maps,ground,used,mounted}=make(row);
    const proof={role:row.id,parts:used,mounted,views:{}};
    for(const [name,deg] of Object.entries(angles)){
      const full=render(faces,maps,{w:840,h:1560,zoom:705,cy:ground+1.026,angle:deg*Math.PI/180});
      const out=reduce(full,560,1040).toBuffer('image/webp',94);
      proof.views[name]=digest(out);
      storeFile(row.id+'-'+name+'.webp',out);
    }
    const angle=row.id==='ensign'?.51:row.id==='pike'?-.51:.06;
    const head=render(faces,maps,{w:720,h:660,zoom:935,cy:1.686+ground,angle});
    const close=reduce(head,480,440).toBuffer('image/webp',95);
    proof.views.detail=digest(close);
    storeFile(row.id+'-detail.webp',close);report.roles.push(proof);
    await new Promise(resolve=>setTimeout(resolve,55));
  }
  await roundtrip(out);
  storeFile('proof.json',JSON.stringify(report,null,2)+'\n');
  console.log('Fitted '+lineup.length+' roles, four views each • '+revision);
}
if(require.main===module)build().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={archive,resources,storeFile,lineup,angles,out,build,pose,acts};
