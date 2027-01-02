'use strict';
const assert=require('node:assert/strict');
const api=require('./signal.js'),fx=require('./fixture.js'),ledger=require('./duties.js');
const duration=(fx.frames-1)*fx.step;
function scan(mode='ranks',take=null){
  const run=api.scan({mode,zones:api.presets(mode),width:fx.w,height:fx.h});
  for(let i=0;i<fx.frames;i++)run.push(i*fx.step,fx.field(mode,i,take));
  const result=run.finish({start:0,end:duration});
  const d={mode,source:'sample',marks:{'In range':100,'End cycle':900},duration,result,
    reviews:result.events.map(()=>'visible')};
  return d;
}
function rate(d,setting='charge'){
  d.duties={...ledger.blank(duration),setting,phase:'first'};
  for(let i=0;i<3;i++)ledger.rate(d,i,'clear');
  return d;
}
function change(d,fn){
  const v=structuredClone(d);
  fn(v,v.duties);
  return v;
}
const add=(d,at,area,kind,to)=>ledger.add(d,{at,area,kind,...(to===undefined?{}:{to})});
const first=d=>ledger.summarize(d).rows[0];
const deltas=(a,b)=>ledger.pair(a,b).rows.map(r=>r.delta);
const none=[null,null,null];

// The light source is identical. Logging two transfers and a reload must
// never manufacture two additional shots or identify a specific weapon.
const plain=rate(scan('ranks','plain')),cover=rate(scan('ranks','cover'),'works');
assert.deepEqual(plain.result,cover.result);
for(const d of [plain,cover])d.marks['End cycle']=2250;
ledger.rate(plain,0,'clear');ledger.rate(plain,1,'partial');ledger.rate(plain,2,'clear');
rate(cover,'works');
add(plain,1050,0,'reload');
add(cover,700,0,'pass',1);add(cover,1050,1,'pass',2);add(cover,1500,2,'reload');
for(const d of [plain,cover]){
  assert.deepEqual(ledger.summarize(d).rows.map(r=>r.flashes.length),[1,0,0]);
  assert.deepEqual(ledger.summarize(d).rows.slice(1).map(r=>r.gap),[null,null]);
}
assert.deepEqual(first(plain).gap,[650,700]);
assert.equal(first(cover).gap,null);
assert.equal(ledger.action('ranks',cover.duties.events[1]),'Pass to Third');
assert.match(ledger.pair(plain,cover).mismatch,/same setting/);
assert.deepEqual(deltas(plain,cover),none);
assert.match(ledger.openingProblem(cover.duties,2),/Cover/);
assert.equal(ledger.openingProblem(plain.duties,3),'');
assert.match(ledger.openingProblem(plain.duties,1),/target/);
assert.match(ledger.openingProblem({...plain.duties,phase:'later'},2),/Later/);

// A visibility rating belongs to exactly one interval with named edges.
// Changing an unrelated mark retains it. Changing the winning cue at the
// same time still requires a new rating. A timed action survives both.
const shifted=structuredClone(plain);
shifted.marks['First aim']=300;
shifted.marks['Fire order']=50;
assert.equal(ledger.rescope(shifted),false);
shifted.marks.Contact=shifted.marks['End cycle'];
assert.throws(()=>ledger.validate(shifted));
assert(ledger.rescope(shifted));
assert.equal(shifted.duties.events.length,1);
assert.equal(first(shifted).sight,'unknown');
ledger.rate(shifted,0,'clear');
shifted.marks.Contact=1050;
assert(ledger.rescope(shifted));
assert.equal(ledger.summarize(shifted).outside,1);
assert.equal(first(shifted).events.length,0);
add(shifted,100,0,'aim');add(shifted,99,0,'kneel');
assert.equal(ledger.summarize(shifted).outside,2);
assert.deepEqual(ledger.summarize(shifted).excluded.map(e=>e.at),[99,1050]);
assert.equal(first(shifted).events[0].kind,'aim');
shifted.marks.Contact=99;
assert.equal(ledger.summarize(shifted).window.state,'reversed');
assert.throws(()=>ledger.rate(shifted,0,'clear'));
shifted.marks={};
assert.equal(ledger.summarize(shifted).window.state,'marks');
assert.equal(ledger.summarize(shifted).outside,3);

const base=scan(),a=rate(structuredClone(base)),b=rate(change(base,d=>d.marks['In range']=50));
assert.deepEqual(ledger.pair(base,base),api.cyclePair(base,base));
assert.deepEqual(ledger.whole(base,base,'In range'),api.compare(base,base,'In range'));
assert(ledger.whole(a,b,'In range').every(r=>r.bounds===null&&r.delta===null));
assert.deepEqual(deltas(a,base),none);
for(const [k,v] of [['setting','foot'],['setting','halted'],['setting','unknown'],['phase','unknown'],['phase','later']]){
  assert.deepEqual(deltas(a,change(b,(_,book)=>book[k]=v)),none);
}
const interrupted=change(a,d=>{
  d.marks['End cycle']=2600;
  rate(d);
});
assert.equal(api.cycle(interrupted).state,'interrupted');
assert.equal(api.cyclePair(interrupted,b).state,'ready');
assert.deepEqual(deltas(interrupted,b),none);
assert.match(ledger.pair(interrupted,b).mismatch,/coverage/);
let combinations=0;
const choices=Object.keys(ledger.ratings);
for(let mask=0;mask<choices.length**6;mask++){
  const states=Array.from({length:6},(_,i)=>choices[Math.floor(mask/choices.length**i)%choices.length]);
  for(let i=0;i<6;i++)ledger.rate(i<3?a:b,i%3,states[i]);
  const pair=ledger.pair(a,b);
  for(let i=0;i<3;i++){
    const clear=states[i]==='clear'&&states[i+3]==='clear';
    assert.equal(pair.rows[i].delta,clear?50:null);
    assert.deepEqual(pair.rows[i].bounds,clear?[0,100]:null);
    assert.equal(!!pair.rows[i].reason,!clear);
  }
  combinations++;
}

