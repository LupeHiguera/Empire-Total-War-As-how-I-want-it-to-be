'use strict';
// An offline drafting calculation. No map coordinates, width convention or
// deployment bounds are supplied by the ordinary six-card roster preset.
const assert=require('node:assert/strict');
const {formations}=require('../plan.cjs');
const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
function project(year,options){
  const f=formations.find(f=>f.year===year);
  assert(f&&options,'Supply a supported year and geometry');
  const {centre,target,widths,cardGap,battalionGap}=options;
  assert(point(centre)&&point(target),'Supply a centre and target in the same coordinate system');
  assert(Array.isArray(widths)&&widths.length===6&&Array.from(widths).every(w=>Number.isFinite(w)&&w>0));
  assert([cardGap,battalionGap].every(g=>Number.isFinite(g)&&g>=0),'Explicit non-negative gaps required');
  const dx=target.x-centre.x,dy=target.y-centre.y,distance=Math.hypot(dx,dy);
  assert(distance>0&&Number.isFinite(distance),'Coincident or unbounded target');
  const forward={x:dx/distance,y:dy/distance},right={x:forward.y,y:-forward.x};
  const angle=Math.atan2(forward.x,forward.y);
  const radians=angle<0?angle+2*Math.PI:angle;
  const total=widths.reduce((a,b)=>a+b,0)+4*cardGap+battalionGap;
  assert(Number.isFinite(total));
  let left=-total/2;
  const cards=f.cards.map((c,i)=>{
    const offset=left+widths[i]/2;
    const position={x:centre.x+right.x*offset,y:centre.y+right.y*offset};
    assert(point(position));
    left+=widths[i]+(i===2?battalionGap:i===5?0:cardGap);
    return {id:c.id,battalion:c.battalion,role:c.role,position,offset,width:widths[i]};
  });
  assert(Math.abs(left-total/2)<=1e-10*Math.max(1,total));
  return {year,total,forward,right,radians,cards};
}
function guide(year){
  const formation=formations.find(f=>f.year===year);
  assert(formation);
  // A slot diagram for comparison, never a guess at metres or map orientation.
  const model=project(year,{centre:{x:0,y:0},target:{x:0,y:1},
    widths:formation.cards.map(c=>c.files),cardGap:0,battalionGap:0});
  return {year,unit:'nominal file slots, excluding gaps',frontage:model.total,
    offsetsFromMiddle:model.cards.map(c=>c.offset),widths:model.cards.map(c=>c.width)};
}
module.exports={project,guide};
if(require.main===module){
  assert(!process.argv[2]);
  console.log(JSON.stringify(formations.map(f=>guide(f.year)),null,2));
}
