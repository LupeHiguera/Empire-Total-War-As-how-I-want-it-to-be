'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const archive=require('../../coordination/variant.cjs');
const {unique,str,u32}=require('../../build.cjs');
const {table,modelGuns,vessel}=require('./catalog.cjs');
const {display,survey}=require('./geometry.cjs');
const naval=path.resolve(__dirname,'../../local/naval');
const ship='gnw_nordstjernan',model='gnw_nord70';
const baseName='Svea_Nordstjernan.pack';
const slot='db\\unit_stats_naval_tables\\000_svea_nord';
const guns='db\\models_naval_tables\\000_svea_nord';
const alias='naval_svea_12_pounder',grape=alias+'_grape';
const old='naval_12_pounder';
const types='gun_types',links='gun_type_to_projectiles',shots='projectiles';
const fragment=t=>'db\\'+t+'_tables\\000_svea_range12';
const extra=[types,links,shots].map(fragment);
const cat=chunks=>Buffer.concat(chunks);
function readBase(data,folder=naval){
  const source=path.join(folder,baseName),receipt=path.join(folder,'nord-check.json');
  if(!fs.existsSync(source)&&!fs.existsSync(receipt))return null;
  const note=JSON.parse(fs.readFileSync(receipt,'utf8'));
  const raw=archive.read(source),digest=archive.digest(raw);
  assert.equal(note.pack,baseName);
  assert.equal(digest,note.sha256,'Recheck current Nordstjernan build');
  const files=archive.unpack(raw);
  assert.deepEqual([...files.keys()],note.files);
  assert.deepEqual([...files.keys()].filter(k=>k.startsWith('db\\')).sort(),
    [slot,guns,...['units','units_to_exclusive_faction_permissions','warscape_naval_lod']
      .map(k=>'db\\'+k+'_tables\\000_svea_nord')].sort());
  for(const name of files.keys()){
    if(name.startsWith('db\\'))continue;
    assert(name==='text\\svea_nord.loc'||name==='rigidmodels\\naval\\gnw_nord70\\ship.rigid_naval_model'||
      /^rigidmodels\\naval\\textures\\gnw70_[a-z0-9_]+\.dds$/.test(name),'Unexpected asset');
  }
  const records=table(files,'unit_stats_naval');
  const names=[ship,ship+'_admiral'];
  for(const t of ['units','unit_stats_naval','units_to_exclusive_faction_permissions']){
    assert.deepEqual(table(files,t).map(r=>r.row[0]).sort(),names);
  }
  for(const r of table(files,'units_to_exclusive_faction_permissions'))assert.deepEqual(r.row.slice(1),['sweden',1]);
  for(const {row} of records)assert.deepEqual(row.slice(4,13),[names[1],null,null,null,
    'naval_9_pounder',old,'naval_24_pounder',null,model]);
  const lod=table(files,'warscape_naval_lod');
  assert.equal(lod.length,1);
  assert.deepEqual(lod[0].row.slice(2),[0,model]);
  const mesh=files.get(lod[0].row[1].toLowerCase());
  assert(mesh);
  const ports=modelGuns(files.get(guns),new Set([model])).get(model);
  assert.equal(ports.length,70);
  assert.equal(new Set(ports.map(p=>p.id)).size,70);
  for(const {x,y,z,tx,ty,tz,deck} of ports){
    assert(Math.sign(x)*(tx-x)>0&&ty===y&&tz===z);
    assert(ports.some(other=>other.x===-x&&other.y===y&&other.z===z&&other.deck===deck));
  }
  const active=vessel(unique(records,ship).row,ports,data.ammo);
  assert.deepEqual([3,2,1].map(d=>active.ports.filter(g=>g.deck===d).length),[13,14,8]);
  const candidate=path.join(folder,'candidate',baseName);
  const candidateMatches=fs.existsSync(candidate)?archive.digest(archive.read(candidate))===digest:null;
  const other=path.join(folder,'GNW_Baltic_TEST.pack');
  let comparison=null;
  if(fs.existsSync(other)){
    const shared=archive.read(other);
    const guide=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json'),'utf8'));
    assert.equal(guide.sha256,archive.digest(shared));
    assert.equal(guide.core,data.summary.core);
    const comparisonRows=table(archive.unpack(shared),'unit_stats_naval');
    for(const name of names)unique(comparisonRows,name);
    const fit=unique(comparisonRows,ship).row;
    const sibling=unique(comparisonRows,ship+'_admiral').row;
    assert.deepEqual(fit.slice(5,13),sibling.slice(5,13));
    const design=guide.ships.find(r=>r.key===ship);
    assert(design&&design.kg>0&&Number.isFinite(design.kg));
    const baseline=vessel(fit,data.source.models.get(fit[12]),data.ammo);
    assert.equal(baseline.ports.reduce((n,p)=>n+data.ammo[p.gun].weight,0),design.gameWeight);
    comparison={baseline,reference:design.kg};
  }
  return {files,digest,active,candidateMatches,comparison,records,ports,mesh};
}
function inspect(base){
  const sweep=survey(display(base.mesh),base.ports);
  const center=sweep.angles.indexOf(0)*(sweep.angles.length+1);
  for(const p of sweep.views){
    assert.equal(p.grid[center],'0','Review a straight-ahead obstruction at '+p.id);
    assert.equal(p.grid.length,sweep.angles.length**2);
  }
  const stations=base.ports.filter(p=>p.x>0).map(g=>{
    const opposite=base.ports.find(p=>p.x===-g.x&&p.y===g.y&&p.z===g.z&&p.deck===g.deck);
    const find=id=>sweep.views.find(t=>t.id===id).grid;
    return {id:g.id,mirror:opposite.id,plus:find(g.id),minus:find(opposite.id)};
  });
  const {views,...geometry}=sweep;
  return {...geometry,stations};
}
// Preserve every byte outside explicitly named fields. Strings are counted UTF-16LE.
function edit(record,columns={}){
  const parts=[],seen=new Set();
  for(const [col,value] of Object.entries(columns)){
    const k=Number(col);
    assert(Number.isInteger(k)&&k>=0&&k<record.row.length&&!seen.has(k));
    assert(Buffer.isBuffer(value));seen.add(k);
  }
  for(let i=0;i<record.row.length;i++)parts.push(columns[i]??
    record.source.data.subarray(record.spans[i],record.spans[i+1]));
  return cat(parts);
}
function simple(rows){return cat([Buffer.of(1),u32(rows.length),...rows]);}
function aim(base,gun){
  const header=base.files.get(slot).subarray(0,base.records[0].start);
  const name=cat([Buffer.of(1),str(gun)]); // optional string, present
  return cat([header,...base.records.map(r=>edit(r,{9:name}))]);
}
function references(source){
  const type=unique(source.types,old),shot=unique(source.shots,old+'_grape');
  const mapping=source.links.filter(r=>r.row[0]===old);
  assert.equal(shot.row[11],150);
  assert.equal(shot.spans[12]-shot.spans[11],4);
  assert.equal(mapping.length,5);
  assert.equal(mapping.filter(m=>m.row[1]===shot.row[0]).length,1);
  for(const {row} of mapping)unique(source.shots,row[1]);
  const newNames=[str(alias),str(grape)];
  for(const key of ['db','main','patch','patch2','patch5']){
    for(const part of source[key]){
      assert(!extra.includes(part.name.toLowerCase()));
      assert(newNames.every(token=>!part.data.includes(token)),'Check private naval identifiers');
    }
  }
  return {type,shot,mapping};
}
function prepare(base,source){
  const {type,shot,mapping}=references(source);
  const map=mapping.map(r=>r.row.with(0,alias).with(1,r.row[1]===shot.row[0]?grape:r.row[1]));
  const overrides=[simple([edit(type,{0:str(alias)})]),simple(map.map(row=>cat(row.map(str))))];
  function variant(mode){
    const mass=mode==='Mass';
    assert(['Control','Range','Mass'].includes(mode));
    const changes=new Map(base.files),gun=mass?'naval_9_pounder':alias;
    changes.set(slot,aim(base,gun));
    const limit=mode==='Range'?170:150;
    if(!mass){
      changes.set(extra[0],overrides[0]);changes.set(extra[1],overrides[1]);
      changes.set(extra[2],simple([edit(shot,{0:str(grape),11:u32(limit)})]));
    }
    const bytes=archive.pack(changes);
    const files=archive.unpack(bytes);
    for(const [key,b] of base.files)if(key!==slot)assert(files.get(key)?.equals(b),'Unexpected change '+key);
    assert.deepEqual([...files.keys()].filter(n=>!base.files.has(n)),mass?[]:extra);
    assert.deepEqual(table(files,'unit_stats_naval').map(x=>x.row),base.records.map(r=>r.row.with(9,gun)));
    if(!mass){
      assert.deepEqual(table(files,types).map(r=>r.row),[type.row.with(0,alias)]);
      assert.deepEqual(table(files,links).map(r=>r.row),map);
      assert.deepEqual(table(files,shots).map(r=>r.row),[shot.row.with(0,grape).with(11,limit)]);
    }
    return {mode,file:'Svea_Sea_'+mode+'_TEST.pack',sha256:archive.digest(bytes),bytes};
  }
  const results=['Control','Range','Mass'].map(variant);
  const [a,b]=results;
  assert.deepEqual(archive.diff(a.bytes,b.bytes),{changed:[extra[2]],added:[],removed:[]});
  assert.equal(a.bytes.length,b.bytes.length);
  let differences=0;
  for(let i=0;i<a.bytes.length;i++)if(a.bytes[i]!==b.bytes[i]){
    differences++;
    assert.equal(a.bytes[i],150);assert.equal(b.bytes[i],170);
  }
  assert.equal(differences,1);
  return results;
}
// Write a new, isolated version under local only when explicitly building.
// A differently named or modified existing output is never replaced.
function verifyLocal(base,results,build=false,root=path.resolve(__dirname,'../../local/broadside')){
  const fingerprint=archive.digest(Buffer.from([base.digest,...results.map(r=>r.sha256)].join('\n')));
  const version=fingerprint.slice(0,16);
  const dir=path.join(root,version);
  const files=results.map(({mode,file,sha256})=>({mode,file,sha256}));
  const manifest=Buffer.from(JSON.stringify({base:base.digest,version,files},null,2)+'\n');
  if(build&&!fs.existsSync(root))fs.mkdirSync(root,{recursive:true});
  if(fs.existsSync(root))assert(fs.lstatSync(root).isDirectory());
  if(build&&!fs.existsSync(dir))fs.mkdirSync(dir);
  if(!fs.existsSync(dir))return {version,files,built:false};
  assert(fs.lstatSync(dir).isDirectory());
  const outputs=[...results,{file:'manifest.json',bytes:manifest}];
  const names=fs.readdirSync(dir);
  assert(names.every(n=>outputs.some(o=>o.file===n)),'Unexpected file in comparison folder');
  for(const {file,bytes} of outputs)if(names.includes(file)){
    assert(archive.read(path.join(dir,file)).equals(bytes),'Preserved changed comparison '+file);
  }
  for(const {file,bytes} of outputs){
    const full=path.join(dir,file);
    if(build&&!names.includes(file))fs.writeFileSync(full,bytes,{flag:'wx'});
    assert(archive.read(full).equals(bytes),'Verify comparison '+file);
  }
  return {version,files,built:true};
}
module.exports={readBase,inspect,prepare,verifyLocal};
if(require.main===module){
  const data=require('./catalog.cjs').installed(),base=readBase(data);
  assert(base,'Build the optional local Nordstjernan hull first.');
  inspect(base);
  const version=verifyLocal(base,prepare(base,data.source),true);
  console.log('Three independent variants verified in local/broadside/'+version.version+'. No launch or deployment.');
}
