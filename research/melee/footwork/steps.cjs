'use strict';
// All heights are relative to the same foot at entry. An ankle is not
// a contact sensor. Compare stored poses first and check fitted soles too.
const assert=require('node:assert/strict');
const {add,sub,len,scale,rotate,dot,unit,inverse}=require('../motion.cjs');
const {at,analyze}=require('../thrust/measure.cjs');
const {assembly,transforms,gaps,surrounds}=require('../thrust/coat.cjs');
const {pose}=require('../../showcase/rig.cjs');
const {keys}=require('./events.cjs');
const marks=[keys[0],keys[2],keys[3]];
const small=v=>+v.toFixed(4)||0;
const mm=v=>small(v*1000);
const dist=(x,y)=>mm(len(sub(x,y)));
const range=v=>[small(Math.min(...v)),small(Math.max(...v))];
const levels=[3,6,10];

// One excursion must contain at least two samples 25 mm above entry.
// Accept a return only after two consecutive low samples. A single high
// sample, chatter near entry or an unfinished last descent do not qualify.
function landings(values,h){
  assert(values.length>=3&&values.length<=41&&values.every(Number.isFinite)&&levels.includes(h));
  let peak=-Infinity,high=0;
  const out=[];
  for(let i=0;i<values.length;i++){
    const v=values[i];
    if(v>=25)high++;
    peak=Math.max(peak,v);
    if(v<=h&&values[i+1]<=h){
      if(high>=2)out.push({t:i*50,peak:small(peak)});
      peak=-Infinity;high=0;
    }
  }
  return out;
}
function score(left,right,h){
  const all=[left,right].flatMap((a,k)=>landings(a,h).map(r=>({...r,side:k?'R':'L'}))).sort((a,b)=>a.t-b.t);
  const cues=marks.map(ms=>{
    const near=all.filter(r=>Math.abs(r.t-ms)<=75);
    // The bands are disjoint. Do not pick a foot if both could fit.
    return near.length===1?{...near[0],ms,offset:ms-near[0].t}:{ms,side:null,ambiguous:near.length>1};
  });
  return {h,all,cues};
}
function summarize(clip){
  assert.deepEqual([clip.fps,clip.frames.length],[20,41]);
  assert.deepEqual([11,12,15,18].map(i=>clip.rig[i].name),['LeftFoot','RightFoot','LeftToeBase','RightToeBase']);
  const poses=clip.frames.map((_,i)=>at(clip,i*50).p);
  const y=k=>poses.map(p=>1000*(p[k][1]-poses[0][k][1]));
  const readings=levels.map(h=>score(y(11),y(12),h));
  const t=keys[1],held=at(clip,t),z=poses.map(p=>p[1][2]),peak=Math.max(...z);
  const reach={ms:50*z.indexOf(peak),back:mm(peak-held.p[1][2]),
    before:dist(held.p[1],at(clip,t-50).p[1]),after:dist(held.p[1],at(clip,t+50).p[1])};
  const offsets=marks.map(ms=>{
    const {p}=at(clip,ms);
    return [11,12].map(i=>mm(p[i][1]-poses[0][i][1]));
  });
  const late=[11,12,15,18].map(i=>Math.max(...poses.slice(35).map(p=>dist(p[i],poses[35][i]))));
  return {readings,reach,offsets,late};
}

function transform(pose,v){
  let point=[0,0,0];
  for(const {id,p,w} of v)point=add(point,scale(add(pose.p[id],rotate(pose.q[id],p)),w));
  return point;
}
function heights(pose){
  // A single row of each world matrix is enough to measure height.
  const axes=[[1,0,0],[0,1,0],[0,0,1]];
  const maps=pose.q.map((q,i)=>[pose.p[i][1],...axes.map(v=>rotate(q,v)[1])]);
  return weights=>{
    let y=0;
    for(const {id,p,w} of weights){
      const v=maps[id];
      y+=w*(v[0]+v[1]*p[0]+v[2]*p[1]+v[3]*p[2]);
    }
    return y*1000;
  };
}
function zones(g,rest,side){
  const ankle=side?12:11,toe=side?18:15;
  const d=sub(rest.p[toe],rest.p[ankle]),axis=unit([d[0],0,d[2]]);
  const vertices=[...new Set(g.ix)].map(i=>g.verts[i]).filter(v=>v.some(w=>w.id===ankle||w.id===toe));
  const foot=vertices.map(v=>{
    const p=transform(rest,v);
    return {v,p,forward:dot(sub(p,rest.p[ankle]),axis)};
  });
  const heel=[],front=[];
  for(const r of foot)if(r.p[1]<=.06){
    if(r.forward<=0)heel.push(r.v);
    if(r.forward>=.14)front.push(r.v);
  }
  assert(heel.length>=2&&front.length>=2);
  const parts=[vertices,heel,front];
  const lowest=height=>parts.map(part=>Math.min(...part.map(height)));
  const zero=lowest(heights(rest));
  assert(Math.abs(zero[0])<12);
  const baseline=heights(rest);
  const mixed=heel.some(v=>baseline(v)<=zero[1]+.1&&v.some(w=>w.id===(side?9:8)));
  return {zero,mixed,delta:height=>lowest(height).map((v,i)=>v-zero[i])};
}
function edgeMarker(rest){
  const s=sub(rest.p[18],rest.p[12]);
  const front=unit([s[0],0,s[2]]);
  const axis=add(scale(front,.09),[0,-.021,0]);
  const [x,y,z,w]=rest.q[18];
  const local=rotate([-x,-y,-z,w],axis);
  return pose=>add(pose.p[18],rotate(pose.q[18],local));
}

