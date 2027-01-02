'use strict';
// Clip and recording times use milliseconds. Only compare the proportion of
// the interval before the barrel rises. Constant playback speed cancels out.
const ReloadTiming=(()=>{
  function band(head,up,rod){
    const valid=b=>Array.isArray(b)&&b.length===3&&b.every(Number.isFinite)&&b[0]<=b[1]&&b[1]<=b[2];
    if(![head,up,rod].every(valid)||head[2]>=up[0]||up[2]>=rod[0])return null;
    // For H < U < R the ratio (U-H)/(R-H) increases with U and decreases
    // with H and R. These endpoints include every independent perturbation.
    return [(up[0]-head[2])/(rod[2]-head[2]),(up[1]-head[1])/(rod[1]-head[1]),
      (up[2]-head[0])/(rod[0]-head[0])];
  }
  function compare(references,marks,error,continuous){
    const unresolved=reason=>({reason,range:null,matches:[]});
    if(!Array.isArray(marks)||marks.length!==3||marks.some(n=>n===null))return unresolved('missing');
    if(!marks.every(n=>Number.isFinite(n)&&n>=0&&n<=86400000)||
       !Number.isFinite(error)||error<0||error>1000)return unresolved('invalid');
    if(continuous!==true)return unresolved('cut');
    if(marks[0]>=marks[1]||marks[1]>=marks[2])return unresolved('order');
    const range=band(...marks.map(n=>[n-error,n,n+error]));
    if(!range)return unresolved('overlap');
    const matches=references.flatMap((r,i)=>range[0]<=r[2]&&range[2]>=r[0]?[i]:[]);
    const contained=matches.length===1&&range[0]>=references[matches[0]][0]&&range[2]<=references[matches[0]][2];
    const reason=matches.length===0?'neither':matches.length>1?'both':contained?'inside':'edge';
    return {reason,range,matches};
  }
  // A recording can have an arbitrary lead-in. Two user marks define one
  // local affine time map. Extrapolation beyond the join is never scored.
  function predict(time,start,end,head,rod){
    if(![time,start,end,head,rod].every(Number.isFinite)||start>=end||head>=rod||time<start||time>end)return null;
    return head+(rod-head)*(time-start)/(end-start);
  }
  function review(preparations,marks,error,continuous,heard,pose='unknown'){
    const result=compare(preparations.map(p=>p.marks.fraction),marks,error,continuous);
    const events=[];
    if(result.reason==='inside'&&pose!=='unknown'&&pose!==['low','upright'][result.matches[0]])
      return {...result,reason:'pose',events};
    if(result.reason==='inside'&&result.matches[0]===0){
      const p=preparations[0];
      for(const [i,key] of ['tear','pour'].entries()){
        const actual=heard?.[i];
        const observed=Number.isFinite(actual)&&actual>=marks[0]-error&&actual<=marks[2]+error;
        const models=['source','uniform','gesture'].map(name=>{
          const at=predict(p.timing[name][3+i].ms,p.marks.head[1],p.marks.rod[1],marks[0],marks[2]);
          // A convex interpolation of two marks inherits at most one mark
          // error. Allow that error again for placing the audible event.
          const delta=observed&&at!==null?actual-at:null;
          return {name,at,delta,near:delta===null?null:Math.abs(delta)<=2*error};
        });
        events.push({key,observed,models});
      }
    }
    return {...result,events};
  }
  // The shot interval is a separate recording measurement. Never add motion
  // lengths to estimate it. Each endpoint can move independently by error.
  function cycle(marks,error,result,unit,source){
    const {head,rod,first,next}=marks;
    if(!Number.isFinite(error)||error<0||error>1000||![first,head,rod,next].every(
      n=>Number.isFinite(n)&&n>=0&&n<=86400000))return {reason:'missing'};
    if(result.reason!=='inside'||!['R02','R03'].includes(unit))return {reason:'unconfirmed'};
    if(unit!==['R02','R03'][result.matches[0]])return {reason:'different'};
    if(first+2*error>=head||rod+2*error>=next)return {reason:'bracket'};
    const gap=(a,b)=>[b-a-2*error,b-a,b-a+2*error];
    return {reason:'measured',unit,source,error,first,head,rod,next,
      before:gap(first,head),load:gap(head,rod),after:gap(rod,next),total:gap(first,next)};
  }
  function pair(a,b,verified){
    if(!a||a.reason!=='measured')return {reason:'empty'};
    if(!b||b.reason!=='measured')return {reason:'pending'};
    if(a.unit===b.unit)return {reason:'repeat'};
    if((a.source==='illustration')!==(b.source==='illustration'))return {reason:'mixed'};
    if(verified!==true)return {reason:'conditions'};
    const [short,long]=a.unit==='R02'?[a,b]:[b,a];
    const rows=['before','load','after','total'].map(key=>{
      const s=short[key],l=long[key];
      return {key,short:s,long:l,difference:[l[0]-s[2],l[1]-s[1],l[2]-s[0]]};
    });
    const [lo,,hi]=rows.at(-1).difference;
    return {reason:lo>0?'short':hi<0?'long':'unresolved',rows};
  }
  return {band,compare,predict,review,cycle,pair};
})();
if(typeof module==='object'&&module.exports)module.exports=ReloadTiming;
