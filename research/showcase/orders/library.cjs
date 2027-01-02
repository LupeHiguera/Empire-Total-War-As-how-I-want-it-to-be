'use strict';
// Decode only project speech in the reviewed exhibition and optional
// selection test. The page gets numerical profiles. PCM stays in memory.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const {root}=require('../../company/local.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const {attack}=require('../../melee/footwork/foley.cjs');
const {reference,convert,rate}=require('./signal.js');
const {sourceSHA}=require('./roster.cjs');
const binary=path.join(root,'local/sound/lib/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v9.0.2.exe');
let verified=false;
function available(){
  if(!fs.existsSync(binary))return false;
  if(!verified){
    assert.equal(fs.realpathSync(binary),binary);
    assert.equal(digest(fs.readFileSync(binary)),'3256173f3f8bffd7df12227c68adf68025edb1832273a9530688a7bb1ed8edec');
    verified=true;
  }
  return true;
}
function ffmpeg(input,args){
  assert(available());
  return cp.execFileSync(binary,['-nostdin','-v','error','-threads','1','-filter_threads','1',
    '-protocol_whitelist','pipe',...args,'pipe:1'],{input,timeout:8000,windowsHide:true,maxBuffer:12*1024*1024});
}
function pcm(b){
  assert(b.length>0&&b.length%4===0);
  return new Float32Array(b.buffer,b.byteOffset,b.length/4);
}
function decode(mp3,min=1){
  assert.equal(mp3.toString('hex',0,3),'fffbb0');
  const samples=pcm(ffmpeg(mp3,['-f','mp3','-i','pipe:0','-vn','-t','3','-f','f32le','-ac','1','-ar','44100']));
  assert(samples.length>=44100*min&&samples.length<44100*2.5);
  return convert(samples,44100);
}
function prepare(kit,voices){
  if(!kit||!fs.existsSync(binary))return null;
  assert.equal(digest(kit.bytes),sourceSHA);
  const patterns=[],tracks=new Map();
  const approved=new Set([...kit.files].filter(([k])=>k.startsWith('sw\\')).map(([,b])=>digest(b)));
  assert.equal(approved.size,25);
  for(const {id,mp3,sha} of voices.samples.values()){
    assert.equal(digest(mp3),sha);assert(approved.delete(sha));
    const x=decode(mp3);
    tracks.set(id,x);patterns.push(reference(id,x));
  }
  assert.equal(approved.size,0);
  const shots=[],channels=[0,0];
  for(const [k,b] of kit.files){
    if(!k.startsWith('sfx\\weapons\\muskets\\')||!k.endsWith('.wav'))continue;
    attack(b);
    const ch=b.readUInt16LE(22);assert(ch===1||ch===2);channels[ch-1]++;
    assert.equal(b.readUInt32LE(24),44100);
    const mono=Float32Array.from({length:(b.length-44)/(ch*2)},(_,i)=>{
      const offset=44+2*i*ch,a=b.readInt16LE(offset);
      return ch===1?a/32768:(a+b.readInt16LE(offset+2))/65536;
    });
    shots.push(convert(mono,44100));
  }
  assert.equal(shots.length,25);assert.deepEqual(channels,[12,13]);
  const common=voices.rows.find(r=>r.i===3135).slots[2];
  assert(tracks.has(common));
  return {patterns,tracks,shots,common};
}
// Apply compression only to a synthetic test mix in memory. Mono AAC delay
// is deliberately left in the result. The time comparison allows for it.
function compressed(x,video=false){
  const input=Buffer.from(x.buffer,x.byteOffset,x.byteLength);
  const args=['-f','f32le','-ar',String(rate),'-ac','1','-i','pipe:0'];
  if(video)args.push('-f','lavfi','-i','color=c=black:s=96x54:r=5',
    '-map','1:v','-map','0:a','-shortest','-c:v','libx264','-threads:v','1','-preset','ultrafast');
  args.push('-c:a','aac','-ar','48000','-ac','2','-b:a','96k','-threads:a','1');
  return ffmpeg(input,args.concat(video?['-f','mp4','-movflags','frag_keyframe+empty_moov']:['-f','adts']));
}
function roundtrip(x){
  const b=compressed(x);
  return convert(pcm(ffmpeg(b,['-f','aac','-i','pipe:0','-ac','1','-ar','48000','-f','f32le'])),48000);
}
module.exports={prepare,compressed,roundtrip,available,decode};
