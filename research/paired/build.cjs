'use strict';
// Add just one local B card. All model, icon, equipment and voice references
// point at the installation. No campaign recruitment, media or technology rows.
const path=require('node:path'),assert=require('node:assert/strict');
const api=require('../../build.cjs'),archive=require('../../coordination/variant.cjs');
const {save,game}=require('../company/local.cjs');
const {walk}=require('../company/names.cjs');
const {original,trial,file,cards,sets}=require('./plan.cjs');
const {locate,standard,generate,extension}=require('./presets.cjs');
const suffix='\\000_svea_ost_b01',loc='text\\svea_ost_b01.loc';
const name='Osterbottens B',label='Österbottens B';
const tables={
  units:api.formats.units,unit_stats_land:api.formats.unit_stats_land,
  units_to_exclusive_faction_permissions:'ssb',units_to_groupings_military_permissions:'ss',
  unit_to_unit_abilities_junctions:'ss'
};
const keys=Object.keys(tables),internal=t=>'db\\'+t+'_tables'+suffix;
function records(table,from=api.db){
  return api.fragments(table,from,tables[table]).filter(e=>e.row[0]===original);
}
function auditSource(prefix=trial){
  const card=api.unique(api.units,original).row,line=api.unique(api.land,original).row;
  assert.deepEqual(card.slice(2,6),['infantry','infantry_line',...cards[0].price]);
  assert.deepEqual(card.slice(12,14),[original,original]);
  assert.deepEqual([line[1],line[7],line[40],line[53]],[300,original,'drill_set_infantry_line',0]);
  assert.deepEqual(records(keys[2]).map(e=>e.row.slice(1)),[['sweden',1],['denmark',0]]);
  assert.deepEqual(records(keys[3]).map(e=>e.row.slice(1)),[['sweden_denmark_group']]);
  assert.deepEqual(records(keys[4]).map(e=>e.row[1]),['chevaux_de_frise','earthworks','rank_fire','square_formation']);
  assert(!api.units.some(({row:r})=>r[4]===cards[1].price[0]||r[5]===cards[1].price[1]));
  for(const {unit,strength} of sets)assert.equal(api.unique(api.land,unit).row[1],strength);
  const entries=api.entries('DME_UnitsPack',game,true).map(e=>e.name);
  for(const folder of ['icons','info'])assert(entries.includes('ui\\units\\'+folder+'\\'+original+'.tga'));
  // Search for both key collisions and any unaccounted edits to the Swedish record.
  const active=require('../../display/play.cjs').modList().toString('utf16le')
    .split('\r\n').filter(Boolean).map(s=>s.slice(4,-1));
  assert.equal(active.length,14);
  for(const part of ['patch5',...active.map(x=>path.basename(x,'.pack'))]){
    const rows=part==='patch5'?api.patch5:part==='DME_darthmod'?api.db:api.entries(part,game);
    for(const entry of rows){
      assert(!entry.data.includes(Buffer.from(prefix,'utf16le')),'Private unit key in use');
      if(part!=='DME_darthmod'&&keys.some(t=>entry.name.startsWith('db\\'+t+'_tables\\')))
        assert(!entry.data.includes(Buffer.from(original,'utf16le')),'Competing source record in '+part);
    }
    for(const e of api.entries(part,game,true))assert(!e.name.toLowerCase().includes(prefix),'Internal path in use');
  }
}
function tableBytes(t){
  const source=records(t),v=source[0].version;
  assert.equal(v,t==='units'?3:t==='unit_stats_land'?2:0);
  const rows=source.map(({row,spans,source:{data}})=>Buffer.concat(row.map((_,i)=>{
    if(i===0)return api.str(trial);
    if(t==='units'&&i===1)return api.str(name);
    if(t==='units'&&(i===4||i===5))return api.u32(cards[1].price[i-4]);
    if(t==='unit_stats_land'&&i===53)return Buffer.from([1]);
    return data.subarray(spans[i],spans[i+1]);
  })));
  return Buffer.concat([source[0].source.data.subarray(0,v?9:1),api.u32(rows.length),...rows]);
}
function make(){
  const files=new Map(keys.map(t=>[internal(t),tableBytes(t)]));
  files.set(loc,Buffer.concat([Buffer.from('fffe4c4f430001000000','hex'),api.u32(1),
    api.str('units_on_screen_name_'+trial),api.str(label),Buffer.from([0])]));
  return archive.pack(files);
}
function verify(bytes){
  const pack=archive.unpack(bytes);
  assert.deepEqual([...pack.keys()],[...keys.map(internal),loc]);
  const labels=[];
  walk(pack.get(loc),(k,v,f)=>labels.push([k,v,f]));
  assert.deepEqual(labels,[['units_on_screen_name_'+trial,label,0]]);
  const parsed=[...pack].map(([name,data])=>({name,data}));
  const counts={};
  for(const t of keys){
    const expected=records(t),rows=api.fragments(t,parsed,tables[t]);
    counts[t]=rows.length;
    assert.equal(rows.length,expected.length);
    for(const [i,record] of rows.entries()){
      const ref=expected[i],target=ref.row.slice();
      target[0]=trial;
      if(t==='units'){target[1]=name;[target[4],target[5]]=cards[1].price;}
      if(t==='unit_stats_land')target[53]=1;
      assert.equal(record.version,ref.version);
      assert.deepEqual(record.row,target);
      // Compare the complete encoded combat record after its key, including optional markers.
      if(t==='unit_stats_land'){
        const base=Buffer.from(ref.source.data.subarray(ref.spans[1],ref.end));
        assert.equal(base[ref.spans[53]-ref.spans[1]],0);
        base[ref.spans[53]-ref.spans[1]]=1;
        assert(record.source.data.subarray(record.spans[1],record.end).equals(base));
      }
    }
  }
  return counts;
}
function products(){
  auditSource();
  const bytes=make(),counts=verify(bytes),sha256=archive.digest(bytes);
  const settings=locate(standard()),setups=settings?generate(settings):new Map();
  const files=new Map([[file,bytes],...setups]);
  const items=[...files].map(([target,b])=>({target,sha256:archive.digest(b),size:b.length,
    local:target.endsWith(extension)?target.slice(0,-extension.length)+'.candidate':target}));
  const revision=archive.digest(Buffer.from(JSON.stringify(items))).slice(0,16);
  return {files,manifest:{revision,source:api.expected,sha256,counts,items}};
}
function build(){
  const {files,manifest}=products(),folder='coordination/paired/'+manifest.revision+'/';
  for(const {target,local,sha256} of manifest.items){
    const full=save(folder+local,files.get(target),{immutable:true});
    assert.equal(archive.digest(archive.read(full)),sha256);
    if(target===file){
      const decoded=api.entries(path.basename(file,'.pack'),path.dirname(full));
      assert.deepEqual(decoded.map(e=>e.name),keys.map(internal));
      for(const t of keys)assert.equal(api.fragments(t,decoded,tables[t]).length,manifest.counts[t]);
      verify(archive.read(full));
    }
  }
  save('coordination/paired/manifest.json',JSON.stringify(manifest,null,2)+'\n');
  return manifest;
}
module.exports={build,products,make,verify,internal,auditSource,records,tables};
if(require.main===module)console.log(JSON.stringify(build(),null,2));
