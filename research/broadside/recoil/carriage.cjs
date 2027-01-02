'use strict';
// Only test the carriage against the two edited fixtures. The deck is
// a bearing surface and is outside this test.
const assert=require('node:assert/strict');
const {rotate}=require('../../animation/clips.cjs');
const {barrel,contour}=require('./rig.cjs');
const {frame,neighbourhood,transform,heels,bearings}=require('./section.cjs');
const {encode}=require('./logic.js');
const bones=[1,2,4];
function poses(state,bone){
  const groups=new Map();
  for(const [index,s] of state.samples.entries()){
    const p=s[bone],id=[...p.q,p.t[0],p.t[1]].join('/');
    if(!groups.has(id))groups.set(id,{p,frames:[]});
    groups.get(id).frames.push({index,shift:p.t[2]});
  }
  return [...groups.values()];
}
function prepare(guns,groups,bone){
  return guns.map(g=>{
    const part=g.carriage[bone];
    assert.equal(part.points.length,new Set(part.indices).size);
    return groups.map(({p,frames})=>{
      const body=barrel(part,p),xs=frames.map(o=>o.shift);
      const lo=Math.min(...xs),hi=1+Math.max(...xs);
      assert(body.x+lo> -2.3&&body.X+hi<1.4&&body.y>-.1&&body.Y<.9&&body.z>-.5&&body.Z<.5);
      return {body,lo,hi,frames};
    });
  });
}
function diagram(guns,groups,samples){
  const at=[];
  for(const [i,group] of groups.entries())for(const pose of group.frames)at[pose.index]=i;
  const wheel=p=>{
    const axis=rotate(p.q,[0,1,0]);
    return [p.t[2],p.t[1],Math.atan2(axis[2],axis[1])];
  };
  const centres=samples.map(s=>[s[1].t[2],...wheel(s[2]),...wheel(s[4])].map(v=>+v.toFixed(6)||0));
  const body=guns.map(b=>groups.map(g=>contour(b.carriage[1],g.p)));
  const radii=guns.map(g=>[2,4].map(i=>{
    const v=g.carriage[i].points;
    const radius=Math.max(...v.map(p=>Math.hypot(p[1],p[2])));
    const width=Math.max(...v.map(p=>Math.abs(p[0])));
    assert(radius>.1&&radius<.17&&width>.35&&width<.5);
    return [+radius.toFixed(5),+width.toFixed(5)];
  }));
  return {at,centres,body,radii};
}
function measure(state,solve,swedish){
  const guns=state.guns[24],parts=guns.map(g=>g.carriage);
  // Verify the common carriage across all five sampled calibres.
  for(const group of Object.values(state.guns))assert.deepEqual(group.map(g=>g.carriage),parts);
  const groups=bones.map(bone=>poses(state,bone));
  assert.deepEqual(groups.map(g=>g.length),[15,65,64]);
  const view=diagram(guns,groups[0],state.samples);
  if(!swedish)return {view};
  const {diff,ports}=swedish;
  const ids=[...diff.walls,...diff.steps];
  const original=ids.map(i=>diff.before[i]),proposed=ids.map(i=>diff.after[i]);
  const shapes=bones.map((bone,i)=>prepare(guns,groups[i],bone));
  const paths=[],keys=new Map();
  const stored=rows=>{
    const track=encode(rows),key=JSON.stringify(track);
    if(!keys.has(key)){keys.set(key,paths.length);paths.push(track);}
    return keys.get(key);
  };
  const signals={},counts=[0,0,0];
  let nearby=0,removed=0;
  for(const {g,weight} of ports){
    const h=state.rig.profiles[weight].height;
    const a=neighbourhood(original,g,h,true),b=neighbourhood(proposed,g,h,true);
    if(!a.length&&!b.length)continue;
    nearby++;
    const angles=[];
    let hit=false;
    for(const heel of heels)for(const bearing of bearings){
      const camera=frame(g,h,heel,bearing);
      const filter=walls=>transform(walls,camera).filter(v=>
        v.x<1.4&&v.X> -2.3&&v.y<.9&&v.Y>-.1&&v.z<.5&&v.Z>-.5);
      const old=filter(a),trial=filter(b);
      const tracks=[];
      for(let k=0;k<4;k++){
        const row=[];
        for(const [i,list] of shapes.entries()){
          const prev=solve(list[k],old);
          if(trial.length)assert(!solve(list[k],trial).some(t=>t.length),'Trial still touches the carriage');
          for(const group of prev){
            if(group.length){hit=true;if(group[0]===0)counts[i]++;}
            for(let p=0;p<group.length;p+=2)removed+=group[p+1]-group[p]+1;
          }
          row.push(stored(prev));
        }
        tracks.push(row);
      }
      angles.push(tracks);
    }
    if(hit)signals[g.id]=angles;
  }
  assert.equal(nearby,16);
  assert.deepEqual(Object.keys(signals).map(Number),[7,8,15,16,30,44,57,70]);
  return {view,signals,paths,summary:{nearby,body:counts[0],rear:counts[1],front:counts[2],removed,added:0}};
}
module.exports={measure};
