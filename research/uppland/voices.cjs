'use strict';
// Edit existing Swedish performances offline. Only the game's event indices
// are inspected. Never copy a voice from the installed game's recordings.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {readStable}=require('../replays/reader.cjs');
const {root,game}=require('../company/local.cjs');
const {catalog}=require('../animation/audit.cjs');
const {digest}=require('../../coordination/variant.cjs');
const ff=path.join(root,'local/sound/lib/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v9.0.2.exe');
const cueRoot=path.join(root,'Sound');
const advance='sw_advance',fast='m_pulse_sw_6',stop='sw_cease';
const acknowledge=['staff_sw_10_select','staff_sw_11_steady','staff_sw_3_select'];
const selected=['staff_sw_3_select','staff_sw_8_select','staff_sw_10_select','staff_sw_6_select','staff_sw_1_select','staff_sw_14_select'];
const encourage=['staff_sw_1_good','m_sw_2'];
const hold=['sw_stand','m_sw_8','m_pulse_sw_7'];
// These are ordered names from the installed sound bank. Read the compiled
// index independently to catch absent or changed random alternatives.
const scripts={
  selected_infantry_line:selected,group_selected_infantry:['staff_sw_15_select'],
  move_slow_infantry:[advance,...acknowledge],move_fast_infantry:[fast,...acknowledge],
  group_move_slow:[advance],group_move_fast:['sw_pace'],
  fire_at_will_off_infantry:[stop,'m_pulse_sw_12'],fire_at_will_off_infantry_sergeant:['m_pulse_sw_13',stop],
  group_fire_at_will_off:[stop,'m_pulse_sw_13'],
  fire_at_will_on_infantry:[...encourage,...acknowledge],
  fire_at_will_on_infantry_sergeant:[...encourage,...acknowledge],
  group_fire_at_will_on:encourage,group_guard_on:hold.slice(0,2),guard_on_infantry:hold,
  guard_on_infantry_sergeant:[...hold,...hold,'m_sw_8']
};
function routes(){
  const api=require('../../build.cjs'),handles=[];
  try{
    const data=catalog(api,game,['sounds','patch2','patch5','DME_Sounds'],handles,
      k=>k.endsWith('sounds_packed\\sound_events')||k.endsWith('sound_events_voices.csv'));
    const contents=q=>data.find(r=>r.key.endsWith(q)).read().toString('latin1').replaceAll('\0','').toLowerCase().replaceAll('\\','/');
    const xml=contents('sound_events_voices.csv').split(/\r?\n/);
    const compiled=contents('sounds_packed\\sound_events');
    const available=new Set(api.entries('voices',game,true).map(e=>e.name.toLowerCase().replaceAll('\\','/')));
    const refs=new Map(),accepted=new Map();let event;
    for(const [s] of compiled.matchAll(/unit_voices_[a-z0-9_]+|uk\/actor[\w\/\- .]+?\.mp3/g)){
      if(s.startsWith('unit_voices_')){event=s.slice(12);if(!refs.has(event))refs.set(event,[]);continue;}
      const item='sw/'+s.slice(3);
      if(event&&available.has(item))refs.get(event).push(item);
    }
    for(const [id,cues] of Object.entries(scripts)){
      const line=xml.find(l=>l.startsWith('"unit_voices_'+id+'",'));
      const paths=[...line.matchAll(/uk\/([^"]+?\.mp3)/g)].map(x=>'sw/'+x[1]).filter(p=>available.has(p)&&compiled.includes('uk/'+p.slice(3)));
      assert.deepEqual(refs.get(id),paths,id);
      assert.equal(paths.length,cues.length,id);
      paths.forEach((p,i)=>{
        const k=p.replaceAll('/','\\');
        assert(!accepted.has(k)||accepted.get(k)===cues[i],'A shared command needs a neutral line');
        accepted.set(k,cues[i]);
      });
    }
    assert.deepEqual(refs.get('selected_infantry'),refs.get('selected_infantry_line').slice(1));
    return accepted;
  }finally{handles.forEach(fd=>fs.closeSync(fd));}
}
function wav(name){
  const dir=name.startsWith('staff_')?'Generals':name.startsWith('m_')?'Morale':'';
  assert(/^[a-z0-9_]+$/.test(name));
  const b=readStable(path.join(cueRoot,dir,'Cues',name+'.wav'),512*1024);
  assert(b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',36,40)==='data');
  assert.deepEqual([20,22,34].map(i=>b.readUInt16LE(i)),[1,1,16]);
  assert.equal(b.readUInt32LE(24),48000);assert.equal(b.readUInt32LE(40),b.length-44);
  return Float64Array.from(new Int16Array(b.buffer,b.byteOffset+44,(b.length-44)/2),n=>n/32768);
}
const rms=x=>Math.sqrt(x.reduce((s,v)=>s+v*v,0)/x.length);
const peak=x=>x.reduce((s,v)=>Math.max(Math.abs(v),s),0);
function active(x,rate){
  const size=rate/50,gate=peak(x)*.032;
  const parts=[];
  for(let at=0;at+size<=x.length;at+=size){
    const value=rms(x.subarray(at,at+size));if(value>gate)parts.push(value);
  }
  assert(parts.length>=10);return rms(parts);
}
const db=v=>Number((20*Math.log10(v)).toFixed(2));
function norm(x){
  // Match 20 ms active speech blocks with a soft knee above -4.7 dBFS.
  let low=0,high=16;
  const apply=(g)=>x.map(v=>{
    const u=Math.abs(v*g);return u<=.58?v*g:Math.sign(v)*(.58+.25*Math.tanh((u-.58)/.25));
  });
  for(let i=0;i<15;i++){
    const g=(low+high)/2;
    if(active(apply(g),48000)<.19)low=g;else high=g;
  }
  return apply((low+high)/2);
}
function run(args,input){
  return execFileSync(ff,['-nostdin','-v','error','-threads','1',...args],{input,windowsHide:true,maxBuffer:2*1024*1024});
}
function edit(name){
  const x=wav(name),y=norm(x),raw=Buffer.alloc(y.length*2);
  y.forEach((v,i)=>raw.writeInt16LE(Math.round(32767*v),2*i));
  const b=run(['-f','s16le','-ar','48000','-ac','1','-i','pipe:0','-c:a','libmp3lame','-ar','44100','-ac','1','-b:a','192k',
    '-write_xing','0','-id3v2_version','0','-f','mp3','pipe:1'],raw);
  assert.equal(b.toString('hex',0,3),'fffbb0');assert.equal(b[3]>>>6,3);
  const pcm=run(['-i','pipe:0','-c:a','pcm_f32le','-f','f32le','pipe:1'],b);
  const z=new Float32Array(pcm.buffer,pcm.byteOffset,pcm.length/4);
  assert(Math.abs(z.length/44100-y.length/48000)<.1);
  const level=db(active(z,44100));
  assert(level>-16&&level<-13&&peak(z)<.97,'Check decoded voice level for '+name+' '+level+' '+peak(z));
  return {b,info:{name,activeDb:level,peakDb:db(peak(z)),atOldPeakDb:db(active(x,48000)*.54/peak(x))}};
}
function mix(files){
  assert.equal(digest(fs.readFileSync(ff)),'3256173f3f8bffd7df12227c68adf68025edb1832273a9530688a7bb1ed8edec','Review the local audio encoder');
  const plan=routes();
  for(const row of require('../../coordination/csv.cjs')(readStable(path.join(cueRoot,'Paths.csv')),'Paths.csv',844)){
    const k=row.path.replaceAll('/','\\');
    if(k.startsWith('sw\\')&&files.has(k)&&!plan.has(k))plan.set(k,row.cue);
  }
  const unique=new Map();
  for(const [k,name] of plan){
    assert(/^sw\\actor_?\d+\\[a-z0-9_\\]+\.mp3$/.test(k),k);
    if(!unique.has(name))unique.set(name,edit(name));
    files.set(k,unique.get(name).b);
  }
  return {paths:plan.size,assigned:Object.fromEntries(plan),levels:[...unique.values()].map(q=>q.info)};
}
module.exports={mix,routes,edit};
if(require.main===module){
  const files=require('./build.cjs').inputs().files;
  const summary=mix(files);console.log(summary.paths);console.table(summary.levels);
}
