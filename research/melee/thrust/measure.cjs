'use strict';
// Frame-to-frame behavior of an authored motion under two explicitly named
// interpolation assumptions. The game can blend poses in a different way.
const assert=require('node:assert/strict');
const {encode,decode}=require('../../../animation/codec.cjs');
const {eased,add,sub,scale,len,unit,dot,rotate,world,binds,tip}=require('../motion.cjs');
const {validateOffset}=require('../validate.cjs');
const {gap2}=require('../../spatial.cjs');
const {types}=require('./gear.cjs');
const step=50,slices=20,cue=730;
const round=x=>+x.toFixed(4)||0;
const mm=v=>v.map(x=>round(1000*x));
const mix=(a,b,t)=>add(a,scale(sub(b,a),t));
const full=[0,4,5,8,9,11,12,15,18,13,16,19,20,21,25,26,29,30,23];
const arm=[21,26,30];
const point=({p,q},v)=>add(p[1],rotate(q[1],v));
const hand=({p},i)=>scale(add(p[i],p[i+1]),.5);

function arc(a,b,t,linear){
  const x=unit(a),y=unit(b),c=dot(x,y);
  if(c<0)return arc(x,scale(y,-1),t,linear);
  if(linear||c>.9999999)return unit(mix(x,y,t));
  const angle=Math.acos(c);
  return unit(add(scale(x,Math.sin((1-t)*angle)),scale(y,Math.sin(t*angle))));
}
function at(clip,ms,linear=false){
  const {rig,frames}=clip,s=ms/step,i=Math.floor(s),t=s-i;
  assert(Number.isFinite(ms)&&ms>=0&&s<=frames.length-1&&clip.fps===1000/step);
  if(t===0)return world(rig,frames[i]);
  const pose=frames[i].map((a,j)=>{
    const b=frames[i+1][j];
    return [...mix(a.slice(0,3),b.slice(0,3),t),...arc(a.slice(3),b.slice(3),t,linear)];
  });
  return world(rig,pose);
}
function degrees(a,b){
  return Math.acos(Math.min(1,Math.abs(dot(unit(a.slice(3)),unit(b.slice(3))))))*360/Math.PI;
}
function peak(series,period){
  const max=Math.max(...series);
  return {value:round(max),ms:series.indexOf(max)*period};
}
function rms(series){return round(Math.sqrt(series.reduce((s,v)=>s+v*v,0)/series.length));}

function verifyRoute(a,b){
  assert.deepEqual(a.rig,b.rig);
  assert.deepEqual(a.events,b.events);
  assert.deepEqual([a.fps,b.fps,a.samples,b.samples,a.frames.length,b.frames.length],[20,20,41,41,41,41]);
  assert.deepEqual(arm.map(j=>a.rig[j].name),['RightArm','RightForearm','RightHand']);
  const changed=[];
  for(const [i,frame] of a.frames.entries()){
    const ids=[];
    assert.equal(b.frames[i].length,frame.length);
    for(const [j,v] of frame.entries()){
      const other=b.frames[i][j];
      assert.deepEqual(v.slice(0,3),other.slice(0,3));
      if(v.some((x,k)=>x!==other[k]))ids.push(j);
    }
    if(ids.length)changed.push(i);
    assert.deepEqual(ids,(i>=3&&i<=13||i>=16&&i<=25)?arm:[]);
    const x=at(a,i*step),y=at(b,i*step);
    for(const bone of [30,34,35,36,39,40]){
      assert(len(sub(x.p[bone],y.p[bone]))<1e-6,'Right hand left its sampled position');
      assert(Math.abs(dot(x.q[bone],y.q[bone]))>1-1e-12,'Right hand rotated');
    }
  }
  assert.deepEqual(at(a,cue),at(b,cue));
  return changed;
}

