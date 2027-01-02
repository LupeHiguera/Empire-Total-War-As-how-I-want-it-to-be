// One local experiment per pack. This module has no staging or launch path.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {hash,entries,db,patch5,fragments,unique,units,land,abilityLinks,get,u32,str,expected}=require('../../build.cjs');
const output=path.resolve(__dirname,'../../local/responsiveness');
const format='sssffffffffffsffffffi';
const entities=fragments('battle_entities',db,format);
const regiment=unique(land,'Osterbottens');
const source=unique(entities,regiment.row[8]);
const stock=unique(fragments('battle_entities',entries('patch2'),format),source.row[0]);
const swedishLine=unique(fragments('unit_stats_land',patch5),'euro_line_infantry_sweden');
assert.deepEqual(regiment.row.slice(44,46),[Math.fround(.85),2]);
assert.deepEqual(swedishLine.row.slice(44,46),[Math.fround(1.10),2]);
assert.equal(source.row[0],'infantry_euro_medium');
assert.deepEqual(source.row.slice(9,12),[0,25,5]);
assert.deepEqual(stock.row.slice(9,12),[20,15,10]);
assert.equal(regiment.row[41],'trained');
assert(get('entity_training_levels','sf').some(r=>r[0]==='well_trained'));
const alias='svea_test_medium';
assert(!entities.some(e=>e.row[0]===alias));
assert(!land.some(e=>e.row[8]===alias));
const byFaction=fragments('units_to_exclusive_faction_permissions',[...patch5,...db],'ssb');
const byGroup=fragments('units_to_groupings_military_permissions',[...patch5,...db],'ss');
const lineups=[
  ['sweden','Osterbottens'],['russia','euro_line_infantry_russia'],
  ['britain','euro_line_infantry_britain'],['france','euro_line_infantry_france'],
  ['prussia','euro_line_infantry_prussia'],['austria','euro_line_infantry_austria'],
  ['spain','euro_line_infantry_spain'],['poland_lithuania','euro_line_infantry_poland'],
  ['netherlands','euro_line_infantry_holland'],['united_states','eua_1st_delaware'],
  ['ottomans','nizam_I_cedit_infantry','ottoman_group'],
  ['maratha','east_ethnic_musketeers_bargir','maratha_group']
];
function candidates(){
  return lineups.map(([faction,key,group])=>{
    const r=unique(land,key).row, card=unique(units,key).row;
    assert.deepEqual(card.slice(2,4),['infantry','infantry_line']);
    assert.equal(r[40],'drill_set_infantry_line');
    assert.equal(r[53],0);
    assert(group?byGroup.some(({row:[k,g]})=>k===key&&g===group):
      byFaction.some(({row:[k,f,y]})=>k===key&&f===faction&&y===1),key);
    return {faction,key,permission:group||'explicit faction',weapon:r[30],training:r[41],
      directRank:abilityLinks.some(([k,a])=>k===key&&a==='rank_fire')};
  });
}
const tests=[
  {id:'Control',purpose:'Test private entity linkage alone'},
  {id:'Begin',purpose:'Distance to begin charge',field:9},
  {id:'Stance',purpose:'Distance to adopt charge stance',field:10},
  {id:'Target',purpose:'Distance to pick charge target',field:11},
  {id:'Brake',purpose:'Deceleration',field:8},
  {id:'Training',purpose:'Training only, separate from entity trials',training:'well_trained'},
  {id:'Spacing',purpose:'File spacing only, from Patch 5 Swedish line',spacing:true,
    before:regiment.row[44],after:swedishLine.row[44]}
];
function encode(record,changes){
  const {source:{data},spans}=record;
  return Buffer.concat(record.row.map((old,i)=>{
    if(!Object.hasOwn(changes,i))return data.subarray(spans[i],spans[i+1]);
    const value=changes[i];
    assert.notEqual(value,old);
    if(typeof value==='string')return str(value);
    if(i===53){assert.equal(value,1);return Buffer.from([1]);}
    assert([8,9,10,11,44].includes(i)&&Number.isFinite(value));
    const b=Buffer.alloc(4);
    b.writeFloatLE(value);
    return b;
  }));
}
function table(name,records,changes){
  const first=records[0];
  assert.equal(first.version,name==='battle_entities'?0:2);
  return {name:'db\\'+name+'_tables\\000_svea_response',
    data:Buffer.concat([first.source.data.subarray(0,first.version?9:1),u32(records.length),
      ...records.map(r=>encode(r,changes))])};
}
function pack(spec){
  // National candidates carry their existing training grade as descriptive metadata.
  assert([spec.key,!spec.key&&spec.training,spec.spacing,spec.field].filter(Boolean).length<=1,'One intervention per experiment');
  let parts;
  if(spec.key)parts=[table('unit_stats_land',[unique(land,spec.key)],{53:1})];
  else if(spec.training)parts=[table('unit_stats_land',[regiment],{41:spec.training})];
  else if(spec.spacing)parts=[table('unit_stats_land',[regiment],{44:swedishLine.row[44]})];
  else {
    const change=spec.field?{[spec.field]:stock.row[spec.field]}:{};
    parts=[table('battle_entities',[source],{0:alias,...change}),table('unit_stats_land',[regiment],{8:alias})];
  }
  const index=Buffer.concat(parts.flatMap(e=>[u32(e.data.length),Buffer.from(e.name+'\0')]));
  return Buffer.concat([Buffer.from('PFH0'),u32(3),u32(0),u32(0),u32(parts.length),u32(index.length),
    index,...parts.map(e=>e.data)]);
}
// Read back through the general pack reader. Compare whole decoded records.
function verify(folder,name,spec){
  const files=entries(name,folder);
  const linked=!spec.training&&!spec.key&&!spec.spacing;
  assert.equal(entries(name,folder,true).length,linked?2:1);
  assert.equal(files.length,linked?2:1);
  const stats=fragments('unit_stats_land',files);
  assert.equal(stats.length,1);
  const original=unique(land,spec.key||regiment.row[0]);
  const wanted=original.row.slice();
  if(spec.key)wanted[53]=1;
  else if(spec.training)wanted[41]='well_trained';
  else if(spec.spacing)wanted[44]=swedishLine.row[44];
  else wanted[8]=alias;
  assert.deepEqual(stats[0].row,wanted);
  if(linked){
    const entity=fragments('battle_entities',files,format);
    assert.equal(entity.length,1);
    const target=source.row.slice();
    target[0]=alias;
    if(spec.field)target[spec.field]=stock.row[spec.field];
    assert.deepEqual(entity[0].row,target);
    assert.equal(stats[0].row[8],entity[0].row[0]);
  }
}
function build(folder=output){
  fs.mkdirSync(folder,{recursive:true});
  const comparisons=candidates().map(c=>({...c,id:'Volley_'+c.faction,purpose:'Can Skirmish only'}));
  const packs=[];
  for(const test of [...tests,...comparisons]){
    const name='Svea_Response_'+test.id, file=name+'.pack',dest=path.join(folder,file);
    const bytes=pack(test);
    if(!fs.existsSync(dest)||!fs.readFileSync(dest).equals(bytes))fs.writeFileSync(dest,bytes);
    verify(folder,name,test);
    const sha256=hash(fs.readFileSync(dest));
    assert.equal(sha256,hash(bytes));
    packs.push({...test,file,sha256,...test.field?{before:source.row[test.field],after:stock.row[test.field]}:{}});
  }
  const manifest={core:expected,linkedRows:land.filter(e=>e.row[8]===source.row[0]).length,
    installation:'None. Load only one experiment in a separate single-player test after review.',packs};
  fs.writeFileSync(path.join(folder,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  return manifest;
}
module.exports={build,verify,candidates,tests,pack,output};
if(require.main===module){
  const m=build();
  console.log(m.packs.length+' alternative local packs verified. The shared entity used by '+m.linkedRows+' records is unchanged. No installation.');
}
