'use strict';
// Exercise both archive readers and reject changes outside the single slot.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {build,source,verify,home,motionKey,fragmentKey}=require('./build.cjs');
const {unpack}=require('../naval/pack.cjs');
const {author}=require('./motion.cjs');
const {decode}=require('../../animation/codec.cjs');
const {validate}=require('./validate.cjs');
const result=build(),handles=[];
try{
  const base=source(handles);
  const [a,b]=result.files.map(f=>unpack(path.join(home,f.file)));
  verify(a,base,false);verify(b,base,true);
  assert(!a.has(motionKey));
  const changed=[...a.keys()].filter(k=>!a.get(k).equals(b.get(k)));
  assert.deepEqual(changed,[fragmentKey]);
  const wrong=new Map(b);
  wrong.set(fragmentKey,a.get(fragmentKey));
  assert.throws(()=>verify(wrong,base,true));
  wrong.set(fragmentKey,b.get(fragmentKey));
  wrong.set('animations\\battleconfiguration\\musket_fragment.txt',a.get(fragmentKey));
  assert.throws(()=>verify(wrong,base,true));
  const clip=decode(b.get(motionKey)),motion=author(base.spec);
  const decoded=validate(base.spec,motion,clip);
  assert.deepEqual(decoded.metrics,result.metrics);
  const html=fs.readFileSync(path.join(home,'review.html'),'utf8');
  assert(html.includes(JSON.stringify(decoded)));
  assert(!html.includes('/*MOTION*/')&&!html.includes('/*VIEW*/'));
  assert(!/<script[^>]+src=|https?:\/\//i.test(html));
  const injured=structuredClone(clip);
  injured.events[0][1]='0.70';
  assert.throws(()=>validate(base.spec,motion,injured));
  const drifted=structuredClone(clip);
  drifted.frames[15][0][0]+=.07;
  assert.throws(()=>validate(base.spec,motion,drifted));
  console.log('Bayonet 01 • control and private trial verified by two archive readers. 41 bones × 41 samples. ATTACK_1 only, four patch triggers. Rejected shared override, missing redirect, tag change and pose drift.');
  console.log('Review local/melee/review.html. In-game selection and contact remain unverified.');
}finally{for(const fd of handles)fs.closeSync(fd);}
