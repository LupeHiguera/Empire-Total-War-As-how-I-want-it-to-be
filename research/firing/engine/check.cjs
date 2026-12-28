'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {plan, snapshot, fallback, END, sightLine, spacing}=require('./orders.js');
const audit=path.resolve(__dirname,'../logs/engine.json');
const db=path.resolve(__dirname,'../evidence.json');
const fireCount=(options,t=END)=>snapshot(plan(options),t).filter(s=>s.fired).length;
if (fs.existsSync(audit)) {
  const {targetGate,aimArc,categoryAbilityChecks}=JSON.parse(fs.readFileSync(audit,'utf8'));
  assert.equal(categoryAbilityChecks,108);
  for(const [category,states] of Object.entries(targetGate)){
    for(const [ability,result] of Object.entries(states)){
      assert.equal(fallback(category,ability==='dismount'),result==='fallback');
    }
  }
  if(fs.existsSync(db)){
    const {aimStudy}=JSON.parse(fs.readFileSync(db,'utf8'));
    if(aimStudy){
      const row=aimStudy.find(r=>r.examples.includes('Osterbottens'));
      assert.equal(row.zeroBasedField,aimArc.zeroBasedColumn);
      assert.deepEqual([row.darthmodDegrees,row.patch2Degrees],[90,70]);
      console.log('Entity data matches audited angular field and preview choices.');
    }
  }
  console.log('Preview matches audited target outcomes for both states in all six categories.');
}
const study=path.resolve(__dirname,'../logs/mechanics.json');
if(fs.existsSync(study)&&fs.existsSync(db)){
  const {volleyFlag,body}=JSON.parse(fs.readFileSync(study,'utf8'));
  const {volleyTest,aimStudy,lateComparison}=JSON.parse(fs.readFileSync(db,'utf8'));
  assert.ok(Math.abs(lateComparison.shared.fileSpacing-spacing.file)<1e-6);
  assert.equal(lateComparison.shared.rankSpacing,spacing.row);
  if(volleyTest){
    assert.equal(volleyTest.field,volleyFlag.unitStatsLandField);
    assert.equal(volleyTest.editorLabel,volleyFlag.label);
    assert.deepEqual(volleyTest.changes,{[volleyFlag.unitStatsLandField]:1});
  }
  if(aimStudy)for(const entity of aimStudy){
    if(entity.examples.includes('Osterbottens'))assert.ok(Math.abs(entity.initialBody.darthmod.queryRadius-spacing.radius)<1e-6);
    assert.deepEqual([body.radiusField,body.heightField],[12,16]);
    for(const r of Object.values(entity.initialBody))assert.ok(Math.abs(r.queryRadius-r.radius*body.radiusScale)<1e-6);
  }
}
assert.equal(fireCount({}),12);
assert.equal(sightLine(0).blocker.rank,2);
assert.equal(sightLine(7).blocker,undefined);
assert.equal(sightLine(12).blocker.rank,1);
assert.throws(()=>sightLine(31));
assert.equal(fireCount({canSkirmish:true}),36);
assert.equal(fireCount({canSkirmish:true,stagger:false}),12);
assert.equal(fireCount({canSkirmish:true,late:[0,12,24]},30),33);
assert.equal(plan({canSkirmish:true,type:'infantry'}).mode,'rank');
assert.ok(plan({canSkirmish:true}).men.every(m=>m.kneel===null));
assert.equal(fireCount({charge:true}),12);
assert.equal(fireCount({type:'infantry'}),36);
assert.equal(fireCount({type:'dragoons'}),12);
assert.equal(fireCount({type:'dragoons',dismounted:true}),36);
const rank={order:'rank'}, together={order:'together'};
assert.deepEqual([19,20,46,72].map(t=>fireCount(rank,t)),[0,12,24,36]);
assert.equal(fireCount({...rank,charge:true}),24);
assert.equal(fireCount({...rank,stagger:false}),36);
assert.equal(fireCount({...together,stagger:false}),24);
assert.equal(fireCount({...rank,stagger:false,kneelClears:false}),12);
assert.equal(fireCount({...together,stagger:false,kneelClears:false}),12);
assert.equal(fireCount({...rank,kneelClears:false}),36);
assert.equal(fireCount({...together,charge:true}),36);
assert.equal(fireCount({...together,late:[2,9,15,30]},56),0);
assert.equal(fireCount({...together,late:[2,9,15,30]},57),36);
assert.equal(fireCount({...together,charge:true,contact:57,late:[2]}),0);
assert.equal(fireCount({...rank,charge:true,contact:45,late:[30]}),12);
assert.equal(fireCount({...together,oblique:true,arc:90}),23);
assert.equal(fireCount({...together,oblique:true,arc:70}),19);
assert.equal(snapshot(plan(rank),30)[0].low,true);
assert.equal(snapshot(plan(),30)[0].low,false);
assert.equal(snapshot(plan(),30)[0].state,'reload');
assert.equal(snapshot(plan(together),15)[0].state,'aim');
assert.ok(fireCount({...rank,cover:true})<36);
assert.throws(()=>plan({order:'unknown'}));
assert.throws(()=>plan({contact:0}));
let cases=0;
for(const order of ['default','rank','together'])
for(const contact of [10,20,21,46,57,68,72,73,100])
for(const arc of [70,90])
for(const mask of Array.from({length:128},(_,i)=>i)){
  const r=plan({order,arc,contact,charge:!!(mask&1),stagger:!!(mask&2),cover:!!(mask&4),
    oblique:!!(mask&8),late:mask&16?[2,9,15,30]:[],kneelClears:!!(mask&32),canSkirmish:!!(mask&64)});
  const times=new Set();
  for(const m of r.men){
    if(m.fire===null){assert.ok(m.reason);continue}
    assert.equal(m.reason,null);
    assert.ok(m.fire<r.stop&&m.fire>=m.ready+10&&m.bearing<arc/2);
    times.add(m.fire);
  }
  if(order==='together')assert.ok(times.size<=1);
  cases++;
}
console.log('Passed one-cycle scenarios and',cases,'illustrative policy combinations.');
