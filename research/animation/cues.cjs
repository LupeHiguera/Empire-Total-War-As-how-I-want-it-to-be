'use strict';
// Cross-read the musket command, motion, marker and binary trigger sources.
// This never opens audio samples or touches a game profile.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const api=require('../../build.cjs');
const archive=require('../../coordination/variant.cjs');
const {catalog,actions,tables}=require('./audit.cjs');
const {markers,header}=require('./clips.cjs');
const {measure,statistics}=require('./clearance.cjs');
const settling=require('./settling.cjs');
const {readStable}=require('../replays/reader.cjs');
const privateKey='svea_casualty_02';
const home=path.resolve(__dirname,'../../local/animation/casualties');
const tablePrefix='animations\\animation_tables\\',battle='animations\\battleconfiguration\\';
const movement=battle+'musket_fragment.txt',death=battle+'musket_death_fragment.txt';
const sourceDir=process.argv[2]||path.join(process.env['ProgramFiles(x86)']||'C:/Program Files (x86)',
  'Steam','steamapps/common/Empire Total War/data');
const outcome=['DEATH_STAND_3','DEATH_STAND_4','DEATH_STAND_TRAINED_4','DEATH_MARCH_5',
  'DEATH_RELOAD_2','DEATH_RUN_TRAINED_4','DEATH_CHARGE_1','DEATH_KNEEL_5','DEATH_KNEEL_POISED_1'];
