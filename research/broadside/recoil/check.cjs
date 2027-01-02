'use strict';
const assert=require('node:assert/strict');
const {assemble}=require('./study.cjs');
const {synthetic,direct}=require('./check-math.cjs');
const {verify}=require('./check-fleet.cjs');
const {make}=require('./build.cjs');

function run(build=false){
  try{require('node:os').setPriority(0,10);}catch{}
  const math=synthetic(),cross=direct();
  let pending;
  const study=assemble(cross.probe,cross.inspect,build?((digest,item)=>{pending={digest,item};}):null);
  const fleet=verify(study),check=cross.results;
  const paired=!!study.change;
  const expected=paired?(fleet.keys.includes('refit')?8177:5277):1332;
  assert.equal(check.clear+check.hit,expected);
  assert.deepEqual(Object.keys(check.hulls),fleet.keys);
  assert(check.levels.every(n=>n>250)&&check.hit>0&&check.clear>0&&check.witnesses>0);
  const report=make(study,{math,check,...fleet});
  const {empire,current,room}=fleet.hulls;
  console.log('Gun motion • 675 bone transforms • two clips • 128 poses • four levels • '+math.count+' axis checks.');
  console.log('Triangle pairs • '+check.witnesses+' witness spans • '+(check.clear+check.hit)+
    ' independent pose checks • '+fleet.marks.points+' display checks.');
  console.log('British controls • '+empire.zero.line+' of 252 long lines cross • '+empire.zero.total+
    ' moving barrels touch at zero • both sources agree on these stations.');
  if(paired){
    const {sections,poses,worst}=fleet.sections,truck=fleet.furniture;
    console.log('Deck height • eight aft stations • 140 table fields verified in memory • drop '+
      study.heights.low.toFixed(4)+' through '+study.heights.high.toFixed(4)+'.');
    const wheels=fleet.wheels;
    console.log('Wheel height • '+wheels.centre[0].below+' of 280 cross the planks at rest after lowering • '+
      wheels.slope[0].below+' when tilted • '+wheels.totals[0].below+' of 35840 below across both clips at detail 1.');
    console.log('Wheel drawings • '+fleet.projections.count+' gaps • maximum error '+fleet.projections.worst.toFixed(7)+
      ' • '+wheels.shifted+' checks at +0.370 and +'+(wheels.reach/1000).toFixed(3)+'.');
    console.log('Matched slices • '+poses+' contact poses • '+sections+' measurements • maximum error '+worst.toFixed(6)+'.');
    console.log('Carriage • '+truck.body+' chassis and '+truck.rear+' rear wheel contacts with the edited fixtures at zero become zero.');
    const sum=h=>h.details.reduce((n,levels)=>n+levels[0].fire+levels[0].back,0);
    console.log('Swedish comparison • 70 mounts • 63 directions • closest detail at zero goes from '+
      current.zero.total+' to '+room.zero.total+' of 4410 • all four levels go from '+sum(current)+' to '+sum(room)+' poses.');
    console.log('Hull details • '+study.change.joints.panels+' panel contacts retained • four post feet checked against the planks.');
    console.log('Trial limits • '+fleet.delta.removed+' pose and placement contacts removed • '+
      fleet.delta.added+' added • '+study.change.tests+' old routes unchanged • mount origin unverified.');
  }else console.log('Swedish comparison • optional hull absent. Trial limits • British controls only.');
  console.log('Recoil preview • '+report.page.slice(0,16)+' • local/broadside/recoil/index.html');
  if(build){
    assert(pending,'Supply the checked Swedish source build before creating the comparison.');
    const {read,digest}=require('../../../coordination/variant.cjs');
    const path=require('node:path');
    const raw=read(path.resolve(__dirname,'../../../local/naval/Svea_Nordstjernan.pack'));
    assert.equal(digest(raw),pending.digest,
      'The parent changed during the sweep. Run the study again.');
    const receipt=require('../ship.cjs').verifyLocal({digest:pending.digest},[pending.item],true);
    assert(receipt.built&&receipt.version===study.change.version);
    console.log('Verified separate local comparison in local/broadside/'+receipt.version+'.');
  }
  console.log('No game launch or deployment.');
  return report;
}
module.exports={run};
if(require.main===module)run();
