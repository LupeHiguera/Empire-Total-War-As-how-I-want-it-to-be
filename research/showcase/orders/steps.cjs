'use strict';
// Compare two recorded movements, the matching sound path and a differently
// named timeline. Export scalar measurements only, never a pose or a sample.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const api=require('../../../build.cjs');
const {catalog,actions}=require('../../animation/audit.cjs');
const {header,markers}=require('../../animation/clips.cjs');
const {textEvents,eventList}=require('../../animation/cues.cjs');
const {world}=require('../../melee/motion.cjs');
const {attack,summarize}=require('../../melee/footwork/foley.cjs');
const {pose}=require('../rig.cjs');
const {readStable}=require('../../replays/reader.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const {game,root}=require('../../company/local.cjs');
const stem='animations\\men\\musket\\mus_grenadier\\mus_grenadier';
const conf='animations\\battleconfiguration\\';
const base='sounds_animation_triggers';
const clipSHA={anim:'b929986102d76ab44dba425a2362f9c2a5881f36ad009ae916f99d26ae7edcf6',
  patch:'9143a5a974c3bb0778d31d60df09b4e5f479b04172898f82902018f111b32ee7'};
const horizontal=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const mm=v=>Math.round(v*1000);
const tags={hand_grab:[28,28],footstep_walk:[22,22],footstep_turn:[24,24],equipment_rattle:[31,29]};
function timeline(sheet,before,after){
  const raw=textEvents(sheet.toString('latin1')),lists=[before,after].map(eventList);
  for(const list of lists)assert.deepEqual(list.map(r=>r.time),raw.map(r=>r.time));
  return raw.map(({name,time},i)=>{
    const ids=lists.map(list=>list[i].id);
    assert(Object.hasOwn(tags,name));assert.deepEqual(ids,tags[name]);
    assert(!i||raw[i-1].time<time);
    return {name,time,ids};
  });
}
function directives(bytes){
  const {p,frames,stride}=header(bytes);
  let pos=p+frames*stride;
  const count=()=>{const n=bytes.readUInt32LE(pos);pos+=4;assert(n>0&&n<32);return n;};
  const text=()=>{
    const size=2*bytes.readUInt16LE(pos);pos+=2;
    assert(size>0&&size<100&&pos+size<=bytes.length);
    const s=bytes.toString('utf16le',pos,pos+size);pos+=size;return s;
  };
  const result={};
  for(let n=count();n>0;n--){
    const [name,...args]=Array.from({length:count()},text);
    assert(/^(?:FIRE_POSITION|FIRE_TIME|ON_BONE3|OFF_BONE3)$/.test(name)&&!Object.hasOwn(result,name));
    assert(args.length===(name==='FIRE_POSITION'?3:1)&&args.every(s=>s.trim()&&Number.isFinite(+s)));
    result[name]=args.map(Number);
  }
  assert.equal(pos,bytes.length);
  const mark=markers(bytes);
  assert.equal(result.FIRE_TIME[0],mark.FIRE_TIME);assert.equal(result.FIRE_POSITION[1],mark.FIRE_POSITION_Y);
  if(!result.ON_BONE3&&!result.OFF_BONE3)return null;
  return [result.ON_BONE3[0],result.OFF_BONE3[0]].map(mm);
}
// Distance travelled counts a step out and a step back. End displacement
// can be zero. Between the stored samples, interpolate the measurement.
function remaining(points){
  const d=[0];
  for(let i=points.length-2;i>=0;i--)d.push(d.at(-1)+horizontal(points[i],points[i+1]));
  return d.reverse();
}
function value(samples,at){
  assert(Number.isFinite(at)&&at>=0&&at<=(samples.length-1)*50);
  const k=Math.floor(at/50),t=at/50-k;
  return (1-t)*samples[k]+t*samples[Math.min(k+1,samples.length-1)];
}
function sample(bytes,id,cues){
  assert.equal(digest(bytes),clipSHA[id]);
  const {hz,p,bones,stride,frames}=header(bytes);
  assert.deepEqual([hz,frames,bones.length],[20,id==='anim'?109:133,41]);
  assert.deepEqual([0,11,12,15,18,30].map(k=>bones[k].name),
    ['Hips','LeftFoot','RightFoot','LeftToeBase','RightToeBase','RightHand']);
  const normalized=Buffer.from(bytes);
  let worst=0,error=0;
  const feet=[[],[]],height=[],hips=[];
  for(let i=0;i<frames;i++){
    const rig=bones.map((_,j)=>{
      const start=p+i*stride+j*40;
      const local=Array.from({length:7},(_,n)=>bytes.readFloatLE(start+n*4));
      const m=Math.hypot(...local.slice(3));
      assert(local.every(Number.isFinite)&&Math.abs(m-1)<.01);
      worst=Math.max(worst,Math.abs(m-1));
      for(let n=3;n<7;n++)normalized.writeFloatLE(local[n]/m,start+n*4);
      return local;
    });
    const joint=world(bones,rig).p;
    // The studio solver reads raw quaternion values. Normalize its in-memory
    // copy to apply the same convention as world(), then check every joint.
    pose(normalized,i).forEach(({o},k)=>{
      error=Math.max(error,Math.hypot(...o.map((v,j)=>v-joint[k][j])));
    });
    hips.push(joint[0]);height.push(joint[30][1]);
    for(const [j,ankle,toe] of [[0,11,15],[1,12,18]]){
      feet[j].push(joint[ankle].map((v,d)=>(v+joint[toe][d])/2));
    }
  }
  assert(error<.000002);
  const end=(frames-1)*50,fire=mm(markers(bytes).FIRE_TIME),visible=directives(bytes);
  const wristTop=height.indexOf(Math.max(...height))*50;
  const shift=hips.map(v=>horizontal(v,hips[0]));
  const [left,right]=feet.map(remaining);
  const windows=cues.map(events=>{
    const last=events.filter(c=>c.name.startsWith('footstep_')).at(-1).time;
    if(last>end)return null;
    const at=time=>{
      const spans=[left,right].map(row=>value(row,time));
      return {time,left:mm(spans[0]),right:mm(spans[1]),both:mm(spans[0]+spans[1])};
    };
    return {last,values:[-100,-50,0,50,100].map(delta=>at(last+delta))};
  });
  return {id,frames,end,fire,wristTop,visible,windows,rootEnd:mm(shift.at(-1)),rootMax:mm(Math.max(...shift)),
    wrist:height.map(mm),shift:shift.map(mm),left:left.map(mm),right:right.map(mm),
    checked:bones.length*frames,worst,error};
}
function study(packs,handles){
  const entries=catalog(api,game,packs,handles,k=>k.startsWith(stem)||(k.startsWith(conf)&&k.endsWith('.txt')));
  const clips=entries.filter(e=>e.key.startsWith(stem));
  const read=(k,pack)=>{
    const hit=clips.filter(e=>e.key===stem+k&&e.pack===pack);
    assert.equal(hit.length,1,'Missing or repeated throw record');
    return hit[0].read();
  };
  const configs=entries.filter(r=>r.key.startsWith(conf)),blends={};
  let refs=0,alternate=0;
  for(const {pack,key,read:open} of configs){
    const body=open().toString('latin1').replaceAll('\0','').replace(/\/\/.*$/gm,'');
    refs+=(body.match(/mus_grenadier\.anim/gi)||[]).length;
    alternate+=(body.match(/mus_grenadier_02\.anim/gi)||[]).length;
    if(key!==conf+'musket_fragment.txt')continue;
    const lines=body.split(/\r?\n/).filter(line=>/^\s*GRENADIER\s/i.test(line));
    assert.equal(lines.length,1);
    const [a]=actions(lines[0]);
    assert.equal(a.clip,stem+'.anim');assert.match(a.signature,/\bspecial\s*=\s*grenade\b/i);
    assert(!Object.hasOwn(blends,pack));blends[pack]=a.blend;
  }
  assert.equal(refs,7);assert.equal(alternate,0);
  assert.deepEqual(blends,{anim:.1,DME_UnitsPack:.5,DME_darthmod:.5});
  const cues=['','_02'].map(suffix=>timeline(read(suffix+'.txt','anim'),
    read(suffix+'.anim_sound_event',base),read(suffix+'.anim_sound_event','patch')));
  assert.equal(clips.length,8);
  const motions=['anim','patch'].map(id=>sample(read('.anim',id),id,cues));
  return {configs:configs.length,refs,alternate,blends,cues,motions};
}
function effects(events,kit){
  const title=['Fuse','Fuse','Fuse','Burst','Burst on wood','Flight','Soft ground','Soft ground','Hard ground'];
  const paths=events.flatMap(({paths},i)=>{
    const selected=paths.map(s=>s.toLowerCase().replaceAll('/','\\')).filter(k=>/handgrenade|grenade_land|fuse_lit/.test(k));
    if(!selected.length)return [];
    assert.equal(paths.length,selected.length);
    return [{i,selected}];
  });
  assert.deepEqual(paths.map(s=>s.i),[95,114,230,3457,3458,3529,3560,3561,3562]);
  const all=new Set(paths.flatMap(p=>p.selected));
  assert.equal(all.size,41);
  const file=path.join(root,'Sound/Svea_Battery.pack');
  let battery=null,measures=null;
  if(fs.existsSync(file)){
    assert.equal(fs.realpathSync(file),file);
    const b=readStable(file,16*1024*1024);
    assert.equal(digest(b),'142995c31751be34b8c7c5ba2832d7599b0953d76a1e0b9729fa9d32d94b6b0f');
    // The internal folder "hand grenades" contains a space. Inspect this
    // fixed input with the read-only, size-checked archive visitor. Never
    // relax the naming rules on the showcase writer or extract any path.
    const folder=path.join(root,'Sound'),handles=[];
    try{
      const entries=catalog(api,folder,['Svea_Battery'],handles,()=>true);
      assert.equal(entries.length,39);
      battery=new Map(entries.filter(r=>all.has(r.key)).map(r=>[r.key,r.read()]));
      assert.equal(battery.size,14);
      assert([...battery.values()].every(data=>b.includes(data)));
      assert(readStable(file,16*1024*1024).equals(b));
    }finally{handles.forEach(fd=>fs.closeSync(fd));}
    const samples=keys=>summarize(keys.map(k=>attack(battery.get(k))));
    measures={fuse:samples(paths[0].selected),burst:samples(paths[3].selected)};
  }
  const inKit=kit?[...all].filter(k=>kit.files.has(k)).length:null;
  if(kit)assert.equal(inKit,0);
  const groups=paths.map(({i,selected},j)=>({i,title:title[j],size:selected.length,
    edited:battery?selected.filter(k=>battery.has(k)).length:null}));
  return {inKit,count:all.size,distinct:battery?.size??null,groups,measures};
}
module.exports={study,effects,timeline,remaining,value};
