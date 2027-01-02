// Illustrative, one-cycle policy for a rank-trained line. No engine calls.
// The mounted category and horizontal half-arc tests are backed by audit.py.
// Group timing, target pairing, stance and obstruction are design choices.
(function (host) {
  'use strict';
  const FILES=12, RANKS=3, END=100, mounted=['cavalry','cavalry_camels','dragoons'];
  const fallback=(type,dismounted)=>mounted.includes(type)&&!dismounted;
  const enemyY=(charge,stop,t)=>charge?59+141*Math.min(1,t/stop):59;
  function plan({type='cavalry',dismounted=false,charge=false,order='default',
                 stagger=true,kneelClears=true,canSkirmish=false,cover=false,late=[],contact=68,oblique=false,arc=90}={}){
    if(!['default','rank','together'].includes(order))throw Error('Unknown order');
    if(!(contact>0&&contact<=END&&arc>0&&arc<=180))throw Error('Invalid timing or arc');
    const gate=fallback(type,dismounted);
    const mode=order==='default'?(gate?(canSkirmish?'open':'front'):'rank'):order;
    const stop=charge?contact:END+1;
    const men=Array.from({length:FILES*RANKS},(_,id)=>{
      const row=Math.floor(id/FILES),file=id%FILES;
      const x=84+file*44+(stagger?(row-1)*14:0);
      const ready=late.includes(id)?47:0;
      return {id,row,file,x,y:235+row*54,ready,fire:null,kneel:null,reason:null,bearing:null};
    });
    let release=20;
    for(let r=0;r<RANKS;r++){
      const row=men.filter(m=>m.row===r);
      if(mode==='front'&&r>0){for(const m of row)m.reason='held';continue}
      // The coordinated order waits for late loaders. Rank fire waits by group.
      if(mode==='together')release=Math.max(20,...men.map(m=>m.ready+10));
      else if(mode==='rank')release=Math.max(release,...row.map(m=>m.ready+10));
      for(const m of row){
        const time=mode==='front'||mode==='open'?Math.max(release,m.ready+10):release;
        if(time>=stop){m.reason=charge?'contact':'cycle';continue}
        if(mode==='together'&&r===0)m.kneel=time-8;
        // For the right-flank exercise, aim at the nearest part of the enemy line.
        // The model treats a centered formation as offering a target in each lane.
        const dx=oblique?Math.max(0,446-m.x):0;
        m.targetY=enemyY(charge,stop,time);
        m.distance=Math.hypot(dx,m.y-m.targetY);
        const slope=dx/(m.y-m.targetY);
        m.bearing=Math.atan(slope)*180/Math.PI;
        const lane=y=>m.x+(m.y-y)*slope;
        const blocked=men.some(f=>f.row<r&&Math.abs(f.x-lane(f.y))<10&&
          (!kneelClears||f.kneel===null||f.kneel>time));
        if(m.bearing>=arc/2)m.reason='arc';
        else if(cover&&m.targetY<=159&&lane(159)>=253&&lane(159)<=392)m.reason='cover';
        else if(blocked)m.reason='blocked';
        else m.fire=time;
        if(mode==='rank'&&r<2)m.kneel=time+6<stop?time+6:null;
      }
      if(mode==='rank')release+=26;
    }
    return {men,gate,mode,stop,order,cover,charge,oblique,arc,kneelClears};
  }
  function snapshot(plan,time){
    const t=Math.min(END,Math.max(0,time));
    return plan.men.map(m=>{
      const fired=m.fire!==null&&m.fire<=t;
      const flash=fired&&t-m.fire<5;
      const low=m.kneel!==null&&m.kneel<=t;
      let state;
      if(t>=plan.stop)state='contact';
      else if(flash)state='fire';
      else if(fired||t<m.ready)state='reload';
      else if(m.fire!==null&&m.fire-t<=10)state='aim';
      else if(['blocked','cover','arc'].includes(m.reason))state=m.reason;
      else state='wait';
      return {...m,state,fired,low};
    });
  }
  // Separate plan-view sensitivity test. Use listed spacings as distances
  // between centers. Assume the shot passes at standing torso height.
  const spacing={file:0.85,row:2,radius:0.28*0.65};
  function sightLine(degrees){
    if(!(degrees>=0&&degrees<=30))throw Error('Expected a bearing from 0 to 30 degrees');
    const angle=degrees*Math.PI/180;
    const men=[];
    for(const rank of [2,1]){
      const y=(3-rank)*spacing.row;
      for(let file=-3;file<=5;file++){
        const x=spacing.file*file;
        const along=x*Math.sin(angle)+y*Math.cos(angle);
        const distance=Math.abs(y*Math.sin(angle)-x*Math.cos(angle));
        men.push({rank,x,y,along,distance,blocks:along>0&&distance<=spacing.radius});
      }
    }
    return {men,dx:Math.tan(angle),blocker:men.find(m=>m.blocks)};
  }
  const api={FILES,RANKS,END,fallback,plan,snapshot,enemyY,spacing,sightLine};
  if(typeof module==='object')module.exports=api;
  else host.DrillRange=api;
})(globalThis);
