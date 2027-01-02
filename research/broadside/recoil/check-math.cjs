'use strict';
const assert=require('node:assert/strict');
const {dot,cross,sub}=require('../../spatial.cjs');
const {rotate}=require('../../animation/clips.cjs');
const {contact}=require('../geometry.cjs');
const {face,interval,sweep,tree,ticks,merge,margin}=require('./sweep.cjs');
const {frame,section}=require('./section.cjs');
const L=require('./logic.js');

// A second interval implementation. Intersect the allowed translations on
// each separating axis in 3D, including in-plane axes of coplanar faces.
function axes(a,b){
  const edges=t=>t.map((p,i)=>sub(t[(i+1)%3],p));
  const u=edges(a),v=edges(b),n=cross(u[0],u[1]),m=cross(v[0],v[1]);
  const dirs=[n,m,...u.flatMap(x=>v.map(y=>cross(x,y))),
    ...u.map(x=>cross(n,x)),...v.map(y=>cross(m,y))];
  let low=-Infinity,high=Infinity;
  for(const d of dirs){
    const p=a.map(w=>dot(d,w)),q=b.map(w=>dot(d,w));
    const lo=Math.min(...q)-Math.max(...p),hi=Math.max(...q)-Math.min(...p);
    if(d[0]===0){
      if(lo>margin||hi< -margin)return null;
    }else{
      const l=lo/d[0],h=hi/d[0];
      low=Math.max(low,Math.min(l,h));
      high=Math.min(high,Math.max(l,h));
    }
    if(low>high+margin)return null;
  }
  return [low,high];
}
function pair(a,b,p,q,one,two){
  assert(a<=b&&[a,b,...p,...q].every(Number.isFinite));
  for(const [offset,v] of [[a,p],[b,q]]){
    const u=[v[0]-offset,v[1],v[2]];
    assert(contact(v,v,2e-7,two.v)&&contact(u,u,2e-7,one.v),'Missed triangle witness');
  }
}
function synthetic(){
  function close(a,b){
    if(!a||!b){assert.equal(a,b);return;}
    for(const k of [0,1])assert(Math.abs(a[k]-b[k])<1e-7,'Intervals disagree');
  }
  const tri=x=>face([x,0,0],[x,1,0],[x,0,1]);
  const start=tri(0),unit=tri(1),middle=[.4,.25,.25];
  close(interval(start,unit),[1,1]);
  close(interval(start,face(middle,middle,middle)),[.4,.4]);
  const flat=face([0,0,0],[1,0,0],[.5,1,0]);
  const ramp=face([2,0,0],[3,0,0],[2.5,1,0]);
  close(interval(flat,ramp),[1,3]);
  close(interval(flat,face([0,0,0],[1,0,0],[0,0,0])),[-1,1]);
  close(interval(flat,face([0,0,1],[1,0,1],[.5,1,1])),null);
  // Edge crossings without a projected vertex in the opposite triangle.
  const up=face([0,0,1],[0,-1,-.5],[0,1,-.5]);
  const down=face([2,0,-1],[2,-1,.5],[2,1,.5]);
  close(interval(up,down),[2,2]);
  close(interval(start,face([0,1,1],[0,2,0],[1,1,2])),null);
  assert.deepEqual(merge([[.5,1],[0,.25],[.125,.375],[.375,.45]]),[0,.45,.5,1]);
  assert.deepEqual(ticks([-.01,0,.01,.01001,.1231,.1239,.9999,1.5],0),[0,0,10,10,1000,1000]);
  assert.deepEqual(ticks([-.72,-.5,-.42,-.4],-.6),[0,100,180,200]);
  let witnessCount=0;
  function witness(paths){witnessCount=paths.length;}
  witness.inspect=pair;
  const bands=sweep(tree(Array.from({length:12},(_,i)=>tri(i))),[tri(.5),tri(.75)],0,1,witness);
  assert.deepEqual(bands,[.5,.5,.75,.75]);assert.equal(witnessCount,2);
  assert.deepEqual(section([face([0,.6,-1],[0,.6,1],[1,.8,0])],.6),[0,0,10000,2000]);
  assert.deepEqual(section([face([0,.6,0],[0,.6,.25],[0,.6,.5])],.6,true).length,12);
  for(const side of [-1,1]){
    const f=frame({x:3*side,y:4,z:2},.74,-4,6);
    for(const a of [f.d,f.y,f.z]){
      assert(Math.abs(dot(a,a)-1)<1e-14);
      for(const b of [f.d,f.y,f.z])if(a!==b)assert(Math.abs(dot(a,b))<1e-14);
    }
    const p=[.35,.71,.42];
    assert(Math.hypot(...sub(f.local(f.world(p)),p))<1e-14);
  }
  const frames=Array.from({length:128},(_,i)=>i>=19&&i<25?[0,0,500,1000]:[]);
  const encoded=L.encode(frames);
  assert.deepEqual(encoded,[[19,24,0,0,500,1000]]);
  assert.deepEqual(L.expand(encoded,128),frames);
  assert.deepEqual(L.where(encoded,1000),{first:19,last:24,fire:2,back:4});
  assert.equal(L.classify(encoded,1),0);
  assert.equal(L.classify(encoded,0),2);
  assert.equal(L.classify([[21,21,1,1]],1),3);
  let seed=15061909,any=0;
  function point(){
    return Array.from({length:3},()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/2147483648-1;
    });
  }
  const count=4096;
  for(let i=0;i<count;i++){
    const a=face(point(),point(),point()),b=face(point(),point(),point());
    const span=interval(a,b,true);
    close(span,axes(a.v,b.v));
    close(interval(b,a),span&&[-span[1],-span[0]]);
    if(!span)continue;
    pair(...span,a,b);
    any++;
  }
  assert(any>1500&&any<count);
  return {count,any};
}

