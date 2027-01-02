'use strict';
// One pose at a time. AABB rejection is conservative. Only the closed
// triangle distance test decides a contact, including edge and vertex cases.
const assert=require('node:assert/strict');
const {face,distance2}=require('../thrust/coat.cjs');
const {pierce}=require('../thrust/studio.cjs');
const {sub,len,dot}=require('../motion.cjs');
const {position,label}=require('./mesh.cjs');

const step=12;
const sq=1e-16; // Numerical contact tolerance in square model units.
const cap=.002;
function bounds(){
  return {x:Infinity,y:Infinity,z:Infinity,X:-Infinity,Y:-Infinity,Z:-Infinity};
}
function extend(box,a){
  box.x=Math.min(box.x,a.x);box.X=Math.max(box.X,a.X);
  box.y=Math.min(box.y,a.y);box.Y=Math.max(box.Y,a.Y);
  box.z=Math.min(box.z,a.z);box.Z=Math.max(box.Z,a.Z);
}
function apart(a,b,pad){
  return a.X+pad<b.x||b.X+pad<a.x||a.Y+pad<b.y||b.Y+pad<a.y||a.Z+pad<b.z||b.Z+pad<a.z;
}
function skin(part,rig){
  return part.vertices.map(v=>position(v,rig));
}
// Consecutive index blocks usually stay close. No bind-pose culling.
// The same per-frame surfaces are reused by both halves of the comparison.
function surface(points,part,include){
  const all=[],chunks=[],box=bounds(),ix=part.indices;
  let chunk;
  for(let j=0;j<ix.length;j+=3){
    const k=j/3;
    if(include&&!include(k))continue;
    if(all.length%step===0){
      chunk=bounds();chunk.first=all.length;chunks.push(chunk);
    }
    const a=points[ix[j]],b=points[ix[j+1]],c=points[ix[j+2]];
    const t={k,a,b,c,x:Math.min(a[0],b[0],c[0]),X:Math.max(a[0],b[0],c[0]),
      y:Math.min(a[1],b[1],c[1]),Y:Math.max(a[1],b[1],c[1]),
      z:Math.min(a[2],b[2],c[2]),Z:Math.max(a[2],b[2],c[2]),triangle:null};
    all.push(t);extend(chunk,t);
  }
  for(const block of chunks){
    block.end=Math.min(block.first+step,all.length);extend(box,block);
  }
  return {points,all,chunks,box};
}
const shape=t=>t.triangle??=face(t.a,t.b,t.c,t.k);
function nearby(a,b,pad,visit){
  if(apart(a.box,b.box,pad))return;
  for(const first of a.chunks){
    if(apart(first,b.box,pad))continue;
    for(const other of b.chunks){
      if(apart(first,other,pad))continue;
      for(let j=first.first;j<first.end;j++){
        const p=a.all[j];
        if(apart(p,other,pad))continue;
        for(let k=other.first;k<other.end;k++){
          const q=b.all[k];
          if(!apart(p,q,pad)&&visit(shape(p),shape(q)))return true;
        }
      }
    }
  }
  return false;
}
function crossing(a,b){
  for(let i=0;i<3;i++){
    const p=pierce(a.v[i],a.v[(i+1)%3],b)||pierce(b.v[i],b.v[(i+1)%3],a);
    if(p)return p;
  }
}
// Project onto each triangle normal before the more expensive edge tests.
// A gap along either unit normal is a lower bound on 3D separation.
function clear(a,b,pad){
  const n=a.u,u=a.v[0];
  const bound=Math.sqrt(a.sq)*pad+1e-18;
  let lo=Infinity,hi=-Infinity;
  for(const v of b.v){
    const q=n[0]*(v[0]-u[0])+n[1]*(v[1]-u[1])+n[2]*(v[2]-u[2]);
    lo=Math.min(lo,q);hi=Math.max(hi,q);
  }
  return lo>bound||hi< -bound;
}
function distance(a,b,pad){
  return clear(a,b,pad)||clear(b,a,pad)?Infinity:distance2(a,b);
}
function touches(a,b){
  return Boolean(nearby(a,b,1e-8,(p,q)=>distance(p,q,1e-8)<=sq));
}
function gaps(belt,coat,kinds,limit=cap){
  const minimum={coat:limit*limit,front:limit*limit,rear:limit*limit};
  const marks={},contacts={coat:0,front:0,rear:0};
  nearby(belt,coat,limit,(a,b)=>{
    const name=kinds[b.k],gap=distance(a,b,Math.max(1e-8,Math.sqrt(minimum[name])));
    if(gap<minimum[name])minimum[name]=gap;
    if(gap<=sq){
      contacts[name]++;
      if(!marks[name])marks[name]=crossing(a,b);
    }
  });
  const gap=Math.sqrt(Math.min(...Object.values(minimum)))*1000;
  return {contacts,marks,gap};
}

