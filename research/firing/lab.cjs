// Standalone read-only inspection of the installed Empire data folder.
// Outputs go ONLY to this experiment's folder. No launcher or scripts are edited.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const root=process.argv[2]||String.raw`C:\Program Files (x86)\Steam\steamapps\common\Empire Total War\data`;
const out=path.join(__dirname,'packs');
const core='3062ec9a9b3f1a5373e4637912d6bec92b8098be52ce536f283408e7b1824b69';
const target='euro_line_infantry_sweden',reference='euro_militia_infantry_minutemen';
const tables={
  unit_stats_land:'siiis??ssssisi???ss????b??iiss?i?siiiissssii'+'fffffffibbbbbbbbbbbbbbfff'+'bbbbbbbbbbbbbbb',
  unit_to_unit_abilities_junctions:'ss',unit_class_to_unit_ability_junctions:'ss',
  unit_abilities:'sb?b',effect_bonus_value_unit_ability_junctions:'sss',
  technology_effects_junction:'ssf'
};
function readPack(b){
  assert.equal(b.toString('ascii',0,4),'PFH0');
  let i=24+b.readUInt32LE(12),offset=i+b.readUInt32LE(20);
  const end=offset,files=[];
  for(let n=b.readUInt32LE(16);n>0;n--){
    const len=b.readUInt32LE(i);i+=4;
    const z=b.indexOf(0,i);assert.ok(z>=i&&z<end);
    const name=b.toString('utf8',i,z);i=z+1;
    files.push({name,data:b.subarray(offset,offset+len)});
    offset+=len;
  }
  assert.equal(i,end);assert.equal(offset,b.length);
  return files;
}
function parse(data,fmt,version){
  let i=0;
  if(version){
    assert.equal(data.readUInt32LE(i),0xfffefdfc);
    assert.equal(data.readUInt32LE(4),version);i=8;
  }
  assert.equal(data[i++],1);
  const count=data.readUInt32LE(i);i+=4;
  const rows=[];
  function flag(){const n=data[i++];assert.ok(n===0||n===1);return n}
  for(let r=0;r<count;r++){
    const row=[],offsets=[];
    for(const t of fmt){
      offsets.push(i);
      if(t==='b'){row.push(flag());continue}
      if(t==='i'||t==='f'){row.push(t==='i'?data.readInt32LE(i):data.readFloatLE(i));i+=4;continue}
      if(t==='?'&&!flag()){row.push(null);continue}
      const len=data.readUInt16LE(i)*2;i+=2;assert.ok(i+len<=data.length);
      row.push(data.toString('utf16le',i,i+len));i+=len;
    }
    offsets.push(i);rows.push({row,offsets,data});
  }
  assert.equal(i,data.length);
  return rows;
}
const index={};
for(const pack of ['patch5','DME_darthmod']){
  const b=fs.readFileSync(path.join(root,pack+'.pack'));
  if(pack==='DME_darthmod')assert.equal(hash(b),core,'Different DarthMod core, recheck fields first.');
  const files=readPack(b);
  index[pack]={};
  for(const [table,fmt] of Object.entries(tables)){
    const version=table==='unit_stats_land'?(pack==='patch5'?1:2):0;
    index[pack][table]=files.filter(e=>e.name.startsWith('db\\'+table+'_tables\\'))
      .flatMap(e=>parse(e.data,fmt,version).map(r=>({...r,source:e.name})));
  }
}
function one(recs,key){
  const hits=recs.filter(e=>e.row[0]===key);
  assert.equal(hits.length,1,key);
  return hits[0];
}
const dme=index.DME_darthmod;
const from=one(dme.unit_stats_land,target);
const other=one(dme.unit_stats_land,reference);
const {data,offsets,row}=from;
assert.equal(row[40],'drill_set_infantry_line');assert.equal(row[53],0);
assert.equal(other.row[40],'drill_set_infantry_light');assert.equal(other.row[53],1);
assert.equal(row[42],7);
const evidence={core,comparisons:[],loadTest:[],trials:[]};
for(const [pack,db] of Object.entries(index)){
  for(const id of [target,reference]){
    const {row:r,source}=one(db.unit_stats_land,id);
    evidence.comparisons.push({pack,id,source,animation:r[9],projectile:r[30],drill:r[40],canSkirmish:r[53],
      fileSpacing:r[44],rankSpacing:r[45],direct:db.unit_to_unit_abilities_junctions.filter(a=>a.row[0]===id).map(a=>a.row[1])});
  }
}
const select=(table,re)=>dme[table].map(x=>x.row).filter(a=>re.test(a.join(' ')));
evidence.classLinks=select('unit_class_to_unit_ability_junctions',/^(infantry_line|infantry_militia) /);
evidence.abilities=select('unit_abilities',/fire|square/);
evidence.effectActions=select('effect_bonus_value_unit_ability_junctions',/fire|square/);
evidence.technology=select('technology_effects_junction',/^military_army_(fire_by_rank|platoon_firing|square_formation) /);
evidence.explicitMassFireLinks=select('unit_to_unit_abilities_junctions',/ mass_fire$/).length;
evidence.commonAnimationWithLightDrill=dme.unit_stats_land.filter(({row:r})=>r[9]===row[9]&&r[40]===other.row[40]&&r[53]===1).length;
function u32(n){const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
function string(s){const b=Buffer.alloc(2);b.writeUInt16LE(s.length);return Buffer.concat([b,Buffer.from(s,'utf16le')])}
function testPack(name,changes,preflight=false){
  const expected=row.slice(),parts=[data.subarray(0,9),u32(1)];
  let pos=offsets[0];
  for(const [key,value] of Object.entries(changes)){
    const col=Number(key);
    assert.ok([40,42,53].includes(col));
    parts.push(data.subarray(pos,offsets[col]),col===40?string(value):col===42?u32(value):Buffer.from([value]));
    expected[col]=value;pos=offsets[col+1];
  }
  parts.push(data.subarray(pos,offsets.at(-1)));
  const payload=Buffer.concat(parts);
  // All variants use the same internal path. Load exactly one per session.
  const internal='db\\unit_stats_land_tables\\000_svea_fire_lab';
  const idx=Buffer.concat([u32(payload.length),Buffer.from(internal+'\0')]);
  const b=Buffer.concat([Buffer.from('PFH0'),u32(3),u32(0),u32(0),u32(1),u32(idx.length),idx,payload]);
  const file=path.join(out,name+'.pack');
  fs.writeFileSync(file,b);
  const check=readPack(fs.readFileSync(file));assert.equal(check.length,1);assert.equal(check[0].name,internal);
  const decoded=parse(check[0].data,tables.unit_stats_land,2);
  assert.equal(decoded.length,1);assert.deepEqual(decoded[0].row,expected);
  const changed=expected.flatMap((v,i)=>v!==row[i]?[i]:[]);
  assert.deepEqual(changed,Object.keys(changes).map(Number));
  if(!changed.length)assert.deepEqual(payload.subarray(13),data.subarray(offsets[0],offsets.at(-1)));
  evidence[preflight?'loadTest':'trials'].push({file:path.basename(file),sha256:hash(b),changes});
}
fs.mkdirSync(out,{recursive:true});
testPack('FireLab_Check',{42:17},true);
testPack('FireLab_A',{});
testPack('FireLab_B',{40:other.row[40]});
testPack('FireLab_C',{53:1});
testPack('FireLab_D',{40:other.row[40],53:1});
fs.writeFileSync(path.join(__dirname,'evidence.json'),JSON.stringify(evidence,null,2)+'\n');
console.log('5 Swedish diagnostic packs verified. Verified direct mass_fire links:',evidence.explicitMassFireLinks);
