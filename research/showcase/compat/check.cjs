'use strict';
const assert=require('node:assert/strict');
const {load,installed,verify,rosterCost,headerFunds}=require('./read.cjs');
assert(!process.argv[2]);
const bundle=load(),db=installed();
const report=verify(bundle,db);
assert(report.sessionMatch,'Candidate has passed static checks but lacks the matching reviewed session signature');
assert.deepEqual(report.snapshots.map(s=>s.sweden.balance),[[7768,7916],[7058,7116]]);
assert(report.snapshots.every(s=>s.russia.prices.join(',')==='2580,2400'));
assert.deepEqual(report.precedents,{
  'infantry_line/flutist':12,'infantry_melee/drummer':12,'infantry_line/drummer':105,
  'infantry_grenadiers/flutist':1,'infantry_grenadiers/drummer':24
});
assert.deepEqual(report.stock,{
  infantryRows:496,lateRows:329,lateSizeRange:[100,600],late500LinesAtDepth4:7,
  lateThreeDeepLines:12,lateThreeDeepLineRange:[300,300],lateThreeDeepGrenadiers:1,
  lateGrenadierRange:[200,300],all48ManLandClasses:['artillery_foot'],above500:10,
  firstUnknownClassicMediumRange:{early:[7,10],late:[6,10]}
});
let rejected=0;
function reject(fn){
  assert.throws(fn,assert.AssertionError);rejected++;
}
for(const change of [
  t=>t.units[6][20]=0,
  t=>t.units[0][19]=1,
  t=>t.units[0][23]=1,
  t=>t.units[9][4]++,
  t=>t.unit_stats_land[7][1]=500,
  t=>t.unit_stats_land[6][43]=4,
  t=>t.unit_stats_land[0][5]=t.unit_stats_land[0][4],
  t=>t.unit_stats_land[1][6]=null,
  t=>t.units_to_exclusive_faction_permissions[1][1]='denmark',
  t=>t.battle_personalities[3][2]='unknown',
  t=>t.warscape_animated_lod.pop(),
  t=>t.unit_to_unit_abilities_junctions.pop(),
  t=>t.units[2][12]=t.units[1][12]
]){
  const tables=structuredClone(bundle.tables);
  change(tables);reject(()=>verify({...bundle,tables},db));
}
reject(()=>verify({...bundle,loc:bundle.loc.slice(1)},db));
const noIcon=new Map(bundle.files);
assert(noIcon.delete('ui\\units\\icons\\'+bundle.tables.units[5][12]+'_mask.tga'));
reject(()=>verify({...bundle,files:noIcon},db));
for(const [i,b] of bundle.presets.entries()){
  const bad=Buffer.from(b);bad[bad.length-3]^=1;
  reject(()=>headerFunds(bad,i));
  reject(()=>headerFunds(b,1-i));
}
const example={u:bundle.tables.units[6].slice(),l:bundle.tables.unit_stats_land[6]};
reject(()=>rosterCost([example],'Early',10000));
reject(()=>rosterCost([example],'Late',100));
for(const index of [16,23]){
  const limited={...example,u:example.u.slice()};limited.u[index]=1;
  reject(()=>rosterCost([limited,limited],'Late',10000));
}
assert.deepEqual(verify(bundle,db),report);
console.log(report.revision+' passed. 12 private cards, two presets, 496 infantry rows and '+rejected+' rejected controls. No deployment tested.');
