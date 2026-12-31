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
const {simulate,scenarios,inspect,margin,COUNT,BRACE,TURN,FILES}=model;
const orders=run=>Array.from(run.decisions.filter(e=>e.kind==='order'),e=>e.mode);
const compare=(s,rule=simulate(s).s.compare)=>simulate(s,rule);
const fresh={forming:0,loading:0};
const exhaustive=process.argv.includes('--all-allowances');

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
// In four seconds, the first rank can fire, kneel and clear the second.
// The clock-only decision requests one volley and exhausts the opening.
const close=scenarios.blocked,clear=simulate(close);
assert.deepEqual(orders(clear),['rank']);
assert.deepEqual(orders(compare(close)),['volley']);
assert.deepEqual(Array.from(clear.volleys,v=>[v.at,v.ids.length]),[[11,12],[32,12]]);
assert.equal(inspect(clear,16,0).state,'spent');
assert.equal(inspect(clear,17,0).state,'kneeling');
assert.equal(inspect(clear,17,FILES).state,'ready');
assert.equal(inspect(compare(close),17,0).state,'spent');
assert.equal(compare(close).count,12);
assert.equal(simulate({...close,travel:3}).count,12);
assert.equal(simulate({...close,travel:6}).count,36);
assert.equal(simulate({...close,kneel:false}).count,12);
assert.equal(simulate({...close,stagger:true}).count,36);
for(const patch of [{order:'volley'},{rank:false},{order:'hold'},{order:'rank'},{volley:false}]){
  const s={...close,...patch};
  assert.deepEqual(simulate(s).decisions,compare(s).decisions);
}
// A replacement signal can move its own deadline into the future. Avoid
// two opposing changes, even when the remaining group would still fire.
const signalling={...scenarios.switch,training:'veteran'};
assert.deepEqual(orders(simulate(signalling,'clock')),['rank','volley','rank']);
assert.deepEqual(orders(simulate(signalling)),['rank','volley']);
// While the horse is stationary no future change of course is visible.
for(const rule of ['clock','lanes','responsive']){
  const a=simulate({...close,target:'turn'},rule),b=simulate({...close,target:'horse'},rule);
  assert.deepEqual(a.frames.slice(0,TURN),b.frames.slice(0,TURN));
}
const depleted={...close,travel:6,forming:8,loading:3,training:'recruit',officers:2,ncos:4,morale:20};
const partial=simulate(depleted);
assert.equal(partial.volleys[0].trigger,'line');
assert.deepEqual(partial.volleys[0].ids,simulate(depleted,'clock').volleys[0].ids);
assert.deepEqual(Array.from(partial.volleys,v=>[v.at,v.ids.length]),[[20,7],[51,4]]);
// A nearly level musket, a previously missed rank and a remaining loss.
const trade=simulate(scenarios.trade),prior=compare(scenarios.trade);
assert.deepEqual([trade.count,prior.count,simulate(scenarios.trade,'clock').count],[15,14,15]);
assert.deepEqual([trade.volleys.at(-1).at,prior.volleys.at(-1).at],[46,44]);
assert.equal(trade.frames[44].phase,'steady');
assert.equal(trade.frames[45].phase,'steady');
assert.equal(inspect(trade,45,16).state,'aim');
assert.equal(inspect(trade,46,16).state,'flash');
assert.equal(inspect(prior,46,16).state,'missed');
assert.equal(trade.men[16].aim,46);
const rally=simulate(scenarios.rally);
assert.deepEqual([rally.count,compare(scenarios.rally).count],[10,6]);
assert.deepEqual(Array.from(rally.volleys[1].joined),[0,5,10,11]);
assert.equal(inspect(rally,56,0).state,'missed');
assert.equal(inspect(rally,57,0).state,'aim');
assert.equal(inspect(rally,59,0).state,'invited');
assert.equal(inspect(rally,71,0).state,'flash');
assert.equal(inspect(rally,71,2).state,'missed');
assert.equal(rally.crouch[0],Infinity);
assert.equal(rally.fired[FILES],null); // No firing through a man joining from the front.
assert.deepEqual([simulate(scenarios.early).count,compare(scenarios.early).count],[27,28]);
const pressure=simulate(scenarios.pressure),baseline=compare(scenarios.pressure);
assert.deepEqual([pressure.count,baseline.count],[19,18]);
assert.deepEqual([margin(pressure,4).count,margin(baseline,4).count],[10,18]);
assert.equal(margin(pressure,3).count,19);
const guarded=simulate({...scenarios.pressure,guard:true});
assert.equal(guarded.count,18);
assert.equal(guarded.volleys[1].at,49);
assert.equal(margin(guarded,4).count,18);
assert.equal(margin(guarded,5).count,10); // The original 4.9 s shot also misses this stricter cutoff.
assert.equal(guarded.volleys[0].at,pressure.volleys[0].at);
assert.equal(margin(pressure,4).exposed,9);
assert.equal(margin(pressure,4).cutoff,50);
assert.equal(margin(simulate({travel:1}),10).cutoff,0);
assert.equal(margin(simulate({target:'foot'}),5),null);
for(const bad of [-1,11,0.5,NaN,'3'])assert.throws(()=>margin(rally,bad),/Invalid/);
const reserve=simulate(scenarios.reserve),unchanged=compare(scenarios.reserve);
assert.deepEqual(reserve.s,model.settings({...model.shuffled()[412],compare:'lanes',guard:true}));
assert.equal(reserve.s.allowance,5);
assert.deepEqual([reserve.count,unchanged.count],[31,29]);
assert.deepEqual([margin(reserve,5).count,margin(reserve,6).count,margin(unchanged,6).count],[31,10,29]);
assert.equal(reserve.volleys[1].at,margin(reserve,6).cutoff);
for(let allowance=6;allowance<=10;allowance++){
  const longer=simulate({...scenarios.reserve,allowance});
  assert.deepEqual([longer.count,longer.volleys[1].at,margin(longer,6).count],[30,66,30]);
  assert.equal(margin(longer,8).count,10);
  assert.deepEqual(simulate({...scenarios.reserve,allowance,guard:false}).decisions,
    simulate({...scenarios.reserve,guard:false}).decisions);
}
for(const config of [scenarios.trade,scenarios.rally,scenarios.early,scenarios.pressure,scenarios.reserve]){
  for(const patch of [{order:'volley'},{order:'hold'},{order:'rank'},{volley:false},{rank:false},
    {target:'horse'},{target:'foot'},{target:'charge',retreat:true,morale:0,training:'recruit',officers:2,ncos:6,travel:7}]){
    const s={...config,...patch};
    assert.deepEqual(simulate(s).decisions,simulate(s,'lanes').decisions);
    assert.deepEqual(simulate({...s,guard:true,allowance:10}).decisions,simulate(s,'lanes').decisions);
  }
  const a=simulate({...config,target:'turn'}),b=simulate({...config,target:'horse'});
  assert.deepEqual(a.frames.slice(0,TURN),b.frames.slice(0,TURN));
  assert.deepEqual(a.decisions.filter(e=>e.at<TURN),b.decisions.filter(e=>e.at<TURN));
}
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
  {order:'unknown'},{training:'elite'},{target:'ships'},{officers:3},{ncos:7},{draw:-1},{draw:100},{draw:2.2},{guard:'yes'},
  {allowance:4},{allowance:11},{allowance:'6'},{allowance:5.1},{allowance:NaN},{unlisted:1}]){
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
  shots+=audit(run);
}
function audit(run){
  const patch=run.s;
  const seen=new Map(),calls=new Map();
  const callsAllowed=patch.order==='auto'&&patch.rank&&patch.volley&&
    !['clock','lanes'].includes(run.rule)&&run.impact!==null;
  // Independent lane check from past discharges. Earlier files that join
  // the last signal stay standing, even if their calling rank kneels.
  const clear=(m,t)=>!run.men.some(f=>{
    if(f.rank>=m.rank||Math.abs(m.x-f.x)>.182)return false;
    const prior=seen.get(f.id);
    return !(patch.kneel&&prior?.mode==='rank'&&!prior.joined.includes(f.id)&&prior.at+6<=t);
  });
  for(const call of run.decisions.filter(e=>e.kind==='call')){
    assert(callsAllowed&&call.ids.length);
    if(patch.target==='turn')assert(call.at>=TURN);
    assert.equal(call.arrival,call.at+run.command.signal);
    assert(call.arrival<run.impact-BRACE);
    // Only kneels already ordered can open a projected lane.
    const possible=id=>{
      const m=run.men[id];
      return run.men.every(f=>f.rank>=m.rank||Math.abs(m.x-f.x)>.182||
        (run.fired[f.id]!==null&&run.fired[f.id]<call.at&&run.crouch[f.id]<run.impact-BRACE));
    };
    assert(call.ids.every(possible));
    assert(run.frames[call.at].scope.some(possible));
    assert(call.arrival>=run.impact-BRACE-run.command.cadence);
    for(const id of call.ids){
      assert(!calls.has(id));
      assert(run.volleys.some(v=>v.at<call.at&&v.mode==='rank'&&v.scope.includes(id)&&!v.ids.includes(id)));
      calls.set(id,call.arrival);
    }
  }
  const pauses=run.decisions.filter(e=>e.kind==='steady');
  assert(pauses.length<=1);
  for(const pause of pauses){
    assert(callsAllowed&&pause.ids.length);
    assert(run.volleys.some(v=>v.at<pause.at));
    const fire=run.volleys.at(-1);
    assert(fire.closing&&fire.wait>0);
    assert.equal(fire.at-pause.at,fire.wait);
    assert(pause.until>pause.at&&pause.until<=pause.at+4&&pause.until<=run.impact-BRACE-(patch.guard?patch.allowance+1:3));
    assert.equal(fire.at,Math.max(...pause.ids.map(id=>run.men[id].aim)));
    assert(fire.at<=pause.until);
    for(const id of pause.ids){
      const m=run.men[id];
      assert(fire.scope.includes(id)&&fire.ids.includes(id));
      assert(m.aim>pause.at&&Math.max(m.loaded,m.formed)<pause.at);
      assert(Math.max(m.loaded,m.formed)+run.command.aim+2<=pause.until);
    }
  }
  for(const event of run.volleys){
    assert(patch[event.mode]);
    assert(event.at>=run.command.signal && event.at>=run.gate);
    if(event.trigger==='line'){
      assert.equal(event.rank,1);
      assert(patch.kneel&&patch.rank&&patch.volley&&patch.order==='auto');
      assert.equal(seen.size,0);
      assert(run.men.filter(m=>m.aim<=event.at).length>=Math.ceil(COUNT*run.command.threshold));
      assert(run.men.filter(m=>m.rank===1&&m.aim<=event.at).length===event.ids.length);
    }
    if(run.impact!==null)assert(event.at<run.impact-BRACE);
    if(event.closing){
      assert(callsAllowed&&seen.size>0&&event===run.volleys.at(-1));
      assert(event.at>=run.impact-BRACE-run.command.cadence);
    }
    assert.equal(event.ids.length,run.frames[event.at].sent);
    assert.equal(event.joined.length,run.frames[event.at].joined);
    assert(event.joined.length<event.ids.length);
    for(const id of event.joined){
      assert(event.closing&&!event.scope.includes(id)&&event.ids.includes(id));
      assert(calls.get(id)<=event.at);
      assert.equal(run.crouch[id],Infinity);
    }
    for(const id of event.scope){
      const m=run.men[id];
      assert.equal(event.ids.includes(id),m.aim<=event.at&&clear(m,event.at));
    }
    for(const id of event.ids){
      const m=run.men[id];
      assert(!seen.has(id));
      assert(event.at>=m.aim&&m.aim>m.loaded&&m.aim>m.formed);
      assert(event.scope.includes(id)||event.joined.includes(id));
      if(event.mode==='rank'&&!event.joined.includes(id))assert.equal(m.rank,event.rank);
      if(run.frontOnly)assert.equal(m.rank,1);
      assert(clear(m,event.at));
      assert.equal(run.fired[id],event.at);
      seen.set(id,event);
    }
  }
  assert.equal(seen.size,run.count);
  return seen.size;
}
console.log('Doctrine • scenarios passed, '+cases+' seeded comparisons, '+shots+' modeled discharges audited for readiness, clear lanes and timing.');

