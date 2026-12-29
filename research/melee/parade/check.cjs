'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {prepare}=require('./sample.cjs'),{home,id}=require('./build.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const {index,animate}=require('./preview.cjs');
const file=name=>fs.readFileSync(path.join(home,name));
function check(options={}){
  const source=prepare(options),report=JSON.parse(file('measurements.json'));
  assert.equal(report.pack,source.pack);assert.equal(report.revision,source.revision);
  assert.deepEqual([report.width,report.height,report.hz],[720,412,20]);
  for(const [key,c] of Object.entries(source.library))assert.equal(c.hash,report.timings[key].hash);
  assert.deepEqual(source.line.clock,report.line);
  assert.deepEqual(source.line.seams,report.seams);
  assert.deepEqual(report.line.map(([id,f])=>[id,f]),[['walk',0],['halt',20],['shoulder',46],['ready',90],['aim',114],['fire',130]]);
  assert.deepEqual(report.files.map(row=>row.clock.find(v=>v[0]==='fire')[1]),[86,90,94,98]);
  assert.deepEqual(source.ripple.map(t=>t.seams),report.files.map(f=>f.seams));
  assert.equal(source.flute.frames.length,107);assert.equal(source.drum.frames.length,107);
  assert.equal(report.band.drum.filter(x=>x[0]==='playD').length,18);
  assert.equal(Object.keys(report.frames).length,331);
  assert(Object.values(report.margins).every(n=>n>=5));
  for(const name of ['cover.png','players.png'])assert.equal(digest(file(name)),report[name]);
  for(const [s,a,b] of [['line',0,150],['ripple',46,118],['band',0,106]]){
    const seen=new Set();
    for(let i=a;i<=b;i++){
      const name=id(s,i),bytes=file(name);
      const hash=digest(bytes);
      assert.equal(report.frames[name],hash);
      const vp=index(bytes).find(t=>t[0]==='VP8 ')[1];
      assert.equal(vp.readUInt16LE(6),720);assert.equal(vp.readUInt16LE(8),412);
      seen.add(hash);
    }
    assert(seen.size>(b-a)*.95,s+' stalled frames');
  }
  const preview=file('preview.webp');
  const samples=Array.from({length:119},(_,i)=>file(id(i<46?'line':'ripple',i)));
  assert(preview.equals(animate(samples)));
  const frames=index(preview).filter(([tag])=>tag==='ANMF');
  assert.equal(frames.length,119);
  assert(frames.every(([,frame])=>frame.readUIntLE(12,3)===50));
  const html=file('index.html').toString('utf8');
  assert(html.includes(report.revision));
  assert(!/<audio|<video|https?:|data:|\.dds|\.pack|\.anim\b|variant_weighted_mesh/.test(html));
  console.log('Verified 331 local frames, 119 preview frames, four sequences, cue times and '+report.revision+'.');
}
if(require.main===module)check({manifest:process.argv[2],data:process.argv[3]});
module.exports={check};
