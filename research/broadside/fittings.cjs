'use strict';
// Private experiment on two panels of the independently built Swedish refit.
// No pack writing, game access or deployment in this module.
const assert=require('node:assert/strict');
const {contact,direction}=require('./geometry.cjs');
const sockets=new Map([['damage_panel_01',70],['damage_panel_14',57]]);
const rise=.025,aft=.016;
function components(triangles){
  // A patch can repeat a position across UV seams and hard edges.
  const ids=new Map(),links=triangles.map((_,i)=>i);
  function root(i){
    while(links[i]!==i)i=links[i];
    return i;
  }
  for(const [i,tri] of triangles.entries())for(const v of tri){
    const key=v.join(':');
    if(ids.has(key))links[root(i)]=root(ids.get(key));
    ids.set(key,i);
  }
  const groups=new Map();
  for(const [i,t] of triangles.entries()){
    if(!groups.has(root(i)))groups.set(root(i),[]);
    groups.get(root(i)).push(t);
  }
  return [...groups.values()];
}
function touches(a,b){
  return a.some(t=>b.some(u=>[t,u].some((tri,i)=>
    tri.some((v,j)=>contact(v,tri[(j+1)%3],1e-6,i===0?u:t)))));
}
const origin=g=>[g.x,g.y+.60,g.z];
function select(view,ports){
  const pieces=[],attachments=[],selected=[];
  for(const [name,id] of sockets){
    const g=ports.find(r=>r.id===id);
    assert(g&&g.deck===3);
    const p=origin(g);
    const rows=view.hardware.filter(v=>v.name===name&&v.role==='damage');
    const points=new Set(rows.map(r=>r.p));
    const groups=k=>components(view.layers[k].filter(t=>points.has(t[0])));
    const iron=groups('iron'),lips=groups('lips');
    const upper=lips.filter(c=>c.flat().every(q=>q[1]>p[1]));
    const forward=iron.filter(c=>c.length>2&&c.flat().every(q=>q[2]>p[2]));
    assert.deepEqual(iron.map(c=>c.length).sort((a,b)=>a-b),[2,2,12,12,16,16,16,16,20,20]);
    assert.deepEqual(lips.map(c=>c.length),[12,12]);
    assert.deepEqual(upper.map(c=>c.length),[12]);
    assert.deepEqual(forward.map(c=>c.length).sort((a,b)=>a-b),[12,16,16,20]);
    const chosen=new Set([...forward,...upper].flat(2));
    const verts=rows.filter(v=>chosen.has(v.p));
    assert.equal(verts.length,144);
    assert.equal(verts.filter(v=>v.layer==='iron').length,120);
    assert(verts.every(v=>v.texture==='gnwr_side1_diffuse'&&v.p[1]>p[1]));
    selected.push(...verts);
    // Compare all metal-to-metal, metal-to-skin and metal-to-lining
    // contacts in the two assemblies before and after translation.
    const parts=[...iron,...lips];
    const nearby=list=>list.filter(t=>t.some(q=>Math.abs(q[0]-p[0])<3.5&&
      Math.abs(q[1]-p[1])<1.3&&Math.abs(q[2]-p[2])<1.3));
    const skins=[view.layers.skin,view.layers.linings,view.faces].map(nearby);
    attachments.push(parts.map((part,i)=>[...parts,...skins].map((other,j)=>i!==j&&touches(part,other))));
    pieces.push({id,g,groups:{lip:upper.flat(),pin:forward.find(t=>t.length===20),
      strap:forward.find(t=>t.length===12),studs:forward.filter(t=>t.length===16).flat()}});
  }
  return {selected,attachments,pieces};
}
function mirrorRows(rows,hardware){
  const key=v=>[v.layer,v.texture,...v.p].join(':');
  const keys=rows.map(key).sort(),allow=new Set(keys);
  const twin=hardware.filter(v=>v.role==='reflection'&&allow.has(key(v)));
  assert.deepEqual(twin.map(key).sort(),keys,'Missing or ambiguous reflected hardware');
  return twin;
}
function translate(output,selected,hardware){
  const operations=[];
  for(const {p,pos,sphere,layer} of [...selected,...mirrorRows(selected,hardware)]){
    const q=[p[0],Math.fround(p[1]+rise),layer==='iron'?Math.fround(p[2]-aft):p[2]];
    assert(Math.hypot(...q.map((x,k)=>x-sphere[k]))<sphere[3],'Outside original bounds');
    for(const k of layer==='iron'?[1,2]:[1]){
      const index=pos+4*(k-1);
      assert.equal(output.readFloatLE(index),p[k]);
      output.writeFloatLE(q[k],index);
      operations.push({index,value:q[k]});
    }
  }
  return operations.sort((a,b)=>a.index-b.index);
}
function verifyBytes(original,trial,operations,start=0){
  assert.equal(original.length,trial.length);
  let last=0;
  for(const {index,value} of operations){
    const offset=start+index;
    assert(offset>=last&&offset+4<=trial.length);
    assert(original.subarray(last,offset).equals(trial.subarray(last,offset)),'Unexpected byte change');
    assert.equal(trial.readFloatLE(offset),value);
    assert.notEqual(original.readFloatLE(offset),value);
    last=offset+4;
  }
  assert(original.subarray(last).equals(trial.subarray(last)),'Unexpected trailing change');
}
// Each grid point gets a view down the axis. Distances use the finite 3D
// segment including both caps, even when a projection hides depth.
function detail({g,groups},grid){
  const p=origin(g),side=Math.sign(g.x),faces=Object.values(groups).flat(),gap=[];
  for(const h of grid.angles)for(const b of grid.angles){
    const q=direction(side,h,b).map((v,k)=>p[k]+grid.length*v);
    const hit=r=>faces.some(t=>contact(p,q,r,t));
    let lo=0,hi=2;
    assert(hit(hi));
    for(let i=0;i<18;i++)if(hit((lo+hi)/2))hi=(lo+hi)/2;else lo=(lo+hi)/2;
    gap.push(Math.round(((lo+hi)/2-grid.radii[g.deck])*10000));
  }
  const relative=t=>t.map(v=>v.map((x,k)=>Number((x-p[k]).toFixed(6))));
  const surfaces=Object.fromEntries(Object.entries(groups).map(([k,faces])=>[k,faces.map(relative)]));
  return {id:g.id,side,surfaces,gap};
}
// Bound every orientation inside a cell, including angles between samples.
// The derivatives of direction with respect to heel and bearing in radians
// are orthogonal and have lengths |cos(b)| and 1. Moving within a half-cell
// thus moves each point on the axis by at most L * hypot(dh,db) radians.
// If the inflated capsule misses a face, all its children miss it too.
function boundAngles(faces,guns,grid,{heel=6,bearing=8,slack=.005,maxDepth=12,maxCells=75000}={}){
  assert(faces.length&&guns.length&&Number.isFinite(grid.length)&&grid.length>0);
  assert([heel,bearing,slack].every(x=>Number.isFinite(x)&&x>=0));
  assert(Number.isInteger(maxDepth)&&maxDepth>=0&&maxDepth<=16&&Number.isInteger(maxCells)&&maxCells>0);
  const log={heel,bearing,slack,cells:0,deepest:0,clear:0,hits:[],unresolved:[]};
  for(const g of guns){
    const p=origin(g),side=Math.sign(g.x),r=grid.radii[g.deck]+slack;
    assert(side&&Number.isFinite(r)&&r>0&&p.every(Number.isFinite));
    function visit(triangles,h,b,dh,db,depth){
      if(log.cells>=maxCells)return 'uncertain';
      log.cells++;log.deepest=Math.max(log.deepest,depth);
      const q=direction(side,h,b).map((v,k)=>p[k]+grid.length*v);
      const radius=r+grid.length*Math.hypot(dh,db)*Math.PI/180+1e-8;
      const remaining=[];
      for(const t of triangles){
        if(!contact(p,q,radius,t))continue;
        if(contact(p,q,r,t)){log.hits.push({id:g.id,h,b});return 'hit';}
        remaining.push(t);
      }
      if(!remaining.length)return 'clear';
      if(depth>=maxDepth)return 'uncertain';
      // A nearly tangent child can exhaust its depth before we reach
      // another child that contains a real intersection.
      let result='clear';
      for(const i of [1,-1])for(const j of [1,-1]){
        const child=visit(remaining,h+i*dh/2,b+j*db/2,dh/2,db/2,depth+1);
        if(child==='hit')return child;
        if(child==='uncertain')result=child;
      }
      return result;
    }
    const state=visit(faces,0,0,heel,bearing,0);
    if(state==='clear')log.clear++;
    if(state==='uncertain')log.unresolved.push(g.id);
  }
  return log;
}
module.exports={select,mirrorRows,translate,verifyBytes,detail,boundAngles,components,rise,aft};
