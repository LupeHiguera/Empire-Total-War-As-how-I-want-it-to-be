'use strict';
// Small inputs taken directly from the supported DME and Patch 2 fragments.
const assert=require('node:assert/strict');
const api=require('../../build.cjs');
const names=require('../company/names.cjs');
const {training,states}=require('./rules.js');
const {candidates}=require('../responsiveness/build.cjs');
const {game}=require('../company/local.cjs');
const identifiers={land:'_kv_morale',sea:'_kv_naval_morale'};
const digests={
  DME:{land:'c7893cb8b8c8b199422b8218ea005e89594afe757e8c1080cd9128b4cf8acaf2',
       sea:'3045f1805d2f05e393663da9a9b1e81db73564f31cfa933b26720bc934456986'},
  patch2:{land:'0fcb92c0a27b8fd95228ca7ab61f5aeb9a0f0abbbc5ff00510d1a4e4e09fced0',
          sea:'d58899b60140bde2e85e40cf0e253a4da03abb9a146eb34b7a1637b7d22f1089'}
};
const highland='ornamentum_infantry_british_highlanders_independent';
function collect(edition,side,pool){
  const land=side==='land',ship=land?'':'ship_',prefix=land?'ums_':'sms_';
  const data=api.fragments(identifiers[side],pool,'sf');
  const keys=new Map(data.map(r=>r.row));
  assert.equal(data.length,land?64:62);
  assert.equal(keys.size,data.length);
  assert.equal(new Set(data.map(x=>x.source)).size,1);
  assert.equal(data[0].version,0);
  assert.equal(api.hash(data[0].source.data),digests[edition][side],edition+' '+side);
  function get(k){
    const v=keys.get(k);
    assert(Number.isInteger(v),k);
    return v;
  }
  const list=(land?states:states.slice(1)).map((name,index)=>{
    const key=prefix+name.toLowerCase()+'_threshold_';
    const lower=get(key+'lower'),upper=index?get(key+'upper'):null;
    assert(index?lower<upper:!keys.has(key+'upper'));
    return {name,lower,upper};
  });
  const loss=(land?'ume_concerned_general_':'sme_concerned_admiral_');
  const leader={dead:get(loss+'dead'),recent:get(loss+'died_recently'),fled:get(loss+'fled_recently')};
  const combat=land?{horse:get('fighting_cavalry'),direction:{
    front:get('was_attacked_in_front'),flank:get('was_attacked_in_flank'),rear:get('was_attacked_in_rear')}}
    :{guns:[get('ship_operational_guns_penalty_40'),get('ship_operational_guns_penalty_75')],
      stern:get('sme_concerned_rear_attacked'),fire:get('sme_concerned_on_fire'),mast:get('sme_concerned_demasted')};
  return {land,states:list,leader,waver:get(ship+'waver_base_timeout'),broken:get(ship+'broken_finish_base_timeout'),...combat};
}
function catalogue(){
  const keys=new Map();
  names.walk(names.payload(names.inspect().original),(k,v)=>{
    const match=k.match(/^random_localisation_strings_string_morale_([a-z]+)$/);
    if(!match)return;
    assert(!keys.has(match[1]));
    keys.set(match[1],v);
  });
  for(const name of states)assert.equal(keys.get(name.toLowerCase()),name);
  return [...keys.values()].filter(x=>!states.includes(x)).sort();
}
function study(){
  const base=api.entries('main',game),patch=api.entries('patch2',game);
  const levels=Array.from({length:10},(_,i)=>String(i));
  const tables={};
  for(const [side,format] of [['land','siiiiiiif'],['naval','siiiiif']]){
    const rows=api.fragments('unit_stats_'+side+'_experience_bonuses',base,format);
    assert.deepEqual(rows.map(r=>r.row[0]).sort(),levels);
    const key=side==='land'?'land':'sea';
    tables[key]={DME:collect('DME',key,api.db),patch2:collect('patch2',key,patch)};
  }
  assert.deepEqual(api.get('entity_training_levels','sf').map(r=>r[0]).sort(),training.slice().sort());
  const grades=new Map(training.map(g=>[g,{grade:g,rows:0,discipline:0,impetuous:0}]));
  const invalid=[],ids=new Set();
  for(const {row} of api.land){
    ids.add(row[0]);
    const g=grades.get(row[41]);
    if(!g){invalid.push({key:row[0],grade:row[41]});continue;}
    g.rows++;g.discipline+=row[71];g.impetuous+=row[72];
  }
  assert.deepEqual(invalid,[{key:highland,grade:'well_tained'}]);
  assert.equal(api.unique(api.units,highland).row[1],'Highland Infantry');
  const roster=candidates().map(({key,faction})=>{
    const row=api.unique(api.land,key).row;
    assert(row[1]>0&&row[53]===0&&training.includes(row[41]));
    return {key,faction,men:row[1],grade:row[41],disciplined:Boolean(row[71]),impetuous:Boolean(row[72])};
  });
  assert.equal(roster[0].key,'Osterbottens');
  assert.equal(roster.length,12);
  const flags=[71,72].map(i=>api.land.reduce((n,f)=>n+f.row[i],0));
  return {tables,roster,grades:[...grades.values()],invalid,flags,rows:api.land.length,distinct:ids.size,
    otherLabels:catalogue()};
}
module.exports={study,identifiers,highland};
