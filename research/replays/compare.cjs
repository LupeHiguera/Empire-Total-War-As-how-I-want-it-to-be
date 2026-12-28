'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {replay,readStable,shape}=require('./reader.cjs');
const subject='Osterbottens';

function compare(control,trial,target=subject){
  const result=(status,extra={})=>({status,...extra});
  if(!equal(shape(control),shape(trial))||control.terrain!==trial.terrain)
    return result('map, seats or ordered roster differ');
  const before=control.sides.flatMap(s=>s.units),after=trial.sides.flatMap(s=>s.units);
  if(before.some((u,i)=>u.initial!==after[i].initial))return result('starting strengths differ');
  const at=before.findIndex(u=>u.id===target);
  if(at<0)return result('target absent');
  if(before.filter(u=>u.id===target).length!==1)return result('target occurs more than once');
  const facts={target,initial:before[at].initial,drillBefore:before[at].drill,drillAfter:after[at].drill,
    from:before[at].flag,to:after[at].flag};
  const drills=before.filter((u,i)=>u.drill!==after[i].drill).length;
  const otherStats=before.filter((u,i)=>u.statsRest!==after[i].statsRest).length;
  const capabilities=before.filter((u,i)=>u.capabilities!==after[i].capabilities).length;
  const unitSettings=before.filter((u,i)=>u.unitSettings!==after[i].unitSettings).length;
  const otherFlags=before.filter((u,i)=>i!==at&&u.flag!==after[i].flag).length;
  if(drills||otherStats||capabilities||otherFlags||unitSettings)
    return result('additional setup differences',{...facts,drills,otherStats,capabilities,unitSettings,otherFlags});
  if(facts.from===facts.to)return result('target flag unchanged',facts);
  if(facts.from===1)return result('target flag went from on to off',facts);
  return result('target flag went from off to on',facts);
}
module.exports={compare};
if(require.main===module){
  try{
    const [control,trial,target=subject]=process.argv.slice(2);
    if(!control||!trial||process.argv.length>5||!/^[a-z0-9_]{1,128}$/i.test(target))
      throw Error('usage');
    const result=compare(replay(readStable(control)),replay(readStable(trial)),target);
    console.log(JSON.stringify(result,null,2));
    console.log('Saved setup comparison only. Check the period, terrain conditions, positioning and rank discharges separately.');
    if(result.status!=='target flag went from off to on')process.exitCode=2;
  }catch{
    console.error('Supply two complete supported 1v1 Empire land replays, then an optional unit key.');
    process.exitCode=1;
  }
}