function torso(model,i){
  const p=model.coats[i],kind=Array.from({length:p.indices.length/3},(_,k)=>label(model.level,i,k));
  return {p,kind};
}
function posed(model,rig){
  const belt=surface(skin(model.belt,rig),model.belt);
  const coats=[0,1].map(i=>{
    const {p,kind}=torso(model,i),points=skin(p,rig);
    return {kind,shell:surface(points,p),front:surface(points,p,k=>kind[k]==='front'),
      cloth:surface(points,p,k=>kind[k]==='coat')};
  });
  return {belt,coats};
}
// The first three bits measure only the broad loop against each torso.
// Also retain a second mask with the identities of individual neighbours.
// A contact with one sleeve must not hide a new contact with the hat.
const flags={coat:1,front:2,rear:4,sleeve:8,cuff:16,hands:32,other:64,gear:128,
  frontCloth:256,frontOutfit:512,frontGear:1024};
const parts=['sleeve','cuff','legs','hands','hat','head','gun1','gun2','gun3','gun4','gun5','gun6','plug','grenade'];
function neighboursMask(s,parts){
  let mask=0;
  for(let k=0;k<parts.length;k++)if(touches(s,parts[k]))mask|=1<<k;
  return mask;
}
function equipment(weapons,rig,grenade){
  return weapons.filter(p=>p.bone===1||grenade).map(p=>surface(skin(p,rig),p));
}
function neighbours(model,rig,gear){
  const seen=new Map();
  function make(p){
    if(!seen.has(p))seen.set(p,surface(skin(p,rig),p));
    return seen.get(p);
  }
  const outfits=model.outfits.map(parts=>parts.map(make));
  return {outfits,gear};
}
function inspect(look,i,props){
  const {belt,coats}=look,{shell,kind,front,cloth}=coats[i];
  const {contacts,marks,gap}=gaps(belt,shell,kind);
  let mask=0;
  for(const k of Object.keys(contacts))if(contacts[k])mask|=flags[k];
  const check=[...props.outfits[i],...props.gear];
  assert(check.length===parts.length||check.length===parts.length-1);
  const wide=neighboursMask(belt,check),narrow=neighboursMask(front,check);
  if(wide&1)mask|=flags.sleeve;
  if(wide&2)mask|=flags.cuff;
  if(wide&8)mask|=flags.hands;
  if(wide&(4|16|32))mask|=flags.other;
  if(wide>>6)mask|=flags.gear;
  if(touches(front,cloth))mask|=flags.frontCloth;
  if(narrow&63)mask|=flags.frontOutfit;
  if(narrow>>6)mask|=flags.frontGear;
  return {mask,gap,marks,contacts,wide,narrow};
}
function distortion(reference,trial){
  let peakTurn=0,maxLength=1,minLength=1;
  for(const [a,b] of [[reference.belt,trial.belt],...reference.coats.map((c,i)=>[c.front,trial.coats[i].front])]){
    assert.equal(a.all.length,b.all.length);
    for(let i=0;i<a.all.length;i++){
      const p=shape(a.all[i]),q=shape(b.all[i]);
      const normal=dot(p.u,q.u)/Math.sqrt(p.sq*q.sq);
      assert(Number.isFinite(normal)&&normal>0,'Flattened or inverted triangle');
      peakTurn=Math.max(peakTurn,Math.acos(Math.min(1,normal))*180/Math.PI);
      for(let j=0;j<3;j++){
        const edge=t=>len(sub(t.v[j],t.v[(j+1)%3]));
        const ratio=edge(q)/edge(p);
        minLength=Math.min(minLength,ratio);maxLength=Math.max(maxLength,ratio);
      }
    }
  }
  return {peakTurn,maxLength,minLength};
}
module.exports={skin,surface,shape,nearby,touches,crossing,gaps,posed,equipment,neighbours,inspect,
  distortion,flags,parts,cap,sq};