// Keep both references fixed. Compare the same delays, staff, frontage and
// approach across all three decisions, including each individual discharge.
// Enlarging the allowance shrinks both the pause budget and the set of
// eligible men. Without a pause at 0.5 s, intermediate settings cannot add
// one. Still run the 1.0 s endpoint on every lineup to check that invariant.
// --all-allowances also reruns each intermediate plan even without a pause.
function checkAllowances(t,patch,prior,half){
  const waiting=half.volleys.some(v=>v.wait);
  for(const [k,allowance] of [5,6,7,8,9,10].entries()){
    const reuse=k===0||(!exhaustive&&!waiting&&allowance<10);
    const test=reuse?half:simulate({...patch,guard:true,allowance});
    if(test!==half){
      audit(test);
      assert.equal(test.volleys.length,prior.volleys.length);
      assert.equal(test.volleys[0]?.at,prior.volleys[0]?.at);
      assert.deepEqual(orders(test),orders(prior));
      if(!waiting)assert.deepEqual(test.fired,half.fired);
      for(const [i,v] of test.volleys.entries()){
        const p=prior.volleys[i];
        assert.equal(v.at,p.at+v.wait);
        assert(v.wait<=half.volleys[i].wait);
        for(const id of p.ids)assert(v.ids.includes(id));
      }
    }
    t.planTotals[k]+=test.count;
    t.pauseCount[k]+=Number(test.volleys.some(v=>v.wait));
    if(reuse&&k!==0)continue;
    for(let j=0;j<=10;j++){
      const shots=margin(test,j).count;
      const direct=test.volleys.reduce((n,v)=>n+(v.at<test.impact-BRACE-j?v.ids.length:0),0);
      assert.equal(shots,direct);
      const delta=shots-margin(prior,j).count;
      if(j<=allowance)assert(delta>=0,'A later release missed the protected cutoff');
      if(delta<0)t.shortfalls[k][j]++;
    }
  }
}
function compareTrials(rows,review,expected){
  const clockLosses=[],laneLosses=[];
  const diff=()=>({more:0,same:0,fewer:0});
  const record=(out,n,b)=>out[n>b?'more':n<b?'fewer':'same']++;
  const t={rows:rows.length,calls:0,unused:0,clock:0,lanes:0,now:0,prior:diff(),vsClock:diff(),vsLanes:diff(),
    planTotals:Array(6).fill(0),pauseCount:Array(6).fill(0),shortfalls:Array.from({length:6},()=>Array(11).fill(0)),
    early:diff(),guarded:0,protectedEarly:diff(),sameFirst:0,firstEarlier:0,firstLater:0,reversed:0,joined:0,waits:0,ticks:0};
  for(const [index,patch] of rows.entries()){
    const a=simulate(patch,'clock'),b=simulate(patch,'lanes'),c=simulate(patch);
    const safe=simulate({...patch,guard:true});
    t.clock+=audit(a);t.lanes+=audit(b);t.now+=audit(c);t.guarded+=audit(safe);
    assert.equal(b.volleys.length,safe.volleys.length);
    assert.equal(b.volleys[0]?.at,safe.volleys[0]?.at);
    for(const [i,v] of safe.volleys.entries()){
      assert(v.at<=c.volleys[i].at);
      assert.equal(v.at,b.volleys[i].at+v.wait);
      for(const id of b.volleys[i].ids)assert(v.ids.includes(id));
    }
    checkAllowances(t,patch,b,safe);
    record(t.protectedEarly,margin(safe,5).count,margin(b,5).count);
    record(t.prior,b.count,a.count);
    record(t.vsClock,c.count,a.count);
    record(t.vsLanes,c.count,b.count);
    for(const d of c.decisions)if(d.kind==='call'){
      t.calls++;
      if(!d.ids.some(id=>c.fired[id]!==null))t.unused++;
    }
    if(c.count>b.count){
      const earlier=model.bursts(b),now=model.bursts(c);
      // All additional shots come from ranks already represented. Count
      // cases where even the first flash time of each rank is unchanged.
      assert(now.every((r,j)=>!!r.length===!!earlier[j].length));
      if(now.every((r,j)=>r[0]?.at===earlier[j][0]?.at)){
        t.sameFirst++;
        assert(now.some((r,j)=>r.length>earlier[j].length));
      }
    }
    if(b.count<a.count)laneLosses.push(index+1);
    if(c.count<a.count)clockLosses.push(index+1);
    if(orders(a).length>2)t.reversed++;
    assert(orders(b).length<=2);
    assert.deepEqual(orders(c),orders(b));
    assert.equal(c.volleys[0]?.at,b.volleys[0]?.at);
    assert.equal(c.volleys.length,b.volleys.length);
    for(const [i,v] of c.volleys.entries()){
      const old=b.volleys[i];
      assert.equal(v.at,old.at+v.wait);
      for(const id of old.ids)assert(v.ids.includes(id));
      if(v.wait){
        assert.equal(v,c.volleys.at(-1));
        assert(v.ids.length>old.ids.length);
        t.waits++;
        t.ticks+=v.wait;
      }
      t.joined+=v.joined.length;
    }
    if(a.count){
      assert(c.count>0);
      const delta=c.volleys[0].at-a.volleys[0].at;
      if(delta<0)t.firstEarlier++;
      if(delta>0)t.firstLater++;
    }
    if(a.count!==b.count&&orders(a).length<=2)assert(patch.kneel&&!patch.stagger);
    record(t.early,margin(c,5).count,margin(b,5).count);
    for(const run of [b,c]){
      let last=run.count;
      for(let early=0;early<=10;early++){
        const m=margin(run,early);
        const safeShots=run.volleys.filter(v=>v.at<run.impact-6-early).reduce((s,v)=>s+v.ids.length,0);
        assert.equal(m.count,safeShots);
        assert(m.count<=last);
        assert.equal(m.exposed,run.count-m.count);
        last=m.count;
      }
    }
  }
  assert.deepEqual(laneLosses,Array.from(review));
  assert.deepEqual(clockLosses,expected);
  return t;
}

