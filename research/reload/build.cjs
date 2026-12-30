'use strict';
const assert=require('node:assert/strict');
const {actions}=require('../animation/audit.cjs');
const {verifyCommands}=require('../animation/check-transition.cjs');
const kit=require('../movement/kit.cjs'),plan=require('./plan.cjs');
const slots=['COMBAT_READY_TO_RELOAD_1','COMBAT_READY_TO_RELOAD_2'];
const prep=rows=>rows.filter(r=>slots.includes(r.slot));

function variants({base}){
  const refs=[...base.matchAll(/^COMBAT_READY_TO_RELOAD_([12])\s+filename\s*=\s*"([^"\r\n]+)"/gm)];
  assert.deepEqual(refs.map(r=>r[1]),['1','2']);
  const choose=i=>base.replace(refs[1-i][0],s=>s.replace(refs[1-i][2],()=>refs[i][2]));
  return {Control:base,First:choose(0),Second:choose(1)};
}
function confirm(mode,src,text){
  if(mode==='Control'){
    assert(text===src.base);
    return verifyCommands(mode,src,text);
  }
  assert(['First','Second'].includes(mode));
  const before=actions(src.base),after=actions(text),pool=prep(before);
  assert.equal(before.length,475);assert.equal(after.length,before.length);
  assert.deepEqual(pool.map(c=>c.slot),slots);
  assert.deepEqual(pool.map(c=>c.clip.split('\\').at(-1)),['mus_hg_to_reload_01.anim','mus_hg_to_reload_02.anim']);
  assert(pool.every(c=>c.blend===.65&&src.paths.has(c.clip)));
  const choice=pool[Number(mode==='Second')].clip;
  let changes=0;
  for(const [i,row] of before.entries()){
    const expected={...row};
    if(pool.includes(row)&&row.clip!==choice){
      expected.clip=choice;
      expected.signature=row.signature.replace(row.clip,choice);
      changes++;
    }
    assert.deepEqual(after[i],expected);
  }
  assert.equal(changes,1);
  assert.deepEqual(prep(after).map(r=>r.clip),[choice,choice]);
  // On this build the two names differ at one byte. Reject all other edits,
  // including accidental whitespace and changes the command reader skips.
  const original=Buffer.from(src.base,'latin1'),edited=Buffer.from(text,'latin1');
  assert.equal(original.length,edited.length);
  assert.equal(original.reduce((n,v,i)=>n+Number(v!==edited[i]),0),1);
}
module.exports={...kit('reload',plan,variants,confirm),confirm,slots};
