'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {readStable,replay,shape}=require('../replays/reader.cjs');
const {observeNew}=require('../replays/session.cjs');
const {compare}=require('../replays/compare.cjs');
const {describeOrders}=require('../replays/orders.cjs');
const roster=require('./roster.cjs');
function inspect(setup,{cards,presets,terrain}){
  if(setup.terrain!==terrain)return null;
  const index=presets.findIndex(p=>equal(shape(p.setup),shape(setup)));
  if(index<0)return null;
  const issues=[];
  for(const [i,side] of setup.sides.entries()){
    const u=side.units[0],name=i?'Bavaria':'Sweden';
    if(u.initial!==300)issues.push(name+' strength differs');
    if(u.flag!==0)issues.push(name+' Can Skirmish is on');
    if(u.drill!=='rank_fire')issues.push(name+' lacks a rank fire assignment');
  }
  // Only normalize the one identified Swedish key in a temporary comparison.
  const normalized={...setup,sides:setup.sides.map((s,i)=>i?s:
    {...s,units:[{...s.units[0],id:cards[0].key}]})};
  return {id:index,issues,normalized};
}
function analyze(recordings,plan){
  const {pairs,groups,lineups,terrain}=plan;
  const reject=status=>({status,seen:[],groups:[],previews:[],matched:0});
  if(!recordings.length||recordings.length>lineups.length)return reject('Expected one recording per selected lineup');
  const found=new Map(),extra=new Map();
  for(const r of recordings){
    const show=groups.find(g=>r.terrain===terrain&&equal(shape(g.setup),shape(r)));
    if(show){
      if(extra.has(show.id))return reject('Repeated group preview');
      const units=r.sides.flatMap(s=>s.units);
      const expected=units.every(u=>u.initial===300&&u.flag===0&&u.drill==='rank_fire');
      extra.set(show.id,{id:show.id,expected});
      continue;
    }
    const item=inspect(r,plan);
    if(!item)return reject('Unexpected terrain, seats or roster in this session');
    if(found.has(item.id))return reject('Repeated lineup. Compare one recording per lineup');
    found.set(item.id,item);
  }
  const seen=[...found.values()].sort((a,b)=>a.id-b.id).map(({id,issues,normalized:n})=>({
    id,issues,orders:describeOrders(n.orders)
  }));
  const measured=[];
  for(const {key,a,b} of pairs){
    if(!found.has(a)||!found.has(b))continue;
    const x=found.get(a),y=found.get(b);
    const verdict=compare(x.normalized,y.normalized);
    const issues=[...x.issues,...y.issues];
    if(verdict.status!=='target flag unchanged')issues.push(verdict.status);
    const u=x.normalized.orders,v=y.normalized.orders;
    const orders=!u||!v?'unavailable':!equal(u.segments,v.segments)?'different':'same counts';
    const clock=!u||!v?'unavailable':u.clock===v.clock?'same counts':'different';
    measured.push({key,match:!issues.length,issues,orders,clock});
  }
  const matched=measured.filter(g=>g.match).length;
  const previews=[...extra.values()].sort((a,b)=>a.id-b.id);
  const status=seen.length+' single lineups and '+previews.length+' previews identified. '+
    (measured.length?matched+' of '+measured.length+' available comparisons match measured setup fields.':'No complete pair yet.');
  return {status,seen,groups:measured,previews,matched};
}
function explain(evidence,{cards,pairs,groups},title){
  const lines=[title+' review · '+evidence.status];
  for(const {id,expected} of evidence.previews||[]){
    lines.push(groups[id].name+' · Group only. '+(expected?'Strengths, drills and flags as expected.':'Check strengths, drills and flags.'));
  }
  for(const {id,issues,orders} of evidence.seen||[]){
    lines.push(cards[id].code+' · '+(issues.join(', ')||'rank assignments as expected')+'. '+orders);
  }
  for(const g of evidence.groups||[]){
    const p=pairs.find(t=>t.key===g.key);
    lines.push(cards[p.a].code+' and '+cards[p.b].code+' · '+(g.match?'setup match':g.issues.join(', '))+
      '. Orders '+g.orders+'. Time controls '+g.clock+'.');
  }
  lines.push('Verify Late, the route and the actual animation separately. Matching counts cannot identify a motion.');
  return lines.join('\n');
}
function forRoster(mode){
  const {plan,title}=roster(mode);
  const summarize=recordings=>analyze(recordings,plan);
  return {summarize,observe:(folder,clock)=>observeNew(folder,plan.lineups.length,summarize,clock),
    describe:evidence=>explain(evidence,plan,title)};
}
module.exports={...forRoster(),forRoster};
if(require.main===module){
  const {summarize,describe}=module.exports,{lineups}=roster().plan;
  try{
    const files=process.argv.slice(2);
    if(!files.length||files.length>lineups.length)throw Error('Expected one recording per lineup');
    let budget=32*1024*1024;
    const result=summarize(files.map(p=>{
      const b=readStable(p,Math.min(16*1024*1024,budget));
      budget-=b.length;return replay(b);
    }));
    console.log(describe(result));
    if(!result.matched||result.groups.length!==result.matched||result.seen.some(t=>t.issues.length)||
      result.previews.some(t=>!t.expected))process.exitCode=2;
  }catch{
    console.error('Supply up to sixteen supported 1v1 Empire land recordings, one per lineup.');
    process.exitCode=1;
  }
}
