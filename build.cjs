// Node 22+. Reads only the installed data folder. All output is beside this file.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const dir=process.argv[2] || String.raw`C:\Program Files (x86)\Steam\steamapps\common\Empire Total War\data`;
const out=path.join(__dirname,'prototypes');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const expected='3062ec9a9b3f1a5373e4637912d6bec92b8098be52ce536f283408e7b1824b69';
assert.equal(hash(fs.readFileSync(path.join(dir,'DME_darthmod.pack'))),expected,'Different DarthMod build. Recheck schema and row keys.');
function read(fd, offset, size){
  const b=Buffer.alloc(size);
  if(fs.readSync(fd,b,0,size,offset)!==size) throw Error('short read');
  return b;
}
function entries(pack,folder=dir,indexOnly=false){
  const fd=fs.openSync(path.join(folder,pack+'.pack'),'r');
  try {
  const h=read(fd,0,24);
  if(h.toString('ascii',0,4)!=='PFH0')throw Error(pack);
  const b=read(fd,24+h.readUInt32LE(12),h.readUInt32LE(20));
  let off=24+h.readUInt32LE(12)+b.length, list=[];
  for(let i=0;i<b.length;){
    const size=b.readUInt32LE(i),end=b.indexOf(0,i+4);
    if(end<0)throw Error(pack);
    const name=b.toString('utf8',i+4,end);
    const start=off;
    list.push({name,size,pack,data:()=>read(fd,start,size)});
    i=end+1;off+=size;
  }
  if(list.length!==h.readUInt32LE(16)||off!==fs.fstatSync(fd).size)throw Error(pack+' index mismatch');
  if(indexOnly)return list.map(({name,size})=>({name,size}));
  // Only keep database fragments, never load graphics, sound or video.
  return list.filter(e=>e.name.startsWith('db\\')).map(e=>({...e, data:e.data()}));
  } finally {fs.closeSync(fd)}
}

const db=entries('DME_darthmod');
const patch5=entries('patch5');
// DME bundled PFM schemas, units v3 and unit_stats_land v2.
// s = counted UTF-16LE, ? = optional string, i = 32-bit integer, h = unsigned 16-bit, f = float, b = byte flag.
const formats={
  units:'ssssiiiiiibssss?isbbbibi',
  unit_stats_land:'siiis??ssssisi???ss????b??iiss?i?siiiissssii'+'fffffffibbbbbbbbbbbbbbfff'+'bbbbbbbbbbbbbbb'
};
function rows(table,e,fmt){
 assert(typeof fmt==='string'&&/^[s?ihfb]+$/.test(fmt),'Unknown column type for '+table);
 const b=e.data,v=b.readUInt32LE(0)===0xfffefdfc?b.readUInt32LE(4):0;
 let i=v?8:0;
 if(b[i++]!==1)throw Error(e.name);
 const n=b.readUInt32LE(i);i+=4;
 const out=[];
 for(let r=0;r<n;r++){
   let row=[], start=i, spans=[];
   for(let c of fmt){
     spans.push(i);
     if(c==='?'){assert.ok(b[i]<2);if(!b[i++]){row.push(null);continue}c='s'}
     if(c==='s'){let k=b.readUInt16LE(i)*2;i+=2;row.push(b.toString('utf16le',i,i+k));i+=k}
     if(c==='b'){if(b[i]>1)throw Error(e.name+' '+i+' '+r+' '+JSON.stringify(row));row.push(b[i++])}
     if(c==='h'){row.push(b.readUInt16LE(i));i+=2}
     if(c==='i'){row.push(b.readInt32LE(i));i+=4}
     if(c==='f'){row.push(b.readFloatLE(i));i+=4}
   }
   spans.push(i);
   out.push({row,start,end:i,spans,source:e,version:v})
 }
 if(i!==b.length)throw Error(e.name+' '+i+' vs '+b.length);
 return out;
}
function get(table,fmt){return db.filter(e=>e.name.split('\\')[1]===table+'_tables').flatMap(e=>rows(table,e,fmt).map(r=>r.row))}

function fragments(table, from=db, fmt=formats[table]){
  return from.filter(e=>e.name.split('\\')[1]===table+'_tables').flatMap(e=>rows(table,e,fmt));
}
const units=fragments('units'),land=fragments('unit_stats_land');
assert.equal(units.length,924);
assert.equal(land.length,794);
assert.equal(new Set(units.map(r=>r.row[0])).size,924);
function unique(records,id){
  const hits=records.filter(r=>r.row[0]===id);
  assert.equal(hits.length,1,id);
  return hits[0];
}
function u32(value){const b=Buffer.alloc(4);b.writeUInt32LE(value);return b}
function str(value){const n=Buffer.alloc(2);n.writeUInt16LE(value.length);return Buffer.concat([n,Buffer.from(value,'utf16le')])}

