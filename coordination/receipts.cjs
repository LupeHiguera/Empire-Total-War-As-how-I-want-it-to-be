'use strict';
// Read the primary display launcher's closed receipts only. Neither paths nor
// file identities from a receipt may be used to find a file or reach the UI.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {digest,unpack}=require('./variant.cjs');
const {readStable}=require('../research/replays/reader.cjs');
const {expectedMods}=require('../display/play.cjs');
const names={showcase:'Full Uppland regiment',paired:'Swedish firing pair',movement:'Swedish movement cards',
  reload:'Standing reload study',replies:'Louder replies',uppland:'Uppland and sound'};
const modes=Object.keys(names);
// Include the earlier Uppland kit and the paired kit without setups.
const counts={showcase:[3],paired:[1,7],movement:[1,17],reload:[1,6],replies:[5],uppland:[4,5]};
const stamp=/^closed-(\d{13})\.json$/,hex=/^[a-f0-9]{64}$/;
const MiB=1024*1024,MAX=64*MiB;
const states={
  same:'Matches receipt',pack:'Pack changed',setups:'Setups changed',both:'Pack and setups changed',
  list:'List changed',fresh:'No matching receipt',partial:'Incomplete receipt',
  missing:'No current manifest',invalid:'Check local files',unknown:'Receipt history unclear'
};
function definitions(){
  const plan=require('../research/paired/plan.cjs');
  const up=require('../research/uppland/plan.cjs'),show=require('../research/showcase/plan.cjs');
  const session=require('../research/uppland/session.cjs');
  const make=({file,lineups,presets},check)=>({
    file,labels:(lineups||presets).map(x=>x.name),verify:check.verifyList
  });
  return {paired:make(plan,require('../research/paired/session.cjs')),
    movement:make(require('../research/movement/plan.cjs'),require('../research/movement/session.cjs')),
    reload:make(require('../research/reload/plan.cjs'),require('../research/reload/session.cjs')),
    showcase:make(show,require('../research/showcase/session.cjs')),
    replies:make(up,session.replies),uppland:make(up,session)};
}
function folder(p){
  const st=fs.lstatSync(p,{throwIfNoEntry:false});
  if(!st)return false;
  assert(st.isDirectory()&&!st.isSymbolicLink()&&path.relative(p,fs.realpathSync(p))==='');
  return true;
}
function json(p){
  const s=fs.lstatSync(p,{throwIfNoEntry:false});
  assert(s&&s.nlink===1);
  return JSON.parse(readStable(p,32768).toString('utf8'));
}
function describe(items,def){
  assert(Array.isArray(items)&&items.length>0&&items.length<=1+def.labels.length);
  const entries=items.map((f,i)=>{
    assert(f&&typeof f==='object');
    assert.deepEqual(Object.keys(f).sort(),['local','sha256','size','target']);
    const label=i?def.labels[i-1]:def.file;
    const target=i?label+'.empire_battle_preferences':label;
    const local=i?label+'.candidate':label;
    assert(f.target===target&&f.local===local);
    assert(typeof f.sha256==='string'&&hex.test(f.sha256));
    assert(Number.isSafeInteger(f.size)&&f.size>0&&f.size<=(i?65536:MAX));
    return {local,hash:f.sha256,size:f.size};
  });
  const hash=digest(JSON.stringify(items));
  return {hash,revision:hash.slice(0,16),entries};
}
function receipt(data,defs){
  assert(data&&typeof data==='object'&&!Array.isArray(data));
  for(const key of ['original','scaled','mods'])assert(typeof data[key]==='string'&&hex.test(data[key]));
  const found=modes.filter(k=>Object.hasOwn(data,k));
  const allowed=['original','scaled','mods','layerPending','prefs','exe',...found];
  assert(Object.keys(data).every(k=>allowed.includes(k)));
  if(found.length===0){
    // Older plain display sessions have no kit. An unknown extension
    // must not silently hide a more recent unreadable kit receipt.
    assert.equal(data.mods,expectedMods(false));
    assert(Object.values(data).every(v=>v===null||typeof v!=='object'));
    return null;
  }
  assert.equal(found.length,1);
  const mode=found[0],{items,roots,created}=data[mode];
  assert.deepEqual(Object.keys(data[mode]).sort(),['created','items','roots']);
  assert(Array.isArray(items)&&counts[mode].includes(items.length));
  assert.equal(data.mods,expectedMods(mode==='paired'?true:mode));
  const info=describe(items,defs[mode]);
  assert(Array.isArray(roots)&&roots.length===(items.length===1?1:2)&&roots.every(r=>typeof r==='string'&&/^\d+-\d+$/.test(r)));
  assert(Array.isArray(created)&&created.length<=items.length&&new Set(created).size===created.length);
  assert(created.every(x=>typeof x==='string'&&/^\d+-\d+-\d+$/.test(x)));
  const complete=created.length===items.length&&data.layerPending===false;
  return {mode,complete,...info};
}
// A partial or bad newer receipt must never be replaced with an older match.
function history(dir,defs,now){
  const latest={},out={latest,scanned:0,ignored:0,incomplete:0,cut:false};
  if(!folder(dir))return out;
  const files=fs.readdirSync(dir).filter(n=>stamp.test(n)).sort().reverse();
  out.cut=files.length>128;
  for(const file of files.slice(0,128)){
    out.scanned++;
    const date=Number(stamp.exec(file)[1]);
    try{
      assert(date<=now);
      const row=receipt(json(path.join(dir,file)),defs);
      if(!row){out.ignored++;continue}
      latest[row.mode]??={...row,at:new Date(date).toISOString()};
    }catch{
      out.incomplete++;
      // We cannot tell which comparison this receipt might supersede.
      for(const k of modes)latest[k]??={blocked:true};
    }
  }
  return out;
}
function packChanges(before,after){
  const index=b=>new Map([...unpack(b)].map(([key,bytes])=>[key.toLowerCase(),digest(bytes)]));
  const a=index(before),b=index(after),prior=new Set(a.values()),next=new Set(b.values());
  const result={before:a.size,after:b.size,identical:0,changed:0,added:0,removed:0,reused:0,retained:0};
  for(const [name,hash] of b){
    if(!a.has(name)){result.added++;if(prior.has(hash))result.reused++}
    else if(a.get(name)===hash)result.identical++;
    else result.changed++;
  }
  for(const [name,hash] of a)if(!b.has(name)){
    result.removed++;if(next.has(hash))result.retained++;
  }
  assert.equal(result.before,result.identical+result.changed+result.removed);
  assert.equal(result.after,result.identical+result.changed+result.added);
  return result;
}
function product(dir,info,budget){
  const target=path.join(dir,info.revision);
  assert(folder(target));
  let pack;
  for(const [i,entry] of info.entries.entries()){
    const {size,local,hash}=entry;
    assert(budget.left>=size);
    const file=path.join(target,local),s=fs.lstatSync(file);
    assert(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1&&s.size===size);
    budget.left-=size;
    const bytes=readStable(file,size);
    assert(bytes.length===size&&digest(bytes)===hash);
    if(!i)pack=bytes;
  }
  return pack;
}
function compare(old,now){
  if(old.hash===now.hash)return 'same';
  const pack=old.entries[0].hash!==now.entries[0].hash;
  const setups=old.entries.length!==now.entries.length||
    old.entries.slice(1).some((e,i)=>e.hash!==now.entries[i+1]?.hash);
  return pack?(setups?'both':'pack'):setups?'setups':'list';
}
function card(home,mode,latest,def,budget){
  const dir=path.join(home,mode),manifest=path.join(dir,'manifest.json');
  const item={mode,label:names[mode],closed:latest?.at||null,previous:latest?.revision||null,
    current:null,state:'missing',archive:'none'};
  try{
    if(!folder(dir)||!fs.lstatSync(manifest,{throwIfNoEntry:false}))return item;
    const m=json(manifest),info=describe(m.items,def);
    assert(info.revision===m.revision&&def.verify(m.items)===info.revision);
    const bytes=product(dir,info,budget);
    item.current=info.revision;
    item.presets=info.entries.length-1;
    item.state=!latest?'fresh':latest.blocked?'unknown':!latest.complete?'partial':compare(latest,info);
    if(item.state==='same')item.archive='current';
    if(['pack','both','setups','list'].includes(item.state)){
      // Check the previous files independently if they are still kept.
      // Their revision need not be one the current launcher would accept.
      try{
        const prior=product(dir,latest,budget);
        item.delta=packChanges(prior,bytes);
        item.archive='verified';
      }catch{item.archive='unavailable'}
    }
    // A newly selected kit during a long comparison invalidates this row.
    assert.deepEqual(json(manifest),m);
  }catch{
    item.state='invalid';item.current=null;item.archive='none';
    delete item.delta;delete item.presets;
  }
  return item;
}
function inspect(root=path.resolve(__dirname,'..'),defs=definitions(),now=Date.now()){
  const local=path.join(root,'local'),base=path.join(local,'coordination');
  const budget={left:256*MiB};
  let logs;
  try{
    if(folder(local))folder(base);
    logs=history(path.join(local,'display'),defs,now);
  }catch{
    return {unavailable:true,rows:[]};
  }
  const {latest,...stats}=logs;
  const rows=modes.map(k=>card(base,k,latest[k],defs[k],budget));
  return {...stats,rows};
}
function explanation(r){
  if(r.delta){
    const d=r.delta;
    const setup=r.state==='pack'?'Same setup files. ':r.state==='list'?'List changed. ':'Setup files differ. ';
    return setup+d.before+' → '+d.after+' pack paths. '+d.identical+' unchanged, '+d.changed+' edited, '+
      d.added+' added and '+d.removed+' removed. '+d.reused+' added paths reuse prior bytes.';
  }
  if(r.archive==='unavailable')return 'History differs. The previous files could not be verified.';
  if(r.state==='same')return r.presets?'Pack and '+r.presets+' setups match.':'Pack only. No temporary setups.';
  if(r.state==='partial')return 'Setup or the display checkpoint was incomplete.';
  if(r.state==='unknown')return 'A newer unreadable record prevents comparison.';
  if(r.state==='invalid')return 'The local files or build list failed verification.';
  if(r.state==='missing')return 'No local version selected.';
  return 'No receipt for this kit in the checked window.';
}
function lines(report){
  if(report.unavailable)return ['Could not read local receipt history. No comparison available.'];
  const result=report.rows.map(r=>r.label+' · '+states[r.state]+' · '+(r.previous||'—')+' → '+
    (r.current||'—')+' · '+(r.closed||'No date')+' · '+explanation(r));
  if(report.incomplete)result.push(report.incomplete+' unreadable receipt(s).');
  if(report.cut)result.push('Only the latest 128 closed receipts were considered.');
  return result;
}
module.exports={definitions,inspect,receipt,describe,packChanges,compare,states,explanation,lines};
if(require.main===module){
  const result=inspect();
  console.log('Closed display receipts · original files remain local. No battle result inferred.');
  console.log(lines(result).join('\n'));
  if(result.unavailable||result.rows.some(r=>r.state==='invalid'))process.exitCode=1;
}
