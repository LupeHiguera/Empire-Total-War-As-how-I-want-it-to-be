'use strict';
// Local mix comparison. Only event metadata is read. Never write to any game archive.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {catalog}=require('../animation/audit.cjs');
const {game}=require('../company/local.cjs');
const {digest}=require('../../coordination/variant.cjs');
const key='sounds_packed\\sound_events';
const versions=[
  ['sound_non_wavefile_data','e5b91b72c00d78fe3791092703d45592d06703570a36b58de8e70c859b5213ec',880,104,167,.5],
  ['patch','15dc3ad979feb08bdbcf532f544dbd70261ae1a3753953f2d4946083e54b8bb9',1130,140,262,.2],
  ['patch2','522fb4fabe85256e2e65a7b235c6f402766f2f82154f3617ce19644261a4439d',1158,140,261,.1]
];
const names=['selected_infantry_line','selected_infantry','group_selected_infantry',
  'move_slow_infantry','move_fast_infantry','group_move_slow','group_move_fast'].map(name=>'unit_voices_'+name);
const oldId=261,newId=265;
function installed(){
  const api=require('../../build.cjs'),handles=[];
  // A second bank under a different name can silently change what the add-on overrides.
  const owners=fs.readdirSync(game).filter(n=>/\.pack$/i.test(n)).map(n=>n.slice(0,-5))
    .filter(n=>api.entries(n,game,true).some(f=>f.name.toLowerCase().replaceAll('/','\\')===key));
  assert.deepEqual(owners.sort(),versions.map(v=>v[0]).sort(),'Check for other active sound event banks first');
  try{
    const banks=catalog(api,game,versions.map(v=>v[0]),handles,k=>k===key);
    assert.equal(banks.length,versions.length);
    const history=[];
    let newest;
    for(const [i,[pack,sha,base,stride,id,gain]] of versions.entries()){
      const b=banks[i].read();
      assert.equal(banks[i].pack,pack);
      assert.equal(digest(b),sha,'Review this edition of '+pack);
      for(const name of names){
        const label=api.str(name),where=b.indexOf(label);
        assert(where>base&&where===b.lastIndexOf(label));
        assert.equal(b.readUInt32LE(where+label.length),id,name);
      }
      const at=base+stride*id;
      assert.equal(b.readFloatLE(at),Math.fround(gain));
      history.push({pack,id,gain,minDistance:Number(b.readFloatLE(at+12).toFixed(2)),maxDistance:b.readFloatLE(at+16)});
      newest=b;
    }
    return {original:newest,history};
  }finally{handles.forEach(fd=>fs.closeSync(fd));}
}
function parse(b){
  assert(Buffer.isBuffer(b)&&b.length===1615248);
  let at=0;
  const u32=()=>{const n=b.readUInt32LE(at);at+=4;return n;};
  function string(){
    const n=b.readUInt16LE(at)*2;at+=2;
    assert(n<=2048&&at+n<=b.length);
    const text=b.toString('utf16le',at,at+n);at+=n;
    return text;
  }
  assert.equal(u32(),43);
  const categories=Array.from({length:43},()=>[string(),u32()]);
  assert.equal(categories[1][0],'unit_voices');
  assert.equal(u32(),6);
  assert.deepEqual(Array.from({length:6},u32),[3,32,28,1,6,4]);
  assert.equal(u32(),327);
  assert.equal(at,1158);
  const settings=Array.from({length:327},()=>{at+=140;return b.subarray(at-140,at);});
  assert.equal(settings[oldId].readFloatLE(0),Math.fround(.1));
  assert.equal(settings[newId].readFloatLE(0),Math.fround(.3));
  assert(settings[oldId].subarray(4).equals(settings[newId].subarray(4)),'Other playback settings differ');
  assert.equal(u32(),3579);
  const events=Array.from({length:3579},()=>{
    const cat=u32();
    assert(cat<categories.length);
    const name=[1,2,31].includes(cat)?string():null;
    const offset=at,id=u32(),count=u32();
    assert(id<settings.length&&count>0&&count<=1024);
    const paths=Array.from({length:count},string);
    return {cat,name,offset,id,paths};
  });
  assert.equal(at,1594774,'Unexpected event table size');
  const targets=names.map(name=>{
    const matches=events.filter(e=>e.name===name);
    assert.equal(matches.length,1,name);
    const row=matches[0];
    assert(row.cat===1&&row.paths.every(p=>/^uk\\actor_?\d+\\.+\.mp3$/.test(p)),name);
    return row;
  });
  return {events,targets};
}
function verify(src,out){
  assert.equal(digest(src),versions.at(-1)[1]);
  const before=parse(src),after=parse(out);
  assert.equal(before.events.filter(e=>e.id===oldId).length,670);
  assert.equal(before.events.filter(e=>e.id===newId).length,1);
  const reverse=Buffer.from(out);
  for(const [i,row] of before.targets.entries()){
    assert.equal(row.id,oldId);
    assert.deepEqual(after.targets[i],{...row,id:newId});
    reverse.writeUInt32LE(row.id,row.offset);
  }
  // Compare the complete stream including unparsed suffix, all other events and every wave reference.
  assert(reverse.equals(src),'Unexpected changes outside the seven selected settings references');
  const differences=[];
  for(let i=0;i<src.length;i++)if(src[i]!==out[i])differences.push(i);
  assert.deepEqual(differences,before.targets.map(e=>e.offset).sort((a,b)=>a-b));
  return {events:before.events.length,changedBytes:differences.length,changed:names.slice(),from:.1,to:.3};
}
function comparison(){
  const {original,history}=installed(),out=Buffer.from(original);
  for(const row of parse(original).targets)out.writeUInt32LE(newId,row.offset);
  const report={history,...verify(original,out),original:digest(original),candidate:digest(out)};
  return {original,out,report};
}
module.exports={comparison,key,verify,parse};
if(require.main===module)console.log(comparison().report);
