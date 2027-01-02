'use strict';
// Read the fitted model family in memory. No profile lookup, pack writer or launcher.
const fs=require('node:fs'),assert=require('node:assert/strict');
const api=require('../../../build.cjs');
const {game}=require('../../company/local.cjs');
const {catalog}=require('../../animation/audit.cjs');
const {header}=require('../../animation/clips.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const {parse}=require('../../showcase/native-dress.cjs');
const {pose}=require('../../showcase/rig.cjs');
const {body,equipment,attachment,rigid}=require('../fitted/fit.cjs');
const {rotate}=require('../motion.cjs');
const {at}=require('../thrust/measure.cjs');
const {takes}=require('../footwork/check.cjs');
const src=require('../build.cjs');

const revision=[
  'e2615907a6869db713e556c25bc7afc5d06ec61c97f8c30b5de631d0d288ea4a',
  '4d2c33557047fa4b082b42ed861a95ac49903c452f3b1e07d49a2a5ee1facaa1',
  '1887e18e3b696be20afec6aa73aae50e9c8cda28635d496785cfc6226961f588',
  '1424dce645f19291bddfa62d37d5cc00290671829530c34dd4f2c4a5ee507506'
];
const reference='animations\\reference\\tpose.anim';
const throwKey='animations\\men\\musket\\mus_grenadier\\mus_grenadier.anim';
const throwDigests={
  anim:'b929986102d76ab44dba425a2362f9c2a5881f36ad009ae916f99d26ae7edcf6',
  patch:'9143a5a974c3bb0778d31d60df09b4e5f479b04172898f82902018f111b32ee7'
};
// These movement and loading clips have the same 41 joints and hierarchy.
// Keep their limits separate from the attack and throw comparisons.
const drills={
  stand:['mus_stand_irregular',35,'104924c065aa543d166f410bcd78ae2cc3fcea13377b06c1404c0f72d2f34a4e'],
  march_363cm:['mus_march',23,'2d8b0578b095b1eb1af80c04ac4f52176b0f048ce2f024d18db5ee97a468792e'],
  run_543:['mus_irregular_locomotion',13,'6b5dd7f678627dd553bd2897c10bc93a8e28ba98f3aa0429e825773d114bf97c'],
  charge_651cm:['mus_charge',9,'2d561f692eb4d20a73228cbad76ffee6a7ff29e47e3edfbce569a906193c1e05'],
  hguard:['mus_high_guard',55,'d4579383ced87422a017f313bc066946f58e2deb3fedeec4c4f1f959e34f60aa'],
  hguard_to_mpoise:['mus_poised',17,'a9777848d870eba6524c8999dcc70dc9dd29d49d399ee4d3d83a6a584ca1248c'],
  mpoise:['mus_poised',21,'d94d4ca9b921f846c222d4cfef6099b9d6397ce9e1d07fb06e15d5d4f659fb24'],
  fire_med:['mus_poised',21,'8c57581ad47cc0ff0aba8b5343047bad0251b6eed2db6f5e115607eb0d684a21'],
  hguard_to_gkneel:['mus_kneel',21,'456195e1f26a3e842e7d94e331eecb5656db0070ce224f260d87530b3cb73679'],
  kneel_mpoise:['mus_kneel',27,'b40a5b86da53ffc92013ae89d8f44ce7c1dc514bbbf00197c4013f203b71b21c'],
  kneel_fire_mid:['mus_kneel',33,'d4cef6a396d76322eb2bc4375fd39bb579966bcf933b95a11b4b5400dd9d4aaa'],
  hg_to_reload_01:['mus_poised',99,'6c2656006753081bc84ac1551e01a73c1567f0928a618d60feaa218a7f5191ff'],
  reload_01:['mus_poised',29,'127abebb77a3da9a44c5e3661a1104e31da94e41ffe106747dce96cf9ea4aa6f'],
  reload_to_hg:['mus_poised',23,'1184f084a6e9af1331fb9822b286be919218b61529a8605f4536482e368e4eed'],
  gkneel_to_kreload_01:['mus_kneel',291,'6986f2a93aeffe2ffbc42d415105821464a75118542e16c4a6d008c2b931bc73'],
  kreload:['mus_kneel',23,'ae24769a0f4f6d3b66638a210aab48a635040e359c4e214fc2ccdab817f17e6a'],
  kreload_to_gkneel:['mus_kneel',65,'3a532f1bc9e9999d0a50df363e8049f3ef932db741e2db1f3df73d5a656913bb']
};
const drillKey=(name,folder)=>'animations\\men\\musket\\'+folder+'\\mus_'+name+'.anim';
const names=['crossbelt01','body01','body02'].map(k=>'Euro_Grenadiers_'+k);
const axes=[[1,0,0],[0,1,0],[0,0,1]];

// Inclusive triangle ranges for the other diagonal, sewn into each body mesh.
// Each list was traced as connected components in the bind pose. Everything
// outside these ranges, including the waist and skirts, counts as clothing.
const diagonals=[
  [[[144,152],[153,165],[186,189]],[[403,417],[418,430]]],
  [[[62,68],[84,93],[94,95]],[[82,91],[72,81]]],
  [[[172,177],[162,171],[178,179]],[[20,27],[10,19]]],
  [[[16,19],[8,15],[20,21]],[[14,19],[8,13]]]
];
function label(level,coat,k){
  const group=diagonals[level-1][coat].findIndex(([a,b])=>k>=a&&k<=b);
  return group<0?'coat':group===1?'rear':'front';
}
function components(raw,level){
  const table=parse(raw).parts;
  const use=[...table.keys()].filter(k=>!/^head/i.test(k)||k===(level===4?'Head01':'Head03'))
    .filter(k=>!/_hat/i.test(k)||k.endsWith('hat01'));
  const all=body(raw,use),pick=key=>all.find(p=>p.name===key);
  const [belt,a,b]=names.map(pick);
  const find=(tag,n)=>all.find(v=>v.name.endsWith(tag+'0'+n));
  const coats=[a,b],head=all.find(p=>/^head/i.test(p.name)),hat=find('hat',1);
  const hands=all.find(p=>/hands/i.test(p.name));
  const outfits=[1,2].map(n=>[find('arms',n),find('cuffs',n),find('legs',n),hands,hat,head]);
  assert.equal(new Set([belt,a,b,...outfits.flat()]).size,12);
  assert.equal(all.length,12);
  for(const part of all)assert(part.vertices.every(v=>v.weights.length===1||v.weights.length===2));
  return {raw,level,belt,coats,outfits,head:head.name};
}
function position(vertex,rig){
  let x=0,y=0,z=0;
  for(const {id,p,w} of vertex.weights){
    const {o,axes:[a,b,c]}=rig[id];
    x+=w*(o[0]+p[0]*a[0]+p[1]*b[0]+p[2]*c[0]);
    y+=w*(o[1]+p[0]*a[1]+p[1]*b[1]+p[2]*c[1]);
    z+=w*(o[2]+p[0]*a[2]+p[1]*b[2]+p[2]*c[2]);
  }
  return [x,y,z];
}
function sample(clip,ms){
  const {p,q}=at(clip,ms);
  return p.map((o,i)=>({o,axes:axes.map(v=>rotate(q[i],v))}));
}
// Treat each installed throw as its own test, without assuming pack priority.
// Match the existing local viewer's position and rotation channels.
function recorded(bytes,expected,length,rig){
  assert.equal(digest(bytes),expected);
  const {hz,frames,bones,p,stride}=header(bytes);
  assert.deepEqual(bones,rig);
  assert.deepEqual([hz,frames,stride],[20,length,1640]);
  const values=Array.from({length:frames},(_,i)=>bones.map((_,j)=>
    Array.from({length:7},(_,k)=>bytes.readFloatLE(p+i*stride+40*j+4*k))));
  return {fps:hz,frames:values,rig};
}
function load(){
  const handles=[];
  try{
    const base=src.source(handles);
    const {a,d,e}=takes(base);
    const {stock}=require('../footwork/events.cjs').audit(game,base,handles);
    const files=revision.map((_,j)=>'unitmodels\\euro_grenadiers_lod'+(j+1)+'.variant_weighted_mesh');
    const keys=new Set([...files,reference,throwKey]);
    for(const [name,[dir]] of Object.entries(drills))keys.add(drillKey(name,dir));
    const rows=catalog(api,game,['models','anim','patch','patch2','patch3','patch4','patch5',...src.mods],
      handles,k=>keys.has(k));
    function get(key,packs){
      const found=rows.filter(r=>r.key===key);
      assert.deepEqual(found.map(r=>r.pack),packs,'Review the installed model or motion sources');
      return found.map(r=>r.read());
    }
    const [tpose]=get(reference,['anim']);
    assert.equal(digest(tpose),'0a22e92eaf3a6a49b3df79f29ae982e3a19e3598d4fd5a0a7f1b21b1c402dc29');
    const bind=pose(tpose);
    const levels=files.map((f,i)=>{
      const [bytes]=get(f,['models']);
      assert.equal(digest(bytes),revision[i],'Inspect the new crossbelt topology before fitting');
      return components(bytes,i+1);
    });
    const [first,last]=get(throwKey,['anim','patch']);
    const clips={stock,A:a.clip,D:d.clip,E:e.clip,
      anim:recorded(first,throwDigests.anim,109,stock.rig),patch:recorded(last,throwDigests.patch,133,stock.rig)};
    const hashes={stock:'389cf49f9d14dd5823e9b75ba94097ac01338dcab8e954e7189d571e21d90b4b',
      A:a.receipt.motion,D:d.receipt.motion,E:e.receipt.motion,...throwDigests};
    const movements={};
    for(const [name,[dir,count,sha]] of Object.entries(drills)){
      const [bytes]=get(drillKey(name,dir),['anim']);
      movements[name]=recorded(bytes,sha,count,stock.rig);
      hashes[name]=sha;
    }
    const kit=equipment(game);
    const keysGear=[...Array.from({length:6},(_,k)=>'euro_musket0'+(k+1)),'gen_plug_bayonet01','gen_handgrenade01'];
    const weapons=keysGear.map(k=>attachment(kit.get(rigid),'rigid_equip_'+k));
    assert.deepEqual(weapons.map(p=>p.bone),[1,1,1,1,1,1,1,3]);
    return {bind,levels,clips,movements,hashes,kit,weapons};
  }finally{for(const fd of handles)fs.closeSync(fd);}
}
module.exports={load,sample,position,components,label,revision,names,diagonals};
