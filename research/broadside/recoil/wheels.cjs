'use strict';
// A separate level, zero-placement measurement. Project each indexed
// wheel vertically onto the planks and keep both sides of each axle.
const assert=require('node:assert/strict');
const {rotate}=require('../../animation/clips.cjs');
const {contact}=require('../geometry.cjs');
const {face,interval}=require('./sweep.cjs');
const round=n=>+n.toFixed(7)||0;
const near=(x,y)=>Math.abs(x-y)<1e-6;

function prepare(state,index=0){
  return state.guns[24].map(gun=>[2,4].map(bone=>{
    const {points,indices}=gun.carriage[bone],frame=state.samples[index][bone];
    const v=points.map(p=>rotate(frame.q,p).map((x,i)=>x+frame.t[i]));
    // With a tilt below 0.11 radians the transverse coordinate stays
    // within 0.47 + 0.35 × 0.11, below the 0.51 used by support().
    assert(v.every(([u,y,x])=>Math.abs(u)<.47&&Math.abs(y)<.35&&x> -2.03&&x<.205));
    if(index!==0)return {v,indices};
    const low=Math.min(...v.map(p=>p[1])),high=Math.max(...v.map(p=>p[1]));
    const rim=v.filter(p=>near(p[1],low));
    const inner=Math.min(...rim.map(p=>Math.abs(p[0]))),outer=Math.max(...rim.map(p=>Math.abs(p[0])));
    assert(inner>.32&&outer<.41&&low>0&&low<.01&&high>.2&&high<.29);
    assert.equal(new Set(indices).size,v.length);
    return {v,indices,dim:[inner,outer,low,high].map(round)};
  }));
}
function support(strips,g){
  // Each pair must cover a full trapezoid. Check that the diagonal is
  // shared and that adjacent strips meet across each wheel's footprint.
  const groups=new Map();
  for(const f of strips){
    if(!groups.has(f.z))groups.set(f.z,[]);
    groups.get(f.z).push(f);
  }
  const ordered=[...groups.values()].sort(([a],[b])=>a.z-b.z);
  const side=Math.sign(g.x);
  let end=g.z-.51,extra=Infinity;
  for(const list of ordered){
    const [a,b]=list;
    assert.equal(list.length,2);
    assert.equal(a.Z,b.Z);
    const lo=Math.max(a.z,g.z-.51),hi=Math.min(a.Z,g.z+.51);
    if(lo>=hi)continue;
    assert.equal(lo,end);
    end=hi;
    const vertices=[...a.v,...b.v];
    const section=z=>{
      const ps=vertices.filter(p=>p[2]===z);
      const xs=ps.map(p=>(p[1]-g.x)*side);
      assert.equal(ps.length,3);
      assert.equal(new Set(xs).size,2);
      assert(ps.every(p=>p[0]===ps[0][0]));
      return [Math.min(...xs),Math.max(...xs)];
    };
    const p=section(a.z),q=section(a.Z);
    for(const t of list)assert.equal(new Set(t.v.map(v=>v.join(','))).size,3);
    const shared=a.v.filter(v=>b.v.some(w=>v.every((x,i)=>x===w[i])));
    assert.equal(shared.length,2);
    assert.notEqual(shared[0][2],shared[1][2]);
    const indices=shared.map(v=>(v[2]===a.z?p:q).indexOf((v[1]-g.x)*side));
    assert.deepEqual(indices.sort(),[0,1]);
    // The wheel bounds in prepare() include all levels and samples.
    // The port and starboard sides use the same outward convention.
    for(const z of [lo,hi]){
      const t=(z-a.z)/(a.Z-a.z);
      assert(p[0]+(q[0]-p[0])*t < -2.03);
      extra=Math.min(extra,p[1]+(q[1]-p[1])*t-.205);
    }
  }
  assert.equal(end,g.z+.51);
  return Math.floor(extra*1000);
}
// These deck planks run right across the ship. A seam can sit inside a
// wheel footprint. Keep that bend in the comparison, even on a short run.
function planking(planks,g){
  const strips=planks.map(t=>face(...t.map(([x,y,z])=>[y,x,z]))).filter(
    t=>t.x<g.y+.5&&t.X>g.y-.5&&t.z<g.z+.56&&t.Z>g.z-.56);
  assert(strips.length>0);
  function yAt(z){
    const values=[];
    for(const f of strips){
      if(z<f.z||z>f.Z)continue;
      assert(f.Z>f.z);
      const a=f.v.find(p=>p[2]===f.z),b=f.v.find(p=>p[2]===f.Z);
      for(const p of f.v)assert(p[2]===a[2]&&p[0]===a[0]||p[2]===b[2]&&p[0]===b[0]);
      values.push(a[0]+(b[0]-a[0])*(z-f.z)/(f.Z-f.z));
    }
    assert(values.length>=2&&values.every(x=>near(x,values[0])));
    return values[0];
  }
  const edges=[...new Set(strips.flatMap(f=>[f.z,f.Z]))].filter(z=>Math.abs(z-g.z)<.56);
  const line=[g.z-.56,...edges.sort((a,b)=>a-b),g.z+.56].map(z=>[round(z-g.z),round(yAt(z)-g.y)]);
  const roll=Math.atan2(yAt(g.z+.37)-yAt(g.z-.37),.74);
  assert(Math.abs(roll)<.11);
  return {strips,line,roll,yAt,reach:support(strips,g)};
}
function measure(part,g,deck,angle){
  const s=Math.sin(angle),c=Math.cos(angle),side=Math.sign(g.x);
  // Y is the sweep axis here. Roll the complete axle around the
  // outward-facing horizontal axis at the station, before lowering it.
  const pts=part.v.map(([u,y,x])=>{
    const z=-side*u;
    return [g.y+y*c+z*s,g.x+side*x,g.z+z*c-y*s];
  });
  const best=[null,null];
  for(let i=0;i<part.indices.length;i+=3){
    const tri=face(...[0,1,2].map(j=>pts[part.indices[i+j]]));
    for(const f of deck.strips){
      const hit=interval(f,tri,true);
      if(!hit)continue;
      const [gap,,p]=hit,index=p[2]<g.z?0:1;
      if(!best[index]||gap<best[index].gap)best[index]={gap,p,tri,f};
    }
  }
  return best.map(({gap,p,tri,f})=>{
    assert(Math.abs(p[2]-g.z)>.30&&Math.abs(p[2]-g.z)<.42);
    const u=[p[0]-gap,p[1],p[2]];
    assert(contact(u,u,2e-7,f.v)&&contact(p,p,2e-7,tri.v));
    assert(near(p[0]-deck.yAt(p[2]),gap));
    return gap;
  });
}
function study(state,planks,ports,altered){
  const shapes=prepare(state),mounts={};
  const all={table:[],centre:[],slope:[]};
  let matches=0;
  for(const g of ports){
    const deck=planking(planks,g),lower=altered.find(p=>p.id===g.id);
    const shift=g.y-lower.y;
    assert.equal(Math.fround(deck.yAt(g.z)),lower.y);
    const inspect=angle=>shapes.map(level=>level.flatMap(part=>measure(part,g,deck,angle)));
    const table=inspect(0),tilted=inspect(deck.roll);
    // A single drop shared across all four levels. Taking the minimum
    // vertical gap prevents any wheel from passing through the planks.
    const drop=Math.floor(Math.min(...tilted.flat())*1e6)/1e6;
    const centre=table.map(row=>row.map(d=>d-shift));
    const slope=tilted.map(row=>row.map(d=>d-drop));
    assert(drop>0&&drop<.10&&Math.min(...slope.flat())<.0000011);
    const row={line:deck.line,roll:round(deck.roll),drop};
    for(const [key,values] of Object.entries({table,centre,slope})){
      all[key].push(values);
      row[key]=values.map(list=>list.map(round));
    }
    mounts[g.id]=row;
    matches+=2*4*4;
  }
  const summary={matches};
  for(const [key,values] of Object.entries(all)){
    summary[key]=[0,1,2,3].map(i=>{
      const v=values.flatMap(l=>l[i]);
      const min=round(Math.min(...v)),max=round(Math.max(...v));
      const below=v.filter(d=>d<0).length;
      return {min,max,below};
    });
  }
  return {mounts,summary,dimensions:shapes.map(l=>l.map(t=>t.dim))};
}

