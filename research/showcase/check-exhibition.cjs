'use strict';
// Challenge the actual on-disk links in memory without ever writing a bad kit.
const assert=require('node:assert/strict'),path=require('node:path');
const {verifyKit,gallery,read}=require('./verify-exhibition.cjs');
const {audit}=require('./identity/audit.cjs');
const {local}=require('../company/local.cjs');
const {file}=require('./plan.cjs');
const {digest}=require('../../coordination/variant.cjs');
function check(){
  const kit=verifyKit(),{revision}=kit;
  const identity=audit(path.join(local,'coordination/showcase',revision,file));
  assert.equal(identity.totals.bilinear+identity.totals.roundedUV,0);
  assert.equal(identity.rows.flatMap(r=>r.parts).length,28);
  assert.equal(identity.rows.flatMap(r=>r.parts).reduce((n,p)=>n+p.faces.length,0),109);
  const cache=new Map();
  const fetch=k=>{
    if(!cache.has(k))cache.set(k,read(k));
    return cache.get(k);
  };
  assert.equal(gallery(kit,fetch),revision);
  let rejected=0;
  function corrupt(file,change){
    const src=cache.get(file);assert(src,file);
    const forged=change(src);
    assert.notEqual(digest(forged),digest(src));
    let encountered=false;
    assert.throws(()=>gallery(kit,k=>{
      if(k!==file)return fetch(k);
      encountered=true;
      return forged;
    }),{name:'AssertionError'});
    assert(encountered,file);rejected++;
  }
  const alter=fn=>b=>{const obj=JSON.parse(b);fn(obj);return Buffer.from(JSON.stringify(obj))};
  const changed=b=>{const copy=Buffer.from(b);copy[copy.length>>1]^=1;return copy};
  corrupt('grenadiers/report.json',alter(r=>r.inPack=true));
  corrupt('grenadiers/coat2-detail-b.webp',changed);
  corrupt('grenadiers/caps.png',changed);
  corrupt('grenadiers/coat1-collar-b.webp',changed);
  corrupt('grenadier-motion/report.json',alter(r=>r.studyTextures[2]=r.textures[2]));
  corrupt('grenadier-motion/report.json',alter(r=>r.defaultCoat='B'));
  corrupt('grenadier-motion/index.html',changed);
  corrupt('wing/index.html',changed);
  corrupt('wing/report.json',alter(r=>r.seats[33].z=0));
  corrupt('wing/report.json',alter(r=>r.study[0]=r.source[0]));
  corrupt('studio/turn.json',alter(r=>r.revision='0000000000000000'));
  corrupt('studio/card-1775-1.png',changed);
  corrupt('livery/fit-audit.json',alter(r=>r.summary.head=1));
  corrupt([...cache.keys()].find(k=>k.startsWith('audio/')),changed);
  assert.equal(gallery(kit,read),revision);
  console.log(revision,'•',identity.checkedArchives,'archives and',identity.dbFragments,'database fragments.',
    identity.totals,rejected,'mismatched gallery inputs rejected. Originals verified again.');
}
module.exports={check};
if(require.main===module)check();
