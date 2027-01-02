'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),os=require('node:os');
const {load}=require('../../../melee/belts/mesh.cjs');
const {save,local}=require('../../../company/local.cjs');
const {digest}=require('../../../../coordination/variant.cjs');
const {readStable}=require('../../../replays/reader.cjs');
const {at,camera,compare,angles,moves,encode,decode,model}=require('./sample.cjs');
const {controls,audit}=require('./verify.cjs');
const location='coordination/orders/stance/';
const folder=path.resolve(local,location);
const limit=16*1024*1024;
function measure(){
 const src=load(),items=[],images=[],poses=[];
 const stats={controls:controls(),referenceHits:[],independent:[0,0,0,0],checks:0,grid:0,fine:0,reference:0,
  lowChange:0,highChange:0,largestGridDiff:0,largestFineDiff:0,largestMid:0};
 for(const [name,title] of moves){
  const c=src.movements[name]||src.clips[name],frames=c.frames.length;
  const times=Array.from({length:5},(_,j)=>Math.round(j*(frames-1)/4));
  assert.equal(new Set(times).size,5);
  poses.push({name,title,frames,times});
  for(const frame of times){
   const rig=at(src,name,frame);
   for(const level of [1,2,3,4]){
    for(const coat of [1,2]){
     const {body,legs}=model(src,level,coat);
     const validate=audit(body,legs,rig);
     for(const angle of angles){
      const cam=camera(rig,angle,200);
      const {raw,counts,red,thin,far}=compare(body,legs,rig,cam);
      assert(thin>=red&&red>=far);stats.checks++;
      validate(raw,cam,counts,stats.independent);
      const code=encode(raw);
      assert.deepEqual(decode(code,raw.length),raw);
      const coarse=compare(body,legs,rig,camera(rig,angle,100)).red;
      const mid=frame===times[2];
      const fine=mid?compare(body,legs,rig,camera(rig,angle,400)).red:null;
      stats.grid++;
      stats.lowChange+=thin!==red?1:0;stats.highChange+=far!==red?1:0;
      stats.largestGridDiff=Math.max(stats.largestGridDiff,Math.abs(coarse-red));
      if(mid){
       stats.fine++;
       stats.largestFineDiff=Math.max(stats.largestFineDiff,Math.abs(red-fine));
       stats.largestMid=Math.max(stats.largestMid,red);
      }
      items.push({name,level,coat,frame,angle,red,coarse,fine,thin,far});
      images.push(code);
     }
    }
   }
  }
 }
 for(const level of [1,2,3,4]){
  for(const coat of [1,2]){
   const {body,legs}=model(src,level,coat);
   const bind=src.bind.map(b=>({o:b.o,axes:[[1,0,0],[0,1,0],[0,0,1]].map(p=>b.rotate(p))}));
   for(const angle of angles){
    const n=compare(body,legs,bind,camera(bind,angle,200)).red;
    if(n>0){
     const two=compare(body,legs,bind,camera(bind,angle,400)).red;
     stats.referenceHits.push([level,coat,angle,n,two]);
    }
    stats.reference++;
   }
  }
 }
 const mean=values=>Math.round(values.reduce((a,b)=>a+b,0)*10/values.length)/10;
 const middle=poses.map(({name,title,times})=>{
  const rows=items.filter(t=>t.name===name&&t.frame===times[2]);
  const levels=[1,2,3,4].map(level=>[1,2].map(coat=>{
   const subset=rows.filter(t=>t.level===level&&t.coat===coat);
   assert.deepEqual(subset.map(t=>t.angle),angles);
   return mean(subset.map(t=>t.red));
  }));
  return {name,title,frame:times[2],levels};
 });
 stats.largestFineDiff=+stats.largestFineDiff.toFixed(2);
 assert.equal(stats.checks,3200);assert.equal(stats.grid,3200);assert.equal(stats.fine,640);
 assert.equal(stats.reference,64);
 assert.deepEqual(stats.referenceHits,[[4,2,0,.25,.19]]);
 return {report:{stats,poses,angles,middle,items},images};
}
function confirm(r){
 assert.deepEqual(r.stats.independent,[6400,6400,6400,2282]);
 assert.equal(r.items.filter(t=>t.red>0).length,1184);
 assert.deepEqual([r.stats.largestGridDiff,r.stats.largestFineDiff],[9.75,2.37]);
 const knees=r.middle.find(t=>t.name==='kneel_fire_mid');
 assert.deepEqual(knees.levels,[[77.8,16.3],[6.3,8.9],[12.3,13.2],[92.5,2.5]]);
 assert.deepEqual(r.items.filter(t=>t.name===knees.name&&t.frame===16&&t.level===1&&t.angle===-90)
  .map(t=>[t.red,t.fine]),[[215.5,214.44],[0,0]]);
 for(const t of r.items)if(t.name==='fire_med'&&t.level===1)assert.equal(t.red,0);
 const mid=name=>r.middle.find(t=>t.name===name).levels[0];
 assert.deepEqual(mid('fire_med'),[0,0]);
 assert.deepEqual(mid('reload_01'),[0,0]);
 assert.deepEqual(mid('kreload'),[56.3,35.2]);
 assert.deepEqual(mid('E'),[147.1,0]);
 assert.deepEqual(mid('stock'),[116.8,7.5]);
 assert.deepEqual(mid('patch'),[110.7,0]);
}
function page(report,images){
 const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replaceAll('\r','');
 const code=read('view.js');
 new (require('node:vm').Script)(code);
 const data=JSON.stringify({report,images}).replaceAll('<','\\u003c');
 const html=read('index.html').replace('{{script}}',()=>code).replace('{{payload}}',()=>data);
 assert(!/https?:\/\/|[A-Z]:\\|\.dds\b|\.anim\b|\.mp3\b|\.pack\b|<img|<iframe|<script src|<audio|<video|\{\{\w+\}\}/i.test(html));
 assert(Buffer.byteLength(html)<=limit);
 return html;
}
function write({report,images}){
 confirm(report);
 const html=page(report,images),sha=digest(html);
 const index=save(location+'index.html',html);
 const json=save(location+'report.json',JSON.stringify({...report,page:sha})+'\n');
 assert.equal(digest(readStable(index,limit)),sha);
 assert.equal(JSON.parse(readStable(json,limit)).page,sha);
 console.log('Skirt study • '+report.stats.checks+' projections, '+report.stats.independent.reduce((n,b)=>n+b,0)+' direct rays. '+sha.slice(0,16));
}
if(require.main===module){
 try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL);}catch{}
 write(measure());
}
module.exports={measure,confirm,write,page,folder,location,limit};
