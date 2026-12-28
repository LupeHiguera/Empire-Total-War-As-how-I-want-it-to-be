'use strict';
// Only aggregate quantities leave this module. Neither meshes nor motion tracks
// are exported. The checks deliberately target Empire's human clip layout.
const assert=require('node:assert/strict');
const round=x=>Number(x.toFixed(5));
const mul=([x,y,z,w],[a,b,c,d])=>[
  w*a+x*d+y*c-z*b, w*b-x*c+y*d+z*a, w*c+x*b-y*a+z*d, w*d-x*a-y*b-z*c
];
const rotate=(q,t)=>mul(mul(q,[...t,0]),[-q[0],-q[1],-q[2],q[3]]).slice(0,3);

function header(b){
  assert(b.length>=16,'Truncated clip header');
  const hz=b.readFloatLE(0), duration=b.readFloatLE(4), count=b.readUInt32LE(8);
  assert(hz>0 && hz<=240 && duration>=0 && duration<600 && count>0 && count<=256,'Unexpected clip format');
  let p=12;
  const bones=[];
  for(let i=0;i<count;i++){
    const n=2*b.readUInt16LE(p);p+=2;
    assert(n>0 && n<=512 && p+n+4<=b.length,'Invalid bone name length');
    const name=b.toString('utf16le',p,p+n);p+=n;
    const parent=b.readInt32LE(p);p+=4;
    assert(parent>=-1 && parent<i,'Invalid parent');
    bones.push({name,parent});
  }
  const frames=b.readUInt32LE(p);p+=4;
  assert(frames>=1 && Math.abs((frames-1)-duration*hz)<0.01,'Inconsistent duration');
  const stride=count*40;
  assert(p+frames*stride+4<=b.length,'Truncated transforms');
  return {hz,seconds:round(duration),frames,bones,p,stride};
}

function markers(b){
  const {frames,p,stride}=header(b);
  let at=p+frames*stride;
  function count(){
    const n=b.readUInt32LE(at);at+=4;
    assert(n<=256,'Too many tags or values');
    return n;
  }
  function text(){
    const size=b.readUInt16LE(at)*2;at+=2;
    assert(at+size<=b.length,'Truncated tag');
    const value=b.toString('utf16le',at,at+size);at+=size;
    return value;
  }
  const result={};
  for(let i=count();i>0;i--){
    const [key,...values]=Array.from({length:count()},text);
    if(!/^(FIRE|IMPACT)_(TIME|POSITION)$/.test(key))continue;
    assert.equal(values.length,key.endsWith('_TIME')?1:3);
    assert(values.every(x=>x.trim()!==''&&Number.isFinite(Number(x))),'Bad marker');
    assert(!Object.hasOwn(result,key),'Duplicate marker');
    if(key.endsWith('_TIME'))result[key]=Number(values[0]);
    else result[key+'_Y']=Number(values[1]);
  }
  assert.equal(at,b.length,'Unexpected event suffix');
  return result;
}

function idleMotion(b){
  const {hz,seconds,frames,bones,p,stride}=header(b);
  const indices=['Hips','LeftFoot','RightFoot'].map(s=>bones.findIndex(bone=>bone.name===s));
  assert(indices.every(i=>i!==-1) && bones[indices[0]].parent===-1,'Human skeleton required');
  const active=new Set();
  for(const j of indices){
    let i=j;
    while(bones[i].parent!==-1){active.add(i);i=bones[i].parent;}
    assert.equal(i,indices[0],'Foot does not descend from hips');
    active.add(i);
  }
  const chain=[...active].sort((a,b)=>a-b);
  const span=()=>({min:Infinity,max:-Infinity,maxStep:0,first:null,last:null});
  const hip=span(),foot=span();
  function observe(range,y){
    range.min=Math.min(range.min,y);range.max=Math.max(range.max,y);
    if(range.last!==null)range.maxStep=Math.max(range.maxStep,Math.abs(y-range.last));
    else range.first=y;
    range.last=y;
  }
  const summarise=r=>({range:round(r.max-r.min),maxStep:round(r.maxStep),endGap:round(Math.abs(r.last-r.first))});
  for(let f=0;f<frames;f++){
    const at=p+f*stride,pose=[];
    for(const i of chain){
      const off=at+i*40;
      const t=[0,4,8].map(d=>b.readFloatLE(off+d));
      const q=[12,16,20,24].map(d=>b.readFloatLE(off+d));
      const length=Math.hypot(...q);
      assert(t.every(Number.isFinite)&&Math.abs(1-length)<.01,'Invalid clip transform');
      // Use a rigid approximation. The final three floats are unclassified.
      const rot=q.map(v=>v/length);
      const parent=pose[bones[i].parent];
      pose[i]=parent?{t:rotate(parent.q,t).map((v,j)=>v+parent.t[j]),q:mul(parent.q,rot)}:{t,q:rot};
    }
    const [hips,left,right]=indices.map(i=>pose[i].t[1]);
    observe(hip,hips);
    observe(foot,Math.min(left,right));
  }
  return {hz,seconds,frames,hipY:summarise(hip),lowerFootY:summarise(foot)};
}
module.exports={header,idleMotion,markers,mul,rotate};
