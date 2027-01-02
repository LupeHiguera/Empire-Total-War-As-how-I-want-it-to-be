'use strict';
// In-memory CPU study of fitted clothing, including the original DXT cutouts.
// Export only rendered views. Native vertex buffers and textures stay local.
const assert=require('node:assert/strict'),{createCanvas}=require('@napi-rs/canvas');
const add=(a,b,k=1)=>a.map((v,i)=>v+k*b[i]);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const unit=v=>v.map(x=>x/Math.sqrt(dot(v,v)));
const turn=([x,y,z],a)=>[x*Math.cos(a)+z*Math.sin(a),y,z*Math.cos(a)-x*Math.sin(a)];
const rotate=(bone,v)=>bone.axes.reduce((p,a,i)=>add(p,a,v[i]),[0,0,0]);

function dds(d,level=0){
  const bc3=d.toString('ascii',84,88)==='DXT5';
  assert(bc3||d.toString('ascii',84,88)==='DXT1');
  assert.equal(d.readUInt32LE(12),1024);assert.equal(d.readUInt32LE(16),1024);
  assert(Number.isInteger(level)&&level>=0&&level<=8&&level<d.readUInt32LE(28));
  const size=1024>>level;
  const rgba=new Uint8ClampedArray(size*size*4);
  rgba.width=size;
  let atLevel=128;
  for(let i=0;i<level;i++)atLevel+=(256>>i)**2*(bc3?16:8);
  assert(atLevel+(size/4)**2*(bc3?16:8)<=d.length);
  const rgb=n=>[(n>>11)*255/31,((n>>5)&63)*255/63,(n&31)*255/31];
  for(let y=0,i=atLevel;y<size;y+=4)for(let x=0;x<size;x+=4,i+=bc3?16:8){
    const colour=i+(bc3?8:0),left=d.readUInt16LE(colour),right=d.readUInt16LE(colour+2);
    const a=rgb(left),b=rgb(right),three=!bc3&&left<=right;
    const al=d[i],ah=d[i+1],n=al>ah?7:5;
    let abits=bc3?d.readUIntLE(i+2,6):0,bits=d.readUInt32LE(colour+4);
    for(let k=0;k<16;k++){
      const at=((y+(k>>2))*size+x+(k&3))*4,s=bits&3,m=abits%8;
      for(let j=0;j<3;j++)rgba[at+j]=s===0?a[j]:s===1?b[j]:
        three?(s===2?(a[j]+b[j])*.5:0):(a[j]*(4-s)+b[j]*(s-1))/3;
      rgba[at+3]=!bc3?(three&&s===3?0:255):
        m===0?al:m===1?ah:n===5&&m>5?(m-6)*255:al+(ah-al)*(m-1)/n;
      bits>>>=2;abits=Math.floor(abits/8);
    }
  }
  return rgba;
}

function sample(map,u,v,out){
  // Native mirrored sleeves and the left breast use the next repeating tile.
  const w=map.width,mask=w-1,x=u*w-.5,y=v*w-.5;
  const ix=Math.floor(x),iy=Math.floor(y),a=x-ix,b=y-iy;
  const l=(ix&mask)*4,r=((ix+1)&mask)*4,t=(iy&mask)*w*4,d=((iy+1)&mask)*w*4;
  for(let j=0;j<4;j++)out[j]=(map[t+l+j]*(1-a)+map[t+r+j]*a)*(1-b)+(map[d+l+j]*(1-a)+map[d+r+j]*a)*b;
}

function solid(mesh,bones,select){
  let pos=8;
  const u=()=>{const n=mesh.readUInt32LE(pos);pos+=4;return n};
  const f=()=>{const n=mesh.readFloatLE(pos);pos+=4;return n};
  const vec=()=>[f(),f(),f()];
  function s(){const n=2*mesh.readUInt16LE(pos);pos+=2;const x=mesh.toString('utf16le',pos,pos+n);pos+=n;return x}
  for(const stride of [4,16])for(let n=u();n>0;n--){s();pos+=stride}
  const parts=Array.from({length:u()},()=>({name:s(),n:u(),indices:u()})),faces=[];
  let included=0;
  for(const part of parts){
    const selected=select(part.name);
    if(selected)included++;
    assert.equal(u(),part.n);
    const vertices=Array.from({length:part.n},()=>{
      const uv=[f(),f()],t=vec(),b=vec(),count=u();
      let p=[0,0,0],normal=[0,0,0],tan,bit;
      for(let j=0;j<count;j++){
        const key=u(),bone=bones[key],v=vec(),n=vec(),weight=f();
        const basis=x=>rotate(bone,x);
        p=add(p,add(bone.o,basis(v)),weight);
        normal=add(normal,basis(n),weight);
        if(!j){tan=basis(t);bit=basis(b)}
      }
      pos+=16;
      return [p[0],p[1],p[2],...uv,...normal,...tan,...bit];
    });
    assert.equal(u(),part.indices);
    for(let n=0;n<part.indices;n+=3){
      const tri=[vertices[u()],vertices[u()],vertices[u()]];
      if(selected)faces.push(tri);
    }
  }
  assert(included>=6);assert.equal(u(),0);assert.equal(pos,mesh.length);
  return faces;
}
const light=unit([-.48,.68,.92]),horizontal=unit(cross([0,1,0],light)),vertical=cross(light,horizontal);

