'use strict';
// Borrow the validated model and motion readers in memory. The private
// page receives measurements of a few landmarks, never vertex buffers.
const assert=require('node:assert/strict');
const {hash}=require('../../../build.cjs');
const {rotate}=require('../../animation/clips.cjs');
const {sub,dot}=require('../../spatial.cjs');
const {face,tree}=require('./sweep.cjs');
const {read}=require('../cannon.cjs');

const clips={
  idle:'54398490db23fb246a4e69b78983684368cfd31b367e7d6d98516e08fab9f0ab',
  fire:'718bd7dcfc936312dd4bfc6e4dac5d35214cbfab86dfc92ad980f73635b97e7d',
  finishfire:'82ea0d3161a21525288e5e663252b8d18ffb986a0441316850c03cfbc8d14104'
};
// Each digest checks the four detail levels in order.
const models={
  9:'7d19e8242a59ca72459b657d6ebf1c55e03413564c0a78b8b7efc2755fa0ba0f',
  12:'7be59e071e2b19f798c60ea72b54782ddd08c9e4f3ded67a0e7c793291bec6a3',
  18:'c9ed56e68cca09856472db8d6d6319401963ab78c8aae00e9951550ac025a59e',
  24:'528468663e1306c54cc252fe131b7117ad466f564016fa2c8e36690fa11a6bc1',
  32:'44df4b5a135036ae4ecf1a45e8c7699b336e3dd94f542a35cf493b738e803880'
};
const unit=[[1,0,0],[0,1,0],[0,0,1]];
const add=(a,b)=>a.map((v,k)=>v+b[k]);
const round=v=>+v.toFixed(7)||0;
// Second calculation of the rig. Accumulate row-major matrices directly
// from local channels, independently of the quaternion composition.
function verifyMatrices(b,h,rows){
  const times=(m,v)=>m.map(r=>dot(r,v));
  const columns=m=>unit.map(e=>times(m,e));
  let worst=0;
  for(const [i,frame] of rows.entries()){
    const chain=[];
    for(const [j,{parent}] of h.bones.entries()){
      const at=h.p+i*h.stride+j*40;
      const v=Array.from({length:7},(_,k)=>b.readFloatLE(at+4*k));
      const a=v.slice(3),qnorm=Math.hypot(...a);
      const [x,y,z,w]=a.map(k=>k/qnorm);
      let m=[
        [1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],
        [2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],
        [2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]
      ],p=v.slice(0,3);
      if(parent>=0){
        const prev=chain[parent];
        p=add(times(prev.m,p),prev.p);
        const cols=columns(m);
        m=prev.m.map(row=>cols.map(col=>dot(row,col)));
      }
      chain.push({m,p});
      const other=frame[j];
      worst=Math.max(worst,Math.hypot(...sub(p,other.t)));
      for(const e of unit)worst=Math.max(worst,Math.hypot(...sub(times(m,e),rotate(other.q,e))));
    }
  }
  assert(worst<1e-10,'Independent cannon matrices disagree');
  return rows.length*h.bones.length;
}
function collect(data){
  const tracks={},guns={};
  let matrices=0;
  const files=read(data,{
    motion(name,b,h,rows){
      assert.equal(hash(b),clips[name],'Changed naval motion. Review the trace.');
      assert.equal(h.bones[3].name,'bone_barrel');
      matrices+=verifyMatrices(b,h,rows);
      tracks[name]=rows;
    },
    barrel(w,level,digest,points,indices,lip,carriage){
      if(!Object.hasOwn(models,w))return;
      assert.equal(new Set(indices).size,points.length);
      const list=guns[w]??=[];
      assert.equal(level,list.length+1);
      list.push({points,indices,lip,digest,carriage});
    }
  });
  for(const [key,stamp] of Object.entries(models)){
    assert.equal(hash(guns[key].map(v=>v.digest).join('\n')),stamp,'Review the barrel models');
  }
  const {idle,fire,finishfire}=tracks;
  assert.deepEqual([idle.length,fire.length,finishfire.length,matrices],[7,21,107,675]);
  assert.deepEqual(idle[0][3],fire[0][3]);
  const samples=[...fire,...finishfire],poses=samples.map(r=>r[3]);
  // Group only exact repeats of rotation and transverse position. Several
  // return frames have different distances along one and the same axis.
  const byPose=new Map();
  for(const [index,p] of poses.entries()){
    const key=JSON.stringify([...p.q,p.t[0],p.t[1]]);
    if(!byPose.has(key))byPose.set(key,{p,frames:[]});
    byPose.get(key).frames.push({index,shift:p.t[2]});
  }
  const groups=[...byPose.values()];
  assert.equal(groups.length,23);
  return {...files,poses,groups,guns,matrices,samples};
}
// Pose the complete indexed metal group, including its rear and trunnions.
// The axial translation is accounted for separately in the interval lookup.
function barrel({points,indices},p){
  const v=points.map(t=>{
    const [x,y,z]=rotate(p.q,t);
    return [z,y+p.t[1],x+p.t[0]];
  });
  const faces=[];
  for(let i=0;i<indices.length;i+=3)faces.push(face(v[indices[i]],v[indices[i+1]],v[indices[i+2]]));
  return tree(faces);
}
// Coarse instrument traces for the diagram. At equal distances between
// the two axial extremes, take the vertical and transverse span on the
// indexed edges. These outer spans can bridge holes in the metal. Only
// the full triangle calculation above decides contact.
function contour({points,indices},p){
  const v=points.map(t=>{
    const [x,y,z]=rotate(p.q,t);
    return [z,y+p.t[1],x+p.t[0]];
  });
  const x=v.map(p=>p[0]),lo=Math.min(...x),hi=Math.max(...x);
  const n=28,edges=new Map();
  for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
    const a=indices[i+j],b=indices[i+(j+1)%3];
    const id=Math.min(a,b)*v.length+Math.max(a,b);
    if(!edges.has(id))edges.set(id,x[a]<x[b]?[v[a],v[b]]:[v[b],v[a]]);
  }
  const data=[lo,hi],cuts=Array.from({length:n+1},()=>[Infinity,-Infinity,Infinity,-Infinity]);
  for(const [a,b] of edges.values()){
    const start=Math.max(0,Math.ceil(n*(a[0]-lo)/(hi-lo)-1e-8));
    const end=Math.min(n,Math.floor(n*(b[0]-lo)/(hi-lo)+1e-8));
    for(let i=start;i<=end;i++){
      const d=b[0]-a[0],s=lo+i*(hi-lo)/n;
      const t=d===0?0:Math.min(1,Math.max(0,(s-a[0])/d));
      const h=a[1]+t*(b[1]-a[1]),w=a[2]+t*(b[2]-a[2]);
      const c=cuts[i];
      c[0]=Math.min(c[0],h);c[1]=Math.max(c[1],h);
      c[2]=Math.min(c[2],w);c[3]=Math.max(c[3],w);
      if(d===0){
        c[0]=Math.min(c[0],b[1]);c[1]=Math.max(c[1],b[1]);
        c[2]=Math.min(c[2],b[2]);c[3]=Math.max(c[3],b[2]);
      }
    }
  }
  data.push(...cuts.flat());
  assert(data.every(Number.isFinite));
  return data.map(x=>Math.round(x*1e5)||0);
}
function series(state,weight){
  const pieces=state.guns[weight];
  const zero=state.poses[0];
  const {height,forward,radius}=pieces[0].lip;
  const [x,y,z,w]=zero.q;
  const center=rotate([-x,-y,-z,w],sub([0,height,forward],zero.t));
  const rear=Math.min(...pieces[0].points.map(v=>rotate(zero.q,v)[2]+zero.t[2]));
  // The muzzle centre is a fixed point in the metal. Do not choose a new
  // highest vertex at each pose. Keep the two clips separate in the UI.
  const samples=state.poses.map(p=>{
    const tip=add(rotate(p.q,center),p.t);
    const axis=rotate(p.q,[-1,0,0]);
    return [tip[2],tip[1],tip[0],p.t[2],p.t[1],
      Math.atan2(axis[1],axis[2])*180/Math.PI].map((v,i)=>i===3?v:round(v));
  });
  assert(Math.abs(samples[0][0]-forward)<1e-6&&Math.abs(samples[0][1]-height)<1e-6);
  return {height:round(height),forward:round(forward),radius:round(radius),rear:round(rear),
    triangles:pieces.map(p=>p.indices.length/3),samples,
    contours:pieces.map(piece=>state.groups.map(g=>contour(piece,g.p)))};
}
function prepare(state,weight){
  return state.guns[weight].map(piece=>state.groups.map(({p,frames})=>{
    const body=barrel(piece,p);
    const xs=frames.map(v=>v.shift),lo=Math.min(...xs),hi=1+Math.max(...xs);
    assert(body.x+lo>=-2.1&&body.X+hi<=2.1&&body.y>.45&&body.Y<1.1&&body.z>-.4&&body.Z<.4);
    return {body,frames,lo,hi};
  }));
}
module.exports={collect,series,prepare,barrel,contour,clips,models,verifyMatrices};
