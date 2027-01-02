'use strict';
// Small CPU-only RGB565 colour encoder. Keep the original DDS container, BC3
// alpha planes and entire BC1 blocks containing alpha cutouts byte-identical.
const assert=require('node:assert/strict');
const clip=x=>Math.round(Math.min(255,Math.max(0,x)));
const pack=([r,g,b])=>(Math.round(clip(r)*31/255)<<11)|(Math.round(clip(g)*63/255)<<5)|Math.round(clip(b)*31/255);
const rgb=c=>[(c>>11)*255/31,((c>>5)&63)*255/63,(c&31)*255/31];
function palette(a,b,half=false){
  const left=rgb(a),right=rgb(b);
  const mix=t=>left.map((v,k)=>v+(right[k]-v)*t);
  return [left,right,mix(half ? .5 : 1/3),mix(2/3)];
}
function unpack(b,at,bc1){
  const a=b.readUInt16LE(at),c=b.readUInt16LE(at+2),order=b.readUInt32LE(at+4);
  const half=bc1&&a<=c;
  if(half&&(order&(order>>>1)&0x55555555))return null;
  const colours=palette(a,c,half);
  return Array.from({length:16},(_,j)=>colours[(order>>>(j*2))&3]);
}
function encode(block,dst,at){
  // Choose a diagonal along the most variable channel, then fit the endpoint
  // pair by least squares. Preserve high contrast between braid and wool.
  const lo=[255,255,255],hi=[0,0,0],bot=[],top=[];
  for(const col of block)for(let k=0;k<3;k++){
    if(col[k]<=lo[k]){lo[k]=col[k];bot[k]=col}
    if(col[k]>=hi[k]){hi[k]=col[k];top[k]=col}
  }
  const spread=hi.map((v,k)=>v-lo[k]),axis=spread.indexOf(Math.max(...spread));
  let a=pack(top[axis]),b=pack(bot[axis]),best=Infinity;
  for(let pass=0;pass<3;pass++){
    if(a<b)[a,b]=[b,a];
    if(a===b){if(a<65535)a++;else b--}
    const colours=palette(a,b),va=[0,0,0],vb=[0,0,0];
    let aa=0,ab=0,bb=0,bits=0,error=0;
    for(let j=0;j<16;j++){
      const c=block[j];let d=Infinity,pick=0;
      for(let k=0;k<4;k++){
        const p=colours[k],e=(c[0]-p[0])**2+(c[1]-p[1])**2+(c[2]-p[2])**2;
        if(e<d){pick=k;d=e}
      }
      error+=d;bits|=pick<<(j*2);
      const l=pick===0?3:pick===1?0:4-pick,r=3-l;
      aa+=l*l;ab+=l*r;bb+=r*r;
      for(let k=0;k<3;k++){va[k]+=3*l*c[k];vb[k]+=3*r*c[k]}
    }
    if(error>=best)break;
    best=error;dst.writeUInt16LE(a,at);dst.writeUInt16LE(b,at+2);dst.writeUInt32LE(bits>>>0,at+4);
    const d=aa*bb-ab*ab;if(!d)break;
    a=pack(va.map((v,k)=>(v*bb-vb[k]*ab)/d));
    b=pack(vb.map((v,k)=>(v*aa-va[k]*ab)/d));
  }
}
// Propagate *changes* through the mip chain. Unpainted detail, including the
// source artist's original mip filtering, remains in the native colour field.
function reduce(src,w){
  const dst=new Float32Array(w*w*3/4);
  for(let y=0,j=0;y<w;y+=2)for(let x=0;x<w;x+=2){
    const first=(y*w+x)*3;
    for(let i=first;i<first+3;i++)dst[j++]=(src[i]+src[i+3]+src[i+w*3]+src[i+w*3+3])*.25;
  }
  return dst;
}
function paint(source,masks,brush){
  assert.equal(source.toString('ascii',0,4),'DDS ');
  assert.deepEqual([4,12,16].map(i=>source.readUInt32LE(i)),[124,1024,1024]);
  const fmt=source.toString('ascii',84,88),levels=source.readUInt32LE(28);
  assert(['DXT1','DXT5'].includes(fmt)&&[10,11].includes(levels)&&masks.length>=levels);
  const stride=fmt==='DXT1'?8:16,out=Buffer.from(source);
  let delta=new Float32Array(1024*1024*3),offset=128;
  for(let m=0;m<levels;m++){
    const size=1024>>m,w=Math.max(1,256>>m),mask=masks[m];
    assert.equal(mask.length,w*w);
    for(let i=0;i<mask.length;i++,offset+=stride){
      if(!mask[i])continue;
      assert(mask[i]===1&&m<=5,'Expected a binary allowance mask with reserved mip tail');
      const at=offset+stride-8;
      const pixels=unpack(source,at,stride===8);
      if(!pixels)continue;
      let changed=false;
      for(let j=0;j<16;j++){
        const x=(i%w)*4+j%4,y=Math.floor(i/w)*4+(j>>2),k=(x+y*size)*3;
        const c=pixels[j];
        if(!m){
          const next=brush(x,y,c[0],c[1],c[2]);
          if(next==null)continue;
          assert(next.length===3&&next.every(Number.isFinite));
          for(let n=0;n<3;n++)delta[k+n]=clip(next[n])-c[n];
        }
        if(Math.max(Math.abs(delta[k]),Math.abs(delta[k+1]),Math.abs(delta[k+2]))<.5)continue;
        pixels[j]=c.map((v,n)=>clip(v+delta[k+n]));changed=true;
      }
      if(changed)encode(pixels,out,at);
    }
    if(m<5)delta=reduce(delta,size);
  }
  assert.equal(offset,source.length);
  return out;
}
module.exports={paint};
