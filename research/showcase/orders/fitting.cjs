'use strict';
// One independent coat comparison. The wardrobe remains on the original
// rig and heads. Neither the uniform gallery nor the signed kit is changed.
const assert=require('node:assert/strict');
const {pack,unpack,diff,digest}=require('../../../coordination/variant.cjs');
const {save}=require('../../company/local.cjs');
const {texture}=require('../wardrobe.cjs');
const {measure}=require('../grenadiers/check-hem.cjs');
const {exhibition,records,sourceSHA}=require('./roster.cjs');
const api=require('../../../build.cjs');

const fingerprint='cc91bb112c26c46300e0370b57a4111b52872dfc7dd9c13f1dbae38b5ae15eac';
function trace(files){
  const list=[...files].filter(([k])=>k.startsWith('db\\')).map(([name,data])=>({name,data}));
  const rows=(n,sig)=>api.fragments(n,list,sig).map(o=>o.row);
  const people=rows('battle_personalities','sssss'),bodies=rows('warscape_animated','sss');
  const levels=rows('warscape_animated_lod','ssfs');
  const owns=bodies.filter(r=>r[1].toLowerCase().replaceAll('/','\\')+'_diffuse.dds'===texture('gren','diffuse'));
  assert.equal(owns.length,1);
  const key=owns[0][0];
  assert.equal(people.length,5);assert(people.every(r=>r[1]!==key));
  const links=levels.filter(l=>l[3]===key);
  assert.deepEqual(links.map(l=>l[1]),[1,2,3,4].map(j=>'unitmodels/euro_grenadiers_lod'+j+'.variant_weighted_mesh'));
  assert(links.every(r=>!files.has(r[1].replaceAll('/','\\'))));
  const land=records(files).filter(o=>o.row[7]===key);
  assert.deepEqual(land.map(r=>r.row[0]),[1,3,4,6].map(n=>'svea_u1775_'+n));
  assert(land.every(o=>o.row[1]===48&&o.row[52]===0));
  return {wings:land.length,men:land.reduce((sum,r)=>sum+r.row[1],0),otherOutfits:bodies.length-1};
}
function fitting(kit,write=false){
  const {report:hem,study}=measure(kit);
  if(!kit)return {hem,coat:null};
  const {bytes,files}=kit;
  assert.equal(digest(bytes),sourceSHA);
  const keys=['diffuse','gloss_map'].map(k=>texture('gren',k));
  const before=trace(files);
  const copy=pack(study.maps);
  assert.equal(digest(copy),fingerprint);
  assert.deepEqual(diff(bytes,copy),{added:[],changed:keys,removed:[]});
  const after=unpack(copy);
  assert.deepEqual(trace(after),before);
  for(const k of keys)after.set(k,files.get(k));
  assert(pack(after).equals(bytes));
  const coat={sha:fingerprint,size:copy.length,kept:files.size-keys.length,
    surfaces:keys.length,...before};
  if(write){
    // Also run the wider UV footprint checks, including non-torso pieces
    // and small texture levels, before producing the private candidate.
    const checked=require('../grenadiers/check.cjs').audit();
    assert.deepEqual(checked.hemPercent,[73.4,76.4]);
    assert.equal(checked.mirroredChestHits,64);assert.equal(checked.mirroredCollarHits,112);
    const filename='coordination/orders/trials/coat-'+coat.sha.slice(0,16)+'.candidate';
    const file=save(filename,copy,{immutable:true});
    const second=require('../../naval/pack.cjs');
    const checkedFiles=second.unpack(file);
    assert.equal(checkedFiles.size,files.size);
    for(const [k,b] of study.maps)assert(checkedFiles.get(k).equals(b));
    assert(second.pack(checkedFiles).equals(copy));
  }
  return {hem,coat};
}
if(require.main===module){
  const kit=exhibition();
  assert(kit,'The approved exhibition is required to save this colour study');
  const {hem,coat}=fitting(kit,true);
  console.log(coat,hem.results,hem.validation);
}
module.exports={fitting};
