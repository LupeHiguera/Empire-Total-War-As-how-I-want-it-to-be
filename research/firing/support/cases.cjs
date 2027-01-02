// Hypothetical approaches. Distances are inputs to a geometric exercise.
// The range bit in an actual historical script always comes from the unit.
(function(host){
  'use strict';
  const P=typeof module==='object'?require('./policy.js'):host.Support;
  const presets=[
    ['approach','Long approach',134,8,'A first sees the riders at 134 m. B sees them later. Try the same path with the 86 m hold off and on.'],
    ['fast','Fast riders',129,12,'Fast riders and a wider gap between the two units can make even a simultaneous order at 86 m too late. Try breaking the hold early.'],
    ['break','Swerve and return',91,8,'The riders approach off centre, swerve away from B and then return. Compare an early warning against keeping the hold.'],
    ['front','Straight charge',86,8,'Both units begin settled. The riders approach A. B has less time before the riders pass the edge of its sector.'],
    ['room','Room to wait',115,6,'A slower approach leaves space for the whole interval.'],
    ['rush','Too close',66,10,'Even the first possible order may leave the supporting line too little time.'],
    ['side','Crossing',72,5,'The riders move sideways at constant depth. A test of the forward sector without any head-on speed.'],
    ['halt','Halt and charge',79,9,'The riders wait until +0.5 s before moving. Compare the short and long estimates.'],
    ['feint','Turn back',78,8,'After a short burst the riders veer away from B, stop closing and return. A fixed wait can win here.'],
    ['late','A still moving',110,6,'The targeted unit keeps moving until +0.5 s. B can take the first order.'],
    ['screen','A in the way',91,8,'B forms behind A. A centre near the line of aim vetoes the normal order. The safety return can still apply.'],
    ['flicker','Range drops',94,6,'The exercise removes B’s range flag for one sample at +1.5 s. No projection of rider motion predicts it.'],
    ['flank','On the flank',84,2,'The riders approach well outside the planned sector. Returning fire at will cannot certify a clear shot.'],
    ['short','Record ends',115,6,'The recording ends at +3.5 s. A later order lacks enough follow-up to score.']
  ].map(([key,title,distance,speed,about])=>({key,title,distance,speed,about}));
  const axis=Object.freeze({x:-57,z:-10});
  const origin=Object.freeze({x:-112,z:360});
  const zero=5;
  const seconds=tick=>(tick-zero)/2;
  function world(depth,side,f=P.basis(axis),o=origin){
    return {x:o.x+f.x*depth+f.z*side,z:o.z+f.z*depth-f.x*side};
  }
  function local(p,f=P.basis(axis),o=origin){
    return P.project(f,p.x-o.x,p.z-o.z);
  }
  function make(key,changes={}){
    const original=presets.find(r=>r.key===key);
    if(!original)throw Error('Unknown approach');
    const {distance=original.distance,speed=original.speed,spacing=key==='fast'?40:38}=changes;
    if(![distance,speed,spacing].every(Number.isFinite)||distance<40||distance>140||
      speed<0||speed>20||spacing<20||spacing>60)throw Error('Invalid approach');
    const samples=[];
    const end=key==='short'?12:(changes.hold||['approach','fast','break'].includes(key)?31:21);
    for(let tick=1;tick<=end;tick++){
      const t=seconds(tick);
      let d=distance-speed*t,a=0;
      if(key==='side'){d=distance;a=-speed*t;}
      if(key==='halt')d=distance-speed*Math.max(0,t-0.5);
      if(key==='feint'){
        d=distance-speed*Math.min(t,1.5);
        a=-10*Math.max(0,Math.min(t-0.5,2.5-t));
      }
      if(key==='break'){
        d=distance-speed*Math.min(t,1);
        a=-14-10*Math.max(0,Math.min(t,3-t));
      }
      if(key==='flank')a=-63;
      const rider=world(d,a);
      const first=world(key==='late'?Math.min(0,3*(t-0.5)):0,0);
      const second=key==='screen'?world(-26,spacing/2-1.5):world(0,spacing);
      const lines=[first,second].map((u,i)=>({...u,inside:t>=0&&
        Math.hypot(u.x-rider.x,u.z-rider.z)<=135&&!(key==='flicker'&&i===1&&t===1.5)}));
      samples.push({tick,rider,lines});
    }
    return {key,axis,samples,spacing,distance,speed,hold:!!changes.hold,protect:!!changes.hold&&!!changes.protect};
  }
  function compare(plan,options={},watch){
    return P.modes.map(m=>P.run(plan.samples,plan.axis,P.variant(m,plan.hold,plan.protect),options,watch));
  }
  // Each cell compares success of the fixed and responsive orders under one
  // disclosed set of assumptions, including the follow-up observation length.
  function grid(key,spacing=38,options={},watch,hold=false,protect=false){
    const rows=[],totals={both:0,fixed:0,adaptive:0,neither:0};
    for(let speed=2;speed<=14;speed+=2){
      const row=[];
      for(let distance=60;distance<=120;distance+=5){
        const plan=make(key,{spacing,distance,speed,hold,protect});
        const s=P.run(plan.samples,axis,P.variant('S',hold,protect),options,watch);
        const r=P.run(plan.samples,axis,P.variant('R',hold,protect),options,watch);
        const result=s.both?(r.both?'both':'fixed'):(r.both?'adaptive':'neither');
        totals[result]++;
        row.push({speed,distance,result});
      }
      rows.push(row);
    }
    return {rows,totals};
  }
  const api={presets,axis,origin,zero,seconds,world,local,make,compare,grid};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else host.Approaches=api;
})(globalThis);
