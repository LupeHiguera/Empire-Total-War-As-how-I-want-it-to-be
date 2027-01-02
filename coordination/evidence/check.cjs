'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createHash}=require('node:crypto');
const {collector}=require('../../research/paired/evidence.cjs');
const {presets,terrain}=require('../../research/paired/plan.cjs');
const {fixture,player}=require('../../research/replays/fixture.cjs');
const signals=require('../../research/contact/signal.js'),fx=require('../../research/contact/fixture.js');
const duties=require('../../research/contact/duties.js');
const {inspect,actions,choose,timing,restore}=require('./review.js');
const {snapshot,model,page}=require('./build.cjs');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
function card(index,edit=()=>{}){
  const {setup,set,card}=presets[index],game=structuredClone(setup);
  game.terrain=terrain.split('/')[2];
  const [sw,other]=set.swedishPlayer?game.sides:[...game.sides].reverse();
  Object.assign(sw.units[0],{strength:300,flag:card.flag,drill:5});
  Object.assign(other.units[0],{strength:set.strength,flag:0,drill:set.id===1?5:0});
  edit(game,sw.units[0],other.units[0]);
  return fixture(game).bytes;
}
function saved(files){
  const scan=collector();
  for(const b of files)scan.parse(b);
  return {recordings:{available:true,seen:files.length,parsed:files.length,unsupported:0,deferred:0},paired:scan.finish()};
}
function notes(){
  // Exercise the real detector with geometric pulses. This fixture exists
  // only in tests and is never included in a generated report.
  const mode='ranks',zones=signals.presets(mode),view=signals.layout(fx.w,fx.h,zones);
  const s=signals.scan({mode,zones,width:fx.w,height:fx.h});
  for(let i=0;i<fx.frames;i++)s.push(i*fx.step,fx.field(mode,i));
  const result=s.finish({start:0,end:fx.frames*fx.step});
  result.view=view;
  const a={mode,source:'video',zones,marks:{'In range':100,'End cycle':950},
    result,reviews:result.events.map(()=>'visible')};
  const b=structuredClone(a);
  b.marks={'In range':50,'End cycle':850};
  return {schema:1,units:'media milliseconds',mediaPair:'different',a,b};
}
function report(){
  const queue=['models','naval','firing','movement','sound','animation'].map(name=>({
    name,requested:'2000-01-01',note:'Look at both sides. <script>no()</script> & "$&"'
  }));
  return {at:'2000-01-01T01:00:00.000Z',queue,kits:{rows:[{mode:'paired',state:'same',current:'test'}]},
    results:['Saved setup inventory','Closed display kit receipts','Local frame review for ranks and decks']
      .map(name=>({name,status:'PASS'}))};
}
const change=(doc,f)=>{const d=structuredClone(doc);f(d);return d;};
function test(){
  for(const file of ['desk.js','review.js'])new vm.Script(fs.readFileSync(path.join(__dirname,file),'utf8'));
  assert(fs.statSync(path.join(__dirname,'desk.css')).size>0);
  const all=presets.map((_,i)=>card(i));
  const [a,b]=all;
  const data=saved([...all].reverse().concat(a,b));
  const index=snapshot(data);
  assert(!JSON.stringify(data).includes(player));
  assert.deepEqual(index.groups.map(g=>[g.a.length,g.b.length,g.pairs.length]),[[1,1,1],[1,1,1],[1,1,1]]);
  const A=hash(a),B=hash(b),g=index.groups[0];
  assert.equal(choose(g,[B,A]).orders,'unknown');
  for(const files of [[A],[B,B],[A,A],[A,hash(all[3])],[A,B,B],null])assert.equal(choose(g,files),null);
  for(const mutate of [(_,s)=>s.flag=0,(_,s)=>s.drill=0,(_,s)=>s.strength=299,
      (_,s,o)=>o.flag=1,(_,s,o)=>o.drill=0,(_,s,o)=>o.strength=299]){
    const row=saved([a,card(1,mutate)]).paired[0];
    assert.equal(row.rejected,1);assert.equal(row.pairs.length,0);
  }
  for(const mutate of [p=>p.map='elsewhere_1v1',p=>p.terrain='other',(_,s)=>s.caps=[1,2,0],(_,s)=>s.values={28:1}]){
    assert.equal(saved([a,card(1,mutate)]).paired[0].pairs.length,0);
  }
  const {history,move}=require('../../research/replays/check-orders.cjs');
  const fresh=saved([card(0,p=>p.history=history()),card(0,p=>p.history=history([move()])),card(1,p=>p.history=history())]);
  assert.deepEqual(fresh.paired[0].pairs.map(p=>p.orders),['similar','different']);
  assert.equal(snapshot(null).available,false);
  for(const mutate of [x=>x.paired[0].b[0]=A,x=>x.paired[0].pairs[0].b=hash(all[3]),
    x=>x.paired[0].a[0]='file',x=>x.paired[0].pairs[0].orders='done',x=>x.recordings.parsed=49,
    x=>x.recordings.available=false,x=>x.paired[2].id=1,x=>x.paired[0].rejected=9]){
    assert.throws(()=>snapshot(change(data,mutate)));
  }
  const doc=notes(),ok=inspect(doc);
  assert.equal(ok.reason,'');
  assert.equal(ok.duration,800);assert(ok.shortened);
  assert.deepEqual(ok.rows.map(r=>r.delta),[50,50,50]);
  assert.deepEqual(ok.rows[2].bounds,[0,100]);
  const yes={runs:true,first:true,conditions:true};
  for(const runs of [false,true])for(const first of [false,true])for(const conditions of [false,true]){
    const t=timing(g,[A,B],ok,{runs,first,conditions});
    assert.equal(t.rows.length,runs&&first&&conditions?3:0);
  }
  assert.equal(timing(g,[],ok,yes).rows.length,0);
  assert.equal(timing(g,[A,B],null,yes).rows.length,0);
  assert.deepEqual(inspect({...doc,cycleComparison:{rows:[{delta:3456}]} }),ok);
  const withheld=[
    x=>x.units='seconds',x=>x.schema=2,x=>x.a=null,x=>x.b.source='sample',x=>x.a.example='rally',
    x=>x.b.mode='decks',x=>x.b.result=null,x=>delete x.mediaPair,x=>x.mediaPair='indistinct',
    x=>delete x.a.marks['In range'],x=>x.b.marks={'In range':500,Contact:580},
    x=>x.a.marks={'In range':950,Contact:150},x=>x.a.marks['End cycle']=2800,
    x=>x.a.marks['End cycle']=2725, // Gap after the shorter window still blocks the pair.
    x=>x.a.result.light='both',x=>x.b.result.view.focus=true,x=>x.a.result.view.x=4,
    x=>x.b.zones[1]=x.b.zones[0],x=>x.b.result.frames=1,x=>x.b.result.peakGap=1250,
    x=>x.a.reviews=[],x=>x.a.reviews[1]='done',x=>x.a.result.events.reverse(),
    x=>x.b.result.events[1].area=7,x=>x.a.result.events[1].area=0,x=>x.a.result.events[0].x=118,
    x=>x.b.result.events[0].until=999,x=>x.b.result.events[0].from=408,
    x=>x.a.marks['First aim']=-1,x=>x.b.result.gaps.push({}),x=>x.b.result.gaps[0].reason='other'
  ];
  for(const mutate of withheld){
    const check=inspect(change(doc,mutate));
    assert(check.reason,String(mutate));assert.equal(timing(g,[A,B],check,yes).rows.length,0);
  }
  const partial=inspect(change(doc,x=>x.a.reviews[0]='uncertain'));
  assert.deepEqual(partial.rows.map(r=>r.delta),[null,50,50]);
  const blocked=inspect(change(doc,x=>{
    x.a.marks['End cycle']=x.b.marks['End cycle']=2000;
    x.b.reviews[1]='uncertain';x.a.reviews[2]='exclude';
  }));
  assert.equal(blocked.rows[1].reason,'Earlier candidate unresolved in B');
  assert.equal(partial.rows[0].reason,'No clear flash in A');
  assert.deepEqual(blocked.rows.map(r=>r.delta),[50,null,-1050]);
  const none=inspect(change(doc,x=>x.a.reviews.fill('exclude')));
  assert.equal(timing(g,[A,B],none,yes).rows.length,0);
  assert.match(timing(g,[A,B],none,{}).reason,/No rank/);
  // Rebuild the two action cards even when no replay pair was saved.
  // Timing remains gated independently by the selected matchup.
  const marked=structuredClone(doc);
  for(const d of [marked.a,marked.b]){
    d.duties={...duties.blank(d.result.range.end),phase:'first',setting:'foot'};
    for(let i=0;i<3;i++)duties.rate(d,i,'clear');
  }
  marked.a.duties.events=[{area:0,at:700,kind:'reload'},{area:1,at:780,kind:'pass',to:2}];
  duties.rate(marked.b,1,'partial');
  assert.deepEqual(actions(doc),[]);
  const cards=actions(marked);
  assert.equal(cards.length,2);
  assert.deepEqual(cards[0].info.rows[0].gap,[300,350]);
  assert.equal(cards[0].info.rows[1].events[0].to,2);
  assert.equal(cards[1].info.rows[1].sight,'partial');
  const measured=inspect(marked,1);
  assert.equal(measured.reason,'');
  assert.deepEqual(measured.rows.map(r=>r.delta),[50,null,50]);
  assert.match(measured.rows[1].reason,/Partly hidden/);
  assert.equal(timing(g,[A,B],measured,yes).rows.length,3);
  assert.equal(timing(g,[],measured,yes).rows.length,0);
  assert.match(inspect(marked,2).reason,/target/);
  assert.match(timing({...g,id:3},[A,B],inspect(marked),yes).reason,/target/);
  const alone=change(marked,x=>{x.b=null;x.a.result=null;x.a.reviews=[];});
  const row=actions(alone)[0].info.rows[0];
  assert.equal(row.events[0].kind,'reload');assert(!row.scanned&&!row.gap&&!row.flashes.length);
  assert(inspect(alone).reason);
  const light=change(marked,x=>x.a.duties.events.unshift({at:300,area:0,kind:'light'}));
  assert.deepEqual(inspect(light,1).rows.map(r=>r.delta),[null,null,50]);
  assert.deepEqual(actions({...marked,actions:[{gap:-1e6}],timing:{delta:1}}),cards);
  for(const set of ['works','obstacle','charge','halted']){
    const other=change(marked,x=>{x.a.duties.setting=x.b.duties.setting=set;});
    assert.equal(actions(other).length,2);
    assert(inspect(other,1).reason);
    if(['works','obstacle'].includes(set))assert.match(inspect(other,2).reason,/Cover/);
    else assert.deepEqual(inspect(other,3).rows.map(r=>r.delta),[50,null,50]);
  }
  for(const fn of [x=>x.a.duties.setting='works',x=>x.a.duties.phase='unknown',
    x=>x.a.duties.phase=x.b.duties.phase='later',x=>delete x.a.duties]){
    const changed=change(marked,fn);
    assert(actions(changed).length);
    assert(inspect(changed,1).reason);
  }
  const invalid=[
    x=>x.a.source='sample',x=>x.b.example='duties',x=>x.b.mode='decks',x=>x.a.duties.phase='pretend',
    x=>x.a.duties.events[1].to=1,x=>x.a.duties.sight.views[2]='<b>Clear</b>',x=>x.b.duties.sight.from++,
    x=>x.a.duties.duration-=500,x=>x.a.duties.events[0].flash=true,x=>x.b.reviews[1]='sure',
    x=>x.b.result=null,x=>x.a.duties.events[0].at=-200,x=>x.units='frames',x=>x.a.marks.Contact=-1
  ];
  for(const fn of invalid){
    const changed=change(marked,fn);
    assert(inspect(changed,1).reason);
    assert.deepEqual(actions(changed),[],String(fn));
  }
  const run=report(),output=model(run,data,()=>true),html=page(output);
  for(const name of ['duties.js','duties-view.js','duties.css'])assert(html.includes('../../research/contact/'+name));
  assert.equal(output.projects[0].receipt,null);
  assert.equal(output.projects[2].receipt.state,'same');
  assert(!html.includes('<script>no()')&&!html.includes('PRIVATE_LABEL')&&!html.includes('{{payload}}'));
  assert.deepEqual(JSON.parse(html.match(/id="data">(.+)<\/script>/)[1]),output);
  const failed=model({...run,results:[]},data,()=>true);
  assert(!failed.inventory.available&&!failed.links.ranks&&!failed.links.inventory&&!failed.projects[2].receipt);
  assert.deepEqual(model(run,data,()=>false).links,{});
  const withCues=change(run,x=>x.results.push({name:'Musket sound cues and motion timing',status:'PASS'}));
  const falls={jobs:Array(9).fill({}),rest:{},reel:{shots:{DEATH_CHARGE_1:'charge'}}};
  const motionLinks=(report,pair)=>model(report,data,()=>true,pair).links;
  assert(!motionLinks(run,falls).animation&&!motionLinks(withCues,null).animation);
  const bare=motionLinks(withCues,{...falls,reel:null});
  assert(bare.animation.href.endsWith('#settling')&&!bare.illustrated);
  assert(motionLinks(withCues,falls).illustrated.href.endsWith('?shot=charge&cue=ground'));
  const book={kind:'svea-field-notes',version:1,entries:output.projects.map(p=>({
    id:p.id,revision:p.revision,checked:p.checks.map(()=>true),note:'Private notes'
  }))};
  assert.deepEqual(restore(book,output.projects),book.entries);
  assert.equal(restore(book,failed.projects).length,5);
  const revised=change(run,x=>{x.kits.rows[0].current='new';x.queue[0].note='New';x.queue.pop();});
  assert.equal(restore(book,model(revised,data,()=>false).projects).length,3);
  for(const mutate of [x=>x.entries.push(x.entries[1]),x=>x.entries[0].checked[0]=1,x=>x.entries[0].note=' '.repeat(901),
    x=>x.kind='other',x=>x.entries[0].checked.pop()]){
    assert.throws(()=>restore(change(book,mutate),output.projects));
  }
  console.log('Battle evidence • three matchups, duplicates, staged-only controls, all eight confirmation states, '+
    (withheld.length+invalid.length)+' rejected note variants, independent action cards, partial visibility, frame bounds and revision-safe checklists.');
}
if(require.main===module)test();
module.exports={report,notes,card,saved};
