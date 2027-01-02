'use strict';
const assert=require('node:assert/strict');
const S=require('./section.cjs');
const L=require('./logic.js');

// Measure both hulls at the *same* depth. Keep the chosen section fixed
// while comparing a pose. A zero placement contact can be off the axis,
// especially with the gun trained past a tread.
function distance(segments,x,y){
  let best=Infinity;
  for(let i=0;i<segments.length;i+=4){
    const ax=segments[i]/1e4,ay=segments[i+1]/1e4;
    const dx=segments[i+2]/1e4-ax,dy=segments[i+3]/1e4-ay;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)));
    best=Math.min(best,Math.hypot(ax+t*dx-x,ay+t*dy-y));
  }
  return best;
}
function follow(r,before,after,ports,rig){
  const views={},pool=[],keys=new Map(),lines=[],dictionary=new Map();
  const stats={pairs:0,poses:0,sections:0,central:0,worst:0,missed:0};
  function store(section){
    const ids=[];
    for(let k=0;k<section.length;k+=4){
      const line=section.slice(k,k+4),key=line.join(',');
      if(!dictionary.has(key)){dictionary.set(key,lines.length/4);lines.push(...line);}
      ids.push(dictionary.get(key));
    }
    const name=ids.join(',');
    if(!keys.has(name)){keys.set(name,pool.length);pool.push(ids);}
    return keys.get(name);
  }
  const current=r.hulls.find(h=>h.key==='current');
  for(const s of current.stations){
    if(![7,15,57,70].includes(s.id))continue;
    const g=ports.find(p=>p.id===s.id),h=rig.profiles[s.weight].height;
    const near=[before,after].map(faces=>S.neighbourhood(faces,g,h));
    const shots=views[s.id]={};
    for(const [a,angle] of s.angles.entries()){
      const heel=r.heels[Math.floor(a/r.bearings.length)],aim=r.bearings[a%r.bearings.length];
      const camera=S.frame(g,h,heel,aim),cache=new Map(),shotsAtAngle=[];
      let walls;
      for(const [k,track] of angle.tracks.entries()){
        const rows=L.expand(r.pool[track],128),runs=[];
        for(const [frame,row] of rows.entries()){
          if(!L.contains(row,0))continue;
          const p=L.witness(r,s,angle,k,frame,0);
          const [x,y,z]=p,dh=y-h,id=p.join(',');
          stats.poses++;
          if(!cache.has(id)){
            walls??=near.map(set=>S.transform(set,camera));
            const list=[];
            for(const [j,set] of walls.entries()){
              for(const plan of [false,true]){
                const depth=plan?dh:z;
                const slice=S.section(set,h,plan,depth);
                if(!j){
                  const v=plan?z:dh;
                  const actual=distance(slice,x,v);
                  stats.central=Math.max(stats.central,distance(plan?angle.plan:angle.side,x,v));
                  stats.worst=Math.max(stats.worst,actual);
                  if(actual>.001)stats.missed++;
                }
                list.push(store(slice));
                stats.sections++;
              }
            }
            cache.set(id,[Math.round(z*1e5),Math.round(dh*1e5),...list]);
          }
          const cut=cache.get(id),last=runs.at(-1);
          if(last&&last[1]===frame-1&&last[2]===cut)last[1]=frame;
          else runs.push([frame,frame,cut]);
        }
        shotsAtAngle.push(runs);
      }
      if(walls){stats.pairs++;shots[a]=shotsAtAngle;}
    }
  }
  assert.deepEqual([stats.pairs,stats.poses,stats.sections,stats.missed],[136,32038,23140,0]);
  assert(stats.central>.35&&stats.worst<.00008);
  return {views,pool,lines,stats};
}
module.exports={follow,distance};
