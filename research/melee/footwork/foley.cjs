'use strict';
// Inspect only known local, non-musical project recordings. The game supplies
// metadata only. No game samples, playback device, volume or profile access.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const api=require('../../../build.cjs');
const {digest,read,unpack}=require('../../../coordination/variant.cjs');
const {catalog}=require('../../animation/audit.cjs');
const {parse,verify,key}=require('../../uppland/gain.cjs');

const projects=[
  ['Footfalls','Human/',832,56,'60d7c33d3f32f47008e500d15741caf8ee1ec96a0dd70b17ce6d4d77c968b3a5'],
  ['Accoutrements','Human/',55,9,'23839c0944498f0ee6a53091d1d2a8aa4ab1546b2e6b59c6a55d9677ae1f9f0b'],
  ['Arms','',116,20,'77a7b10d69961e50fa2f3aab890d41e6144e37a531514810334279cd9570b64f']
];
const materials=['Coarse gravel','Sand','Earth','Grass','Gravel','Undergrowth','Leaves','Mud','Stone','Snow','Shallow water'];
const gear=['Heavy movement','Medium movement','Light movement','Hand grips'];
const categories=['Blade against flesh','Blade against steel','Blade against wood'];
const normalize=s=>s.toLowerCase().replaceAll('/','\\');

function attack(bytes){
  assert(Buffer.isBuffer(bytes)&&bytes.length>=44&&bytes.length<=2*1024*1024);
  const str=i=>bytes.toString('latin1',i,i+4);
  assert.deepEqual([str(0),str(8),str(12),str(36)],['RIFF','WAVE','fmt ','data']);
  assert.equal(bytes.readUInt32LE(4),bytes.length-8);
  assert.equal(bytes.readUInt32LE(16),16);
  assert.equal(bytes.readUInt16LE(20),1);
  assert.equal(bytes.readUInt16LE(34),16);
  const channels=bytes.readUInt16LE(22),hz=bytes.readUInt32LE(24);
  assert([1,2].includes(channels)&&hz>=8000&&hz<=48000);
  assert.equal(bytes.readUInt16LE(32),2*channels);
  assert.equal(bytes.readUInt32LE(28),hz*2*channels);
  assert.equal(bytes.readUInt32LE(40),bytes.length-44);
  const frames=(bytes.length-44)/(2*channels);
  assert(Number.isInteger(frames)&&frames>0&&frames<=hz*10);
  // Five millisecond blocks, channels summed in power. Normalize to the
  // loudest block of this recording. These are not perceptual thresholds.
  const levels=[];
  let total=0,energy=0,until=0;
  for(let i=0;i<frames;){
    const start=i;
    until=Math.min(frames,Math.round((levels.length+1)*hz/200));
    let block=0;
    for(;i<until;i++)for(let j=0;j<channels;j++){
      const sample=bytes.readInt16LE(44+2*(i*channels+j));
      block+=sample*sample;
    }
    total+=block;
    levels.push({mean:block/(until-start),sum:block});
  }
  assert(total>0,'Empty project recording');
  const peak=Math.max(...levels.map(r=>r.mean));
  const start=db=>levels.findIndex(r=>r.mean>=peak*10**(-db/10))*5;
  const end=levels.findIndex(r=>(energy+=r.sum)>=.95*total);
  assert(end>=0);
  return {soft:start(20),firm:start(12),peak:5*levels.findIndex(v=>v.mean===peak),
    tail:Math.min((end+1)*5,Math.ceil(frames*1000/hz)),duration:Math.ceil(frames*1000/hz)};
}
function extent(rows,key){
  const n=rows.map(r=>r[key]).sort((a,b)=>a-b);
  const k=Math.floor(n.length/2);
  assert(n.length>0&&n.every(Number.isFinite));
  return [n[0],(n[k]+n[n.length-1-k])/2,n.at(-1)];
}
function summarize(rows){
  if(!rows.length)return null;
  const offsets=Object.fromEntries(['soft','firm','peak','tail','duration'].map(k=>[k,extent(rows,k)]));
  return {n:rows.length,...offsets,past54:rows.filter(r=>r.tail>54).length,past87:rows.filter(r=>r.tail>87).length};
}
function loadModules(routes,files){
  const modules=[],waves=new Map();
  for(const [name,subdir,size,groups,sha] of projects){
    const f=path.resolve(__dirname,'../../../Sound',subdir,'Svea_'+name+'.pack');
    if(!fs.existsSync(f))continue;
    assert.equal(fs.realpathSync(f),f);
    const bytes=read(f);
    assert.equal(digest(bytes),sha,'Review '+name+' before analysing local sounds');
    const parts=unpack(bytes);
    assert.equal(parts.size,size);
    const all=new Set(routes.flat());
    let same=0;
    for(const [key,b] of parts){
      assert.equal(key,normalize(key));
      assert(key.endsWith('.wav')&&all.has(key)&&!waves.has(key));
      waves.set(key,b);
      if(files?.has(key)){assert(b.equals(files.get(key)));same++;}
    }
    if(files)assert.equal(same,name==='Arms'?116:0);
    const linked=routes.filter(row=>row.some(s=>parts.has(s))).length;
    assert.equal(linked,groups);
    modules.push({name,size,linked,sha,inKit:files?same:null});
  }
  return {modules,waves};
}

