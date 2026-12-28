// Read-only comparison of completed local experiments, not installed load priority.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {hash,entries,fragments,land,unique,expected}=require('../../build.cjs');
const archive=require('../../coordination/variant.cjs');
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
const report={scope:'Local comparisons only. A missing conflict is not clearance to stack tests.',experiments,collisions};
fs.writeFileSync(path.join(response,'conflicts.json'),JSON.stringify(report,null,2)+'\n');
console.log(experiments.length+' experiments • '+collisions.length+' conflicting pairs, including '+differentPaths.length+
  ' with different file paths but the same database key. Use one trial at a time.');
