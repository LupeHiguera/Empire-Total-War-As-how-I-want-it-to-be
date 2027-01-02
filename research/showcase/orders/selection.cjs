'use strict';
// Give the two otherwise original grenadier paths distinct, pre-existing
// project replies. This is a separate comparison. It keeps the event gain,
// common responses, voice bank index and all original exhibition entries.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pack,unpack,diff,digest}=require('../../../coordination/variant.cjs');
const {readStable}=require('../../replays/reader.cjs');
const {game,save,root}=require('../../company/local.cjs');
const {edit}=require('../../uppland/voices.cjs');
const {key}=require('../../uppland/gain.cjs');
const {exhibition,sourceSHA}=require('./roster.cjs');
const voices=require('./voices.cjs');
const library=require('./library.cjs');
const {reference,scan}=require('./signal.js');
const {empty,place}=require('./check-signal.cjs');

const fingerprint='368f20a138592162f7373e7b6bf13b6bf64b606a991c3a47f5510cae4456e2ae';
const inputs=[
  [12,'49b5ca9cd747ba6bdcf643cc7e4280a850c53dcd805be68534f75a498a1e0fcf',
    'eb29f7e3d6cf055acffd15be15dfd4f5b4ff0ff4a5823dca85030d57860b41a4'],
  [2,'7dc6d9ae79828d22f5606d1c82503958d98c17a9d5ca07e0888066f4c33cc7e1',
    '8f2116a61c016b86616b9eafaf160fe4ae0a45188c47fd5fe8843d32fe64b6fd']
];
const folder=path.join(root,'Sound');
const scripts=path.join(folder,'Generals/Scripts.json');
const factions=path.join(folder,'Factions.csv');
const cue=n=>path.join(folder,'Generals/Cues/staff_sw_'+n+'_select.wav');
function checked(file,sha){
  assert.equal(fs.realpathSync(file),file);
  const b=readStable(file,256*1024);
  assert.equal(digest(b),sha,'Review the changed private selection input before rebuilding');
  return b;
}
function exclusive(events){
  assert.equal(events.length,3579);
  assert.equal(events[3135].name,voices.grenadiers);
  assert.equal(events[3135].id,261);
  const names=events[3135].paths.slice(0,2).map(voices.sw);
  assert(names.every(Boolean)&&new Set(names).size===2);
  for(const name of names){
    const owners=events.flatMap((e,i)=>e.paths.filter(p=>
      p.toLowerCase().replaceAll('/','\\').endsWith(name.slice(2))).map(()=>i));
    assert.deepEqual(owners,[3135],'Shared selection path');
  }
  return names;
}
function build(kit,index,write=false){
  if(!kit||![scripts,factions,...inputs.map(([n])=>cue(n))].every(p=>fs.existsSync(p))||!library.available())return null;
  assert.equal(digest(kit.bytes),sourceSHA);
  assert(kit.files.get(key).equals(index.bank));
  const {slots,gain}=index.rows.find(r=>r.i===3135);
  assert.deepEqual(slots.slice(0,2),['stock','stock']);
  assert(slots.length===6&&slots.slice(2).every(id=>index.samples.has(id)));
  const keys=exclusive(index.events);
  const lines=JSON.parse(checked(scripts,'e9b395439991075129531a59c4c8bb1fe31647a488b2089bb252ed423bb25aad')
    .toString('utf8').replace(/^\uFEFF/,'')).filter(r=>r.bank==='sw');
  const banks=checked(factions,'0d66b783f8ef6299ffe0bb08f9c4e44c8b3de7470bea33e25129b97fb5375ddc')
    .toString('utf8').split(/\r?\n/).map(s=>s.split(',')).filter(r=>r[1]==='sw').map(r=>r[0]);
  assert.deepEqual(banks,['denmark','scandinavian_rebels','sweden']);
  const phrases={};
  for(const r of lines){
    assert.equal(r.stem,'staff_sw_'+r.number);
    const line=r.lines[0];assert(typeof line==='string'&&line.length>1&&line.length<50);
    phrases[r.stem+'_select']=line;
  }
  const files=new Map(kit.files),tracks=new Map(),patterns=[];
  const replies=inputs.map(([n,source,sha],i)=>{
    const file=cue(n),name='staff_sw_'+n+'_select';
    checked(file,source);
    const {b,info}=edit(name);
    assert.equal(digest(b),sha);
    const id=sha.slice(0,12);
    assert(!index.samples.has(id)&&!tracks.has(id)&&!files.has(keys[i]));
    assert(phrases[name]&&info.activeDb>-15&&info.activeDb<-14&&info.peakDb<-2);
    const sample=library.decode(b,.8);
    tracks.set(id,sample);patterns.push(reference(id,sample));files.set(keys[i],b);
    return {id,name,slot:i+1,line:phrases[name],activeDb:info.activeDb,peakDb:info.peakDb};
  });
  const bytes=pack(files);
  assert.equal(digest(bytes),fingerprint);
  assert.deepEqual(diff(kit.bytes,bytes),{added:keys,changed:[],removed:[]});
  const restore=unpack(bytes);
  for(const k of keys)assert(restore.delete(k));
  assert(pack(restore).equals(kit.bytes));
  if(write){
    const p=save('coordination/orders/trials/voices-'+fingerprint.slice(0,16)+'.candidate',bytes,{immutable:true});
    const second=require('../../naval/pack.cjs');
    const after=second.unpack(p);
    assert.equal(after.size,files.size);
    for(const [k,b] of files)assert(after.get(k).equals(b));
    assert(second.pack(after).equals(bytes));
  }
  const summary={sha:fingerprint,size:bytes.length,kept:kit.files.size,added:keys.length,
    gain,banks,events:index.events.length,replies};
  const labels=Object.fromEntries([...index.samples.values()].filter(t=>phrases[t.name]).map(t=>[t.id,phrases[t.name]]));
  return {summary,labels,patterns,tracks};
}
function scene(lib,test,mode){
  const x=empty(9290);
  for(const [i,r] of test.patterns.entries()){
    const take=test.tracks.get(r.id),ms=615+i*3003.8;
    if(mode!=='shots'){
      const part=mode==='fragment'?take.slice(take.length*.32,take.length*.68):
        mode==='reverse'?take.slice().reverse():take;
      place(x,part,ms,.1);
    }
    if(['masked','echo','shots'].includes(mode)){
      place(x,lib.shots[i*8],ms+374,.35);
      place(x,lib.shots[i+14],ms+522,.21);
      if(mode==='echo')place(x,take,ms+42,.022);
    }
  }
  place(x,lib.tracks.get(lib.common),6501,.3);
  return mode==='aac'?library.roundtrip(x):x;
}
function validate(lib,test){
  const base=lib.patterns,all=base.concat(test.patterns);
  const ids=test.patterns.map(r=>r.id);
  const tests=[];
  // Each fixture also contains one known response shared with the line.
  for(const mode of ['clean','aac','masked','echo','shots','unlisted','reverse','fragment']){
    const result=scan(mode==='unlisted'?base:all,scene(lib,test,mode));
    const positive=['clean','aac','masked','echo'].includes(mode);
    const expected=positive?[...ids,lib.common]:[lib.common];
    assert.deepEqual(result.matches.map(m=>m.id),expected);
    for(const hit of result.matches){
      const ms=hit.id===lib.common?6501:ids.indexOf(hit.id)===0?615:3618.8;
      assert(Math.abs(hit.ms-ms-(mode==='aac'?1024/48:0))<4);
      if(mode==='clean'||mode==='aac')assert(Math.abs(hit.gain-(hit.id===lib.common?-10.46:-20))<.25);
    }
    tests.push({mode,matched:expected.length-1,open:result.matches.filter(m=>m.gain===null).length});
  }
  // Exercise all 25 existing responses as negatives for both additions.
  for(const group of [base.slice(0,13),base.slice(13)]){
    const x=empty(group.length*3100);
    group.forEach((r,i)=>place(x,lib.tracks.get(r.id),3100*i+264.5,.2));
    assert.deepEqual(scan(all,x).matches.map(m=>m.id),group.map(r=>r.id));
    assert.equal(scan(test.patterns,x).matches.length,0);
  }
  return tests;
}
module.exports={build,validate,exclusive,scene};
if(require.main===module){
  const kit=exhibition(),handles=[];
  assert(kit,'The verified exhibition is required');
  try{
    const packs=fs.readdirSync(game).filter(k=>/\.pack$/i.test(k)).map(k=>k.slice(0,-5));
    const index=voices.review(voices.original(handles),kit,packs);
    const trial=build(kit,index);
    assert(trial,'The project recordings and decoder are required');
    const checks=validate(library.prepare(kit,index),trial);
    const written=build(kit,index,true);
    assert.deepEqual(written.summary,trial.summary);
    console.log(written.summary,checks);
  }finally{handles.forEach(fd=>fs.closeSync(fd));}
}