// Each test pack has its own table fragment. A same-path one-row replacement
// would hide the rest of DarthMod's table. Runtime precedence needs a game test.
formats.technologies='ssiisiiiibbsi';
formats.unit_to_unit_abilities_junctions='ss';
const techs=fragments('technologies');
const people=fragments('battle_personalities',[...patch5,...db],'sssss').map(r=>r.row);
const abilityLinks=get('unit_to_unit_abilities_junctions','ss');
// Other experiments can inspect the same validated records without rebuilding
// the whole Swedish collection or touching its manifests.
if(require.main!==module){
  module.exports={hash,entries,db,patch5,formats,fragments,unique,units,land,abilityLinks,get,u32,str,expected};
  return;
}
const fields={campaignCap:16,training:41,officer:4,musician:5,standardBearer:6,researchPoints:3};
function build({name,unit,technology,changes,addAbility}){
  assert.match(name,/^[A-Za-z][A-Za-z0-9_]{2,50}$/);
  assert.ok(Boolean(unit)!==Boolean(technology));
  const id=unit||technology;
  if(unit)unique(units,unit);
  let table,sourceName,data,target;
  if(addAbility){
    assert.ok(unit&&!changes);
    table='unit_to_unit_abilities_junctions';
    assert.ok(abilityLinks.some(a=>a[1]===addAbility));
    assert.ok(!abilityLinks.some(a=>a[0]===id&&a[1]===addAbility));
    target=[id,addAbility];
    data=Buffer.concat([Buffer.from([1]),u32(1),str(id),str(addAbility)]);
    sourceName='New unit-ability link';
  }else{
    const isCap=Object.hasOwn(changes,'campaignCap');
    table=technology?'technologies':isCap?'units':'unit_stats_land';
    const record=unique(technology?techs:isCap?units:land,id);
    const {row,source,version,spans,start,end}=record;
    sourceName=source.name;
    assert.equal(version,isCap?3:2);
    const old=source.data;
    target=row.slice();
    const parts=[old.subarray(0,9),u32(1)];
    let cursor=start;
    assert.ok(Object.keys(changes).length);
    for(const key of Object.keys(changes).sort((a,b)=>fields[a]-fields[b])){
      const col=fields[key];
      const [before,after]=changes[key];
      assert.ok(Object.hasOwn(fields,key));
      assert.equal(key==='researchPoints',Boolean(technology));
      assert.equal(key==='campaignCap',isCap);
      assert.equal(row[col],before);
      assert.notEqual(before,after);
      if(key==='training')assert.ok(get('entity_training_levels','sf').some(a=>a[0]===after));
      if(col>=4&&col<=6)assert.ok(people.some(a=>a[0]===after&&
        ({officer:['officer'],musician:['drummer','flutist'],standardBearer:['standard_bearer']})[key].includes(a[4])));
      const optional=col===5||col===6;
      const encode=v=>{
        if(key==='campaignCap'||key==='researchPoints'){
          assert.ok(Number.isInteger(v)&&v>=0&&v<2147483648);
          return u32(v);
        }
        assert.ok(typeof v==='string'&&v.length>0);
        return optional?Buffer.concat([Buffer.from([1]),str(v)]):str(v);
      };
      assert.deepEqual(old.subarray(spans[col],spans[col+1]),encode(before));
      parts.push(old.subarray(cursor,spans[col]),encode(after));
      cursor=spans[col+1];
      target[col]=after;
    }
    data=Buffer.concat([...parts,old.subarray(cursor,end)]);
  }
  const key='db\\'+table+'_tables\\000_'+name.toLowerCase();
  const index=Buffer.concat([u32(data.length),Buffer.from(key+'\0')]);
  const pack=Buffer.concat([Buffer.from('PFH0'),u32(3),u32(0),u32(0),u32(1),u32(index.length),index,data]);
  fs.mkdirSync(out,{recursive:true});
  const file=path.join(out,name+'.pack');
  fs.writeFileSync(file,pack);
  const check=entries(name,out);
  assert.equal(check.length,1);
  assert.equal(check[0].name,key);
  assert.deepEqual(fragments(table,check).map(r=>r.row),[target]);
  return {file:name+'.pack',source:sourceName,id,changes,addAbility,bytes:pack.length,sha256:hash(pack)};
}
const experiments=JSON.parse(fs.readFileSync(path.join(__dirname,'experiments.json'),'utf8'));
assert.equal(new Set(experiments.map(x=>x.name.toLowerCase())).size,experiments.length);
const tests=experiments.map(build);
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({sourceSHA256:expected,tests},null,2)+'\n');
console.log('Verified',tests.map(t=>t.file).join(', '));

