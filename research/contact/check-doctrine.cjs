'use strict';
// End-to-end check from an individual fire plan to reviewed rank signals.
// Only geometric test pulses are used. No recording is opened or written.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const api=require('./signal.js'),fx=require('./fixture.js');
const html=fs.readFileSync(path.join(__dirname,'../doctrine/index.html'),'utf8');
const source=html.match(/<script id="doctrine">([\s\S]+?)<\/script>/)[1];
const model=vm.runInNewContext(source+'\nDrill');
const {simulate,scenarios}=model;
let scans=0,pulses=0;
function onsets(run){
  // The detector cannot distinguish the men sharing an area at a given time.
  const groups=[new Set(),new Set(),new Set()];
  for(const [id,t] of run.fired.entries()){
    if(t!==null)groups[run.men[id].rank-1].add(t*100);
  }
  const raw=groups.map(g=>Array.from(g).sort((a,b)=>a-b));
  assert.deepEqual(raw,Array.from(model.bursts(run),row=>Array.from(row,v=>v.at*100)));
  return raw;
}
function read(run,width,height,step,paint){
  const times=onsets(run);
  const scanner=api.scan({mode:'ranks',width,height,zones:api.presets('ranks')});
  const Contact=run.impact*100;
  for(let ms=0;ms<=Contact;ms+=step)scanner.push(ms,paint(ms,times));
  const result=scanner.finish();
  assert.equal(result.gaps.length,0);
  const slot={mode:'ranks',source:'sample',focus:false,result,marks:{'In range':0,Contact},
    reviews:result.events.map(()=>'visible')};
  const cycle=api.cycle(slot);
  assert.equal(cycle.state,'ready');
  assert.deepEqual(cycle.rows.map(r=>r.flashes.map(e=>e.at)),times);
  for(const [area,row] of cycle.rows.entries())for(const p of row.flashes){
    const event=result.events[p.index];
    assert.equal(event.area,area);assert.equal(event.at,p.at);
    assert.deepEqual(p.interval,[p.at-step,p.at]);
  }
  scans++;pulses+=result.events.length;
  return slot;
}
// Real browser fixture at 20 frames/s, derived from the two reference plans.
const takes=['a','b'].map(take=>{
  const run=simulate(scenarios.rally,take==='a'?'lanes':'responsive');
  assert.equal((fx.rally.frames-1)*fx.step,run.impact*100);
  return read(run,fx.w,fx.h,fx.step,ms=>fx.field('ranks',ms/fx.step,take));
});
assert.throws(()=>fx.field('decks',0,'a'),/rank/);
assert.throws(()=>fx.field('ranks',0,'z'),/rank/);
const pair=api.cyclePair(...takes);
assert.deepEqual(pair.rows.map(r=>r.delta),[0,0,null]);
assert.deepEqual(pair.a.rows[0].flashes.map(p=>p.at),[3000]);
assert.deepEqual(pair.b.rows[0].flashes.map(p=>p.at),[3000,7100]);
assert.equal(pair.b.rows[1].flashes[0].at,7100);

// Reuse eight tiny frames for all combinations of one light per rank.
// At 10 frames/s every modeled tick is observed exactly once.
const w=96,h=64;
const frames=Array.from({length:8},(_,mask)=>{
  const data=new Uint8ClampedArray(w*h*4);
  for(let i=0;i<w*h;i++)data[i*4+3]=255;
  for(let i=0;i<3;i++)if(mask&(1<<i)){
    const left=19+i*27;
    for(let y=30;y<35;y++)for(let x=left;x<left+5;x++)
      data.set([255,187,43],(y*w+x)*4);
  }
  return data;
});
const picture=(ms,times)=>frames[times.reduce((mask,r,i)=>mask|(r.includes(ms)?1<<i:0),0)];
for(const [list,ids] of [[model.trials(),model.review],[model.shuffled(),model.otherReview]]){
  for(const n of ids)for(const rule of ['clock','lanes','responsive']){
    read(simulate(list[n-1],rule),w,h,100,picture);
  }
}
assert.equal(scans,83);
console.log('Rank signals • '+scans+' synthetic scans, '+pulses+
  ' onsets. Identical first times can hide a later flash from the front.');
