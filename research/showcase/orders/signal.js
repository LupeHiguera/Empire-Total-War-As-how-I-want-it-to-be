'use strict';
// No device, file, codec or network access. The same matcher runs in Node
// and on the local page. Only sparse measurements of the author's own
// spoken replies leave the reference builder.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.SpeechCheck=api;
})(globalThis,function(){
  const rate=12000,N=512,hop=120,frames=24,limit=45;
  const edges=[5,7,9,11,13,15,17,20,23,26,30,34,39,45,51,58,66,75,85,97,111,127,146,168,193];
  const bands=edges.length-1;
  const rule={score:.44,margin:.09,groups:.16,phase:.70,quarter:.55,strong:.64,needed:16,spread:3};
  const fail=why=>{throw Error(why);};
  const rounded=v=>Math.round(v*1000)/1000;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  // Integrate each output interval, including the two fractional ends.
  function convert(input,hz){
    if(!Number.isInteger(hz)||hz<rate||hz>96000||!input?.length||input.length>hz*limit)
      fail('Choose at most 45 seconds at 12–96 kHz.');
    const step=hz/rate;
    const out=new Float32Array(Math.floor(input.length*rate/hz));
    for(let i=0;i<out.length;i++){
      const left=i*step,right=Math.min(input.length,(i+1)*step);
      let sum=0;
      for(let j=Math.floor(left);j<right;j++){
        const sample=input[j];
        if(!Number.isFinite(sample)||Math.abs(sample)>8)fail('Invalid audio samples.');
        sum+=sample*(Math.min(right,j+1)-Math.max(left,j));
      }
      out[i]=sum/step;
    }
    return out;
  }
  const cos=[],sin=[],reverse=[],taper=[];
  for(let i=0;i<N;i++){
    const a=2*Math.PI*i/N;
    cos.push(Math.cos(a));sin.push(-Math.sin(a));
    taper.push(.5-.5*Math.cos(2*Math.PI*i/(N-1)));
    let j=0;
    for(let m=1;m<N;m*=2)j=(j<<1)|Number(!!(i&m));
    reverse.push(j);
  }
  function describe(x){
    const n=Math.floor((x.length-N)/hop)+1;
    if(n<1||n>limit*100)fail('Audio length outside the measurement window.');
    const features=new Int8Array(n*bands),levels=new Float32Array(n*bands),peak=new Float32Array(n);
    const re=new Float64Array(N),im=new Float64Array(N),db=new Float64Array(bands);
    for(let f=0;f<n;f++){
      for(let j=0;j<N;j++)re[reverse[j]]=x[f*hop+j]*taper[j];
      im.fill(0);
      for(let h=1;h<N;h*=2){
        const stride=N/(h*2);
        for(let i=0;i<N;i+=2*h)for(let j=i;j<i+h;j++){
          const w=(j-i)*stride,k=j+h;
          const a=cos[w]*re[k]-sin[w]*im[k],b=sin[w]*re[k]+cos[w]*im[k];
          re[k]=re[j]-a;im[k]=im[j]-b;
          re[j]+=a;im[j]+=b;
        }
      }
      const start=f*bands;
      let top=-200;
      for(let j=0;j<bands;j++){
        let power=0;
        for(let k=edges[j];k<edges[j+1];k++)power+=re[k]*re[k]+im[k]*im[k];
        const mean=power/(edges[j+1]-edges[j]);
        levels[start+j]=mean;
        db[j]=10*Math.log10(mean+1e-20);
        top=Math.max(top,db[j]);
      }
      peak[f]=top;
      // Contrast with nearby frequency bands. Suppress very quiet bins.
      const v=i=>Math.max(db[clamp(i,0,bands-1)],top-39);
      let square=0;
      for(let j=0;j<bands;j++){
        const d=v(j)-.25*(v(j-3)+v(j-2)+v(j+2)+v(j+3));
        re[j]=d;square+=d*d;
      }
      if(square<1||top< -70)continue;
      const scale=100/Math.sqrt(square);
      for(let j=0;j<bands;j++)features[start+j]=Math.round(scale*re[j]);
    }
    return {features,levels,peak,n};
  }

  // Each anchor carries 32 ordering comparisons, never sample amplitudes.
  const intervals=Array.from({length:32},(_,j)=>{
    const start=76+(j*131)%322;
    return [start,start+4+(j*17)%41];
  });
  function code(x,p){
    let b=0;
    for(let i=0;i<32;i++){
      const pair=intervals[i];
      const a=p+pair[0],d=p+pair[1];
      b=(b<<1)|Number(x[a]+x[a+1]+x[a+2]>x[d]+x[d+1]+x[d+2]);
    }
    return b;
  }
  function bits(v){
    v-=v>>>1&0x55555555;
    v=(v&0x33333333)+(v>>>2&0x33333333);
    return ((v+(v>>>4)&0x0f0f0f0f)*0x01010101)>>>24;
  }
  function phase(pattern,x,offset){
    let top=0,floor=0,delta=0;
    const max=Math.min(150,x.length-((offset+pattern.n-1)*hop+N));
    const min=Math.max(-150,-offset*hop);
    for(let d=min;d<=max;d++){
      let sum=0,lo=192,hi=0;
      for(let q=0;q<4;q++){
        let mismatch=0;
        for(let i=q*6;i<(q+1)*6;i++){
          const a=pattern.anchors[i];
          mismatch+=bits(a.code^code(x,(offset+a.k)*hop+d));
        }
        lo=Math.min(lo,mismatch);hi=Math.max(hi,mismatch);sum+=mismatch;
      }
      // Preserve a consistent polarity even if a capture is inverted.
      const agree=Math.max(sum,768-sum);
      if(agree>top){top=agree;floor=sum>384?lo:192-hi;delta=d;}
    }
    return {fraction:top/768,low:floor/192,delta};
  }
  function reference(id,x){
    const {features,levels,peak,n}=describe(x);
    if(!/^[a-z0-9_-]{1,32}$/.test(id)||n>300)fail('Unexpected reference.');
    const high=Math.max(...peak),active=[];
    for(let i=0;i<n;i++)if(peak[i]>=high-23&&peak[i]>-65)active.push(i);
    if(active.length<frames)fail('Too little active speech.');
    const anchors=Array.from({length:frames},(_,j)=>{
      const k=active[Math.floor((j+.5)*active.length/frames)],at=k*bands;
      const bins=Array.from({length:bands},(_,i)=>i).sort((a,b)=>levels[at+b]-levels[at+a]).slice(0,3);
      const power=10*Math.log10(bins.reduce((s,b)=>s+levels[at+b],0));
      return {k,code:code(x,k*hop),profile:Array.from(features.subarray(at,at+bands)),bins,power:rounded(power)};
    });
    return {id,n,anchors};
  }
  function scoreAt(raw,a,offset){
    const at=(offset+a.k)*bands;
    let sum=0;
    for(let j=0;j<bands;j++)sum+=a.profile[j]*raw[at+j];
    return sum*.0001;
  }
  function inspect(pattern,track,offset){
    const groups=[0,0,0,0],ratios=[];
    for(let i=0;i<frames;i++){
      const a=pattern.anchors[i];
      const dot=scoreAt(track.features,a,offset);
      groups[Math.floor(i/6)]+=dot/6;
      if(dot<rule.strong)continue;
      const at=(offset+a.k)*bands;
      const power=a.bins.reduce((s,j)=>s+track.levels[at+j],0);
      if(power>0)ratios.push(10*Math.log10(power)-a.power);
    }
    ratios.sort((a,b)=>a-b);
    const quantile=q=>{
      const x=(ratios.length-1)*q,k=Math.floor(x);
      return ratios[k]+(ratios[Math.ceil(x)]-ratios[k])*(x-k);
    };
    const spread=ratios.length>=rule.needed?quantile(.75)-quantile(.25):null;
    const gain=spread!==null&&spread<=rule.spread?Math.round(10*quantile(.5))/10:null;
    return {covered:Math.min(...groups)>=rule.groups,strong:ratios.length,
      spread:spread===null?null:rounded(spread),gain};
  }
  function score(pattern,track){
    const {n,anchors}=pattern;
    if(anchors.length!==frames||n<1||n>300)fail('Invalid reference.');
    // Require a full reference window. Do not fill missing audio with zeros.
    const out=new Float32Array(Math.max(0,track.n-n+1));
    for(const a of anchors){
      if(!Number.isInteger(a.k)||a.k<0||a.k>=n||a.profile.length!==bands)fail('Invalid reference sample.');
      for(let i=0;i<out.length;i++)out[i]+=scoreAt(track.features,a,i)/frames;
    }
    return out;
  }
  function scan(patterns,x){
    if(!patterns.length||patterns.length>32||new Set(patterns.map(p=>p.id)).size!==patterns.length)
      fail('Expected distinct reference names.');
    const track=describe(x);
    const scores=patterns.map(p=>score(p,track)),peaks=[];
    let top=0;
    for(const [r,raw] of scores.entries()){
      for(let i=0;i<raw.length;i++){
        const v=raw[i];if(v>top)top=v;
        if(v>=rule.score&&v>(raw[i-1]??-1)&&v>=(raw[i+1]??-1))peaks.push({r,i,v});
      }
    }
    const matches=[],held=[];
    for(const {r,i,v} of peaks.sort((a,b)=>b.v-a.v)){
      if(held.some(j=>Math.abs(i-j)<45))continue;
      held.push(i);
      // Suppress nearby alternate explanations even if the competing score
      // is below the detection floor. Exclude the same take's local peak.
      let runner=0;
      for(const [other,raw] of scores.entries()){
        for(let j=Math.max(0,i-35);j<=Math.min(raw.length-1,i+35);j++){
          if(r!==other||Math.abs(i-j)>=12)runner=Math.max(runner,raw[j]);
        }
      }
      if(v-runner<rule.margin)continue;
      const p=patterns[r],sync=phase(p,x,i);
      if(sync.fraction<rule.phase||sync.low<rule.quarter)continue;
      const start=i*hop+sync.delta;
      const aligned=describe(x.subarray(start,start+(p.n-1)*hop+N));
      const detail=inspect(p,aligned,0);
      if(!detail.covered)continue;
      matches.push({id:p.id,ms:Math.round(start*1000/rate),phase:rounded(sync.fraction),quarter:rounded(sync.low),
        score:rounded(Math.min(1,v)),margin:rounded(v-runner),
        strong:detail.strong,gain:detail.gain,spread:detail.spread});
    }
    return {ms:Math.round(1000*x.length/rate),top:rounded(Math.min(1,top)),
      held:held.length-matches.length,matches:matches.sort((a,b)=>a.ms-b.ms)};
  }
  return {convert,reference,scan,rate,limit,rule,describe};
});
