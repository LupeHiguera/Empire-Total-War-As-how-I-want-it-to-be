'use strict';
// Fast, read-only check for the shared desk. No game, Steam, browser, pack
// build, driver, launch receipt, installed file or live profile is modified.
const path=require('node:path'),assert=require('node:assert/strict');
const {local,game}=require('../company/local.cjs');
const {readStable}=require('../replays/reader.cjs');
const {digest}=require('../../coordination/variant.cjs');
const {formations}=require('./plan.cjs');
const compat=require('./compat/read.cjs');
function verifyKit(){
  const bundle=compat.load(),report=compat.verify(bundle,compat.installed());
  assert(report.sessionMatch,'Unreviewed showcase revision');
  const {files,revision}=bundle;
  require('./tables.cjs').verify(files);
  require('./native-dress.cjs').verifyNative(files,game);
  require('./attack.cjs').verifyAttack(files);
  const audit=require('./check-faces.cjs').audit();
  assert.equal(audit.revision,revision);
  assert.equal(audit.results.length,8);
  for(const row of audit.results)assert.equal(row.changed.head+row.changed.hands,0,row.role);
  return {files,revision};
}
const ids=['rank','corporal','pike','gren','captain','lieutenant','ensign','fife','drum'];
function gallery({files,revision},read){
  const html=read('index.html').toString('utf8');
  const section=html.match(/<script type="application\/json" id="data">([^<]+)<\/script>/);
  assert(section,'Missing exhibition data');
  const data=JSON.parse(section[1]);
  assert.equal(data.revision,revision,'Rebuild the gallery before opening it');
  assert.deepEqual(data.formations,formations);
  assert.deepEqual(data.roles.map(k=>k.id),ids);
  assert.equal(data.steps,24);
  const load=k=>{
    const report=JSON.parse(read(k));
    assert.equal(report.revision,revision,'Rebuild '+k);
    return report;
  };
  const match=(k,hash)=>assert.equal(digest(read(k)),hash,k);
  const proof=load('studio/proof.json'),turn=load('studio/turn.json');
  assert.equal(turn.steps,24);
  assert.deepEqual(proof.roles.map(r=>r.role),ids);
  assert.deepEqual(turn.rows.map(r=>r.id),ids);
  for(const [i,id] of ids.entries()){
    for(const view of ['front','quarter','back','detail'])match('studio/'+id+'-'+view+'.webp',proof.roles[i].views[view]);
    const {kit,spins}=turn.rows[i];
    assert.equal(spins.length,24);
    match('studio/'+id+'-kit.webp',kit.sha);
    for(const [n,hash] of spins.entries())match('studio/'+id+'-spin-'+String(n).padStart(2,'0')+'.webp',hash);
  }
  const field=load('studio/field.json');
  for(const ext of ['webp','png'])match('studio/field.'+ext,field[ext]);
  match('motion/index.html',load('motion/report.json').page);
  const coat=load('grenadiers/report.json'),throwing=load('grenadier-motion/report.json');
  for(const target of ['grenadiers','grenadier-motion','wing'])assert(html.includes('href="'+target+'/index.html"'),target);
  assert.equal(coat.inPack,false);
  assert.equal(throwing.studyInPack,false);
  assert.equal(throwing.defaultCoat,'A');
  assert.deepEqual(coat.materials,require('./grenadiers/coat.cjs').fitCoat(files).report);
  assert.deepEqual(throwing.materials,coat.materials);
  const wing=load('wing/report.json');
  assert.equal(wing.studyInPack,false);
  assert.deepEqual(wing.materials,coat.materials);
  assert.deepEqual(wing.source,throwing.textures);
  assert.deepEqual(wing.study,throwing.studyTextures);
  for(const k of ['model','pack','kit'])assert.deepEqual(wing[k],throwing[k]);
  assert.deepEqual(wing.dims,{men:48,rows:3,columns:16,dx:Math.fround(.85),dz:2});
  assert.equal(wing.seats.length,48);
  assert.equal(wing.evidence.length,12);
  for(const [i,s] of wing.seats.entries()){
    assert.equal(s.r,Math.floor(i/16));assert.equal(s.c,i%16);
    assert.equal(s.x,(s.c-7.5)*wing.dims.dx);assert.equal(s.z,2-2*s.r);
    assert(wing.evidence[s.frame]?.grip>0);
  }
  match('wing/index.html',wing.page);
  for(const [i,channel] of ['diffuse','normal','gloss_map'].entries()){
    const source=digest(files.get(require('./wardrobe.cjs').texture('gren',channel)));
    assert.equal(throwing.textures[i],source);
    assert.equal(throwing.studyTextures[i],coat.materials[channel]?.study||source);
  }
  assert.deepEqual([throwing.evidence.anim.frames,throwing.evidence.patch.frames],[109,133]);
  assert.deepEqual([throwing.evidence.anim.cue,throwing.evidence.patch.cue],[3.12,3.5]);
  match('grenadier-motion/index.html',throwing.page);
  match('grenadiers/index.html',coat.page);
  match('grenadiers/comparison.png',coat.cover);
  match('grenadiers/caps.png',coat.caps);
  assert.equal(Object.keys(coat.files).length,24);
  for(const pattern of [1,2])for(const view of ['dress','side','detail','full','collar','back'])for(const id of ['a','b']){
    const name='coat'+pattern+'-'+view+'-'+id+'.webp';
    match('grenadiers/'+name,coat.files[name]);
  }
  match('livery/distance.png',load('livery/distance.json').cover);
  const face=load('paint/plates.json');assert.equal(face.matched,16);
  assert.equal(Object.keys(face.sha256).length,96);
  for(const [file,hash] of Object.entries(face.sha256)){
    assert(/^plate-[1-4]-[1-4]-(stock|plain|braid)-(front|profile)\.webp$/.test(file));
    match('paint/'+file,hash);
  }
  const clips=new Set(),audioKeys=new Set();
  for(const {src,keys} of data.sound.flatMap(row=>row.clips)){
    assert(/^audio\/[0-9a-f]{64}\.(?:mp3|wav)$/.test(src));
    const hash=src.slice(6,70);
    match(src,hash);
    assert(keys.length>0);
    for(const key of keys){
      assert(/^(?:sw|sfx\\weapons)\\/.test(key));
      assert.equal(digest(files.get(key)),hash,key);
      audioKeys.add(key);
    }
    clips.add(src);
  }
  assert.equal(clips.size,141);assert.equal(audioKeys.size,163);
  for(const {year,cards} of formations)for(const {id,slot} of cards.map((c,i)=>({id:c.id,slot:i+1}))){
    const file='studio/card-'+year+'-'+slot+'.png';
    assert.equal(data.plates[id].path,file);
    match(file,data.plates[id].sha);
  }
  const fit=load('livery/fit-audit.json').summary;
  assert.equal(fit.fits,4528);
  assert.equal(fit.scope,'Every stored frame, all body parts and self crossings');
  for(const k of ['flipped','collapsed','hat','teeth','head','self'])assert.equal(fit[k],0);
  load('../melee/fitted/report.json');load('../melee/parade/measurements.json');
  return revision;
}
function read(relative){
  const dest=path.join(local,'showcase',relative),diff=path.relative(local,dest);
  assert(diff&&!diff.startsWith('..')&&!path.isAbsolute(diff));
  return readStable(dest,12*1024*1024);
}
function check(){
  const bundle=verifyKit();
  const revision=gallery(bundle,read);
  console.log(revision,'• two signed local setups, 12 order cards, 9 roles, 96 face plates, 24 coat views, 6 cap views, 48 wing positions, 242 grenade poses, 216 rotations and 141 recordings match. Offline only.');
}
module.exports={check,verifyKit,gallery,read};
if(require.main===module)check();
