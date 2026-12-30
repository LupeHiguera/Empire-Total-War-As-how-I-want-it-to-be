'use strict';
// Read only the installed motion and marker records needed for this study.
// All positions, orientations and motion data stay in memory.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const api=require('../../build.cjs');
const {game}=require('../company/local.cjs');
const {endpoints,boundary}=require('../company/seams.cjs');
const {catalog,actions,tables}=require('../animation/audit.cjs');
const {textEvents,eventList,comparison}=require('../animation/cues.cjs');
const {header,rotate}=require('../animation/clips.cjs');
const {evaluate}=require('../movement/guards.cjs');
const {band}=require('./timing.js');
const command='animations\\battleconfiguration\\',table='animations\\animation_tables\\';
const tick=50;
const round=n=>Number(n.toFixed(5));
const unique=xs=>[...new Set(xs)];
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const lowest=(rows,key)=>rows.reduce((a,b)=>b[key]<a[key]?b:a);
const normal=s=>s.toLowerCase().replaceAll('/','\\');
function measure(b){
  const meta=header(b);
  assert.equal(meta.hz,1000/tick);assert.equal(meta.bones.length,41);
  assert.equal(meta.bones[1].name,'Weapon1');
  return Array.from({length:meta.frames},(_,frame)=>{
    const {points,q}=evaluate(b,meta,frame);
    const {RightHand:hand,Weapon1:base,Head:head}=points;
    const axis=rotate(q,[1,0,0]),tip=base.map((x,i)=>x+1.14*axis[i]);
    return {ms:frame*tick,head:round(distance(hand,head)),root:round(distance(hand,base)),
      tip:round(distance(hand,tip)),rise:round(axis[1])};
  });
}
function landmarks(samples){
  // Require three successive steep samples. The wider range allows roughly
  // 62° to 79° above horizontal, plus a sample at either end.
  const steep=v=>samples.find((p,i)=>samples[i+2]&&[0,1,2].every(d=>samples[i+d].rise>=v)).ms;
  const up=[steep(.88)-tick,steep(.94),steep(.98)+tick];
  const early=samples.filter(s=>s.ms<up[0]),close=lowest(early,'head');
  assert(close.head<.30);
  const near=early.filter(s=>s.head<=close.head+.04);
  assert.equal(near.length*tick,near.at(-1).ms-near[0].ms+tick);
  const head=[near[0].ms-tick,close.ms,near.at(-1).ms+tick];
  const end=samples.at(-1).ms,rod=[end-2*tick,end,end+2*tick];
  const fraction=band(head,up,rod);
  assert(fraction&&head[0]>0);
  const root=early.find(p=>p.ms>head[2]&&p.root<=.15);
  assert(root&&root.ms<up[0]);
  const muzzle=lowest(samples.filter(s=>s.ms>=up[1]),'tip');
  return {head,up,rod,fraction,root:root.ms,muzzle:muzzle.ms};
}
function schedules(events,clip,blend){
  // These three timing models are report data only. No sound file is written.
  const {samples,marks:{head,root}}=clip;
  assert.deepEqual(events.map(e=>e.name),['musket_prepare','hand_grab','hand_grab',
    'musket_cartridge_tear','musket_powder_pour','human_foley_medium']);
  assert(events.every((e,i)=>Number.isInteger(e.id)&&(!i||events[i-1].time<e.time)));
  const times=events.map(e=>e.time),last=samples.at(-1).ms-tick,first=blend*1000+tick;
  const stretch=times.map(n=>Math.round(n*last/times.at(-1)));
  const gesture=times.slice(0,4).map(n=>Math.round(first+(n-times[0])*(head[1]-first)/(times[3]-times[0])));
  gesture.push(root,last);
  const describe=xs=>xs.map((ms,i)=>{
    const {name,id}=events[i],at=ms>last+tick?null:samples[Math.round(ms/tick)];
    return {ms,name,id,sample:at?.ms??null,head:at?.head??null,root:at?.root??null,tip:at?.tip??null};
  });
  for(const xs of [stretch,gesture]){
    assert.equal(xs.length,times.length);
    assert(xs.every((ms,i)=>ms>blend*1000&&ms<=last&&(!i||ms-xs[i-1]>=100)));
  }
  return {source:describe(times),uniform:describe(stretch),gesture:describe(gesture)};
}
function exposure(texts,key,land){
  const names=new Set(),declarations=[],matches=[];
  for(const item of texts){
    if(item.key.startsWith(table)){
      declarations.push(...tables(item.text));
      continue;
    }
    if(!item.key.startsWith(command)||!normal(item.text).includes(key))continue;
    const rows=actions(item.text).filter(r=>r.clip===key);
    if(!rows.length)continue;
    const name=path.win32.basename(item.key,'.txt');
    names.add(name);
    matches.push({name,pack:item.pack,slots:rows.map(r=>r.slot)});
  }
  // Multiple definitions may exist. Count links under any and every observed
  // declaration separately. Inclusion does not mean the action executes.
  const linked=d=>d.fragments.some(s=>names.has(s.toLowerCase()));
  const candidates=unique(declarations.filter(linked).map(t=>t.name)).sort();
  const all=candidates.filter(n=>declarations.filter(t=>t.name===n).every(linked));
  const count=xs=>land.filter(r=>xs.includes(r.row[9])).length;
  return {references:matches,fragments:[...names].sort(),candidates,all,
    anyRows:count(candidates),allRows:count(all),musketRows:count(['man_musket']),land:land.length};
}
function study({src}){
  const handles=[];
  try{
    const packs=[...src.checked,'sounds_animation_triggers'];
    assert.equal(unique(packs).length,22);
    const rows=actions(src.base);
    const get=key=>{
      const refs=rows.filter(a=>a.slot===key);
      assert.equal(refs.length,1);
      return refs[0];
    };
    const start=[1,2].map(i=>get('COMBAT_READY_TO_RELOAD_'+i));
    const rods=[1,2].map(i=>get('RELOAD_'+i).clip),back=get('RELOAD_TO_COMBAT_READY').clip;
    const fast=start[0].clip.replace('reload_01.anim','reload_fast.anim');
    const low=get('COMBAT_READY_KNEEL_TO_KNEEL_RELOAD').clip;
    assert.equal(low,actions(src.stock).find(v=>v.slot==='COMBAT_READY_KNEEL_TO_KNEEL_RELOAD').clip);
    // The separate long reference is the M11 alternative. Stock also uses fast.
    const high=low.replace('kreload_fast.anim','kreload_01.anim');
    const clips=[...start.map(r=>r.clip),...rods,back,fast,low,high];
    assert.equal(unique(clips).length,8);
    const wanted=new Set(clips.flatMap(k=>[k,k.slice(0,-5)+'.txt',k+'_sound_event']));
    const records=catalog(api,game,packs,handles,k=>wanted.has(k)||
      (k.endsWith('.txt')&&(k.startsWith(command)||k.startsWith(table))));
    const raw=(key,allowed)=>{
      const files=records.filter(e=>e.key===key);
      assert(files.every(e=>allowed.includes(e.pack)),'Review extra source for '+key);
      assert.equal(unique(files.map(r=>r.pack)).length,files.length);
      return Object.fromEntries(files.map(r=>[r.pack,r.read()]));
    };
    const texts=records.filter(e=>e.key.startsWith(command)||e.key.startsWith(table))
      .map(e=>({key:e.key,pack:e.pack,text:e.read().toString('latin1')}));
    const read=key=>{
      const file=raw(key,['anim','patch']),body=file.patch||file.anim;
      const labels=raw(key.slice(0,-5)+'.txt',['anim','patch']);
      const cue=raw(key+'_sound_event',['sounds_animation_triggers','patch']);
      const tags=textEvents((labels.patch||labels.anim)?.toString('latin1')||'');
      const events=comparison(tags,cue.sounds_animation_triggers&&eventList(cue.sounds_animation_triggers),
        cue.patch&&eventList(cue.patch));
      return {body,events,ends:endpoints(body),origin:cue.patch?'patch':cue.sounds_animation_triggers?'base':'none'};
    };
    const files=new Map(clips.map(k=>[k,read(k)]));
    const join=(a,b)=>boundary(files.get(a).ends,files.get(b).ends);
    const toRod=k=>rods.map(r=>join(k,r));
    const preparations=start.map(({clip,blend},i)=>{
      const {body,events,origin}=files.get(clip),samples=measure(body);
      const out={blend,origin,duration:samples.at(-1).ms,samples,marks:landmarks(samples),
        toRod:toRod(clip),toOther:join(clip,start[1-i].clip),events:events.length};
      if(!i){
        assert.equal(origin,'patch');
        out.timing=schedules(events,out,blend);
        out.changed=events.filter(e=>e.changed).length;
      }else {assert.equal(origin,'none');assert.equal(events.length,0);}
      return out;
    });
    const kneeling=[low,high].map(key=>{
      const {body,events}=files.get(key),samples=measure(body);
      return {duration:samples.at(-1).ms,head:lowest(samples,'head').ms,
        markers:events.filter(e=>/cartridge_tear|powder_pour/.test(e.name)).map(e=>{
          const s=samples[Math.round(e.time/tick)];
          return {name:e.name,ms:e.time,sample:s.ms,head:s.head,root:s.root,tip:s.tip};
        })};
    });
    const scope=exposure(texts,start[0].clip,api.land);
    const projection=require('./projection.cjs').studyViews(start.map(s=>files.get(s.clip).body),preparations);
    assert(!texts.some(e=>normal(e.text).includes(fast)));
    const describe=key=>({duration:Math.round(files.get(key).ends.seconds*1000),
      cues:files.get(key).events.map(r=>r.time)});
    return {packs:packs.length,preparations,kneeling,scope,projection,rods:rods.map(key=>({...describe(key),back:join(key,back)})),
      back:describe(back),unused:{...describe(fast),toRod:toRod(fast)}};
  }finally{for(const fd of handles)fs.closeSync(fd);}
}
module.exports={study,landmarks,schedules,exposure};
