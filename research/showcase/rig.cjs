'use strict';
const assert=require('node:assert/strict');
const add=(a,b,k=1)=>a.map((v,i)=>v+k*b[i]);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
function unit(a){
  const n=Math.hypot(...a);assert(n>1e-8);
  return a.map(v=>v/n);
}
function pose(b,frame=0){
  assert.equal(b.readUInt32LE(8),41);
  let at=12;
  const bones=Array.from({length:41},(_,i)=>{
    const n=2*b.readUInt16LE(at);at+=2;
    const name=b.toString('utf16le',at,at+n);at+=n;
    const parent=b.readInt32LE(at);at+=4;
    assert(parent>=-1&&parent<i);return {name,parent};
  });
  const count=b.readUInt32LE(at);at+=4;
  assert(Number.isInteger(frame)&&frame>=0&&frame<count);
  at+=frame*40*bones.length;
  assert.equal(bones[19].name,'Head');
  for(const bone of bones){
    const f=Array.from({length:7},(_,j)=>b.readFloatLE(at+j*4));at+=40;
    const q=f.slice(3),v=f.slice(0,3),parent=bones[bone.parent];
    assert(Math.abs(Math.hypot(...q)-1)<.001);
    const rot=p=>add(p,cross(q,add(cross(q,p),p,q[3])),2);
    bone.rotate=p=>parent?parent.rotate(rot(p)):rot(p);
    bone.o=parent?add(parent.o,parent.rotate(v)):v;
    bone.axes=[[1,0,0],[0,1,0],[0,0,1]].map(bone.rotate);
  }
  return bones;
}

module.exports={pose,add,dot,cross,unit};
