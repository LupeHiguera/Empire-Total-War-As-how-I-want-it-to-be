'use strict';
// Work in the musket frame. Positions stay in memory. The review page
// uses only measurements and poses of the authored performance.
const assert=require('node:assert/strict');
const api=require('../../../build.cjs');
const {body,attachment,cursor}=require('../fitted/fit.cjs');
const {sub,rotate,compose,inverse,dot,cross}=require('../motion.cjs');
const {gap2}=require('../../spatial.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const ids=['Euro_Expat_Infantry_body01','Euro_Expat_Infantry_body02'];
const cap=.015,limit=cap*cap;
const axes=[0,1,2];
const small=n=>+n.toFixed(4)||0;

function readShell(bytes,keys=ids){
  return body(bytes,keys).sort((a,b)=>keys.indexOf(a.name)-keys.indexOf(b.name)).map(part=>({
    verts:part.vertices.map(v=>v.weights.map(({id,p,w})=>({id,p,w}))),ix:part.indices
  }));
}
function otherParts(bytes,keys=ids){
  const {u,s,props}=cursor(bytes);
  assert.equal(u(),0x12345678);assert.equal(u(),1);props();
  const names=Array.from({length:u()},()=>{const name=s();u();u();return name;});
  const others=[];
  for(const part of body(bytes,names.filter(s=>!keys.includes(s)))){
    const verts=part.vertices.map(v=>v.weights),ix=part.indices;
    if(!/hands/i.test(part.name)){
      others.push({verts,ix,role:/legs/i.test(part.name)?'legs':'clothing'});
      continue;
    }
    const right=new Set([28,30,34,35,36,39,40]);
    const side=verts.map(weights=>weights.some(w=>right.has(w.id)));
    for(const r of [true,false]){
      const tris=[];
      for(let i=0;i<ix.length;i+=3){
        const tri=ix.slice(i,i+3);
        if(side[tri[0]]!==r)continue;
        assert(tri.every(j=>side[j]===r));
        tris.push(...tri);
      }
      assert.equal(tris.length*2,ix.length);
      others.push({verts,ix:tris,role:r?'right':'left'});
    }
  }
  return others;
}
function load(entries,mesh,model,grenadier){
  const lod=entries.filter(e=>e.key.startsWith('db\\warscape_animated_lod_tables\\'));
  const sets=api.fragments('warscape_animated_lod',lod.map(e=>({name:e.key,data:e.read()})),'ssfs')
    .map(r=>r.row).filter(r=>r[3]===model);
  const keys=[1,2,3,4].map(i=>'unitmodels\\euro_line_infantry_lod'+i+'.variant_weighted_mesh');
  assert.equal(sets.length,24);
  const shapes=[...new Set(sets.map(r=>r[1].toLowerCase().replaceAll('/','\\')))].sort();
  assert.deepEqual(shapes,keys);
  const groups=[],checks=[],others=[];
  for(const key of keys){
    const records=entries.filter(e=>e.key===key);
    assert.deepEqual(records.map(r=>r.pack),['models','DME_UnitsPack']);
    const [installed,overlay]=records.map(r=>{
      const bytes=r.read();
      others.push(...otherParts(bytes));
      return readShell(bytes);
    });
    groups.push(...installed,...overlay);
    checks.push(digest(Buffer.from(JSON.stringify(installed))));
  }
  const gear=Array.from({length:6},(_,i)=>{
    const m=attachment(mesh,'rigid_equip_euro_musket0'+(i+1));
    assert.equal(m.bone,1);
    return {verts:m.vertices.map(v=>v.weights[0].p),ix:m.indices};
  });
  assert.equal(grenadier,'euro_grenadiers');
  const grenKeys=keys.map(k=>k.replace('euro_line_infantry',grenadier));
  const source=api.fragments('warscape_animated_lod',lod.map(e=>({name:e.key,data:e.read()})),'ssfs')
    .map(r=>r.row).filter(r=>r[3]===grenadier);
  assert.equal(source.length,24);
  assert.deepEqual([...new Set(source.map(r=>r[1].toLowerCase().replaceAll('/','\\')))].sort(),grenKeys);
  const gren={groups:[],others:[],keys:grenKeys};
  const bodyIds=['Euro_Grenadiers_body01','Euro_Grenadiers_body02'];
  for(const key of grenKeys){
    const data=entries.filter(e=>e.key===key);
    assert.deepEqual(data.map(r=>r.pack),['models']);
    const bytes=data[0].read();
    gren.groups.push(...readShell(bytes,bodyIds));
    gren.others.push(...otherParts(bytes,bodyIds));
  }
  assert.deepEqual([groups.length,gren.groups.length],[16,8]);
  return {groups,gear,checks,others,gren};
}
function checkRank(files,checks){
  for(let i=0;i<4;i++){
    const shell=readShell(files.get('unitmodels\\svea_upl_rank_lod'+(i+1)+'.variant_weighted_mesh'));
    assert.equal(digest(Buffer.from(JSON.stringify(shell))),checks[i],'Review exhibition coat');
  }
}

function face(a,b,c,k){
  const u=cross(sub(b,a),sub(c,a)),sq=dot(u,u);
  return {v:[a,b,c],k,u,sq,
    min:[Math.min(a[0],b[0],c[0]),Math.min(a[1],b[1],c[1]),Math.min(a[2],b[2],c[2])],
    max:[Math.max(a[0],b[0],c[0]),Math.max(a[1],b[1],c[1]),Math.max(a[2],b[2],c[2])]};
}
// Signed edge tests in the plane of the triangle. Adding a multiple of
// the face normal to p does not change these tests.
function inside(p,t){
  for(let j=0;j<3;j++){
    const a=t.v[j],b=t.v[(j+1)%3];
    if(dot(cross(sub(b,a),sub(p,a)),t.u)<-1e-12*t.sq)return false;
  }
  return true;
}
function plane2(a,b){
  if(b.sq<1e-26)return Infinity;
  let d=Infinity;
  const heights=a.v.map(p=>dot(sub(p,b.v[0]),b.u));
  for(let j=0;j<3;j++){
    const k=(j+1)%3,p=a.v[j],q=a.v[k],s=heights[j],t=heights[k];
    if(inside(p,b))d=Math.min(d,s*s/b.sq);
    if(s*t<0){
      const f=s/(s-t);
      if(inside(p.map((v,i)=>v+(q[i]-v)*f),b))return 0;
    }
  }
  return d;
}
// Two closed triangles. Face interiors, piercing edges, parallel overlaps,
// edges and endpoints. Degenerate faces still contribute line segments.
function distance2(a,b){
  let d=Math.min(plane2(a,b),plane2(b,a));
  if(d===0)return 0;
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    d=Math.min(d,gap2(a.v[i],a.v[(i+1)%3],b.v[j],b.v[(j+1)%3]));
  }
  return d;
}
function tree(all){
  const min=axes.map(i=>Math.min(...all.map(p=>p.min[i])));
  const max=axes.map(i=>Math.max(...all.map(p=>p.max[i])));
  if(all.length<=8)return {min,max,all};
  const span=axes.map(i=>max[i]-min[i]),axis=span.indexOf(Math.max(...span)),n=all.length>>1;
  const center=p=>p.min[axis]+p.max[axis];
  all.sort((a,b)=>center(a)-center(b));
  return {min,max,left:tree(all.slice(0,n)),right:tree(all.slice(n))};
}
function apart(a,b){
  const x=Math.max(a.min[0]-b.max[0],b.min[0]-a.max[0],0);
  if(x>=cap)return limit;
  const y=Math.max(a.min[1]-b.max[1],b.min[1]-a.max[1],0);
  if(y>=cap)return limit;
  const z=Math.max(a.min[2]-b.max[2],b.min[2]-a.max[2],0);
  return x*x+y*y+z*z;
}
function query(node,t,d,bound){
  if(apart(node,t)>=bound)return;
  if(!node.all){query(node.left,t,d,bound);query(node.right,t,d,bound);return;}
  for(const p of node.all){
    if(d[p.k]>0&&apart(p,t)<d[p.k])d[p.k]=Math.min(d[p.k],distance2(p,t));
  }
}
function assembly(guns){
  return tree(guns.flatMap(({verts,ix},k)=>{
    const blocks=[];
    for(let i=0;i<ix.length;i+=3)blocks.push(face(verts[ix[i]],verts[ix[i+1]],verts[ix[i+2]],k));
    return blocks;
  }));
}

