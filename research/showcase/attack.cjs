'use strict';
// Overlay the new original performance in precisely one existing animation
// slot for this temporary single-player session. No table/idle/trigger edits.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {catalog,tables}=require('../animation/audit.cjs');
const {game}=require('../company/local.cjs');
const {motionKey}=require('../melee/build.cjs');
const {decode}=require('../../animation/codec.cjs');
const {digest}=require('../../coordination/variant.cjs');
const api=require('../../build.cjs');
const target='animations\\men\\musket\\mus_hg_kills\\mus-hg_kill_high_01.anim';
const sha='7debb1659a239d92cbc424ebcd9d54ceb3fb4aebcb500948bcec095918e6d4ac';
function audit(melee){
  const handles=[];
  try{
    const mods=require('../../display/play.cjs').modList().toString('utf16le').trim().split(/\r?\n/).map(line=>{
      assert(/^mod DME_\w+\.pack;$/.test(line));return line.slice(4,-6);
    });
    const names=['anim','main','patch','patch2','patch3','patch4','patch5','sounds_animation_triggers',...mods];
    const data=catalog(api,game,names,handles,k=>k===target||k===target+'_sound_event'||k.startsWith('animations\\')&&k.endsWith('.txt'));
    const clips=data.filter(e=>e.key===target);
    assert.deepEqual(clips.map(e=>e.pack),['anim']);
    const original=clips[0].read(),change=melee.get(motionKey);
    assert.equal(digest(change),sha);
    assert(!change.equals(original));assert.equal(change.length,original.length);
    const a=decode(original,true),b=decode(change,true);
    for(const k of ['fps','samples','rig','events'])assert.deepEqual(b[k],a[k]);
    assert.equal(a.rig.length,41);assert.equal(a.samples,41);
    const cues=data.filter(e=>e.key===target+'_sound_event');
    assert.deepEqual(cues.map(e=>e.pack),['patch','sounds_animation_triggers']);
    assert(cues[0].read().equals(melee.get(motionKey+'_sound_event')));
    const links=[],definitions=[];
    for(const e of data.filter(e=>e.key.endsWith('.txt'))){
      const text=e.read().toString('latin1');
      if(e.key.startsWith('animations\\animation_tables\\'))definitions.push(...tables(text));
      for(const row of text.replaceAll('/','\\').toLowerCase().split(/\r?\n/).filter(r=>r.includes(target))){
        assert.match(row.trim(),/^attack_1\s+filename\s*=/);
        links.push([e.pack,e.key]);
      }
    }
    const groups=['musket_fragment','pitchfork_fragment'];
    const expected=['anim','DME_darthmod','DME_UnitsPack'].flatMap(p=>groups.map(k=>[p,'animations\\battleconfiguration\\'+k+'.txt']));
    assert.deepEqual(links.sort(),expected.sort());
    const controllers=new Set(definitions.filter(f=>groups.some(g=>f.fragments.includes(g))).map(f=>f.name));
    assert(controllers.has('man_musket')&&controllers.has('man_pitchfork'));
    return {target,sha,links,possibleLandRows:api.land.filter(r=>controllers.has(r.row[9])).length,
      alias:false,changedController:false,changedTriggers:false};
  }finally{handles.forEach(fd=>fs.closeSync(fd));}
}
function verifyAttack(files){
  const paths=[...files.keys()].filter(k=>k.toLowerCase().startsWith('animations\\'));
  assert.deepEqual(paths,[target]);assert.equal(digest(files.get(target)),sha);
}
module.exports={target,audit,verifyAttack};
