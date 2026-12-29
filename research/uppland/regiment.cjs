'use strict';
const assert=require('node:assert/strict');
const {unpack}=require('../../coordination/variant.cjs');
const {source,derive,verify}=require('../company/command.cjs');
const {labels}=require('../company/names.cjs');
const api=require('../../build.cjs');
const formats={...api.formats,battle_personalities:'sssss',units_to_exclusive_faction_permissions:'ssb'};
function table(files,name){
  return api.fragments(name,[...files].filter(([n])=>n.startsWith('db\\')).map(([name,data])=>({name,data})),formats[name]);
}
function inspectInstalled(){
  const ids=api.unique(api.land,'Upplands').row.slice(4,8);
  assert.deepEqual(ids,['Upplands_officer','euro_drummer2','Upplands_standard_bearer','Upplands']);
  const sources=[...api.patch5,...api.db,...api.entries('DME_UnitsPack')];
  const actors=api.fragments('battle_personalities',sources,'sssss');
  const roles=ids.slice(0,3).map(k=>api.unique(actors,k).row);
  assert.deepEqual(roles.map(s=>s[4]),['officer','drummer','standard_bearer']);
  const refs=api.fragments('warscape_animated_lod',sources,'ssfs');
  const models=api.fragments('warscape_animated',sources,'sss');
  const install=new Set(['models','patch','patch2','patch3','patch4','patch5','DME_SkinPack','DME_UnitsPack'].flatMap(
    p=>api.entries(p,undefined,true).map(x=>x.name.toLowerCase())));
  for(const id of [...roles.map(r=>r[1]),ids[3]]){
    const lod=refs.filter(e=>e.row[3]===id);
    assert.equal(lod.length,4,id);
    for(const r of lod)assert(install.has(r.row[1].toLowerCase().replaceAll('/','\\')),r.row[1]);
    const model=api.unique(models,id).row[1];
    if(id.startsWith('Upplands')){
      assert.equal(model.toLowerCase(),'unitmodels/textures/upplands');
      for(const suffix of ['diffuse','normal','gloss_map'])
        assert(install.has('unitmodels\\textures\\upplands_'+suffix+'.dds'));
    }
  }
  return ids;
}
function adapt(files){
  const art=source(),derived=derive(art);verify(art,derived);
  const command=unpack(derived);
  for(const [k,b] of art.files)assert(b.equals(files.get(k)));
  const ids=inspectInstalled();
  const changes=new Map([['uplmx_test698','uplmx_plate_line'],['uplmx_test702','uplmx_plate_captain']]);
  const keep=id=>/^uplmx_review[1-6]$/.test(id)||changes.has(id);
  const key='animations\\animation_tables\\uplmx_plain.txt';
  files.set(key,command.get(key));
  for(const name of ['units','unit_stats_land','battle_personalities','units_to_exclusive_faction_permissions','unit_to_unit_abilities_junctions']){
    const rows=table(command,name).filter(x=>name==='battle_personalities'?
      (!x.row[0].startsWith('uplmx_plain_')&&x.row[0]!=='uplmx_wall_captain'||x.row[0]==='uplmx_plain_captain'):keep(x.row[0]));
    const {source:src,start}=rows[0];
    const output=[src.data.subarray(0,start-4),api.u32(rows.length)];
    const expected=[];
    for(const row of rows){
      const {spans,row:values}=row,id=values[0];assert.equal(row.source,src);
      const changed=values.slice();
      if(name==='unit_stats_land'&&id==='uplmx_review6')changed.splice(4,4,...ids);
      if(name==='units'&&changes.has(id))changed[12]=changed[13]=changes.get(id);
      changed.forEach((value,i)=>{
        if(value===values[i])output.push(src.data.subarray(spans[i],spans[i+1]));
        else{
          assert(typeof value==='string'&&typeof values[i]==='string');
          if(formats[name][i]==='?')output.push(Buffer.from([1]));
          output.push(api.str(value));
        }
      });
      expected.push(changed);
    }
    files.set(src.name,Buffer.concat(output));
    assert.deepEqual(table(files,name).map(r=>r.row),expected);
  }
  files.set('text\\uplmx_battle.loc',labels(table(files,'units').map(e=>e.row)));
  verifyChoices(files);
}
function verifyChoices(files){
  const rows=table(files,'unit_stats_land');
  assert.equal(rows.length,8);
  const base=api.unique(rows,'uplmx_review2').row;
  assert.deepEqual(base.slice(4,8),['uplmx_sword','uplmx_guard','uplmx_ensign','euroline']);
  for(const [id,fields] of [['uplmx_test698',[5]],['uplmx_test702',[4]],['uplmx_review6',[4,5,6,7]]]){
    const r=api.unique(rows,id).row;
    assert.deepEqual(r.flatMap((x,i)=>i&&base[i]!==x?[i]:[]),fields);
    assert.equal(r[1],300);assert.equal(r[53],0);
  }
  assert.equal(api.unique(rows,'uplmx_test698').row[5],'euro_drummer1');
  assert.equal(api.unique(rows,'uplmx_test702').row[4],'uplmx_plain_captain');
  assert.deepEqual(api.unique(rows,'uplmx_review6').row.slice(4,8),api.unique(api.land,'Upplands').row.slice(4,8));
  const people=table(files,'battle_personalities');
  assert.equal(api.unique(people,'uplmx_plain_captain').row[2],'uplmx_plain');
  assert.equal(people.length,6);
  assert.equal(table(files,'units').length,8);
  assert.equal(table(files,'units_to_exclusive_faction_permissions').length,8);
  assert(![...files.keys()].some(p=>/^(unitmodels|fx|scripts)\\/i.test(p)));
}
module.exports={adapt,verifyChoices,inspectInstalled};
