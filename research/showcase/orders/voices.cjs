'use strict';
// Count paths by the compiled event owning each reference. The same speech
// file can be used by many events at different settings. Do not read the
// game's voice samples. Only the local author's recordings are measured.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {digest}=require('../../../coordination/variant.cjs');
const {parse,verify,key}=require('../../uppland/gain.cjs');
const {game,local}=require('../../company/local.cjs');
const {readStable}=require('../../replays/reader.cjs');
const {catalog}=require('../../animation/audit.cjs');
const api=require('../../../build.cjs');
const bankSHA='522fb4fabe85256e2e65a7b235c6f402766f2f82154f3617ce19644261a4439d';
const csv='sounds\\events\\sound_events_voices.csv';
const prefix='unit_voices_';
const grenadiers=prefix+'selected_infantry_grenadiers';
const select=k=>k.startsWith(prefix+'selected_infantry');
const norm=s=>s.toLowerCase().replaceAll('/','\\');
const sw=s=>/^uk\\.+\.mp3$/.test(norm(s))?'sw\\'+norm(s).slice(3):null;
const distinct=a=>new Set(a).size;
const gain=(b,id)=>Number(b.readFloatLE(1158+140*id).toFixed(2));
function original(handles){
  const entries=catalog(api,game,['patch2','sounds'],handles,k=>k===key||k===csv);
  const raw=entries.find(e=>e.key===key&&e.pack==='patch2').read();
  const text=entries.find(e=>e.key===csv&&e.pack==='sounds').read();
  assert.equal(digest(raw),bankSHA);
  assert.equal(digest(text),'dca005adbd523fdfa799fde8af4e3c0ca76f079e62168a19cc1929e35bc0098b');
  const sheet=text.toString('latin1').replaceAll('\0','').toLowerCase().replaceAll('/','\\').split(/\r?\n/);
  return {raw,sheet};
}
function aliases(files){
  const samples=new Map(),byPath=new Map();
  if(!files)return {samples,byPath};
  const file=path.join(local,'coordination/replies/3fb55b74e074377c/mix.json');
  let assigned={};
  if(fs.existsSync(file)){
    const b=readStable(file,8192);
    assert.equal(digest(b),'63fb573e313edc875824f912b31375a4353ccaa576fd9347208de9e77e9dd34d');
    assigned=JSON.parse(b).assigned;
    assert.equal(Object.keys(assigned).length,47);
  }
  for(const [k,mp3] of files){
    if(!k.startsWith('sw\\'))continue;
    assert(/^sw\\actor_?\d+\\[a-z0-9_\\]+\.mp3$/.test(k)&&mp3.length<65536);
    const sha=digest(mp3),id=sha.slice(0,12),name=assigned[k]||'take_'+id.slice(0,6);
    assert(/^[a-z0-9_]{1,40}$/.test(name));
    if(!samples.has(id))samples.set(id,{id,sha,name,paths:0,mp3});
    const item=samples.get(id);
    assert(item.sha===sha&&item.name===name);
    item.paths++;byPath.set(k,id);
  }
  assert.equal(samples.size,25);assert.equal(byPath.size,47);
  return {samples,byPath};
}
function checkOwners(packs,wanted){
  const paths=new Set(),bank=[];
  for(const pack of packs){
    for(const {name} of api.entries(pack,game,true)){
      const k=norm(name);
      if(k===key)bank.push(pack);
      if(!wanted.has(k))continue;
      assert.equal(pack,'voices','Review other owners of these voice references');
      assert(!paths.has(k));paths.add(k);
    }
  }
  assert.deepEqual(bank.sort(),['patch','patch2','sound_non_wavefile_data']);
  return paths;
}
function review(index,kit,packs){
  const {raw,sheet}=index;
  const {samples,byPath}=aliases(kit?.files);
  const bank=kit?kit.files.get(key):raw;
  const settings=kit?verify(raw,bank):null;
  if(kit)assert.equal(settings.changedBytes,7);
  const {events}=parse(bank);
  const voice=events.map((r,i)=>({...r,i})).filter(r=>r.cat===1);
  assert.equal(voice.length,763);assert.equal(distinct(voice.map(r=>r.name)),voice.length);
  const wanted=new Set(voice.flatMap(r=>r.paths.map(sw).filter(Boolean)));
  const present=checkOwners(packs,wanted);
  for(const k of byPath.keys())assert(present.has(k));
  const totals={events:voice.length,paths:present.size,referenced:0,editedRows:0,editedRefs:0,
    editedPaths:byPath.size,takes:samples.size,atOriginal:0,louder:0,selection:0,
    total:0,available:0,edited:0,missing:0,full:0,partial:0,none:0,complete:0,
    csvDifferent:0,csvAvailableDifferent:0};
  const rows=[],pathsUsed=[],managed=[];
  const seen=new Map();
  const retain=/^unit_voices_(?:group_selected_infantry|(?:group_move|move)_(?:slow|fast)(?:_infantry)?|shot_type_grenade(?:_infantry(?:_sergeant)?)?|fire_at_will_on_infantry(?:_grenadiers|_sergeant_grenadiers_sergeant)?)$/;
  for(const r of voice){
    const keys=r.paths.map(sw);
    const take=keys.map(k=>present.has(k)?byPath.get(k)||null:null);
    const counts={refs:keys.length,available:keys.filter(k=>present.has(k)).length,
      edited:kit?take.filter(Boolean).length:null};
    const selected=select(r.name);
    totals.referenced+=counts.available;
    if(counts.edited){
      assert([261,265].includes(r.id));totals.editedRows++;totals.editedRefs+=counts.edited;
      if(r.id===261)totals.atOriginal++;else totals.louder++;
      for(const id of new Set(take.filter(Boolean))){
        if(!seen.has(id))seen.set(id,[]);
        seen.get(id).push(r.i);
      }
    }
    let mismatch=false;
    if(selected){
      assert(keys.every(Boolean)&&new Set(keys).size===keys.length);
      const rawRow=sheet.filter(s=>s.startsWith('"'+r.name+'",'));
      assert.equal(rawRow.length,1);
      const inSheet=Array.from(rawRow[0].matchAll(/uk\\[^"]+?\.mp3/g),m=>sw(m[0]));
      if(keys.join()!==inSheet.join())totals.csvDifferent++;
      mismatch=keys.filter(k=>present.has(k)).join()!==inSheet.filter(k=>present.has(k)).join();
      if(mismatch)totals.csvAvailableDifferent++;
      totals.selection++;totals.total+=keys.length;totals.available+=counts.available;
      pathsUsed.push(...keys);
      if(counts.available<counts.refs)totals.missing++;
      if(kit){
        totals.edited+=counts.edited;
        managed.push(...keys.filter(k=>byPath.has(k)));
        if(counts.edited===counts.refs)totals.complete++;
        if(counts.edited===counts.available&&counts.available)totals.full++;
        else if(counts.edited)totals.partial++;
        else totals.none++;
      }
    }
    if(!selected&&!retain.test(r.name)&&!counts.edited)continue;
    assert.match(r.name,/^unit_voices_[a-z0-9_]+$/);
    rows.push({i:r.i,name:r.name.slice(prefix.length),gain:gain(bank,r.id),selected,mismatch,...counts,
      slots:keys.map((k,i)=>!k||!present.has(k)?'missing':take[i]||(kit?'stock':'available'))});
  }
  const all=totals;
  all.unique=distinct(pathsUsed);all.uniqueAvailable=distinct(pathsUsed.filter(k=>present.has(k)));
  all.uniqueEdits=distinct(managed);
  assert.deepEqual([all.selection,all.total,all.available,all.unique,all.uniqueAvailable,all.missing],[93,414,349,109,51,62]);
  assert.deepEqual([all.csvDifferent,all.csvAvailableDifferent],[6,4]);
  const line=rows.find(r=>r.i===3138),wing=rows.find(r=>r.i===3135),pike=rows.find(r=>r.i===3145);
  assert.equal(prefix+wing.name,grenadiers);
  assert.equal(wing.gain,.1);assert.equal(line.gain,kit ? .3 : .1);
  assert.deepEqual(events[3135].paths.slice(2),events[3138].paths.slice(2));
  if(kit){
    assert.deepEqual([all.editedRows,all.editedRefs,all.louder,all.atOriginal],[123,367,7,116]);
    assert.deepEqual([all.edited,all.uniqueEdits,all.full,all.partial,all.none,all.complete],[281,9,57,29,7,1]);
    assert.deepEqual([wing.edited,line.edited,pike.edited],[4,6,1]);
    assert.deepEqual(wing.slots.slice(2),line.slots.slice(2));
    assert.deepEqual(wing.slots.slice(0,2),['stock','stock']);
    assert.equal(seen.size,samples.size);
    for(const item of samples.values())item.rows=seen.get(item.id);
    // No individual clip in this group uniquely determines an order.
    assert(wing.slots.slice(2).every(id=>[3135,3138].every(i=>seen.get(id).includes(i))));
  }
  return {totals,rows,samples,bank,settings,events};
}
function forCall(bank){
  const {events}=parse(bank);
  const selected=events.filter(e=>e.name===grenadiers);
  assert.equal(selected.length,1);
  const [{id,offset}]=selected;
  const change=265;
  assert.equal(id,261);
  assert.equal(gain(bank,id),.1);assert.equal(gain(bank,change),.3);
  // Only the gain differs between these two 140-byte settings.
  const rest=n=>bank.subarray(1158+140*n+4,1158+140*(n+1));
  assert(rest(id).equals(rest(change)));
  return {key,offset,from:id,to:change};
}
module.exports={original,review,forCall,grenadiers,sw};
