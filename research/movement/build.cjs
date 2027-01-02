'use strict';
const path=require('node:path'),assert=require('node:assert/strict');
const {actions}=require('../animation/audit.cjs');
const {changes,verifyCommands}=require('../animation/check-transition.cjs');
const kit=require('./kit.cjs');
const ready=text=>actions(text).filter(r=>r.slot==='COMBAT_READY');
function guardText(src,mode){
  // Replace just the quoted reference. Keep line order, weights, blending,
  // equipment and every other command (including the firing flag) unchanged.
  const pool=ready(src.stock),base=ready(src.base);
  assert.equal(pool.length,5);assert.equal(base.length,3);
  const stockNames=[...src.stock.matchAll(/^COMBAT_READY[\t ]+filename[\t ]*=[\t ]*"([^"]+)"/gm)].map(m=>m[1]);
  assert.equal(stockNames.length,5);
  let n=0;
  const out=src.base.replace(/^COMBAT_READY[\t ]+filename[\t ]*=[\t ]*"[^"]+"/gm,line=>{
    const i=n++;
    if(i===2||(i===0&&mode==='Ready'))return line;
    return line.replace(/"[^"]+"/,()=>'"'+stockNames[i]+'"');
  });
  assert.equal(n,3);
  return out;
}
function confirmGuards(src,mode,text){
  const base=actions(src.base),after=actions(text);
  const clips=ready(text);
  assert.deepEqual(clips.map(c=>path.win32.basename(c.clip,'.anim')),
    [mode==='Ready'?'mus_vguard':'mus_hguard','mus_hguard_alt1','mus_hguard_alt4']);
  assert.deepEqual(ready(src.base).map(c=>path.win32.basename(c.clip,'.anim')),
    ['mus_vguard','mus_hguard_alt3','mus_hguard_alt4']);
  assert(clips.every(c=>c.blend===.25&&src.paths.has(c.clip)));
  assert.equal(after.length,475);
  let changed=0;
  for(const [i,r] of base.entries()){
    const next=after[i];
    if(r.slot!=='COMBAT_READY')assert.deepEqual(r,next);
    else{
      assert.equal(next.signature,r.signature.replace(r.clip,next.clip));
      assert.equal(next.slot,r.slot);
      if(next.clip!==r.clip)changed++;
    }
  }
  assert.equal(changed,mode==='Ready'?1:2);
}
function variants(src){
  const configs=changes(src);
  for(const mode of ['Ready','High'])configs[mode]=guardText(src,mode);
  return configs;
}
function confirm(mode,src,text){
  if(['Ready','High'].includes(mode))confirmGuards(src,mode,text);
  else verifyCommands(mode,src,text);
}
module.exports={...kit('movement',require('./plan.cjs'),variants,confirm),confirmGuards};
