// Run the exact inline model from the standalone demo. No browser or game required.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const source=id=>html.match(new RegExp('<script id="'+id+'">([\\s\\S]+?)</script>'))[1];
const model=vm.runInNewContext(source('doctrine')+'\nDrill');
new vm.Script(source('interface'));
assert.doesNotMatch(html,/<(?:script|img|link|iframe)[^>]+(?:src|href)=/i);
const {simulate,scenarios,inspect,COUNT,BRACE,TURN,FILES}=model;
const orders=run=>Array.from(run.decisions.filter(e=>e.kind==='order'),e=>e.mode);
const compare=(s,rule=simulate(s).s.compare)=>simulate(s,rule);
const fresh={forming:0,loading:0};

const charge=simulate();
assert.equal(charge.count,31);
assert.equal(charge.volleys.length,1);
assert.equal(new Set(charge.volleys[0].ids.map(id=>charge.men[id].rank)).size,3);
assert.equal(compare({}).count,0);
assert.equal(simulate({...fresh,forming:1}).count,35);
assert.equal(simulate({...fresh,loading:1}).count,35);
assert.equal(compare({...fresh,loading:1},'formed').gate,0);
assert.equal(compare({...fresh,forming:1},'loaded').gate,0);
assert.equal(simulate({...fresh,travel:1}).count,0);
assert.equal(simulate({...fresh,travel:2,order:'rank'}).count,12);
assert.equal(simulate({...fresh,travel:2,order:'volley'}).count,36);
assert.equal(simulate({...fresh,order:'volley',stagger:false,kneel:true}).count,12);
assert.equal(compare({...fresh},'front').count,12);
assert.equal(compare({...fresh,target:'foot'},'front').count,36);
assert.deepEqual(orders(charge),['volley']);
assert.deepEqual(orders(simulate({target:'horse'})),['rank']);
assert.deepEqual(orders(simulate({target:'foot'})),['rank']);
assert.deepEqual(orders(simulate({target:'rush',travel:2})),['volley']);
assert.deepEqual(orders(simulate({target:'charge',travel:12})),['rank']);
assert.deepEqual(orders(simulate({...scenarios.switch,order:'rank'})),['rank']);
const pivot=simulate(scenarios.switch);
assert.deepEqual(orders(pivot),['rank','volley']);
assert.equal(pivot.frames[TURN-1].mode,'rank');
assert.equal(pivot.frames[TURN].mode,'volley');
assert.equal(pivot.volleys[1].at,TURN+pivot.command.signal);
assert.deepEqual(Array.from(pivot.volleys,e=>e.ids.length),[12,24]);
assert.equal(pivot.count,36);
const surprise=simulate({...scenarios.switch,travel:1});
assert.deepEqual(orders(surprise),['rank']);
assert.equal(surprise.count,24);
assert.equal(surprise.volleys[1].at,32);
const lanes=simulate(scenarios.lanes);
assert.equal(lanes.count,36);
const first=lanes.volleys[0].at;
assert.equal(inspect(lanes,first,FILES).state,'blocked');
assert.equal(inspect(lanes,first+6,FILES).state,'ready');
assert.equal(inspect(lanes,first+6,2*FILES).state,'blocked');
assert.equal(simulate({...scenarios.lanes,kneel:false}).count,12);
const delayed=simulate(scenarios.exchange), patient=compare(scenarios.exchange);
assert(delayed.volleys[0].at<patient.volleys[0].at);
assert(delayed.count<patient.count);
assert.equal(simulate({order:'hold'}).count,0);
assert.deepEqual(orders(simulate({rank:false,volley:false})),['hold']);
assert.deepEqual(orders(simulate({order:'rank',rank:false})),['volley']);
assert.deepEqual(orders(simulate({order:'volley',volley:false})),['rank']);
assert.deepEqual(orders(simulate({...scenarios.shaken,retreat:true})),['withdraw']);
assert.deepEqual(orders(simulate({...scenarios.shaken,retreat:true,order:'rank'})),['rank']);
assert.deepEqual(orders(simulate({...scenarios.shaken,retreat:true,travel:3})),['volley']);
assert(!orders(simulate(scenarios.shaken)).includes('withdraw'));
for(const patch of [{training:'recruit'},{morale:30},{officers:2},{ncos:5}]){
  const weak=simulate(patch).command;
  assert(weak.signal>charge.command.signal);
  assert(weak.cadence>charge.command.cadence);
  assert(weak.threshold<charge.command.threshold);
}
assert(simulate({training:'veteran'}).command.signal<charge.command.signal);
for(const invalid of [{travel:0},{forming:-1},{morale:101},{loading:0.5},{stagger:0},
  {order:'unknown'},{training:'elite'},{target:'ships'},{officers:3},{ncos:7},{unlisted:1}]){
  assert.throws(()=>simulate(invalid),/Invalid|Unknown/);
}
assert.throws(()=>simulate({},'missing'),/Unknown/);
assert.throws(()=>inspect(charge,10,COUNT),/Invalid/);
assert.throws(()=>inspect(charge,41,0),/Invalid/);

// Randomized coverage with a fixed seed. Independently check every released lane
// against other men and earlier discharges, without calling the model's lane test.
let seed=59, shots=0;
const draw=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor((seed/2**32)*n);};
const coin=()=>draw(2)===1;
const cases=1600;
for(let i=0;i<cases;i++){
  const patch={
    target:['turn','horse','charge','rush','foot'][draw(5)],
    travel:1+draw(12),order:['auto','auto','rank','volley','hold'][draw(5)],
    forming:draw(13),loading:draw(13),training:['recruit','trained','veteran'][draw(3)],
    morale:draw(101),officers:draw(3),ncos:draw(7),rank:draw(5)>0,volley:draw(5)>0,
    retreat:coin(),stagger:coin(),kneel:coin()
  };
  const run=simulate(patch,['responsive','formed','loaded','front'][i%4]);
  assert.equal(run.frames.length,run.end+1);
  assert.equal(run.men.filter(m=>m.formed).length,patch.forming);
  assert.equal(run.men.filter(m=>m.loaded).length,patch.loading);
  if(patch.order==='hold')assert.equal(run.count,0);
  if(run.impact!==null&&run.frames.at(-1).phase!=='withdraw'){
    assert.equal(run.frames.at(-1).phase,'melee');
    assert.equal(run.frames[run.end-BRACE].phase,'brace');
  }
  if(orders(run).includes('withdraw'))assert(patch.retreat&&patch.order==='auto');
  const seen=new Map();
  for(const event of run.volleys){
    assert(patch[event.mode]);
    assert(event.at>=run.command.signal && event.at>=run.gate);
    if(run.impact!==null)assert(event.at<run.impact-BRACE);
    for(const id of event.ids){
      const m=run.men[id];
      assert(!seen.has(id));
      assert(event.at>=m.aim&&m.aim>m.loaded&&m.aim>m.formed);
      if(event.mode==='rank')assert.equal(m.rank,event.rank);
      if(run.frontOnly)assert.equal(m.rank,1);
      for(const f of run.men){
        if(f.rank>=m.rank||Math.abs(m.x-f.x)>.182)continue;
        assert(patch.kneel && seen.get(f.id)?.mode==='rank' && seen.get(f.id).at+6<=event.at);
      }
      assert.equal(run.fired[id],event.at);
      seen.set(id,event);
    }
  }
  assert.equal(seen.size,run.count);
  shots+=seen.size;
}
console.log('Doctrine • scenarios passed, '+cases+' seeded comparisons, '+shots+' modeled discharges audited for readiness, clear lanes and timing.');
