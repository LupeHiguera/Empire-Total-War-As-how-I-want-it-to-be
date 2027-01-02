'use strict';
// Read a small number of complete, local 41-bone performances. Only projected
// stills and scalar timing/continuity measurements may leave the renderer.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {read,unpack,digest}=require('../../../coordination/variant.cjs');
const {world,rotate}=require('../motion.cjs');
const {header,markers}=require('../../animation/clips.cjs');
const {verifyNative}=require('../../showcase/native-dress.cjs');
const {equipment,attachment,rigid,atlas,types}=require('../fitted/fit.cjs');
const {dds,sample}=require('../fitted/paint.cjs');
const local=path.resolve(__dirname,'../../../local');
const stock=path.join(process.env['ProgramFiles(x86)']||'C:/Program Files (x86)','Steam','steamapps','common','Empire Total War','data');
const manifest=path.join(local,'coordination/showcase/manifest.json');
const archive='Svea_Uppland_Showcase_TEST.pack';
const clips={
  walk:'musket/mus_walk_trained/mus_walkt',halt:'musket/mus_walk_trained/mus_walkt_to_stand',
  shoulder:'musket/mus_stand_trained/mus_standt',ready:'musket/mus_transitions/mus_standt_to_hguard',
  aim:'musket/mus_poised/mus_hguard_to_mpoise',fire:'musket/mus_poised/mus_fire_med',holdAim:'musket/mus_poised/mus_mpoise',
  inF:'musician/flutist/art_to_flautist',playF:'musician/flutist/flautist_cycle',outF:'musician/flutist/flautist_to_art',
  inD:'musician/drummer/art_to_drummer',playD:'musician/drummer/drummer_cycle',outD:'musician/drummer/drummer_to_art'
};
const models={rank:'svea_upl_rank',gren:'euro_grenadiers',drum:'euro_musician2',fife:'euro_musician1'};
const sets={rank:['euro_musket01'],gren:['euro_musket01'],drum:['euro_drum01','euro_ldrumstick01','euro_rdrumstick01'],fife:['euro_flute01']};
const triad=[[1,0,0],[0,1,0],[0,0,1]];
function readKeys(data,pack,keys){
  const fd=fs.openSync(path.join(data,pack+'.pack'),'r');
  const bytes=(at,n)=>{
    assert(n>0&&n<32*1024*1024);
    const b=Buffer.allocUnsafe(n);assert.equal(fs.readSync(fd,b,0,n,at),n);return b;
  };
  try{
    const h=bytes(0,24);assert.equal(h.toString('ascii',0,4),'PFH0');
    const start=24+h.readUInt32LE(12),idx=bytes(start,h.readUInt32LE(20)),out=new Map();
    let pos=start+idx.length;
    for(let i=0;i<idx.length;){
      const n=idx.readUInt32LE(i),end=idx.indexOf(0,i+4);assert(end>i+4);
      const key=idx.toString('ascii',i+4,end);
      if(keys.has(key)){assert(!out.has(key));out.set(key,bytes(pos,n))}
      pos+=n;i=end+1;
    }
    for(const key of keys)assert(out.has(key),key);
    return out;
  }finally{fs.closeSync(fd)}
}

