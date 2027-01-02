'use strict';
// Verify selected pixels by intersecting a 3D ray with the planes of all
// triangles. These tests do not share the rasterizer's 2D edge functions.
const assert=require('node:assert/strict');
const {dot,sub,scale,cross,add}=require('../../../melee/motion.cjs');
const {face}=require('../../../melee/thrust/coat.cjs');
const {skin}=require('../../../melee/belts/measure.cjs');
const {camera,compare,encode,decode}=require('./sample.cjs');
function shape(part,rig){
 const ps=skin(part,rig),ix=part.indices,tris=[];
 for(let k=0;k<ix.length;k+=3){
  const f=face(ps[ix[k]],ps[ix[k+1]],ps[ix[k+2]]);
  if(f.sq>1e-22)tris.push(f);
 }
 return tris;
}
function hits(tris,start,direction){
 const out=[];
 for(const t of tris){
  const k=dot(t.u,direction);
  if(Math.abs(k)<1e-14)continue;
  const depth=dot(sub(t.v[0],start),t.u)/k;
  const p=add(start,scale(direction,depth));
  let inside=true;
  for(let j=0;j<3;j++){
   const a=t.v[j],b=t.v[(j+1)%3];
   if(dot(t.u,cross(sub(b,a),sub(p,a)))<0){inside=false;break;}
  }
  if(inside)out.push([depth,Math.sign(k)]);
 }
 return out.sort((a,b)=>b[0]-a[0]);
}
function expected(coat,leg,p,z){
 const t=hits(coat,p,z),l=hits(leg,p,z);
 if(!l.length&&!t.length)return 0;
 if(!t.length)return 2;
 if(!l.length||t[0][0]>=l[0][0])return 1;
 if(t[0][1]<0||l[0][1]<0||l.length<2||l[1][1]>0)return 2;
 return l[0][0]-t[0][0]>.002&&t[0][0]-l[1][0]>.002?3:2;
}
function audit(body,legs,rig){
 const coat=shape(body,rig),trousers=shape(legs,rig);
 return (raw,cam,counts,record)=>{
  const remaining=counts.map(n=>[Math.floor(n*.28),Math.floor(n*.71)]);
  const pos=[0,0,0,0];
  for(let i=0;i<raw.length;i++){
   const key=raw[i],index=pos[key]++;
   if(!remaining[key].includes(index))continue;
   assert.equal(expected(coat,trousers,cam.ray(i),cam.z),key,'Ray test at '+i);
   record[key]++;
  }
  assert.deepEqual(pos,counts);
 };
}
function controls(){
 const bone={o:[0,0,0],axes:[[1,0,0],[0,1,0],[0,0,1]]};
 const rig=new Array(6).fill(bone),cam=camera(rig,0,100);
 const quad=(...rows)=>{
  const vertices=[],indices=[];
  for(const [z,reverse] of rows){
   const i=vertices.length;
   for(const [x,y] of [[-.1,-.5],[.1,-.5],[.1,.1],[-.1,.1]])
    vertices.push({weights:[{id:0,p:[x,y,z],w:1}]});
   const order=[i,i+1,i+2,i,i+2,i+3];
   indices.push(...(reverse?order.reverse():order));
  }
  return {vertices,indices};
 };
 const cases=[
  [quad([0]),quad([.01],[-.01,1]),3],
  [quad([0]),quad([.01]),2],
  [quad([0]),quad([.01],[-.01]),2],
  [quad([0,1]),quad([.01],[-.01,1]),2],
  [quad([0]),quad([.001],[-.01,1]),2],
  [quad([0]),quad([.01],[-.001,1]),2],
  [quad([0]),quad([.04],[.01,1]),2],
  [quad([0]),quad([-.01],[-.03,1]),1],
  [quad([.02],[0]),quad([.01],[-.01,1]),1]
 ];
 for(const [body,leg,truth] of cases){
  const {raw}=compare(body,leg,rig,cam);
  // This column misses the shared diagonal of the synthetic rectangles.
  const i=cam.w*43+71;
  assert.equal(raw[i],truth);
  assert.equal(expected(shape(body,rig),shape(leg,rig),cam.ray(i),cam.z),truth);
  assert.deepEqual(decode(encode(raw),raw.length),raw);
 }
 const tile=Uint8Array.from({length:1000},(_,i)=>i%4);
 assert.deepEqual(decode(encode(tile),tile.length),tile);
 assert.throws(()=>decode(encode(tile),999));
 assert.throws(()=>decode(encode(tile),1001));
 return cases.length;
}
module.exports={audit,controls};
if(require.main===module)console.log(controls(),'depth controls passed');
