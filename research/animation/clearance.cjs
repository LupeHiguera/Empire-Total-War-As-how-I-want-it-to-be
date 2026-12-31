'use strict';
// Produce measurements only. No transforms or motion tracks are exported.
const assert=require('node:assert/strict');
const {header,mul,rotate}=require('./clips.cjs');
const {gap2}=require('../spatial.cjs');
const settling=require('./settling.cjs');
const rounded=x=>Math.round(x*1000)/1000;
const levels=[[.20,.27],[.23,.32],[.26,.37]];
const limb=/^((Left|Right)(UpLeg|Leg|Foot|ToeBase|Shoulder|Arm|Forearm|ForearmRoll|Hand)|Spine[12]?|Neck|Head)$/;
const stations=[];
for(const x of [-1,0,1])for(const z of [-1,0,1])if(x||z){
  const name=[x<0?'−X':x?'+X':'',z<0?'behind':z?'ahead':''].filter(Boolean).join(' ');
  stations.push({x,z,name});
}
function measure(bytes,cue,distances,authored=false,checkFrameSet=null){
  const {p,stride,bones,hz,frames}=header(bytes);
  assert.equal(hz,20);assert.equal(bones.length,41);
  assert(Number.isInteger(cue)&&cue>=0&&cue<=(frames-1)*50);
  const named=key=>{
    const id=bones.findIndex(b=>b.name===key);
    assert(id!==-1,key);return id;
  };
  const indices=settling.parts.map(named),points=[];
  const [hips,chest]=indices,weapon=named('Weapon1');
  if(authored){
    assert.equal(bones[indices[2]].parent,named('LeftShoulder'));
    assert.equal(bones[indices[3]].parent,named('RightShoulder'));
  }
  assert.equal(bones[hips].parent,-1);assert.equal(bones[weapon].parent,-1);
  const slices=bones.map(({name,parent},i)=>({i,name,parent})).filter(x=>limb.test(x.name));
  assert(slices.length>=20&&slices.every(x=>x.parent>=0));
  const land=levels.map(()=>null);
  const spacing=distances.map(({pitch,depth,speed})=>{
    assert(pitch>0&&depth>0&&speed>=0);
    return {pitch,depth,speed,body:{min:Infinity},musket:{min:Infinity}};
  });
  let nearest=null,last=null;
  for(let k=0;k<frames;k++){
    const pose=[],ms=k*50;
    for(const [i,bone] of bones.entries()){
      const at=p+k*stride+i*40;
      const t=[0,4,8].map(d=>bytes.readFloatLE(at+d));
      const q=[12,16,20,24].map(d=>bytes.readFloatLE(at+d));
      const length=Math.hypot(...q);
      // Some intermediate stock rotations are only approximately unit length.
      assert(t.every(Number.isFinite)&&Math.abs(length-1)<(authored ? .0002 : .01),'Unexpected joint value');
      const local=q.map(a=>a/length),parent=pose[bone.parent];
      pose.push(parent?{t:rotate(parent.q,t).map((v,j)=>v+parent.t[j]),q:mul(parent.q,local)}:{t,q:local});
    }
    points.push(indices.map(i=>pose[i].t));
    const hip=pose[hips].t,upper=pose[chest].t;
    if(k===Math.round(cue/50))nearest={ms,hip:rounded(hip[1]),spine:rounded(upper[1])};
    for(const [i,[pelvis,spine]] of levels.entries()){
      if(land[i]===null&&hip[1]<=pelvis&&upper[1]<=spine)land[i]=ms-cue;
    }
    const w=pose[weapon],axis=rotate(w.q,[1,0,0]);
    const [stock,tip]=[-.38,1.14].map(d=>w.t.map((v,i)=>v+axis[i]*d));
    for(const row of spacing){
      const advance=row.speed*ms/1000;
      for(const {x,z,name} of stations){
        const col=x*row.pitch,rank=z*row.depth+advance;
        const low=[col,0,rank],top=[col,1.8,rank];
        const record=(metric,a,b,part)=>{
          const d2=gap2(low,top,a,b);
          if(d2<metric.min)Object.assign(metric,{min:d2,ms,part,station:name});
        };
        for(const {i,name:joint,parent} of slices)record(row.body,pose[parent].t,pose[i].t,joint);
        record(row.musket,stock,tip,'Weapon1');
      }
    }
    last=rounded(hip[2]);
  }
  for(const result of spacing)for(const item of [result.body,result.musket]){
    assert(Number.isFinite(item.min));item.min=rounded(Math.sqrt(item.min));
  }
  const rest=settling.measure(points,cue);
  if(checkFrameSet)checkFrameSet(points,indices);
  return {nearest,land,last,spacing,rest};
}
function median(values){
  assert(values.length>0&&values.every(Number.isFinite));
  const sorted=values.slice().sort((a,b)=>a-b);
  return (sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2;
}
function statistics(items){
  return levels.map(([hips,spine],i)=>{
    const full=items.filter(r=>r.stock.land[i]!==null&&r.trial.land[i]!==null);
    const scores=mode=>full.map(r=>Math.abs(r[mode].land[i]));
    const old=scores('stock'),trial=scores('trial');
    return {hips,spine,n:full.length,stock:full.length?median(old):null,trial:full.length?median(trial):null,
      closer:trial.filter((v,k)=>v<old[k]).length};
  });
}
module.exports={measure,statistics};
