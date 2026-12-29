'use strict';
// Local, rigid approximation. Export distances between poses, never transforms.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {catalog,actions}=require('../animation/audit.cjs');
const {header,mul,rotate}=require('../animation/clips.cjs');
const {boundary,endpoints}=require('../company/seams.cjs');
const {game}=require('../company/local.cjs');
const api=require('../../build.cjs');
const ready='COMBAT_READY';
const incoming=[
  ['STAND_TRAINED_TO_COMBAT_READY','Trained halt'],['RELOAD_TO_COMBAT_READY','Standing reload'],
  ['COMBAT_READY_KNEEL_TO_COMBAT_READY','Rise from kneeling'],['AIM_TO_COMBAT_READY','Lower the musket'],
  ['STAND_TO_COMBAT_READY','Standing rest']
];
const outgoing=[
  ['TO_AIM','Raise to aim'],['TO_RELOAD_1','Start reload 1'],['TO_RELOAD_2','Start reload 2'],
  ['TO_COMBAT_READY_KNEEL','Kneel'],['TO_STAND_TRAINED','Trained rest'],['TO_STAND','Standing rest'],
  ['TURN_LEFT_45','Turn left 45°'],['TURN_RIGHT_45','Turn right 45°'],
  ['TURN_LEFT_90','Turn left 90°'],['TURN_RIGHT_90','Turn right 90°'],
  ['TURN_LEFT_180','Turn left 180°'],['TURN_RIGHT_180','Turn right 180°'],
  ['ADVANCE','Advance'],['RETREAT','Retreat'],['STEP_LEFT','Step left'],['STEP_RIGHT','Step right']
].map(([key,name])=>[ready+'_'+key,name]);
const keys=['body','hands','feet','weapon','angle'];
const round=n=>Number(n.toFixed(5));
const norm=q=>{
  const r=Math.hypot(...q);
  assert(Math.abs(1-r)<.01);
  return q.map(x=>x/r);
};
function angle(a,b){
  const q=norm(a),r=norm(b);
  const dot=q.reduce((n,x,i)=>n+x*r[i],0);
  return 2*Math.acos(Math.min(1,Math.abs(dot)))*180/Math.PI;
}
function evaluate(b,meta,f){
  assert(Number.isInteger(f)&&f>=0&&f<meta.frames);
  const list=[],points=Object.create(null),center=Object.create(null);
  for(const [i,{name,parent}] of meta.bones.entries()){
    const at=meta.p+meta.stride*f+i*40;
    const read=k=>b.readFloatLE(at+4*k);
    const v=[0,1,2].map(read),rot=norm([3,4,5,6].map(read));
    assert(v.every(Number.isFinite));
    const prev=list[parent];
    const t=prev?rotate(prev.q,v).map((x,j)=>x+prev.t[j]):v;
    const q=prev?norm(mul(prev.q,rot)):rot;
    list.push({t,q});points[name]=t;
  }
  // Account for horizontal placement by the engine as a separate sensitivity
  // check. Keep vertical movement, heading and all local rotations intact.
  for(const [k,t] of Object.entries(points))center[k]=t.map((x,i)=>x-(i===1?0:points.Hips[i]));
  return {points,center,q:list[1].q};
}
function measure(a,b,kind){
  const d=boundary({last:a[kind]},{first:b[kind]});
  return [d.body,d.hands,d.feet,d.weapon,round(angle(a.q,b.q))];
}
function summary(values){
  return keys.map((_,i)=>Math.max(...values.map(row=>row[i])));
}
// Keep the first time and guard responsible for each reported maximum.
// For a limb, name the side and separate height from horizontal travel.
// These are distances between poses, never the underlying bone coordinates.
function focus(guards,anchor,kind,picks,samples,byFrame,largest){
  return largest.map((value,m)=>{
    const frame=byFrame.findIndex(row=>row[m]===value);
    const guard=picks.find(i=>samples[i][frame][m]===value);
    assert(frame>=0&&guard!==undefined);
    const detail={frame,guard};
    if(m!==1&&m!==2)return detail;
    const variants=['Left','Right'].map(side=>{
      const name=side+(m===1?'Hand':'Foot');
      const delta=guards[guard][frame][kind][name].map((v,i)=>v-anchor[kind][name][i]);
      return {side,horizontal:round(Math.hypot(delta[0],delta[2])),vertical:round(Math.abs(delta[1])),
        length:Math.hypot(...delta)};
    });
    const {side,horizontal,vertical,length}=variants.sort((a,b)=>b.length-a.length)[0];
    assert.equal(Math.round(1e5*length)/1e5,value);
    return {...detail,side,horizontal,vertical};
  });
}
function compare(values,a,b){
  return keys.map((key,j)=>{
    const diff=values.map(r=>round(r[b].worst[j]-r[a].worst[j]));
    return {key,smaller:diff.filter(n=>n<0).length,same:diff.filter(n=>!n).length,
      larger:diff.filter(n=>n>0).length,increase:Math.max(0,...diff),decrease:Math.max(0,...diff.map(x=>-x))};
  });
}
function analyze({src,configs},handles){
  const control=actions(configs.Control),stock=actions(src.stock);
  const pool=rows=>rows.filter(r=>r.slot===ready);
  const unique=[...new Set([...pool(stock),...pool(control)].map(r=>r.clip))];
  assert.equal(unique.length,6);
  const choices=['Control','Ready','High'].map(mode=>pool(actions(configs[mode])).map(v=>unique.indexOf(v.clip)));
  assert.deepEqual(choices,[[5,3,4],[5,1,4],[0,1,4]]);
  const nearby=[];
  for(const [slot,name] of [...incoming,...outgoing]){
    const next=control.filter(v=>v.slot===slot);
    assert.equal(next.length,slot==='COMBAT_READY_ADVANCE'?2:1);
    for(const [i,row] of next.entries())nearby.push({slot,key:row.clip,blend:row.blend,
      name:name+(next.length===1?'':' '+(i+1)),into:slot.endsWith('_TO_COMBAT_READY')});
  }
  assert.equal(nearby.length,22);
  const wanted=new Set([...unique,...nearby.map(n=>n.key)]);
  const cues=new Set(unique.map(k=>k+'_sound_event'));
  const files=catalog(api,game,[...src.checked,'sounds_animation_triggers'],handles,k=>wanted.has(k)||cues.has(k));
  assert(!files.some(r=>cues.has(r.key)),'Review matching guard sound events');
  const cache=new Map();
  let skeleton;
  function read(key){
    if(!cache.has(key)){
      const hits=files.filter(r=>r.key===key);
      assert(hits.length>0&&hits.every(f=>['anim','patch'].includes(f.pack)));
      const bytes=hits.at(-1).read(),m=header(bytes);
      assert(m.hz===20&&m.bones.length===41&&m.frames<=600);
      skeleton??=m.bones;
      assert.deepEqual(m.bones,skeleton);
      assert.deepEqual(skeleton.slice(0,2),[{name:'Hips',parent:-1},{name:'Weapon1',parent:-1}]);
      const first=evaluate(bytes,m,0),last=evaluate(bytes,m,m.frames-1);
      const verify=endpoints(bytes);
      // Compare the absolute measurements with the independent endpoint reader.
      for(const [p,v] of [[first,verify.first],[last,verify.last]]){
        assert.equal(boundary({last:p.points},{first:v}).body,0);
      }
      cache.set(key,{m,bytes,first,last});
    }
    return cache.get(key);
  }
  const guards=unique.map(key=>{
    const {m,bytes}=read(key);
    assert.equal(m.frames,55);assert.equal(m.seconds,2.7);
    return Array.from({length:m.frames},(_,i)=>evaluate(bytes,m,i));
  });
  const data=[],combos=[];
  for(let a=0;a<4;a++)for(let b=a+1;b<5;b++)for(let c=b+1;c<6;c++)combos.push([a,b,c]);
  const all={points:[],center:[]};
  for(const {name,slot,key,into,blend} of nearby){
    const other=read(key),anchor=into?other.last:other.first;
    const item={name,slot,into,blend};
    for(const kind of Object.keys(all)){
      // An entry begins at frame zero. On departure the guard might be
      // interrupted at any sampled phase. Never infer phase probabilities.
      const samples=guards.map(g=>(into?g.slice(0,1):g).map(p=>measure(p,anchor,kind)));
      const worst=samples.map(summary);
      const combine=picks=>summary(picks.map(i=>worst[i]));
      all[kind].push(combos.map(picks=>({worst:combine(picks)})));
      item[kind]=choices.map(picks=>{
        const byFrame=samples[0].map((_,f)=>summary(picks.map(i=>samples[i][f])));
        const largest=combine(picks);
        return {worst:largest,byFrame,peaks:focus(guards,anchor,kind,picks,samples,byFrame,largest)};
      });
    }
    data.push(item);
  }
  const results={};
  for(const [kind,values] of Object.entries(all)){
    const source=combos.findIndex(s=>s.join()===choices[0].slice().sort().join());
    assert(source>=0);
    const alternatives=combos.map((group,i)=>({group,delta:compare(values,source,i)}));
    results[kind]={alternatives,changes:[[0,1],[1,2],[0,2]].map(([a,b])=>compare(data.map(r=>r[kind]),a,b))};
  }
  return {data,choices,results,keys,frames:55,hz:20,commands:nearby.length,guards:guards.length,
    checks:nearby.reduce((n,r)=>n+(r.into?1:55)*guards.length,0),clipNames:unique.map(k=>k.split('\\').at(-1).slice(0,-5))};
}
function study(input){
  const handles=[];
  try{return analyze(input,handles);}
  finally{for(const fd of handles)fs.closeSync(fd);}
}
module.exports={study,angle,measure,summary,evaluate};
