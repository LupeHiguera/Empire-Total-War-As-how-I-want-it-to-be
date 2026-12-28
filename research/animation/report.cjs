'use strict';
const fs=require('node:fs'),path=require('node:path');
const output=path.resolve(__dirname,'../../local/animation/line-audit');
const list=a=>a.length?a.map(x=>x===null?'unspecified':x).join(', '):'–';
function render(r){
  const out=['# Swedish infantry motion audit','',r.scope,'',
    '## What to try first','',
    '1. Compare march variety before editing speed. Restore trained walk alternatives in a private trial and hold movement speed and blend settings constant.',
    '2. Compare charge onset with one blend change at a time. Record order, visible acceleration, transition into charge, first body contact and first paired attack separately.',
    '3. On flat ground track the captain, musician slot and flag separately. Check whether the ground, both boots and the torso move together. Repeat with a turn, a halt and a wall order.',
    '','## Musket transitions','',
    'The blend column is the configured blend_in_time. Clip length comes from the file header. Neither measures order delay or the time between shots.',
    '','| Action | Stock variants | DME variants | Stock blend | DME blend | DME clip seconds | Identical ordered references |',
    '|---|---:|---:|---|---|---|---|'];
  for(const k of ['STAND_TO_WALK','WALK_TRAINED_1','WALK_TRAINED_2','WALK_TRAINED_3','WALK_TO_STAND','RUN_TRAINED_1',
    'TURN_LEFT_TRAINED_90','TURN_RIGHT_TRAINED_90','COMBAT_READY_TURN_LEFT_45','COMBAT_READY_TURN_RIGHT_45',
    'STAND_TRAINED_TO_COMBAT_READY','COMBAT_READY_TO_AIM','AIM','FIRE','KNEEL_FIRE','COMBAT_READY_TO_RELOAD_1',
    'COMBAT_READY_TO_RELOAD_2','RELOAD_TO_COMBAT_READY','CHARGE']){
    const {stock:a,dme:b,sameOrderedReferences:same}=r.musket.slots[k];
    out.push('| '+[k,a.variants,b.variants,list(a.blends),list(b.blends),list(b.seconds),same?'yes':'no'].join(' | ')+' |');
  }
  out.push('','## Matched contact and melee','');
  for(const [k,v] of Object.entries(r.musket.combat))out.push('- '+k+' • '+v.changed.length+' of '+v.slots+' normalized commands differ.');
  for(const p of r.musket.pairs)out.push('- '+p.keys.join(' / ')+' • '+p.seconds.join(' / ')+' seconds • '+(p.sameFrameGrid?'equal frame count and sample rate':'check timing'));
  out.push('','## Embedded clip markers','',
    'A dash indicates an absent marker. Zero is a stored value. These DME clip tags cannot establish when a projectile is released or when contact causes damage.',
    '','| Action | FIRE_TIME | FIRE_POSITION Y | IMPACT_TIME | IMPACT_POSITION Y |',
    '|---|---:|---:|---:|---:|');
  for(const [slot,entry] of Object.entries(r.musket.tags)){
    for(const tag of entry.dme)out.push('| '+[slot,tag.FIRE_TIME,tag.FIRE_POSITION_Y,tag.IMPACT_TIME,tag.IMPACT_POSITION_Y].map(x=>x??'–').join(' | ')+' |');
  }
  out.push('','## Command group','',
    '| Unit | Rank and file | Officer | Musician slot | Colours |','|---|---|---|---|---|');
  for(const u of r.roster)out.push('| '+[u.id,u.animation,u.officer.animation,u.musicianSlot.animation,u.standard.animation].join(' | ')+' |');
  out.push('','### Officer table candidates','',
    'Different table definitions can coexist. Matching variant numbers have the same normalized text. File order here is for comparison only.','',
    '| Pack | Table file | Variant | Movement fragment |','|---|---|---:|---|');
  for(const d of r.routes.personality_officer)out.push('| '+[d.pack,d.file,d.variant,d.fragments.find(x=>/^swordsman_(officer|movement)/.test(x))].join(' | ')+' |');
  out.push('','### Idle movement','',
    'Maximum per clip across each slot, in clip coordinates. The lower foot is an approximation from the ankle joints. Floor position, blending and rendered boot contact remain unknown.',
    '','| Fragment | Action | Variants | Hip Y range | Largest hip step | Lower foot Y range | Hip end gap |','|---|---|---:|---:|---:|---:|---:|');
  for(const name of ['swordsman_officer','swordsman_movement','musician','musket']){
    for(const v of r.dme.idles[name].filter(v=>v.variants&&v.slot.startsWith('STAND_TRAINED'))){
      out.push('| '+[name,v.slot,v.variants,v.maxHipRange,v.maxHipStep,v.maxLowerFootRange,v.maxHipEndGap].join(' | ')+' |');
    }
  }
  if(r.control){
    out.push('','### Uppland wall control','',
      'Cards '+r.control.earlyCosts.join(' and ')+' differ in all three command slots and unit ID. Both captains use personality_officer. The musician slot changes from a sword guard to a drummer. These cards compare groups, so a separate one-slot trial would be needed to isolate one role.','',
      'Guard and line clip lengths below apply to the two custom wall tables. A duration difference might be intentional. The engine can scale or interrupt playback.',
      '','| Wall action | Guard seconds | Line seconds | Same frame grid | Guard impact tag | Line impact tag |','|---|---:|---:|---|---:|---:|');
    for(const m of r.control.wall)out.push('| '+[m.slot,m.guardSeconds,m.lineSeconds,m.sameFrameGrid?'yes':'no',m.guardTags?.IMPACT_TIME??'–',m.lineTags?.IMPACT_TIME??'–'].join(' | ')+' |');
  }else out.push('','Optional Uppland pack absent. Wall comparison skipped.');
  out.push('','### Scope','',
    'Checked '+r.stock.clips+' distinct stock and '+r.dme.clips+' distinct DME clip paths in the selected fragments. Counts overlap. The accompanying JSON lists all compared actions and source fragments. No motion tracks or asset files are exported.');
  return out.join('\n')+'\n';
}
function save(r){
  const summary=render(r);
  fs.mkdirSync(output,{recursive:true});
  fs.writeFileSync(path.join(output,'report.md'),summary);
  fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(r,null,2)+'\n');
}
module.exports={save,render};
