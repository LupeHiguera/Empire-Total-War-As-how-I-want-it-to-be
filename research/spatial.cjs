'use strict';
// Shared geometry for display-mesh clearance and crowded formation checks.
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len2=a=>dot(a,a);
const clip=t=>Math.max(0,Math.min(t,1));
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
module.exports={dot,sub,cross,len2,gap2};
