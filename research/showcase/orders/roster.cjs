'use strict';
// Keep membership, drill, an enabled order and an animation separate.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const api=require('../../../build.cjs');
const {game,local}=require('../../company/local.cjs');
const {readStable,preset}=require('../../replays/reader.cjs');
const {digest,unpack}=require('../../../coordination/variant.cjs');
const {formations,lineups}=require('../plan.cjs');
const {load}=require('../compat/read.cjs');
const table='unit_stats_land';
const landKey='db\\unit_stats_land_tables\\000_svea_uppland_showcase';
const model='euro_grenadiers',drill='drill_set_infantry_grenadiers';
const target='svea_u1775_4';
const reference='svea_u1775_1';
const sourceSHA='8688d91845f4bd9850670592041003f793f4c42c3bbb5e92a3b2086b10c5e6d1';
const unique=xs=>[...new Set(xs)];
function schema(text){
  const raw=text.split(/^unit_stats_land\t/m)[1].split(/\r?\n\r?\n/)[0]
    .split(';').map(s=>s.trim()).filter(Boolean);
  const fields=[];
  for(let i=0;i<raw.length;i++){
    let [label,kind,flag,...unknown]=raw[i].split(',');
    assert(!unknown.length&&label&&kind);
    if(flag!==undefined){
      assert.equal(kind,'Boolean');assert.equal(flag,'1');
      const next=raw[++i].split(',');
      assert.equal(next.length,2);assert.equal(next[1],'String');
      fields.push([next[0],'?']);
    }else{
      const type={String:'s',UInt32:'i',Single:'f',Boolean:'b'}[kind];
      assert(type);fields.push([label,type]);
    }
  }
  assert.equal(fields.map(r=>r[1]).join(''),api.formats[table]);
  assert.deepEqual(fields.slice(52,56).map(r=>r[0]),['Can Throw Grenades','Can Skirmish','Can Guard','Can Dismount']);
  assert.equal(fields[31][0],'Ammo');
  assert.equal(fields[40][0],'Drill Set');
  assert.equal(fields[80][0],'unknown');
  return {raw:raw.length,fields:fields.length,index:fields.findIndex(r=>r[0]==='Can Throw Grenades')};
}
function schemas(){
  return [1,2].map(version=>{
    const file=path.join(game,'DME/Data/LightUnitEdit/Data/PFM/DBFileTypes','DBFileTypes_'+version+'.txt');
    return {version,...schema(readStable(file,65536).toString('latin1'))};
  });
}
function projectiles(){
  // Presence in a table alone does not assign a particular shot to a unit.
  const names=['grenade','grenade_improved','grenade_launched','grenade_launched_improved'];
  const groups=[api.patch5,api.db].map(source=>{
    const all=api.fragments('projectiles',source,'ssss???si?siiiffff???hfii?ffss???');
    return names.map(k=>api.unique(all,k).row);
  });
  const entries=names.map((name,i)=>{
    const [s,d]=groups.map(g=>g[i]);
    assert.equal(s[4],d[4]);assert.equal(s[4],'projectile_grenade');
    assert.equal(s[11],d[11]);assert.equal(s[11],i<2?35:70);
    return {name,range:d[11],different:d.filter((v,j)=>v!==s[j]).length};
  });
  assert(entries.every(e=>e.different>0));
  const separate=api.land.filter(({row})=>names.includes(row[30]));
  assert.deepEqual(separate.map(s=>s.row[0]).sort(),['east_grenade_launchers','euro_grenade_launchers']);
  assert(separate.every(s=>s.row[30]==='grenade_launched'&&s.row[52]===0));
  return {entries,launchers:separate.length};
}
function census(){
  const layout=schemas();
  const stock=api.fragments(table,api.patch5);
  assert(stock.every(s=>s.version===1)&&api.land.every(s=>s.version===2));
  const on=stock.filter(s=>s.row[52]===1);
  const ids=unique(on.map(s=>s.row[0]));
  const mod=api.land.filter(s=>ids.includes(s.row[0]));
  assert.deepEqual(unique(mod.map(s=>s.row[0])).sort(),ids.slice().sort());
  const trained=api.land.filter(s=>s.row[40]===drill);
  const cls=api.units.filter(s=>s.row[3]==='infantry_grenadiers').map(s=>s.row[0]);
  const result={
    stock:stock.length,on:on.length,ids:ids.length,covered:mod.length,mod:api.land.length,
    active:api.land.filter(s=>s.row[52]).length,classRows:cls.length,drillRows:trained.length,
    drillKeys:unique(trained.map(s=>s.row[0])).length,both:unique(trained.map(s=>s.row[0]).filter(k=>cls.includes(k))).length
  };
  assert.deepEqual(result,{stock:432,on:12,ids:12,covered:13,mod:794,active:0,classRows:38,drillRows:37,drillKeys:36,both:35});
  const [s,d]=[stock,api.land].map(g=>api.unique(g,model).row);
  const changed=d.flatMap((v,i)=>v===s[i]?[]:[i]);
  assert.deepEqual(changed,[1,43,44,46,47,50,52,66,67,68,80]);
  assert.deepEqual([s[52],d[52],d[53],s[80],d[80]],[1,0,0,1,0]);
  assert.deepEqual([d[9],d[10],d[30],d[31],d[40]],['man_musket','x_euro_musket','musket_flintlock',15,drill]);
  const theme=api.unique(api.fragments('warscape_equipment_themes',[...api.patch5,...api.db],'s?????'),d[10]).row;
  assert.equal(theme[1],'euro_musket');
  const links=api.abilityLinks.filter(r=>r[0]===model).map(r=>r[1]).sort();
  assert.deepEqual(links,['chevaux_de_frise','earthworks','rank_fire','square_formation']);
  const positive=on.filter(s=>s.row[80]).length;
  assert.equal(positive,on.length);
  return {layout,result,changed,links,projectiles:projectiles(),positive};
}
function records(files){
  const entry={name:landKey,data:files.get(landKey)};
  assert(entry.data);
  const rows=api.fragments(table,[entry]);
  assert.equal(rows.length,12);
  for(const {spans,row,version} of rows){
    assert.equal(version,2);
    assert.equal(spans[53],spans[52]+1);
    assert.equal(row[52],entry.data[spans[52]]);
  }
  return rows;
}
function exhibition(){
  const file=path.join(local,'coordination/showcase/manifest.json');
  if(!fs.existsSync(file))return null;
  const kit=load();
  assert(kit.sessionMatch&&kit.revision==='ff777f4044e49d23');
  assert.equal(kit.files.size,254);
  const rows=records(kit.files);
  assert.deepEqual(rows.map(s=>s.row),kit.tables[table]);
  const cards=formations.flatMap(f=>f.cards);
  const roster=cards.map((card,i)=>{
    const {id,year,men,from,role}=card;
    const {row}=rows[i],unit=kit.tables.units[i],parent=api.unique(api.land,from).row;
    assert.equal(row[0],id);assert.equal(unit[0],id);assert.equal(row[1],men);
    assert.deepEqual(row.slice(4,7),[card.officer,card.music,'ensign'].map(k=>'svea_upl_cmd_'+k));
    assert.equal(row[7],card.model);
    assert.deepEqual(unit.slice(2,4),api.unique(api.units,from).row.slice(2,4));
    assert.equal(unit[11],api.unique(api.units,from).row[11]);
    assert.equal(row[43],card.ranks);
    assert.equal(row[52],0);assert.equal(row[53],0);
    assert(row.every((v,j)=>[0,1,4,5,6,7,43].includes(j)||v===parent[j]));
    const links=kit.tables.unit_to_unit_abilities_junctions.filter(r=>r[0]===id);
    assert.deepEqual(links.map(r=>r[1]),api.abilityLinks.filter(r=>r[0]===from).map(r=>r[1]));
    return {id,year,slot:i%6+1,men,role,music:card.music,classKey:unit[3],otherKey:unit[11],throwing:row[52]};
  });
  const wings=roster.filter(r=>r.role==='Grenadiers');
  assert.deepEqual(wings.map(r=>[r.year,r.slot,r.men]),[1,3,4,6].map(i=>[1775,i,48]));
  assert.deepEqual(api.unique(rows,reference).row.slice(1),api.unique(rows,target).row.slice(1));
  assert.deepEqual(kit.presets.map(p=>preset(p)),lineups.map(l=>l.setup));
  // Repack once with the independent naval writer. The result must match
  // the reviewed archive including its entire index and entry order.
  const bytes=require('../../naval/pack.cjs').pack(kit.files);
  assert.equal(digest(bytes),sourceSHA);
  return {roster,files:unpack(bytes),bytes,revision:kit.revision};
}
module.exports={schema,census,exhibition,records,landKey,sourceSHA,target,reference};
