'use strict';
// The plans have already run. Moving the cut changes only the score.
// Time is in ticks of 0.1 s. A discharge on the cutoff is too late.
const Release=(()=>{
  const keys=['surprise','cancel','file','charge','lane','reload'];
  const rules=['formed','responsive','fileRisk','fileSingle'];
  const time=t=>(t/10).toFixed(1);
  const signed=n=>n>0?'+'+n:String(n);
  function score(fired,cut,id){
    const byRank=[0,0,0],waves=new Map();
    let late=0;
    fired.forEach((at,i)=>{
      if(at===null)return;
      if(at>=cut){late++;return;}
      byRank[Math.floor(i/12)]++;
      waves.set(at,(waves.get(at)||0)+1);
    });
    return {byRank,late,total:byRank.reduce((a,b)=>a+b,0),picked:fired[id],
      waves:[...waves].sort(([a],[b])=>a-b)};
  }
  function read(scene,at,early){
    if(!Number.isInteger(at)||at<0||at>80||!Number.isInteger(early)||early<0||early>10)
      throw Error('Choose an arrival and cutoff on the grid.');
    if(scene.impact===null&&early!==0)throw Error('Stationary exercise has no bracing cutoff.');
    const cut=scene.cut-early,line=scene.rows[at];
    const panels=line.plans.map(fired=>({...score(fired,cut,scene.id),fired}));
    return {at,early,cut,panels,line};
  }
  // Each cell is the difference in shots between D and its chosen reference.
  // The three planes correspond to the other three drills.
  function grid(scene){
    return Array.from({length:scene.impact===null?1:11},(_,early)=>scene.rows.map(({plans})=>{
      const n=plans.map(p=>p.reduce((a,t)=>a+Number(t!==null&&t<scene.cut-early),0));
      return n.slice(0,3).map(x=>n[3]-x);
    }));
  }
  return {keys,rules,time,signed,score,read,grid};
})();
if(typeof module!=='undefined')module.exports=Release;
