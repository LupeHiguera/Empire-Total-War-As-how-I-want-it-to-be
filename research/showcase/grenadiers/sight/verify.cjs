'use strict';
const assert=require('node:assert/strict');
const {camera,project,contrast,measure,opaque,steps}=require('./observe.cjs');
const {decode}=require('../stance/sample.cjs');

// Direct ray/triangle intersection in three dimensions, independent of the
// 2D triangle walker. Only sampled pixels are checked by this slower pass.
function cast(set,cam,i,alpha){
 const pos=cam.ray(i),[x,y,z]=cam.front;
 let visible=null,coat=null;
 for(const [id,{points,part}] of set.parts.entries()){
  const ix=part.indices;
  for(let j=0;j<ix.length;j+=3){
   const a=points[ix[j]],b=points[ix[j+1]],c=points[ix[j+2]];
   const e=b[0]-a[0],f=b[1]-a[1],g=b[2]-a[2],p=c[0]-a[0],q=c[1]-a[1],r=c[2]-a[2];
   const m=y*r-z*q,n=z*p-x*r,o=x*q-y*p,d=e*m+f*n+g*o;
   if(Math.abs(d)<1e-16)continue;
   const k=pos[0]-a[0],l=pos[1]-a[1],h=pos[2]-a[2],s=(m*k+n*l+o*h)/d;
   if(s<0||s>1)continue;
   const u=l*g-h*f,v=h*e-k*g,w=k*f-l*e,t=(u*x+v*y+w*z)/d;
   if(t<0||t+s>1)continue;
   const depth=(p*u+q*v+r*w)/d;
   if(visible&&visible.depth>=depth)continue;
   const blend=k=>a[k]*(1-s-t)+b[k]*s+c[k]*t,tex=[blend(3),blend(4)];
   if(!opaque(alpha[part.material],...tex))continue;
   visible={depth,tex,id};
   if(!id)coat=visible;
  }
 }
 return {visible,coat};
}
// Decode the four individual BC1 texels at the sample, including the tiny
// texture levels. This does not read the precomputed change maps.
function texel(bytes,level,x,y){
 const w=1024>>level,wrap=t=>((t%w)+w)%w;
 const i=wrap(x),j=wrap(y);
 const offset=128+(1024*1024-w*w)*2/3+8*(Math.floor(j/4)*(w/4)+Math.floor(i/4));
 const a=bytes.readUInt16LE(offset),b=bytes.readUInt16LE(offset+2);
 const index=(bytes[offset+4+j%4]>>((i%4)*2))&3;
 const mix=index===0?0:index===1?1:a<=b ? .5 : (index-1)/3;
 return [2048,32,1].map((v,k)=>{
  const n=k===1?64:32;
  return 255*((1-mix)*(Math.floor(a/v)%n)+mix*(Math.floor(b/v)%n))/(n-1);
 });
}
function separate(bytes,level,u,v){
 const w=1024>>level,ix=u*w-.5,iy=v*w-.5,x=Math.floor(ix),y=Math.floor(iy);
 const out=[0,0,0];
 for(const col of [x,x+1])for(const row of [y,y+1]){
  const rgb=texel(bytes,level,col,row);
  for(let i=0;i<3;i++)out[i]+=rgb[i]*(1-Math.abs(col-ix))*(1-Math.abs(row-iy));
 }
 return out;
}
const stats=()=>({rays:0,exposed:0,hidden:0,empty:0,other:0,colour:0,largest:0});
function examine(row,s,cam,set,inputs,counter){
 const {alpha,changes,cloth}=inputs,seen=new Map();
 function pick(key,i){
  const entry=seen.get(key);
  if(entry){
   entry.n++;
   if(entry.n%7===0)entry.last=i;
  }else seen.set(key,{first:i,last:i,n:1});
 }
 const n=cam.side**2;
 const raw=decode(row.shape,n),list=Buffer.from(row.marks,'base64');
 const bits=new Uint8Array(n),sums=row.levels.map(()=>[0,0]);
 let last=-1;
 for(let j=0;j<list.length;j+=3){
  const i=list.readUInt16LE(j),flag=list[j+2];
  assert(i>last&&i<n&&flag>0&&flag<128&&raw[i]>0);last=i;
  bits[i]=flag;
  for(let k=0;k<sums.length;k++)if(flag&(1<<k))sums[k][+(raw[i]===1)]++;
  pick(raw[i]===2?'exposed':'hidden',i);
 }
 for(let i=0;i<n;i++){
  if(!raw[i])pick('empty',i);
  if(raw[i]===2&&!bits[i])pick('untouched',i);
  if(raw[i]===1&&!bits[i])pick('other',i);
 }
 for(const [j,q] of row.levels.entries()){
  const [lo,mid,hi]=q.thresholds;
  assert(lo>=mid&&mid>=hi&&mid>=q.neck);
  assert.equal(q.by.reduce((s,v)=>s+v),q.behind);
  assert.deepEqual(sums[j],[mid,q.behind]);
 }
 assert.equal(sums.at(-1)[0]+sums.at(-1)[1],0);
 for(const entry of seen.values())for(const i of new Set([entry.first,entry.last])){
  const {visible,coat}=cast(set,cam,i,alpha);
  const close=(a,b,margin=1e-7)=>assert(Math.abs(a-b)<margin,'Ray disagreement at '+i+' · '+a+' / '+b);
  counter.rays++;
  if(!visible){assert.equal(raw[i],0);counter.empty++;continue;}
  close(visible.depth,s.depth[i]);assert.equal(visible.id,s.part[i]);
  if(!coat){assert.equal(s.body[i],-Infinity);counter.other++;continue;}
  close(coat.depth,s.body[i]);close(coat.tex[0],s.U[i]);close(coat.tex[1],s.V[i]);
  if(visible.id===0)counter.exposed++;else counter.hidden++;
  for(const [m,map] of changes.maps.entries()){
   const [a,b]=cloth.map(buf=>separate(buf,m,...coat.tex));
   const dist=Math.max(...a.map((v,j)=>Math.abs(v-b[j])));
   const actual=contrast(map,s.U[i],s.V[i]);
   close(actual,dist,.00003);
   counter.largest=Math.max(counter.largest,Math.abs(actual-dist));counter.colour++;
   assert.equal(!!(bits[i]&(1<<m)),dist>=steps[1]);
  }
 }
}
function controls(){
 const cam=camera([0,0,0],0,0,20,10);
 const part=(z,material)=>({part:{indices:[0,1,2,2,1,3],material},
  points:[[-.8,-.8,z,0,0],[-.8,.8,z,1,0],[.8,-.8,z,0,1],[.8,.8,z,1,1]]});
 const alpha=[{w:1,h:1,rgba:[0,0,0,255]},{w:1,h:1,rgba:[0,0,0,0]}];
 const map=d=>({w:1,buf:[d,0,0]});
 for(const [z,id,n] of [[1,0,0],[-1,0,256],[1,1,256],[0,0,256]]){
  const set={parts:[part(0,0),part(z,id)]},s=project(cam,set,alpha);
  const result=measure(s,[map(-32),map(64),map(0)]);
  assert.deepEqual(result.levels.map(q=>q.thresholds),[[n,n,0],[n,n,n],[0,0,0]]);
  assert.equal(result.levels[0].behind,256-n);
  assert.equal(cast(set,cam,184,alpha).visible.id,n?0:1);
 }
 const ramp={w:2,buf:[-64,0,0,64,0,0,0,-64,0,0,64,0]};
 assert.equal(contrast(ramp,0,.25),0);assert.equal(contrast(ramp,.25,.75),64);
 assert.equal(contrast(ramp,-.125,1.25),32);
 const c=camera([-.3,.7,.6],-135,25);
 for(const i of [0,945,19003,50175]){
  const q=c.project(c.ray(i));
  assert(Math.abs(q[0]-.5-i%c.side)<1e-9&&Math.abs(q[1]-.5-Math.floor(i/c.side))<1e-9&&Math.abs(q[2])<1e-9);
 }
 return 11;
}
module.exports={examine,controls,stats,separate};
if(require.main===module)console.log(controls(),'occlusion, material and projection controls passed');
