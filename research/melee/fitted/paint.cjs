'use strict';
// A single-threaded, offline preview. The material decode and lighting follow
// research/showcase/hat-preview, extended for the separate equipment atlas.
// No browser graphics context, file conversion tool or external libraries.
const assert=require('node:assert/strict'),zlib=require('node:zlib');
const {dot,cross,unit,add,sub}=require('../motion.cjs');
const W=704,H=536,rad=Math.PI/180;
const density=2,sw=W*density,sh=H*density;
const towards=(angle,pitch)=>[Math.sin(angle*rad)*Math.cos(pitch*rad),Math.sin(pitch*rad),Math.cos(angle*rad)*Math.cos(pitch*rad)];
const key=towards(-22,46),sunSide=720;
const dot3=(v,w)=>v[0]*w[0]+v[1]*w[1]+v[2]*w[2];
const fill=towards(61,26),dye=[.0588,.357,.6];
function camera(toward,centre,scale,w,h){
  const side=unit(cross([0,1,0],toward)),up=cross(toward,side);
  const x0=w/2-dot(side,centre)*scale,y0=h/2+dot(up,centre)*scale;
  const toScreen=p=>[x0+dot3(side,p)*scale,y0-dot3(up,p)*scale,dot3(toward,p)];
  return {toward,centre,scale,side,up,x0,y0,toScreen};
}
const sun=camera(key,[0,.9,.68],224,sunSide,sunSide);
const angles={
  broad:camera(towards(-61,7),[.09,.963,.845],226*density,sw,sh),
  detail:camera(towards(36,6),[.075,1.342,.43],427*density,sw,sh)
};
function dds(d){
  const fmt=d.toString('ascii',84,88),bc3=fmt==='DXT5';
  assert(bc3||fmt==='DXT1');
  const w=d.readUInt32LE(16),h=d.readUInt32LE(12);
  assert(h===1024&&(w===1024||w===2048));
  const rgba=new Uint8ClampedArray(w*h*4);
  const rgb=n=>[(n>>11)*255/31,((n>>5)&63)*255/63,(n&31)*255/31];
  for(let y=0,i=128;y<h;y+=4)for(let x=0;x<w;x+=4,i+=bc3?16:8){
    const colour=i+(bc3?8:0),left=d.readUInt16LE(colour),right=d.readUInt16LE(colour+2);
    const a=rgb(left),b=rgb(right),three=!bc3&&left<=right;
    const al=d[i],ah=d[i+1],n=al>ah?7:5;
    let abits=bc3?d.readUIntLE(i+2,6):0,bits=d.readUInt32LE(colour+4);
    for(let k=0;k<16;k++){
      const at=((y+(k>>2))*w+x+(k&3))*4,s=bits&3,m=abits%8;
      for(let j=0;j<3;j++)rgba[at+j]=s===0?a[j]:s===1?b[j]:
        three?(s===2?(a[j]+b[j])*.5:0):(a[j]*(4-s)+b[j]*(s-1))/3;
      rgba[at+3]=!bc3?(three&&s===3?0:255):
        m===0?al:m===1?ah:n===5&&m>5?(m-6)*255:al+(ah-al)*(m-1)/n;
      bits>>>=2;abits=Math.floor(abits/8);
    }
  }
  return {rgba,w,h};
}
const decode=materials=>materials.map(m=>Object.fromEntries(Object.entries(m).map(([k,d])=>[k,dds(d)])));
function sample({rgba:map,w,h},u,v,out){
  const x=(u-Math.floor(u))*w-.5,y=(v-Math.floor(v))*h-.5;
  const ix=Math.floor(x),iy=Math.floor(y),a=x-ix,b=y-iy;
  const x0=(ix&(w-1))*4,x1=((ix+1)&(w-1))*4;
  const y0=(iy&(h-1))*4*w,y1=((iy+1)&(h-1))*4*w;
  for(let j=0;j<4;j++)out[j]=(map[y0+x0+j]*(1-a)+map[y0+x1+j]*a)*(1-b)+(map[y1+x0+j]*(1-a)+map[y1+x1+j]*a)*b;
}

