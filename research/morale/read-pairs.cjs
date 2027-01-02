'use strict';
// The Windows fixture clocks two independent reads of each synthetic label.
// Only times and label indices leave the fixture. Timer spacing is simulated.
const assert=require('node:assert/strict');
const {tick,states,ages}=require('./calls.js');
const scales=['clear','medium','small','retry'];
const names=scales.flatMap(s=>[s,s+'Mixed']);
const perMs=10000;
const score=()=>({available:0,calls:[0,0,0,0],wrong:[0,0,0,0]});
function summarize(samples){
  samples.sort((a,b)=>a-b);
  const quantile=q=>Math.round(samples[Math.ceil(q*samples.length)-1]/perMs*10)/10;
  return {samples:samples.length,medianMs:quantile(.5),highMs:quantile(.95),maxMs:quantile(1)};
}
function measure(pairs){
  assert(Array.isArray(pairs)&&pairs.length===names.length*states.length*2);
  const groups=names.map(name=>({name,results:ages.map(()=>[score(),score(),score()]),
    labels:states.map(()=>({hits:0,leaks:0}))}));
  const seen=new Set(),ordinary=[],retry=[];
  for(const p of pairs){
    assert(Array.isArray(p)&&p.length===9);
    const [name,index,light,a,b,va,vb,first,second]=p;
    const group=groups.find(g=>g.name===name);
    assert(group&&Number.isInteger(index)&&index>=0&&index<states.length&&(light===0||light===1));
    const key=[name,index,light].join('/');
    assert(!seen.has(key));seen.add(key);
    for(const v of [a,b])assert(Number.isInteger(v)&&v>=-1&&v<states.length);
    assert((va===-1||va===a)&&(vb===-1||vb===b));
    for(const t of [first,second]){
      assert(Number.isSafeInteger(t)&&t>0&&t<90000*perMs);
      (name.startsWith('retry')?retry:ordinary).push(t);
    }
    const raw=a===b&&a>=0,veto=va===vb&&va>=0;
    const mixed=name.endsWith('Mixed');
    if(!mixed&&raw&&a===index)group.labels[index].hits++;
    if(mixed&&veto)group.labels[index].leaks++;
    // Every pair starts fresh. A mixed image should always stay silent.
    // No attempt to reconstruct a missed read or reschedule a busy timer.
    for(const [j,limit] of ages.entries())for(let skip=0;skip<3;skip++){
      const delay=(skip+1)*tick*perMs;
      if(first>=delay)continue;
      const fresh=delay+second-first<=limit*perMs;
      const r=group.results[j][skip];r.available++;
      [raw,veto,raw&&fresh,veto&&fresh].forEach((accept,k)=>{
        if(!accept)return;
        r.calls[k]++;
        if(mixed||a!==index)r.wrong[k]++;
      });
    }
  }
  return {...summarize(ordinary.concat(retry)),ordinary:summarize(ordinary),retry:summarize(retry),groups};
}

function test(){
  const data=names.flatMap(name=>states.flatMap((_,i)=>[0,1].map(light=>{
    const filtered=name.endsWith('Mixed')?-1:i;
    return [name,i,light,i,i,filtered,filtered,20*perMs,120*perMs];
  })));
  const exact=measure(data);
  assert.equal(exact.samples,224);assert.equal(exact.medianMs,20);
  assert.equal(exact.ordinary.samples,168);assert.equal(exact.retry.samples,56);
  assert.deepEqual(summarize(Array.from({length:20},(_,i)=>(20-i)*perMs)),
    {samples:20,medianMs:10,highMs:19,maxMs:20});
  assert.equal(exact.highMs,120);assert.equal(exact.maxMs,120);
  const [short,medium]=[1040,1300].map(ms=>ages.indexOf(ms));
  const clear=exact.groups[0].results,mixed=exact.groups[1].results;
  for(const [i,g] of exact.groups.entries())for(const label of g.labels)
    assert.deepEqual(label,{hits:i%2?0:2,leaks:0});
  assert.deepEqual(clear[short][1].calls,[14,14,0,0]);
  assert.deepEqual(clear[medium][1],{available:14,calls:[14,14,14,14],wrong:[0,0,0,0]});
  assert.deepEqual(clear[medium][2].calls,[14,14,0,0]);
  assert.deepEqual(mixed[medium][0],{available:14,calls:[14,0,14,0],wrong:[14,0,14,0]});
  const trial=structuredClone(data);
  trial[0][7]=520*perMs; // The first read still owns the next slot.
  trial[1][8]=280*perMs; // Exactly 1,300 ms after the first completion with one skip.
  trial[2][8]=280*perMs+1;
  trial[3].splice(3,4,1,2,1,2);
  trial[4].splice(3,4,0,0,0,0);
  trial[5].splice(3,4,-1,-1,-1,-1);
  trial[14][5]=trial[14][6]=0; // OCR missed Routing on both reads.
  const result=measure(trial);
  assert.deepEqual(result.groups[1].labels[0],{hits:0,leaks:1});
  assert.deepEqual(result.groups[0].labels[2],{hits:0,leaks:0});
  const [one,two]=result.groups[0].results[medium];
  assert.deepEqual(one,{available:13,calls:[11,11,11,11],wrong:[1,1,1,1]});
  assert.deepEqual(two,{available:14,calls:[12,12,11,11],wrong:[1,1,1,1]});
  for(const damage of [v=>v.pop(),v=>{v[1]=v[0];},v=>v[0].push(0),
    ...[[0,'bad'],[1,7],[2,2],[3,-2],[4,8],[5,2],[6,1],[7,0],[7,.9],[8,Infinity],[8,90000*perMs]]
      .map(([k,value])=>v=>{v[0][k]=value;})]){
    const bad=structuredClone(data);damage(bad);assert.throws(()=>measure(bad));
  }
}
module.exports={measure,test};
if(require.main===module){test();console.log('Synthetic read pairs passed.');}
