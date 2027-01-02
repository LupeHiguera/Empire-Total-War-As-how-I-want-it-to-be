'use strict';
// A local aid for finding changes in a noisy recording. Markers describe the
// entire mix and never identify particular sounds, regiments or movements.
const SoundChanges=(()=>{
  const step=10,limit=60,bytes=64*1024*1024,rate=24000;
  function scan(buffer){
    const channels=buffer.numberOfChannels,length=buffer.length,hz=buffer.sampleRate;
    if(!Number.isInteger(channels)||channels<1||channels>8||hz!==rate||
       !Number.isSafeInteger(length)||length<rate/5||length>rate*limit)
      throw new RangeError('Use a clip between 0.2 and 60 seconds with one to eight audio channels.');
    const size=hz*step/1000,total=Math.floor(length/size);
    const energy=new Float64Array(total),edge=new Float64Array(total);
    for(let ch=0;ch<channels;ch++){
      const samples=buffer.getChannelData(ch);
      if(samples.length!==length)throw new RangeError('Missing channel samples.');
      let previous=samples[0];
      for(let i=0;i<total;i++){
        let full=0,high=0;
        for(let j=i*size;j<(i+1)*size;j++){
          const x=samples[j],delta=x-previous;
          full+=x*x;high+=delta*delta;previous=x;
        }
        if(!Number.isFinite(full+high))throw new RangeError('Malformed channel samples.');
        // Sum power, so opposing channels cannot silently cancel a transient.
        energy[i]+=full/(size*channels);
        edge[i]+=high/(size*channels);
      }
    }
    const db=power=>10*Math.log10(Math.max(power,1e-12));
    const wide=energy.map(db),bright=edge.map(db),top=Math.max(...wide);
    const levels=Array.from(wide,v=>Math.max(-56,Math.round(v-top)));
    if(top<=-96)return {levels:levels.fill(-56),peaks:[],step};
    const median=values=>{
      const sorted=values.sort((a,b)=>a-b);
      return (sorted[4]+sorted[5])*.5;
    };
    function rise(band,i){
      const floor=Math.max(top-56,median(band.slice(i-11,i-1)));
      const change=band[i]-floor;
      return change>=9&&band[i]-Math.max(band[i-1],band[i-2])>=4?change:0;
    }
    const peaks=[];
    for(let i=11;i<total;i++){
      if(levels[i]<-42)continue;
      const jump=Math.max(rise(wide,i),rise(bright,i));
      if(!jump)continue;
      const ms=step*i;
      if(peaks.length&&ms-peaks.at(-1).ms<90)continue;
      peaks.push({ms,rise:Math.round(jump)});
    }
    return {levels,peaks,step};
  }
  function aligned(videoSeconds,audioSeconds){
    return Number.isFinite(audioSeconds)&&Number.isFinite(videoSeconds)&&videoSeconds>0&&
      audioSeconds>0&&Math.abs(videoSeconds-audioSeconds)<=.0800001;
  }
  function visible(scan,start,end){
    return scan.peaks.filter(p=>p.ms>=start&&p.ms<=end)
      .sort((a,b)=>b.rise-a.rise||a.ms-b.ms).slice(0,12).sort((a,b)=>a.ms-b.ms);
  }
  return {scan,aligned,visible,rate,bytes,limit};
})();
if(typeof module==='object'&&module.exports)module.exports=SoundChanges;