// Independent contact checks use the original hull frame, unsorted mesh
// indices, and six segment/triangle tests. No projected triangles or BVH.
function intersect(a,b){
  for(let i=0;i<3;i++)if(a.X[i]<b.x[i]||a.x[i]>b.X[i])return false;
  for(let i=0;i<3;i++){
    const j=(i+1)%3;
    if(contact(a.v[i],a.v[j],0,b.v)||contact(b.v[i],b.v[j],0,a.v))return true;
  }
  return false;
}
function bounds(v){
  const lows=[],highs=[];
  for(let i=0;i<3;i++){
    lows.push(Math.min(v[0][i],v[1][i],v[2][i]));
    highs.push(Math.max(v[0][i],v[1][i],v[2][i]));
  }
  return {x:lows,X:highs,v};
}
function direct(){
  const results={clear:0,hit:0,levels:[0,0,0,0],hulls:{},witnesses:0};
  function probe(key,{g,weight,state,near,view,heel,bearing,k,rows}){
    const sample=({15:[0,0],43:[0,0],60:[-6,-8],63:[6,8]})[g.id];
    const target=key==='empire'||key==='navy'?sample:
      ({57:[0,0],70:[6,2],8:[2,2],16:[6,2],7:[-6,-8],15:[-6,-8],44:[6,6],30:[6,8]})[g.id];
    if(!target||heel!==target[0]||bearing!==target[1])return;
    const {points,indices}=state.guns[weight][k];
    const walls=near.map(bounds),h=state.rig.profiles[weight].height;
    // Rebuild the world basis separately from the triangle projection.
    const side=Math.sign(g.x),a=heel*Math.PI/180,b=bearing*Math.PI/180;
    function world(p,v,tick){
      const [z,y,x]=rotate(p.q,v).map((value,i)=>value+p.t[i]);
      const s=x+tick/1000,across=s*side*Math.cos(b)+z*Math.sin(b);
      const vertical=y-h;
      return [
        g.x+across*Math.cos(a)-side*vertical*Math.sin(a),
        g.y+h+side*across*Math.sin(a)+vertical*Math.cos(a),
        g.z+s*Math.sin(b)-z*side*Math.cos(b)
      ];
    }
    assert.deepEqual(view.origin,[g.x,g.y+h,g.z]);
    for(const i of [0,2,3,12,13,20,21,73,75,127]){
      const p=state.poses[i],row=rows[i];
      const placements=new Set([0,1000,Math.round(1000*Math.abs(g.tx-g.x))]);
      for(const t of row)for(const d of [-1,0,1])if(t+d>=0&&t+d<=1000)placements.add(t+d);
      for(const tick of placements){
        const pts=points.map(v=>world(p,v,tick));
        const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
        for(const v of pts)for(let j=0;j<3;j++){
          low[j]=Math.min(low[j],v[j]);high[j]=Math.max(high[j],v[j]);
        }
        const candidates=walls.filter(w=>low.every((x,j)=>x<=w.X[j]&&high[j]>=w.x[j]));
        let hit=false;
        for(let j=0;candidates.length&&j<indices.length&&!hit;j+=3){
          const triangle=bounds([pts[indices[j]],pts[indices[j+1]],pts[indices[j+2]]]);
          hit=candidates.some(w=>intersect(triangle,w));
        }
        assert.equal(hit,L.contains(row,tick),[key,g.id,k,heel,bearing,i,tick].join('/'));
        results[hit?'hit':'clear']++;
        results.levels[k]++;
        results.hulls[key]=(results.hulls[key]||0)+1;
      }
    }
  }
  function inspect(...args){pair(...args);results.witnesses++;}
  return {probe,inspect,results};
}
module.exports={synthetic,direct,axes};
if(require.main===module)console.log('Independent projection checks',synthetic());
