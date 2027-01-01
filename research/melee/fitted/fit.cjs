'use strict';
// All geometry, rig transforms and material maps stay in memory.
// Read a finished local build, without invoking any of the game launch helpers.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {digest,read,unpack}=require('../../../coordination/variant.cjs');
const {decode}=require('../../../animation/codec.cjs');
const {world,rotate}=require('../motion.cjs');
const {verifyNative}=require('../../showcase/native-dress.cjs');
const base=path.resolve(__dirname,'../../../local/coordination/showcase');
const data=path.join(process.env['ProgramFiles(x86)']||'C:/Program Files (x86)','Steam','steamapps','common','Empire Total War','data');
const filename='Svea_Uppland_Showcase_TEST.pack';
const movement='7debb1659a239d92cbc424ebcd9d54ceb3fb4aebcb500948bcec095918e6d4ac';
const types=['diffuse','normal','gloss_map'];
const cloth='unitmodels\\textures\\svea_upl_rank_';
const rigid='unitmodels\\euro_equipment.variant_weighted_mesh',atlas='unitmodels\\textures\\equip_';
const hat='euro_tricorne_hat01',head='head_nohair01';
const names=['Euro_Expat_Infantry_arms01','Euro_Expat_Infantry_body01','Euro_Expat_Infantry_legs01',
  'euro_hands',head,hat,'Euro_Provincial_Cavalry_crossbelt01'];
const weapon=['rigid_equip_euro_musket01','rigid_equip_gen_plug_bayonet01'];
const basis=[[1,0,0],[0,1,0],[0,0,1]];

function equipment(root){
  const fd=fs.openSync(path.join(root,'models.pack'),'r');
  function bytes(at,size){
    assert(size>0&&size<32*1024*1024);
    const b=Buffer.allocUnsafe(size);
    assert.equal(fs.readSync(fd,b,0,size,at),size);
    return b;
  }
  const keys=new Set([rigid,...types.map(t=>atlas+t+'.dds')]),out=new Map();
  try{
    const h=bytes(0,24),start=24+h.readUInt32LE(12),index=bytes(start,h.readUInt32LE(20));
    assert.equal(h.toString('ascii',0,4),'PFH0');
    let at=start+index.length;
    for(let i=0;i<index.length;){
      const n=index.readUInt32LE(i),end=index.indexOf(0,i+4);
      assert(end>i+4);
      const key=index.toString('ascii',i+4,end);
      if(keys.has(key)){
        assert(!out.has(key));
        out.set(key,bytes(at,n));
      }
      i=end+1;at+=n;
    }
  }finally{fs.closeSync(fd)}
  assert.equal(out.size,keys.size);
  assert.equal(digest(out.get(rigid)),'67899024bb48d600c8386aee496495a4ffa065b9625a904be0a22348ac49aa06');
  return out;
}

function cursor(mesh,start=0){
  let p=start;
  const u=()=>{const x=mesh.readUInt32LE(p);p+=4;return x};
  const f=()=>{const x=mesh.readFloatLE(p);p+=4;assert(Number.isFinite(x));return x};
  const skip=n=>{p+=n;assert(p<=mesh.length)};
  function s(){
    const n=2*mesh.readUInt16LE(p);p+=2;
    const x=mesh.toString('utf16le',p,p+n);skip(n);return x;
  }
  const vec=()=>[f(),f(),f()];
  function props(){
    for(const width of [4,16])for(let n=u();n>0;n--){s();skip(width)}
  }
  function indices(n,count){
    assert(n>0&&n%3===0);
    const t=Array.from({length:n},u);
    assert(t.every(i=>i<count));return t;
  }
  return {u,f,s,skip,vec,props,indices,at:()=>p};
}
function body(mesh,selectedNames=names){
  const {u,f,s,skip,vec,props,indices,at}=cursor(mesh);
  assert.equal(u(),0x12345678);assert.equal(u(),1);
  props();
  const list=Array.from({length:u()},()=>({name:s(),nv:u(),ni:u()})),out=[];
  for(const {name,nv,ni} of list){
    assert.equal(u(),nv);
    const selected=selectedNames.includes(name);
    const vertices=[];
    for(let i=0;i<nv;i++){
      if(!selected){skip(32);skip(u()*32+16);continue}
      const uv=[f(),f()],t=vec(),b=vec();
      const weights=Array.from({length:u()},()=>({id:u(),p:vec(),n:vec(),w:f()}));
      assert(weights.every(r=>r.id<41&&r.w>=0&&r.w<=1));
      assert(Math.abs(weights.reduce((sum,r)=>sum+r.w,0)-1)<1e-5);
      skip(16);vertices.push({uv,t,b,weights});
    }
    assert.equal(u(),ni);
    if(selected)out.push({name,material:0,vertices,indices:indices(ni,nv)});
    else skip(ni*4);
  }
  assert.equal(u(),0);assert.equal(at(),mesh.length);
  assert.deepEqual(out.map(o=>o.name).sort(),[...selectedNames].sort());
  return out;
}
function attachment(mesh,name){
  // Each rigid part stores its bone index and local offset. The musket and
  // bayonet both use Weapon1. No hand-authored shift or rescaling.
  const label=Buffer.from(name,'utf16le'),start=mesh.indexOf(label)-10;
  assert(start>=0&&mesh.lastIndexOf(label)===start+10);
  const {u,f,s,vec,skip,props,indices}=cursor(mesh,start);
  assert.equal(u(),0x12345678);assert.equal(u(),5);
  assert.equal(s(),name);
  const bone=u();assert(bone<41);
  for(const type of types){skip(1);assert.equal(s(),'equip_'+type)}
  skip(2);props();
  const count=u();assert(count>0&&count<1024);
  const vertices=Array.from({length:count},()=>{
    const p=vec(),n=vec(),uv=[f(),f()],t=vec(),b=vec();
    skip(24);
    return {uv,t,b,weights:[{id:bone,p,n,w:1}]};
  });
  return {name,bone,material:1,vertices,indices:indices(u(),count)};
}