const rows=model.trials(),shuffled=model.shuffled();
const layouts=new Set();
const ordered=simulate({forming:12,loading:12}).men.map(m=>[m.formed,m.loaded].join('/')).sort();
for(let draw=0;draw<=99;draw++){
  const r=simulate({draw,forming:12,loading:12});
  const layout=r.men.map(m=>[m.formed,m.loaded].join('/'));
  layouts.add(layout.join(','));
  assert.deepEqual(layout.sort(),ordered);
  assert.equal(r.men.filter(m=>m.formed&&m.loaded).length,0);
}
assert.equal(layouts.size,100);
const original=compareTrials(rows,model.review,[876,2409,2683]);
assert.deepEqual(original,{rows:2892,calls:1280,unused:317,clock:49550,lanes:51359,now:54109,
  planTotals:[54095,54090,54084,54082,54074,54074],pauseCount:[30,26,21,20,15,15],
  shortfalls:[
    [0,0,0,0,0,0,0,3,8,10,3],
    [0,0,0,0,0,0,0,0,6,9,3],
    [0,0,0,0,0,0,0,0,1,5,3],
    [0,0,0,0,0,0,0,0,0,4,2],
    [0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0,0,0]],
  prior:{more:304,same:2570,fewer:18},vsClock:{more:802,same:2087,fewer:3},
  vsLanes:{more:679,same:2213,fewer:0},early:{more:441,same:2443,fewer:8},
  sameFirst:638,guarded:54095,protectedEarly:{more:444,same:2448,fewer:0},firstEarlier:88,firstLater:0,reversed:21,joined:2704,waits:41,ticks:56});
