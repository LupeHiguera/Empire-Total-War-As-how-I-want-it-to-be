'use strict';
// Resolve a side station by its model slot. A rating or the same number of
// nominal guns does not establish the battery in a custom model.
const assert=require('node:assert/strict');
const {entries,db,patch5,fragments,unique,str,expected}=require('../../build.cjs');
const fmt={
  unit_stats_naval:'siii????????ss???iiiiisfffifiiiifffiii'+'f'.repeat(22)+'b'+'iif'.repeat(18)+'bbbsi',
  projectiles:'ssss???si?siiiffff???hfii?ffss???',
  gun_type_to_projectiles:'sss',gun_types:'ssssssss',
  units_to_exclusive_faction_permissions:'ssb',warscape_naval_lod:'ssis'
};
function parse(table,parts){
  const result=fragments(table,parts,fmt[table]);
  assert(result.length>0,'No rows for '+table);
  for(const r of result){
    assert.equal(r.version,({units:3,unit_stats_naval:2})[table]||0);
    assert(r.row.every(v=>typeof v!=='number'||Number.isFinite(v)));
  }
  return result;
}
function table(files,name){
  const key='db\\'+name+'_tables\\';
  return parse(name,[...files].filter(([n])=>n.startsWith(key)).map(([name,data])=>({name,data})));
}
const markers=['cannon','cannon_bow','cannon_stern','cannon_mortar','cannon_rocket'].map(str);
function modelGuns(buf,keys){
  assert.equal(buf[0],1);
  assert.equal(buf.readUInt32LE(1),keys.size);
  const positions=[];
  for(const key of keys){
    const token=str(key);
    for(let pos=buf.indexOf(token);pos>=0;pos=buf.indexOf(token,pos+1)){
      const next=pos+token.length;
      const chars=buf.readUInt16LE(next);
      const rig=buf.toString('utf16le',next+2,next+2+2*chars);
      if(/^rigidmodels\\naval\\.+\.rigging$/i.test(rig))positions.push({key,pos});
    }
  }
  positions.sort((a,b)=>a.pos-b.pos);
  assert.equal(positions.length,keys.size);
  assert.equal(new Set(positions.map(p=>p.key)).size,keys.size);
  assert.equal(positions[0].pos,5);
  const models=new Map();
  for(const [i,{pos,key}] of positions.entries()){
    const section=buf.subarray(pos,positions[i+1]?.pos);
    let at=Math.min(...markers.map(b=>section.indexOf(b)).filter(p=>p>=4));
    assert(Number.isSafeInteger(at));
    const n=section.readUInt32LE(at-4);
    assert(n>0&&n<=200);
    const guns=[];
    for(let j=0;j<n;j++){
      const marker=markers.find(b=>section.subarray(at,at+b.length).equals(b));
      assert(marker,'Unknown station in '+key);
      at+=marker.length;
      const id=section.readUInt32LE(at),deck=section.readUInt32LE(at+4);
      const xyz=Array.from({length:6},(_,k)=>section.readFloatLE(at+8+k*4));
      assert(deck<5&&xyz.every(c=>Number.isFinite(c)&&Math.abs(c)<150));
      const [x,y,z,tx,ty,tz]=xyz;
      if(marker===markers[0])guns.push({id,deck,x,y,z,tx,ty,tz});
      at+=32;
    }
    assert(markers.every(b=>section.indexOf(b,at)===-1));
    models.set(key,guns);
  }
  return models;
}
function classify(name){
  if(name.endsWith('_improved_grape'))return 'improved';
  if(name.endsWith('_grape'))return 'grape';
  if(name.endsWith('_rifled'))return 'rifled';
  if(/_shot(_lr)?$/.test(name))return 'round';
  if(/_chain(_lr)?$/.test(name))return 'chain';
  throw Error('Unrecognized naval ammunition '+name);
}
function caliber(name){
  const m=/^naval_(?:carronade_)?([0-9]+)_/.exec(name);
  assert(m,'No labelled gun weight for '+name);
  return +m[1];
}
function gunMap(types,links,shots){
  const ammo={};
  for(const {row:[gun,projectile]} of links){
    if(!/^naval_(carronade_)?\d+_pounder(_lr)?$/.test(gun))continue;
    unique(types,gun);
    const p=unique(shots,projectile).row;
    const mode=classify(p[0]);
    assert(p[11]>0&&p[8]>0&&p[23]>0);
    const group=ammo[gun]??={weight:caliber(gun)};
    const spec={name:projectile,range:p[11],reload:p[23],count:p[8]};
    (group[mode]??=[]).push(spec);
  }
  for(const g of Object.values(ammo)){
    for(const k of ['round','chain','grape'])assert.equal(g[k]?.length,1);
    if(g.improved)assert.equal(g.improved.length,1);
  }
  return ammo;
}
function vessel(row,guns,ammo){
  const [key]=row;
  const sides=[1,-1].map(sign=>guns.filter(g=>Math.sign(g.x)===sign).map(g=>({
    gun:row[7+g.deck],deck:g.deck,x:g.x,y:g.y,z:g.z,id:g.id
  })).filter(g=>g.gun).sort((a,b)=>b.deck-a.deck||a.z-b.z));
  const groups=side=>side.map(g=>g.deck+'/'+g.gun).sort();
  assert.deepEqual(groups(sides[0]),groups(sides[1]),key);
  for(const p of sides.flat())assert(Object.hasOwn(ammo,p.gun),key+' has unknown gun '+p.gun);
  const ports=sides[0];
  return {key,model:row[12],empty:guns.length-ports.length*2,ports};
}
function installed(){
  const main=entries('main'),patch=entries('patch'),patch2=entries('patch2');
  const types=parse('gun_types',main);
  const shots=parse('projectiles',db),naval=parse('unit_stats_naval',db);
  const links=parse('gun_type_to_projectiles',patch2);
  const prior=parse('gun_type_to_projectiles',patch);
  const ammo=gunMap(types,links,shots);
  assert.equal(naval.length,132);
  assert.equal(new Set(naval.map(s=>s.row[0])).size,naval.length);
  const parts=patch.filter(e=>e.name.startsWith('db\\models_naval_tables\\'));
  assert.equal(parts.length,1);
  const models=modelGuns(parts[0].data,new Set(naval.map(s=>s.row[12])));
  assert.equal(models.size,39);
  const fleet=naval.map(({row})=>vessel(row,models.get(row[12]),ammo));
  const changes=[];
  for(const {row:[gun,name]} of links){
    if(!ammo[gun]||classify(name)!=='rifled'||caliber(gun)===caliber(name))continue;
    const affected=fleet.filter(f=>f.ports.some(p=>p.gun===gun));
    changes.push({gun,name,records:affected.length,prior:prior.some(r=>r.row[0]===gun&&r.row[1]===name)});
  }
  const regular='naval_12_pounder_grape';
  const lineage=[main,patch,patch2,patch5,db].map(parts=>unique(parse('projectiles',parts),regular).row[11]);
  assert.deepEqual(lineage,[150,150,150,150,150]);
  const lookup=name=>Object.values(ammo).filter(g=>g.grape[0].name===name);
  assert.equal(lookup(regular).length,2);
  const overlap=fleet.filter(s=>s.ports.some(p=>ammo[p.gun].grape[0].name===regular));
  const summary={core:expected,records:fleet.length,models:models.size,armed:fleet.filter(s=>s.ports.length).length,
    overlap:overlap.length,ports:overlap.flatMap(s=>s.ports).filter(p=>ammo[p.gun].grape[0].name===regular).length,
    lineage,changes};
  // Keep reference rows for byte-preserving local variants only.
  return {summary,fleet,ammo,source:{types,shots,links,naval,prior,models,db,patch,patch2,main,patch5}};
}
module.exports={installed,parse,table,modelGuns,vessel,caliber,classify,gunMap};
