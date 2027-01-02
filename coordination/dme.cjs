'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
// Opening and closing DME alone overwrites the launch log. Recognise that
// case narrowly. Never splice saved defaults into a partial or foreign list.
function selection(log,baseline=()=>require('../display/play.cjs').modList()){
  const marker='User Script Entries:';
  if(!log.includes(marker)){
    assert(/-> Mod started/i.test(log)&&/DME launcher closed\./i.test(log)&&
      !/->\s*mod\s+.*\.pack|DME packs in data:/i.test(log),'Unrecognized DarthMod log. Check the selection.');
    const list=baseline().toString('utf16le');
    const names=list.split('\r\n').filter(Boolean).map(s=>{
      const m=/^mod (DME_\w+\.pack);$/i.exec(s);
      assert(m,'Invalid saved mod name');
      return m[1];
    });
    assert(names.length===14&&names.includes('DME_darthmod.pack')&&new Set(names).size===14);
    return {names,saved:true};
  }
  const section=log.split(marker).at(-1);
  assert(section.includes('DME packs in data:'),'Incomplete DarthMod list');
  const commands=section.split('DME packs in data:')[0].split(/\r?\n/).filter(s=>/->\s*mod\b/i.test(s));
  const names=commands.map(s=>{
    const m=/->\s*mod (DME_\w+\.pack);\s*$/i.exec(s);
    assert(m,'Existing script differs from a DarthMod-only list.');
    return m[1];
  });
  assert(names.includes('DME_darthmod.pack')&&new Set(names.map(s=>s.toLowerCase())).size===names.length,
    'Could not verify the latest DarthMod list');
  return {names,saved:false};
}
function mods(data){
  const log=fs.readFileSync(path.join(data,'DME','dme_log.txt'),'utf8');
  const {names,saved}=selection(log);
  if(saved)console.log('DME closed without staging a list. Using the verified 14-pack display baseline.');
  for(const name of names)assert(fs.existsSync(path.join(data,name)),name);
  return names;
}
module.exports={mods,selection};
