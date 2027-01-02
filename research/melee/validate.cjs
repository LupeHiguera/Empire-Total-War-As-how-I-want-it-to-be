'use strict';
const assert=require('node:assert/strict');
const {gap2}=require('../spatial.cjs');
const {world,binds,tip,add,sub,scale,len,dot,rotate}=require('./motion.cjs');
const rounded=x=>+x.toFixed(6);
function validate(spec,motion,clip){
  return inspect(spec,motion,clip,binds(spec).ref);
}
// Test that a deliberate displacement reached the requested place without
// moving the original cue. The fitted steel is measured separately.
function validateOffset(spec,motion,clip,offset){
  assert(Array.isArray(offset)&&offset.length===3&&[...offset].every(Number.isFinite)&&len(offset)<.14);
  return inspect(spec,motion,clip,add(binds(spec).ref,offset)).metrics;
}
function inspect(spec,motion,clip,ref){
  const {rig,frames}=clip,{bind,grip}=binds(spec);
  assert.deepEqual(rig,spec.rig);
  assert.deepEqual(clip.events,spec.events);
  assert.deepEqual([clip.fps,clip.samples,frames.length],[20,41,41]);
  assert.deepEqual(frames,motion.frames.map(f=>f.map(t=>t.map(Math.fround))));
  const peak={leg:0,hand:0,palm:0,angle:0,tipSpeed:0},floor={toe:Infinity,shaft:Infinity,reach:Infinity};
  const poses=[],tips=[];
  for(const [i,frame] of frames.entries()){
    const {p,q}=world(rig,frame);
    const {step,rear=[0,0,0],slide,slacks}=motion.measurements[i];
    floor.reach=Math.min(floor.reach,...slacks);
    peak.leg=Math.max(peak.leg,len(sub(p[11],add(bind.p[11],step))),len(sub(p[12],add(bind.p[12],rear))));
    floor.toe=Math.min(floor.toe,p[15][1],p[18][1]);
    const point=t=>add(p[1],rotate(q[1],[t,0,0]));
    for(const [n,[a,b]] of [[31,32],[34,35]].entries()){
      const palm=scale(add(p[a],p[b]),.5);
      const expected=add(p[1],rotate(q[1],add(grip[n].palm,[n?0:-slide,0,0])));
      peak.hand=Math.max(peak.hand,len(sub(palm,expected)));
      peak.palm=Math.max(peak.palm,Math.sqrt(gap2(palm,palm,point(-.18),point(.85))));
    }
    const butt=point(-.38),muzzle=point(1.14),end=point(tip);
    for(const [a,b] of [[0,13],[13,16],[16,19]]){
      floor.shaft=Math.min(floor.shaft,Math.sqrt(gap2(butt,end,p[a],p[b])));
    }
    for(const [j,t] of frame.entries()){
      assert(t.every(Number.isFinite));
      const q=t.slice(3);
      assert(Math.abs(len(q)-1)<1e-6);
      if(i)peak.angle=Math.max(peak.angle,Math.acos(Math.min(1,dot(q,frames[i-1][j].slice(3))))*360/Math.PI);
      if(rig[j].parent>=0)assert.deepEqual(t.slice(0,3),spec.frames[0][j].slice(0,3));
    }
    if(i)peak.tipSpeed=Math.max(peak.tipSpeed,20*len(sub(end,tips.at(-1))));
    tips.push(end);
    const points=p.slice(0,31);
    points[2]=butt;points[3]=end;points[22]=muzzle;
    points[23]=scale(add(p[31],p[32]),.5);points[24]=scale(add(p[34],p[35]),.5);
    poses.push(points.map(v=>v.map(x=>Math.round(x*10000)/10000)));
  }
  const miss=len(sub(ref,add(scale(tips[14],.4),scale(tips[15],.6))));
  assert(miss<.015&&len(sub(ref,tips[15]))<.00001,'Point outside the impact proxy');
  assert(floor.reach>.01&&peak.leg<1e-5&&floor.toe>.012,'Foot constraint');
  assert(peak.hand<1e-5&&peak.palm<.045,'Stock constraint');
  assert(floor.shaft>.15,'Shaft too close to torso axis');
  assert(peak.angle<38&&peak.tipSpeed<6,'Check motion continuity');
  assert.deepEqual(poses[0],poses.at(-1));
  const metrics={fps:20,frames:41,impactMs:730,estimatedTipError:rounded(miss),minimumReachSlack:rounded(floor.reach),
    maxAngularStepDegrees:rounded(peak.angle),maxTipSpeed:rounded(peak.tipSpeed),maximumFootSolveError:rounded(peak.leg),
    minimumToeHeight:rounded(floor.toe),maximumGripSolveError:rounded(peak.hand),maximumPalmRadius:rounded(peak.palm),
    minimumShaftToTorsoAxis:rounded(floor.shaft)};
  return {poses,metrics,ref};
}
module.exports={validate,validateOffset};