const alternate=compareTrials(shuffled,model.otherReview,[51,593,917,929,953,1000]);
assert.deepEqual(alternate,{rows:1188,calls:476,unused:96,clock:19475,lanes:19872,now:21118,
  planTotals:[21107,21105,21099,21095,21091,21089],pauseCount:[34,32,28,24,21,19],
  shortfalls:[
    [0,0,0,0,0,0,1,3,2,8,6],
    [0,0,0,0,0,0,0,1,2,8,6],
    [0,0,0,0,0,0,0,0,1,5,6],
    [0,0,0,0,0,0,0,0,0,1,3],
    [0,0,0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0,0,0]],
  prior:{more:69,same:1110,fewer:9},vsClock:{more:305,same:877,fewer:6},
  vsLanes:{more:285,same:903,fewer:0},early:{more:198,same:986,fewer:4},
  sameFirst:243,guarded:21107,protectedEarly:{more:202,same:986,fewer:0},firstEarlier:21,firstLater:0,reversed:12,joined:1201,waits:42,ticks:70});
if(exhaustive)console.log('Checked all '+(rows.length+shuffled.length)*6+' plans at eleven cutoffs each without reusing intermediate plans.');
for(const t of [original,alternate]){
  const v=t.vsClock;
  console.log(t.rows+' matched approaches • '+t.now+' opening shots. Versus time alone, '+v.more+
    ' more, '+v.same+' equal, '+v.fewer+' fewer. '+t.firstEarlier+' earlier first shots, '+t.firstLater+
    ' later. '+t.reversed+' reversing orders reduced to zero. '+t.joined+' called men fired, '+t.waits+
    ' short waits. At a 0.5 s earlier cutoff, '+t.early.fewer+' losses versus the previous AI, '+
    t.protectedEarly.fewer+' with the cautious pause. '+t.sameFirst+' of '+t.vsLanes.more+
    ' gains versus the previous AI show identical first times in every rank.');
  console.log('Planning allowance • 0.5 to 1.0 s in six steps • '+t.planTotals.join(' / ')+
    ' on-time shots. At 1.0 s no losses versus the previous AI across eleven early cutoffs.');
}

// The standalone alignment study uses this exact model and the reviewer's timing marks.
require('./check-alignment.cjs').check();