// Project the two outer tyre bands in the resting ship frame. Only the
// convex boundary goes to the plot. Exact distances use indexed faces.
function outline(part,rest){
  const [inner,outer]=rest.dim;
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  function chain(points){
    const row=[];
    for(const p of points){
      while(row.length>1&&cross(row.at(-2),row.at(-1),p)<=0)row.pop();
      row.push(p);
    }
    return row.slice(0,-1);
  }
  return [-1,1].map(sign=>{
    const pts=[];
    for(const [i,p] of part.v.entries()){
      const u=sign*rest.v[i][0];
      if(inner-.00001<=u&&u<=outer+.00001)
        pts.push([Math.round(p[0]*1e5),Math.round(p[1]*1e5)]);
    }
    pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    const edges=[...chain(pts),...chain(pts.reverse())];
    assert(edges.length>=4&&edges.length<96);
    return edges.flat();
  });
}
function motion(state,planks,ports,rest){
  const decks=ports.map(g=>planking(planks,g)),base=prepare(state,0);
  const totals=Array.from({length:4},()=>({min:Infinity,max:-Infinity,below:0,fire:0,back:0}));
  const limits=ports.map(()=>({lo:Infinity,hi:-Infinity}));
  const profiles=[];
  const reach=Math.min(...decks.map(d=>d.reach));
  let shifted=0;
  assert.equal(reach,853);
  for(let i=0;i<128;i++){
    const parts=i===0?base:prepare(state,i);
    profiles.push(parts.map((level,k)=>level.map((part,j)=>outline(part,base[k][j]))));
    for(const [index,g] of ports.entries()){
      const deck=decks[index],shared=rest.mounts[g.id],span=limits[index];
      const shift=shared.drop;
      const samples=shared.samples??=[];
      samples.push(parts.map((level,lev)=>{
        const record=totals[lev],v=[];
        for(const [j,part] of level.entries()){
          const table=measure(part,g,deck,0),roll=measure(part,g,deck,deck.roll);
          // Directly check the marker and the common outer bound.
          if([0,3,13,21,73,127].includes(i))for(const tick of [370,reach]){
            const moved={...g,x:g.x+Math.sign(g.x)*tick/1000};
            for(const [angle,expected] of [[0,table],[deck.roll,roll]]){
              const pair=measure(part,moved,deck,angle);
              assert(pair.every((n,k)=>Math.abs(n-expected[k])<1e-7));
              shifted+=pair.length;
            }
          }
          for(let k=0;k<2;k++){
            const d=roll[k]-shift;
            span.lo=Math.min(span.lo,d);span.hi=Math.max(span.hi,d);
            record.min=Math.min(record.min,d);record.max=Math.max(record.max,d);
            if(d< -1e-7){
              record.below++;
              if(i<21)record.fire++;else record.back++;
            }
            if(i===0){
              assert.equal(round(table[k]),shared.table[lev][j*2+k]);
              assert.equal(round(d),shared.slope[lev][j*2+k]);
            }
            v.push(Math.round(table[k]*1e7)||0,Math.round(d*1e7)||0);
          }
        }
        return v;
      }));
    }
  }
  for(const row of totals){row.min=round(row.min);row.max=round(row.max);}
  const up=limits.map(v=>Math.max(0,-v.lo));
  const extra=Math.max(...up);
  const worst=Math.max(...limits.map((v,j)=>v.hi+up[j]));
  assert.equal(shifted,26880);
  return {profiles,totals,extra:round(extra),worst:round(worst),reach,shifted};
}
function review(state,planks,ports,altered){
  const rest=study(state,planks,ports,altered);
  const {profiles,...changes}=motion(state,planks,ports,rest);
  const summary={...rest.summary,...changes};
  assert.deepEqual(summary.centre.map(v=>v.below),[140,140,140,104]);
  assert.deepEqual(summary.slope.map(v=>v.below),[0,0,0,0]);
  assert.deepEqual(summary.totals.map(v=>v.below),[17698,192,192,31044]);
  assert.equal(summary.slope[0].max,.0008995);
  assert.equal(summary.totals[0].min,-.0039155);
  assert.equal(summary.extra,.0127176);
  return {summary,mounts:rest.mounts,profiles};
}
module.exports={review};
