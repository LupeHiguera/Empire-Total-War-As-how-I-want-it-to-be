'use strict';
// A paired session can contain several battles. Match by exact ordered seats,
// never the order in which files appear or the text of a replay filename.
const {isDeepStrictEqual:equal}=require('node:util');
const {readStable,replay,shape}=require('../replays/reader.cjs');
const {compare}=require('../replays/compare.cjs');
const {describeOrders}=require('../replays/orders.cjs');
const {observeNew}=require('../replays/session.cjs');
const {presets,sets,original,trial,terrain}=require('./plan.cjs');
function identify(setup){
  const entry=presets.find(p=>equal(shape(p.setup),shape(setup))&&setup.terrain===terrain);
  if(!entry)return null;
  const {set,card,name}=entry;
  const [sw,other]=set.swedishPlayer?[0,1]:[1,0];
  const a=setup.sides[sw].units[0],b=setup.sides[other].units[0];
  const issues=[];
  if(a.initial!==300||b.initial!==set.strength)issues.push('unexpected strength');
  if(a.flag!==card.flag)issues.push('unexpected Swedish flag');
  if(a.drill!=='rank_fire')issues.push('no Swedish rank assignment');
  if(b.flag!==0)issues.push('unexpected opposing flag');
  if(set.id===1&&b.drill!=='rank_fire')issues.push('no Bavarian rank assignment');
  return {set:set.id,name,letter:card.letter,issues,orders:describeOrders(setup.orders),
    swedish:[a.initial,a.drill,a.flag],opposing:[b.initial,b.drill,b.flag]};
}
function normalizeB(setup){
  // Only called for an exact B preset, after checking every identifier.
  return {...setup,sides:setup.sides.map(s=>({...s,units:s.units.map(u=>u.id===trial?{...u,id:original}:u)}))};
}
function summarize(recordings){
  const reject=status=>({status,matched:0,groups:[]});
  if(!recordings.length||recordings.length>presets.length)return reject('expected one to six recordings');
  const found=new Map();
  for(const setup of recordings){
    const info=identify(setup);
    if(!info)return reject('unexpected terrain, map, seats or roster in this batch');
    if(found.has(info.name))return reject('repeated lineup in this batch, select one recording per card');
    found.set(info.name,{setup,info});
  }
  const groups=[];
  for(const set of sets){
    const [a,b]=presets.filter(p=>p.set===set).map(p=>found.get(p.name));
    if(!a&&!b)continue;
    const group={id:set.id,entries:[a,b].filter(Boolean).map(x=>x.info),match:false};
    const issues=group.entries.flatMap(x=>x.issues.map(issue=>x.letter+' '+issue));
    if(!a||!b)issues.push('missing '+(!a?'A':'B'));
    else {
      const delta=compare(a.setup,normalizeB(b.setup));
      group.comparison=delta;
      if(delta.status!=='target flag went from off to on')issues.push(delta.status);
    }
    // The roster verdict must remain independent of requests and observations.
    group.orderReview=group.entries.map(e=>e.letter+' · '+e.orders);
    if(a&&b&&a.setup.orders&&b.setup.orders){
      if(!equal(a.setup.orders.segments,b.setup.orders.segments))
        group.orderReview.unshift('Recorded orders differ. Check the approach and deployment before comparing fire.');
      if(a.setup.orders.clock!==b.setup.orders.clock)
        group.orderReview.push('Time control counts differ. Review playback speed before timing clips.');
    }
    group.match=!issues.length;
    group.status=group.match?'matched flag and rank assignments':issues.join(', ');
    groups.push(group);
  }
  const matched=groups.filter(g=>g.match).length;
  return {status:matched+' of '+groups.length+' observed pairs match',matched,groups};
}
function observe(folder,clock){return observeNew(folder,presets.length,summarize,clock);}
function describe(result){
  const lines=['Saved setup review • '+result.status+'.'];
  for(const g of result.groups||[]){
    lines.push('  '+sets.find(s=>s.id===g.id).key+' • '+g.status);
    for(const note of g.orderReview||[])lines.push('    '+note);
    for(const e of g.entries)lines.push('    '+e.letter+' Sweden '+e.swedish.join(' / ')+' • opponent '+e.opposing.join(' / '));
  }
  lines.push('Check period, movement and rank discharges separately. No proof of a live drill switch.');
  return lines.join('\n');
}
module.exports={summarize,observe,describe};
if(require.main===module){
  const paths=process.argv.slice(2);
  try{
    if(!paths.length||paths.length>presets.length)throw Error();
    let limit=32*1024*1024;
    const result=summarize(paths.map(f=>{
      const bytes=readStable(f,Math.min(16*1024*1024,limit));
      limit-=bytes.length;
      return replay(bytes);
    }));
    console.log(JSON.stringify(result,null,2));
    if(!result.matched||result.matched!==result.groups.length)process.exitCode=2;
  }catch{
    console.error('Supply one to six supported local 1v1 land recordings. No further changes were made.');
    process.exitCode=1;
  }
}