function fitted(clip,parts){
  const rest=at(clip,0),anchor=edgeMarker(rest),ref=anchor(rest);
  const groups=parts.map(g=>[zones(g,rest,0),zones(g,rest,1)]);
  const mixed=groups.flatMap(([l,r],j)=>l.mixed||r.mixed?[j]:[]);
  assert.deepEqual(mixed,[12,13,14,15],'Unexpected shin influence at the heel');
  const rows=groups.map(()=>[[],[]]);
  const heel=[],low=[],toe=[],still=[],approach=[],peaks=[],turn=[];
  let slip=0,interpolation=0;
  for(let i=0;i<=800;i++){
    const t=i*2.5,here=at(clip,t),height=heights(here);
    slip=Math.max(slip,dist(anchor(here),ref));
    const other=at(clip,t,true);
    for(const j of [11,12,15,18])interpolation=Math.max(interpolation,dist(here.p[j],other.p[j]));
    // Compare the two height calculations at the stored poses.
    if(i%20===0)for(const g of parts){
      const v=g.verts[g.ix[0]];
      assert(Math.abs(height(v)-1000*transform(here,v)[1])<1e-7);
    }
    groups.forEach(([a,b],k)=>{
      const left=a.delta(height),right=b.delta(height);
      if(i%20===0){rows[k][0].push(left[1]);rows[k][1].push(right[1]);}
      if(t<=300||t>=700&&t<=1500||t>=1900)still.push(left[0]);
      if(t===900)heel.push(right[1]);
      if(t===1700)peaks.push(left[1]);
      if(t===500)approach.push(left[1]);
      if(t===1450)turn.push(right[1]);
      low.push(right[0]);toe.push(right[2]);
      assert(left.every(Number.isFinite)&&right.every(Number.isFinite));
    });
  }
  const variants=levels.map(h=>rows.map(([l,r])=>score(l,r,h).cues));
  const tally=variants.map(t=>marks.map((ms,i)=>{
    const excluded=t.flatMap((row,j)=>row[i].side===(i===1?'R':'L')?[]:[j]);
    const good=t.flatMap((row,j)=>excluded.includes(j)?[]:[row[i].t]);
    if(excluded.length)assert.deepEqual(excluded,mixed,'Check the other levels of detail');
    return {ms,n:good.length,range:good.length?range(good):null};
  }));
  return {parts:parts.length,mixed,rest:range(groups.flat().map(r=>r.zero[0])),
    rightFloor:range(low),rightToe:range(toe),leftPlanted:range(still),edgeDrift:slip,interpolation,
    rightHeel:range(heel),rightAt1450:range(turn),leftLead:range(approach),leftReturn:range(peaks),tally};
}

