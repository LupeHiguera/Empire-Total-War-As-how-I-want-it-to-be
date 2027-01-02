'use strict';
// Browser integration fixture only. Pack tiny opaque VP8 test frames from the
// browser's WebP encoder into one seekable WebM cluster in memory. The reload
// test can include a mono Opus track of synthetic impulses. Default is silent.
const assert=require('node:assert/strict');
const fx=require('./fixture.js');
function number(value){
  assert(Number.isSafeInteger(value)&&value>=0);
  const bytes=[];
  do{bytes.unshift(value%256);value=Math.floor(value/256);}while(value);
  return Buffer.from(bytes);
}
function ebml(id,bytes){
  const payload=Buffer.isBuffer(bytes)?bytes:typeof bytes==='string'?Buffer.from(bytes):number(bytes);
  assert(payload.length<0x1fffff);
  return Buffer.concat([number(id),number(0x200000+payload.length),payload]);
}
const group=(id,...values)=>ebml(id,Buffer.concat(values));
function film(images,width,height,sound=null){
  const block=images.map((s,i)=>{
    assert(s.startsWith('data:image/webp;base64,'));
    const b=Buffer.from(s.split(',')[1],'base64');
    assert.equal(b.toString('ascii',8,12),'WEBP');
    let pos=12;
    while(pos+8<=b.length&&b.toString('ascii',pos,pos+4)!=='VP8 '){
      const skip=b.readUInt32LE(pos+4);
      pos+=8+skip+(skip%2);
    }
    assert(pos+8<=b.length);
    const size=b.readUInt32LE(pos+4),start=pos+8;
    assert.equal(b[start]&1,0);
    assert(size>9&&size+start<=b.length);
    const head=Buffer.alloc(4);
    head[0]=0x81;head.writeInt16BE(i*fx.step,1);head[3]=0x80;
    return ebml(0xa3,Buffer.concat([head,b.subarray(start,start+size)]));
  });
  const header=group(0x1a45dfa3,ebml(0x4286,1),ebml(0x42f7,1),ebml(0x42f2,4),ebml(0x42f3,8),
    ebml(0x4282,'webm'),ebml(0x4287,2),ebml(0x4285,2));
  const length=Buffer.alloc(8);length.writeDoubleBE(images.length*fx.step);
  const info=group(0x1549a966,ebml(0x2ad7b1,1000000),ebml(0x4d80,'signal'),ebml(0x5741,'signal'),ebml(0x4489,length));
  const audio=[];
  let packets=block;
  if(sound){
    const info=Buffer.from(sound.header);
    assert.equal(info.toString('ascii',0,8),'OpusHead');assert.equal(info[9],1);
    const delay=Math.round(info.readUInt16LE(10)*1e9/48000);
    const hz=Buffer.alloc(8);hz.writeDoubleBE(48000);
    audio.push(group(0xae,ebml(0xd7,2),ebml(0x73c5,2),ebml(0x83,2),ebml(0x86,'A_OPUS'),
      ebml(0x63a2,info),ebml(0x56aa,delay),ebml(0x56bb,80000000),group(0xe1,ebml(0xb5,hz),ebml(0x9f,1))));
    const chunks=sound.parts.map(({ms,data})=>{
      const h=Buffer.from([0x82,0,0,0x80]);h.writeInt16BE(ms,1);
      return {ms,payload:ebml(0xa3,Buffer.concat([h,Buffer.from(data)]))};
    });
    packets=block.map((payload,i)=>({ms:i*fx.step,payload})).concat(chunks)
      .sort((a,b)=>a.ms-b.ms).map(r=>r.payload);
  }
  const tracks=group(0x1654ae6b,group(0xae,ebml(0xd7,1),ebml(0x73c5,1),ebml(0x83,1),
    ebml(0x86,'V_VP8'),ebml(0x23e383,fx.step*1000000),group(0xe0,ebml(0xb0,width),ebml(0xba,height))),...audio);
  const cluster=group(0x1f43b675,ebml(0xe7,0),...packets);
  const cues=group(0x1c53bb6b,group(0xbb,ebml(0xb3,0),group(0xb7,ebml(0xf7,1),ebml(0xf1,info.length+tracks.length))));
  return Buffer.concat([header,group(0x18538067,info,tracks,cluster,cues)]);
}
async function synthetic(page,mode,closeup=false){
  const width=closeup?1280:fx.w,height=closeup?720:fx.h;
  const encoded=await page.evaluate(({mode,width,height,closeup})=>{
    const f=contactFixture,c=document.createElement('canvas');
    c.width=width;c.height=height;
    const g=c.getContext('2d');
    g.fillStyle='#314f45';g.fillRect(0,0,width,height);
    return Array.from({length:closeup?18:f.frames},(_,i)=>{
      g.putImageData(new ImageData(f.field(mode,i),f.w,f.h),(width-f.w)/2,(height-f.h)/2);
      return c.toDataURL('image/webp',.93);
    });
  },{mode,width,height,closeup});
  return film(encoded,width,height);
}
// Use the same explicit button as a reviewer, at most once per synthetic
// input. Timeouts, detector/count errors and motion gaps never trigger it.
async function finishFilm(tab){
  async function wait(){
    await tab.waitForFunction(()=>document.getElementById('halt').hidden,null,{timeout:26000});
    const status=await tab.locator('#status').textContent();
    assert.match(status,/^Completed/);
  }
  await wait();
  const recheck=tab.locator('#recheck');
  if(!await recheck.isVisible())return false;
  const reason=await tab.locator('#missedAt').textContent();
  assert.match(reason,/sampling gap/);
  console.log('Fixture recheck • '+reason);
  await recheck.click();
  await wait();
  assert(!await recheck.isVisible(),'The second pass still has missing samples');
  assert.match(await tab.locator('#status').textContent(),/Interval rechecked/);
  return true;
}
module.exports={synthetic,film,finishFilm};