function analyze(spec,clip,motion,blades,collectBody){
  const {ref,grip}=binds(spec);
  assert.deepEqual(clip.events,spec.events);
  assert.equal(Number(clip.events.find(r=>r[0]==='IMPACT_TIME')[1])*1000,cue);
  assert.equal(clip.rig[1].parent,-1);
  const ends=[[tip,0,0],...blades.map(b=>b.point)];
  const poses=clip.frames.map((_,i)=>at(clip,i*step));
  const angles=clip.frames.map((frame,i)=>!i?frame.map(()=>0):
    frame.map((r,j)=>degrees(r,clip.frames[i-1][j])));
  const overall=angles.map(a=>Math.max(...a)),right=angles.map(a=>Math.max(...arm.map(j=>a[j])));
  const rotation=peak(overall,step),joint=angles[rotation.ms/step].indexOf(overall[rotation.ms/step]);
  rotation.joint=clip.rig[joint].name;
  const bends=poses.map(({p},i)=>i===0||i===40?0:1000*len(sub(
    add(poses[i-1].p[26],poses[i+1].p[26]),scale(p[26],2))));
  const tracks=ends.map(()=>[]),body=[],elbow=[],grasp=[],linear=[],support=[];
  let torso=Infinity,shaft=Infinity;
  const gripError=(pose,k,slide)=>{
    const expected=point(pose,sub(grip[k].palm,k?[0,0,0]:[slide,0,0]));
    return len(sub(hand(pose,k?34:31),expected))*1000;
  };
  // Sample both the drawing and the distances every 2.5 ms. Angles
  // always describe one complete 50 ms step.
  for(let sample=0;sample<=40*slices;sample++){
    const ms=sample*step/slices,i=Math.min(39,Math.floor(ms/step));
    const fraction=ms/step-i;
    const pose=at(clip,ms),{p}=pose,other=at(clip,ms,true);
    const [l,r]=motion.measurements.slice(i,i+2).map(v=>v.slide);
    const offset=l+(r-l)*fraction;
    const g=gripError(pose,1,0),s=gripError(pose,0,offset);
    grasp.push(g);linear.push(gripError(other,1,0));support.push(s);
    if(sample%slices===0)assert(g<.001&&s<.001,'Palm anchor at stored sample');
    const butt=point(pose,[-.38,0,0]),muzzle=point(pose,[1.28,0,0]);
    for(const [a,b] of [[0,13],[13,16],[16,19]]){
      torso=Math.min(torso,gap2(p[26],p[26],p[a],p[b]),gap2(p[26],p[30],p[a],p[b]));
    }
    shaft=Math.min(shaft,gap2(p[26],p[26],butt,point(pose,ends[3])));
    const pts=ends.map(v=>point(pose,v));
    pts.forEach((v,k)=>tracks[k].push(v));
    if(sample%slices===0){
      for(const [j,b] of blades.entries()){
        const forward=Math.max(...b.vertices.map(v=>point(pose,v)[2]));
        assert(Math.abs(forward-pts[j+1][2])<1e-8,'Point changed at a stored pose');
      }
    }
    const quantize=v=>v.map(x=>Math.round(x*10000)||0);
    if(collectBody)body.push([...full.map(b=>p[b]),hand(pose,31),hand(pose,34),butt,muzzle,...pts].map(quantize));
    else elbow.push([p[26],p[30],hand(pose,34)].map(quantize));
  }
  const points=tracks.map((path,i)=>{
    const ranges=path.map(v=>len(sub(v,ref))*1000),zs=path.map(v=>1000*(v[2]-path[0][2]));
    const near=Math.min(...ranges),k=cue*slices/step;
    const chord=mix(path[14*slices],path[15*slices],.6);
    const nlerp=point(at(clip,cue,true),ends[i]);
    return {key:i?types[i-1]:'proxy',cue:mm(sub(path[k],ref)),error:round(ranges[k]),
      chord:round(len(sub(chord,ref))*1000),normalized:round(len(sub(nlerp,ref))*1000),
      proxy:round(len(sub(ends[i],ends[0]))*1000),advance:peak(zs,step/slices),
      closest:{value:round(near),ms:ranges.indexOf(near)*step/slices},
      distances:ranges.map(round)};
  });
  const samplePeak=values=>peak(values,step/slices);
  const summary={rotation,rightPeak:peak(right,step),elbowBend:peak(bends,step),
    grip:samplePeak(grasp),rms:rms(grasp),normalized:samplePeak(linear),support:samplePeak(support),
    elbowAxis:round(1000*Math.sqrt(shaft)),armTorso:round(1000*Math.sqrt(torso))};
  return {summary,right:right.map(round),grip:grasp.map(round),
    points,...(collectBody?{body}:{elbow})};
}

