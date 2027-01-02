'use strict';
// Independent vertical hypothesis. Measure the planking under each table
// station. Alter only the two heights per mount, on an in-memory copy of
// the original ship. Do not carry over the screen or staircase changes.
const assert=require('node:assert/strict');
const {str}=require('../../../build.cjs');
const archive=require('../../../coordination/variant.cjs');
const {display,contact}=require('../geometry.cjs');
const {modelGuns,installed}=require('../catalog.cjs');
const {readBase}=require('../ship.cjs');
const {parent}=require('./screen.cjs');
const model='gnw_nord70',entry='db\\models_naval_tables\\000_svea_nord';
function height(g,planks){
  const {x,y,z}=g;
  const candidates=[];
  for(const face of planks){
    const [o,p,q]=face;
    const a=p[0]-o[0],b=p[2]-o[2],c=q[0]-o[0],d=q[2]-o[2],det=a*d-b*c;
    if(!det)continue;
    const i=((x-o[0])*d-(z-o[2])*c)/det,j=(a*(z-o[2])-b*(x-o[0]))/det;
    if(i<0||j<0||i+j>1)continue;
    const deck=o[1]+i*(p[1]-o[1])+j*(q[1]-o[1]);
    if(Math.abs(deck-y)>.5)continue;
    // Confirm the independently interpolated point with two short rays.
    assert(contact([x,y,z],[x,deck-.00001,z],0,face));
    assert(!contact([x,y,z],[x,deck+.00001,z],0,face));
    candidates.push(deck);
  }
  assert.equal(candidates.length,1,'Ambiguous planking at station '+g.id);
  const value=Math.fround(candidates[0]);
  assert(y-value>.07&&y-value<.081);
  return value;
}
function align(base){
  assert.equal(base.digest,parent);
  const selected=new Set();
  const faces=display(base.mesh,({texture,points})=>{
    if(texture==='gnw70_planks_diffuse')for(const p of points)selected.add(p);
  });
  const planks=faces.filter(t=>selected.has(t[0]));
  assert.equal(planks.length,346);
  const files=new Map(base.files),input=files.get(entry),table=Buffer.from(input);
  const offsets=new Map(),drop={};
  const ports=base.ports.map(g=>{
    const marker=str('cannon'),record=Buffer.alloc(32);
    record.writeUInt32LE(g.id);record.writeUInt32LE(g.deck,4);
    [g.x,g.y,g.z,g.tx,g.ty,g.tz].forEach((p,i)=>record.writeFloatLE(p,8+4*i));
    const token=Buffer.concat([marker,record]);
    const pos=input.indexOf(token);
    assert(pos>0&&input.lastIndexOf(token)===pos);
    const y=height(g,planks);
    drop[g.id]=+(g.y-y).toFixed(7);
    for(const offset of [12,24]){
      const at=pos+marker.length+offset;
      offsets.set(at,g.y);
      table.writeFloatLE(y,at);
    }
    return {...g,y,ty:y};
  });
  assert.equal(offsets.size,140);
  assert.deepEqual(modelGuns(table,new Set([model])).get(model),ports);
  for(const g of ports)assert(ports.some(t=>t.x===-g.x&&t.z===g.z&&t.y===g.y));
  files.set(entry,table);
  const bytes=archive.pack(files),sha256=archive.digest(bytes);
  const original=archive.pack(base.files);
  assert.equal(archive.digest(original),parent);
  assert.deepEqual(archive.diff(original,bytes),{changed:[entry],added:[],removed:[]});
  for(const [at,value] of offsets)table.writeFloatLE(value,at);
  assert(table.equals(input));
  assert.equal(archive.digest(archive.pack(files)),parent);
  const gaps=Object.values(drop);
  return {ports,planks,report:{drop,low:Math.min(...gaps),high:Math.max(...gaps),sha256}};
}
module.exports={align,height};
// Optional full-ship check. The page shows the eight stern comparisons.
// Here we test the height change on all 70 stations without exporting the
// edited table, the ship, or individual triangle data.
function allMounts(){
  try{require('node:os').setPriority(0,10);}catch{}
  const Rig=require('./rig.cjs'),S=require('./section.cjs'),L=require('./logic.js');
  const {choose,archive,solve}=require('./study.cjs');
  const data=installed(),base=readBase(data);
  if(!base)return null;
  const state=Rig.collect(data),aligned=align(base);
  const ports=choose(aligned.ports,base.records,'gnw_nordstjernan',state,true);
  const diff=require('./screen.cjs').compare(base);
  const carriage=require('./carriage.cjs').measure(state,solve,{diff,ports});
  const {pool,add}=archive(),cache={};
  const stations=ports.map(({g,weight})=>{
    const h=state.rig.profiles[weight].height;
    const near=S.neighbourhood(diff.before,g,h);
    const levels=cache[weight]??=Rig.prepare(state,weight),angles=[];
    for(const heel of S.heels)for(const bearing of S.bearings){
      const walls=S.transform(near,S.frame(g,h,heel,bearing)).filter(
        t=>t.x<=2.1&&t.X>=-2.1&&t.y<=1.1&&t.Y>=.45&&t.z<=.4&&t.Z>=-.4);
      angles.push({tracks:levels.map(body=>add(solve(body,walls)))});
    }
    return {id:g.id,angles};
  });
  const r={tickCount:1000,pool,carriage};
  const metal=L.clearBands(r,stations),fixtures=L.furnitureBand(r);
  const shared=[Math.max(metal[0][0],fixtures[0][0]),Math.min(metal[0][1],fixtures[0][1])];
  const count=t=>[0,1,2,3].map(k=>4410-L.status(r,stations,t,k)[0]);
  return {height:aligned.report,metal,fixtures,shared,zero:count(0),marker:count(370),
    end:count(1000),carriage:carriage.summary};
}
if(require.main===module){
  const report=allMounts();
  if(report){
    assert.deepEqual(report.metal,[[179,497]]);
    assert.deepEqual(report.fixtures,[[349,1000]]);
    assert.deepEqual(report.shared,[349,497]);
    assert.deepEqual(report.zero,[132,130,128,126]);
    assert.deepEqual(report.marker,[0,0,0,0]);
    assert.deepEqual(report.end,[54,52,51,47]);
    assert.deepEqual(report.carriage,{nearby:16,body:77882,rear:75690,front:0,removed:26775574,added:0});
    const {save}=require('./build.cjs');
    save('deck.json',Buffer.from(JSON.stringify(report,null,2)+'\n'));
    console.log('Deck sensitivity • 70 mounts • 140 height fields • '+report.height.sha256.slice(0,12)+' in memory.');
    console.log('Barrel contacts at zero • '+report.zero.join(' / ')+' of 4410 per detail level.');
    console.log('Metal and fixtures clear at +0.349 through +0.497. See check.cjs for wheel overlap with the deck.');
    console.log('No variant installed or written. Local measurements in local/broadside/recoil/deck.json.');
  }
  else console.log('No Swedish build present. The British controls are in check.cjs.');
}