// An earlier unresolved light or an intervening candidate prevents a
// flash-to-motion estimate, even with another attractive motion later.
const test=rate(structuredClone(base));
add(test,720,0,'reload');
assert.deepEqual(first(test).gap,[320,370]);
for(const at of [100,349,350,380,400,410,720]){
  const d=change(test,v=>add(v,at,0,'light'));
  assert.equal(first(d).gap,null);
  assert.equal(ledger.pair(d,test).rows[0].delta,at<=400?null:0);
}
for(const at of [99,721,900])assert.deepEqual(first(change(test,d=>add(d,at,0,'light'))).gap,[320,370]);
for(const at of [200,390,400])assert.equal(first(change(test,d=>add(d,at,0,'reload'))).gap,null);
for(const review of ['uncertain','exclude']){
  const d=change(test,v=>v.reviews[0]=review);
  assert.equal(first(d).gap,null);
  assert.equal(first(d).flashes.length,0);
}
const later=change(test,d=>{
  d.marks['End cycle']=2200;rate(d);add(d,2000,0,'reload');
});
assert.equal(first(later).flashes.length,2);
assert.match(first(later).motionNote,/Another light/);
assert.match(first(change(test,d=>add(d,400,0,'reload'))).motionNote,/at or before/);
assert.equal(first(later).gap,null);
later.reviews[3]='uncertain';
assert.equal(first(later).gap,null);
later.reviews[3]='exclude';
assert.deepEqual(first(later).gap,[1600,1650]);
later.reviews[0]='uncertain';later.reviews[3]='visible';
assert.match(first(later).caution,/earlier light/);
assert.equal(first(later).gap,null);
const manual=change(cover,d=>{d.result=null;d.reviews=[];});
assert(ledger.summarize(manual).rows.every(r=>!r.scanned&&!r.flashes.length&&!r.gap));
assert.equal(ledger.summarize(manual).rows[2].events[0].kind,'reload');

const deck=rate(scan('decks'),'port');
add(deck,450,0,'recoil');add(deck,810,0,'runout');add(deck,795,0,'reload');
assert.deepEqual(first(deck).gap,[50,100]);
assert.deepEqual(first(deck).events.map(e=>e.kind),['recoil','reload','runout']);
assert.deepEqual(deltas(deck,change(deck,(_,book)=>book.setting='starboard')),none);
assert.throws(()=>add(deck,790,1,'pass',0));
assert.throws(()=>add(cover,790,1,'recoil'));
assert.throws(()=>add(cover,790,1,'runout'));
for(const from of [0,1,2])for(const to of [0,1,2]){
  const d=structuredClone(cover),put=()=>add(d,799,from,'pass',to);
  if(Math.abs(from-to)===1){assert.equal(put(),'added');assert.equal(put(),'duplicate');ledger.validate(d);}
  else assert.throws(put);
}
const full=structuredClone(base);
for(let i=0;i<ledger.maxEvents;i++)assert.equal(add(full,200-i,0,'stand'),'added');
assert.equal(add(full,200,0,'stand'),'duplicate');
assert.equal(add(full,210,0,'stand'),'full');
ledger.validate(full);
const invalid=[
  (_,t)=>t.version=0,(_,t)=>t.duration=duration+1,(_,t)=>t.extra=1,(_,t)=>t.phase='__proto__',
  (_,t)=>t.setting='port',(_,t)=>t.sight.views[0]='constructor',(_,t)=>t.sight.views.pop(),
  (_,t)=>t.sight.start='Fire order',(_,t)=>t.sight.to++,(_,t)=>t.events.reverse(),
  (_,t)=>t.events.push(t.events[2]),(_,t)=>t.events[0].to=2,(_,t)=>t.events[1].area=3,
  (_,t)=>t.events[2].at=duration+1,(_,t)=>t.events[0].at=-1,(_,t)=>t.events[1].at+=.5,
  (_,t)=>t.events[0].kind='recoil',(_,t)=>t.events[2].to=1,(_,t)=>t.events[0].interval=[1,2],
  (_,t)=>t.events=new Array(ledger.maxEvents+1),d=>d.result.end++,d=>d.marks.Contact=duration+1
];
for(const fn of invalid)assert.throws(()=>ledger.summarize(change(cover,fn)),String(fn));
console.log('Rank duties • '+combinations+' visibility combinations, identical practice flashes, transfer direction, '+
  'area intervals, two batteries and '+invalid.length+' invalid note variants checked.');