// Apply linear blend skinning in the weapon's local space so the gun
// hierarchy can be shared across every pose and every coat.
function transforms(pose){
  const {p,q}=pose,inv=inverse(q[1]);
  return q.map((r,i)=>{
    const rot=compose(inv,r);
    return [rotate(inv,p[i]),rotate(rot,[1,0,0]),rotate(rot,[0,1,0]),rotate(rot,[0,0,1])];
  });
}
function skin(weights,maps){
  const v=maps[1][0].map(x=>-x);
  for(const {id,p,w} of weights){
    const [o,x,y,z]=maps[id];
    for(let j=0;j<3;j++)v[j]+=w*(o[j]+p[0]*x[j]+p[1]*y[j]+p[2]*z[j]);
  }
  return v;
}
// The contact-only pass uses an upper bound just above one micrometre
// squared. The extra margin keeps a saturated result distinct from a hit.
// Use the full 15 mm range whenever reporting actual distances.
function gaps({verts,ix},maps,index,contactOnly=false){
  const bound=contactOnly?1.001e-12:limit;
  const d=Array(6).fill(bound);
  const points=verts.map(weights=>skin(weights,maps));
  for(let i=0;i<ix.length;i+=3){
    const a=points[ix[i]],b=points[ix[i+1]],c=points[ix[i+2]];
    if(a[1]>index.max[1]+cap&&b[1]>index.max[1]+cap&&c[1]>index.max[1]+cap)continue;
    if(a[1]<index.min[1]-cap&&b[1]<index.min[1]-cap&&c[1]<index.min[1]-cap)continue;
    if(a[2]>index.max[2]+cap&&b[2]>index.max[2]+cap&&c[2]>index.max[2]+cap)continue;
    if(a[2]<index.min[2]-cap&&b[2]<index.min[2]-cap&&c[2]<index.min[2]-cap)continue;
    query(index,face(a,b,c),d,bound);
    if(d.every(x=>x===0))break;
  }
  return d.map(v=>Math.sqrt(v)*1000);
}

