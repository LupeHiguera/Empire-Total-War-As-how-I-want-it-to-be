// Original procedural movement study. All lengths here are in metres. The
// study is independent of game assets, unit AI, contact logic and skeletal data.
(function(scope){
'use strict';
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),scale=(a,k)=>a.map(v=>v*k);
const move=(a,b,k)=>add(a,scale(b,k)),mix=(a,b,t)=>move(a,sub(b,a),t);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),len=a=>Math.hypot(...a);
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x],unit=a=>scale(a,1/Math.max(1e-12,len(a)));
const cap=x=>Math.max(0,Math.min(1,x)),rad=Math.PI/180,up=[0,1,0];
const ramp=(t,start,end)=>{const x=cap((t-start)/(end-start));return x*x*(3-2*x);};
const arc=(t,start,end)=>Math.sin(Math.PI*cap((t-start)/(end-start)))**2;
const beat=(t,a,b,c,d)=>ramp(t,a,b)-ramp(t,c,d);
const sets=[
 {id:'parry',name:'Turn the point',duration:2.45,preview:1.16,summary:'A short forward step meets a rising guard. The defender guides the point aside while the attacker draws back.',
  cues:[[0,'Guard'],[.47,'Gather'],[.82,'Step in'],[.99,'Meet'],[1.22,'Deflect'],[1.66,'Disengage'],[2.26,'Re-form']]},
 {id:'evade',name:'Give ground',duration:2.45,preview:1.18,summary:'The same attack falls short. The defender steps back with the rear foot first and lets the lead foot follow.',
  cues:[[0,'Guard'],[.45,'Read the step'],[.76,'Back step'],[1.14,'Out of reach'],[1.57,'Recover'],[2.18,'Re-form']]},
 {id:'return',name:'Answer the attack',duration:4.55,preview:3.22,summary:'The first thrust is turned. As the blue coat recovers the red coat steps in, reversing the exchange.',
  cues:[[0,'Guard'],[.82,'Blue advances'],[1.19,'First deflection'],[1.76,'Release'],[2.64,'Red gathers'],[3.24,'Return thrust'],[3.51,'Second deflection'],[4.21,'Recover']]}
];
// Shortest pair of points on two finite segments, retaining both parameters
// for visible distance annotations. The inputs are never zero-length.
function closest(a,b,c,d){
  const u=sub(b,a),v=sub(d,c),w=sub(a,c);
  const A=dot(u,u),B=dot(u,v),C=dot(v,v),D=dot(u,w),E=dot(v,w),det=A*C-B*B;
  let s=det>1e-11?cap((B*E-C*D)/det):0;
  let t=(B*s+E)/C;
  if(t<0){t=0;s=cap(-D/A);}
  if(t>1){t=1;s=cap((B-D)/A);}
  const x=mix(a,b,s),y=mix(c,d,t);
  return {a:x,b:y,gap:len(sub(x,y)),s,t};
}
function joint(a,b,u,v,pole){
  const line=sub(b,a),l=len(line),axis=unit(line);
  const center=(l*l+u*u-v*v)/(2*l);
  const offset=unit(move(pole,axis,-dot(axis,pole)));
  return move(move(a,axis,center),offset,Math.sqrt(Math.max(0,u*u-center*center)));
}
function figure(t,side,role){
  const attacking=role==='attack',evading=role==='evade';
  const rush=attacking?beat(t,.42,1.12,1.26,1.93):0;
  const brace=role==='block'?beat(t,.57,1.11,1.38,1.84):0;
  const back=evading?beat(t,.47,1.07,1.53,2.20):0;
  const load=attacking?arc(t,.06,.72):0;
  const reach=attacking?beat(t,.58,1.13,1.19,1.74):0;
  const press=attacking?beat(t,.52,.99,1.58,2.02):0;
  const lead=attacking?.405*beat(t,.52,.99,1.58,2.02):evading?-.43*beat(t,.76,1.12,1.46,1.83):0;
  const rear=evading?-.43*beat(t,.39,.75,1.85,2.24):0;
  const lift=attacking?.084*(arc(t,.52,.99)+arc(t,1.58,2.02)):evading?.062*(arc(t,.76,1.12)+arc(t,1.46,1.83)):0;
  const rearLift=evading?.067*(arc(t,.39,.75)+arc(t,1.85,2.24)):0;
  const base=[-.155*side,0,-1.052*side];
  const dir=(x,y,z)=>[x*side,y,z*side];
  const point=(x,y,z)=>add(base,dir(x,y,z));
  const footA=point(-.143+.09*press,.069+lift,.275+lead);
  const footB=point(.177,.069+rearLift,-.294+rear);
  const hipAdvance=.297*rush-.041*load-.037*brace-.43*back;
  const wide=evading?.104*Math.abs(lead-rear)/.43:attacking?.055*arc(t,1.32,1.94):0;
  const hips=point(.058*rush+.031*load+.027*brace,.911-.124*rush-.047*load-.055*brace-.032*back-wide,hipAdvance);
  const turn=(35+16*rush-14*brace-6*load)*rad;
  const lean=(6+22*rush-9*brace-5*back-6*load)*rad;
  const across=dir(Math.cos(turn),0,-Math.sin(turn));
  const axis=dir(.016,Math.cos(lean),Math.sin(lean));
  const torso=move(hips,axis,.49),neck=move(hips,axis,.57);
  const head=add(neck,dir(-.009,.127,.036+.022*reach));
  const shoulderA=move(torso,across,-.197),shoulderB=move(torso,across,.197);
  const thighA=add(hips,dir(-.089,-.029,.055)),thighB=add(hips,dir(.089,-.029,-.055));
  const kneeA=joint(thighA,footA,.448,.452,dir(-.14,.08,1));
  const kneeB=joint(thighB,footB,.448,.452,dir(.56,.08,1));
  // The rear hand drives the weapon. The fore-end slides through the
  // supporting palm. An asymmetrical guard opens room to turn the incoming tip.
  const lower=attacking?beat(t,.17,.94,1.37,2.14):0;
  const origin=point(.264+.032*rush-.019*brace,1.056+.123*reach-.076*brace-.09*load+.042*back,
    hipAdvance+.028+.29*reach+.14*brace-.06*load+.032*back);
  const tan=Math.tan((34-26*lower+2*brace+18*back)*rad);
  return {side,role,origin,tan,rush,brace,reach,
    p:{hips,torso,neck,head,shoulderA,shoulderB,thighA,thighB,kneeA,kneeB,footA,footB}};
}
function equip(actor,axis){
  const {origin,side,p,rush,brace,reach}=actor;
  const point=d=>move(origin,axis,d);
  const handB=point(-.038),handA=point(.414-.096*reach-.03*brace);
  const aimA=[-.92*side,-1,-.24*side],aimB=[.94*side,-.76,-.52*side];
  const elbowA=joint(p.shoulderA,handA,.312,.335,aimA);
  const elbowB=joint(p.shoulderB,handB,.312,.335,aimB);
  Object.assign(p,{handA,handB,elbowA,elbowB,butt:point(-.352),muzzle:point(1.106),tip:point(1.53)});
  return {side,role:actor.role,p};
}
function pose(id,seconds){
  const mode=sets.find(e=>e.id===id);
  if(!mode)throw Error('Unknown study');
  const now=Math.max(0,Math.min(seconds,mode.duration));
  const reverse=id==='return'&&now>=2.16;
  const t=now-(reverse?2.16:0),evade=id==='evade';
  const s=reverse?-1:1;
  const a=figure(t,s,'attack'),b=figure(t,-s,evade?'evade':'block');
  const press=evade?0:beat(t,.58,.99,1.35,1.64);
  const sweep=evade?0:beat(t,.98,1.32,1.39,1.92);
  const az=s*a.origin[2],bz=s*b.origin[2];
  const hit=(b.origin[1]+b.tan*bz-a.origin[1]+a.tan*az)/(a.tan+b.tan);
  const ax=s*a.origin[0],bx=s*b.origin[0],center=.016-.16*sweep;
  // Intersect projected shaft lines in the YZ plane. The necessary offset
  // across that plane depends on the angle between the two barrels. Solve
  // for a 40 mm separation of centrelines while the guards are in contact.
  function axes(offset){
    const dx=press*(center+.5*offset-ax)/(hit-az);
    const dy=press*(center-.5*offset-bx)/(bz-hit);
    return [unit([s*dx,a.tan,s]),unit([s*dy,b.tan,-s])];
  }
  let offset=.04;
  for(let i=0;i<10;i++){
    const n=unit(cross(...axes(offset)));
    offset=.04/Math.max(.2,Math.abs(n[0]));
  }
  const [first,other]=axes(offset);
  const A=equip(a,first),B=equip(b,other);
  const pair=closest(A.p.butt,A.p.tip,B.p.butt,B.p.tip);
  const torso=closest(A.p.muzzle,A.p.tip,B.p.hips,B.p.neck);
  const trail=mode.cues.findLastIndex(cue=>cue[0]<=now);
  return {blue:reverse?B:A,red:reverse?A:B,attack:reverse?'red':'blue',
    tag:trail,time:now,pair,torso,contact:pair.gap<=.0400001};
}
const api={pose,sets,closest,add,sub,scale,move,mix,dot,len,cross,unit};
if(typeof module==='object')module.exports=api;
else scope.MusketStudy=api;
})(globalThis);
