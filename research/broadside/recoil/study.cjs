'use strict';
const assert=require('node:assert/strict');
const {installed}=require('../catalog.cjs');
const {readBase,inspect,verifyLocal}=require('../ship.cjs');
const Screen=require('./screen.cjs');
const Carriage=require('./carriage.cjs');
const {reference}=require('../geometry.cjs');
const {inspectRefit}=require('../refit.cjs');
const Rig=require('./rig.cjs');
const {sweep,ticks,tickCount}=require('./sweep.cjs');
const S=require('./section.cjs');
const {encode,classify,where}=require('./logic.js');

// Follow the four original stations first. Include the next light gun
// and the last middle gun on each side in the Swedish comparisons.
function choose(guns,rows,key,state,all=false){
  const matches=rows.filter(r=>r.row[0]===key);
  assert.equal(matches.length,1);
  const result=[];
  const swedish=key==='gnw_nordstjernan';
  for(const [deck,n] of swedish?[[3,0],[1,0],[1,1],[2,0]]:[[3,0],[1,0]]){
    for(const side of [1,-1]){
      const sorted=guns.filter(g=>g.deck===deck&&Math.sign(g.x)===side).sort((a,b)=>a.z-b.z);
      assert(sorted.length>n+1&&sorted[n+1].z>sorted[n].z);
      result.push(sorted[n]);
    }
  }
  if(all)result.push(...guns.filter(g=>!result.includes(g)));
  assert.equal(new Set(result.map(g=>g.id)).size,all?guns.length:swedish?8:4);
  return result.map(g=>{
    const side=Math.sign(g.x);
    assert(side&&g.y===g.ty&&g.z===g.tz&&Math.sign(g.tx-g.x)===side);
    const gun=matches[0].row[7+g.deck],weight=state.bindings.get(gun);
    assert(state.guns[weight],'Unrecognised deck gun');
    const step=Math.round(Math.abs(g.tx-g.x)*tickCount);
    assert(step>0&&step<tickCount);
    return {g,weight,step};
  });
}
// Only the in-memory rigid barrel changes pose. Re-use a sweep solely when
// the complete pose differs by a translation along the same X axis.
function solve(groups,walls,remember){
  const rows=Array(128);
  for(const {body,frames,lo,hi} of groups){
    const limits=sweep(body,walls,lo,hi,remember);
    for(const {index,shift} of frames)rows[index]=ticks(limits,shift);
  }
  return rows;
}
function archive(){
  const pool=[],keys=new Map();
  function add(rows){
    const packed=encode(rows),key=JSON.stringify(packed);
    if(!keys.has(key)){keys.set(key,pool.length);pool.push(packed);}
    return keys.get(key);
  }
  return {pool,add};
}
function evidence(){
  const marks=[],keys=new Map();
  function record(paths){
    const numbers=[];
    for(const [a,b,...points] of paths){
      numbers.push(Math.round(a*1e9),Math.round(b*1e9),...points.map(v=>Math.round(v*1e5)||0));
    }
    const key=numbers.join(',');
    if(!keys.has(key)){keys.set(key,marks.length);marks.push(numbers);}
    return keys.get(key);
  }
  return {marks,record};
}
function station(input,state,faces,cache,put,proof,probe){
  const {g,weight,step}=input,side=Math.sign(g.x);
  const profile=state.rig.profiles[weight],h=profile.height;
  const near=S.neighbourhood(faces,g,h),angles=[];
  const levels=cache[weight]??=Rig.prepare(state,weight);
  for(const heel of S.heels)for(const bearing of S.bearings){
    const view=S.frame(g,h,heel,bearing);
    const walls=S.transform(near,view);
    const fixed=S.route(walls,near,view,h,profile,g.deck);
    const scene={...fixed,side:S.section(walls,h),plan:S.section(walls,h,true),tracks:[],refs:[]};
    // Cheap rejection against all four indexed metal bounds, including
    // the entire interval of trial translations and the inboard end.
    const local=walls.filter(b=>b.x<=2.1&&b.X>=-2.1&&b.y<=1.1&&b.Y>=.45&&b.z<=.4&&b.Z>=-.4);
    for(const [k,groups] of levels.entries()){
      const refs=[];
      const remember=paths=>refs.push(proof.record(paths));
      remember.inspect=proof.inspect;
      const rows=solve(groups,local,remember);
      scene.refs.push(refs);
      scene.tracks.push(put(rows));
      if(probe)probe({g,weight,state,near,view,heel,bearing,k,rows,scene});
    }
    angles.push(scene);
  }
  return {id:g.id,side,deck:g.deck,weight,z:+g.z.toFixed(4),step,angles};
}
function assemble(probe,inspectPair,retain){
  const data=installed(),state=Rig.collect(data);
  const {pool,add}=archive(),cache={},hulls=[],proof=evidence();
  proof.inspect=inspectPair;
  const uk=choose(data.source.models.get('2deck74'),data.source.naval,'3rd_rate',state);
  let change=null,carriage,fixture,heights;
  function addHull(key,stamp,faces,inputs,reuse){
    assert(!hulls.some(v=>v.key===key));
    const stations=inputs.map(p=>reuse?.get(p.g.id)??station(p,state,faces,cache,add,proof,
      probe?(row=>probe(key,row)):null));
    hulls.push({key,stamp:stamp.slice(0,12),stations});
    return stations;
  }
  for(const {key,bytes,stamp} of state.controls)addHull(key,stamp,reference(bytes),uk);
  const local=readBase(data);
  if(local){
    const se=choose(local.ports,local.records,'gnw_nordstjernan',state,true);
    const diff=Screen.compare(local);
    const current=addHull('current',local.digest,diff.before,se);
    // Reuse a station only if no modified triangle, before OR after
    // editing, can even enter the box used to select the working set.
    const changes=[...diff.walls,...diff.steps].flatMap(i=>[diff.before[i],diff.after[i]]);
    const reuse=new Map();
    for(const [i,{g,weight}] of se.entries()){
      const h=state.rig.profiles[weight].height;
      if(!S.neighbourhood(changes,g,h,true).length)reuse.set(g.id,current[i]);
    }
    const version=verifyLocal(local,[diff.item],false).version;
    change={...diff.report,version,reused:[...reuse.keys()]};
    addHull('room',diff.item.sha256,diff.after,se,reuse);
    carriage=Carriage.measure(state,solve,{diff,ports:se});
    // Existing refit and fittings have separate parents. Compare their
    // stern stations in memory. Do not apply the furniture edit to them.
    inspectRefit(local,inspect(local),false,(key,faces,geometry,stamp)=>addHull(key,stamp,faces,se.slice(0,8)));
    // A separate in-memory table change probes the mounting height on
    // the original ship. No fixture or ammunition edit is carried over.
    const aligned=require('./deck.cjs').align(local);
    heights=aligned.report;
    heights.wheels=require('./wheels.cjs').review(state,aligned.planks,local.ports,aligned.ports);
    const aft=choose(aligned.ports,local.records,'gnw_nordstjernan',state);
    addHull('deck',heights.sha256,diff.before,aft);
    fixture=diff;
    if(retain)retain(local.digest,diff.item);
  }
  const models=Object.fromEntries(Object.keys(cache).map(w=>[w,Rig.series(state,w)]));
  const groupByFrame=[];
  for(const [i,{frames}] of state.groups.entries())for(const {index} of frames)groupByFrame[index]=i;
  const study={version:1,length:S.length,heels:S.heels,bearings:S.bearings,hz:state.rig.hz,
    frames:[21,107],tickCount,matrices:state.matrices,groups:state.groups.length,
    models,hulls,change,heights,carriage:carriage||Carriage.measure(state),pool,marks:proof.marks,groupByFrame};
  if(fixture)study.depth=require('./depth.cjs').follow(study,fixture.before,fixture.after,local.ports,state.rig);
  return study;
}
function summarize(study,hull,placement,level=0){
  const out={cases:0,line:0,lip:0,shortWide:0,poses:0,fire:0,back:0,
    atRest:0,later:0,onlyReturn:0,total:0,disagree:0,staticOnly:0,movingOnly:0};
  for(const station of hull.stations)for(const row of station.angles){
    const t=placement==='step'?station.step:placement;
    const path=study.pool[row.tracks[level]],kind=classify(path,t),dur=where(path,t);
    out.cases++;
    out.poses+=128;
    out.line+=Number(row.full===3);
    out.lip+=Number(row.full>=2);
    out.shortWide+=Number(row.tip>0);
    out.atRest+=Number(kind===1);
    out.later+=Number(kind===2);
    out.onlyReturn+=Number(kind===3);
    out.fire+=dur.fire;out.back+=dur.back;
    out.total+=Number(kind>0);
    if(row.full>=2&&!kind)out.staticOnly++;
    if(row.full<2&&kind)out.movingOnly++;
    if(row.tracks.some(id=>classify(study.pool[id],t)!==kind))out.disagree++;
  }
  return out;
}
module.exports={assemble,choose,solve,station,summarize,archive};
