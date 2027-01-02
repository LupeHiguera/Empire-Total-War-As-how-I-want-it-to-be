'use strict';
// Local evidence only. Never retain a path, account name, saved-battle title or command packet.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {readStable,flagSlot,preset,replay,shape}=require('./reader.cjs');
const {compare}=require('./compare.cjs');
const {describeOrders}=require('./orders.cjs');
const key=x=>JSON.stringify(shape(x));
const subject='Osterbottens';
function seat(side){
  const rows=new Map();
  for(const {id,initial,drill,flag} of side.units){
    const k=JSON.stringify([id,initial,drill,flag]);
    const row=rows.get(k)||{id,initial,drill,canSkirmish:flag,count:0};
    row.count++;rows.set(k,row);
  }
  return {human:side.human,faction:side.faction,units:[...rows.values()]};
}
function comparisonStates(group){
  const states=[...group.states.values()];
  const trials=states.map(({game,recordings,patterns},i)=>{
    const units=game.sides.flatMap(s=>s.units).filter(u=>u.id===subject);
    const flag=units.length===1?units[0].flag:null;
    const orders=Array.from(patterns,([note,count])=>({note,count}));
    return {number:i+1,recordings,flag,seats:game.sides.map(seat),orders};
  });
  const pairs=[];
  for(const control of trials.filter(t=>t.flag===0))for(const trial of trials.filter(t=>t.flag===1)){
    const result=compare(states[control.number-1].game,states[trial.number-1].game);
    pairs.push({control:control.number,trial:trial.number,...result});
  }
  return {map:group.map,recordings:group.recordings,distinctStartingStates:trials.length,trials,pairs};
}

function scan(folder,extension,parse,{maxFiles=48,maxBytes=32*1024*1024,maxFile=16*1024*1024}={}){
  const out={seen:0,unsupported:0,deferred:0,available:false,records:[]};
  try{
    const stat=fs.lstatSync(folder);
    if(!stat.isDirectory()||stat.isSymbolicLink())return out;
    const entries=fs.readdirSync(folder,{withFileTypes:true}).filter(e=>e.name.toLowerCase().endsWith(extension));
    out.seen=entries.length;
    const files=[];
    for(const entry of entries){
      if(entry.isSymbolicLink()||!entry.isFile()){out.unsupported++;continue;}
      const file=path.join(folder,entry.name);
      try{
        const s=fs.lstatSync(file);
        assert(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=maxFile);
        files.push({file,size:s.size,time:s.mtimeMs});
      }catch{out.unsupported++;}
    }
    files.sort((a,b)=>b.time-a.time);
    for(const {file,size} of files){
      if(maxFiles<=0||maxBytes<size){out.deferred++;continue;}
      maxFiles--;maxBytes-=size;
      try{
        const bytes=readStable(file,Math.min(size,maxFile));
        assert(bytes.length===size);
        out.records.push(parse(bytes));
      }catch{out.unsupported++;}
    }
    out.available=true;
  }catch{/* Absence is distinct from an empty folder. */}
  return out;
}

