'use strict';
// Count changes to compressed blocks under different sampling assumptions.
// Half precision, broad footprints and texture wrap are sensitivity tests.
const assert=require('node:assert/strict');
const positions=[.5,.5,1.5,3.5];
const classes=['bilinear','roundedUV','wide3','wide7'];
function fp16(v){
  if(!v)return 0;
  const step=2**Math.max(-24,Math.floor(Math.log2(Math.abs(v)))-10);
  const f=v/step,n=Math.floor(f);
  return step*(f-n===.5?n+(n&1):Math.round(f));
}
// The square centred on each candidate 4x4 block overlaps the UV triangle iff
// projections overlap on x, y and the three triangle edge normals.
function mark(mask,w,t,margin,flag){
  const x=t.map(p=>p[0]*w),y=t.map(p=>p[1]*w),pad=margin/4;
  const l=Math.floor(Math.min(...x)-pad),r=Math.floor(Math.max(...x)+pad);
  const b=Math.floor(Math.min(...y)-pad),e=Math.floor(Math.max(...y)+pad);
  const axes=[];
  for(let j=0;j<3;j++){
    const k=(j+1)%3,a=y[j]-y[k],c=x[k]-x[j],s=(.5+pad)*(Math.abs(a)+Math.abs(c));
    const p=a*x[j]+c*y[j],o=(j+2)%3,q=a*x[o]+c*y[o];
    axes.push([a,c,Math.min(p,q)-s,Math.max(p,q)+s]);
  }
  for(let j=b;j<=e;j++)for(let i=l;i<=r;i++){
    let hit=true;
    for(let a=0;a<3;a++){
      const axis=axes[a],z=axis[0]*(i+.5)+axis[1]*(j+.5);
      if(z<axis[2]||z>axis[3]){hit=false;break}
    }
    if(hit)mask[(i&(w-1))+w*(j&(w-1))]|=flag;
  }
}
function footprints(){
  const masks=Array.from({length:6},(_,m)=>new Uint8Array((256>>m)**2));
  function record(tri){
    const rounded=tri.map(p=>p.map(fp16));
    for(let m=0;m<masks.length;m++)for(let i=0;i<positions.length;i++){
      mark(masks[m],256>>m,i===1?rounded:tri,positions[i],1<<i);
    }
  }
  function compare(reference,chosen,material){
    assert(reference.subarray(0,128).equals(chosen.subarray(0,128)),material+' DDS header');
    assert.equal(chosen.toString('ascii',0,4),'DDS ');
    assert.equal(chosen.readUInt32LE(16),1024);assert.equal(chosen.readUInt32LE(12),1024);
    const levels=chosen.readUInt32LE(28),format=chosen.toString('ascii',84,88);
    assert([10,11].includes(levels)&&['DXT1','DXT5'].includes(format));
    const stride=format==='DXT1'?8:16,changed=[0,0,0,0],examples=[],wide=[];
    let offset=128;
    for(let m=0;m<levels;m++){
      const w=Math.max(1,256>>m);
      for(let j=0;j<w*w;j++,offset+=stride){
        if(reference.readBigUInt64LE(offset)===chosen.readBigUInt64LE(offset)&&
          (stride===8||reference.readBigUInt64LE(offset+8)===chosen.readBigUInt64LE(offset+8)))continue;
        assert(m<masks.length,material+' tiny mip changed');
        const bits=masks[m][j];
        for(let k=0;k<4;k++)if(bits&(1<<k))changed[k]++;
        if(bits&4)wide.push([m,j%w,Math.floor(j/w)]);
        if(bits&&(examples.length<3||bits&3))examples.push({mip:m,x:j%w,y:Math.floor(j/w),bits});
      }
    }
    assert.equal(offset,chosen.length);
    return {material,format,levels,changed:Object.fromEntries(classes.map((k,i)=>[k,changed[i]])),wide,examples};
  }
  return {record,compare};
}
module.exports={footprints};