function fit(parts,clip,frame){
  const {p,q}=world(clip.rig,clip.frames[frame]);
  const axes=q.map(r=>basis.map(axis=>rotate(r,axis)));
  function apply(out,offset,b,v,w,translate=false){
    const [x,y,z]=axes[b];
    for(let k=0;k<3;k++)out[offset+k]+=w*(x[k]*v[0]+y[k]*v[1]+z[k]*v[2]+(translate?p[b][k]:0));
  }
  const surfaces=parts.map(part=>{
    const points=part.vertices.map(({uv,t,b,weights})=>{
      const v=new Float64Array(14);
      v[3]=uv[0];v[4]=uv[1];
      for(const {id,p,n,w} of weights){
        apply(v,0,id,p,w,true);apply(v,5,id,n,w);
      }
      apply(v,8,weights[0].id,t,1);apply(v,11,weights[0].id,b,1);
      return v;
    });
    return {points,indices:part.indices,material:part.material,name:part.name};
  });
  return {surfaces,p};
}

function load(options={}){
  const manifest=path.resolve(options.manifest||path.join(base,'manifest.json'));
  const {items,revision}=JSON.parse(fs.readFileSync(manifest,'utf8'));
  assert.match(revision,/^[a-f0-9]{16}$/);
  const item=items.find(r=>r.target===filename);assert.equal(item?.local,filename);
  const dir=path.join(path.dirname(manifest),revision);
  const pack=read(path.join(dir,filename));
  assert.equal(pack.length,item.size);assert.equal(digest(pack),item.sha256);
  const files=unpack(pack),audit=JSON.parse(fs.readFileSync(path.join(dir,'audit.json'),'utf8'));
  const action=files.get(audit.motion.target);
  assert.equal(digest(action),movement,'Expected the authored Bayonet 01 clip');
  assert.equal(audit.motion.sha,movement);
  const clip=decode(action);
  assert.deepEqual([clip.rig.length,clip.frames.length,clip.fps],[41,41,20]);
  assert.equal(clip.rig[1].name,'Weapon1');assert.equal(clip.rig[19].name,'Head');
  const models=options.data||data;
  verifyNative(files,models);
  const stock=equipment(models);
  const parts=body(files.get('unitmodels\\svea_upl_rank_lod1.variant_weighted_mesh'));
  for(const name of weapon)parts.push(attachment(stock.get(rigid),name));
  const materialHashes={};
  const materials=[[files,cloth],[stock,atlas]].map(([source,prefix])=>Object.fromEntries(types.map(type=>{
    const key=prefix+type+'.dds',bytes=source.get(key);
    const hash=digest(bytes);
    if(prefix===cloth)assert.equal(hash,audit.wardrobe.find(r=>r.path===key)?.sha256);
    materialHashes[path.win32.basename(key)]=hash;
    return [type,bytes];
  })));
  const triangles=parts.reduce((n,g)=>n+g.indices.length/3,0);
  const info={revision,pack:item.sha256,clip:movement,materialHashes,triangles,head,hat,weapon};
  return {info,materials,pose:f=>fit(parts,clip,f)};
}
module.exports={load,body,equipment,attachment,rigid,atlas,types,cursor};