function analyze(recordings,presets,land){
  const base=new Map(land.map(x=>[x.row[0],x.row[53]]));
  const unique=new Set(),samples=[],groups=new Map(),target=[];
  let unknown=0,enabled=0;
  for(const game of recordings.records){
    const signature=key(game);
    const group=groups.get(signature)||{map:game.map,recordings:0,states:new Map()};
    group.recordings++;
    const sig=JSON.stringify([game.terrain,game.sides.map(s=>s.units.map(u=>
      [u.initial,u.drill,u.flag,u.statsRest,u.capabilities,u.unitSettings]))]);
    const state=group.states.get(sig)||{game,recordings:0,patterns:new Map()};
    const note=describeOrders(game.orders);
    state.patterns.set(note,(state.patterns.get(note)||0)+1);
    state.recordings++;group.states.set(sig,state);
    groups.set(signature,group);
    for(const side of game.sides)for(const u of side.units){
      unique.add(u.id);enabled+=u.flag;
      if(u.id===subject)target.push({initial:u.initial,drill:u.drill,canSkirmish:u.flag});
      if(base.has(u.id))samples.push({...u,original:base.get(u.id)});
      else unknown++;
    }
  }
  const changed=samples.filter(u=>u.flag!==u.original).length;
  const candidates=samples.length&&new Set(samples.map(u=>u.original)).size===2?
    Object.keys(samples[0].bits).map(Number).filter(i=>samples.every(u=>u.bits[i]===u.original)):[];
  const counts=({records,...rest})=>({...rest,parsed:records.length});
  const compositions=presets.records.map(item=>({
    map:item.map,period:item.period,
    seats:item.sides.map(s=>({faction:s.faction,human:s.human,count:s.units.length,
      single:s.units.length===1?s.units[0].id:null})),
    matchingRosters:groups.get(key(item))?.recordings||0
  }));
  return {
    recordings:counts(recordings),presets:counts(presets),
    groups:[...groups.values()].map(comparisonStates),
    compositions,units:samples.length+unknown,unique:unique.size,enabled,unknown,changed,
    compared:samples.length,matchingBooleanSlots:candidates,
    target,
    notes:[
      'Starting states cover terrain, ordered unit keys, strengths, saved land stats, drills, capabilities and numeric unit settings.',
      'Assigned drills describe the setup. The engine can select a different action against cavalry.',
      'Order counts cover saved requests across the recording. Two end-of-phase markers divide the queue. They do not identify combat start, a particular army, execution or automatic movement.',
      'Counts exclude phase, time and quit controls. An unclassified entry requires review. A missing Skirmish request leaves the active mode unknown.',
      'Preset matches compare map, player side, factions and ordered unit IDs. No timestamp links a preset to a specific replay.',
      'A difference from the installed core can be intentional. A saved flag does not count ranks, prove a charge or show which mod supplied a value.',
      'The supported layouts exclude other modes or versions. Unsupported and deferred files are unscored.'
    ]
  };
}
function inventory(profile,land){
  const pairs=require('../paired/evidence.cjs').collector();
  const data=analyze(scan(path.join(profile,'replays'),'.empire_replay',pairs.parse),
    scan(path.join(profile,'battle_preferences'),'.empire_battle_preferences',preset,
      {maxFiles:64,maxBytes:2**22,maxFile:65536}),land);
  return {...data,paired:pairs.finish()};
}
function summary(r){
  const count=(o,n)=>o.available?o.parsed+'/'+o.seen+' '+n+' parsed ('+o.unsupported+' unsupported, '+o.deferred+' deferred)':n+' unavailable';
  const out=[count(r.recordings,'replays')+'. '+count(r.presets,'presets')+'.'];
  if(r.recordings.parsed){
    out.push(r.units+' saved unit entries, '+r.unique+' distinct keys. '+r.enabled+' entries have Can Skirmish enabled.');
    out.push('Saved slot '+flagSlot+' vs installed core field 53 • '+(r.compared-r.changed)+' agree, '+r.changed+' differ, '+r.unknown+' unknown.');
    if(r.matchingBooleanSlots.length)out.push('Matching boolean positions across both flag states • '+r.matchingBooleanSlots.join(', ')+'.');
  }
  for(const group of r.groups.slice(0,6)){
    out.push(group.trials[0].seats.map(s=>s.faction+' ('+s.units.reduce((n,u)=>n+u.count,0)+')').join(' vs ')+' • '+group.recordings+
      (group.recordings===1?' replay, ':' replays, ')+group.distinctStartingStates+(group.distinctStartingStates===1?' distinct starting state.':' distinct starting states.'));
    for(const row of group.trials[0].orders.slice(0,5))out.push('  Saved orders • '+row.count+' × '+row.note);
    for(const s of group.trials[0].seats){
      const drills=new Map();
      for(const u of s.units)drills.set(u.drill,(drills.get(u.drill)||0)+u.count);
      out.push('  First saved setup • '+(s.human?'player':'AI')+' '+s.faction+' • '+[...drills].map(([d,n])=>n+' × '+d).join(', ')+'.');
    }
  }
  out.push('Österbottens entries in supported replays • '+r.target.length+'.');
  const pairs=r.groups.flatMap(g=>g.pairs);
  if(pairs.length)out.push('Österbottens setup pairs with just the measured flag change • '+
    pairs.filter(row=>row.status==='target flag went from off to on').length+'/'+pairs.length+'.');
  for(const p of r.compositions.slice(0,6))out.push('Preset hint • '+p.period+' '+p.seats.map(s=>s.faction+' '+(s.single||'×'+s.count)).join(' vs ')+
    ' • '+p.matchingRosters+' matching replay rosters.');
  out.push('Saved drills do not establish which ranks fired. Preset age and behavior are unverified. No player or file names retained.');
  return out.join('\n');
}
module.exports={scan,analyze,inventory,summary};
if(require.main===module){
  const {land}=require('../../build.cjs');
  const home=process.env.APPDATA;
  assert(home&&path.isAbsolute(home),'Profile root unavailable');
  const data=inventory(path.join(home,'The Creative Assembly','Empire'),land);
  const output=path.resolve(__dirname,'../../local/coordination');
  fs.mkdirSync(output,{recursive:true});
  function publish(name,content){
    const scratch=path.join(output,randomUUID()+'.tmp');
    fs.writeFileSync(scratch,content,{flag:'wx'});
    fs.renameSync(scratch,path.join(output,name));
  }
  publish('replays.json',JSON.stringify(data,null,2)+'\n');
  publish('replays.html',require('./report.cjs').page(data));
  console.log(summary(data));
}
