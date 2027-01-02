'use strict';
const assert=require('node:assert/strict');
const {convert,scan,reference,rate,limit,describe}=require('./signal.js');
const empty=ms=>new Float32Array(Math.round(ms*rate/1000));
function random(seed){
  return ()=>{seed=seed*16807%2147483647;return seed/2147483647*2-1;};
}
function place(x,sample,ms,gain){
  const start=Math.round(ms*rate/1000);
  for(let i=0;i<sample.length&&start+i<x.length;i++)x[start+i]+=gain*sample[i];
}
function bound(x){
  let clipped=0;
  for(let i=0;i<x.length;i++){
    if(Math.abs(x[i])>1){clipped++;x[i]=Math.sign(x[i]);}
  }
  return clipped;
}
function synthetic(){
  assert.throws(()=>convert([1,2,3],8000));
  assert.throws(()=>convert([1,NaN,1,1],44100));
  assert.throws(()=>convert([1,Infinity],rate));
  assert.throws(()=>convert(empty(limit*1000+1),rate));
  assert.throws(()=>reference('blank',empty(1500)));
  assert.throws(()=>scan([],empty(1500)));
  for(const hz of [12000,16000,22050,32000,44100,48000,96000]){
    const unit=new Float32Array(hz).fill(.25);
    const answer=convert(unit,hz);
    assert.equal(answer.length,rate);
    assert(answer.every(v=>Math.abs(v-.25)<1e-6));
    // Confirm overlap weights against a separate exact integer-grid sum.
    const noise=random(hz);
    const raw=unit.slice(0,Math.floor(hz/50)).map(()=>noise());
    const got=convert(raw,hz);
    for(let i=0;i<got.length;i++){
      let total=0;
      for(let j=0;j<raw.length;j++){
        const common=Math.min((i+1)*hz,(j+1)*rate)-Math.max(i*hz,j*rate);
        if(common>0)total+=common*raw[j]/hz;
      }
      assert(Math.abs(total-got[i])<1e-6);
    }
  }
  // Aperiodic seeded noise only. Check a transform against direct summation.
  const rng=random(8813),x=empty(1860).map(()=>rng()*.24),model=reference('noise',x);
  const {levels}=describe(x);
  const bins=[[5,7],[7,9],[9,11],[11,13],[13,15],[15,17]];
  for(const f of [0,33,70]){
    for(const [j,[a,b]] of bins.entries()){
      let band=0;
      for(let k=a;k<b;k++){
        let c=0,s=0;
        for(let i=0;i<512;i++){
          const raw=x[120*f+i]*Math.sin(Math.PI*i/511)**2;
          c+=raw*Math.cos(2*Math.PI*i*k/512);s+=raw*Math.sin(2*Math.PI*i*k/512);
        }
        band+=(c*c+s*s)/(b-a);
      }
      assert(Math.abs(levels[f*24+j]-band)<.00001);
    }
  }
  const out=empty(6100);
  place(out,x,700,.5);place(out,x,2920,.125);
  const got=scan([model],out);
  assert.deepEqual(got.matches.map(r=>[r.ms,r.gain]),[[700,-6],[2920,-18.1]]);
  const duplicate={...model,id:'second'};
  assert.throws(()=>scan([model,model],out));
  assert.equal(scan([model,duplicate],out).matches.length,0);
  for(const scene of [empty(2000),x.slice(0,10000),x.slice().reverse(),empty(6000).map(()=>rng()*.6)])
    assert.equal(scan([model],scene).matches.length,0);
  return {bins:18,rates:7,matched:got.matches.length};
}
function example(library){
  const {tracks,shots,common}=library;
  const expected=[{ms:680,gain:.3},{ms:3590,gain:.1},{ms:6420,gain:.3}];
  const x=empty(9420);
  for(const {ms,gain} of expected)place(x,tracks.get(common),ms,gain);
  place(x,shots[0],7018,.60);
  bound(x);
  return x;
}
// Mix the recordings in a different order with echoes and varying overall
// level. These points exercise a second path through the detector. No
// threshold is inferred from a response during a test.
function validation(lib){
  const {patterns,shots,tracks}=lib;
  let count=0;
  const p=patterns.slice().sort((a,b)=>a.id<b.id?-1:1);
  const errors=[];
  let fragments=0,found=0,missed=0,other=0,masked=0,wrong=0;
  for(const gain of [.07,.22])for(const group of [p.slice(0,13),p.slice(13)]){
    const mix=empty(group.length*3060+1350),noise=random(320896+count);
    const targets=[];
    for(const [j,model] of group.entries()){
      const start=400+j*3060+Math.abs(noise())*112;
      const spoken=tracks.get(model.id),volume=j%3===0?-gain:gain;
      place(mix,spoken,start,volume);place(mix,spoken,start+42,volume*.22);
      const at=start+Math.abs(noise())*1215;
      const q=(j*13+7+count)%25;
      place(mix,shots[q],at,.41);
      place(mix,shots[(q+17)%25],at+54,.26);
      count++;targets.push({id:model.id,start});
    }
    for(let i=0;i<mix.length;i++)mix[i]+=noise()*.0065;
    bound(mix);
    const {matches}=scan(patterns,mix);
    for(const m of matches){
      const k=targets.findIndex(t=>t.id===m.id&&Math.abs(m.ms-t.start)<25);
      if(k===-1)wrong++;
      else{
        targets.splice(k,1);
        found++;
        if(m.gain===null)masked++;
        else errors.push(Math.abs(m.gain-20*Math.log10(gain)));
      }
    }
    missed+=targets.length;
    // Clipped on both sides. Silence pads the duration and forces the
    // matcher to reject the incomplete take on its evidence, not length.
    for(const t of group){
      if(gain!==.07)continue;
      const x=empty(4500),r=tracks.get(t.id),first=Math.floor(r.length*.32);
      place(x,r.slice(first,Math.floor(r.length*.68)),1300,.2);
      const test=scan(patterns,x);
      fragments++;
      other+=test.matches.length;
    }
  }
  assert.equal(found+missed,50);assert.equal(wrong,0);assert.equal(other,0);
  return {found,missed,wrong,masked,fragments,fragmentMatches:other,
    largestError:errors.length?Number(Math.max(...errors).toFixed(2)):null};
}
function evaluate(lib){
  const {patterns,tracks,common,shots}=lib;
  const {roundtrip}=require('./library.cjs');
  const exampleResult=scan(patterns,example(lib));
  assert.deepEqual(exampleResult.matches.map(m=>m.id),[common,common,common]);
  const [a,b]=exampleResult.matches;
  assert(Math.abs((a.gain-b.gain)-20*Math.log10(3))<.2);
  const groups=[patterns.slice(0,13),patterns.slice(13)];
  const largest=arr=>arr.length?Number(Math.max(...arr).toFixed(3)):null;
  function run(mode){
    const gains=[],times=[],missed=[];
    let positives=0,wrong=0,dropped=0,clipped=0;
    for(const group of groups){
      const x=empty(group.length*3000+750),expected=[];
      const rng=random(37+group.length);
      for(const [i,p] of group.entries()){
        const k=patterns.indexOf(p),source=tracks.get(p.id);
        const ms=450+i*3000+(k*173%113)/10;
        const gain=k%2===0 ? .1 : .3;
        const shot=shots[k],cue=ms+285+(k*121)%985;
        if(mode==='reverse')place(x,source.slice().reverse(),ms,gain);
        else if(mode!=='shots'){
          place(x,source,ms,gain);
          expected.push({ms:ms+(mode==='aac'?1024/48:0),gain,id:p.id});
        }
        if(['light','heavy','shots'].includes(mode)){
          place(x,shot,cue,mode==='light' ? .25 : .8);
          if(mode==='heavy'||mode==='shots'){
            place(x,shots[(k+11)%25],cue+117,.6);
            place(x,shots[(k+19)%25],cue+293,.75);
          }
        }
      }
      if(['light','heavy','shots'].includes(mode)){
        const scale=mode==='light' ? .004 : .017;
        for(let j=0;j<x.length;j++)x[j]+=rng()*scale;
      }
      clipped+=bound(x);
      const result=scan(patterns,mode==='aac'?roundtrip(x):x);
      dropped+=result.held;
      const unused=new Set(expected);
      for(const m of result.matches){
        const row=expected.find(e=>unused.has(e)&&e.id===m.id&&Math.abs(e.ms-m.ms)<=30);
        if(!row){wrong++;continue;}
        unused.delete(row);positives++;
        times.push(Math.abs(row.ms-m.ms));
        if(m.gain!==null)gains.push(Math.abs(m.gain-20*Math.log10(row.gain)));
      }
      missed.push(...[...unused].map(e=>e.id));
    }
    assert.equal(wrong,0,'An incorrect or repeated match in '+mode);
    if(['clean','aac'].includes(mode)){
      assert.equal(positives,25);assert.equal(gains.length,25);
      assert(largest(times)<12&&largest(gains)<1);
    }
    if(mode==='light')assert(positives>=22);
    return {mode,positives,wrong,held:dropped,missed:missed.length,levels:gains.length,
      offset:largest(times),levelError:largest(gains),clipped};
  }
  const tests=['clean','aac','light','heavy','shots','reverse'].map(run);
  const absent=patterns.map((p,i)=>{
    const x=empty(4600);place(x,tracks.get(p.id),1280+(53*i%102)/10,.18);
    const result=scan(patterns.filter(q=>q!==p),x);
    assert.equal(result.matches.length,0,'Confused an unlisted recording with a listed one');
    return result.top;
  });
  return {tests,validation:validation(lib),withheld:absent.length,highestAbsent:Math.max(...absent),demo:exampleResult};
}
module.exports={synthetic,evaluate,example,place,empty};
if(require.main===module)console.log(synthetic());
