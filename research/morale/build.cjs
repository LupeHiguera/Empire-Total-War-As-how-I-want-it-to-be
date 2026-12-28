'use strict';
// Immutable local candidates. This file neither installs nor starts anything.
const assert=require('node:assert/strict'),path=require('node:path');
const api=require('../../build.cjs'),archive=require('../../coordination/variant.cjs');
const {save}=require('../company/local.cjs');
const {identifiers,highland}=require('./source.cjs');
const oster='Osterbottens';
function recipes(){
  const out=[];
  function family(name,table,fields,alternatives){
    for(const [suffix,edits] of Object.entries(alternatives)){
      const entries=fields.map(([key,index,value])=>({key,index,from:value,to:edits[key]??value}));
      assert.deepEqual(Object.keys(edits).sort(),entries.filter(r=>r.from!==r.to).map(r=>r.key).sort());
      out.push({name,suffix,table,entries});
    }
  }
  for(const side of ['land','sea']){
    const key=(side==='land'?'':'ship_')+'broken_finish_base_timeout';
    family(side==='land'?'LandCounter':'SeaCounter',identifiers[side],[[key,1,side==='land'?60:150]],
      {Control:{},Separate:{[key]:180}});
  }
  const flank='was_attacked_in_flank',rear='was_attacked_in_rear';
  family('Facing',identifiers.land,[[flank,1,0],[rear,1,0]],{
    Control:{},Flank:{[flank]:-3},Rear:{[rear]:-6},Both:{[flank]:-3,[rear]:-6}
  });
  family('Highland','unit_stats_land',[[highland,41,'well_tained']],{Control:{},Spelling:{[highland]:'well_trained'}});
  family('Oster','unit_stats_land',[[oster,71,1]],{Control:{},Undisciplined:{[oster]:0}});
  return out;
}
function expected(recipe){
  const land=recipe.table==='unit_stats_land';
  assert(land||Object.values(identifiers).includes(recipe.table));
  const pool=land?api.land:api.fragments(recipe.table,api.db,'sf');
  const rows=recipe.entries.map(({key,index,from,to})=>{
    const row=api.unique(pool,key);
    assert.equal(row.version,land?2:0);
    assert.equal(row.row[index],from);
    const next=row.row.slice();
    next[index]=to;
    return {row,next,index};
  });
  const internal='db\\'+recipe.table+'_tables\\000_svea_'+recipe.name.toLowerCase();
  assert(!api.db.some(r=>r.name.toLowerCase()===internal.toLowerCase()));
  return {internal,rows,land};
}
function encode(recipe){
  const {internal,rows,land}=expected(recipe);
  const header=land?Buffer.concat([api.u32(0xfffefdfc),api.u32(2),Buffer.of(1)]):Buffer.of(1);
  const payload=rows.map(({row,next,index})=>{
    const b=row.source.data;
    if(land){
      assert([41,71].includes(index));
      const field=index===41?api.str(next[index]):Buffer.of(next[index]);
      return Buffer.concat([b.subarray(row.start,row.spans[index]),field,b.subarray(row.spans[index+1],row.end)]);
    }
    const v=Buffer.alloc(4);
    assert(index===1&&Number.isInteger(next[index]));
    v.writeFloatLE(next[index]);
    return Buffer.concat([api.str(next[0]),v]);
  });
  const body=Buffer.concat([header,api.u32(rows.length),...payload]);
  return archive.pack(new Map([[internal,body]]));
}
function verify(bytes,recipe){
  const {internal,rows,land}=expected(recipe);
  const files=archive.unpack(bytes);
  assert.deepEqual([...files.keys()],[internal]);
  const data=files.get(internal);
  const original=rows[0].row;
  const header=land?9:1;
  assert(data.subarray(0,header).equals(original.source.data.subarray(0,header)));
  assert.equal(data.readUInt32LE(header),rows.length);
  const back=api.fragments(recipe.table,[{name:internal,data}],land?undefined:'sf');
  assert.deepEqual(back.map(x=>x.row),rows.map(x=>x.next));
  for(const [n,{row,next,index}] of rows.entries()){
    const rebuilt=back[n],old=row.source.data;
    for(let i=0;i<next.length;i++){
      if(i===index&&next[i]!==row.row[i])continue;
      assert(old.subarray(row.spans[i],row.spans[i+1]).equals(data.subarray(rebuilt.spans[i],rebuilt.spans[i+1])));
    }
  }
  return internal;
}
function build(){
  const data=recipes().map(recipe=>{
    const bytes=encode(recipe);
    const internal=verify(bytes,recipe);
    const file='Svea_Morale_'+recipe.name+'_'+recipe.suffix+'_TEST.pack';
    return {bytes,meta:{...recipe,internal,file,sha256:archive.digest(bytes)}};
  });
  assert.equal(new Set(data.map(r=>r.meta.sha256)).size,data.length);
  for(const {bytes,meta} of data.filter(x=>x.meta.suffix!=='Control')){
    const control=data.find(x=>x.meta.name===meta.name&&x.meta.suffix==='Control');
    assert.deepEqual(archive.diff(control.bytes,bytes),{changed:[meta.internal],added:[],removed:[]});
  }
  const packs=data.map(d=>d.meta);
  const version=archive.digest(Buffer.from(JSON.stringify(packs))).slice(0,16);
  const dir='morale/'+version+'/';
  for(const {bytes,meta} of data){
    const f=save(dir+meta.file,bytes,{immutable:true});
    const disk=archive.read(f);
    assert.equal(archive.digest(disk),meta.sha256);
    verify(disk,meta);
    const parsed=api.entries(path.basename(meta.file,'.pack'),path.dirname(f));
    assert.equal(parsed.length,1);
    assert(parsed[0].data.equals(archive.unpack(bytes).get(meta.internal)));
  }
  const manifest={version,core:api.expected,scope:'Local candidates only. One at a time. No stacking or automatic deployment.',packs};
  const json=JSON.stringify(manifest,null,2)+'\n';
  save(dir+'manifest.json',json,{immutable:true});
  save('morale/manifest.json',json);
  return manifest;
}
module.exports={build,recipes,encode,verify};
if(require.main===module){
  const manifest=build();
  console.log(manifest.packs.length+' verified comparisons in local/morale/'+manifest.version+' only.');
}
