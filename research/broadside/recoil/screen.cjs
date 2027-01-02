'use strict';
// A reversible comparison on one exact, locally built Swedish ship.
// This version is independent of the refit, fittings and range experiments.
const assert=require('node:assert/strict');
const {sub,cross,dot}=require('../../spatial.cjs');
const {display,survey,contact}=require('../geometry.cjs');
const archive=require('../../../coordination/variant.cjs');

const parent='0e64e7714e2a7fb33b7023195a128d2743cda92ffb0e1c6c5d6e8cbeec02729f';
const model='rigidmodels\\naval\\gnw_nord70\\ship.rigid_naval_model';
const inset=.38,nudge=.06,run=1.12,seat=.0001;
const unit=v=>{const n=Math.hypot(...v);assert(n>.000001);return v.map(x=>x/n);};
// Match the ship writer. Every face must stay on the same UV projection.
function basis([a,b,c]){
  const n=unit(cross(sub(b,a),sub(c,a)));
  const top=Math.abs(n[1])>.8,end=Math.abs(n[2])>.8;
  const axis=end?[1,0,0]:[0,0,1],t=unit(cross(cross(n,axis),n));
  const w=cross(n,t),flip=w[top?0:1]>0;
  return {top,end,v:[...n,...t,...w.map(k=>flip?-k:k)]};
}
function screen([x,y,z]){
  return Math.abs(x)>.9&&Math.abs(x)<1.35&&y>2.6&&y<7.17&&z< -21&&
    (y<5.1&&z> -24||y>6.8&&z> -24.20);
}
function stair([x,y,z]){
  return Math.abs(x)>.65&&Math.abs(x)<1.92&&y>6.66&&y<9.62&&z> -19.78&&z< -17.13;
}
function foot([,y,z]){return Math.abs(y-6.72531)<.00001&&z> -17.4;}
// The post bottoms follow the measured plank slope. Seat each end a
// small amount into the deck to avoid coincident faces and visible gaps.
function sole([x,y,z],plank){
  const [a,b,c]=plank;
  assert(b[1]===c[1]&&b[2]===c[2]&&b[2]>a[2]);
  const deck=a[1]+(b[1]-a[1])*(z-a[2])/(b[2]-a[2]);
  const h=Math.fround(deck-seat);
  assert(y-h>.13&&y-h<.14&&Math.abs(deck-h-seat)<.000001);
  return [x,h,z];
}
function position([x,y,z],flight,plank){
  if(!flight)return [Math.fround(x-Math.sign(x)*inset),y,z];
  // Keep the head of each stair at the quarterdeck break.
  const q=[Math.fround(x-Math.sign(x)*nudge),y,Math.fround(-19.5588+(z+19.5588)*run)];
  return foot([x,y,z])?sole(q,plank):q;
}
function inspectPoints(list,count,unique){
  assert.equal(list.length,count);
  const ids=new Set(list.map(String));
  assert.equal(ids.size,unique);
  for(const [x,y,z] of list)assert(ids.has(String([-x,y,z])));
}
function intersects(a,b){
  for(let k=0;k<3;k++){
    const j=(k+1)%3;
    if(contact(a[k],a[j],0,b)||contact(b[k],b[j],0,a))return true;
  }
  return false;
}
function box(t){
  return [0,1,2].map(k=>{
    const v=t.map(p=>p[k]);
    return [Math.min(...v),Math.max(...v)];
  });
}
function overlaps(a,b){
  return a.every(([lo,hi],k)=>lo<=b[k][1]&&hi>=b[k][0]);
}
// A longer post can cross the diagonal between two triangles of one
// face. Compare the touching panels as well as the individual triangles.
function paired(before,after,ids){
  const panels=[...new Set(ids.map(i=>i>>1))].sort((a,b)=>a-b);
  assert.equal(panels.length,232);
  const changed=new Set(ids);
  function joined(list){
    const contacts=[],parts=panels.map(p=>{
      const id=p*2;
      assert(changed.has(id)&&changed.has(id+1));
      const faces=[list[id],list[id+1]];
      assert.equal(new Set(faces.flat().map(String)).size,4);
      return {faces,bounds:box(faces.flat())};
    });
    for(const [j,a] of parts.entries())for(let k=j+1;k<parts.length;k++){
      const b=parts[k];
      if(overlaps(a.bounds,b.bounds)&&a.faces.some(f=>b.faces.some(g=>intersects(f,g))))contacts.push([j,k]);
    }
    return contacts;
  }
  const prior=joined(before);
  assert.deepEqual(joined(after),prior);
  assert.equal(prior.length,948);
  return prior.length;
}
function supports(before,after,ids,textures){
  const changed=new Set(ids),neighbours=[];
  const volume=box(ids.flatMap(i=>[...before[i],...after[i]]));
  for(const [i,t] of before.entries()){
    if(changed.has(i))continue;
    const bounds=box(t);
    if(overlaps(volume,bounds))neighbours.push({i,t,bounds});
  }
  // Keep all existing interfaces with stationary surfaces. The only new
  // ones allowed are at the post feet and the two planks beneath them.
  let retained=0,added=0;
  const feet=new Set();
  for(const id of ids){
    const a=before[id],b=after[id],area=box([...a,...b]);
    for(const {i,t,bounds} of neighbours){
      if(!overlaps(area,bounds))continue;
      const old=intersects(a,t),hit=intersects(b,t);
      if(old){assert(hit,'Lost a structural contact');retained++;}
      else if(hit){
        assert(a.some(foot)&&[38148,38149].includes(i));
        assert.equal(textures.get(t[0]),'gnw70_planks_diffuse');
        const p=a.find(foot);
        feet.add([Math.sign(p[0]),Math.abs(p[0])>1].join('/'));
        added++;
      }
    }
  }
  assert.deepEqual([retained,added,feet.size],[356,34,4]);
  return {retained,added,posts:feet.size,panels:paired(before,after,ids)};
}
function compare(base){
  assert.equal(base.digest,parent,'Review the screen and stairs on this version of Nordstjernan');
  assert.equal(base.files.get(model),base.mesh);
  const original=archive.pack(base.files);
  assert.equal(archive.digest(original),parent);
  const mesh=Buffer.from(base.mesh),offsets=new Map(),textures=new Map();
  const before=display(base.mesh,({texture,begin,points})=>{
    points.forEach((p,i)=>{
      offsets.set(p,begin+i*80);
      textures.set(p,texture);
    });
  });
  assert.equal(before.length,38440);
  const writes=new Map(),walls=[],steps=[],corners=new Map(),moved=new Map();
  function set(at,x){
    assert(!writes.has(at)&&Number.isFinite(x));
    writes.set(at,mesh.readUInt32LE(at));
    mesh.writeFloatLE(x,at);
  }
  let tilt=0;
  const frame=[3,4,5,8,9,10,11,12,13];
  for(const [i,t] of before.entries()){
    const flight=t.every(stair);
    if(!flight&&!t.some(screen))continue;
    assert(!flight||!t.some(screen));
    if(flight)steps.push(i);else walls.push(i);
    const next=t.map(p=>{
      assert(textures.get(p)==='gnw70_diffuse'||flight&&textures.get(p)==='gnw70_wale_diffuse');
      if(!flight&&!screen(p))return p;
      if(!moved.has(p))moved.set(p,position(p,flight,before[38148]));
      return moved.get(p);
    });
    const a=basis(t),b=basis(next);
    assert(a.end===b.end&&a.top===b.top);
    const cosine=dot(a.v.slice(0,3),b.v.slice(0,3));
    tilt=Math.max(tilt,Math.acos(Math.min(1,cosine))*180/Math.PI);
    for(const p of t){
      for(const [j,k] of frame.entries()){
        const v=mesh.readFloatLE(offsets.get(p)+4*k);
        assert(Math.abs(v-a.v[j])<.00001);
      }
      if(corners.has(p))assert(corners.get(p).every((v,j)=>b.v[j]===v));
      else corners.set(p,b.v);
    }
  }
  assert.deepEqual([walls.length,steps.length,corners.size],[32,432,960]);
  const movedPoints=[...moved.keys()];
  inspectPoints(movedPoints.filter(screen),72,18);
  inspectPoints(movedPoints.filter(stair),864,288);
  const bottoms=movedPoints.filter(foot);
  inspectPoints(bottoms,48,16);
  const drops=bottoms.map(p=>p[1]-moved.get(p)[1]);
  const reach=[Math.min(...drops),Math.max(...drops)].map(v=>+v.toFixed(7));
  for(const p of bottoms){
    const [x,y,z]=moved.get(p),point=t=>[x,y+t,z];
    const planks=[before[38148],before[38149]];
    assert(planks.some(t=>contact(point(0),point(seat+.000001),0,t)));
    assert(!planks.some(t=>contact(point(0),point(seat-.000001),0,t)));
  }
  assert(tilt<14);
  for(const [p,q] of moved){
    for(let k=0;k<3;k++)if(q[k]!==p[k])set(offsets.get(p)+4*k,q[k]);
  }
  for(const [p,values] of corners){
    for(const [j,k] of frame.entries()){
      const at=offsets.get(p)+4*k;
      if(mesh.readFloatLE(at)!==Math.fround(values[j]))set(at,values[j]);
    }
  }
  const after=display(mesh);
  assert.equal(after.length,before.length);
  const changed=[];
  for(const [i,tri] of before.entries()){
    if(tri.some(p=>moved.has(p)))changed.push(i);
    else assert(!tri.some(p=>corners.has(p)),'Shared frame outside the trial');
    for(const [j,p] of tri.entries()){
      const q=moved.get(p)||p;
      for(let k=0;k<3;k++)assert.equal(after[i][j][k],q[k]);
    }
  }
  assert.deepEqual(changed,[...walls,...steps].sort((a,b)=>a-b));
  const joints=supports(before,after,changed,textures);
  const old=survey(before,base.ports);
  assert.deepEqual(survey(after,base.ports),old,'A reference firing axis changed');
  const clone=new Map(base.files);
  clone.set(model,mesh);
  const bytes=archive.pack(clone),sha256=archive.digest(bytes);
  assert.deepEqual(archive.diff(original,bytes),{changed:[model],added:[],removed:[]});
  for(const [at,bits] of writes)mesh.writeUInt32LE(bits,at);
  assert(mesh.equals(base.mesh),'Reversing only the authorised fields should recover the original');
  assert.equal(archive.digest(archive.pack(clone)),parent);
  const item={mode:'Clearance',file:'Svea_Sea_Clearance_TEST.pack',sha256,bytes};
  const report={inset,nudge,run,reach,seat,tilt:+tilt.toFixed(5),joints,positions:306,
    copies:moved.size,frames:corners.size,screens:walls.length,stairs:steps.length,
    tests:old.angles.length**2*old.views.length,entries:clone.size,sha256};
  return {item,report,after,before,walls,steps};
}
module.exports={parent,compare};
// Creating a separate private pack requires the explicit screen command.
// Complete the same study and regression checks before writing the model.
if(require.main===module)require('./check.cjs').run(true);
