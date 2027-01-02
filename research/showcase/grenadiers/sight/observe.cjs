'use strict';
// This comparison projects changes to two colours of cloth. Only categories
// leave memory. Neither source pixels nor model vertices are exported.
const assert=require('node:assert/strict');
const {digest}=require('../../../../coordination/variant.cjs');
const mesh=require('../../../melee/belts/mesh.cjs');
const {dds}=require('../../../melee/fitted/paint.cjs');
const {atlas}=require('../../../melee/fitted/fit.cjs');
const {wardrobe,texture}=require('../../wardrobe.cjs');
const {fitCoat}=require('../coat.cjs');
const {collar}=require('../collar.cjs');
const {at,encode,decode}=require('../stance/sample.cjs');
const {add,sub,scale,dot}=require('../../../melee/motion.cjs');

const poses=[
 ['stand','At rest',17],['fire_med','Standing fire',10],['kneel_fire_mid','Kneeling fire',16],
 ['kreload','Kneeling reload',11],['charge_651cm','Charging',4],['stock','High thrust',20]
];
const bearings=[0,45,90,135,180,-135,-90,-45],pitches=[0,25];
const size=224,rate=160,steps=[8,32,64],sizes=[1024,512,256,128,64,32,16];
const fingerprints=['3c6b2686a09a858d504c4421ba630e73fc52b29e4fb33b251c05e9c3dd52c5c6',
 '6a52aa1b69d696992e6da6710e63b3744363abcbd09b52bca231e327f4700005'];

