'use strict';
const assert=require('node:assert/strict');
const sizes={icons:[66,88],info:[280,300]};
const prefix=Buffer.from('00000a000000000000000000','hex');
const footer=Buffer.concat([Buffer.alloc(8),Buffer.from('TRUEVISION-XFILE.\0','latin1')]);

// A deliberately narrow reader for the signed, bottom-up 32-bit RLE originals.
// In memory the first pixel is the top left. Keep RGB even under zero alpha.
function decode(data,kind){
  assert(Buffer.isBuffer(data)&&data.length>=44);
  assert(data.subarray(0,12).equals(prefix));
  const w=data.readUInt16LE(12),h=data.readUInt16LE(14);
  assert.deepEqual([w,h],sizes[kind]);
  assert.equal(data[16],32);assert.equal(data[17],8);
  const end=data.length-footer.length;
  assert(data.subarray(end).equals(footer));
  const pixels=Buffer.alloc(w*h*4);
  let at=18;
  for(let y=h-1;y>=0;y--){
    for(let x=0;x<w;){
      assert(at<end);
      const tag=data[at++],run=tag&128,n=1+(tag&127);
      assert(x+n<=w,'TGA packet crosses row');
      assert(at+(run?4:n*4)<=end,'Truncated TGA packet');
      for(let i=0;i<n;i++,x++){
        const dest=(y*w+x)*4;
        pixels[dest]=data[at+2];pixels[dest+1]=data[at+1];
        pixels[dest+2]=data[at];pixels[dest+3]=data[at+3];
        if(!run)at+=4;
      }
      if(run)at+=4;
    }
  }
  assert.equal(at,end,'Trailing payload');
  return {w,h,pixels,kind};
}
function encode({w,h,pixels,kind}){
  assert.deepEqual([w,h],sizes[kind]);
  assert(Buffer.isBuffer(pixels)&&pixels.length===w*h*4);
  const data=Buffer.alloc(18+w*h*5+footer.length);
  prefix.copy(data);data.writeUInt16LE(w,12);data.writeUInt16LE(h,14);
  data[16]=32;data[17]=8;
  let at=18;
  const push=i=>{
    data[at++]=pixels[i+2];data[at++]=pixels[i+1];data[at++]=pixels[i];data[at++]=pixels[i+3];
  };
  for(let y=h-1;y>=0;y--){
    const index=x=>(y*w+x)*4;
    const twin=x=>x+1<w&&pixels.readUInt32LE(index(x))===pixels.readUInt32LE(index(x+1));
    for(let x=0;x<w;){
      const start=x;
      if(twin(x)){
        while(x-start<127&&twin(x))x++;
        data[at++]=128+x-start;push(index(start));x++;
      }else{
        do{x++;}while(x<w&&x-start<128&&!twin(x));
        data[at++]=x-start-1;
        for(let i=start;i<x;i++)push(index(i));
      }
    }
  }
  footer.copy(data,at);
  return data.subarray(0,at+footer.length);
}
module.exports={decode,encode,sizes};
