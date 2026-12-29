'use strict';
const assert = require('node:assert/strict');

function decode(b, entryOnly=false) {
  let at = 0;
  function int() {const x=b.readInt32LE(at); at+=4; return x;}
  function float() {const x=b.readFloatLE(at); at+=4; assert(Number.isFinite(x)); return x;}
  function str() {
    const size = b.readUInt16LE(at)*2; at+=2;
    assert(at+size<=b.length); at+=size;
    return b.toString('utf16le',at-size,at);
  }
  const fps=float(), duration=float(), count=int();
  assert.equal(fps,20); assert.equal(count,41);
  const rig=Array.from({length:count},(_,i)=>{
    const name=str(), parent=int(); assert(parent>=-1 && parent<i);
    return {name,parent};
  });
  const samples=int();
  assert(samples>1 && samples<=256); assert.equal(duration,Math.fround((samples-1)/fps));
  const start=at;
  const frames=Array.from({length:entryOnly?1:samples},()=>rig.map(()=>{
    const t=Array.from({length:10},float);
    assert(Math.abs(Math.hypot(...t.slice(3,7))-1)<0.0001);
    assert(t.slice(7).every(v=>v===Math.fround(0.001)));
    return t.slice(0,7);
  }));
  at=start+40*count*samples;
  const eventCount=int(); assert([2,4].includes(eventCount));
  const events=Array.from({length:eventCount},()=>{
    const fields=int(); assert([2,4].includes(fields));
    return Array.from({length:fields},str);
  });
  assert.deepEqual(events.map(e=>e[0]),['FACE_DOWN','FACE_UP','IMPACT_TIME','IMPACT_POSITION'].slice(-eventCount));
  assert.equal(events.at(-1).length,4);
  assert(events.every(e=>e.slice(1).every(v=>Number.isFinite(Number(v)))));
  assert.equal(at,b.length);
  return {fps,samples,rig,events,frames};
}
function encode({fps,rig,samples,events},frames) {
  const parts=[];
  function num(v,method='writeInt32LE',len=4) {
    assert(Number.isFinite(v));
    const b=Buffer.alloc(len); b[method](v); parts.push(b);
  }
  const f=v=>num(v,'writeFloatLE');
  function str(s){num(s.length,'writeUInt16LE',2);parts.push(Buffer.from(s,'utf16le'));}
  f(fps); f((samples-1)/fps); num(rig.length);
  for(const {name,parent} of rig){str(name);num(parent);}
  assert.equal(frames.length,samples);num(samples);
  for(const frame of frames){
    assert.equal(frame.length,rig.length);
    for(const t of frame){
      assert.equal(t.length,7);
      [...t,0.001,0.001,0.001].forEach(f);
    }
  }
  num(events.length);
  for(const event of events){num(event.length);event.forEach(str);}
  return Buffer.concat(parts);
}
module.exports={decode,encode};
