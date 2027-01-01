'use strict';
// Original movement authored in metres on the game's Y-up, +Z-forward rig.
// Use a single local transition pose for segment lengths, axes and grip offsets.
// No animation samples from the installed performance are played back.
const assert=require('node:assert/strict');
const {mul,rotate}=require('../animation/clips.cjs');
const X=[1,0,0],Y=[0,1,0],Z=[0,0,1];
const add=(v,w)=>v.map((x,i)=>x+w[i]),sub=(v,w)=>v.map((x,i)=>x-w[i]),scale=(v,s)=>v.map(x=>x*s);
const dot=(v,w)=>v.reduce((s,x,i)=>s+x*w[i],0);
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const len=v=>Math.hypot(...v);
const unit=v=>{const r=len(v);assert(r>1e-8,'Degenerate orientation');return scale(v,1/r);};
const inverse=([x,y,z,w])=>[-x,-y,-z,w];
const turn=(axis,degrees)=>[...scale(axis,Math.sin(degrees*Math.PI/360)),Math.cos(degrees*Math.PI/360)];
const compose=(...r)=>unit(r.reduce(mul));
const tilt=(pitch,yaw=0,roll=0)=>compose(turn(Z,roll),turn(Y,yaw),turn(X,pitch));
function delta(a,b){
  a=unit(a);b=unit(b);
  assert(dot(a,b)>-.9999,'Ambiguous rotation');
  return unit([...cross(a,b),1+dot(a,b)]);
}
function world(rig,frame){
  const p=[],q=[];
  for(const [i,{parent:j}] of rig.entries()){
    const pos=frame[i].slice(0,3),rot=unit(frame[i].slice(3));
    p[i]=j<0?pos:add(p[j],rotate(q[j],pos));
    q[i]=j<0?rot:compose(q[j],rot);
  }
  return {p,q};
}
function curve(keys,t){
  // Interpolating, shape-preserving cubic. Reversals and end keys come to rest.
  if(t<=keys[0][0])return keys[0][1];
  if(t>=keys.at(-1)[0])return keys.at(-1)[1];
  function slope(k){
    if(k===0||k===keys.length-1)return 0;
    const [[a,x],[b,y],[c,z]]=keys.slice(k-1,k+2);
    const u=(y-x)/(b-a),v=(z-y)/(c-b);
    return u*v>0?2*u*v/(u+v):0;
  }
  const i=keys.findIndex(k=>k[0]>t)-1;
  const [[a,x],[b,y]]=keys.slice(i,i+2);
  const s=(t-a)/(b-a);
  return x+(y-x)*s*s*(3-2*s)+(b-a)*s*(1-s)*((1-s)*slope(i)-s*slope(i+1));
}
const smooth=(t,a,b)=>curve([[a,0],[b,1]],t);
const tip=1.57; // review proxy from the weapon pivot, including bayonet
function binds(spec){
  const {rig,frames}=spec;
  const bind=world(rig,frames[0]);
  const grip=[29,30].map(i=>({
    at:rotate(inverse(bind.q[1]),sub(bind.p[i],bind.p[1])),
    rot:compose(inverse(bind.q[1]),bind.q[i]),
    palm:rotate(inverse(bind.q[1]),sub(scale(add(bind.p[i===29?31:34],bind.p[i===29?32:35]),.5),bind.p[1]))
  }));
  const ref=spec.events.find(e=>e[0]==='IMPACT_POSITION').slice(1).map(Number);
  return {bind,grip,ref};
}

