'use strict';
// Read only the file chosen by the visitor. This page never creates a live
// audio context, starts a player or requests microphone or display access.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.OrderFiles=api;
})(globalThis,function(){
  const max=64*1024*1024,seconds=45;
  const fail=why=>{throw Error(why);};
  function bounds(hz,n,channels){
    if(!Number.isInteger(channels)||channels<1||channels>2)fail('Choose mono or stereo game audio.');
    if(!Number.isInteger(hz)||hz<12000||hz>96000)fail('Choose a sample rate between 12 and 96 kHz.');
    if(!Number.isFinite(n)||n<hz||n>hz*seconds)fail('Choose a clip lasting 1 to 45 seconds.');
  }
  function wave(bytes){
    const b=new DataView(bytes);
    if(b.byteLength<44||b.byteLength>max)fail('Unsupported WAV size.');
    const text=i=>String.fromCharCode(...new Uint8Array(bytes,i,4));
    const u16=i=>b.getUint16(i,true),u32=i=>b.getUint32(i,true);
    if(text(0)!=='RIFF'||text(8)!=='WAVE'||u32(4)+8!==b.byteLength)fail('Incomplete WAV.');
    let format=null,body=null,at=12;
    while(at<b.byteLength){
      if(at+8>b.byteLength)fail('Incomplete WAV chunk.');
      const label=text(at),size=u32(at+4);at+=8;
      if(at+size>b.byteLength)fail('Truncated WAV chunk.');
      if(label==='fmt '){
        if(format||size<16||u16(at)!==1||u16(at+14)!==16)fail('Use 16-bit PCM WAV.');
        const channels=u16(at+2),hz=u32(at+4);
        if(u16(at+12)!==channels*2||u32(at+8)!==channels*2*hz)fail('Invalid WAV channel layout.');
        format={channels,hz};
      }else if(label==='data'){
        if(body)fail('Several WAV tracks.');
        body={at,size};
      }
      at+=size+size%2;
    }
    if(!format||!body||at!==b.byteLength)fail('WAV is missing a required part.');
    const {hz,channels}=format,n=body.size/(2*channels);
    bounds(hz,n,channels);
    if(!Number.isInteger(n))fail('Incomplete WAV frame.');
    const mono=new Float32Array(n);
    for(let i=0;i<n;i++){
      const p=body.at+i*channels*2,left=b.getInt16(p,true);
      mono[i]=channels===1?left/32768:(left+b.getInt16(p+2,true))/65536;
    }
    return {mono,hz,format:['pcm',hz,channels].join('-')};
  }
  function timeout(promise,ms){
    let timer;
    return Promise.race([promise,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('Decoding timed out. Try a shorter 16-bit PCM WAV.')),ms);
    })]).finally(()=>clearTimeout(timer));
  }
  async function media(bytes,mime){
    if(typeof OfflineAudioContext!=='function')fail('Use a 16-bit PCM WAV in this browser.');
    // Some browsers cannot demux a movie with the offline decoder. Inspect
    // container duration before attempting a decode. No element is played.
    const url=URL.createObjectURL(new Blob([bytes],{type:mime}));
    const el=document.createElement('video');
    el.muted=true;el.preload='metadata';
    try{
      const duration=await timeout(new Promise((ok,no)=>{
        el.onloadedmetadata=()=>ok(el.duration);
        el.onerror=()=>no(Error('Cannot read the media header. Try a 16-bit PCM WAV.'));
        el.src=url;
      }),6000);
      bounds(48000,duration*48000,1);
    }finally{
      el.onloadedmetadata=el.onerror=null;
      el.removeAttribute('src');el.load();URL.revokeObjectURL(url);
    }
    const context=new OfflineAudioContext(1,1,48000);
    let track;
    try{track=await timeout(context.decodeAudioData(bytes),10000);}
    catch{fail('No supported audio track. Try a 16-bit PCM WAV.');}
    const {sampleRate:hz,numberOfChannels:ch,length:n}=track;
    bounds(hz,n,ch);
    const a=track.getChannelData(0),b=ch===2?track.getChannelData(1):a;
    const mono=new Float32Array(n);
    for(let j=0;j<n;j++)mono[j]=.5*(a[j]+b[j]);
    return {mono,hz,format:[mime,hz,ch].join('-')};
  }
  async function decode(file){
    if(!file||file.size<44||file.size>max)fail('Choose a file up to 64 MiB.');
    const head=new DataView(await file.slice(0,16).arrayBuffer());
    const magic=head.getUint32(0),fmt=head.getUint32(4);
    if(magic===0x52494646)return wave(await file.arrayBuffer());
    if(fmt===0x66747970)return media(await file.arrayBuffer(),'video/mp4');
    if(magic===0x1a45dfa3)return media(await file.arrayBuffer(),'video/webm');
    fail('Choose a 16-bit PCM WAV, MP4 or WebM recording.');
  }
  function compare(a,b){
    if(!a||!b)return {state:'single',rows:[]};
    if(!a.signature||!b.signature)return {state:'unknown',rows:[]};
    if(a.signature===b.signature)return {state:'duplicate',rows:[]};
    if(!a.format||a.format!==b.format)return {state:'format',rows:[]};
    const ids=new Set(a.result.matches.map(r=>r.id));
    const rows=[];
    function summary(result,id){
      const marks=result.matches.filter(m=>m.id===id);
      const values=marks.map(r=>r.gain).filter(Number.isFinite).sort((x,y)=>x-y);
      const n=values.length,k=Math.floor(n/2);
      return {count:marks.length,usable:n,spread:n?values[n-1]-values[0]:null,
        median:n?(values[k]+values[n-1-k])/2:null};
    }
    for(const id of ids){
      const first=summary(a.result,id),second=summary(b.result,id);
      if(!second.count)continue;
      const reason=!first.usable||!second.usable?'absent':
        first.spread>3||second.spread>3?'variation':'measured';
      const delta=reason==='measured'?Math.round((second.median-first.median)*10)/10:null;
      rows.push({id,first,second,reason,delta});
    }
    return {state:rows.length?'shared':'separate',rows};
  }
  async function fingerprint(samples){
    if(!globalThis.crypto?.subtle)return null;
    const bytes=await globalThis.crypto.subtle.digest('SHA-256',samples);
    return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
  }
  return {decode,wave,bounds,fingerprint,compare};
});
