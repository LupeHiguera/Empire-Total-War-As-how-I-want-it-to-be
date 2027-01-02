// Verify the design trajectories at 5 ms spacing, independent of display FPS.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pose,sets,closest,sub,len,dot}=require('./movement.js');
const {build}=require('./build.cjs');
const home=build();
const rounded=n=>Math.round(n*1e5)/1e5;
const near=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<=tol,'Difference '+Math.abs(a-b));
near(closest([0,0,0],[2,0,0],[1,0,-1],[1,0,1]).gap,0);
near(closest([0,0,0],[2,0,0],[1,1,0],[3,1,0]).gap,1);
near(closest([0,0,0],[1,0,0],[2,1,0],[3,1,0]).gap,Math.SQRT2);
assert.throws(()=>pose('invalid',0),/Unknown/);
const results=[];
for(const set of sets){
  let before=null,closestShaft=Infinity,closestTorso=Infinity,fastest=0,armSlack=Infinity,legSlack=Infinity;
  const intervals=[];
  const n=Math.round(set.duration*200);
  const first=pose(set.id,0);
  const end=pose(set.id,set.duration);
  for(const color of ['blue','red'])assert.deepEqual(first[color].p,end[color].p);
  for(const [i,[t]] of set.cues.entries())assert.equal(pose(set.id,t).tag,i);
  for(let i=0;i<=n;i++){
    const r=pose(set.id,i/200);
    const gap=r.pair.gap;
    assert(gap>=.04-1e-7,'Shaft overlap');
    closestShaft=Math.min(closestShaft,gap);
    closestTorso=Math.min(closestTorso,r.torso.gap);
    if(r.contact){
      if(!before?.contact)intervals.push({startMs:i*5,attack:r.attack});
      intervals.at(-1).endMs=i*5;
      assert(r.pair.s>.3&&r.pair.t>.3&&r.pair.s<.94&&r.pair.t<.94);
      const connector=sub(r.pair.a,r.pair.b);
      for(const {p} of [r.blue,r.red])near(dot(connector,sub(p.tip,p.butt)),0);
    }
    for(const color of ['blue','red']){
      const p=r[color].p;
      for(const [key,point] of Object.entries(p)){
        assert(point.every(Number.isFinite));
        if(before)fastest=Math.max(fastest,len(sub(point,before[color].p[key]))*200);
      }
      assert(p.footA[1]>=.069-1e-7&&p.footB[1]>=.069-1e-7);
      near(Math.min(p.footA[1],p.footB[1]),.069);
      near(len(sub(p.tip,p.butt)),1.882);
      for(const name of ['A','B']){
        const hand=p['hand'+name],elbow=p['elbow'+name],shoulder=p['shoulder'+name];
        const knee=p['knee'+name],foot=p['foot'+name],thigh=p['thigh'+name];
        armSlack=Math.min(armSlack,.647-len(sub(hand,shoulder)));
        legSlack=Math.min(legSlack,.9-len(sub(foot,thigh)));
        near(len(sub(elbow,hand)),.335);
        near(len(sub(shoulder,elbow)),.312);
        near(len(sub(thigh,knee)),.448);
        near(len(sub(knee,foot)),.452);
        near(len(sub(hand,p.butt))+len(sub(hand,p.tip)),1.882);
        if(before){
          const prior=before[color].p['foot'+name];
          if(foot[1]===.069&&prior[1]===.069)near(len(sub(foot,prior)),0);
        }
      }
    }
    before=r;
  }
  assert(fastest<4&&armSlack>.004&&legSlack>.01);
  assert(closestTorso>.15);
  const expected=set.id==='evade'?[]:[{startMs:990,endMs:1350,attack:'blue'}];
  if(set.id==='return')expected.push({startMs:3150,endMs:3510,attack:'red'});
  assert.deepEqual(intervals,expected);
  if(set.id==='evade')assert(closestTorso>.38);
  results.push({id:set.id,samples:n+1,intervals,closestShaftAxes:rounded(closestShaft),nearestTipSegmentToTorsoAxis:rounded(closestTorso),
    peakJointOrTipSpeed:rounded(fastest),smallestArmReachMargin:rounded(armSlack),smallestLegReachMargin:rounded(legSlack)});
}
const report={scope:'Procedural offline proxy geometry in metres. No runtime, reaction, historical or damage inference.',intervalMs:5,results};
fs.writeFileSync(path.join(home,'checks.json'),JSON.stringify(report,null,2)+'\n');
console.log('Paired motion review passed across '+results.reduce((s,r)=>s+r.samples,0)+' poses. Three exchanges, three contact intervals, no sliding planted feet. Open local/melee/pair/index.html.');