function independent(take){
  for(let i=0;i<41;i++){
    const proof=pose(take.bytes,i);
    const {p}=at(take.clip,i*50);
    for(const [j,v] of proof.entries())assert(len(sub(v.o,p[j]))<.00001,'Joint position disagrees');
  }
}
function route(d,e){
  assert.deepEqual(e.rig,d.rig);
  assert.deepEqual(d.events,e.events);
  assert.equal(Number(d.events[0][1])*1000,730);
  const counts=Array(d.rig.length).fill(0);
  const moved=[0,1,4,5,8,9,11,12,18];
  for(const [i,f] of e.frames.entries()){
    const ref=d.frames[i];
    if(i<=11||i===40)assert.deepEqual(f,ref);
    for(const [j,x] of f.entries()){
      if(x.some((v,k)=>v!==ref[j][k])){
        counts[j]++;
        if(i<=21)assert([5,9,12,18].includes(j),'Change ahead of recovery');
        assert(moved.includes(j),'Unrelated motion change at '+i+' '+j);
        if(j<2)assert.deepEqual(x.slice(3),ref[j].slice(3));
        else assert.deepEqual(x.slice(0,3),ref[j].slice(0,3));
      }
    }
    const dx=j=>sub(f[j].slice(0,3),ref[j].slice(0,3));
    assert(len(sub(dx(0),dx(1)))<2e-7);
  }
  assert.deepEqual(counts.flatMap((n,i)=>n?[i]:[]),moved);
  for(const t of [716,730,770])for(const j of [0,1,13,19,25,26,29,30]){
    const x=at(d,t),y=at(e,t);
    assert.deepEqual(x.p[j],y.p[j]);assert.deepEqual(x.q[j],y.q[j]);
  }
}
function clearances(clip,coats){
  const guns=assembly(coats.gear);
  const groups=[coats.groups,coats.gren.groups];
  const bounds=[15,15];
  assert.deepEqual(groups.map(g=>g.length),[16,8]);
  // Check all combinations, including the two fitted grenadier bodies
  // at each of the four distances. Geometry from the game stays in memory.
  for(let i=0;i<=800;i++){
    const maps=transforms(at(clip,i*2.5));
    for(const [k,list] of groups.entries())for(const g of list){
      bounds[k]=Math.min(bounds[k],...gaps(g,maps,guns));
    }
  }
  const extra=[coats.others,coats.gren.others].map(list=>surrounds(clip,list,guns,at));
  for(const {totals,contacts} of extra){
    assert.equal(contacts.legs+contacts.clothing,0);
    assert.equal(contacts.left+contacts.right,totals.left+totals.right);
  }
  assert(bounds.every(v=>v>0));
  return {bounds:bounds.map(small),extra};
}
function alignment({stock,a,d,e}){
  const info=[stock,a.clip,d.clip,e.clip].map(summarize);
  const patterns=info.map(r=>r.readings.map(v=>v.cues.map(c=>c.side||'-').join('')));
  assert.deepEqual(patterns,[['LR-','LRL','LRL'],...['LL-','LL-','LRL'].map(v=>levels.map(()=>v))]);
  const fixed=info.map(r=>r.readings[1].cues.map(t=>t.t??null));
  assert.deepEqual(fixed,[[700,1550,1950],[700,1500,null],[700,1500,null],[700,1500,1900]]);
  for(const m of info.slice(1))assert.deepEqual(m.reach,info[1].reach);
  return info;
}

// World-space points from our own performances only, for the silent diagram.
const times=Array.from(new Set([...Array.from({length:401},(_,i)=>i*5),...keys])).sort((a,b)=>a-b);
function drawing(clip){
  const rest=at(clip,0);
  // A schematic shoe for the diagram. Anchor its heel to the ankle
  // and its leading edge to the toe. No fitted vertices are exported.
  const shoes=[[11,15],[12,18]].flatMap(([ankle,toe])=>{
    const d=sub(rest.p[toe],rest.p[ankle]);
    const dir=unit([d[0],0,d[2]]);
    const local=(i,delta)=>[i,rotate(inverse(rest.q[i]),delta)];
    return [local(ankle,add(scale(dir,-.055),[0,.004-rest.p[ankle][1],0])),
      local(toe,add(scale(dir,.09),[0,-.021,0]))];
  });
  return times.map(t=>{
    const {p,q}=at(clip,t);
    const gun=x=>add(p[1],rotate(q[1],[x,0,0]));
    const points=[0,4,5,8,9,11,12,15,18,13,16,19,20,21,25,26,29,30,23].map(i=>p[i]);
    const soles=shoes.map(([j,v])=>add(p[j],rotate(q[j],v)));
    return [...points,gun(-.38),gun(1.275),gun(1.57),...soles].map(v=>v.map(x=>Math.round(x*10000)||0));
  });
}
function examine(set){
  const {a,d,e,spec,gear}=set;
  for(const take of [a,d,e])independent(take);
  route(d.clip,e.clip);
  const info=alignment(set);
  const parts=[...gear.coats.others,...gear.coats.gren.others].filter(g=>g.role==='legs');
  assert.equal(parts.length,24);
  const feet=fitted(e.clip,parts);
  const fit=analyze(spec,e.clip,e.motion,gear.blades,false);
  const marks=fit.points.map(r=>[r.key,r.error]);
  const gearTest=clearances(e.clip,gear.coats);
  const poses=[d,e].map(t=>drawing(t.clip));
  return {info,feet,marks,gearTest,movement:fit.summary,poses,times};
}
module.exports={landings,score,summarize,alignment,route,examine,fitted,clearances,times,drawing};
