'use strict';
// A line coat is a poor proxy for the grenadier's right hip. Check both
// against the same muskets. The 48 additional combinations have one
// installed source, four levels of detail and two bodies per level.
const assert=require('node:assert/strict');
const {binds,sub,add,len,tip,rotate}=require('../motion.cjs');
const {at,analyze}=require('./measure.cjs');
const {assembly,gaps,transforms,surrounds}=require('./coat.cjs');

const small=x=>+x.toFixed(4)||0;
const sum=a=>a.reduce((x,y)=>x+y,0);
const near=(a,b)=>assert(Math.abs(a-b)<.001,a+' differs from '+b);

// These are differences from the single transition reference available
// to the solver. The engine can start an attack from another animation.
function transition(spec,clip){
  const ref=binds(spec).bind,entry=at(clip,0);
  const distance=(a,b)=>small(len(sub(a,b))*1000);
  const gap=j=>distance(entry.p[j],ref.p[j]);
  const point=pose=>add(pose.p[1],rotate(pose.q[1],[tip,0,0]));
  assert.deepEqual(clip.frames[0],clip.frames[40]);
  return {rightElbow:gap(26),leftElbow:gap(25),leftKnee:gap(8),rightKnee:gap(9),
    rightWrist:gap(30),leftWrist:gap(29),stock:gap(1),tip:distance(point(entry),point(ref))};
}
function route(spec,takes,gren){
  const [a,b,c,d]=takes.map(t=>t.clip);
  assert.equal(gren.groups.length,8);
  assert.deepEqual(d.rig,b.rig);
  assert.deepEqual(d.events,b.events);
  const fixed=new Set([1]);
  for(const g of gren.groups)for(const weights of g.verts)for(const {id} of weights){
    for(let j=id;j>=0&&!fixed.has(j);j=spec.rig[j].parent)fixed.add(j);
  }
  for(let i=0;i<41;i++){
    // All coat vertices and the stock follow the same transforms in A
    // and B. C rejoins them after nine poses. D has the same thrust.
    for(const k of fixed){
      assert.deepEqual(a.frames[i][k],b.frames[i][k]);
      if(i===0||i>=10)assert.deepEqual(c.frames[i][k],b.frames[i][k]);
    }
    if(i>=14&&i<=23)assert.deepEqual(d.frames[i],b.frames[i]);
    const p=at(b,i*50).p,q=at(d,i*50).p;
    for(const j of [11,12,15,18])assert(len(sub(p[j],q[j]))<.000001);
  }
}
function mask(groups,maps,index,contactOnly){
  const masks=[],counts=[];
  let min=15,n=0;
  for(const g of groups){
    const distances=gaps(g,maps,index,contactOnly);
    min=Math.min(min,...distances);
    let bits=0;
    for(const [k,v] of distances.entries()){
      const hit=v<=.001;
      counts.push(Number(hit));
      if(hit){bits|=1<<k;n++;}
    }
    masks.push(bits);
  }
  return {n,masks,counts,min};
}
function audit(spec,takes,gear){
  const [,b,c,d]=takes;
  const {groups,gren}=gear.coats;
  route(spec,takes,gren);
  const result=analyze(spec,d.clip,d.motion,gear.blades,true);
  const index=assembly(gear.coats.gear);
  const series=[],base=Array(48).fill(0),early=base.slice();
  let line=15;
  for(let t=0;t<=2000;t+=2.5){
    const before=mask(gren.groups,transforms(at(b.clip,t)),index,true);
    const eased=t>0&&t<500?mask(gren.groups,transforms(at(c.clip,t)),index,true):before;
    const maps=transforms(at(d.clip,t));
    const tailored=mask(gren.groups,maps,index,false);
    const other=mask(groups,maps,index,false);
    assert.equal(tailored.n+other.n,0);
    line=Math.min(line,other.min);
    for(let i=0;i<48;i++){
      base[i]+=before.counts[i];
      early[i]+=eased.counts[i];
    }
    series.push({n:before.n,c:eased.n,d:small(tailored.min),masks:before.masks,fixedMasks:tailored.masks});
  }
  const parts=[b,c,d].map(t=>surrounds(t.clip,gren.others,index,at));
  const rank=surrounds(d.clip,gear.coats.others,index,at);
  return {series,base,early,line:small(line),parts,rank,
    entry:[b,d].map(t=>transition(spec,t.clip)),metrics:result.summary,body:result.body};
}
function verify(r){
  const {series,base,early,line,parts,rank,entry,metrics,body}=r;
  assert.deepEqual([series.length,base.length,early.length,body.length],[801,48,48,801]);
  assert(body.every(row=>row.length===27&&row.flat().every(Number.isInteger)));
  const count=row=>row.masks.reduce((n,m)=>n+m.toString(2).replaceAll('0','').length,0);
  for(const row of series){
    assert.equal(row.masks.length,8);
    assert(row.masks.every(m=>Number.isInteger(m)&&m>=0&&m<=63));
    assert.equal(row.n,count(row));
    assert.equal(row.fixedMasks.length,8);
    assert(row.fixedMasks.every(v=>v===0));
    assert(row.d>=9.25&&row.d<=15);
  }
  const keys=series.filter((_,i)=>i%20===0);
  assert.equal(Math.min(...series.map(v=>v.d)),9.2519);
  assert.equal(line,15);
  assert.deepEqual([sum(base),sum(keys.map(v=>v.n)),sum(series.map(v=>v.n))],[14790,792,14790]);
  assert.deepEqual([sum(early),sum(keys.map(v=>v.c)),sum(series.map(v=>v.c))],[13348,726,13348]);
  assert.equal(series.filter(v=>v.n>0).length,436);
  assert.deepEqual([series[0].n,series[100].n,series[100].c,series[292].n,series[800].n],[36,48,42,0,36]);
  assert(base.every(x=>x>0));
  assert.deepEqual([entry[0].rightElbow,entry[1].rightElbow].map(Math.round),[229,21]);
  assert.deepEqual([entry[0].leftKnee,entry[1].leftKnee].map(Math.round),[114,0]);
  for(const key of Object.keys(entry[1]))assert(entry[1][key]<entry[0][key],key);
  near(metrics.rotation.value,24.5732);
  near(metrics.grip.value,5.8256);
  near(metrics.support.value,6.1726);
  assert.equal(parts.length,3);
  for(const p of parts){
    assert.deepEqual(p.totals,{left:984,right:984,legs:1968,clothing:10086});
    assert.deepEqual(p.contacts,{left:984,right:984,legs:0,clothing:0});
  }
  assert.deepEqual(rank.totals,{left:1968,right:1968,legs:3936,clothing:25584});
  assert.deepEqual(rank.contacts,{left:1968,right:1968,legs:0,clothing:0});
}
module.exports={audit,verify,transition};
