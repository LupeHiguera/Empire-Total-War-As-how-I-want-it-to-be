// Orders for two already distinct infantry units. One sample per half second.
// Both implementations consume the same constants. The Lua version runs in a
// historical scenario script. This version drives the offline comparison.
(function (host) {
  'use strict';
  const standard = Object.freeze({
    interval:6, prepare:4, cushion:1, history:4, timeout:8,
    tangent:Math.tan(35*Math.PI/180), standOff:15, margin:0.05, drift:0.75, close:60, screen:16.79,
    holdDepth:86, holdLimit:12, holdSlack:0.001
  });
  const modes = Object.freeze(['U','S','R']);
  const codes = Object.freeze([...modes,...modes.map(m=>m.toLowerCase()),'1','2','3']);
  function variant(mode,hold,protect) {
    if(!modes.includes(mode))throw Error('Unknown permission plan');
    return codes[modes.indexOf(mode)+(hold?(protect?6:3):0)];
  }
  const baseMode=code=>modes[codes.indexOf(code)%3];
  const finite = v => Number.isFinite(v) && Math.abs(v)<=100000;
  function point(p) {
    if(!p || !finite(p.x) || !finite(p.z))throw Error('Bad position');
    return {x:p.x,z:p.z};
  }
  function basis(axis) {
    const {x,z}=point(axis);
    const n=Math.sqrt(x*x+z*z);
    if(n<0.001)throw Error('Bad march direction');
    return {x:x/n,z:z/n};
  }
  function settings(options={}) {
    for(const key of Object.keys(options)){
      if(!['interval','prepare','cushion','tangent'].includes(key))throw Error('Unexpected option');
      const n=options[key];
      if(key==='tangent'){
        if(!Number.isFinite(n)||n<0.3||n>1.2)throw Error('Bad sector');
      }else if(!Number.isInteger(n)||n<(key==='cushion'?0:1)||n>8)throw Error('Bad delay');
    }
    return {...standard,...options};
  }
  // x and z are on the ground. The front axis is the final planned leg of
  // the march. Neither bearing nor a real charge state is inferred from it.
  function project(f,x,z) {
    return {depth:x*f.x+z*f.z,side:x*f.z-z*f.x};
  }
  // Other centre to the finite shooter-to-rider segment. This is only a
  // proximity veto. No individual files, terrain or engine sight checks.
  function blocked(u,other,dx,dz,radius) {
    const x=other.x-u.x,z=other.z-u.z;
    const k=Math.max(0,Math.min(1,(dx*x+dz*z)/(dx*dx+dz*dz)));
    return (x-k*dx)**2+(z-k*dz)**2<=radius**2;
  }
  function make(code,axis,options) {
    const c=settings(options),f=basis(axis);
    if(!codes.includes(code))throw Error('Unknown policy');
    const mode=baseMode(code),flexible=codes.indexOf(code)>=6;
    let at=0,lead=null,inRange=null;
    let gate=code===mode?{tick:0,cause:'free'}:null;
    const opened=[null,null],entered=[null,null],past=[];
    function measure(i,t,q) {
      const u=q.lines[i],r=q.rider,dx=r.x-u.x,dz=r.z-u.z;
      const {depth,side}=project(f,dx,dz),gap=Math.sqrt(dx*dx+dz*dz);
      const settled=past.length===c.history && past.every(p=>
        (p.lines[i].x-u.x)**2+(p.lines[i].z-u.z)**2<=c.drift*c.drift);
      entered[i]=u.inside?(entered[i]??t):null;
      const state=!u.inside?'outside':depth<=c.standOff+c.margin?'behind':
        depth*c.tangent-Math.abs(side)<=c.margin?'angle':!settled?'moving':
        blocked(u,q.lines[1-i],dx,dz,c.screen)?'screen':'ready';
      // If we wait for another sample, can the preparation allowance still
      // fit? Project only the riders. A turning horse can defeat both estimates.
      let risk=null,estimate=null;
      if(state==='ready'){
        for(const span of [1,c.history]){
          const last=past[past.length-span].rider;
          const k=(1+c.prepare+c.cushion)/span;
          const x=dx+(r.x-last.x)*k,z=dz+(r.z-last.z)*k;
          const p=project(f,x,z);
          const d=p.depth-c.standOff,a=p.depth*c.tangent-Math.abs(p.side);
          const clearance=Math.min(d,a);
          const depthRisk=d<=c.margin;
          if(!estimate||Number(depthRisk)>Number(estimate.depthRisk)||
            (depthRisk===estimate.depthRisk&&clearance<estimate.clearance)){
            estimate={x:x+u.x,z:z+u.z,span,clearance,depthRisk};
          }
          if(d<=c.margin)risk='depth';
          else if(!risk&&a<=c.margin)risk='arc';
        }
      }
      return {state,depth,side,gap,settled,risk,estimate,signal:null,open:opened[i]};
    }
    return function step(input) {
      if(!input||input.tick!==at+1||input.tick>480)throw Error('Missing sample');
      if(!Array.isArray(input.lines)||input.lines.length!==2)throw Error('Need two lines');
      const q={rider:point(input.rider),lines:input.lines.map(v=>{
        if(typeof v.inside!=='boolean')throw Error('Bad range flag');
        return {...point(v),inside:v.inside};
      })};
      const t=++at,rows=[measure(0,t,q),measure(1,t,q)];
      // The last two sets introduce a common hold before the three
      // different orders. A continuously visible halt cannot freeze it.
      if(!gate){
        inRange=q.lines.some(u=>u.inside)?(inRange??t):null;
        if(inRange!==null){
          const cause=rows[0].depth<=c.holdDepth+c.holdSlack?'depth':
            rows.some((r,i)=>q.lines[i].inside&&r.gap<=c.close)?'near':
            t-inRange>=c.holdLimit?'deadline':
            flexible&&rows.some(r=>r.risk)?'risk':null;
          if(cause)gate={tick:t,cause};
        }
      }
      for(const [i,row] of rows.entries()){
        if(!gate&&row.state==='ready')row.state='withheld';
        if(opened[i]||row.state==='withheld')continue;
        if(row.state==='ready'){
          if(!lead){
            lead={tick:t,index:i};
            row.signal='first';
          }else if(mode==='U')row.signal='free';
          else if(t-lead.tick>=c.interval)row.signal='interval';
          else if(mode==='R'&&row.risk)row.signal=row.risk;
        }else if(entered[i]!==null&&(row.gap<=c.close||t-entered[i]>=c.timeout)){
          // This safety return is not evidence for a well-aimed signal.
          row.signal='fallback';
        }
        if(row.signal)row.open=opened[i]=Object.freeze({tick:t,reason:row.signal});
      }
      past.push(q);
      if(past.length>c.history)past.shift();
      return {tick:t,lead:lead?{...lead}:null,gate:gate?{...gate}:null,rows};
    };
  }
  // Scoring happens separately, after every order has been decided. Require
  // start and endpoint plus every intervening sample. Missing data is open.
  function assess(states,prepare) {
    if(!Number.isInteger(prepare)||prepare<1||prepare>12)throw Error('Bad observation window');
    return [0,1].map(i=>{
      const row=states.find(s=>s.rows[i].signal);
      if(!row)return {tick:null,reason:null,status:'waiting'};
      const tick=row.tick,reason=row.rows[i].signal,until=tick+prepare;
      if(reason==='fallback')return {tick,reason,status:'returned'};
      for(let t=tick;t<=until;t++){
        if(!states[t-1]||states[t-1].tick!==t)return {tick,reason,until,status:'unknown'};
        const state=states[t-1].rows[i].state;
        if(state!=='ready')return {tick,reason,until,status:'cut',lost:t,why:state};
      }
      return {tick,reason,until,status:'clear'};
    });
  }
  function run(samples,axis,mode,options={},measure=settings(options).prepare) {
    const step=make(mode,axis,options);
    const states=samples.map(frame=>step(frame));
    const grants=assess(states,measure);
    const both=grants.every(v=>v.status==='clear');
    return {mode:baseMode(mode),code:mode,states,grants,both,spacing:both?Math.abs(grants[1].tick-grants[0].tick):null};
  }
  const api={standard,modes,codes,baseMode,variant,project,basis,make,settings,run,assess};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else host.Support=api;
})(globalThis);