const allowed=fragments('units_to_exclusive_faction_permissions',[...patch5,...db],'ssb');
const buildings=fragments('building_units_allowed',[...patch5,...db],'ssib');
const api={assert,fs,path,hash,entries,db,patch5,formats,fragments,unique,units,land,people,techs,allowed,buildings,abilityLinks,get,u32,str,expected};
require('./sweden.cjs')(api);
require('./field.cjs')(api);
const classes=get('unit_class_to_unit_ability_junctions','ss');
const links=get('unit_to_unit_abilities_junctions','ss');
const training=new Set(get('entity_training_levels','sf').map(r=>r[0]));
function linked(pairs,key){return [...new Set(pairs.filter(a=>a[0]===key).map(a=>a[1]))]}
const roster=units.map(({row:u,source})=>{
  const [id,name,category,cls]=u;
  const stats=land.filter(s=>s.row[0]===id).map(({row:l,source})=>({
    file:source.name.split('\\').pop(),size:l[1],accuracy:l[26],reload:l[27],training:l[41],morale:l[42],drill:l[40],
    soldier:l[7],officer:l[4],musician:l[5],standard:l[6],shared:land.filter(other=>other.row[4]===l[4]).length
  }));
  const warning=stats.length>1?'Two stat rows':stats.some(s=>!training.has(s.training))?'Unknown training key':'';
  const factions=[...new Set(allowed.filter(a=>a.row[0]===id&&a.row[2]).map(a=>a.row[1]))].sort();
  const xp=buildings.filter(a=>a.row[1]===id).map(a=>[a.row[0],a.row[2],a.source.pack]);
  return {id,name:name.trim()||id,category,cls,region:u[15],cap:u[16],cost:u[7],upkeep:u[8],turns:u[6],
    file:source.name.split('\\').pop(),stats,warning,factions,xp,abilities:linked(links,id),classAbilities:linked(classes,cls)};
});
const top=['Dalregementet','Vastmanland','Vasterbottens_Early','poltava_line_infantry_sweden','poltava_line_infantry_sweden_varmlands',
  'euro_line_infantry_sweden','euro_superior_line_infantry','euro_line_infantry_prussia','euro_line_infantry_britain','euro_line_infantry_france',
  'euro_superior_line_infantry_coldstream','euro_superior_line_infantry_blackwatch','ornamentum_infantry_british_highlanders_independent'];
const rank=u=>top.includes(u.id)?top.indexOf(u.id):top.length;
roster.sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name,'en'));
const options=roster.filter(u=>u.stats.length).map(u=>[u.name+' · '+u.id,[...new Set(u.stats.map(s=>s.officer))].join(' / ')]);
const command=fs.readFileSync(path.join(__dirname,'command.template.html'),'utf8');
fs.writeFileSync(path.join(__dirname,'Field','Command.html'),command.replace('/*UNITS*/',()=>JSON.stringify(options).replaceAll('<','\\u003c')));
assert.equal(roster.filter(u=>u.warning).length,3);
assert.equal(roster.filter(u=>!u.stats.length).length,132);
const template=fs.readFileSync(path.join(__dirname,'roster.template.html'),'utf8');
assert.ok(template.includes('/*ROSTER*/'));
fs.writeFileSync(path.join(__dirname,'Roster.html'),template.replace('/*ROSTER*/',()=>JSON.stringify(roster).replaceAll('<','\\u003c')));
console.log('Roster built',roster.length);
const effects=get('technology_effects_junction','ssf');
const gates=fragments('technology_required_technology_junctions',entries('patch2'),'ss').map(r=>r.row);
const enabled=get('effect_bonus_value_unit_ability_junctions','sss');
const lines=['# Military research in the installed packs','',
  'DarthMod technology costs, building keys and effects, with explicit prerequisite pairs from Empire patch 2. Building keys and research points are raw values. Other conditions may apply. An empty entry means no matching row in the sources checked.','',
  '## How technology effects map to drills','',
  '| Effect | Action in DarthMod | Ability |','|---|---|---|',
  ...enabled.map(r=>'| '+r.join(' | ')+' |'),''];
for(const section of ['army','ordnance','navy']){
  const prefix='military_'+section+'_';
  lines.push('## '+section[0].toUpperCase()+section.slice(1),'',
    '| Technology key without prefix | Building | Points | Explicit prerequisite | DarthMod effects and raw values |',
    '|---|---|---:|---|---|');
  for(const {row:[id,building,,cost]} of techs.filter(t=>t.row[0].startsWith(prefix)).sort((a,b)=>a.row[3]-b.row[3])){
    const fx=effects.filter(r=>r[0]===id).map(r=>r[1]+' ('+Number(r[2].toFixed(3))+')');
    lines.push('| '+[id.slice(prefix.length),building,cost,linked(gates,id).join(', ')||'—',fx.join(', ')||'—'].join(' | ')+' |');
  }
  lines.push('');
}
fs.writeFileSync(path.join(__dirname,'Research.md'),lines.join('\n')+'\n');