// If two points are d apart, a shared translation cannot place both
// closer than d/2 to the target. Dividing each residual by its original
// size gives the analogous bound d/(r1+r2). Only use a pair solution when
// the third point also meets that bound.
function shared(errors,relative){
  assert(errors.length===3&&errors.every(e=>e.length===3&&e.every(Number.isFinite)&&len(e)>1e-6));
  const weights=errors.map(v=>relative?len(v):1);
  const candidates=[[0,1],[0,2],[1,2]].map(([i,j])=>({
    i,j,bound:len(sub(errors[i],errors[j]))/(weights[i]+weights[j])
  })).sort((a,b)=>b.bound-a.bound);
  const {i,j,bound}=candidates[0];
  const shift=scale(mix(errors[i],errors[j],weights[i]/(weights[i]+weights[j])),-1);
  assert(errors.every((v,k)=>len(add(v,shift))/weights[k]<=bound+1e-8),'Need a three-point solution');
  return {shift,bound,pair:[types[i],types[j]]};
}
function clearance(clip,dt){
  const values=[];
  for(let ms=0;ms<=2000;ms+=dt){
    const pose=at(clip,ms),{p}=pose;
    const a=point(pose,[-.38,0,0]),b=point(pose,[tip,0,0]);
    values.push(Math.sqrt(Math.min(...[[0,13],[13,16],[16,19]].map(([i,j])=>gap2(p[i],p[j],a,b)))));
  }
  return Math.min(...values);
}
function aim(spec,clip,blades){
  const {ref}=binds(spec);
  function residuals(c){
    const pose=at(c,cue);
    return blades.map(b=>sub(point(pose,b.point),ref));
  }
  const errors=residuals(clip),absolute=shared(errors,false),relative=shared(errors,true);
  const choices=[['current',[0,0,0]],['relative',relative.shift],['absolute',absolute.shift],
    ...errors.map((v,i)=>[types[i],scale(v,-1)])];
  return choices.map(([key,direct])=>{
    // Solve both arms and encode/decode every proposed change. Never
    // apply these fitted offsets to a battle pack. Do not lower the
    // original clearance limit to admit a longer blade.
    const raw=eased(spec,direct),rawClip=decode(encode(spec,raw.frames));
    const pure=clearance(rawClip,step);
    const yaw=pure<=.15?-.25:0;
    if(yaw){
      assert(['ring','socket'].includes(key));
      assert.throws(()=>validateOffset(spec,raw,rawClip,direct),/Shaft too close/);
    }
    // Both stored positions bracketing the cue have full weight. A
    // common rotation about world Y commutes with shortest-arc SLERP.
    const r=yaw*Math.PI/180,co=Math.cos(r),si=Math.sin(r);
    const turn=([x,y,z])=>[co*x+si*z,y,co*z-si*x];
    const pivot=at(clip,cue).p[1],home=at(clip,750).p[1];
    const lever=sub(ref,home);
    const refit=errors.map(v=>sub(add(pivot,turn(sub(add(ref,v),pivot))),ref));
    const shift=yaw?scale(refit[types.indexOf(key)],-1):direct;
    const offset=add(shift,sub(turn(lever),lever));
    const motion=yaw?eased(spec,shift,yaw):raw,c=yaw?decode(encode(spec,motion.frames)):rawClip;
    const metrics=validateOffset(spec,motion,c,offset);
    const room=clearance(c,step/slices);
    assert(room>.15);
    const vectors=residuals(c);
    for(const [i,v] of vectors.entries()){
      assert(len(sub(v,add(refit[i],shift)))<1e-6);
      if(types[i]===key)assert(len(v)<1e-6);
    }
    if(key==='current')assert.deepEqual(c.frames,clip.frames);
    if(key==='relative')assert(vectors.every((v,i)=>len(v)<len(errors[i])));
    if(key==='absolute')assert(Math.abs(Math.max(...vectors.map(len))-absolute.bound)<1e-6);
    return {key,yaw,pure:round(pure*1000),room:round(room*1000),
      offset:mm(shift),xyz:vectors.map(mm),residuals:vectors.map(v=>round(len(v)*1000)),
      reach:round(metrics.minimumReachSlack*1000),angle:metrics.maxAngularStepDegrees};
  });
}
function compare(spec,original,easedMotion,blades){
  const changed=verifyRoute(original.clip,easedMotion.clip);
  const a=analyze(spec,original.clip,original.motion,blades,true);
  const b=analyze(spec,easedMotion.clip,easedMotion.motion,blades,false);
  assert.deepEqual(a.points,b.points);
  const points=a.points;delete a.points;delete b.points;
  const delta=a.body.map((_,i)=>{
    const t=i*step/slices;
    return len(sub(at(original.clip,t).p[26],at(easedMotion.clip,t).p[26]))*1000;
  });
  return {a,b,points,changed,elbow:peak(delta,step/slices),reference:mm(binds(spec).ref),
    fits:aim(spec,easedMotion.clip,blades)};
}
module.exports={arc,at,shared,verifyRoute,compare,analyze};
