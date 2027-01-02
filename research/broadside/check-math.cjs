'use strict';
const assert=require('node:assert/strict');
const {gap2,contact,direction}=require('./geometry.cjs');
const sub=(p,q)=>p.map((x,i)=>x-q[i]),dot=(p,q)=>p.reduce((s,v,i)=>s+v*q[i],0);
const at=(p,q,x)=>p.map((v,i)=>v+(q[i]-v)*x);
const magnitude=p=>Math.hypot(...p);
function edge(p,a,b){
  const u=sub(b,a);
  const t=dot(u,sub(p,a))/(dot(u,u)||1);
  return magnitude(sub(p,at(a,b,Math.min(1,Math.max(t,0)))));
}
// Independent slow reference. Project one point using the triangle Gram
// matrix and minimize the distance along the segment by convex search.
function referencePoint(p,[a,b,c]){
  const u=sub(b,a),v=sub(c,a),w=sub(p,a);
  const x=dot(u,u),y=dot(v,v),z=dot(u,v),d=x*y-z*z;
  const t=(y*dot(u,w)-z*dot(v,w))/d,s=(x*dot(v,w)-z*dot(u,w))/d;
  if(d>0&&t>=0&&s>=0&&t+s<=1)return magnitude(w.map((k,i)=>k-t*u[i]-s*v[i]));
  return Math.min(edge(p,a,b),edge(p,b,c),edge(p,c,a));
}
function reference(p,q,face){
  let low=0,high=1;
  const f=t=>referencePoint(at(p,q,t),face);
  for(let i=0;i<48;i++){
    const left=(2*low+high)/3,right=(low+2*high)/3;
    if(f(left)<f(right))high=right;else low=left;
  }
  return Math.min(f(0),f(1),f((low+high)/2));
}
function check(){
  const a=[0,0,0],b=[1,0,0],c=[0,1,0],face=[a,b,c];
  assert.equal(gap2(a,b,c,[1,1,0]),1);
  assert.equal(gap2(a,b,[2,0,0],[4,0,0]),1);
  assert.equal(gap2(a,b,[.25,0,0],[.75,0,0]),0);
  assert.equal(gap2(c,c,a,b),1);
  assert.equal(gap2(b,b,c,c),2);
  assert.equal(gap2(a,b,[.5,-1,0],[.5,1,0]),0);
  assert(contact([.2,.2,-1],[.2,.2,1],0,face));
  assert(contact([.2,.2,.1],[.2,.2,.2],.1,face));
  assert(!contact([.2,.2,.1],[.2,.2,.2],.099,face));
  assert(contact([-.3,.1,0],[-.3,.8,0],.3,face));
  assert(contact([.8,.8,0],[.8,.8,0],.425,face));
  assert(!contact([.8,.8,0],[.8,.8,0],.42,face));
  assert(contact([-1,.2,0],[1,.2,0],0,face));
  assert(contact([-1,-1,0],a,0,[a,a,a]));
  assert(!contact([1,0,0],[2,0,0],.4,[a,a,a]));
  let seed=19;
  const next=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32-.5)*5;
  const point=()=>[next(),next(),next()];
  for(let i=0;i<600;i++){
    const tri=[point(),point(),point()],p=point(),q=point();
    const r=reference(p,q,tri);
    assert(contact(p,q,r+1e-6,tri));
    assert(contact(q,p,r+1e-6,tri.slice().reverse()));
    if(r>1e-6)assert(!contact(p,q,r-1e-6,tri));
  }
  for(const h of [-16,-6,0,12])for(const b of [-8,0,6,16])for(const side of [1,-1]){
    const d=direction(side,h,b);
    assert(Math.abs(magnitude(d)-1)<1e-12);
    const tilt=h*Math.PI/180;
    assert(Math.abs(d[1]*Math.cos(tilt)-side*d[0]*Math.sin(tilt))<1e-12);
    assert.equal(Math.sign(d[0]),side);
  }
  return 600;
}
module.exports=check;
module.exports.reference=reference;
if(require.main===module)console.log(check()+' reference distances, degenerate edges, tangency and level aim passed.');
