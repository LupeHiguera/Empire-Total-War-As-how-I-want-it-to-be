'use strict';
// One bit per garment, unioned over *all* variants and distances. Anything
// outside the whitelist, including skin, headwear and teeth, vetoes the block.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const flags={body:1,arms:2,cuffs:4,legs:8,belt:16,epaulettes:32},protectedPart=128;
function triangles(b,visit){
  let i=8;
  assert.equal(b.readUInt32LE(0),0x12345678);assert.equal(b.readUInt32LE(4),1);
  const u=()=>{const n=b.readUInt32LE(i);i+=4;return n};
  const s=()=>{const n=b.readUInt16LE(i)*2;i+=2;const v=b.toString('utf16le',i,i+n);i+=n;return v};
  for(const bytes of [4,16])for(let j=u();j;j--){s();i+=bytes}
  const parts=Array.from({length:u()},()=>({name:s(),nv:u(),ni:u()}));
  for(const {name,nv,ni} of parts){
    const kind=name.toLowerCase().match(/_(body|arms|cuffs|legs|(?:cross)?belts?|epaulettes)\d*$/)?.[1]||'';
    const flag=kind.includes('belt')?flags.belt:flags[kind]||protectedPart;
    assert.equal(u(),nv);assert.equal(ni%3,0);
    const uv=Array.from({length:nv},()=>{
      const st=[b.readFloatLE(i),b.readFloatLE(i+4)];i+=32;
      assert(st.every(v=>Number.isFinite(v)&&Math.abs(v)<5));
      const n=u();assert(n>0&&n<=8);i+=n*32+16;
      return st;
    });
    assert.equal(u(),ni);
    for(let j=0;j<ni;j+=3)visit([uv[u()],uv[u()],uv[u()]],flag,name);
  }
  assert.equal(u(),0);assert.equal(i,b.length);
}
function models(dir,stem){
  assert(/^euro_[a-z0-9_]+$/.test(stem));
  const fd=fs.openSync(path.join(dir,'models.pack'),'r');
  function read(at,n){
    assert(n>0&&n<=32*1024*1024);
    const b=Buffer.alloc(n);assert.equal(fs.readSync(fd,b,0,n,at),n);return b;
  }
  try{
    const h=read(0,24);assert.equal(h.toString('ascii',0,4),'PFH0');
    const start=24+h.readUInt32LE(12),index=read(start,h.readUInt32LE(20));
    let offset=start+index.length;
    const lods=[];
    for(let i=0;i<index.length;){
      const size=index.readUInt32LE(i),end=index.indexOf(0,i+4);assert(end>i+4);
      const key=index.toString('ascii',i+4,end).toLowerCase();
      if(key.startsWith('unitmodels\\'+stem+'_lod')){
        const n=Number(key.match(/_lod([1-4])\.variant_weighted_mesh$/)?.[1]);
        if(n){assert(!lods[n-1]);lods[n-1]=read(offset,size)}
      }
      i=end+1;offset+=size;
    }
    assert.equal(lods.filter(Boolean).length,4);
    return lods;
  }finally{fs.closeSync(fd)}
}
// Project each expanded horizontal slab onto x. Half a texel is one eighth
// of a compression block. Repeat the UV tile after clipping, never before.
function mark(dst,w,tri,bit,texels=.5){
  const x=tri.map(p=>p[0]*w),y=tri.map(p=>p[1]*w);
  const pad=texels/4+1e-8,end=Math.floor(Math.max(...y)+pad);
  for(let row=Math.floor(Math.min(...y)-pad);row<=end;row++){
    const lo=row-pad,hi=row+1+pad;
    let left=Infinity,right=-Infinity;
    for(let j=0;j<3;j++){
      const k=(j+1)%3;
      if(y[j]>=lo&&y[j]<=hi){left=Math.min(left,x[j]);right=Math.max(right,x[j])}
      if(y[j]===y[k])continue;
      for(const bound of [lo,hi]){
        const t=(bound-y[j])/(y[k]-y[j]);
        if(t<0||t>1)continue;
        const v=x[j]+(x[k]-x[j])*t;
        left=Math.min(left,v);right=Math.max(right,v);
      }
    }
    assert(Number.isFinite(left));
    for(let col=Math.floor(left-pad);col<=Math.floor(right+pad);col++)dst[(row&(w-1))*w+(col&(w-1))]|=bit;
  }
}
// Keep the ground truth face texels plus a filter margin in empty atlas
// space. At the wrap boundary the coarser maps can place coat, cuff or hat
// texels beside a face. Those occupied blocks must retain the uniform.
function faceGuard(dir,stem,texels=3.5){
  const maps=Array.from({length:6},(_,m)=>new Uint8Array((256>>m)**2));
  for(const b of models(dir,stem))triangles(b,(tri,_,name)=>{
    const face=/head|teeth|hair|eye/i.test(name);
    const skin=face||/hand/i.test(name);
    // Allow the maximum half-float rounding error per triangle, including
    // UVs outside [0,1]. Interpolated samples stay inside this bound.
    const delta=skin?2**Math.max(-25,Math.floor(Math.log2(Math.max(...tri.flat().map(Math.abs))))-11):0;
    for(let m=0;m<maps.length;m++){
      mark(maps[m],256>>m,tri,skin?1:2,.5+delta*(1024>>m));
      if(face)mark(maps[m],256>>m,tri,4,texels);
    }
  });
  // New woven trim and the gorget also occupy previously unused space.
  // Reserve their UVs as clothing before assigning the remaining margin.
  if(['euro_officer1','euro_officer_mid'].includes(stem))for(let m=0;m<=3;m++){
    const d=4<<m,w=256>>m;
    for(let y=800/d;y<864/d;y++)for(let x=512/d;x<672/d;x++)maps[m][y*w+x]|=2;
  }
  return maps.map(row=>{
    assert(row.some(v=>v&1));
    return row.map(bits=>((bits&1)||bits===4)?1:0);
  });
}
function garments(dir,stem){
  const guard=faceGuard(dir,stem);
  const usage=Array.from({length:11},(_,m)=>new Uint8Array(Math.max(1,256>>m)**2));
  for(const b of models(dir,stem))triangles(b,(tri,bit)=>{
    for(let m=0;m<usage.length;m++)mark(usage[m],Math.max(1,256>>m),tri,bit);
  });
  // Respect the extra rectangles reserved by wardrobe.verifyFaces, including
  // those parts of the atlas not used by the present topology.
  const line=['euro_line_infantry','euro_grenadiers'].includes(stem);
  for(const [level,blocks] of usage.entries()){
    const w=Math.max(1,256>>level),step=4<<level;
    const left=(line?[704,704,704]:[696,696,688])[level];
    for(let i=0;i<blocks.length;i++){
      const x=i%w,y=Math.floor(i/w);
      if(level>5||guard[level][i]||(level<3&&(x*step>=left&&y*step<800||stem==='euro_grenadiers'&&!x)))
        blocks[i]|=protectedPart;
    }
  }
  function select(...parts){
    assert(parts.length&&parts.every(k=>Object.hasOwn(flags,k)));
    const allowed=parts.reduce((bits,k)=>bits|flags[k],0);
    return usage.map(blocks=>blocks.map(b=>b&&!(b&~allowed)?1:0));
  }
  return {usage,guard,select,...Object.fromEntries(Object.keys(flags).map(k=>[k,select(k)]))};
}
// Additional filter space for a torso-only study. The base wardrobe keeps
// its own policy. Wrapping at the top of the neck meets a different island
// at the bottom of some smaller maps.
function isolatedBody(dir,stem,margin=3.5){
  assert(Number.isFinite(margin)&&margin>=.5&&margin<=8);
  const mask=garments(dir,stem).body;
  const reserved=mask.slice(0,6).map(a=>new Uint8Array(a.length));
  for(const b of models(dir,stem))triangles(b,(tri,bit)=>{
    if(bit===flags.body)return;
    for(let m=0;m<reserved.length;m++)mark(reserved[m],256>>m,tri,1,margin);
  });
  for(const [m,blocks] of reserved.entries())for(let i=0;i<blocks.length;i++){
    if(blocks[i])mask[m][i]=0;
  }
  return mask;
}
module.exports={garments,flags,faceGuard,isolatedBody};
