'use strict';
// A new completed display receipt is evidence of staging only. Do not infer
// which unit or animation the game used from a menu or from the clock.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {readStable}=require('../replays/reader.cjs');
const {receipt,definitions}=require('../../coordination/receipts.cjs');
const roster=require('./roster.cjs');
const {digest}=require('../../coordination/variant.cjs');
const stamp=/^closed-(\d{13})\.json$/;
function regular(p){
  const s=fs.lstatSync(p,{bigint:true});
  assert(s.isDirectory()&&path.relative(p,fs.realpathSync(p))==='');
  return s.dev+'-'+s.ino;
}
function json(file){
  assert.equal(fs.lstatSync(file).nlink,1);
  return JSON.parse(readStable(file,65536).toString('utf8'));
}
function witness(root,clock=Date.now,mode='movement'){
  const {verifyList}=roster(mode).session;
  const dir=path.join(root,'local/display');
  let identity,prior,from;
  const files=()=>fs.readdirSync(dir).filter(n=>stamp.test(n));
  try{
    identity=regular(dir);prior=new Set(files());from=clock();
  }catch{return ()=>null;}
  return ()=>{
    try{
      const to=clock();
      assert(Number.isSafeInteger(from)&&Number.isSafeInteger(to)&&from<=to);
      assert.equal(regular(dir),identity);
      const after=files(),added=after.filter(n=>!prior.has(n));
      assert.equal(added.length,1);assert.equal(after.length,prior.size+1);
      const time=Number(stamp.exec(added[0])[1]);
      assert(time>=from&&time<=to);
      const file=path.join(dir,added[0]),data=json(file);
      const info=receipt(data,definitions());
      assert(info?.mode===mode&&info.complete);
      assert.equal(verifyList(data[mode].items),info.revision);
      return info.revision;
    }catch{return null;}
  };
}
// Convert local history to a small, fixed vocabulary. Never put a recording's
// filename, a path, raw command payloads or any names in the offline page.
function lastRun(dir,revision,mode='movement'){
  const {event,plan:{cards,pairs,groups:lineups}}=roster(mode);
  if(!fs.existsSync(dir))return null;
  try{
    regular(dir);
    const names=fs.readdirSync(dir).filter(s=>/^\d{13}-[0-9a-f-]{36}\.json$/.test(s)).sort().reverse().slice(0,128);
    for(const n of names){
      const r=json(path.join(dir,n));
      if(r.event!=='run'||r.name!=='movement'||r.mode!==event)continue;
      const at=new Date(r.at).toISOString();
      if(r.code!==0||r.clean!==true||r.unattended!==false)return {at,state:'interrupted'};
      if(r.revision!==revision)return {at,state:'unverified'};
      const e=r.evidence;
      if(!e||(!e.seen?.length&&!e.previews?.length))return {at,state:'no-recording'};
      assert(Array.isArray(e.seen)&&e.seen.length<=cards.length&&Array.isArray(e.groups));
      assert(Array.isArray(e.previews)&&e.previews.length<=lineups.length);
      const seen=new Set(),groups=[],found=new Set(),previews=[],warnings=[];
      for(const t of e.previews){
        assert(Number.isInteger(t.id)&&lineups[t.id]&&!previews.some(x=>x.id===t.id)&&typeof t.expected==='boolean');
        previews.push({id:t.id,expected:t.expected});
      }
      for(const item of e.seen){
        assert(Number.isInteger(item.id)&&cards[item.id]&&!seen.has(item.id));
        assert(Array.isArray(item.issues));
        if(item.issues.length)warnings.push(item.id);
        seen.add(item.id);
      }
      for(const g of e.groups){
        const p=pairs.find(t=>t.key===g.key);
        assert(p&&seen.has(p.a)&&seen.has(p.b)&&!found.has(p.key));
        found.add(p.key);
        assert(typeof g.match==='boolean'&&Array.isArray(g.issues)&&g.match===!g.issues.length);
        if(g.match)assert(!e.seen.some(t=>[p.a,p.b].includes(t.id)&&t.issues.length));
        assert([g.orders,g.clock].every(t=>['unavailable','same counts','different'].includes(t)));
        groups.push({key:p.key,match:g.match,orders:g.orders,clock:g.clock});
      }
      assert.equal(groups.length,pairs.filter(p=>seen.has(p.a)&&seen.has(p.b)).length);
      assert.equal(groups.filter(g=>g.match).length,e.matched);
      return {at,state:'observed',seen:[...seen].sort((a,b)=>a-b),groups,previews,warnings};
    }
    return null;
  }catch{return {state:'unreadable'};}
}
function readKit(folder,mode='movement'){
  const {verifyList}=roster(mode).session;
  const dir=path.join(folder,mode);regular(dir);
  const m=json(path.join(dir,'manifest.json'));
  const revision=verifyList(m.items);
  assert.equal(m.revision,revision);
  const source=path.join(dir,revision);regular(source);
  for(const item of m.items){
    const file=path.join(source,item.local);
    assert.equal(fs.lstatSync(file).nlink,1);
    assert.equal(digest(readStable(file,item.size)),item.sha256);
  }
  assert.deepEqual(json(path.join(dir,'manifest.json')),m);
  return {revision,presets:m.items.length>1,pack:m.items[0].sha256.slice(0,12),last:lastRun(path.join(folder,'history'),revision,mode)};
}
module.exports={witness,lastRun,readKit};
