'use strict';
// Compare the last and first sampled poses at named boundaries. Never export tracks.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const api=require('../../build.cjs'),archive=require('../../coordination/variant.cjs');
const {catalog,actions,tables}=require('../animation/audit.cjs');
const {header,rotate,mul}=require('../animation/clips.cjs');
const {textEvents,eventList,comparison}=require('../animation/cues.cjs');
const {local,game}=require('./local.cjs');
const round=n=>Math.round(n*1e5)/1e5;
const sides=['Left','Right'];
const joints=['Hips','Spine','Spine1','Spine2','Neck','Head',
  ...sides.flatMap(side=>['UpLeg','Leg','Foot','ToeBase','Shoulder','Arm','Forearm','Hand'].map(s=>side+s))];
const feet=sides.map(s=>s+'Foot'),hands=sides.map(s=>s+'Hand');
const steps=['COMBAT_READY_KNEEL_TO_KNEEL_RELOAD','KNEEL_RELOAD','KNEEL_RELOAD_TO_COMBAT_READY_KNEEL'];
const wall='PIKEMEN_CHARGED_';
const names=['man_musket','personality_officer','man_spontoon','personality_drummer','personality_standard_bearer','man_pike'];
const packs=['anim','sounds_animation_triggers','main','patch','patch2','patch3','patch4','patch5','DME_UnitsPack','DME_darthmod'];
function endpoints(b){
  const {p,stride,bones,frames,hz,seconds}=header(b);
  assert.equal(hz,20);assert.equal(bones.length,41);
  const pose=frame=>{
    const list=[],points=Object.create(null);
    for(const [i,bone] of bones.entries()){
      const at=p+frame*stride+40*i;
      const t=[0,4,8].map(d=>b.readFloatLE(at+d)),q=[12,16,20,24].map(d=>b.readFloatLE(at+d));
      const norm=Math.hypot(...q);
      assert(t.every(Number.isFinite)&&Math.abs(norm-1)<.01);
      const parent=list[bone.parent],rotation=q.map(n=>n/norm);
      const point=parent?{q:mul(parent.q,rotation),t:rotate(parent.q,t).map((v,j)=>v+parent.t[j])}:{q:rotation,t};
      list.push(point);
      assert(!Object.hasOwn(points,bone.name));
      points[bone.name]=point.t;
    }
    assert([...joints,'Weapon1'].every(j=>points[j]));
    return points;
  };
  return {first:pose(0),last:pose(frames-1),seconds};
}
function boundary(a,b){
  const d=j=>Math.hypot(...a.last[j].map((x,i)=>x-b.first[j][i]));
  const max=xs=>round(Math.max(...xs.map(d)));
  return {hips:round(Math.abs(a.last.Hips[1]-b.first.Hips[1])),
    body:round(Math.sqrt(joints.reduce((sum,j)=>sum+d(j)**2,0)/joints.length)),
    feet:max(feet),hands:max(hands),weapon:round(d('Weapon1'))};
}
function select(rows,slot){
  const matches=rows.filter(x=>x.slot===slot&&x.clip);
  return [...new Map(matches.map(x=>[x.clip,x])).values()];
}
function access(handles,plates){
  const files=catalog(api,game,packs,handles,k=>k.startsWith('animations\\')&&
    (k.includes('\\animation_tables\\')||k.includes('\\battleconfiguration\\')||k.includes('\\men\\')));
  if(plates)for(const [key,b] of plates)if(key.startsWith('animations\\'))files.push({pack:'Plates',key,read:()=>b});
  const index=new Map(),declarations=[];
  for(const e of files){
    const pool=index.get(e.key)||new Map();
    assert(!pool.has(e.pack));
    pool.set(e.pack,e);index.set(e.key,pool);
    if(e.key.startsWith('animations\\animation_tables\\')&&e.key.endsWith('.txt'))
      declarations.push(...tables(e.read().toString('latin1')).map(t=>({...t,pack:e.pack})));
  }
  const cache=new Map(),variants=new Map();
  const read=(key,source)=>index.get(key)?.get(source)?.read();
  function clip(entry){
    const k=entry.clip;
    if(!cache.has(k)){
      const bucket=index.get(k);
      assert(bucket&&[...bucket.keys()].every(p=>p==='anim'||p==='patch'),k);
      const b=read(k,'patch')||read(k,'anim');
      const a=endpoints(b),name=k.split('\\').at(-1).slice(0,-5);
      const stem=k.slice(0,-5)+'.txt',cue=k+'_sound_event';
      const text=read(stem,'patch')||read(stem,'anim');
      const events=['sounds_animation_triggers','patch'].map(p=>read(cue,p)).map(x=>x&&eventList(x));
      const times=events.some(Boolean)?comparison(textEvents(text.toString('latin1')),...events):null;
      cache.set(k,{...a,name,cues:times?.length??null});
    }
    return cache.get(k);
  }
  function options(key){
    if(!variants.has(key)){
      const choices=new Map();
      for(const t of declarations.filter(t=>t.name===key)){
        if(choices.has(t.signature))continue;
        const rows=t.fragments.flatMap(f=>{
          const k='animations\\battleconfiguration\\'+f+'.txt',pool=index.get(k);
          assert(pool,'Missing command fragment '+f);
          const core=pool.get('DME_darthmod'),other=pool.get('DME_UnitsPack');
          if(core&&other)assert(core.read().equals(other.read()),'DarthMod sources disagree about '+f);
          const source=[...pool.values()].at(-1);
          return actions(source.read().toString('latin1'));
        });
        choices.set(t.signature,rows);
      }
      assert(choices.size>0,'Missing table '+key);
      variants.set(key,[...choices.values()]);
    }
    return variants.get(key);
  }
  return {clip,options};
}
function paths(access){
  const folder=path.join(local,'animation/line-transitions');
  const manifest=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json'),'utf8'));
  assert.equal(manifest.core,api.expected);
  const recipe=mode=>{
    const file='Svea_OsterMotion_'+mode+'_TEST.pack',b=archive.read(path.join(folder,file));
    assert.equal(archive.digest(b),manifest.trials.find(t=>t.file===file).sha256);
    return actions(archive.unpack(b).get('animations\\battleconfiguration\\svea_ost_motion_fragment.txt').toString('latin1'));
  };
  const control=recipe('Control'),input=access.options('man_musket');
  for(const rows of input)for(const slot of steps)assert.deepEqual(select(rows,slot),select(control,slot));
  const data=[];
  for(const mode of ['KneelLong','MatchedLong','KneelShort','MatchedShort']){
    const rows=recipe(mode);
    const selected=steps.map(slot=>{
      const group=select(rows,slot);assert.equal(group.length,1);
      return group[0];
    });
    const clips=selected.map(access.clip),edges=[boundary(clips[0],clips[1]),boundary(clips[1],clips[2])];
    data.push({mode,edges,clips:clips.map(({seconds,name,cues,first,last},i)=>({name,seconds,cues,blend:selected[i].blend,
      enter:round(first.Hips[1]),leave:round(last.Hips[1])})),
      seconds:round(clips.reduce((s,r)=>s+r.seconds,0))});
  }
  return data;
}
function roles(access,custom){
  const result=[];
  const pairs=[['COMBAT_READY_TO_AIM','AIM'],['AIM','FIRE'],['COMBAT_READY_KNEEL_TO_KNEEL_AIM','KNEEL_AIM'],
    ['KNEEL_AIM','KNEEL_FIRE'],[steps[0],steps[1]],[steps[1],steps[2]],[steps[2],'COMBAT_READY_KNEEL']];
  for(const name of custom?[...names,'uplmx_sabre','uplmx_front','uplmx_plain']:names){
    const choices=access.options(name);
    const wallCounts=choices.map(rows=>new Set(rows.filter(r=>r.clip&&r.slot.startsWith(wall)).map(r=>r.slot)).size);
    const edges=pairs.map(([from,to])=>{
      const values=new Map();
      let missing=0;
      for(const rows of choices){
        const a=select(rows,from),b=select(rows,to);
        if(a.length*b.length===0)missing++;
        for(const x of a)for(const y of b)values.set(x.clip+'|'+y.clip,boundary(access.clip(x),access.clip(y)));
      }
      const v=[...values.values()];
      const span=k=>v.length?[Math.min(...v.map(q=>q[k])),Math.max(...v.map(q=>q[k]))]:null;
      return {from,to,missing,pairs:v.length,hips:span('hips'),body:span('body'),feet:span('feet')};
    });
    result.push({name,layouts:choices.length,walls:[...new Set(wallCounts)],edges});
  }
  return result;
}
function survey(plates){
  const handles=[];
  try{
    const reader=access(handles,plates);
    return {paths:paths(reader),roles:roles(reader,!!plates),joints:joints.length};
  } finally {for(const f of handles)fs.closeSync(f);}
}
module.exports={survey,boundary,endpoints};
