'use strict';
// No installation needed for the mathematical and preview integrity tests.
const assert=require('node:assert/strict');
const {step,hold,travel,radii,axes,measure,compare,reel,summarize}=require('./settling.cjs');
function replayTests(){
  const hash='b'.repeat(64),slots=Array.from({length:9},(_,i)=>'slot'+i);
  const frames=Array.from({length:8},(_,i)=>Array.from({length:4},(_,j)=>[i/11,j/17,(i+j)/23]));
  const pts=frames.map(frame=>frame.map(point=>point.map(x=>Math.round(x*1000))));
  const clips=slots.map((slot,i)=>({slot,hit:30,land:80,end:350,pts:structuredClone(pts),id:'case'+String.fromCharCode(97+i)}));
  function run(text,limit=9,indices=[0,1,2,3]){
    const preview=reel(text,hash,slots);
    for(const slot of slots.slice(0,limit))preview.observe(slot,30,80,frames,indices);
    return preview.finish();
  }
  const line=data=>'const film='+JSON.stringify(data)+';';
  const good=line({hash,clips});
  assert.deepEqual(run(good),{count:9*frames.length*4*3,shots:Object.fromEntries(clips.map(c=>[c.slot,c.id]))});
  assert.equal(run(good,8),null);
  assert.equal(run(good,9,[0,1,2,2]),null);
  assert.equal(run(good,9,[0,1,3,2]),null);
  assert.equal(run(good+'\n'+good),null);
  for(const text of [null,'const film=bad;',good.slice(0,-4),line({hash:'a'.repeat(64),clips})])assert.equal(run(text),null);
  const changes=[c=>c.pop(),c=>c[1].id=c[0].id,c=>c[1].slot=c[2].slot,c=>c[4].id='../other',
    c=>c[5].end+=step,c=>c[1].hit++,c=>c[1].land--,c=>c[3].pts.pop(),c=>c[2].pts[1][1].pop(),
    c=>c[8].pts[7][3][1]+=1,c=>c[6].pts[1][3][2]='0'];
  for(const alter of changes){
    const copy=structuredClone(clips);alter(copy);
    assert.equal(run(line({hash,clips:copy})),null);
  }
}
function test(){
  assert.deepEqual([step,hold,travel],[50,150,250]);
  const frame=y=>[[0,y,0],[0,y+.25,0],[-.25,y+.25,0],[.25,y+.25,0]];
  const b=(from,to,reentry=0)=>({from,to,reentry});
  const repeated=[1,.01,.8,.7,.01,.015,.01,0].map(frame);
  const held=measure(repeated,180);
  assert.deepEqual(held.height[1].all,b(-30,20,150));
  assert.equal(measure(repeated.slice(0,-1),180).height[1].all,null);
  assert.equal(measure([0,0,0].map(frame),0).space[0].all,null);
  const flat=measure([0,0,0,0].map(frame),25);
  assert.deepEqual(flat.height[0].all,b(null,-25));
  assert.equal(compare(flat.space[0].all,b(-5,45)),'unknown');
  assert.equal(compare(null,b(-5,45)),'unknown');
  assert.equal(compare(b(-20,30),b(30,80)),'overlap');
  assert.equal(compare(b(31,81),b(-20,30)),'trial');
  assert.equal(compare(b(-20,30),b(-81,-31)),'stock');
  assert.equal(compare(b(-25,25),b(-25,25)),'overlap');
  const drift=Array.from({length:10},(_,i)=>frame(0).map(([x,y])=>[x,y,i/8]));
  const moving=measure(drift,99);
  assert.deepEqual(moving.follow,[{from:50,to:300,hip:.625,shift:0},{from:100,to:350,hip:.625,shift:0}]);
  assert.equal(moving.space[2].all,null);
  assert.deepEqual(moving.height[2].all,b(null,-99));
  const exact=measure(drift,200);
  assert.deepEqual(exact.follow[0],exact.follow[1]);
  assert.equal(measure(drift,201).follow[1],null);
  drift[3][2][0]+=.4;
  assert.equal(measure(drift,99).follow[1].shift,.4);
  const one=Array.from({length:8},()=>frame(0));
  one[2][3][1]=.5;
  const first=measure(one,145);
  assert.deepEqual(first.height[1].all,b(-45,5,150));
  assert.deepEqual(first.height[1].joints[3],first.height[1].all);
  assert.equal(first.height[1].joints[2].from,null);
  const edge=Array.from({length:6},()=>frame(0));
  edge[0][0][1]=.06;edge[0][0][0]=.01;
  assert.equal(measure(edge,0).height[1].all.from,null);
  assert.equal(measure(edge,0).space[1].all.to,50);
  for(const bad of [-1,.5,451,NaN,Infinity])assert.throws(()=>measure(drift,bad));
  for(const mutate of [p=>p.length=0,p=>p[4].pop(),p=>p[5][1].pop(),p=>p[8][2][0]=NaN,
    p=>p[7][3][2]=Infinity,p=>p[1][0][2]=500]){
    const copy=structuredClone(drift);mutate(copy);assert.throws(()=>measure(copy,0));
  }

  // Independent forward search. Vary tail length, change of direction and
  // the sub-frame cue offset. The last point need not be near the origin.
  let seed=41,checked=0;
  const pick=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
  for(let k=0;k<120;k++){
    const n=9+k%17,cue=Math.round(pick()*(n-1)*50);
    const frames=Array.from({length:n},(_,i)=>frame(.25).map(p=>
      p.map(x=>x+(i<n-1-k%7?(pick()-.5)*.22:0))));
    const rest=measure(frames,cue);
    for(const axis of axes)for(const [r,radius] of radii.entries()){
      const row=rest[axis][r];
      for(let j=0;j<=4;j++){
        const ok=frames.map(f=>f.every((point,part)=>{
          if(j!==4&&j!==part)return true;
          const delta=point.map((v,i)=>v-frames[n-1][part][i]);
          const square=axis==='height'?delta[1]**2:delta.reduce((s,x)=>s+x*x,0);
          return square<=radius**2;
        }));
        let end=0;while(!ok.slice(end).every(Boolean))end++;
        const expected=n-end<4?null:b(end?50*(end-1)-cue:null,50*end-cue,(end-ok.indexOf(true))*50);
        assert.deepEqual(j===4?row.all:row.joints[j],expected);
        checked++;
      }
    }
  }
  assert.equal(checked,3600);
  replayTests();
  return checked;
}
// Walk back up each parent chain using rotation matrices, independently of
// the quaternion traversal in clearance.cjs. Compare to the unrounded bands
// and both travel summaries without keeping a second copy of the motion.
function verifyClip(bytes,cue,rest){
  const h=require('./clips.cjs').header(bytes);
  const keys=['Hips','Spine2','LeftArm','RightArm'];
  const ids=keys.map(k=>h.bones.findIndex(b=>b.name===k));
  assert(ids.every(id=>id>=0));
  function point(id,f){
    let p=[0,0,0];
    while(id!==-1){
      const off=h.p+h.stride*f+id*40;
      const [a,b,c,x,y,z,w]=Array.from({length:7},(_,j)=>bytes.readFloatLE(off+j*4));
      const d=2/(x*x+y*y+z*z+w*w);
      const matrix=[
        [1-d*(y*y+z*z),d*(x*y-z*w),d*(x*z+y*w)],
        [d*(x*y+z*w),1-d*(x*x+z*z),d*(y*z-x*w)],
        [d*(x*z-y*w),d*(y*z+x*w),1-d*(x*x+y*y)]
      ];
      p=matrix.map((row,k)=>row.reduce((v,m,l)=>v+m*p[l],[a,b,c][k]));
      id=h.bones[id].parent;
    }
    return p;
  }
  assert.equal(h.hz,20);assert.equal(rest.samples,h.frames);
  const frames=Array.from({length:h.frames},(_,f)=>ids.map(i=>point(i,f)));
  let windows=0,travelChecks=0;
  for(const axis of ['height','space'])for(const [i,eps] of [.03,.06,.10].entries()){
    const row=rest[axis][i];
    for(let part=0;part<=4;part++){
      let start=null,first=null;
      for(const [k,points] of frames.entries()){
        const inside=points.every((xyz,n)=>{
          if(part!==4&&n!==part)return true;
          const [x,y,z]=xyz.map((v,j)=>v-frames.at(-1)[n][j]);
          return axis==='space'?x*x+y*y+z*z<=eps**2:Math.abs(y)<=eps;
        });
        if(inside){start??=k;first??=k;}else start=null;
      }
      const band=h.frames-start<4?null:{from:start===0?null:(start-1)*50-cue,
        to:start*50-cue,reentry:(start-first)*50};
      assert.deepEqual(part===4?row.all:row.joints[part],band);
      windows++;
    }
  }
  for(const edge of [0,1]){
    const k=edge?Math.ceil(cue/50):Math.floor(cue/50);
    const chunk=frames.slice(k,k+6),result=rest.follow[edge];
    if(chunk.length!==6){assert.equal(result,null);continue;}
    const first=chunk[0][0],last=chunk[5][0];
    assert.equal(result.from,k*50);assert.equal(result.to,k*50+250);
    assert(Math.abs(result.hip-Math.hypot(first[2]-last[2],first[0]-last[0]))<.0005001);
    const shift=chunk.flatMap(f=>[1,2,3].map(j=>Math.hypot(...f[j].map((v,n)=>v-chunk[0][j][n]+first[n]-f[0][n]))));
    assert(Math.abs(result.shift-Math.max(...shift))<.0005001);
    travelChecks++;
  }
  return {frames:h.frames,windows,travelChecks};
}
function validate(pair){
  assert.deepEqual(pair.rest,summarize(pair.jobs));
  let samples=0;
  for(const job of pair.jobs){
    const {stock,trial,landing}=job;
    assert.equal(stock.rest.samples,trial.rest.samples);
    samples+=trial.rest.samples;
    for(const side of [stock.rest,trial.rest]){
      assert.deepEqual(Object.keys(side).sort(),['follow','height','samples','space']);
      for(const [i,item] of side.follow.entries()){
        const start=(i?Math.ceil:Math.floor)(landing/step)*step;
        if(!item){assert(start+travel>(side.samples-1)*step);continue;}
        assert.equal(item.from,start);assert.equal(item.to,start+travel);
        assert([item.hip,item.shift].every(x=>Number.isFinite(x)&&x>=0));
      }
      for(const axis of axes)for(const [i,row] of side[axis].entries()){
        assert.equal(row.joints.length,4);
        if(!row.all){assert(row.joints.includes(null));continue;}
        assert.equal(row.all.to,Math.max(...row.joints.map(q=>q.to)));
        assert(row.all.to+landing+hold<=(side.samples-1)*step);
        if(i>0&&side[axis][i-1].all)assert(row.all.to<=side[axis][i-1].all.to);
        if(axis==='space')assert(side.height[i].all.to<=row.all.to);
        for(const q of [...row.joints,row.all]){
          assert(q.from===null||q.from+step===q.to);
          assert.equal((q.to+landing)%step,0);assert(q.reentry>=0&&q.reentry%step===0);
        }
      }
    }
  }
  if(pair.reel){
    assert.equal(pair.reel.count,samples*12);
    assert.deepEqual(Object.keys(pair.reel.shots),pair.jobs.map(j=>j.slot));
  }
}
module.exports={test,validate,verifyClip};
if(require.main===module)console.log(test()+' settling windows, motion, hold and preview checks passed.');