function textEvents(source){
  const clean=source.replace(/^\ufeff/,'').trim();
  if(!clean)return [];
  const rows=clean.split(/\r?\n\s*\r?\n/);
  return rows.map(row=>{
    const m=row.match(/^Marker name:[ \t]*(.*?)[ \t]*\r?\nPosition:\s*(?:(\d+) s)?[ \t]*(?:(\d+) ms)?\s*\r?\nType:\s*Generic\s*$/i);
    assert(m&&(m[2]!==undefined||m[3]!==undefined),'Unrecognized sound marker');
    const time=1000*Number(m[2]||0)+Number(m[3]||0);
    assert(Number.isSafeInteger(time)&&time<600000);
    return {name:m[1].toLowerCase(),time};
  });
}
function eventList(b){
  assert(Buffer.isBuffer(b)&&b.length>=8&&b.readUInt32LE(0)===1,'Unexpected cue version');
  const n=b.readUInt32LE(4);
  assert(n<=512&&b.length===8+n*8,'Invalid sound-event count');
  return Array.from({length:n},(_,i)=>{
    const v=b.readFloatLE(8+i*8);
    assert(v>=0&&v<600,'Invalid cue time');
    return {time:Math.round(v*1000),id:b.readUInt32LE(12+i*8)};
  });
}
function comparison(tags,base,patch){
  const active=patch||base;
  for(const group of [base,patch])if(group)assert.deepEqual(group.map(r=>r.time),tags.map(r=>r.time),'Marker/event times disagree');
  return tags.map((r,i)=>({...r,id:active?.[i].id??null,changed:!!(base&&patch&&patch[i].id!==base[i].id)}));
}
function sources(root,handles){
  const packs=['anim','sounds_animation_triggers','main','patch','patch2','patch3','patch4','patch5','DME_UnitsPack','DME_darthmod'];
  const refs=catalog(api,root,packs,handles,(k)=>k.startsWith('animations\\')&&
    (k===movement||k===death||k.startsWith(tablePrefix)||k.includes(privateKey)||
      k.startsWith('animations\\men\\')||k.startsWith('animations\\matched_combat\\')));
  const store=new Map();
  for(const entry of refs){
    assert(!entry.key.includes(privateKey),'Unexpected installed experiment path');
    const sources=store.get(entry.key)||new Map();
    assert(!sources.has(entry.pack),'Duplicate file in '+entry.pack);
    sources.set(entry.pack,entry);store.set(entry.key,sources);
  }
  const read=(key,pack)=>store.get(key)?.get(pack)?.read();
  assert.deepEqual([...store.get(death).keys()],['anim']);
  const dme=read(movement,'DME_darthmod');
  assert(dme.equals(read(movement,'DME_UnitsPack')));
  const originals=refs.filter(e=>e.key.startsWith(tablePrefix)&&e.key.endsWith('.txt'))
    .flatMap(e=>tables(e.read().toString('latin1')));
  assert(originals.every(item=>item.name!==privateKey&&!item.fragments.includes(privateKey+'_deaths')));
  const signatures=new Set(originals.filter(t=>t.name==='man_musket').map(t=>t.signature));
  assert.equal(signatures.size,1);
  const active=actions(dme.toString('latin1')),stock=actions(read(movement,'anim').toString('latin1'));
  const deaths=actions(read(death,'anim').toString('latin1'));
  assert.equal(deaths.length,102);assert.equal(active.length,475);
  const group=new Map();
  for(const row of [...active,...deaths]){
    assert(row.clip&&!row.cancel);
    const list=group.get(row.clip)||[];
    list.push(row);group.set(row.clip,list);
  }
  return {group,read,store,stock,deaths,signature:[...signatures][0]};
}
function metrics(source){
  const records=new Map();
  const dictionary=new Map();
  for(const [clip,commands] of source.group){
    const text=clip.replace(/\.anim$/,'.txt'),cue=clip+'_sound_event';
    for(const [key,available] of [[clip,['anim','patch']],[text,['anim','patch']],[cue,['patch','sounds_animation_triggers']]]){
      for(const pack of (source.store.get(key)||new Map()).keys())assert(available.includes(pack),'Review '+key+' in '+pack);
    }
    const b=source.read(clip,'patch')||source.read(clip,'anim');
    assert(b,'Absent source for '+commands[0].slot);
    const h=header(b),tags=markers(b);
    assert(h.hz===20&&h.bones.length===41);
    const duration=(h.frames-1)*50;
    const labels=(source.read(text,'patch')||source.read(text,'anim'))?.toString('latin1')||'';
    const raw=source.read(cue,'sounds_animation_triggers'),override=source.read(cue,'patch');
    const details=comparison(textEvents(labels),raw&&eventList(raw),override&&eventList(override));
    const origin=override?'patch':raw?'base':'none';
    for(const event of details){
      if(event.id===null||!event.name)continue;
      const set=dictionary.get(event.name)||new Set();
      set.add(event.id);dictionary.set(event.name,set);
    }
    const slots=commands.map(r=>r.slot);
    const stock=source.stock.filter(s=>s.clip===clip&&s.slot===commands[0].slot);
    const late=details.filter(r=>r.id!==null&&r.time>duration);
    records.set(clip,{slots,blend:commands[0].blend,stockBlend:stock.length===1?stock[0].blend:null,
      tags,hz:h.hz,duration,origin,details,late,dual:!!raw&&!!override});
  }
  const values=[...records.values()];
  const missing=values.filter(r=>r.details.length&&r.origin==='none').map(r=>({
    slots:r.slots,markers:r.details.length,named:r.details.filter(e=>e.name).length,
    mapped:r.details.filter(e=>dictionary.get(e.name)?.size===1).length
  }));
  const suspect=values.filter(r=>r.late.length);
  const all=values.flatMap(r=>r.details);
  const summary={slots:values.reduce((s,r)=>s+r.slots.length,0),paths:records.size,
    eventPaths:values.filter(r=>r.origin!=='none').length,labels:all.length,
    events:all.filter(e=>e.id!==null).length,dual:values.filter(r=>r.dual).length,
    changed:all.filter(e=>e.changed).length,silent:values.filter(r=>!r.details.length).length,
    over:suspect.length,late:suspect.flatMap(v=>v.late).length,
    moreThanFrame:suspect.reduce((s,v)=>s+v.late.filter(e=>e.time-v.duration>50).length,0)};
  return {records,summary,missing};
}
function pair(source,result,measureClip){
  const dir=home;
  const file=name=>path.join(dir,name);
  const names=['Control','Trial'].map(k=>'Svea_CasualtyPair_'+k+'_TEST.pack');
  const note=file('validation.json');
  if(!fs.existsSync(note)&&!names.some(k=>fs.existsSync(file(k))))return null;
  const manifest=JSON.parse(fs.readFileSync(note,'utf8'));
  assert.equal(manifest.coverage.coreHash,api.expected);
  const pair=manifest.paired;
  assert.deepEqual(pair.manifests.map(m=>m.name),names);
  assert.equal(pair.alias,privateKey);assert.equal(pair.slots,102);
  const [a,b]=pair.manifests.map(item=>{
    const buf=archive.read(file(item.name));
    assert.equal(archive.digest(buf),item.sha256);
    return buf;
  });
  const reelFile=path.resolve(dir,'../under-fire/Under-fire.html');
  let text=null;
  if(fs.existsSync(reelFile)){
    try{text=readStable(reelFile,2*1024*1024).toString('utf8');}catch{/* Optional preview unavailable. */}
  }
  const reel=settling.reel(text,pair.manifests[1].sha256,outcome);
  const before=archive.unpack(a),after=archive.unpack(b),delta=archive.diff(a,b);
  const table=tablePrefix+privateKey+'.txt',fragment=battle+privateKey+'_deaths.txt';
  const dbKey='db\\unit_stats_land_tables\\000_'+privateKey;
  assert.deepEqual([...before.keys()].sort(),[table,fragment,dbKey].sort());
  assert.equal(after.size,21);
  assert.deepEqual(delta.changed,[fragment]);assert.deepEqual(delta.removed,[]);
  const rows=api.fragments('unit_stats_land',[{name:dbKey,data:after.get(dbKey)}]);
  const units=['Osterbottens','euro_militia_infantry'];
  assert.deepEqual(rows.map(r=>r.row),units.map(key=>api.unique(api.land,key).row.with(9,privateKey)));
  assert.deepEqual(rows.map(r=>r.row.slice(44,46)),units.map(()=>[Math.fround(.85),2]));
  const blocks=tables(after.get(table).toString());
  assert.equal(blocks.length,1);assert.equal(blocks[0].name,privateKey);
  assert.equal(blocks[0].signature.replace(privateKey+'_deaths','musket_death_fragment'),source.signature);
  const old=actions(before.get(fragment).toString()),next=actions(after.get(fragment).toString());
  assert.deepEqual(old,source.deaths);
  assert.deepEqual(old.map(a=>a.slot),next.map(a=>a.slot));
  const seen=[],jobs=[];
  const dimensions=[.85,1.10].flatMap(pitch=>[0,1.8,4.1].map(speed=>({pitch,depth:2,speed})));
  for(const [i,trial] of next.entries()){
    const current=old[i];
    if(current.clip===trial.clip){assert.deepEqual(current,trial);continue;}
    assert.equal(trial.signature.replace(trial.clip,current.clip),current.signature);
    assert(trial.clip.startsWith('animations\\men\\musket\\'+privateKey+'\\'));
    const asset=after.get(trial.clip),cue=after.get(trial.clip+'_sound_event');
    seen.push(trial.clip,trial.clip+'_sound_event');
    const active=source.read(current.clip,'anim');
    assert(!source.read(current.clip,'patch'));
    const h=header(active);
    assert.deepEqual(header(asset),h);
    assert(active.subarray(0,h.p+h.stride).equals(asset.subarray(0,h.p+h.stride)),'Entry pose changed');
    const tail=h.p+h.frames*h.stride;
    assert(active.subarray(tail).equals(asset.subarray(tail)),'Impact or facing tags changed');
    assert(!active.equals(asset),'Control and motion are identical');
    assert(cue.equals(source.read(current.clip+'_sound_event','patch')),'Patch trigger differs');
    const ref=result.records.get(current.clip);
    const heavy=ref.details.filter(e=>e.name==='bodyfall_heavy');
    assert.equal(heavy.length,1);
    assert.deepEqual(eventList(cue),ref.details.map(({time,id})=>({time,id})));
    const landing=heavy[0].time;
    assert.equal(landing,manifest.clips.find(c=>c.slot===trial.slot)?.land);
    const impact=Math.round(ref.tags.IMPACT_TIME*1000);
    const observe=(frames,indices)=>reel.observe(trial.slot,impact,landing,frames,indices);
    jobs.push({slot:trial.slot,impact,landing,
      events:ref.details.length,changed:ref.details.filter(e=>e.changed).length,
      stock:measureClip(active,landing,dimensions),trial:measureClip(asset,landing,dimensions,true,observe)});
  }
  assert.deepEqual(jobs.map(r=>r.slot),outcome);
  assert.deepEqual(seen.sort(),delta.added.sort());
  return {jobs,slots:old.length,paths:new Set(old.map(r=>r.clip)).size,stats:statistics(jobs),
    rest:settling.summarize(jobs),reel:reel.finish(),
    eventCount:jobs.reduce((s,r)=>s+r.events,0),changed:jobs.reduce((s,r)=>s+r.changed,0)};
}
function census(measureClip=measure){
  const handles=[];
  try{
    const source=sources(sourceDir,handles);
    const result=metrics(source);
    const values=[...result.records.values()];
    const focus=values.filter(r=>r.slots.some(s=>['FIRE','KNEEL_FIRE','COMBAT_READY_TO_RELOAD_1',
      'COMBAT_READY_TO_RELOAD_2','RELOAD_1','RELOAD_2','RELOAD_TO_COMBAT_READY','KNEEL_RELOAD',
      'COMBAT_READY_KNEEL_TO_KNEEL_RELOAD','KNEEL_RELOAD_TO_COMBAT_READY_KNEEL'].includes(s)));
    return {summary:result.summary,missing:result.missing,focus,
      issues:values.filter(r=>r.late.length),pair:pair(source,result,measureClip)};
  } finally { for(const fd of handles)fs.closeSync(fd); }
}
module.exports={textEvents,eventList,comparison,census};
