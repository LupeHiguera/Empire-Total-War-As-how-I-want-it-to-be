// Score frame annotations from a continuous, normal-speed clip. Missing observations stay unknown.
'use strict';
const assert=require('node:assert/strict');
function measure(clip) {
  const names=['order','mainLine','lastMan','aim','fire','charge','contact','strike','break','flight'];
  assert(Number.isFinite(clip.fps)&&clip.fps>0);
  assert(clip.order!=null);
  for(const k of names){
    const n=clip[k];
    if(n!=null)assert(Number.isSafeInteger(n)&&n>=clip.order&&n>=0,k);
  }
  const gap=(a,b)=>clip[a]==null||clip[b]==null?null:(clip[b]-clip[a])/clip.fps;
  for(const [a,b] of [['mainLine','lastMan'],['aim','fire'],['charge','contact'],['contact','strike'],['break','flight']])
    if(gap(a,b)!=null)assert(gap(a,b)>=0,b+' before '+a);
  const lead=gap('fire','lastMan');
  return {
    form:gap('order','mainLine'),stragglers:gap('mainLine','lastMan'),
    readyToAim:gap('mainLine','aim'),aimToFire:gap('aim','fire'),orderToFire:gap('order','fire'),
    shotBeforeComplete:lead==null?null:lead>0,shotLead:lead,
    approach:gap('charge','contact'),meleeLag:gap('contact','strike'),routLag:gap('break','flight')
  };
}
function summarize(clips){
  assert(Array.isArray(clips)&&clips.length);
  const rows=clips.map(measure);
  const metrics={};
  for(const key of Object.keys(rows[0])){
    const seen=rows.map(r=>r[key]).filter(v=>v!=null);
    if(key==='shotBeforeComplete')metrics[key]={early:seen.filter(Boolean).length,known:seen.length};
    else{
      seen.sort((a,b)=>a-b);
      const mid=Math.floor(seen.length/2);
      metrics[key]={n:seen.length,median:seen.length?(seen[mid]+seen[Math.floor((seen.length-1)/2)])/2:null};
    }
  }
  return metrics;
}
module.exports={measure,summarize};
if(require.main===module){
  const groups=JSON.parse(require('node:fs').readFileSync(process.argv[2],'utf8'));
  for(const [label,clips] of Object.entries(groups))console.log(label,JSON.stringify(summarize(clips),null,2));
}
