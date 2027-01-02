'use strict';
// Package existing opaque projected stills as a short, silent local WebP.
// Do not transcode or export any stock model or animation data.
const assert=require('node:assert/strict');
const le=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b};
function chunk(type,payload){
  return Buffer.concat([Buffer.from(type),le(payload.length),payload,Buffer.alloc(payload.length%2)]);
}
function index(bytes){
  assert.equal(bytes.toString('ascii',0,4),'RIFF');
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
  assert.equal(bytes.readUInt32LE(4)+8,bytes.length);
  const list=[];
  let at=12;
  while(at<bytes.length){
    const id=bytes.toString('ascii',at,at+4),length=bytes.readUInt32LE(at+4);
    list.push([id,bytes.subarray(at+8,at+8+length)]);
    at+=8+length+length%2;
  }
  assert.equal(at,bytes.length);
  return list;
}
function animate(stills){
  const parts=[Buffer.from('WEBP')];
  let profile;
  for(const b of stills){
    const list=index(b);
    const x=list.find(t=>t[0]==='VP8X')?.[1],icc=list.find(t=>t[0]==='ICCP')?.[1],picture=list.find(t=>t[0]==='VP8 ')?.[1];
    assert(picture&&picture.readUInt16LE(6)===720&&picture.readUInt16LE(8)===412);
    if(!profile){
      const header=Buffer.alloc(10);header[0]=icc?34:2;
      header.writeUIntLE(719,4,3);header.writeUIntLE(411,7,3);
      parts.push(chunk('VP8X',header));
      profile=icc||Buffer.alloc(0);
      if(icc)parts.push(chunk('ICCP',icc));
      parts.push(chunk('ANIM',Buffer.alloc(6)));
    }
    if(icc)assert(icc.equals(profile));
    if(x)assert.equal(x[0]&16,0);
    const f=Buffer.alloc(16);
    f.writeUIntLE(719,6,3);f.writeUIntLE(411,9,3);f.writeUIntLE(50,12,3);
    f[15]=2;
    parts.push(chunk('ANMF',Buffer.concat([f,chunk('VP8 ',picture)])));
  }
  return chunk('RIFF',Buffer.concat(parts));
}
module.exports={animate,index};
