'use strict';
// Test only the supplied trial's rigid display triangles. Reflections, rigging,
// moving gun models, crew and engine hit boxes are outside this computation.
const assert=require('node:assert/strict');
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len2=a=>dot(a,a);
const clip=t=>Math.max(0,Math.min(t,1));
function display(buf){
  let at=0;
  const n=(max=1000000)=>{const v=buf.readUInt32LE(at);at+=4;assert(v<=max);return v;};
  const f=()=>{const v=buf.readFloatLE(at);at+=4;assert(Number.isFinite(v));return v;};
  const text=()=>{
    const size=buf.readUInt16LE(at)*2;at+=2;
    assert(size<=1024&&at+size<=buf.length);
    at+=size;return buf.toString('utf16le',at-size,at);
  };
  const faces=[];
  function mesh(layout,visible=false){
    const size=n(100000);
    assert(size>0&&at+size*layout*4<=buf.length);
    const points=[];
    for(let i=0;i<size;i++){
      const p=[f(),f(),f()];
      assert(p.every(x=>Math.abs(x)<120));
      if(visible)points.push(p);
      at+=(layout-3)*4;
    }
    if(layout===20)at+=16;
    const count=n();
    assert(count%3===0&&at+count*4<=buf.length);
    for(let j=0;j<count;j+=3){
      const a=n(size-1),b=n(size-1),c=n(size-1);
      if(visible)faces.push([points[a],points[b],points[c]]);
    }
    assert(faces.length<100000);
  }
  const groups=n(120);
  for(let i=0;i<groups;i++){
    const role=text();
    assert(['display','reflection'].includes(role));
    assert.equal(n(0xffffffff),0x12345678);
    assert.equal(n(),4);
    assert.equal(text(),'compound');
    for(let k=0;k<4;k++){if(k<3)at++;text();}
    for(const width of [1,4]){
      const count=n(64);
      for(let k=0;k<count;k++){text();for(let j=0;j<width;j++)f();}
    }
    assert.equal(n(),1);
    assert.equal(n(),1);
    mesh(20,role==='display');
  }
  for(let i=0;i<6;i++)f();
  mesh(6);mesh(6);
  assert.equal(at,buf.length);
  assert(faces.length>0);
  return faces;
}
// Squared minimum separation of two closed line segments, including endpoints.
function gap2(p,q,a,b){
  const d=sub(q,p),e=sub(b,a),w=sub(p,a);
  const dd=len2(d),ee=len2(e),de=dot(d,e),dw=dot(d,w),ew=dot(e,w);
  let s=0,t=0;
  if(dd===0)t=ee?clip(ew/ee):0;
  else if(ee===0)s=clip(-dw/dd);
  else {
    const det=dd*ee-de*de;
    if(det>1e-14*dd*ee)s=clip((de*ew-ee*dw)/det);
    t=(de*s+ew)/ee;
    if(t<0){t=0;s=clip(-dw/dd);}
    else if(t>1){t=1;s=clip((de-dw)/dd);}
  }
  return (w[0]+s*d[0]-t*e[0])**2+(w[1]+s*d[1]-t*e[1])**2+(w[2]+s*d[2]-t*e[2])**2;
}
// A triangle dilated by the radius consists of the normal prism through its
// interior and three circular edge sweeps with spherical ends. Clip the axis
// against the prism, then test the edges. Reversing face winding has no effect.
function contact(p,q,r,face){
  const [a,b,c]=face;
  for(let k=0;k<3;k++){
    if(Math.max(a[k],b[k],c[k])<Math.min(p[k],q[k])-r-1e-9||
      Math.min(a[k],b[k],c[k])>Math.max(p[k],q[k])+r+1e-9)return false;
  }
  const u=sub(b,a),v=sub(c,a),normal=cross(u,v),area2=len2(normal);
  if(area2>0){
    const margin=r*Math.sqrt(area2);
    let lo=0,hi=1;
    const bound=(left,right)=>{
      if(left<0&&right<0)return false;
      if(left<0)lo=Math.max(lo,left/(left-right));
      if(right<0)hi=Math.min(hi,left/(left-right));
      return lo<=hi+1e-12;
    };
    const pa=sub(p,a),qa=sub(q,a),x=dot(normal,pa),y=dot(normal,qa);
    if(!bound(margin+x,margin+y)||!bound(margin-x,margin-y))return false;
    const edge=(corner,step)=>{
      const inside=cross(normal,step);
      return bound(dot(inside,sub(p,corner)),dot(inside,sub(q,corner)));
    };
    if(edge(a,u)&&edge(b,sub(c,b))&&edge(c,sub(a,c)))return true;
  }
  const limit=(r+1e-9)**2;
  return gap2(p,q,a,b)<=limit||gap2(p,q,b,c)<=limit||gap2(p,q,c,a)<=limit;
}
const LENGTH=2.55,RADII=[0,.14,.16,.18];
const angles=Array.from({length:17},(_,k)=>2*k-16);
// Positive heel lowers the selected side. Keep the illustrated axis horizontal
// in the world and rotate it back to hull coordinates. Z points toward the bow.
function direction(side,heel,bearing){
  const h=heel*Math.PI/180,b=bearing*Math.PI/180;
  return [side*Math.cos(b)*Math.cos(h),Math.cos(b)*Math.sin(h),Math.sin(b)];
}
function survey(faces,guns){
  const views=[],near=1+LENGTH*Math.sin(16*Math.PI/180);
  // For the sampled grid, neither Y nor Z can move more than length*sin(16°).
  // Expand by a full unit to include both end caps and floating point error.
  for(const g of guns){
    const p=[g.x,g.y+.6,g.z],side=Math.sign(g.x),r=RADII[g.deck];
    assert(side&&r>0);
    const nearby=faces.filter(([a,b,c])=>
      Math.max(a[2],b[2],c[2])>=p[2]-near&&Math.min(a[2],b[2],c[2])<=p[2]+near&&
      Math.max(a[1],b[1],c[1])>=p[1]-near&&Math.min(a[1],b[1],c[1])<=p[1]+near&&
      Math.max(a[0]*side,b[0]*side,c[0]*side)>=Math.abs(p[0])-r-1e-6);
    let grid='';
    for(const heel of angles)for(const bearing of angles){
      const dir=direction(side,heel,bearing);
      const q=p.map((v,k)=>v+dir[k]*LENGTH);
      let result=0;
      for(const t of nearby){
        if(!contact(p,q,r,t))continue;
        result=1;
        if(contact(p,q,0,t)){result=2;break;}
      }
      grid+=result;
    }
    views.push({id:g.id,deck:g.deck,side,grid});
  }
  return {angles,views,faces:faces.length,radii:RADII,length:LENGTH};
}
module.exports={display,gap2,contact,direction,survey};
