// Read-only comparison of completed local experiments, not installed load priority.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {hash,entries,fragments,land,unique,expected}=require('../../build.cjs');
const archive=require('../../coordination/variant.cjs');
const {readStable}=require('../replays/reader.cjs');
const local=path.resolve(__dirname,'../../local');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const experiments=[];
function inspect(dir,kind,item){
  const file=item.file||item.name;
  assert.match(file,/^[a-zA-Z0-9_]+\.pack$/);
  const full=path.join(dir,file);
  const base=path.basename(file,'.pack');
  assert.equal(hash(fs.readFileSync(full)),item.sha256,file+' differs from its manifest');
  const paths=entries(base,dir,true).map(e=>e.name.toLowerCase());
  assert.equal(new Set(paths).size,paths.length);
  const rows=fragments('unit_stats_land',entries(base,dir)).map(({row})=>{
    const original=unique(land,row[0]).row;
    const fields=original.flatMap((x,i)=>x===row[i]?[]:[i]);
    assert.deepEqual(fields,[kind==='movement'?(item.key?53:item.training?41:item.spacing?44:8):9]);
    if(item.spacing)assert.equal(row[44],Math.fround(1.10));
    if(kind==='casualty')assert.equal(row[9],'svea_casualty_02');
    if(kind==='motion')assert.equal(row[9],'svea_ost_motion');
    return row[0];
  });
  if(kind==='casualty')assert.deepEqual(rows.slice().sort(),['Osterbottens','euro_militia_infantry']);
  else assert.deepEqual(rows,[item.key||'Osterbottens']);
  experiments.push({file,kind,paths,rows});
}
const response=path.join(local,'responsiveness'),motion=path.join(local,'animation/line-transitions');
if(!fs.existsSync(path.join(response,'manifest.json'))){
  assert(!fs.existsSync(response)||fs.readdirSync(response).length===0,'Inspect an incomplete local response build first.');
  require('./build.cjs').build();
}
const movement=read(path.join(response,'manifest.json')),poses=read(path.join(motion,'manifest.json'));
assert.equal(movement.core,expected);
assert.equal(poses.core,expected);
assert.equal(movement.packs.length,19,'Rebuild the local alternatives with node research/responsiveness/build.cjs');
assert.equal(movement.packs.filter(p=>p.spacing).length,1);
assert.deepEqual(poses.trials.map(t=>t.file).sort(),
  ['Control','Charge','Walk','FireBlend','ReloadBlend','KneelLong','KneelShort','MatchedLong','MatchedShort']
    .map(mode=>'Svea_OsterMotion_'+mode+'_TEST.pack').sort());
