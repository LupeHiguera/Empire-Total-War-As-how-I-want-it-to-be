'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{Script}=require('node:vm');
const api=require('./signal.js'),f=require('./fixture.js');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
assert.match(html,/connect-src 'none'/);assert.match(html,/media-src blob:/);
assert.match(html,/href="\.\.\/company\/field.css"/);
assert(fs.existsSync(path.join(__dirname,'../company/field.css')));
const scripts=Array.from(html.matchAll(/<script src="([^"]+)"/g),v=>v[1]);
assert.deepEqual(scripts,['signal.js','fixture.js','duties.js','duties-view.js','deck-motion.js','motion-panel.js','review.js']);
assert(html.includes('href="motion.css"')&&fs.statSync(path.join(__dirname,'motion.css')).size>0);
assert(html.includes('href="duties.css"')&&fs.statSync(path.join(__dirname,'duties.css')).size>0);
const pageScripts=scripts.map(s=>fs.readFileSync(path.join(__dirname,s),'utf8')).join('\n');
new Script(pageScripts);
for(const [,id] of pageScripts.matchAll(/\$\('([^']+)'\)/g)){
  assert.equal(html.split('id="'+id+'"').length,2,'Expected one element with id '+id);
}
assert(!/getDisplayMedia|getUserMedia|localStorage|sessionStorage|indexedDB|XMLHttpRequest|\bfetch\(/.test(pageScripts));
const {w:width,h:height}=f;
function make(mode='ranks',light='warm'){
  return api.scan({mode,light,width,height,zones:api.presets(mode)});
}
function play(mode){
  const scanner=make(mode);
  const pending=new Set(),faded=[];
  for(let i=0;i<f.frames;i++){
    const edges=scanner.push(i*f.step,f.field(mode,i));
    for(const {zone,at} of edges.faded){
      assert(pending.has(zone+'-'+at));
      faded.push([zone,at,i*f.step]);
    }
    for(const zone of edges.rising)pending.add(zone+'-'+i*f.step);
  }
  const r=scanner.finish();
  assert.deepEqual(faded,r.events.map(e=>[e.area,e.at,e.until]));
  assert.equal(r.frames,f.frames);
  assert.deepEqual(r.events.map(e=>[e.area,e.at]),f.pulses[mode].map(([j,i])=>[j,i*f.step]));
  assert.equal(r.gaps.length,2);
  assert.equal(r.rejects.persistent,1);
  assert.throws(()=>scanner.finish());assert.throws(()=>scanner.push(9999,f.base()));
  assert.equal(api.summarize(r).spread,null);
  assert(api.summarize(r).rows.every(x=>x.visible===null&&x.before===null));
  return r;
}
const land=play('ranks'),sea=play('decks');
function testCycles(){
  const make=(result,marks)=>({mode:result.mode,result,marks,source:'sample',focus:false,
    reviews:result.events.map(()=>'visible')});
  const a=make(sea,{Order:300,'End cycle':1000}),b=make(sea,{Order:1600,'End cycle':2200});
  const matched=api.cyclePair(a,b);
  assert.equal(matched.state,'ready');assert.equal(matched.duration,600);
  assert.equal(matched.a.to,900);assert(matched.a.shortened&&!matched.b.shortened);
  assert.deepEqual(matched.rows.map(r=>r.offsets),[[100,100],[null,300],[200,500]]);
  assert.deepEqual(matched.rows.map(r=>r.delta),[0,null,300]);
  assert.deepEqual(matched.rows.map(r=>r.bounds),[[-50,50],null,[250,350]]);
  assert.equal(api.cycle(a).duration,700);
  assert.deepEqual(matched.a.rows[0].flashes,[{index:0,at:400,offset:100,interval:[50,100]}]);
  assert.deepEqual(matched.b.rows[1].flashes,[{index:3,at:1900,offset:300,interval:[250,300]}]);
  assert.deepEqual(matched.a.rows[1].flashes,[]);
  assert.equal(api.cyclePair({...a,example:'rally'},b).state,'settings');
  assert.throws(()=>api.manualPair({...a,example:'rally'},b),/Match/);
  assert.throws(()=>api.compare({...a,example:'rally'},b,'Order'),/same type/);
  assert.equal(api.summarize(sea,a.marks,a.reviews).rows[1].visible,1900);
  // A flash at the earlier clip's full end never slips into the shorter view.
  const short=api.cyclePair(a,make(sea,{Order:1600,'End cycle':1800}));
  assert.equal(short.a.rows[2].edges,1);assert.equal(short.a.rows[2].offset,null);
  assert.equal(short.rows[2].delta,null);
  assert.deepEqual(short.a.rows[2].flashes,[]);
  const turn=api.cycle(make(sea,{'In range':1600,Order:200,Turn:1880,'Out of range':2150,'End cycle':2300}));
  assert.equal(turn.start,'In range');assert.equal(turn.stop,'Turn');
  assert.equal(turn.rows[0].at,1700);assert.equal(turn.rows[1].at,null);
  assert.equal(turn.rows[1].edges,1);
  const closed=api.cycle(make(land,{'In range':250,'Fire order':350,Contact:600,'End cycle':2000}));
  assert.equal(closed.start,'Fire order');assert.equal(closed.stop,'Contact');
  assert.deepEqual(closed.rows.map(r=>r.offset),[50,150,null]);
  assert.equal(closed.rows[2].edges,1);
  assert.equal(api.cycle(make(land,{'In range':0,Contact:600})).rows[0].offset,400);
  assert.equal(api.cycle(make(land,{'In range':600,Contact:600})).state,'reversed');
  assert.equal(api.cycle(make(land,{Halt:500,Contact:600})).state,'marks');
  assert.equal(api.cycle({}).state,'unscanned');
  const interval={Order:300,'End cycle':2101};
  const late=make(sea,interval);
  late.reviews[0]='uncertain';
  const blocked=api.cyclePair(make(sea,interval),late);
  assert.equal(blocked.b.rows[0].at,1700);assert(blocked.b.rows[0].blocked);
  assert.equal(blocked.rows[0].delta,null);assert.equal(blocked.rows[1].delta,0);
  assert.deepEqual(blocked.a.rows[0].flashes.map(v=>v.index),[0,2]);
  assert.deepEqual(blocked.b.rows[0].flashes.map(v=>v.index),[2]);
  assert.deepEqual(blocked.b.rows[0].flashes[0].interval,[1350,1400]);
  late.reviews[0]='exclude';
  assert.deepEqual(api.cycle(late).rows[0].flashes.map(v=>v.index),[2]);
  assert.equal(api.cyclePair(make(sea,interval),late).rows[0].delta,1300);
  const interrupted=make(sea,{Order:300,'End cycle':2500});
  assert.equal(api.cycle(interrupted).gaps,2);
  assert(api.cyclePair(interrupted,interrupted).rows.every(r=>r.delta===null));
  assert.equal(api.cyclePair(interrupted,a).state,'ready'); // Gaps after the shorter window.
  const partial=make(sea,{Order:300,'End cycle':3000});
  assert(api.cycle(partial).partial);
  assert.equal(api.cyclePair(partial,partial).state,'interrupted');
  assert.equal(api.cyclePair(a,{}).state,'unscanned');
  assert.equal(api.cyclePair(a,make(sea,{Order:300,Turn:1100})).state,'marks');
  for(const other of [{...b,source:'video'},{...b,focus:true},make(land,{Contact:500}),
    {...b,result:{...sea,light:'both'}}])assert.equal(api.cyclePair(a,other).state,'settings');
  assert.throws(()=>api.cycle({...a,mode:'ranks'}));
  assert.throws(()=>api.cycle(a,-1));
  let cases=0;
  // Independent membership check. Every integer onset after the previous
  // sample and through the first lit frame must fall within the watch.
  const mini={mode:'decks',start:0,end:24,gaps:[],events:[{area:0,from:5,at:9}]};
  for(let open=0;open<16;open++)for(let stop=open+1;stop<=16;stop++){
    const test=make(mini,{Order:open,'End cycle':stop});
    const row=api.cycle(test).rows[0];
    const accept=[6,7,8,9].every(t=>t>open&&t<stop);
    assert.equal(row.at,accept?9:null);
    assert.equal(row.offset,accept?9-open:null);
    for(const tag of ['exclude','uncertain']){
      test.reviews[0]=tag;
      assert.equal(api.cycle(test).rows[0].at,null);
    }
    cases+=3;
  }
  console.log('Marked cycles • '+cases+' timing and review boundaries, matched durations, gaps and intervening turns checked.');
}
testCycles();
assert.throws(()=>make('ranks','unknown'));
for(const mode of ['ranks','decks']){
  const scan=make(mode,'both');
  for(let i=0;i<f.frames;i++)scan.push(300+i*f.step,f.field(mode,i));
  assert.throws(()=>scan.finish({start:350,end:3100}));
  const result=scan.finish({start:0,end:3400});
  assert.equal(result.light,'both');
  assert.equal(result.events.length,f.pulses[mode].length+1);
  assert(result.events.some(e=>e.at===1700&&e.area===2));
  assert.equal(result.rejects.persistent,2);
  assert.deepEqual(result.gaps.map(g=>g.reason),['boundary','motion','motion','boundary']);
  assert.throws(()=>api.compare({result},{result:mode==='ranks'?land:sea},api.markNames[mode][0]),/light/);
}
const reviews=land.events.map(()=>'visible');
const marks={Halt:100,'Line formed':200,'First aim':180,Contact:600};
const a=api.summarize(land,marks,reviews);
assert.equal(a.spread,200);
assert.deepEqual(a.bounds,[150,250]);
assert.deepEqual(a.events.map(e=>e.relation),['before','before','overlap','after','after','after']);
assert.deepEqual(a.rows.map(r=>r.before),[true,true,false]);
assert.deepEqual(a.waits,{'Halt → Line formed':100,'Halt → First aim':80,'Line formed → First aim':-20,'First aim → Contact':420});
const manualA={source:'video',mode:'ranks',marks:{'Line formed':250,'First aim':200}};
const manualB={...manualA,marks:{'Line formed':120,'First aim':200,'First flash':450,'Reload end':1850}};
assert.deepEqual(api.manualPair(manualA,manualB),[{name:'Line formed → First aim',a:-50,b:80,delta:130}]);
assert.equal(api.manual('ranks',manualB.marks)['First flash → Reload end'],1400);
assert.equal(api.manual('decks',{Order:0,'First flash':50,'First impact':170})['First flash → First impact'],120);
assert.throws(()=>api.manualPair(manualA,{...manualB,source:'sample'}));
assert.throws(()=>api.manualPair(manualA,{...manualB,mode:'decks'}));
assert.equal(api.summarize(land,{'First flash':400}).rows[0].visible,null);
assert.equal(api.summarize(land,{},reviews.map((x,i)=>i<3?'exclude':x)).spread,0);
assert.deepEqual(api.summarize(land,{},reviews.map((x,i)=>i<3?'exclude':x)).bounds,[0,50]);
const pair=[{result:land,marks,reviews},{result:land,marks:{Halt:160},reviews:reviews.slice(0,2)}];
assert.deepEqual(api.compare(...pair,'Halt').map(r=>r.delta),[-60,-60,null]);
assert.deepEqual(api.compare(...pair,'Halt').map(r=>r.bounds),[[-110,-10],[-110,-10],null]);
assert(api.compare(...pair,'First aim').every(x=>x.delta===null));
// Enumerate every possible integer onset in a set of small, unequal
// closed sampling windows, including overlap and ties at the boundaries.
for(const a of [0,1,5,8])for(const b of [0,2,3,7])for(const c of [0,1,4,12]){
  const events=[a,b,c].map((from,area)=>({area,from,at:from+1+area}));
  const actual=api.summarize({mode:'ranks',events},{},['visible','visible','visible']);
  const spreads=[];
  for(let i=a;i<=a+1;i++)for(let j=b;j<=b+2;j++)for(let k=c;k<=c+3;k++)
    spreads.push(Math.max(i,j,k)-Math.min(i,j,k));
  assert.deepEqual(actual.bounds,[Math.min(...spreads),Math.max(...spreads)]);
}
assert.throws(()=>api.compare(pair[0],{result:sea,marks:{}},'Halt'));
assert.throws(()=>api.summarize(land,{Order:1}));
assert.throws(()=>api.summarize(sea,{Order:NaN}));
assert.throws(()=>api.summarize(sea,{},['match']));
assert.throws(()=>api.summarize(land,{},[...reviews,'visible']));
assert.deepEqual(api.dimensions(3840,2160),[768,432]);
assert.deepEqual(api.dimensions(7680,4320),[768,432]);
const small=[.46,.5,.54].map(x=>({x:x-.0125,y:.475,w:.025,h:.05}));
const tight=api.layout(3840,2160,small,true);
assert.deepEqual([tight.x,tight.y,tight.w,tight.h],[1536,864,768,432]);
assert.equal(api.layout(3840,2160,small,false).w,3840);
assert.equal(api.layout(3840,2160,api.presets('ranks'),true).w,3840);
assert.equal(api.layout(240,136,api.presets('decks'),true).w,240);
for(const [w,h] of [[3840,2160],[1920,1080],[3440,1440],[2160,3840],[1280,720],[8192,3750]]){
  for(const x of [0,.33,.69,.875])for(const y of [0,.5,.92]){
    const selected=[0,1,2].map(i=>({x:x+i*.045,y,w:.035,h:.08}));
    const j=api.layout(w,h,selected,true);
    assert(j.x>=0&&j.y>=0&&j.x+j.w<=w&&j.y+j.h<=h);
    assert(j.width<=768&&j.height<=432);
    api.bounds(j.width,j.height,j.zones);
    j.zones.forEach((z,i)=>{
      assert(Math.abs((z.x*j.w+j.x)/w-selected[i].x)<1e-6);
      assert(Math.abs((z.y*j.h+j.y)/h-selected[i].y)<1e-6);
      assert(Math.abs(z.w*j.w/w-selected[i].w)<1e-6);
      assert(Math.abs(z.h*j.h/h-selected[i].h)<1e-6);
    });
  }
}
for(const pair of [[0,2160],[10000,100],[96,8192],[1200,Infinity],[320.5,129]])assert.throws(()=>api.dimensions(...pair));
const zones=api.presets('ranks');
for(const z of [{x:-1},{y:NaN},{x:.38},{h:.00001},{w:2}]){
  assert.throws(()=>api.bounds(width,height,[{...zones[0],...z},...zones.slice(1)]));
}
assert.throws(()=>api.bounds(width,height,zones.slice(0,2)));
assert.equal(api.partialBounds(width,height,zones.slice(0,2)).length,2);
assert.throws(()=>api.partialBounds(width,height,[]));
assert.throws(()=>api.partialBounds(width,height,[...zones,zones[2]]));
assert.throws(()=>api.presets('__proto__'));
const partial=make();
assert.throws(()=>partial.finish());
assert.throws(()=>partial.push(1,Buffer.alloc(100)));
partial.push(0,f.base());
assert.throws(()=>partial.push(0,f.base()));assert.throws(()=>partial.push(-1,f.base()));
assert.throws(()=>partial.push(30001,f.base()));assert.throws(()=>partial.push(1,f.base(),-1));

function negative(draw,missing=false){
  const scanner=make(),b=f.base();
  for(let n=0;n<18;n++){
    const frame=b.slice();
    draw(frame,n);
    scanner.push(n*40,frame,missing&&n===8?1:0);
    frame.fill(0); // The caller may reuse a buffer.
  }
  const r=scanner.finish();assert.deepEqual(r.events,[]);
  return r;
}
const spot=b=>f.paint(b,50,50,5,5);
negative((b,n)=>{if(n===5)f.paint(b,40,50,1,1);});
negative((b,n)=>{if(n===5)f.paint(b,40,50,5,5,[255,255,244]);});
negative((b,n)=>{if(n===5)f.paint(b,40,50,5,5,[180,125,30]);});
negative((b,n)=>{if(n===5)f.paint(b,1,1,6,6);});
assert.equal(negative((b,n)=>{if(n===17)spot(b);}).rejects.edge,1);
assert.equal(negative((b,n)=>{if(n>=7)spot(b);}).rejects.persistent,1);
assert.equal(negative((b,n)=>{if(n===5)f.paint(b,26,37,45,56);}).rejects.wide,1);
assert.equal(negative((b,n)=>{if(n===7)spot(b);},true).rejects.interrupted,1);
assert.equal(negative((b,n)=>f.paint(b,30+2*n,50,6,4)).rejects.drift,16);
assert.equal(negative((b,n)=>{if(n===4)f.paint(b,0,0,width,height);}).gaps.length,2);
const bounce=make();
for(let i=0;i<=21;i++){
  const b=f.base(i);
  if([3,5,12,18].includes(i))spot(b);
  bounce.push(i*40+(i>=19?200:0),b);
}
const repeated=bounce.finish();
assert.deepEqual(repeated.events.map(e=>e.at),[120,480]);
assert.equal(repeated.rejects.grouped,1);assert.equal(repeated.rejects.interrupted,1);
assert.equal(repeated.gaps[0].reason,'samples');
assert.equal(repeated.peakGap,240);
// Two flashes at opposite ends of one area must yield an illuminated crop
// centre even when the geometric centroid falls on a dark patch.
const dual=make(),two=f.base();
for(const x of [31,73])f.paint(two,x,54,5,5);
[f.base(),f.base(),two,f.base()].forEach((buf,n)=>dual.push(n*50,buf));
const [hit]=dual.finish().events;
assert.equal(two[(hit.y*width+hit.x)*4],255);

let seed=1231311;
function random(max){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed%max;
}
// Deterministic variations of position, start, cadence, pulse width and colour.
// Test detection on abstract signals only. No claim about actual footage.
let pulses=0;
for(let trial=0;trial<96;trial++){
  const mode=trial%2?'ranks':'decks',scanner=make(mode);
  const step=[17,33,42,50][Math.floor(trial/2)%4],start=3+random(4);
  const events=f.preset(mode).map(([x,y],idx)=>({
    x:x+random(9)-4,y:y+random(7)-3,start:start+idx*random(3),duration:1+random(3),
    size:3+random(6),rgb:[220+random(34),155+random(38),33+random(26)]
  }));
  for(let n=0;n<16;n++){
    const b=f.base(n);
    for(const e of events)if(n>=e.start&&n<e.start+e.duration)f.paint(b,e.x,e.y,e.size,e.size,e.rgb);
    scanner.push(2500+n*step,b);
  }
  const observed=scanner.finish();
  assert.equal(observed.events.length,3);
  assert.equal(observed.gaps.length,0);
  for(const [idx,e] of events.entries()){
    const hit=observed.events.find(h=>h.area===idx);
    assert.equal(hit.at,2500+e.start*step);
    assert.equal(hit.until-hit.at,e.duration*step);
    pulses++;
  }
}
console.log('Frame review • '+pulses+' synthetic pulses, two timing layouts, glare, cuts, movement and missing frames checked. Actual battle footage unverified.');
require('./check-doctrine.cjs');
require('./check-duties.cjs');
require('./check-motion.cjs');
