'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {markers,paths}=require('./index.cjs');
const {sizes,decode,encode}=require('./tga.cjs');
const {navy,paper}=require('./ribbon.cjs');
const {formations}=require('../plan.cjs');
const hash=b=>createHash('sha256').update(b).digest('hex');
function contrast(a,b){
  function luminance(rgb){
    const v=rgb.map(c=>c/255).map(c=>c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4));
    return v[0]*.2126+v[1]*.7152+v[2]*.0722;
  }
  return (luminance(a)+.05)/(luminance(b)+.05);
}
function check(files){
  const snapshot=()=>Array.from(files).filter(([k])=>k.startsWith('ui\\')).map(([k,b])=>[k,hash(b)]);
  const before=snapshot(),original=new Map([...files].filter(([k])=>k.startsWith('ui\\units\\')));
  const result=markers(files);
  assert.deepEqual(snapshot(),before);
  assert.deepEqual(markers(new Map([...original].reverse())),result,'Independent of archive order');
  const changed=new Map(original);
  const first=paths('icons','uplmx_plate_line'),start=original.get(first);
  changed.delete(first);assert.throws(()=>markers(changed),/Missing/);
  changed.set(first,Buffer.from(start));changed.get(first)[50]^=1;
  assert.throws(()=>markers(changed),/original 24/);
  const conflict=new Map(original);
  conflict.set(paths('icons','svea_upl_o1712_1').toUpperCase(),Buffer.alloc(8));
  assert.throws(()=>markers(conflict),/occupied/);
  for(const [at,value] of [[0,1],[2,2],[12,65],[16,24],[17,40],[18,127],[start.length-1,255]]){
    const bad=Buffer.from(start);bad[at]=value;
    assert.throws(()=>decode(bad,'icons'));
  }
  assert.throws(()=>decode(start.subarray(0,start.length-5),'icons'));
  assert.throws(()=>decode(Buffer.concat([start.subarray(0,-26),Buffer.from([0]),start.subarray(-26)]),'icons'));
  const hashes=new Set();
  let changedFraction=0;
  for(const {cards} of formations)for(const c of cards){
    const source=result.sources.get(c.id),stem=result.names.get(c.id);
    assert.equal(source==='uplmx_plate_melee'||source==='uplmx_plate_wall',c.role==='Pikes');
    if(source==='uplmx_plate_drummer')assert.equal(c.music,'drum');
    if(source==='uplmx_plate_captain')assert.equal(c.officer,'captain');
    for(const [kind,[w,h]] of Object.entries(sizes)){
      const base=files.get(paths(kind,source)),current=result.files.get(paths(kind,stem));
      const orig=decode(base,kind),marked=decode(current,kind);
      hashes.add(hash(current));
      assert.equal(marked.w,w);assert.equal(marked.h,h);
      assert(marked.pixels.equals(decode(encode(marked),kind).pixels));
      const oldMask=files.get(paths(kind,source,true)),mask=result.files.get(paths(kind,stem,true));
      assert.notEqual(mask,oldMask);assert(mask.equals(oldMask));
      assert(decode(encode(decode(mask,kind)),kind).pixels.equals(decode(oldMask,kind).pixels));
      assert(base.subarray(0,18).equals(current.subarray(0,18)));
      assert(base.subarray(-26).equals(current.subarray(-26)));
      let visible=0,count=0;
      for(let i=0;i<orig.pixels.length;i+=4){
        const a=orig.pixels[i+3];
        assert.equal(marked.pixels[i+3],a);
        if(a)visible++;
        if(orig.pixels.readUInt32LE(i)===marked.pixels.readUInt32LE(i))continue;
        const x=i/4%w,y=Math.floor(i/4/w);
        assert(kind==='icons'?x>=10&&x<=55&&y>=53&&y<=69:x>=53&&x<227&&y>=180&&y<241);
        assert(a>=250);count++;
      }
      assert(count/visible>.1&&count/visible<.20);
      changedFraction=Math.max(changedFraction,count/visible);
      if(kind==='icons'){
        // Inspect an actual letter stem and its background on each final icon.
        const sample=(x,y)=>Array.from(marked.pixels.subarray((x+y*w)*4,(x+y*w)*4+3));
        assert.deepEqual(sample(c.battalion==='I'?18:15,61),c.battalion==='I'?paper:navy);
        assert.deepEqual(sample(23,61),c.battalion==='I'?navy:paper);
      }
    }
  }
  assert.equal(hashes.size,24);assert.equal(result.files.size,48);
  const proof=hash(JSON.stringify([...result.files].map(([k,b])=>[k,hash(b)])));
  assert.equal(proof,'e856122356b2e83e8b23555a7700331b82c86a7572201d8b03eb7d155a8eb676','Review the changed visual proof');
  const ratio=contrast(paper,navy);
  assert(ratio>10);
  return {uniqueArt:hashes.size,masks:24,minimumPreservedPercent:+((1-changedFraction)*100).toFixed(1),textContrast:+ratio.toFixed(2)};
}
if(require.main===module){
  assert(!process.argv[2]);const files=require('./inputs.cjs').original();
  console.log(check(files));
}
module.exports={check};