for(const item of movement.packs)inspect(response,'movement',item);
for(const item of poses.trials)inspect(motion,'motion',item);
const casualty=path.join(local,'animation/casualties');
if(fs.existsSync(path.join(casualty,'validation.json'))){
  const {coverage,paired}=read(path.join(casualty,'validation.json'));
  assert.equal(coverage.coreHash,expected);
  assert.equal(paired.slots,102);
  assert.deepEqual(paired.manifests.map(m=>m.name).sort(),
    ['Svea_CasualtyPair_Control_TEST.pack','Svea_CasualtyPair_Trial_TEST.pack']);
  assert.deepEqual(paired.manifests.map(m=>m.changes).sort(),[0,9]);
  for(const item of paired.manifests)inspect(casualty,'casualty',item);
}
// Control rows also compete with edits. Keep distinct database tables apart
// even if an unrelated identifier happens to use the same text.
const morale=require('../morale/build.cjs');
const manifest=path.join(local,'morale/manifest.json');
const trials=fs.existsSync(manifest)?read(manifest):morale.build();
assert.equal(trials.core,expected);
assert.match(trials.version,/^[a-f0-9]{16}$/);
assert.equal(trials.version,hash(Buffer.from(JSON.stringify(trials.packs))).slice(0,16));
const planned=morale.recipes();
assert.equal(trials.packs.length,planned.length);
for(const [n,item] of trials.packs.entries()){
  const {file,sha256,internal,...recipe}=item;
  assert.deepEqual(recipe,planned[n]);
  assert.equal(file,'Svea_Morale_'+recipe.name+'_'+recipe.suffix+'_TEST.pack');
  const bytes=archive.read(path.join(local,'morale',trials.version,file));
  assert.equal(hash(bytes),sha256);
  assert.equal(morale.verify(bytes,recipe),internal);
  const keys=recipe.entries.map(r=>recipe.table==='unit_stats_land'?r.key:recipe.table+'/'+r.key);
  experiments.push({file,kind:'morale/'+recipe.name,paths:[internal.toLowerCase()],rows:keys});
}
// Private cards leave the original key alone. A second pack can change that
// control or its opponent even when the two packs never write the same key.
// Record this separately from direct path and database key conflicts.
function privateCards(kind,plan,session,added,field){
  const dir=path.join(local,'coordination',kind),manifestFile=path.join(dir,'manifest.json');
  if(!fs.existsSync(manifestFile))return;
  assert(fs.lstatSync(dir).isDirectory()&&path.relative(dir,fs.realpathSync(dir))==='');
  const kit=JSON.parse(readStable(manifestFile,8192).toString('utf8'));
  const revision=session.verifyList(kit.items);
  assert.equal(kit.revision,revision);
  const source=path.join(dir,revision);
  assert(fs.lstatSync(source).isDirectory()&&path.relative(source,fs.realpathSync(source))==='');
  const first=kit.items[0],file=plan.file;
  assert.equal(first.target,file);assert.equal(first.local,file);
  const bytes=readStable(path.join(source,file),first.size);
  assert.equal(hash(bytes),first.sha256);
  const files=archive.unpack(bytes);
  const paths=[...files.keys()].map(k=>k.toLowerCase());
  assert.equal(new Set(paths).size,paths.length);
  const base=unique(land,'Osterbottens').row;
  const rows=fragments('unit_stats_land',[...files].map(([name,data])=>({name,data}))).map(({row})=>{
    assert.deepEqual(base.flatMap((x,i)=>x===row[i]?[]:[i]),[0,field]);
    return row[0];
  });
  assert.deepEqual(rows,added);
  const roster=(plan.lineups||plan.presets).flatMap(p=>p.setup.sides.flatMap(s=>s.units.map(u=>u.id)));
  const references=[...new Set(roster.filter(key=>!rows.includes(key)))];
  assert(references.includes('Osterbottens')&&references.includes('euro_line_infantry_bava'));
  for(const key of references)unique(land,key);
  experiments.push({file,kind:'cards/'+kind,paths,rows,references});
}
const pairPlan=require('../paired/plan.cjs');
privateCards('paired',pairPlan,require('../paired/session.cjs'),[pairPlan.trial],53);
for(const mode of ['movement','reload']){
  const {plan,session}=require('../movement/roster.cjs')(mode);
  privateCards(mode,plan,session,plan.cards.slice(1).map(c=>c.key),9);
}
assert.equal(new Set(experiments.map(e=>e.file)).size,experiments.length);
const collisions=[];
for(const [i,a] of experiments.entries())for(const b of experiments.slice(i+1)){
  const paths=a.paths.filter(k=>b.paths.includes(k));
  const rows=a.rows.filter(k=>b.rows.includes(k));
  if(paths.length||rows.length)collisions.push({a:a.file,b:b.file,paths,rows});
  if(a.kind===b.kind)assert(paths.length,'Unexpectedly distinct variant paths');
  if(a.rows.includes('Osterbottens')&&b.rows.includes('Osterbottens'))assert(rows.length);
}
const differentPaths=collisions.filter(c=>!c.paths.length&&c.rows.length);
assert(differentPaths.length>0,'Expected collisions across separate database paths');
const oster='Svea_Morale_Oster_Control_TEST.pack';
assert(differentPaths.some(c=>c.b===oster&&c.a==='Svea_Response_Volley_sweden.pack'));
assert(!collisions.some(c=>c.b.includes('Morale_Highland_')&&!c.a.includes('Morale_Highland_')));
assert.equal(collisions.filter(c=>c.a.includes('Morale_Facing_')).length,6);
const baselineWriters=[];
for(const kit of experiments.filter(e=>e.references)){
  assert(!collisions.some(p=>p.a===kit.file||p.b===kit.file),'Unexpected direct conflict with a private card');
  for(const other of experiments){
    const rows=kit.references.filter(k=>other.rows.includes(k));
    if(rows.length)baselineWriters.push({kit:kit.file,writer:other.file,rows});
  }
  const matching=baselineWriters.filter(p=>p.kit===kit.file);
  assert(matching.some(p=>p.writer==='Svea_Response_Volley_sweden.pack'));
  assert(matching.some(p=>p.writer===oster));
  assert(matching.every(p=>p.rows.length===1&&p.rows[0]==='Osterbottens'));
  assert.equal(matching.length,experiments.filter(e=>e.rows.includes('Osterbottens')).length);
}
const report={scope:'Local comparisons only. A missing conflict is not clearance to stack tests.',
  note:'Baseline writers include controls that rewrite unchanged rows. They touch an original lineup used by a private kit without writing its private keys. Global effects can also matter.',
  experiments,collisions,baselineWriters};
fs.writeFileSync(path.join(response,'conflicts.json'),JSON.stringify(report,null,2)+'\n');
console.log(experiments.length+' experiments • '+collisions.length+' conflicting pairs, including '+differentPaths.length+
  ' with different file paths but the same database key. '+baselineWriters.length+
  ' separate writes to comparison baselines. Use one trial at a time.');
