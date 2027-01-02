'use strict';
// An independent view test for a strap which could be entirely buried even
// when none of its edges pierce the cloth. Measure the outer centre line
// on the torso, skipping the shoulder and hip turns of the loop.
const assert=require('node:assert/strict');
const {add,scale,sub,len,dot}=require('../motion.cjs');
const {loop}=require('./fit.cjs');

const cuts=[[[3,8],[14,18]],[[1,5],[8,10]],[[1,5],[8,10]],[[1,3],[6,7]]];
function paths(model){
  const {belt,level}=model;
  const circuit=loop[level-1].map(pair=>pair.map(end=>end[0]));
  return cuts[level-1].map(([a,b])=>{
    const path=[circuit[a]];
    for(let i=a;i<b;i++){
      const side=circuit[i],next=circuit[i+1],quad=[...side,...next],tri=[];
      for(let k=0;k<belt.indices.length;k+=3){
        const t=belt.indices.slice(k,k+3);
        if(t.every(index=>quad.includes(index)))tri.push(t);
      }
      // The diagonal changes direction. Following just the row midpoints
      // can cut through a folded quad instead of travelling on the leather.
      assert.equal(tri.length,2);
      const diagonal=tri[0].filter(index=>tri[1].includes(index));
      assert.equal(diagonal.length,2);
      assert.equal(diagonal.filter(i=>side.includes(i)).length,1);
      assert.equal(diagonal.filter(i=>next.includes(i)).length,1);
      path.push(diagonal,next);
    }
    return path;
  });
}
function project(points,spine){
  const [up,across,forward]=spine.axes;
  return points.map(p=>[dot(p,across),dot(p,up),dot(p,forward)]);
}
function line(points,path){
  return path.map(([i,j])=>scale(add(points[i],points[j]),.5));
}
// Clip a segment against three projected edges and a depth threshold.
// Barycentric weights and interpolated depth vary affinely along the line.
function clip(p,q,a,b,c,sign,depth){
  const x=b[0]-a[0],y=b[1]-a[1],u=c[0]-a[0],v=c[1]-a[1];
  const d=x*v-y*u;
  if(Math.abs(d)<1e-12)return;
  function sides(r){
    const i=r[0]-a[0],j=r[1]-a[1];
    const s=(i*v-j*u)/d,t=(x*j-y*i)/d;
    return [s,t,1-s-t,sign*(a[2]+s*(b[2]-a[2])+t*(c[2]-a[2])-r[2])-depth];
  }
  const start=sides(p),end=sides(q);
  let lo=0,hi=1;
  for(let k=0;k<4;k++){
    const l=start[k],h=end[k];
    if(l<0&&h<0)return;
    if(l<0)lo=Math.max(lo,l/(l-h));
    if(h<0)hi=Math.min(hi,l/(l-h));
    if(hi-lo<1e-12)return;
  }
  return [lo,hi];
}
function union(ranges,visit){
  let total=0,last=0;
  for(const [a,b] of ranges.sort((u,v)=>u[0]-v[0])){
    const start=Math.max(a,last);
    if(visit&&b>start)visit(start,b);
    total+=Math.max(0,b-start);
    last=Math.max(last,b);
  }
  return total;
}
function covered(segments,cloth,indices,kind,sign,depth=.001,visit){
  let distance=0;
  for(let h=1;h<segments.length;h++){
    const p=segments[h-1],q=segments[h];
    const x=Math.min(p[0],q[0]),y=Math.min(p[1],q[1]),X=Math.max(p[0],q[0]),Y=Math.max(p[1],q[1]);
    const spans=[];
    for(let k=0;k<indices.length;k+=3){
      if(kind[k/3]!=='coat')continue;
      const a=cloth[indices[k]],b=cloth[indices[k+1]],c=cloth[indices[k+2]];
      if(x>Math.max(a[0],b[0],c[0])||y>Math.max(a[1],b[1],c[1])||
        X<Math.min(a[0],b[0],c[0])||Y<Math.min(a[1],b[1],c[1]))continue;
      const interval=clip(p,q,a,b,c,sign,depth);
      if(interval)spans.push(interval);
    }
    const show=visit?(start,end)=>visit(h,start,end):null;
    distance+=union(spans,show)*len(sub(q,p))*1000;
  }
  return Math.round(distance*100)/100;
}
function trace(look,paths,model,rig,collect){
  const world=collect&&paths.map(path=>line(look.belt.points,path));
  const belt=project(look.belt.points,rig[13]);
  const sides=paths.map(path=>line(belt,path));
  return look.coats.map(({shell,kind},i)=>{
    const cloth=project(shell.points,rig[13]);
    return sides.map((track,j)=>{
      // Take the endpoints on the actual posed leather. The projected
      // coordinates determine the fraction along each physical segment.
      const show=collect&&(function(h,a,b){
        const p=world[j][h-1],delta=sub(world[j][h],p);
        collect(i,j,add(p,scale(delta,a)),add(p,scale(delta,b)));
      });
      return covered(track,cloth,model.coats[i].indices,kind,j?-1:1,.001,show);
    });
  });
}

module.exports={paths,clip,union,covered,trace};
