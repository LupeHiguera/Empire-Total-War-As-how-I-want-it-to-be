'use strict';
// In the sight frame a change of mounting position moves every point
// by the same distance along X. Y is up and Z is across the barrel.
// For one fixed pose, find the complete interval of translations at
// which each pair of closed triangles meets. Never interpolate time here.
const assert=require('node:assert/strict');
const margin=1e-9,edgeTolerance=2e-10;
const tickCount=1000;
const box=()=>({x:Infinity,y:Infinity,z:Infinity,X:-Infinity,Y:-Infinity,Z:-Infinity});
function extend(b,t){
  b.x=Math.min(b.x,t.x);b.X=Math.max(b.X,t.X);
  b.y=Math.min(b.y,t.y);b.Y=Math.max(b.Y,t.Y);
  b.z=Math.min(b.z,t.z);b.Z=Math.max(b.Z,t.Z);
}
function face(a,b,c){
  return {v:[a,b,c],
    x:Math.min(a[0],b[0],c[0]),X:Math.max(a[0],b[0],c[0]),
    y:Math.min(a[1],b[1],c[1]),Y:Math.max(a[1],b[1],c[1]),
    z:Math.min(a[2],b[2],c[2]),Z:Math.max(a[2],b[2],c[2])};
}
function tree(faces){
  assert(faces.length>0);
  const b=box();
  for(const t of faces)extend(b,t);
  if(faces.length<=8){b.faces=faces;return b;}
  const dx=b.X-b.x,dy=b.Y-b.y,dz=b.Z-b.z;
  const axis=dx>=dy&&dx>=dz?'x':dy>=dz?'y':'z';
  const upper=axis.toUpperCase();
  faces.sort((a,c)=>a[axis]+a[upper]-c[axis]-c[upper]);
  const n=faces.length>>1;
  b.left=tree(faces.slice(0,n));
  b.right=tree(faces.slice(n));
  return b;
}
// XY and XZ silhouettes alone are insufficient. Reject disjoint projected
// boxes and boxes outside the reachable longitudinal range first.
function apart(a,b,lo,hi){
  return a.Y+margin<b.y||a.y>b.Y+margin||a.Z+margin<b.z||a.z>b.Z+margin||
    a.X+hi+margin<b.x||a.x+lo>b.X+margin;
}
// Every point in the projected overlap contributes a longitudinal gap.
// Its extremes occur at a projected vertex or an edge crossing. Include
// vertices on edges explicitly for a face seen edge on, and collinear
// edges and points. A convex difference has no holes along a line.
function interval(a,b,withPoints=false){
  if(a.Y+margin<b.y||a.y>b.Y+margin||a.Z+margin<b.z||a.z>b.Z+margin)return null;
  let low=Infinity,high=-Infinity,left,right;
  function add(x,p,sign,q,t){
    if(x>=low&&x<=high)return;
    // Keep a point on the fixed triangle for each extreme. When the
    // supplied point belongs to the moving triangle, add the translation.
    let point;
    if(withPoints){
      point=q?[p[0]+t*(q[0]-p[0])+x,p[1]+t*(q[1]-p[1]),p[2]+t*(q[2]-p[2])]:
        [p[0]+(sign>0?x:0),p[1],p[2]];
    }
    if(x<low){low=x;left=point;}
    if(x>high){high=x;right=point;}
  }
  function corners(points,target,sign){
    const [o,p,q]=target;
    const y=p[1]-o[1],z=p[2]-o[2],h=q[1]-o[1],k=q[2]-o[2],area=y*k-z*h;
    if(Math.abs(area)<=1e-16)return;
    const inv=1/area;
    for(const v of points){
      const u=v[1]-o[1],w=v[2]-o[2];
      const i=(u*k-w*h)*inv,j=(y*w-z*u)*inv;
      if(i>=-edgeTolerance&&j>=-edgeTolerance&&i+j<=1+edgeTolerance)
        add(sign*(o[0]-v[0]+i*(p[0]-o[0])+j*(q[0]-o[0])),v,sign);
    }
  }
  function coincident(p,u,v,sign){
    const y=v[1]-u[1],z=v[2]-u[2],q=p[1]-u[1],r=p[2]-u[2];
    const n=y*y+z*z;
    const t=n>1e-28?(q*y+r*z)/n:0;
    if(t< -edgeTolerance||t>1+edgeTolerance)return;
    if(Math.abs(q-t*y)<=1e-11&&Math.abs(r-t*z)<=1e-11)
      add(sign*(u[0]-p[0]+t*(v[0]-u[0])),p,sign);
  }
  corners(a.v,b.v,1);corners(b.v,a.v,-1);
  for(let i=0;i<3;i++){
    const p=a.v[i],q=a.v[(i+1)%3];
    const y=q[1]-p[1],z=q[2]-p[2];
    for(let j=0;j<3;j++){
      const u=b.v[j],v=b.v[(j+1)%3];
      const h=v[1]-u[1],k=v[2]-u[2],w=u[1]-p[1],r=u[2]-p[2];
      const det=y*k-z*h;
      if(Math.abs(det)<=1e-16){
        coincident(p,u,v,1);coincident(q,u,v,1);
        coincident(u,p,q,-1);coincident(v,p,q,-1);
        continue;
      }
      const t=(w*k-r*h)/det;
      if(t< -edgeTolerance||t>1+edgeTolerance)continue;
      const s=(w*z-r*y)/det;
      if(s>=-edgeTolerance&&s<=1+edgeTolerance)
        add(u[0]-p[0]+s*(v[0]-u[0])-t*(q[0]-p[0]),p,1,q,t);
    }
  }
  if(low>high)return null;
  return withPoints?[low,high,left,right]:[low,high];
}
function merge(rows){
  rows.sort((a,b)=>a[0]-b[0]);
  const bands=[];
  for(const [a,b] of rows){
    const n=bands.length;
    if(n&&a<=bands[n-1]+margin)bands[n-1]=Math.max(bands[n-1],b);
    else bands.push(a,b);
  }
  return bands;
}
// Keep a small set of actual triangle pairs covering the union. For a
// given start, take the pair that reaches furthest. Interpolation between
// its two witnesses remains on the same two triangles by convexity.
function cover(rows,lo,hi,observe){
  const paths=[];
  let i=0,cursor=lo;
  while(i<rows.length&&cursor<=hi+margin){
    let take;
    while(i<rows.length&&rows[i][0]<=cursor+margin){
      const candidate=rows[i++];
      if(candidate[1]>=cursor-margin&&(!take||take[1]<candidate[1]))take=candidate;
    }
    if(take){
      const [a,b,p,q,one,two]=take;
      if(observe)observe(a,b,p,q,one,two);
      paths.push([a,b,...p,...q]);
      cursor=Math.max(cursor,b);
    }
    if(i<rows.length&&cursor<rows[i][0])cursor=rows[i][0];
  }
  return paths;
}
function sweep(barrel,walls,lo,hi,remember){
  assert(Number.isFinite(lo)&&Number.isFinite(hi)&&lo<=hi);
  const rows=[];
  function visit(node,b){
    if(apart(node,b,lo,hi))return;
    if(!node.faces){
      visit(node.left,b);visit(node.right,b);return;
    }
    for(const a of node.faces){
      if(apart(a,b,lo,hi))continue;
      const limits=interval(a,b,!!remember);
      if(limits&&limits[0]<=hi+margin&&limits[1]>=lo-margin){
        if(remember)limits.push(a,b);
        rows.push(limits);
      }
    }
  }
  for(const b of walls)visit(barrel,b);
  const result=merge(rows);
  if(remember)remember(cover(rows,lo,hi,remember.inspect));
  return result;
}
// A stored pair is inclusive at both ends. Only the discrete slider is
// quantized. A narrow interval between ticks must never light up a tick.
function ticks(limits,position){
  const out=[];
  for(let i=0;i<limits.length;i+=2){
    const lo=Math.max(0,Math.ceil((limits[i]-position-margin)*tickCount));
    const hi=Math.min(tickCount,Math.floor((limits[i+1]-position+margin)*tickCount));
    if(lo>hi)continue;
    if(out.length&&lo<=out.at(-1)+1)out[out.length-1]=hi;
    else out.push(lo,hi);
  }
  return out;
}
module.exports={face,tree,extend,apart,interval,merge,cover,sweep,ticks,tickCount,margin};