function render(surfaces,maps,cam,depth,lit){
  const w=lit?sw:sunSide,h=lit?sh:sunSide,hit=new Float64Array(14);
  for(const {points,indices,material} of surfaces){
    const screen=points.map(cam.toScreen);
    const {rgba:alpha,w:tw,h:th}=maps[material].diffuse;
    for(let n=0;n<indices.length;n+=3){
      const i=indices[n],j=indices[n+1],k=indices[n+2];
      const a=screen[i],b=screen[j],c=screen[k],p=points[i],q=points[j],r=points[k];
      const x0=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0]))),x1=Math.min(w-1,Math.floor(Math.max(a[0],b[0],c[0])));
      const y0=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1]))),y1=Math.min(h-1,Math.floor(Math.max(a[1],b[1],c[1])));
      const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1],det=dx*ey-dy*ex;
      if(Math.abs(det)<1e-9)continue;
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const u=((x-a[0])*ey-(y-a[1])*ex)/det,v=((y-a[1])*dx-(x-a[0])*dy)/det,t=1-u-v;
        if(u<0||v<0||t<0)continue;
        const idx=y*w+x,z=t*a[2]+u*b[2]+v*c[2];
        if(z<=depth[idx])continue;
        const tx=Math.floor(tw*(p[3]*t+q[3]*u+r[3]*v))&(tw-1),ty=Math.floor(th*(p[4]*t+q[4]*u+r[4]*v))&(th-1);
        if(!alpha[(ty*tw+tx)*4+3])continue;
        depth[idx]=z;
        if(lit){
          for(let m=0;m<14;m++)hit[m]=p[m]*t+q[m]*u+r[m]*v;
          lit(hit,idx*3,material);
        }
      }
    }
  }
}
function lightAt(p,z){
  const x=Math.round(sun.x0+dot3(sun.side,p)*sun.scale),y=Math.round(sun.y0-dot3(sun.up,p)*sun.scale);
  if(x<1||y<1||x>=sunSide-1||y>=sunSide-1)return 1;
  const ref=dot3(key,p)+.008;
  let lit=0;
  for(let j=y-1;j<=y+1;j++)for(let i=x-1;i<=x+1;i++)if(z[j*sunSide+i]<ref)lit++;
  return lit/9;
}
function backdrop(cam){
  const bg=new Uint8ClampedArray(W*H*3);
  for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i+=3){
    const tx=x/W,ty=y/H,dx=tx-.44,dy=ty-.44;
    const g=Math.exp(-4.8*dx*dx-2.65*dy*dy);
    const bounce=Math.exp(-Math.pow((ty-.82)*7,2));
    const mist=5*Math.sin(tx*3+ty*4)+2*Math.cos(tx*6+ty*3);
    bg[i]=29+103*g+20*bounce+mist;
    bg[i+1]=46+103*g+15*bounce+mist;
    bg[i+2]=56+99*g+11*bounce+mist;
  }
  return bg;
}
function floor(bg,cam,p,z){
  const ground=[0,-.006,0];
  const soles=[11,12].map(i=>{
    const foot=cam.toScreen(p[i]);
    return [foot[0]/density+7,foot[1]/density+p[i][1]*cam.scale/density+1,Math.max(0,1-(p[i][1]-.073)*7)];
  });
  const mask=new Float32Array(W*H),minY=Math.floor(.72*H);
  for(let y=minY;y<H;y++)for(let x=0;x<W;x++){
    const e=(x*density-cam.x0)/cam.scale,f=(cam.y0-y*density)/cam.scale;
    const d=(ground[1]-f*cam.up[1])/cam.toward[1];
    for(const i of [0,2])ground[i]=e*cam.side[i]+f*cam.up[i]+d*cam.toward[i];
    mask[y*W+x]=.35*(1-lightAt(ground,z));
  }
  // Blur the directional shadow in screen space, then add foot occlusion.
  for(let y=minY;y<H;y++)for(let x=0;x<W;x++){
    let shadow=0;
    for(let dy=-2;dy<=2;dy++)for(let dx=-4;dx<=4;dx++){
      if(x+dx>=0&&x+dx<W)shadow+=(mask[(y+dy)*W+x+dx]||0)/45;
    }
    for(const [a,b,s] of soles)shadow+=.61*s*Math.exp(-((x-a)**2/664+(y-b)**2/22));
    const at=(y*W+x)*3;
    for(let j=0;j<3;j++)bg[at+j]*=1-Math.min(.83,shadow);
  }
}
function create(materials){
  const maps=decode(materials);
  const backgrounds=Object.fromEntries(Object.entries(angles).map(([k,v])=>[k,backdrop(v)]));
  const z=new Float32Array(sunSide*sunSide),depth=new Float32Array(sw*sh),rgb=new Uint8ClampedArray(sw*sh*3);
  return ({p,surfaces},views=Object.keys(angles))=>{
    render(surfaces,maps,sun,z.fill(-Infinity));
    const frames={};
    for(const id of views){
      const cam=angles[id],screen=backgrounds[id].slice(),half=unit(add(cam.toward,key));
      const rim=unit(sub([0,.55,0],cam.toward));
      if(id==='broad')floor(screen,cam,p,z);
      const base=[],norm=[],gloss=[],N=[];
      render(surfaces,maps,cam,depth.fill(-Infinity),(v,at,m)=>{
        const data=maps[m];
        sample(data.diffuse,v[3],v[4],base);sample(data.normal,v[3],v[4],norm);sample(data.gloss_map,v[3],v[4],gloss);
        for(let i=0;i<3;i++)N[i]=v[5+i]+.47*((norm[0]/127.5-1)*v[8+i]+(norm[3]/127.5-1)*v[11+i]);
        const n=Math.sqrt(dot3(N,N))||1;
        for(let i=0;i<3;i++)N[i]/=n;
        const bright=lightAt(v,z),main=Math.max(0,dot3(N,key))*bright;
        const edge=Math.max(0,dot3(N,rim))**2;
        const gain=.62+main*.57+Math.max(0,dot3(N,fill))*.22+.15*Math.max(0,dot3(N,cam.toward))+.18*edge;
        const spec=(9+.6*gloss[1])*Math.max(0,dot3(N,half))**(8+.13*gloss[0])*bright;
        for(let j=0;j<3;j++){
          const colour=base[j]*(m?1:1-(1-dye[j])*gloss[3]/255);
          const value=colour*(gain+(1-j)*.05*main)+spec+edge*(19+8*j);
          rgb[at+j]=value<=224?value:255-31*Math.exp((224-value)/31);
        }
      });
      for(let y=0;y<H;y++)for(let x=0;x<W;x++){
        const first=y*sw*2+x*2,at=(y*W+x)*3;
        if(depth[first]===-Infinity&&depth[first+1]===-Infinity&&depth[first+sw]===-Infinity&&depth[first+sw+1]===-Infinity)continue;
        for(let j=0;j<3;j++){
          const bg=screen[at+j];let sum=0;
          for(const k of [first,first+1,first+sw,first+sw+1])sum+=depth[k]===-Infinity?bg:rgb[k*3+j];
          screen[at+j]=sum/4;
        }
      }
      frames[id]=png(screen);
    }
    return frames;
  };
}
function png(pixels){
  // Truecolour PNG. Subtract the left neighbour before ordinary zlib compression.
  function chunk(tag,b){
    const out=Buffer.alloc(12+b.length);out.writeUInt32BE(b.length);out.write(tag,4);b.copy(out,8);
    out.writeUInt32BE(zlib.crc32(out.subarray(4,8+b.length)),8+b.length);return out;
  }
  const header=Buffer.alloc(13);
  header.writeUInt32BE(W);header.writeUInt32BE(H,4);header[8]=8;header[9]=2;
  const raw=Buffer.alloc(H*(3*W+1));
  for(let y=0,i=0,k=0;y<H;y++){
    raw[k++]=1;
    for(let x=0;x<W*3;x++,k++,i++)raw[k]=pixels[i]-(x<3?0:pixels[i-3]);
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',zlib.deflateSync(raw,{level:3})),chunk('IEND',Buffer.alloc(0))]);
}
module.exports={create,W,H,angles,density,dds,sample};
