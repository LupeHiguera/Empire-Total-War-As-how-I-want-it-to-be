'use strict';
// Local assembly only. Preserve the native parts and their exact order. Add a
// pale cord to one existing tricorn, independent of which native head is drawn.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {digest}=require('../../coordination/variant.cjs');
const signatures=[
  '8a707babf55fcfb24afca7b2b9488199b46e8b2634e6dd96a22cffea2a7ba548',
  'b2cff2ac9eea72d2306907232a3875e095cc0058946646cd9c409483e78077a0',
  '2a4d32302c6bcf4d22970d95b8cdab7fe8d5598bed0efffed2e45fc7c5e47f6f',
  '5c873cc8b288f110ed47b202dc71660d71aa5364464e0f6dcdee4eddeeb251e1'
];
// Brim-edge vertex selectors on native tricorn 01, pinned to the above builds.
const edge=[[207,208,162,205,206,149,143,148,121,116,103],
  [158,157,156,155,132,101,103,104],[47,46,20,50,118,117]];
const key=i=>'unitmodels\\svea_upl_rank_lod'+(i+1)+'.variant_weighted_mesh';
const cap=n=>'euro_tricorne_hat'+String(n).padStart(2,'0');
function u32(n){const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
function str(s){const b=Buffer.alloc(2+s.length*2);b.writeUInt16LE(s.length);b.write(s,2,'utf16le');return b}
function originals(dataDir){
  const fd=fs.openSync(path.join(dataDir,'models.pack'),'r');
  function read(at,n){
    const b=Buffer.alloc(n);assert.equal(fs.readSync(fd,b,0,n,at),n);return b;
  }
  try{
    const h=read(0,24),start=24+h.readUInt32LE(12),length=h.readUInt32LE(20);
    assert.equal(h.toString('ascii',0,4),'PFH0');
    assert(length>0&&length<32*1024*1024);
    const index=read(start,length),out=new Map();
    let at=start+length;
    for(let i=0;i<length;){
      const size=index.readUInt32LE(i),end=index.indexOf(0,i+4);
      assert(end>i+4);
      const match=/^unitmodels\\euro_line_infantry_lod([1-4])\.variant_weighted_mesh$/.exec(index.toString('ascii',i+4,end));
      if(match){
        const lod=Number(match[1])-1;
        assert(size<1024*1024&&!out.has(lod));
        const bytes=read(at,size);
        assert.equal(digest(bytes),signatures[lod],'Recheck native line mesh before fitting trim');
        out.set(lod,bytes);
      }
      at+=size;i=end+1;
    }
    assert.equal(out.size,4);return out;
  }finally{fs.closeSync(fd)}
}
function parse(mesh){
  let i=0;
  const u=()=>{const n=mesh.readUInt32LE(i);i+=4;return n};
  const s=()=>{const n=mesh.readUInt16LE(i)*2;i+=2;const text=mesh.toString('utf16le',i,i+n);i+=n;return text};
  assert.equal(u(),0x12345678);assert.equal(u(),1);
  for(const width of [4,16])for(let n=u();n>0;n--){s();i+=width}
  const header=mesh.subarray(0,i),parts=new Map();
  for(let n=u();n>0;n--){
    const from=i,name=s(),nv=u(),ni=u();
    assert(!parts.has(name)&&ni%3===0);
    parts.set(name,{nv,ni,entry:mesh.subarray(from,i)});
  }
  for(const p of parts.values()){
    const start=i;
    assert.equal(u(),p.nv);
    p.offsets=Array.from({length:p.nv},()=>{
      const at=i;i+=32;const count=u();assert(count>=1&&count<=8);i+=32*count+16;return at;
    });
    p.vertices=mesh.subarray(start+4,i);
    const tri=i;
    assert.equal(u(),p.ni);
    for(let n=p.ni;n;n--)assert(u()<p.nv);
    p.indices=mesh.subarray(tri+4,i);
    p.body=mesh.subarray(start,i);
  }
  assert.equal(u(),0);assert.equal(i,mesh.length);
  return {header,parts};
}
const add=(a,b,k=1)=>a.map((v,i)=>v+k*b[i]);
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
function unit(v){const d=Math.hypot(...v);assert(d>1e-7);return v.map(x=>x/d)}
function cord(mesh,hat,lod){
  const pts=edge[lod].map(id=>{
    const i=hat.offsets[id];
    assert.equal(mesh.readUInt32LE(i+32),1);
    assert.equal(mesh.readUInt32LE(i+36),19);
    assert.equal(mesh.readFloatLE(i+64),1);
    return [40,44,48].map(j=>mesh.readFloatLE(i+j));
  });
  const vertices=[],indices=[],sides=[6,5,4][lod];
  for(let j=0;j<pts.length;j++){
    const tangent=unit(add(pts[Math.min(j+1,pts.length-1)],pts[Math.max(j-1,0)],-1));
    const x=unit(cross(tangent,[1,0,0])),y=cross(x,tangent);
    for(let s=0;s<sides;s++){
      const a=s*2*Math.PI/sides;
      const normal=x.map((n,k)=>n*Math.cos(a)+y[k]*Math.sin(a));
      const position=add(pts[j],normal,.0065);
      const v=Buffer.alloc(84);
      const uv=[(40+4*j/(pts.length-1))/1024,(14+6*s/(sides-1))/1024];
      [...uv,...tangent,...cross(normal,tangent)].forEach((n,k)=>v.writeFloatLE(n,4*k));
      v.writeUInt32LE(1,32);v.writeUInt32LE(19,36);
      [...position,...normal,1].forEach((n,k)=>v.writeFloatLE(n,40+4*k));
      vertices.push(v);
      if(j){
        const base=hat.nv+(j-1)*sides,l=base+s,r=base+(s+1)%sides;
        indices.push(l,l+sides,r+sides,l,r+sides,r);
      }
    }
  }
  const nv=hat.nv+vertices.length,ni=hat.ni+indices.length;
  const body=Buffer.concat([u32(nv),hat.vertices,...vertices,u32(ni),hat.indices,...indices.map(u32)]);
  return {nv,ni,body};
}
function fit(mesh,lod){
  if(lod===3)return mesh;
  const {header,parts}=parse(mesh),name=cap(1),hat=parts.get(name);
  // Empire has five tricorn slots in the first three meshes and only one
  // in the far mesh. Preserve the exact native order even when it varies.
  const part=cord(mesh,hat,lod);
  parts.set(name,{entry:Buffer.concat([str(name),u32(part.nv),u32(part.ni)]),body:part.body});
  const list=[...parts.values()];
  return Buffer.concat([header,u32(parts.size),...list.map(p=>p.entry),...list.map(p=>p.body),u32(0)]);
}
function verifyMesh(source,result,lod){
  const a=parse(source),b=parse(result),heads=[];
  assert(b.header.equals(a.header));
  assert.deepEqual([...b.parts.keys()],[...a.parts.keys()]);
  assert.equal([...b.parts.keys()].filter(n=>n.startsWith('euro_tricorne_hat')).length,lod===3?1:5);
  if(lod===3)assert(result.equals(source));
  for(const [name,part] of a.parts){
    const copy=b.parts.get(name);
    if(name===cap(1)&&lod<3){
      assert(copy.vertices.subarray(0,part.vertices.length).equals(part.vertices));
      assert(copy.indices.subarray(0,part.indices.length).equals(part.indices));
      assert.equal(copy.ni-part.ni,6*[6,5,4][lod]*(edge[lod].length-1));
      assert.equal(copy.nv-part.nv,[6,5,4][lod]*edge[lod].length);
      for(let i=part.ni;i<copy.ni;i++)assert(copy.indices.readUInt32LE(i*4)>=part.nv);
    }else assert(copy.entry.equals(part.entry)&&copy.body.equals(part.body),name);
    if(/^head_nohair0[1-4]$/i.test(name)){
      const checksum=digest(part.body);
      assert.equal(digest(copy.body),checksum,name);
      heads.push(checksum);
    }
  }
  assert.equal(heads.length,4);
  return {lod:lod+1,heads,addedTriangles:(b.parts.get(cap(1)).ni-a.parts.get(cap(1)).ni)/3};
}
function nativeDress(dataDir){
  const out=new Map();
  for(const [lod,mesh] of originals(dataDir)){
    const fitted=fit(mesh,lod);
    verifyMesh(mesh,fitted,lod);
    out.set(key(lod),fitted);
  }
  return out;
}
function verifyNative(files,dataDir){
  return [...originals(dataDir)].map(([lod,b])=>{
    const mesh=files.get(key(lod));assert(mesh.equals(fit(b,lod)),key(lod));
    return verifyMesh(b,mesh,lod);
  });
}
module.exports={nativeDress,verifyNative,parse};