function parse(bytes){
  const {hz,bones,frames,p,stride}=header(bytes);
  assert.equal(hz,20);assert.equal(bones.length,41);
  assert.equal(bones[1].name,'Weapon1');assert.equal(bones[19].name,'Head');
  const poses=Array.from({length:frames},(_,i)=>{
    const local=bones.map((_,j)=>Array.from({length:7},(_,k)=>bytes.readFloatLE(p+i*stride+40*j+4*k)));
    const {p:o,q}=world(bones,local);
    return o.map((point,j)=>({o:point,axes:triad.map(v=>rotate(q[j],v))}));
  });
  return {poses,events:markers(bytes),hash:digest(bytes),duration:frames-1};
}
function join(library,ids){
  const frames=[],seams=[],clock=[];
  let offset=[0,0,0],prev;
  for(const id of ids){
    const {poses,duration}=library[id],first=poses[0];
    if(prev){
      // Match mean horizontal ankle position. No IK, time scaling, frozen
      // frames or cross-fade. Omit the duplicated endpoint at each join.
      offset=triad.map((_,k)=>k===1?0:([11,12].reduce((s,i)=>s+prev[i].o[k]-first[i].o[k],0)/2));
      const joints=[0,1,11,12,19,29,30];
      const mm=Math.max(...joints.map(i=>Math.hypot(...offset.map((v,k)=>v+first[i].o[k]-prev[i].o[k]))))*1000;
      assert(mm<20,'Check '+id+' join');
      seams.push({id,gapMm:+mm.toFixed(1)});
      frames.pop();
    }
    clock.push([id,frames.length,duration]);
    for(const [sourceFrame,pose] of poses.entries()){
      const rig=pose.map(b=>({axes:b.axes,o:b.o.map((v,k)=>v+offset[k])}));
      frames.push({rig,id,sourceFrame});
      prev=rig;
    }
  }
  return {clock,frames,seams};
}
function pigment(files,stem,generic=false){
  const maps=types.map(t=>dds(files.get(stem+t+'.dds')));
  const fn=(p,base,norm,gloss)=>{
    sample(maps[0],p[3],p[4],base);sample(maps[1],p[3],p[4],norm);sample(maps[2],p[3],p[4],gloss);
    if(generic)gloss[3]=0;
  };
  const {w,h,rgba}=maps[0];
  fn.opaque=(u,v)=>rgba[4*((Math.floor(v*h)&(h-1))*w+(Math.floor(u*w)&(w-1)))+3]!==0;
  return fn;
}
function prepare(options={}){
  const file=options.manifest||manifest,data=options.data||stock;
  const {revision,items}=JSON.parse(fs.readFileSync(file,'utf8'));
  assert.match(revision,/^[a-f0-9]{16}$/);
  const row=items.find(i=>i.target===archive);assert.equal(row.local,archive);
  const pack=read(path.join(path.dirname(file),revision,archive));
  assert.equal(row.sha256,digest(pack));const files=unpack(pack);
  verifyNative(files,data);
  const names=Object.fromEntries(Object.entries(clips).map(([key,name])=>[key,'animations\\men\\'+name.replaceAll('/','\\')+'.anim']));
  const animations=readKeys(data,'anim',new Set(Object.values(names)));
  const library=Object.fromEntries(Object.entries(names).map(([id,key])=>[id,parse(animations.get(key))]));
  const line=join(library,['walk','halt','shoulder','ready','aim','fire']);
  const ripple=Array.from({length:4},(_,index)=>{
    const wait=index*4;
    const shortIdle={duration:wait,poses:library.shoulder.poses.slice(0,wait+1)};
    return join({...library,shoulder:shortIdle},['walk','halt',...(wait?['shoulder']:[]),'ready','aim','fire','holdAim']);
  });
  const flute=join(library,['inF','playF','outF']);
  const drum=join(library,['inD',...Array(18).fill('playD'),'outD']);
  assert.equal(line.frames.length,151);assert.equal(flute.frames.length,107);
  assert.equal(drum.frames.length,flute.frames.length);
  const keys=Object.fromEntries(Object.entries(models).map(([id,name])=>[id,'unitmodels\\'+name+'_lod1.variant_weighted_mesh']));
  const uniforms=readKeys(data,'models',new Set(Object.values(keys).filter(k=>!files.has(k))));
  const parts=equipment(data),metal=pigment(parts,atlas,true);
  const wardrobe={};
  for(const [id,k] of Object.entries(keys)){
    const cloth=pigment(files,'unitmodels\\textures\\svea_upl_'+id+'_');
    const kit=sets[id].map(name=>attachment(parts.get(rigid),'rigid_equip_'+name));
    wardrobe[id]={body:files.get(k)||uniforms.get(k),kit,cloth,metal};
  }
  return {revision,pack:row.sha256,library,line,ripple,drum,flute,wardrobe};
}
module.exports={prepare,clips,local};