function routes(a,b,c,groups){
  assert.deepEqual(c.rig,b.rig);
  assert.deepEqual(c.events,b.events);
  assert.deepEqual([c.fps,c.frames.length],[20,41]);
  const fixed=new Set([1]);
  for(const g of groups)for(const weights of g.verts)for(const {id} of weights){
    let i=id;
    while(i>=0&&!fixed.has(i)){fixed.add(i);i=c.rig[i].parent;}
  }
  assert(![20,21,25,26,29,30].some(i=>fixed.has(i)));
  for(const [i,frame] of c.frames.entries()){
    const delta=frame.flatMap((v,j)=>v.some((n,k)=>n!==b.frames[i][j][k])?[j]:[]);
    assert.deepEqual(delta,i>0&&i<10?[1,20,21,25,26,29,30]:[]);
    for(const k of fixed){
      assert.deepEqual(a.frames[i][k],b.frames[i][k]);
      if(k!==1)assert.deepEqual(b.frames[i][k],frame[k]);
      else assert.deepEqual(b.frames[i][k].slice(1),frame[k].slice(1));
    }
  }
}
function test(){
  const f=face([0,0,0],[1,0,0],[0,1,0]);
  const p=[.1,.1,0];
  for(const [t,d] of [[face([.1,.2,1],[.3,.1,1],[.3,.2,1]),1],
    [face([.1,.2,1],[.3,.1,-1],[.3,.2,-1]),0],
    [face([-.1,.25,0],[1.1,.25,0],[.5,-2,0]),0],
    [face([3,0,0],[4,0,0],[3,1,0]),4],[face(p,p,p),0],[face([1,0,0],[2,0,0],[1,1,0]),0]]){
    for(const [a,b] of [[f,t],[t,f]])assert(Math.abs(distance2(a,b)-d)<1e-10);
  }
}
// The denser comparison is for coat bodies only. Also check the other
// visible pieces at every stored pose. Hands should meet the stock.
function surrounds(take,others,index,at){
  const totals={legs:0,clothing:0,left:0,right:0},contacts={...totals},legs=[];
  for(let i=0;i<=40;i++){
    const maps=transforms(at(take,i*50));
    const count=contacts.legs;
    for(const g of others){
      const distances=gaps(g,maps,index,true);
      totals[g.role]+=distances.length;
      contacts[g.role]+=distances.filter(x=>x<=.001).length;
    }
    if(contacts.legs>count)legs.push(i*50);
  }
  return {totals,contacts,legs};
}
function audit(takes,{groups,gear,others},at){
  const interval=2.5;
  test();
  const [a,b,c]=takes.map(t=>t.clip);
  routes(a,b,c,groups);
  const index=assembly(gear);
  const series=[],counts=Array(groups.length*gear.length).fill(0),stored=counts.slice();
  for(let ms=0;ms<=2000;ms+=interval){
    const x=at(b,ms),y=ms>0&&ms<500?at(c,ms):x;
    const compare=pose=>{
      const maps=transforms(pose);
      return groups.flatMap(g=>gaps(g,maps,index));
    };
    const before=compare(x),after=y===x?before:compare(y);
    const contacts=[];
    for(const [j,v] of before.entries()){
      if(v<=.001){
        counts[j]++;
        if(ms%50===0)stored[j]++;
        contacts.push(j);
      }
    }
    const shift=(y.p[1][0]-x.p[1][0])*1000;
    const row={t:ms,b:small(Math.min(...before)),c:small(Math.min(...after)),n:contacts.length,shift:small(shift)};
    if(ms<=500){
      const masks=Array(groups.length).fill(0);
      for(const j of contacts)masks[Math.floor(j/6)]|=1<<(j%6);
      row.masks=masks;
      row.fixedMasks=Array(groups.length).fill(0);
      after.forEach((distance,i)=>{
        if(distance<=.001)row.fixedMasks[Math.floor(i/6)]|=1<<(i%6);
      });
      const hand=i=>y.p[i].map((v,k)=>(v+y.p[i+1][k])*.5);
      row.pose=[y.p[25],y.p[26],y.p[29],y.p[30],hand(31),hand(34)]
        .map(v=>v.map(z=>Math.round(z*10000)||0));
    }
    series.push(row);
  }
  const parts=[a,b,c].map(t=>surrounds(t,others,index,at));
  return {series,counts,stored,parts};
}
module.exports={load,checkRank,audit,distance2,face,skin,transforms,assembly,gaps,surrounds};