// Decode only changed BC1 colour blocks. A common alpha test at the
// original resolution keeps the projected geometry fixed across levels.
function delta(a,b){
 const header=x=>[x.toString('ascii',0,4),x.toString('ascii',84,88),x.readUInt32LE(12),x.readUInt32LE(16),x.readUInt32LE(28)];
 assert.deepEqual(header(a),['DDS ','DXT1',1024,1024,10]);
 assert(a.subarray(0,128).equals(b.subarray(0,128)));
 const maps=[],blocks=[];
 function block(bytes,i){
  const lo=bytes.readUInt16LE(i),hi=bytes.readUInt16LE(i+2);
  const colour=c=>[(c>>>11)*255/31,((c>>>5)&63)*255/63,(c&31)*255/31];
  const p=colour(lo),q=colour(hi),half=lo<=hi;
  const mix=n=>p.map((v,k)=>v+(q[k]-v)*n);
  const table=[p,q,mix(half ? .5 : 1/3),half?null:mix(2/3)];
  const bits=bytes.readUInt32LE(i+4);
  return Array.from({length:16},(_,k)=>table[(bits>>>(2*k))&3]);
 }
 let i=128;
 for(let level=0;level<10;level++){
  const w=Math.max(4,1024>>level),buf=new Float32Array(3*w*w);
  let different=0;
  for(let y=0;y<w;y+=4)for(let x=0;x<w;x+=4,i+=8){
   if(a.readBigUInt64LE(i)===b.readBigUInt64LE(i))continue;
   const left=block(a,i),right=block(b,i);different++;
   for(let k=0;k<16;k++){
    assert(left[k]&&right[k],'A changed block contains an alpha cutout');
    const dest=3*((y+(k>>2))*w+x+(k&3));
    for(let j=0;j<3;j++)buf[dest+j]=right[k][j]-left[k][j];
   }
  }
  blocks.push(different);
  if(level<sizes.length)maps.push({w,buf});
  else assert.equal(different,0);
 }
 assert.equal(i,a.length);assert.equal(i,b.length);
 return {maps,blocks};
}
// Bilinear sampling with UV wrap. Interpolate signed colour changes BEFORE
// taking absolute values so opposite effects can cancel at a seam.
function contrast({w,buf},u,v){
 const x=u*w-.5,y=v*w-.5,l=Math.floor(x),t=Math.floor(y);
 const fx=x-l,fy=y-t,p=(l&(w-1))*3,q=((l+1)&(w-1))*3;
 const a=(t&(w-1))*3*w,b=((t+1)&(w-1))*3*w;
 let top=0;
 for(let k=0;k<3;k++){
  const c=buf[a+p+k]*(1-fx)+buf[a+q+k]*fx,d=buf[b+p+k]*(1-fx)+buf[b+q+k]*fx;
  top=Math.max(top,Math.abs(c*(1-fy)+d*fy));
 }
 return top;
}
function opaque({w,h,rgba},u,v){
 return rgba[4*((Math.floor(v*h)&(h-1))*w+(Math.floor(u*w)&(w-1)))+3]>=128;
}
function prepare(){
 const src=mesh.load(),{maps}=wardrobe({livery:false}),study=fitCoat(maps);
 const key=texture('gren','diffuse'),cloth=[maps.get(key),study.maps.get(key)];
 assert.deepEqual(cloth.map(digest),fingerprints);
 const gun=src.kit.get(atlas+'diffuse.dds');
 assert.equal(digest(gun),'c792303fa7d1593781dee866e7bf1d4cdfa5e1a2ce13a8ffb9d00566d85b255e');
 const changes=delta(...cloth);
 assert.deepEqual(changes.blocks,study.report.diffuse.blocks);
 return {src,cloth,changes,alpha:[dds(cloth[0]),dds(gun)],report:study.report};
}
// Use the same box for both body cuts, all four mesh levels and every
// bearing of one pose. Only the selected torso needs to fit in the frame.
function dress(src,name,frame){
 const rig=at(src,name,frame),cached=new Map();
 function convert(part){
  if(!cached.has(part)){
   const points=part.vertices.map(v=>[...mesh.position(v,rig),...v.uv]);
   cached.set(part,{points,part});
  }
  return cached.get(part);
 }
 const gear=[src.weapons[0],src.weapons[6]];
 assert.deepEqual(gear.map(p=>p.bone),[1,1]);
 const sets=src.levels.flatMap((level,i)=>level.coats.map((coat,k)=>({
  level:i+1,coat:k+1,parts:[coat,level.belt,...level.outfits[k],...gear].map(convert)
 })));
 const torso=sets.flatMap(set=>set.parts[0].points);
 const centre=[0,1,2].map(k=>{const v=torso.map(p=>p[k]);return (Math.max(...v)+Math.min(...v))/2;});
 return {sets,centre};
}
function camera(centre,bearing,pitch,side=size,ppm=rate){
 const r=Math.PI/180,a=bearing*r,b=pitch*r;
 const right=[Math.cos(a),0,-Math.sin(a)],down=[Math.sin(b)*Math.sin(a),-Math.cos(b),Math.sin(b)*Math.cos(a)];
 const front=[Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)];
 return {side,ppm,front,right,down,centre,project(p){
  const q=sub(p.slice(0,3),centre);
  return [side/2+ppm*dot(q,right),side/2+ppm*dot(q,down),dot(q,front),p[3],p[4]];
 },ray(i){
  const u=(.5+i%side-side/2)/ppm,v=(.5+Math.floor(i/side)-side/2)/ppm;
  return add(centre,add(scale(right,u),scale(down,v)));
 }};
}
// Keep the closest opaque point on the torso even when a hand or musket
// is nearer. Triangle winding is deliberately ignored on open cloth.
function project(cam,set,alpha){
 const {side}=cam,n=side*side;
 const depth=new Float64Array(n).fill(-Infinity),body=new Float64Array(n).fill(-Infinity);
 const part=new Int8Array(n).fill(-1),U=new Float64Array(n),V=new Float64Array(n);
 for(const [id,p] of set.parts.entries()){
  const points=p.points.map(cam.project),ix=p.part.indices,mask=alpha[p.part.material];
  if(id===0)assert(points.every(q=>q[0]>0&&q[0]<side&&q[1]>0&&q[1]<side),'Incomplete torso');
  for(let k=0;k<ix.length;k+=3){
   const a=points[ix[k]],b=points[ix[k+1]],c=points[ix[k+2]];
   const x0=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0])-.5));
   const x1=Math.min(side-1,Math.floor(Math.max(a[0],b[0],c[0])-.5));
   const y0=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1])-.5));
   const y1=Math.min(side-1,Math.floor(Math.max(a[1],b[1],c[1])-.5));
   if(x1<x0||y1<y0)continue;
   const ax=b[0]-a[0],ay=b[1]-a[1],bx=c[0]-a[0],by=c[1]-a[1],det=ax*by-ay*bx;
   if(Math.abs(det)<1e-12)continue;
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const dx=x+.5-a[0],dy=y+.5-a[1],s=(dx*by-dy*bx)/det,t=(dy*ax-dx*ay)/det;
    if(s<0||t<0||1-s-t<0)continue;
    const i=y*side+x,z=a[2]+(b[2]-a[2])*s+(c[2]-a[2])*t;
    if(z<=depth[i])continue;
    const u=a[3]+(b[3]-a[3])*s+(c[3]-a[3])*t,v=a[4]+(b[4]-a[4])*s+(c[4]-a[4])*t;
    if(!opaque(mask,u,v))continue;
    depth[i]=z;part[i]=id;
    if(!id){body[i]=z;U[i]=u;V[i]=v;}
   }
  }
 }
 return {depth,body,part,U,V};
}
function measure(screen,maps){
 const {part,U,V,body}=screen,n=part.length;
 const levels=maps.map(()=>({thresholds:[0,0,0],behind:0,neck:0,edge:[0,0,0],by:[0,0,0,0,0,0,0,0,0]}));
 const silhouette=new Uint8Array(n),changes=[];
 let pixels=0;
 for(let i=0;i<n;i++){
  if(part[i]>=0){silhouette[i]=part[i]===0?2:1;pixels++;}
  if(body[i]===-Infinity)continue;
  const u=U[i],v=V[i];
  let bits=0;
  for(let m=0;m<maps.length;m++){
   const d=contrast(maps[m],u,v),q=levels[m];
   if(d<steps[0])continue;
   const x=(u-Math.floor(u))*1024,y=(v-Math.floor(v))*1024;
   if(!part[i]){
    q.thresholds[0]++;
    if(d>=steps[2])q.thresholds[2]++;
    if(x>=240&&x<256&&y>=100&&y<240){
     for(let t=0;t<3;t++)if(d>=steps[t])q.edge[t]++;
    }
   }
   if(d<steps[1])continue;
   bits|=1<<m;
   if(part[i]){
    q.behind++;q.by[part[i]-1]++;
   }else{
    q.thresholds[1]++;
    // This is the coordinate footprint used by the collar brush, not
    // an anatomical classification of cloth in lower texture levels.
    if(collar(x,y))q.neck++;
   }
  }
  if(bits)changes.push([i,bits]);
 }
 const shape=encode(silhouette);
 assert.deepEqual(decode(shape,n),silhouette);
 // A 16-bit index suffices for the standard view only.
 assert(n<65536);
 const compact=Buffer.alloc(changes.length*3);
 for(const [j,[i,f]] of changes.entries()){compact.writeUInt16LE(i,3*j);compact[3*j+2]=f;}
 return {levels,pixels,shape,marks:compact.toString('base64')};
}
module.exports={prepare,delta,contrast,opaque,dress,camera,project,measure,
 poses,bearings,pitches,size,rate,steps,sizes,fingerprints};
