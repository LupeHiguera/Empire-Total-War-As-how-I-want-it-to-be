'use strict';
// Data and HUD side of the order-path check. Re-run engine/skirmish.py for
// the executable side. No Lua code is loaded or executed here.
const fs=require('node:fs'),assert=require('node:assert/strict');
const api=require('../../build.cjs');
const {catalog}=require('../animation/audit.cjs');
const {game}=require('../company/local.cjs');
const {candidates}=require('../responsiveness/build.cjs');
const {original}=require('./plan.cjs');
const autoClasses=['infantry_irregulars','infantry_light','infantry_skirmishers'];
function inspectRows(){
  const core=api.land.map(({row:r})=>{
    const [key,,category,klass]=api.unique(api.units,r[0]).row;
    return {key,category,klass,flag:r[53],set:r[40]};
  });
  const active=core.filter(u=>u.flag);
  const eligible=active.filter(u=>autoClasses.includes(u.klass));
  const sameDrill=active.filter(u=>u.set==='drill_set_infantry_line');
  const sameClass=active.filter(u=>u.klass==='infantry_line');
  assert.equal(active.length,184);assert.equal(eligible.length,115);
  assert.deepEqual(autoClasses.map(name=>eligible.filter(u=>u.klass===name).length),[29,52,34]);
  assert.equal(sameDrill.length,3);assert(sameDrill.every(u=>eligible.includes(u)));
  assert.equal(sameClass.length,2);assert(sameClass.every(u=>u.set==='drill_set_infantry_light'));
  assert(!active.some(u=>u.klass==='artillery_horse'));
  const national=candidates();
  assert.equal(national.length,12);
  for(const {key} of national){
    assert.deepEqual(core.filter(u=>u.key===key),[{
      key,category:'infantry',klass:'infantry_line',flag:0,set:'drill_set_infantry_line'
    }]);
  }
  assert(national.some(x=>x.key===original));
  return {selected:national.length,landRows:core.length,flagged:active.length,passClass:eligible.length,
    sameClass:sameClass.length,sameDrill:sameDrill.length};
}
function button(bytes){
  assert.equal(api.hash(bytes),'8f6c450f63beee0d753f9ed2dd1249bd4c18f5b104efb2ac6b21cef39b2fcc88');
  assert.equal(bytes.subarray(0,12).toString('hex'),'1b4c75615100010404040400');
  let pos=12;
  const u32=()=>{const n=bytes.readUInt32LE(pos);pos+=4;return n;};
  const take=n=>{assert(pos+n<=bytes.length);pos+=n;return bytes.subarray(pos-n,pos);};
  take(u32());take(12);
  const code=Array.from({length:u32()},u32);
  const constants=Array.from({length:u32()},()=>{
    const type=take(1)[0];
    if(type===4)return take(u32()).subarray(0,-1).toString('latin1');
    assert([0,1,3].includes(type));
    take([0,1,0,4][type]);return null;
  });
  const slots=[];
  for(const [i,ins] of code.entries()){
    if((ins&63)!==9||constants[(ins>>>23)-256]!=='skirmish')continue;
    const read=code[i-2],lookup=code[i-1],index=(lookup>>>14)&511;
    assert((read&63)===5&&constants[read>>>14]==='BattleUI');
    assert((lookup&63)===6&&lookup>>>23===((read>>>6)&255)&&index>=256);
    assert.equal((ins>>>14)&511,(lookup>>>6)&255);
    slots.push(constants[index-256]);
  }
  assert.deepEqual(slots,['Current_Selection_Enable_Skirmish']);
  return slots[0];
}
function installed(){
  const action='ui\\battle ui\\land_battle_orders_scripts\\land_hud_special_ability_button.luac';
  const layouts=['ui\\battle ui\\land_battle_orders','ui\\battle ui\\minimised_lb_orders'];
  const handles=[];
  try{
    const packs=['ui','patch','patch2','patch3','patch4','patch5','DME_darthmod','DME_HUDTRANS'];
    const files=catalog(api,game,packs,handles,k=>k===action||layouts.includes(k));
    const source=files.filter(e=>e.key===action).at(-1);
    assert.equal(source.pack,'patch2');
    for(const k of layouts){
      const bytes=files.filter(e=>e.key===k).at(-1).read();
      assert.equal(bytes.toString('latin1').split('land_hud_special_ability_button.lua').length-1,5);
    }
    const bytes=source.read(),answer=button(bytes);
    const damaged=Buffer.from(bytes);damaged[12]^=1;
    assert.throws(()=>button(damaged));
    return answer;
  }finally{for(const fd of handles)fs.closeSync(fd);}
}
function check(){
  const x=inspectRows(),method=installed();
  console.log('Skirmish orders • '+x.selected+' line representatives, '+x.passClass+' of '+x.flagged+
    ' flagged records match the automatic class filter. HUD mapping '+method+'.');
  console.log('Data and HUD checks only. Run the separate build-specific skirmish.py for engine branches.');
}
module.exports={inspectRows,installed,check};
if(require.main===module)check();