function study(root,handles,files){
  const meta=catalog(api,root,['patch2'],handles,k=>k===key);
  assert.equal(meta.length,1);
  const bank=meta[0].read();
  assert.equal(digest(bank),'522fb4fabe85256e2e65a7b235c6f402766f2f82154f3617ce19644261a4439d');
  const {events}=parse(bank);
  const routes=events.map(t=>t.paths.map(normalize));
  // The seven reply changes are validated independently, byte for byte.
  // The catalogue's zero-based rows below are NOT trigger IDs.
  const changed=files?verify(bank,files.get(key)).changedBytes:null;
  if(files)assert.equal(changed,7);
  assert.deepEqual([22,29,31].map(i=>events[i].cat),[7,7,7]);
  const {modules,waves}=loadModules(routes,files);
  const inKit=s=>files?.has(s);
  const offsets=new Map();
  function lookup(k){
    if(!waves.has(k))return null;
    if(!offsets.has(k))offsets.set(k,attack(waves.get(k)));
    return offsets.get(k);
  }
  const seen=new Set();
  function group(i,title,cat,re){
    const row=events[i];
    assert.equal(row.cat,cat);
    const paths=[...new Set(routes[i])].filter(s=>s!=='placeholder\\silent placeholder\\empty.wav');
    assert(paths.length&&paths.every(s=>re.test(s)));
    for(const key of paths){assert(!seen.has(key));seen.add(key);}
    const sounds=paths.map(lookup).filter(Boolean);
    assert(!sounds.length||sounds.length===paths.length);
    const inPack=files?paths.filter(inKit).length:null;
    return {i,title,settings:row.id,refs:routes[i].length,paths:paths.length,inPack,
      mentions:routes.filter(r=>r.some(p=>paths.includes(p))).length,audio:summarize(sounds)};
  }
  const walk=materials.map((t,i)=>group(i+194,t,9,/\\human_footsteps\\\w+_bootwalk/));
  const moving=gear.map((t,i)=>group(i+117,t,8,/\\human_foley\\/));
  assert.deepEqual(routes[55],routes[56]);
  const contact=categories.map((t,i)=>group([55,57,58][i],t,8,/\\weapons\\bayonet\\/));
  assert.equal(routes[57].at(-1),'placeholder\\silent placeholder\\empty.wav');
  assert.deepEqual(contact.map(r=>[r.paths,r.refs]),[[8,8],[12,13],[8,8]]);
  if(files){
    assert([...moving,...walk].every(r=>r.inPack===0));
    assert(contact.every(r=>r.inPack===r.paths));
  }
  const pool=groups=>summarize(groups.flatMap(r=>routes[r.i].map(lookup).filter(Boolean)));
  return {compiled:events.length,changed,modules,walk,moving,contact,
    pools:[pool(walk),pool(moving.slice(0,3)),pool(contact)],analysed:offsets.size};
}
module.exports={attack,summarize,study};
