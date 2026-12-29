'use strict';
// Standard PSD v1. Each layer is a full 1024-square RGBA raster. No smart
// objects, groups, adjustment layers, plug-in metadata or linked files.
const assert=require('node:assert/strict'),zlib=require('node:zlib');
const {size,area}=require('./atlas.cjs');
const join=Buffer.concat;
const u16=n=>{const b=Buffer.alloc(2);b.writeUInt16BE(n&65535);return b};
const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b};
const block=b=>join([u32(b.length),b]);
function pascal(name){
  assert(/^[ -~]{1,31}$/.test(name));
  const b=Buffer.alloc(Math.ceil((1+name.length)/4)*4);
  b[0]=name.length;b.write(name,1,'ascii');return b;
}

// Each PackBits scanline is independent. PSD v1 stores one 16-bit length per row.
function rle(b){
  assert.equal(b.length,area);
  const counts=Buffer.alloc(2*size),out=Buffer.alloc(2*area);
  let at=0;
  for(let y=0;y<size;y++){
    let i=y*size;
    const stop=i+size,start=at;
    while(i<stop){
      let n=1;
      while(n<128&&i+n<stop&&b[i+n]===b[i])n++;
      if(n>=3){out[at++]=257-n;out[at++]=b[i];i+=n;continue}
      const first=i++;
      while(i<stop&&i-first<128){
        if(i+2<stop&&b[i]===b[i+1]&&b[i]===b[i+2])break;
        i++;
      }
      out[at++]=i-first-1;
      at+=b.copy(out,at,first,i);
    }
    // A terminal PackBits NOP keeps every channel even for legacy readers.
    if(y===size-1&&at%2)out[at++]=128;
    counts.writeUInt16BE(at-start,y*2);
  }
  return {counts,bytes:Buffer.from(out.subarray(0,at))};
}
function psd(layers,merged){
  const records=[],streams=[],cache=new Map();
  for(const {name,rgb,alpha,visible} of layers){
    const info=[];
    for(const [j,value] of [...rgb,alpha].entries()){
      if(!cache.has(value)){
        const packed=rle(typeof value==='number'?Buffer.alloc(area,value):value);
        cache.set(value,join([u16(1),packed.counts,packed.bytes]));
      }
      const stream=cache.get(value);
      info.push(u16(j===3?-1:j),u32(stream.length));
      streams.push(stream);
    }
    records.push(u32(0),u32(0),u32(size),u32(size),u16(4),...info,
      Buffer.from('8BIMnorm'),Buffer.from([255,0,visible?0:2,0]),
      block(join([u32(0),u32(0),pascal(name)])));
  }
  const info=join([u16(-layers.length),...records,...streams]);
  assert(info.length%2===0);
  const planes=merged.map(rle);
  return join([Buffer.from('8BPS'),u16(1),Buffer.alloc(6),u16(4),u32(size),u32(size),u16(8),u16(3),
    u32(0),u32(0),block(join([block(info),u32(0)])),
    u16(1),...planes.map(p=>p.counts),...planes.map(p=>p.bytes)]);
}
function composite(layers){
  const out=Array.from({length:4},()=>Buffer.alloc(area));
  for(const layer of layers){
    if(!layer.visible||layer.alpha===0)continue;
    for(let i=0;i<area;i++){
      const a=layer.alpha[i];
      if(!a)continue;
      const below=out[3][i]*(1-a/255),total=a+below;
      for(let k=0;k<3;k++)out[k][i]=Math.round((layer.rgb[k]*a+out[k][i]*below)/total);
      out[3][i]=Math.round(total);
    }
  }
  return out;
}
function png(planes){
  const data=Buffer.alloc(area*4+size);
  for(let y=0,j=0,p=0;y<size;y++){
    p++;
    for(let x=0;x<size;x++,j++)
      for(const plane of planes)data[p++]=typeof plane==='number'?plane:plane[j];
  }
  function chunk(name,content){
    const b=join([Buffer.from(name),content]);
    return join([u32(content.length),b,u32(zlib.crc32(b))]);
  }
  return join([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',join([u32(size),u32(size),Buffer.from([8,6,0,0,0])])),
    chunk('IDAT',zlib.deflateSync(data)),chunk('IEND',Buffer.alloc(0))]);
}
module.exports={psd,png,composite};
