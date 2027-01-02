'use strict';
const assert=require('node:assert/strict'),{film}=require('../contact/test-film.cjs');
const {scan,visible,aligned,rate}=require('./onsets.js');

// In-memory data only. No microphone, recordings, speaker or system volume.
function validate(){
  const frame=(...channels)=>({numberOfChannels:channels.length,length:channels[0].length,
    sampleRate:rate,getChannelData:i=>channels[i]});
  const quiet=new Float32Array(2*rate);
  assert.equal(scan(frame(quiet)).peaks.length,0);
  assert(scan(frame(quiet)).levels.every(x=>x===-56));
  assert.equal(scan(frame(quiet.map(()=>.02))).peaks.length,0);
  let total=0;
  for(const gain of [.002,.04,.4])for(const channels of [1,2])for(let delay=0;delay<10;delay++){
    let state=16;
    const noise=()=>{state=(1664525*state+1013904223)>>>0;return state/2147483648-1;};
    const signal=quiet.map(()=>gain*noise()*.015);
    const stamps=[210,530,810,1200,1720].map(t=>t+delay);
    for(const t of stamps)for(let j=0;j<720;j++)signal[t*24+j]+=gain*noise()*Math.exp(-j/330);
    const input=channels===1?frame(signal):frame(signal,signal.map(n=>-n));
    const out=scan(input);
    assert.equal(out.peaks.length,stamps.length);
    for(const [i,p] of out.peaks.entries()){
      assert(Math.abs(p.ms-stamps[i])<=10);total++;
    }
    assert.equal(visible(out,410,900).length,2);
  }
  const clicks=quiet.slice();for(const t of [200,240,500])clicks[t*24]=.5;
  assert.deepEqual(scan(frame(clicks)).peaks.map(p=>p.ms),[200,500]);
  const dense={peaks:Array.from({length:35},(_,i)=>({ms:i*110,rise:i}))};
  assert.deepEqual(visible(dense,0,4000),dense.peaks.slice(-12));
  assert.equal(visible(dense,0,4000).length,12);
  assert(aligned(10,10.08));assert(!aligned(10,9.919));assert(!aligned(0,0));
  for(const bad of [frame(quiet,new Float32Array(2)),frame(new Float32Array(8)),frame(quiet.map(()=>NaN)),
    {...frame(quiet),sampleRate:1},{...frame(quiet),length:61*rate},{...frame(quiet),numberOfChannels:9}])
    assert.throws(()=>scan(bad),RangeError);
  return total;
}

async function fixture(page){
  const marks=[450,1850,2400,6250];
  const out=await page.evaluate(async stamps=>{
    const canvas=document.createElement('canvas');canvas.width=96;canvas.height=48;
    const g=canvas.getContext('2d');
    const images=Array.from({length:150},(_,i)=>{
      g.fillStyle='#132f39';g.fillRect(0,0,96,48);
      g.fillStyle=stamps.includes(i*50)?'#ffe699':'#2a9f97';
      g.fillRect(2+Math.floor(i/2),10,8,24);
      return canvas.toDataURL('image/webp',.9);
    });
    // 20 ms frames of mostly zero samples and four isolated broadband bursts.
    const sound={parts:[]};
    const enc=new AudioEncoder({
      output(chunk,info){
        if(info.decoderConfig?.description)sound.header=[...new Uint8Array(info.decoderConfig.description)];
        const data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);
        sound.parts.push({ms:Math.round(chunk.timestamp/1000),data:[...data]});
      },error(e){throw e;}
    });
    enc.configure({codec:'opus',numberOfChannels:1,sampleRate:48000,bitrate:48000});
    let state=41;
    for(let t=0;t<7500;t+=20){
      const samples=new Float32Array(960);
      for(const mark of stamps)if(t+20>mark&&t<mark+40){
        for(let i=0;i<960;i++){
          const j=(t-mark)*48+i;
          if(j<0||j>=1920)continue;
          state=(1664525*state+1013904223)>>>0;
          samples[i]=(state/2147483648-1)*.08*Math.exp(-j/560);
        }
      }
      const frame=new AudioData({format:'f32',sampleRate:48000,numberOfFrames:960,numberOfChannels:1,
        timestamp:t*1000,data:samples});
      enc.encode(frame);frame.close();
      if(enc.encodeQueueSize>24)await new Promise(resolve=>enc.addEventListener('dequeue',resolve,{once:true}));
    }
    await enc.flush();enc.close();
    return {images,sound};
  },marks);
  return {silent:film(out.images,96,48),audio:film(out.images,96,48,out.sound),marks};
}
module.exports={validate,fixture};
if(require.main===module)console.log(validate()+' mono and opposed stereo transients passed.');
