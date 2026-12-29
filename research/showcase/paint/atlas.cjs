'use strict';
// Read only the native UV data, index topology and Swedish diffuse header in memory.
// No texture pixels, XYZ, bone transforms or mesh buffers are written anywhere.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const size=1024,area=size**2;
const source=[
  '8a707babf55fcfb24afca7b2b9488199b46e8b2634e6dd96a22cffea2a7ba548',
  'b2cff2ac9eea72d2306907232a3875e095cc0058946646cd9c409483e78077a0',
  '2a4d32302c6bcf4d22970d95b8cdab7fe8d5598bed0efffed2e45fc7c5e47f6f',
  '5c873cc8b288f110ed47b202dc71660d71aa5364464e0f6dcdee4eddeeb251e1'
];
function faces(mesh,lod){
  assert.equal(hash(mesh),source[lod],'Expected the unmodified Empire line mesh');
  let i=8;
  function u(){const n=mesh.readUInt32LE(i);i+=4;return n}
  function s(){const n=mesh.readUInt16LE(i)*2;i+=2;const v=mesh.toString('utf16le',i,i+n);i+=n;return v}
  for(const width of [4,16])for(let n=u();n;n--){s();i+=width}
  const parts=Array.from({length:u()},()=>({name:s(),nv:u(),ni:u()})),heads=[];
  for(const {name,nv,ni} of parts){
    const match=/^head_nohair0([1-4])$/i.exec(name),uv=[],tri=[];
    assert.equal(u(),nv);
    for(let j=0;j<nv;j++){
      if(match)uv.push([mesh.readFloatLE(i)*size,mesh.readFloatLE(i+4)*size]);
      i+=32;const n=u();assert(n>0&&n<=8);i+=32*n+16;
    }
    assert.equal(u(),ni);
    if(!match){i+=4*ni;continue}
    const head=Number(match[1])-1;
    assert(!heads[head]&&ni===3*[364,218,100,32][lod]);
    for(const [x,y] of uv)assert(x>=704&&x<size&&y>=head*192&&y<(head+1)*192);
    for(let j=0;j<ni;j+=3)tri.push([u(),u(),u()].map(k=>uv[k]));
    heads[head]=tri;
  }
  assert.equal(u(),0);assert.equal(i,mesh.length);assert.equal(heads.filter(Boolean).length,4);
  return heads;
}
function stock(dir=path.join(process.env['ProgramFiles(x86)']||'','Steam','steamapps','common','Empire Total War','data')){
  const fd=fs.openSync(path.join(dir,'models.pack'),'r');
  function read(at,n){const b=Buffer.alloc(n);assert.equal(fs.readSync(fd,b,0,n,at),n);return b}
  try{
    const header=read(0,24),start=24+header.readUInt32LE(12),length=header.readUInt32LE(20);
    assert.equal(header.toString('ascii',0,4),'PFH0');assert(length>0&&length<=32*1024*1024);
    const index=read(start,length),lods=[];
    let offset=start+length,material=false;
    for(let i=0;i<length;){
      const n=index.readUInt32LE(i),end=index.indexOf(0,i+4);
      assert(end>i+4);
      const key=index.toString('ascii',i+4,end);
      const match=/^unitmodels\\euro_line_infantry_lod([1-4])\.variant_weighted_mesh$/.exec(key);
      if(match){
        const lod=Number(match[1])-1;assert(!lods[lod]&&n<1024**2);
        lods[lod]=faces(read(offset,n),lod);
      }
      if(key==='unitmodels\\textures\\euro_line_infantry_sweden_diffuse.dds'){
        const d=read(offset,128);
        assert.deepEqual([12,16,28].map(k=>d.readUInt32LE(k)),[1024,1024,10]);
        assert.equal(d.toString('ascii',84,88),'DXT1');
        material=true;
      }
      offset+=n;i=end+1;
    }
    assert(material&&lods.filter(Boolean).length===4);return lods;
  }finally{fs.closeSync(fd)}
}

