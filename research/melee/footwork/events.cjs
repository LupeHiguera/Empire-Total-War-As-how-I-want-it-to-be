'use strict';
// An animation trigger ID and a position in the compiled sound table are
// different references. Resolve text and trigger times within each edition.
const assert=require('node:assert/strict');
const api=require('../../../build.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const {catalog}=require('../../animation/audit.cjs');
const {header}=require('../../animation/clips.cjs');
const {textEvents,eventList}=require('../../animation/cues.cjs');
const {mods}=require('../build.cjs');

const base='sounds_animation_triggers';
const labels=['footstep_walk','equipment_rattle','footstep_walk','footstep_walk'];
const keys=[716,770,1519,1913];
const history=new Map([[base,['anim']],['patch',['patch','anim']],['patch2',['patch2','patch','anim']]]);
const inc=(r,k,n=1)=>{r[k]=(r[k]||0)+n;};

function pair(files,edition,bytes){
  assert(history.has(edition),'Unreviewed animation bank');
  const from=history.get(edition).find(k=>files.has(k));
  if(!from)return null;
  const names=textEvents(files.get(from)().toString('latin1'));
  const entries=eventList(bytes);
  assert.deepEqual(names.map(x=>x.time),entries.map(x=>x.time),'Sound times disagree within an edition');
  return {from,names,entries};
}
function compare(before,after){
  if(before.names.length!==after.names.length||before.names.some(({name,time},i)=>
    after.names[i].time!==time||after.names[i].name!==name))return null;
  return before.names.map(({name},i)=>({name,old:before.entries[i].id,id:after.entries[i].id}));
}

function catalogues(records,attack,privateTable){
  const byKey=new Map();
  for(const {key,pack,read} of records){
    if(!byKey.has(key))byKey.set(key,new Map());
    const files=byKey.get(key);
    assert(!files.has(pack),'Repeated animation path in one archive');
    files.set(pack,read);
  }
  const summary=Object.fromEntries([...history.keys()].map(k=>[k,{files:0,aligned:0,count:0,walk:0,rattle:0,ids:{}}]));
  const transitions={},unpaired=[],missing=[],high=[];
  let distinct=0,same=0;
  for(const [path,banks] of byKey){
    if(!path.endsWith('.anim_sound_event'))continue;
    const text=byKey.get(path.replace(/\.anim_sound_event$/,'.txt'));
    assert(text&&[...text.keys()].every(k=>['anim','patch','patch2'].includes(k)),'Review new marker source');
    assert([...banks.keys()].every(k=>history.has(k)));
    distinct++;
    let prior;
    for(const edition of history.keys()){
      if(!banks.has(edition))continue;
      const bytes=banks.get(edition)();
      const r=summary[edition],s=pair(text,edition,bytes);
      r.files++;
      if(!s){
        missing.push([edition,path]);
        prior=null;
        continue;
      }
      r.aligned++;r.count+=s.entries.length;
      for(const [i,{name}] of s.names.entries()){
        const id=s.entries[i].id;
        if(![22,29,31].includes(id)&&!['bodyfall_heavy','sword_sheath',...labels].includes(name))continue;
        assert.match(name,/^[a-z_]+$/);
        if(name===labels[0])r.walk++;
        if(name===labels[1])r.rattle++;
        inc(r.ids,id+' '+name);
      }
      if(prior){
        const diff=compare(prior,s);
        if(!diff)unpaired.push(path);
        else{
          same++;
          for(const {name,old,id} of diff)if([22,29,31].includes(old)||[22,29,31].includes(id)){
            inc(transitions,old+'>'+id+' '+name);
          }
        }
      }
      if(path===attack+'_sound_event'){
        assert.deepEqual(s.names.map(v=>v.name),labels);
        assert.deepEqual(s.names.map(v=>v.time),keys);
        // Compare the actual float bits. Dividing 770 by 1000 and
        // re-encoding would round one step below the value on disk.
        const aligned=Buffer.from(bytes);
        if(edition===base)aligned.writeUInt32LE(29,20);
        assert(aligned.equals(privateTable),'Data outside the second trigger ID changed');
        high.push({edition,from:s.from,ids:s.entries.map(v=>v.id),sha:digest(bytes)});
      }
      prior=s;
    }
  }
  // Two campaign paths have no earlier marker text. Do not borrow their
  // patch labels to interpret base IDs or pair the five changed timelines.
  assert.deepEqual(missing.map(([k,v])=>[k,v.split('\\').at(-1)]).sort(),[
    [base,'cam_r_highway_idle4.anim_sound_event'],[base,'cam_r_idle3.anim_sound_event']]);
  assert.deepEqual(high.map(v=>[v.edition,v.from,v.ids]),[
    [base,'anim',[22,31,22,22]],['patch','anim',[22,29,22,22]]]);
  assert.equal(high[1].sha,digest(privateTable));
  assert.equal(high[1].sha,'a04b92dd516b29c0150dbf881f827feb266fa8ca1126b4029410584c893e3513');
  const order=[...history.keys()].map(k=>summary[k]);
  assert.deepEqual(order.map(o=>[o.files,o.aligned,o.count,o.walk,o.rattle]),[
    [2602,2600,12769,5964,1375],[1239,1239,8791,3130,1377],[25,25,42,31,5]]);
  assert.deepEqual(order.map(o=>o.ids),[
    {'22 footstep_walk':5964,'31 equipment_rattle':1375,'29 bodyfall_heavy':623,'33 sword_sheath':8},
    {'22 footstep_walk':3130,'29 equipment_rattle':1377,'21 bodyfall_heavy':625,'31 sword_sheath':8},
    {'22 footstep_walk':31,'29 equipment_rattle':5,'21 bodyfall_heavy':4}]);
  assert.deepEqual(transitions,{'31>29 equipment_rattle':1374,'29>21 bodyfall_heavy':621,
    '22>22 footstep_walk':3112,'33>31 sword_sheath':8});
  assert.equal(unpaired.length,5);
  return {distinct,same,missing:missing.length,unpaired:unpaired.length,summary,transitions,high,labels,keys};
}

// Use only aggregate reference measurements. This installed edition carries
// three extra channels after the translation and quaternion. They vary, so
// the strict decoder for our private clips must not be used or relaxed here.
function reference(bytes,spec){
  assert.equal(digest(bytes),'389cf49f9d14dd5823e9b75ba94097ac01338dcab8e954e7189d571e21d90b4b');
  const {hz,frames,p,stride,bones}=header(bytes);
  assert.deepEqual([hz,frames,stride],[20,41,1640]);
  assert.deepEqual(bones,spec.rig);
  let adjusted=0;
  const poses=Array.from({length:frames},(_,i)=>bones.map((_,j)=>{
    const v=Array.from({length:10},(_,k)=>bytes.readFloatLE(p+i*stride+40*j+4*k));
    const magnitude=Math.hypot(...v.slice(3,7));
    assert(v.every(Number.isFinite)&&magnitude>.9976&&magnitude<1.000001);
    if(Math.abs(1-magnitude)>.0001)adjusted++;
    return v.slice(0,7);
  }));
  // The world transform normalizes each quaternion before use.
  assert.equal(adjusted,99);
  assert.deepEqual(poses[0],spec.frames[0]);
  return {fps:hz,rig:bones,frames:poses};
}
function audit(root,original,handles){
  const [attack]=original.stock.filter(r=>r.slot==='ATTACK_1');
  const packs=['anim',base,'main','patch','patch2','patch3','patch4','patch5',...mods];
  const records=catalog(api,root,packs,handles,key=>key.startsWith('animations\\')&&
    (key===attack.clip||key.endsWith('.anim_sound_event')||key.endsWith('.txt')));
  const raw=records.filter(f=>f.key===attack.clip);
  assert.deepEqual(raw.map(f=>f.pack),['anim']);
  const events=catalogues(records,attack.clip,original.triggers);
  assert.deepEqual(original.cueDifferences,[770]);
  return {events,stock:reference(raw[0].read(),original.spec)};
}
module.exports={audit,pair,compare,keys};
