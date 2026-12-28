'use strict';
const assert=require('node:assert/strict');
function resources(text){
  const samples=[];
  for(const line of text.split(/\r?\n/)){
    const m=line.match(/resources elapsedMs=(\d+) cpuMs=(\d+) privateMiB=(\d+) workingMiB=(\d+) handles=(\d+) menuMask=(True|False)$/);
    if(!m)continue;
    const [t,cpu,privateMiB,workingMiB,handles]=m.slice(1,6).map(Number);
    if([t,cpu,privateMiB,workingMiB,handles].every(Number.isSafeInteger))
      samples.push({t,cpu,privateMiB,workingMiB,handles});
  }
  if(!samples.length)return null;
  const peak=k=>samples.reduce((v,r)=>Math.max(v,r[k]),0);
  let elapsed=0,cpu=0,gaps=0;
  for(let i=1;i<samples.length;i++){
    const d=samples[i].t-samples[i-1].t, c=samples[i].cpu-samples[i-1].cpu;
    if(d<=0||d>15000||c<0){gaps++;continue;}
    elapsed+=d;cpu+=c;
  }
  return {samples:samples.length,seconds:elapsed/1000,gaps,
    averageCores:elapsed?+(cpu/elapsed).toFixed(2):null,
    peakPrivateMiB:peak('privateMiB'),peakWorkingMiB:peak('workingMiB'),peakHandles:peak('handles')};
}
function describe(m){
  if(!m)return 'No resource samples in this log.';
  return m.samples+' samples, peak private '+m.peakPrivateMiB+' MiB, peak working set '+m.peakWorkingMiB+
    ' MiB, peak handles '+m.peakHandles+', mean CPU '+(m.averageCores??'unknown')+
    ' logical cores over '+Math.round(m.seconds)+' s. Excluded gaps '+m.gaps+'.';
}
function frameTimes(ms){
  assert(Array.isArray(ms)&&ms.length>=2&&ms.every(v=>Number.isFinite(v)&&v>0),'Supply at least two positive frame intervals in ms');
  const sorted=ms.slice().sort((a,b)=>a-b);
  const percentile=p=>sorted[Math.ceil(p*sorted.length)-1];
  const round=n=>+n.toFixed(2);
  return {frames:ms.length,meanFps:round(ms.length*1000/ms.reduce((a,b)=>a+b,0)),
    medianMs:round(percentile(.50)),p95Ms:round(percentile(.95)),p99Ms:round(percentile(.99)),
    over33ms:ms.filter(n=>n>1000/30).length,over50ms:ms.filter(n=>n>50).length};
}
function test(){
  const sample=(t,cpu)=>'resources elapsedMs='+t+' cpuMs='+cpu+' privateMiB=123 workingMiB=82 handles=56 menuMask=False';
  assert.equal(resources('no data'),null);
  assert.equal(resources(sample(2,8)).averageCores,null);
  const s=resources([sample(100,1000),sample(5100,8500),sample(35100,19000),'partial'].join('\r\n'));
  assert.deepEqual(s,{samples:3,seconds:5,gaps:1,averageCores:1.5,peakPrivateMiB:123,peakWorkingMiB:82,peakHandles:56});
  assert.equal(resources([sample(5000,50),sample(6000,10)].join('\n')).gaps,1);
  const a=frameTimes([...Array(98).fill(10),40,70]);
  assert.deepEqual(a,{frames:100,meanFps:91.74,medianMs:10,p95Ms:10,p99Ms:40,over33ms:2,over50ms:1});
  assert.throws(()=>frameTimes([10,0]));
  assert.throws(()=>frameTimes([NaN,50]));
  console.log('Process samples, missing intervals and frame timing distributions passed.');
}
module.exports={resources,describe,frameTimes};
if(require.main===module){
  const [action='check',filename]=process.argv.slice(2);
  if(action==='check')test();
  else {
    const text=require('node:fs').readFileSync(filename,'utf8');
    if(action==='log')console.log(describe(resources(text)));
    else if(action==='frames')console.log(frameTimes(JSON.parse(text)));
    else throw Error('Choose check, log or frames.');
  }
}
