'use strict';
// Independently build the landmarks by applying local rotation matrices from
// child to root. Test how often a view could change the time classification.
// No coordinates, tracks or images leave this module.
const assert=require('node:assert/strict');
const {header}=require('../animation/clips.cjs');
const {compare}=require('./timing.js');
const yaw=[0,5,10,15,30,45,60,75,90],pitch=[0,5,10,20,30,45,60,75];
const errors=[25,50,75,100,150,250,500],distances=[3,6,12,Infinity];
const dot=(v,w)=>v[0]*w[0]+v[1]*w[1]+v[2]*w[2];
const gap=(v,w)=>Math.hypot(...v.map((n,i)=>n-w[i]));
function raw(bytes,reference){
  const {bones,frames,stride,p}=header(bytes);
  const joint=name=>bones.findIndex(b=>b.name===name);
  const weapon=joint('Weapon1'),hand=joint('RightHand'),head=joint('Head');
  assert([weapon,hand,head].every(i=>i>=0));
  assert.equal(frames,reference.samples.length);
  return reference.samples.map((sample,index)=>{
    function point(id,x=0){
      let v=[x,0,0];
      for(;id>=0;id=bones[id].parent){
        const at=p+stride*index+40*id;
        const [a,b,c,w]=[12,16,20,24].map(d=>bytes.readFloatLE(at+d));
        const s=2/(a*a+b*b+c*c+w*w);
        const matrix=[
          [1-s*(b*b+c*c),s*(a*b-c*w),s*(a*c+b*w)],
          [s*(a*b+c*w),1-s*(a*a+c*c),s*(b*c-a*w)],
          [s*(a*c-b*w),s*(b*c+a*w),1-s*(a*a+b*b)]
        ];
        v=matrix.map((r,j)=>dot(r,v)+bytes.readFloatLE(at+4*j));
      }
      return v;
    }
    const h=point(head),r=point(hand),root=point(weapon),a=point(weapon,-.38),b=point(weapon,1.14);
    const distances=[gap(h,r),gap(r,root),gap(r,b),(b[1]-a[1])/1.52];
    assert(Math.abs(gap(a,b)-1.52)<1e-9);
    for(const [i,k] of ['head','root','tip','rise'].entries())
      assert(Math.abs(distances[i]-sample[k])<.0000051,'Pose cross-check failed at '+sample.ms+' ms');
    return {h,r,a,b};
  });
}
function camera(side,horizontal,vertical,distance){
  const a=horizontal*Math.PI/180,t=vertical*Math.PI/180;
  const c=Math.cos(a),s=Math.sin(a),cp=Math.cos(t),sp=Math.sin(t);
  const eye=[side*c*cp,sp,s*cp],right=[-side*s,0,c],up=[-side*c*sp,cp,-s*sp];
  assert(Math.abs(dot(eye,right))+Math.abs(dot(eye,up))+Math.abs(dot(up,right))<1e-9);
  return point=>{
    const v=[point[0],point[1]-1.2,point[2]];
    const scale=1/(1-dot(eye,v)/distance);
    assert(scale>0&&Number.isFinite(scale));
    return [dot(v,right)*scale,dot(v,up)*scale];
  };
}
function readView(points,project){
  let closest=Infinity,hand=null,upright=null,run=0,atSplit;
  const gaps=[],angles=[];
  for(const [i,{a,b,h,r}] of points.entries()){
    const stock=project(a),tip=project(b),length=gap(stock,tip);
    const rise=length>1e-8?(tip[1]-stock[1])/length:0;
    angles.push(Math.asin(Math.max(-1,Math.min(1,rise)))*180/Math.PI);
    if(i===70)atSplit=angles[i];
    if(upright!==null)continue;
    gaps.push(gap(project(r),project(h)));
    run=rise>=.94?run+1:0;
    if(run===3)upright=i-2;
  }
  if(upright!==null)for(let i=0;i<upright;i++){
    if(gaps[i]<closest){closest=gaps[i];hand=i*50;}
  }
  const end=(points.length-1)*50;
  // The middle of two marks inherits at most one mark error. Round outward
  // to include both sample neighbours even at the edge of the window.
  const middle=errors.map(e=>{
    if(hand===null)return null;
    const t=(hand+end)/2;
    const values=angles.slice(Math.max(0,Math.floor((t-e)/50)),Math.ceil((t+e)/50)+1);
    return [Math.min(...values),Math.max(...values)];
  });
  return {marks:[hand,upright===null?null:upright*50,end],atSplit,middle};
}
function studyViews(bytes,preparations){
  const refs=preparations.map(p=>p.marks.fraction);
  const tracks=bytes.map((b,i)=>raw(b,preparations[i]));
  const cells=[];
  for(const tilt of pitch)for(const angle of yaw){
    const samples=[[],[]];
    for(const side of [-1,1])for(const heading of angle?[-angle,angle]:[0])for(const d of distances){
      const project=camera(side,heading,tilt,d);
      for(const [i,t] of tracks.entries())samples[i].push(readView(t,project));
    }
    const groups=samples.map((views,i)=>{
      const values=views.map(v=>v.atSplit),mid=views.flatMap(v=>v.middle[errors.indexOf(75)]||[]);
      const counts=errors.map((e,index)=>{
        let right=0,wrong=0,supported=0,misleading=0;
        for(const {marks,middle} of views){
          const v=compare(refs,marks,e,true);
          if(v.reason==='inside'){
            if(v.matches[0]===i)right++;else wrong++;
            const span=middle[index];
            if(span&&(v.matches[0]===0?span[0]>=-35&&span[1]<=35:span[0]>=65)){
              if(v.matches[0]===i)supported++;else misleading++;
            }
          }
        }
        return [right,wrong,supported,misleading];
      });
      return {n:views.length,split:[Math.floor(Math.min(...values)),Math.ceil(Math.max(...values))],
        mid:mid.length?[Math.floor(Math.min(...mid)),Math.ceil(Math.max(...mid))]:null,counts};
    });
    cells.push({tilt,angle,groups});
  }
  return {yaw,pitch,errors,cells,frames:tracks.reduce((n,t)=>n+t.length,0)};
}
module.exports={studyViews};
