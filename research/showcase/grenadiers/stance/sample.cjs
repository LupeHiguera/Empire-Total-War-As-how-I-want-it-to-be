'use strict';
// A local fit diagnostic. Keep only categorical projections and counts.
// No skin, voice, animation, texture or mesh export.
const assert=require('node:assert/strict');
const mesh=require('../../../melee/belts/mesh.cjs');
const metric=require('../../../melee/belts/measure.cjs');

const {dot,sub,scale,add}=require('../../../melee/motion.cjs');
const span=1.5,up=.25;
function camera(rig,bearing,rate){
 const origin=scale(add(rig[4].o,rig[5].o),.5),angle=bearing*Math.PI/180;
 const x=[Math.cos(angle),0,-Math.sin(angle)],z=[Math.sin(angle),0,Math.cos(angle)],y=[0,1,0];
 const w=rate*span,h=rate;
 assert(Number.isInteger(w)&&rate>=40&&rate<=800);
 return {origin,x,y,z,rate,w,h,map(p){
  const q=sub(p,origin);return [w/2+rate*dot(q,x),rate*(up-q[1]),dot(q,z)];
 },ray(i){
  const px=(i%w+.5-w/2)/rate,py=up-(Math.floor(i/w)+.5)/rate;
  return add(origin,add(scale(x,px),scale(y,py)));
 }};
}
function screen(part,rig,cam,second){
 // The screen Y coordinate increases downwards. A negative determinant
 // corresponds to an outward normal toward this camera.
 const points=metric.skin(part,rig).map(cam.map),ix=part.indices,{w,h}=cam;
 // Store the frontmost torso triangle and two closest leg triangles.
 // A nearer back face cannot be silently replaced with a front face.
 const first=new Float64Array(w*h).fill(-Infinity),front=new Int8Array(w*h);
 const next=second?new Float64Array(w*h).fill(-Infinity):null,back=second?new Int8Array(w*h):null;
 for(let k=0;k<ix.length;k+=3){
  const [a,b,c]=[points[ix[k]],points[ix[k+1]],points[ix[k+2]]];
  const l=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0])-.5)),r=Math.min(w-1,Math.floor(Math.max(a[0],b[0],c[0])-.5));
  const top=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1])-.5)),base=Math.min(h-1,Math.floor(Math.max(a[1],b[1],c[1])-.5));
  if(l>r||top>base)continue;
  const dx=b[0]-a[0],dy=b[1]-a[1],du=c[0]-a[0],dv=c[1]-a[1],det=dx*dv-dy*du;
  if(Math.abs(det)<1e-12)continue;
  const side=det<0?1:-1;
  for(let j=top;j<=base;j++)for(let i=l;i<=r;i++){
   const x=i+.5-a[0],y=j+.5-a[1],m=(x*dv-y*du)/det,n=(dx*y-dy*x)/det;
   if(m<0||n<0||m+n>1)continue;
   const depth=a[2]+(b[2]-a[2])*m+(c[2]-a[2])*n,at=j*w+i;
   if(depth>first[at]){
     if(second){next[at]=first[at];back[at]=front[at];}
     first[at]=depth;front[at]=side;
   }else if(second&&depth>next[at]){next[at]=depth;back[at]=side;}
  }
 }
 return {first,front,next,back};
}
// 0 open, 1 visible coat, 2 visible leg, 3 positive penetration at
// 2 mm or more on both sides. Both visible faces have to be outward.
// Only the nearest front-to-back leg interval qualifies.
function compare(body,trousers,rig,cam){
 const torso=screen(body,rig,cam,false),leg=screen(trousers,rig,cam,true);
 const raw=new Uint8Array(cam.h*cam.w);let counts=[0,0,0,0],far=0,thin=0;
 for(let i=0;i<raw.length;i++){
  const t=torso.first[i],p=leg.first[i],q=leg.next[i];
  let tag=t===-Infinity&&p===-Infinity?0:t>=p?1:2;
  if(tag===2&&leg.front[i]===1&&leg.back[i]===-1&&t>q){
   const zone=Math.min(p-t,t-q);
   if(torso.front[i]===1){
    if(zone>.001)thin++;
    if(zone>.002)tag=3;
    if(zone>.005)far++;
   }
  }
  raw[i]=tag;counts[tag]++;
 }
 const area=count=>Math.round(count*1e6/(cam.rate**2))/100;
 return {raw,counts,thin:area(thin),red:area(counts[3]),far:area(far)};
}
function encode(raw){
 const out=Buffer.alloc(raw.length);
 let k=0;
 for(let i=0;i<raw.length;){
  let n=1;
  while(n<64&&i+n<raw.length&&raw[i]===raw[i+n])n++;
  out[k++]=raw[i]<<6|n-1;
  i+=n;
 }
 return out.subarray(0,k).toString('base64');
}
function decode(code,length){
 const bytes=Buffer.from(code,'base64'),pixels=new Uint8Array(length);
 let at=0;
 for(const word of bytes){
  const end=at+(word&63)+1;
  assert(end<=length);
  pixels.fill(word>>6,at,end);at=end;
 }
 assert.equal(at,length);
 return pixels;
}
function model(source,level,coat){
 assert([1,2].includes(coat)&&[1,2,3,4].includes(level));
 const parts=source.levels[level-1];
 const body=parts.coats[coat-1],legs=parts.outfits[coat-1][2];
 assert(body.name.endsWith('body0'+coat)&&legs.name.endsWith('legs0'+coat));
 return {body,legs};
}
const angles=[-90,-45,0,45,90,135,180,-135];
const moves=[
 ['stand','Standing'],['fire_med','Standing fire'],['kneel_fire_mid','Kneeling fire'],
 ['reload_01','Standing reload'],['kreload','Kneeling reload'],['hguard_to_gkneel','Drop to one knee'],
 ['stock','Original thrust'],['E','Thrust E'],['anim','Original throw'],['patch','Patched throw']
];
function at(source,k,frame){
 const clip=source.movements[k]||source.clips[k];
 assert.equal(clip.fps,20);
 assert(Number.isInteger(frame)&&frame>=0&&frame<clip.frames.length);
 return mesh.sample(clip,frame*50);
}
module.exports={model,at,compare,camera,encode,decode,angles,moves};