function raster(maps,faces,w,h,project,shade){
  const z=new Float32Array(w*h).fill(-Infinity);
  const point=new Float64Array(14),size=maps.diffuse?.width;
  if(size)assert(size===maps.normal.width&&size===maps.gloss_map.width);
  else assert(faces.every(t=>t.pigment),'Missing a body texture');
  for(const tri of faces){
    const [a,b,c]=tri.map(project);
    const x0=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0]))),x1=Math.min(w-1,Math.floor(Math.max(a[0],b[0],c[0])));
    const y0=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1]))),y1=Math.min(h-1,Math.floor(Math.max(a[1],b[1],c[1])));
    const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1],det=dx*ey-dy*ex;
    if(Math.abs(det)<1e-9)continue;
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const u=((x-a[0])*ey-(y-a[1])*ex)/det,v=((y-a[1])*dx-(x-a[0])*dy)/det,r=1-u-v;
      if(u<0||v<0||r<0)continue;
      const at=y*w+x,d=r*a[2]+u*b[2]+v*c[2];
      if(d<=z[at])continue;
      // The stock cockade is a cutout on a rectangular patch. Respect the
      // one-bit diffuse alpha in both the shadow and visible passes.
      const tx=Math.floor(size*(tri[0][3]*r+tri[1][3]*u+tri[2][3]*v))&(size-1);
      const ty=Math.floor(size*(tri[0][4]*r+tri[1][4]*u+tri[2][4]*v))&(size-1);
      if(typeof tri.pigment==='function'&&!tri.pigment.opaque(
          tri[0][3]*r+tri[1][3]*u+tri[2][3]*v,tri[0][4]*r+tri[1][4]*u+tri[2][4]*v))continue;
      if(!tri.pigment&&!maps.diffuse[4*(ty*size+tx)+3])continue;
      z[at]=d;
      if(shade){
        for(let k=0;k<14;k++)point[k]=tri[0][k]*r+tri[1][k]*u+tri[2][k]*v;
        shade(point,at*4,tri.pigment);
      }
    }
  }
  return z;
}

function render(faces,maps,{w,h,zoom,cy,angle=0,offset=0}){
  const shadowSide=1024,unitScale=Math.min(zoom,Math.round(425*zoom/h*2));
  const lightSpace=p=>[shadowSide/2+dot(p,horizontal)*unitScale,shadowSide/2-dot(p,vertical)*unitScale,dot(p,light)];
  const turned=faces.map(t=>{
    const tri=t.map(v=>[...turn(add(v.slice(0,3),[0,-cy,0]),angle),v[3],v[4],...turn(v.slice(5,8),angle),
      ...turn(v.slice(8,11),angle),...turn(v.slice(11,14),angle)]);
    tri.pigment=t.pigment;
    return tri;
  });
  const shadows=raster(maps,turned,shadowSide,shadowSide,lightSpace);
  const canvas=createCanvas(w,h),g=canvas.getContext('2d'),frame=g.createImageData(w,h);
  const pixels=frame.data,base=[],norm=[],gloss=[],N=[],dye=[.0588,.357,.6];
  raster(maps,turned,w,h,p=>[w/2+(p[0]-offset)*zoom,h/2-p[1]*zoom,p[2]],(p,at,pigment)=>{
    if(typeof pigment==='function'){
      pigment(p,base,norm,gloss);
      for(let i=0;i<3;i++)N[i]=p[5+i]+.48*((norm[0]/127.5-1)*p[8+i]+(norm[3]/127.5-1)*p[11+i]);
    }else if(pigment){
      for(let k=0;k<3;k++){base[k]=pigment[k];N[k]=p[k+5];}
      gloss[3]=0;gloss[0]=42;gloss[1]=pigment[3]||0;
    }else{
      sample(maps.diffuse,p[3],p[4],base);
      sample(maps.normal,p[3],p[4],norm);
      sample(maps.gloss_map,p[3],p[4],gloss);
      for(let i=0;i<3;i++)N[i]=p[5+i]+.48*((norm[0]/127.5-1)*p[8+i]+(norm[3]/127.5-1)*p[11+i]);
    }
    const length=Math.sqrt(dot(N,N));
    for(let j=0;j<3;j++)N[j]/=length;
    const [lx,ly,lz]=lightSpace(p);
    let lit=0;
    const ix=Math.floor(lx),iy=Math.floor(ly);
    for(let y=iy-2;y<=iy+3;y++)for(let x=ix-2;x<=ix+3;x++){
      const occluder=shadows[y*shadowSide+x],dx=Math.abs(lx-x),dy=Math.abs(ly-y);
      if(occluder===undefined||occluder<lz+.0027+.0009*(dx+dy))lit+=(3-dx)*(3-dy)/81;
    }
    const key=Math.max(0,dot(N,light))*lit;
    const fill=Math.max(0,N[0]*.7+N[2]*.5+N[1]*.25);
    const edge=Math.max(0,N[0]*.76+N[1]*.44-N[2]*.47)**3;
    const gain=.69+.56*key+.26*fill+.3*edge;
    const spec=(8+.5*gloss[1])*Math.max(0,-.2*N[0]+.29*N[1]+.936*N[2])**(10+gloss[0]*.1)*lit;
    for(let j=0;j<3;j++){
      const colour=base[j]*(1-(1-dye[j])*gloss[3]/255);
      const value=colour*(gain+(1-j)*.035*(key-fill))+spec+edge*(16+7*j);
      pixels[at+j]=value<=220?value:255-35*Math.exp((220-value)/35);
    }
    pixels[at+3]=255;
  });
  g.putImageData(frame,0,0);
  return canvas;
}

module.exports={add,dot,cross,unit,turn,rotate,dds,solid,render};