function author(spec){return solve(spec,null);}
// The private A/B comparison uses zero offset. Nonzero offsets are only
// for checking alternative blade fittings in memory.
function eased(spec,offset=[0,0,0],yawOffset=0){
  assert(Array.isArray(offset)&&offset.length===3&&[...offset].every(Number.isFinite)&&len(offset)<.14);
  assert(Number.isFinite(yawOffset)&&Math.abs(yawOffset)<=.25);
  return solve(spec,offset,yawOffset);
}
// C keeps the eased arm and brings the stock out by 25 mm as the
// musketeer draws back. The shift is gone at 500 ms.
function clearCoat(spec){return solve(spec,[0,0,0],0,'line');}
// D accommodates a second coat cut. Match the bend directions from
// one transition pose as each limb returns to guard. The attack keeps
// the same boot targets, arm action at the cue and forward reach.
function wideGuard(spec){return solve(spec,[0,0,0],0,'grenadier');}
// E holds the front foot forward until the rear heel takes the weight.
// Translate both roots together on recovery to keep the wrists on the gun.
// Only the active weapon is in use. The two spare roots stay untouched.
function threeBeats(spec){return solve(spec,[0,0,0],0,'grenadier',true);}
function solve(spec,offset,yawOffset=0,coat='',third=false){
  const tailored=coat==='grenadier';
  const {rig,fps,samples}=spec;
  assert.deepEqual([rig.length,fps,samples],[41,20,41]);
  const {bind,grip,ref}=binds(spec);
  const {p:rest,q:axes}=bind;
  const entry=spec.frames[0];
  const frames=[],measurements=[];
  const knees=[[-.13,.04,1],[.76,.05,.86]];
  for(let f=0;f<samples;f++){
    const frame=entry.map(t=>[...t]);
    let {p,q}=world(rig,frame);
    const update=()=>{({p,q}=world(rig,frame));};
    function set(i,t,r){frame[i]=[...t,...unit(r)];update();}
    function orient(i,r){
      const j=rig[i].parent;
      set(i,frame[i].slice(0,3),j<0?r:compose(inverse(q[j]),r));
    }
    function aim(i,j,target){orient(i,compose(delta(sub(p[j],p[i]),sub(target,p[i])),q[i]));}
    const slacks=[];
    // Blend a bend guide before projecting it onto the two-link arm or
    // leg. This preserves segment lengths and the planted ankles.
    function limb(a,b,c,goal,pole){
      if(tailored){
        const weight=a<20?1-smooth(f,0,8)+smooth(f,28,40):1-smooth(f,0,8)+smooth(f,29,40);
        if(weight>0){
          const axis=unit(sub(rest[c],rest[a])),bone=sub(rest[b],rest[a]);
          const guide=unit(sub(bone,scale(axis,dot(bone,axis))));
          pole=add(scale(unit(pole),1-weight),scale(guide,weight));
        }
      }
      const start=p[a],u=len(sub(p[b],start)),v=len(sub(p[c],p[b]));
      const direction=unit(sub(goal,start)),wanted=len(sub(goal,start));
      const reach=Math.min(u+v-.0001,Math.max(Math.abs(u-v)+.0001,wanted));
      const middle=(reach*reach+u*u-v*v)/(2*reach);
      const plane=unit(sub(pole,scale(direction,dot(direction,pole))));
      const bend=add(add(start,scale(direction,middle)),scale(plane,Math.sqrt(Math.max(0,u*u-middle*middle))));
      aim(a,b,bend);
      aim(b,c,add(start,scale(direction,reach)));
      slacks.push(u+v-wanted);
    }
    const C=keys=>curve(keys,f);
    // Sink into guard, load over the right foot before lifting the left,
    // drive forward, check the point, withdraw it ahead of the recovery step.
    const drive=C([[0,0],[4,-.065],[7,.018],[11,.46],[15,1],[17,.986],[21,.64],[25,.32],[30,.05],[34,.016],[40,0]]);
    const crouch=C([[0,0],[5,.048],[8,.066],[12,.146],[16,.196],[20,.158],[26,.071],[29,.028],[31,.049],[36,.003],[40,0]]);
    const bank=C([[0,0],[4,-3],[9,0],[15,6],[21,3],[31,-2],[36,.7],[40,0]]);
    const settle=tailored?1-smooth(f,0,8)+smooth(f,32,40):0;
    const pitch=(1-settle)*C([[0,3],[4,2],[9,14],[13,29],[15,34],[18,32],[23,12],[29,1],[32,6],[40,3]]);
    const yaw=(1-settle)*C([[0,-3],[6,-10],[10,-1],[15,14],[18,13],[24,-7],[30,-4],[35,0],[40,-3]]);
    const hipPitch=2*(1-settle)+.52*pitch;
    const hip=[C([[0,.002],[5,.053],[10,.057],[15,.097],[22,.045],[28,.039],[34,-.018],[40,.002]]),.984-crouch,.382*drive-.012];
    if(settle)for(let j=0;j<3;j++)hip[j]+=settle*(rest[0][j]-hip[j]);
    // Carry the hips back toward the supporting leg before the
    // front foot lifts. The gun follows the torso on the return.
    const shift=[0,0,0];
    if(third&&f>21&&f<40){
      const recovery=[
        C([[20,.057],[21,.049],[22,.045],[25,.057],[30,.093],[32,.095],[36,.024],[39,-.004],[40,rest[0][0]]]),
        C([[20,.826],[21,.838],[24,.871],[26,.878],[30,.857],[31,.862],[34,.935],[38,.987],[40,rest[0][1]]]),
        C([[20,.270],[21,.232],[24,.151],[28,.095],[30,.049],[32,.008],[35,-.022],[40,rest[0][2]]])
      ];
      for(let j=0;j<3;j++){shift[j]=recovery[j]-hip[j];hip[j]=recovery[j];}
    }
    set(0,hip,compose(tilt(hipPitch,yaw*.24,bank*.32),axes[0]));
    for(const [i,w] of [[6,.48],[10,.79],[13,1]]){
      orient(i,compose(tilt(hipPitch+(pitch-hipPitch)*w,yaw*w,bank*w),axes[i]));
    }
    const sight=(1-settle)*C([[0,.5],[5,-2],[11,-6],[15,-9],[19,-8],[27,0],[34,2],[40,.5]]);
    for(const [i,w] of [[16,.58],[19,1]]){
      orient(i,compose(tilt(pitch*(1-w)+sight*w,yaw*(1-w)+6*w*(1-settle),bank*(1-w)),axes[i]));
    }
    const advance=smooth(f,6,14)-(third?smooth(f,30,38):smooth(f,23,30));
    const lift=C([[0,0],[6,0],[10,.079],[14,0],...(third?
      [[30,0],[34,.073],[38,0]]:[[23,0],[26,.073],[30,0]]),[40,0]]);
    const step=[.11*advance,lift,.39*advance];
    limb(4,8,11,add(rest[11],step),knees[0]);
    orient(11,compose(tilt(-lift*72,-6*advance),axes[11]));
    // Roll over a point 90 mm beyond the rear toe joint, 21 mm below
    // it. Flex the toe to give the forefoot less rotation than the heel.
    const heel=third?C([[0,0],[11,0],[15,11],[18,15],[22,14],[26,12],[29,5],[30,0],[40,0]]):0;
    const sole=sub(rest[18],rest[12]);
    const forward=unit([sole[0],0,sole[2]]),axis=cross(Y,forward);
    const roll=turn(axis,heel),toe=turn(axis,heel/3);
    const edge=add(scale(forward,.09),[0,-.021,0]);
    const rear=heel?add(sub(edge,rotate(toe,edge)),sub(sole,rotate(roll,sole))):[0,0,0];
    limb(5,9,12,add(rest[12],rear),knees[1]);
    orient(12,heel?compose(roll,axes[12]):axes[12]);
    if(heel)orient(18,compose(toe,axes[18]));

    const point=C([[0,0],[5,-.043],[8,.052],[11,.49],[14,.976],[15,1],[16,.985],[18,.82],[21,.46],[24,.18],[30,.061],[34,.053],[40,0]]);
    const bearing=C([[0,-1],[6,5],[10,5],[15,2.5],[20,1],[26,-4],[31,-5],[40,-1]]);
    const elevation=C([[0,27],[5,18],[9,21],[14,28],[15,28],[18,26],[24,17],[31,25],[36,29],[40,27]]);
    const shaft=rotate(tilt(-elevation,bearing),Z);
    let gunQ=compose(delta(rotate(axes[1],X),shaft),axes[1]);
    const end=rotate(tilt(-28,2.5),Z);
    const start=[.217,1.011,-.092];
    const gun=add(start,scale(sub(sub(ref,scale(end,tip)),start),point));
    gun[0]+=C([[0,0],[5,.021],[10,.037],[15,0],[21,.036],[27,.019],[40,0]]);
    gun[1]+=C([[0,0],[5,-.036],[10,-.038],[15,0],[20,-.036],[25,-.028],[32,.023],[40,0]]);
    if(offset){
      const weight=smooth(f,6,14)-smooth(f,15,23);
      if(yawOffset)gunQ=compose(turn(Y,yawOffset*weight),gunQ);
      for(let i=0;i<3;i++)gun[i]+=offset[i]*weight;
    }
    if(coat==='line')gun[0]+=.025*(smooth(f,0,4)-smooth(f,5,10));
    if(tailored){
      const lower=1-smooth(f,0,5)+smooth(f,34,40);
      // Millimetres relative to A. The stock clears the hip as the
      // body turns, returning to the common attack from 700 to 1150 ms.
      gun[0]+=C([[0,52],[4,68],[5,69],[9,54],[11,52],[12,40],[13,12],[14,0],
        [23,0],[28,36],[32,24],[34,30],[38,50],[40,52]])/1000;
      for(const j of [1,2])gun[j]+=lower*(rest[1][j]-start[j]);
      if(lower){
        // Let the point stay near its transition position even though
        // the butt needs to swing wide of the right hip.
        const anchor=add(rest[1],rotate(axes[1],[tip,0,0]));
        const target=unit(sub(anchor,gun));
        const direction=unit(add(scale(shaft,1-lower),scale(target,lower)));
        gunQ=compose(delta(shaft,direction),gunQ);
      }
    }
    if(third)for(let j=0;j<3;j++)gun[j]+=shift[j];
    set(1,gun,gunQ);
    // The right hand drives the stock while the fore-end slides through
    // the supporting hand. Its radial offset and roll are constrained.
    const slide=C([[0,0],[9,0],[11,.018],[14,.144],[15,.149],[17,.117],[20,.031],[24,0],[40,0]]);
    for(const [k,[a,b,c]] of [[20,25,29],[21,26,30]].entries()){
      // Pivot the trigger hand around the knuckle centre. Keeping that
      // point fixed on the stock lets the wrist follow the rear elbow.
      const pivot=k===0?tilt(0):tilt((-5-13*point)*(1-settle),(-15-34*point)*(1-settle));
      const anchor=add(gun,rotate(gunQ,add(grip[k].palm,[k===0?-slide:0,0,0])));
      const handQ=compose(pivot,gunQ);
      const goal=add(anchor,rotate(handQ,sub(grip[k].at,grip[k].palm)));
      const pole=k===0?[-.84,-1,-.27]:[1,-.46,-.21];
      if(offset&&k===1){
        // The shoulder-to-wrist line swings close to the old elbow pole
        // on withdrawal. Give it room on either side of the thrust. Keep
        // both poses adjacent to the impact cue exactly as authored.
        const drive=smooth(f,2,11)-smooth(f,11,14);
        const recover=smooth(f,15,20)-smooth(f,20,26);
        pole[1]+=(tailored ? .34 : .30)*drive+.25*recover;
        pole[2]-=(tailored ? .38 : .29)*drive+.20*recover;
      }
      limb(a,b,c,goal,pole);
      orient(c,compose(handQ,grip[k].rot));
    }
    for(const [i,t] of frame.entries()){
      const q=unit(t.slice(3));
      frame[i]=[...t.slice(0,3),...(f&&dot(frames[f-1][i].slice(3),q)<0?scale(q,-1):q)];
    }
    frames.push(frame);
    measurements.push({f,slacks,hip,gun,step,slide,...(third?{rear,heel,shift}:{})});
  }
  return {frames,measurements};
}
module.exports={author,eased,clearCoat,wideGuard,threeBeats,world,binds,tip,add,sub,scale,dot,cross,len,unit,rotate,compose,inverse};
