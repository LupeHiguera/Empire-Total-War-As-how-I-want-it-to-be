'use strict';
const assert=require('node:assert/strict');
const {sub,dot}=require('../../spatial.cjs');
const {direction,contact}=require('../geometry.cjs');
const {face,interval}=require('./sweep.cjs');
const heels=[-6,-4,-2,0,2,4,6],bearings=[-8,-6,-4,-2,0,2,4,6,8];
const length=2.55;
// Model coordinates are across the hull, up, toward the bow. A positive
// heel lowers the chosen side. After rotation, the new X axis points down
// the bore, Y points up and Z points to the gunner's right on either side.
function frame(g,height,heel,bearing){
  assert(heels.includes(heel)&&bearings.includes(bearing));
  const side=Math.sign(g.x);
  assert(side&&height>.5&&height<.9);
  const d=direction(side,heel,bearing);
  const h=heel*Math.PI/180,b=bearing*Math.PI/180;
  const s=Math.sin(h),c=Math.cos(h),u=Math.sin(b),v=Math.cos(b);
  const y=[-side*s,c,0],z=[c*u,side*s*u,-side*v];
  const origin=[g.x,g.y+height,g.z];
  const local=p=>{
    const a=sub(p,origin);
    return [dot(a,d),dot(a,y)+height,dot(a,z)];
  };
  const world=p=>origin.map((a,k)=>a+p[0]*d[k]+(p[1]-height)*y[k]+p[2]*z[k]);
  return {d,y,z,origin,local,world};
}
// Select by face bounds rather than vertices. Even a triangle with all
// corners outside the box can cross the route. The largest norm we need
// is below 3.1 for both section views, all swept poses and the old capsule.
function neighbourhood(faces,g,h,allowEmpty=false){
  const r=3.1,center=[g.x,g.y+h,g.z];
  const box=center.map(a=>[a-r,a+r]);
  const near=[];
  outer:for(const tri of faces){
    const [a,b,c]=tri;
    for(let i=0;i<3;i++){
      if(Math.min(a[i],b[i],c[i])>box[i][1]||Math.max(a[i],b[i],c[i])<box[i][0])continue outer;
    }
    near.push(tri);
  }
  assert(allowEmpty||near.length>0);
  return near;
}
function transform(near,view){
  const convert=view.local,points=new Map();
  function point(p){
    if(!points.has(p))points.set(p,convert(p));
    return points.get(p);
  }
  return near.map(([a,b,c])=>face(point(a),point(b),point(c)));
}
function cut(lines,a,b,vertical,h){
  // Keep short line segments only. The browser receives measurements of
  // two central sections, with neither surfaces nor triangles.
  const x=a[0],y=a[vertical]-(vertical===1?h:0);
  const dx=b[0]-x,dy=b[vertical]-a[vertical];
  let lo=0,hi=1;
  function clip(q,v,min,max){
    if(v===0)return q>=min&&q<=max;
    const l=(min-q)/v,u=(max-q)/v;
    lo=Math.max(lo,Math.min(l,u));hi=Math.min(hi,Math.max(l,u));
    return hi>lo;
  }
  if(!clip(x,dx,-2.45,2.65)||!clip(y,dy,-.92,.92))return;
  const pair=t=>[Math.round((x+dx*t)*10000),Math.round((y+dy*t)*10000)];
  const p=pair(lo),q=pair(hi);
  if(p[0]===q[0]&&p[1]===q[1])return;
  const row=p[0]<q[0]||p[0]===q[0]&&p[1]<q[1]?[...p,...q]:[...q,...p];
  lines.set(row.join(','),row);
}
function section(surfaces,h,plan=false,depth=0){
  const vertical=plan?2:1,normal=plan?1:2,centre=(plan?h:0)+depth;
  const lines=new Map();
  for(const t of surfaces){
    if(t.x>2.65||t.X< -2.45)continue;
    if(plan?t.y>centre||t.Y<centre:t.z>centre||t.Z<centre)continue;
    const pts=[];
    for(let i=0;i<3;i++){
      const a=t.v[i],b=t.v[(i+1)%3],p=a[normal]-centre,q=b[normal]-centre;
      if(p===0)pts.push(a);
      if(p*q<0)pts.push(a.map((v,j)=>v+(b[j]-v)*p/(p-q)));
    }
    if(pts.length===2)cut(lines,pts[0],pts[1],vertical,h);
    else if(pts.length===3)for(let i=0;i<3;i++)cut(lines,pts[i],pts[(i+1)%3],vertical,h);
  }
  return [...lines.values()].flat();
}
function route(walls,near,view,h,profile,deck){
  // Compare the 2.55 test and its two radii with a point translated
  // from the mount to the muzzle and on to the end of the test line.
  const point=[0,h,0],zero=face(point,point,point);
  let first=Infinity;
  for(const tri of walls){
    if(tri.X<0||tri.x>length||tri.y>h||tri.Y<h||tri.z>0||tri.Z<0)continue;
    const span=interval(zero,tri);
    if(span&&span[1]>=0&&span[0]<=length)first=Math.min(first,Math.max(0,span[0]));
  }
  const p=view.origin;
  const hit=(l,r)=>{
    const q=p.map((v,i)=>v+view.d[i]*l);
    return near.some(t=>contact(p,q,r,t));
  };
  const which=l=>hit(l,0)?3:hit(l,profile.radius)?2:hit(l,[0,.14,.16,.18][deck])?1:0;
  const full=which(length),tip=which(profile.forward);
  assert(tip<=full);
  assert.equal(full===3,Number.isFinite(first),'Recheck the sight line');
  assert.equal(tip===3,first<=profile.forward,'Recheck the muzzle line');
  if(Number.isFinite(first)){
    assert(hit(first+.00001,0));
    if(first>.00001)assert(!hit(first-.00001,0));
  }
  return {full,tip,first:first===Infinity?null:+first.toFixed(6)};
}
module.exports={heels,bearings,length,frame,neighbourhood,transform,section,route};
