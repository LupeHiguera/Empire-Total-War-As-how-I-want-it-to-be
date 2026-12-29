'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),os=require('node:os');
const {createCanvas}=require('@napi-rs/canvas');
const {local,game}=require('../../company/local.cjs');
const {resources,acts}=require('../studio.cjs');
const {pose}=require('../rig.cjs');
const {wardrobe,texture}=require('../wardrobe.cjs');
const {render,dds,solid}=require('../raster.cjs');
const {catalog}=require('../../animation/audit.cjs');
const api=require('../../../build.cjs');
const {musicians}=require('./music.cjs');
const out=path.join(local,'showcase/livery');
function store(name,b){
  assert(/^[a-z-]+\.png$/.test(name));
  fs.mkdirSync(out,{recursive:true});
  for(const d of [local,path.dirname(out),out])assert(fs.lstatSync(d).isDirectory());
  const dest=path.join(out,name),old=fs.lstatSync(dest,{throwIfNoEntry:false});
  if(old)assert(old.isFile()&&old.nlink===1);
  fs.writeFileSync(dest,b);
}
async function variants(maps){
  const handles=[],roles=['fife','drum'];
  const poses=roles.map(id=>'animations\\men\\'+acts[id].replaceAll('/','\\')+'.anim');
  const mesh=(i,lod)=>'unitmodels\\euro_musician'+(i+1)+'_lod'+lod+'.variant_weighted_mesh';
  const names=new Set([...poses,...[0,1].flatMap(i=>[1,2,3,4].map(lod=>mesh(i,lod)))]);
  const files=new Map();
  try{
    for(const row of catalog(api,game,['models','anim'],handles,k=>names.has(k)))files.set(row.key,row.read());
  }finally{handles.forEach(fd=>fs.closeSync(fd))}
  assert.equal(files.size,names.size);
  const w=202,h=418,page=createCanvas(8*w,2*h+150),g=page.getContext('2d');
  g.fillStyle='#0e2130';g.fillRect(0,0,page.width,page.height);
  g.fillStyle='#f5e9d3';g.font='30px Georgia';g.fillText('Uppland  /  Alternate pattern pieces',20,38);
  g.fillStyle='#c9d5db';g.font='15px Segoe UI';g.textAlign='right';
  g.fillText('Original poses. Instruments omitted to expose seams. Top-resolution colour on every mesh.',page.width-20,37);
  for(const [i,id] of roles.entries()){
    const bones=pose(files.get(poses[i]));
    const material=Object.fromEntries(['diffuse','normal','gloss_map'].map(k=>[k,dds(maps.get(texture(id,k)))]));
    for(const lod of [1,2,3,4])for(const sleeve of [2,3]){
      const x=(4*i+lod-1)*w,y=(sleeve-2)*(h+42)+88;
      const selected=[];
      const tris=solid(files.get(mesh(i,lod)),bones,k=>{
        const index=Number(k.match(/\d+$/)?.[0]||1);
        const target=/_(arms|cuffs)/i.test(k)?sleeve:/_(body|legs)/i.test(k)?2:/_head/i.test(k)?3:1;
        if(index===target)selected.push(k);
        return index===target;
      });
      for(const part of ['arms','body','legs','cuffs','head'])assert.equal(selected.filter(k=>k.toLowerCase().includes('_'+part)).length,1);
      for(const v of new Set(tris.flat()))for(const j of [0,5,8,11])v[j]=-v[j];
      const view=render(tris,material,{w:303,h:627,zoom:281,cy:1.02,angle:sleeve===2 ? .22 : -.32,offset:i ? .04 : -.04});
      g.fillStyle='#7c929a';g.fillRect(x+1,y,w-2,h);
      g.drawImage(view,x,y,w,h);
      g.fillStyle='#e9c882';g.font='bold 13px Segoe UI';g.textAlign='center';
      g.fillText((i?'DRUM':'FIFE')+'    LOD '+lod+'    SLEEVE '+sleeve,x+w/2,y-13);
      await new Promise(resolve=>setTimeout(resolve,35));
    }
  }
  store('variants.png',page.toBuffer('image/png'));
}
async function proof(){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  const {maps:files}=wardrobe({livery:false});
  const {maps,report}=musicians(files,game),fit=resources(files);
  console.log(JSON.stringify(report));
  const cols=4,w=406,h=840;
  for(const [name,angles] of [['comparison',[0,0,0,0]],['angles',[.94,-1.75,.94,-1.75]]]){
    const c=createCanvas(w*cols,h+142),g=c.getContext('2d');
    g.fillStyle='#0e2130';g.fillRect(0,0,c.width,c.height);
    g.fillStyle='#f5e9d3';g.font='35px Georgia';g.fillText('Uppland  /  Field musicians',23,44);
    g.fillStyle='#dfbc75';g.font='bold 15px Segoe UI';g.textAlign='right';
    g.fillText('CLOTH FITTING     •     LOD 1',c.width-24,40);
    for(let i=0;i<cols;i++){
      const id=i<2?'fife':'drum',newCloth=i%2||name!=='comparison',x=w*i;
      const role=id==='fife'?'Fifer':'Drummer';
      const {faces,maps:surfaces,ground}=fit({id,head:1,coat:1,pose:id});
      if(newCloth)surfaces.diffuse=dds(maps.get('unitmodels\\textures\\svea_upl_'+id+'_diffuse.dds'));
      const sky=g.createRadialGradient(x+w/2,455,0,x+w/2,455,585);
      sky.addColorStop(0,'#a6b4b2');sky.addColorStop(1,'#3a5363');
      g.fillStyle=sky;g.fillRect(x,91,w,h);
      const offset=id==='drum'?(angles[i]<0?-.064:.064):0;
      const view=render(faces,surfaces,{w:609,h:1260,zoom:560,cy:ground+1.012,angle:angles[i],offset});
      g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
      g.drawImage(view,x,91,w,h);
      g.fillStyle='#e9c882';g.font='bold 15px Segoe UI';g.textAlign='center';
      const label=name==='comparison'?(newCloth?'Proposal':'Baseline'):(i%2?'Back quarter':'Front quarter');
      g.fillText(role+'   /   '+label,x+w/2,77);
      if(i){g.fillStyle='#0c1c28';g.fillRect(x,90,1,h)}
      await new Promise(resolve=>setTimeout(resolve,35));
    }
    g.fillStyle='#c9d5db';g.font='15px Segoe UI';g.textAlign='left';
    g.fillText('Local studio poses and props. Only the cloth colours change. Uniform interpretation for inspection.',23,h+122);
    g.textAlign='right';g.fillText('Original Empire heads and hands',c.width-23,h+122);
    store(name+'.png',c.toBuffer('image/png'));
  }
  await variants(maps);
}
if(require.main===module)proof().catch(e=>{console.error(e);process.exitCode=1});