// Texel centres are (x + 0.5, y + 0.5), origin at upper left. Keep fractional
// UVs through rasterisation, especially around the two nearly coincident eyes.
function stroke(mask,[x,y],[u,v],radius){
  const dx=u-x,dy=v-y,len2=dx*dx+dy*dy;
  const x1=Math.ceil(Math.max(x,u)+radius),y1=Math.ceil(Math.max(y,v)+radius);
  for(let j=Math.floor(Math.min(y,v)-radius);j<=y1;j++)
    for(let i=Math.floor(Math.min(x,u)-radius);i<=x1;i++){
      const a=i+.5-x,b=j+.5-y,t=len2?Math.max(0,Math.min(1,(a*dx+b*dy)/len2)):0;
      const dist=Math.sqrt((a-t*dx)**2+(b-t*dy)**2);
      const k=j*size+i;
      const alpha=Math.round(255*Math.min(1,Math.max(0,radius+.5-dist)));
      if(alpha>mask[k])mask[k]=alpha;
    }
}
function fill(mask,[[x,y],[u,v],[s,t]]){
  const dx=u-x,dy=v-y,ex=s-x,ey=t-y,det=dx*ey-dy*ex;
  if(!det)return;
  for(let j=Math.floor(Math.min(y,v,t));j<Math.ceil(Math.max(y,v,t));j++)
    for(let i=Math.floor(Math.min(x,u,s));i<Math.ceil(Math.max(x,u,s));i++){
      const a=i+.5-x,b=j+.5-y,p=(a*ey-b*ex)/det,q=(dx*b-dy*a)/det;
      if(p>=0&&q>=0&&p+q<=1)mask[j*size+i]=255;
    }
}
function atlas(lods){
  const blank=()=>Buffer.alloc(area),wires=[],coverage=[],seams=blank(),rim=blank(),eyes=blank();
  const guards=blank(),safe=Array.from({length:4},blank),stats=[];
  for(const [lod,heads] of lods.entries()){
    const wire=blank(),inside=blank();
    wires.push(wire);coverage.push(inside);
    for(const [head,triangles] of heads.entries()){
      let eyeFaces=0;
      const edges=new Map();
      for(const tri of triangles){
        fill(inside,tri);
        const eye=lod<3&&tri.every(([u,v])=>u>910&&u<979&&v>head*192+134&&v<head*192+178);
        if(eye){eyeFaces++;fill(eyes,tri)}
        for(let j=0;j<3;j++){
          const a=tri[j],b=tri[(j+1)%3],id=[a.join(','),b.join(',')].sort().join('/');
          if(!edges.has(id))edges.set(id,{a,b,n:0});
          edges.get(id).n++;
        }
      }
      assert.equal(eyeFaces,[8,8,4,0][lod]);
      for(const {a,b,n} of edges.values()){
        stroke(wire,a,b,.42);
        if(n===1){
          if(!lod)stroke(seams,a,b,.87);
          stroke(rim,a,b,1.5);
        }
      }
      stats.push({lod:lod+1,head:head+1,triangles:triangles.length,eyeFaces});
    }
  }
  // Include the painted eyelid area as a conservative artist guide. It is a
  // hand-placed exclusion, unlike the UV-derived eye patches below the face.
  for(let head=0;head<4;head++){
    for(let y=24+head*192;y<54+head*192;y++)
      for(let x=857;x<957;x++)guards[y*size+x]=154;
  }
  for(let k=0;k<area;k++)if(eyes[k]){
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)guards[k+j*size+i]=220;
  }
  // Keep only whole DXT blocks covered at all four levels. A change to a single
  // texel can affect its neighbours when the diffuse is compressed again.
  for(let y=0;y<768;y+=4)for(let x=704;x<size;x+=4){
    let eligible=true;
    for(let j=0;j<4&&eligible;j++)for(let i=0;i<4;i++){
      const k=(y+j)*size+x+i;
      if(rim[k]||guards[k]||coverage.some(m=>!m[k])){eligible=false;break}
    }
    if(eligible)for(let j=0;j<4;j++)safe[Math.floor(y/192)].fill(255,(y+j)*size+x,(y+j)*size+x+4);
  }
  const counts=safe.map(m=>m.reduce((n,x)=>n+Number(x>0),0));
  assert(counts.every(n=>n>0&&n%16===0));
  return {wires,seams,guards,safe,counts,stats};
}
module.exports={stock,atlas,size,area,hash};
