'use strict';
// Identify a single new setup observed across an attended session. No clocks or
// preset titles alone can associate an old recording with a new experiment.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {readStable,replay}=require('./reader.cjs');
const digest=b=>createHash('sha256').update(b).digest('hex');
function directory(folder){
  const root=fs.lstatSync(folder,{bigint:true});
  assert(root.isDirectory()&&!root.isSymbolicLink()&&path.relative(folder,fs.realpathSync(folder))==='');
  return {key:root.dev+'-'+root.ino,entries:fs.readdirSync(folder)
    .filter(name=>name.toLowerCase().endsWith('.empire_replay')).sort()};
}
function snapshot(folder,prior){
  const start=directory(folder);
  assert(start.entries.length<=48);
  const files=new Map(),added=[];
  let budget=32*1024*1024;
  for(const name of start.entries){
    const f=path.join(folder,name),key=digest(name.toLowerCase());
    const info=()=>fs.lstatSync(f,{bigint:true});
    const stat=info();
    assert(stat.isFile()&&!stat.isSymbolicLink()&&stat.nlink===1n&&!files.has(key));
    const bytes=readStable(f,Math.min(16*1024*1024,budget));
    budget-=bytes.length;
    const sha=digest(bytes),last=info();
    for(const k of ['dev','ino','size','birthtimeNs','ctimeNs','mtimeNs','nlink'])assert(last[k]===stat[k]);
    files.set(key,{sha,version:[stat.dev,stat.ino,stat.birthtimeNs,stat.mtimeNs,stat.ctimeNs].join('-')});
    if(prior&&!prior.files.has(key))added.push({bytes,sha,created:Number(stat.birthtimeMs),modified:Number(stat.mtimeMs)});
  }
  assert.deepEqual(directory(folder),start);
  return {files,key:start.key,added};
}
function facts(setup,expected){
  const units=[];
  for(const side of setup.sides)for(const u of side.units){
    units.push({faction:side.faction,human:side.human,id:u.id,initial:u.initial,drill:u.drill,canSkirmish:u.flag});
  }
  const targets=units.filter(u=>u.id==='Osterbottens');
  const observed={map:setup.map,units};
  if(targets.length!==1)return {...observed,status:'expected a single Österbottens unit'};
  if(targets[0].canSkirmish!==expected)return {...observed,status:'unexpected saved Can Skirmish flag'};
  if(targets[0].drill!=='rank_fire')return {...observed,status:'rank fire was not assigned'};
  return {...observed,status:'saved flag and rank fire assignment match'};
}
function observeNew(folder,limit,consume,clock=Date.now){
  // The optional movement kit has sixteen distinct lineups. The individual
  // and total byte budgets above still apply to the whole folder.
  assert(Number.isInteger(limit)&&limit>=1&&limit<=16&&typeof consume==='function');
  const fail=status=>({status});
  let prior;
  try{prior=snapshot(folder);}catch{return ()=>fail('replay baseline unavailable or over scan budget');}
  const from=clock();
  return ()=>{
    const to=clock();
    try{
      if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<=0||from>to)return fail('session clock unavailable');
      const after=snapshot(folder,prior);
      if(prior.key!==after.key)return fail('replay folder changed');
      for(const [key,file] of prior.files){
        const match=after.files.get(key);
        if(match?.sha!==file.sha||match.version!==file.version)return fail('an earlier recording changed or was removed');
      }
      if(!after.added.length)return fail('no new replay observed');
      if(after.added.length>limit)return fail('several new replays observed, session association uncertain');
      const seen=new Set([...prior.files.values()].map(f=>f.sha));
      for(const {sha,created,modified} of after.added){
        if(seen.has(sha))return fail('duplicate of an earlier recording');
        seen.add(sha);
        if(![created,modified].every(n=>Number.isSafeInteger(n)&&n>=from&&n<=to))
          return fail('recording timestamp outside the observed interval');
      }
      return consume(after.added.map(a=>replay(a.bytes)));
    }catch{return fail('new replay unreadable, unsupported or over scan budget');}
  };
}
function observe(folder,expected,clock=Date.now){
  assert([0,1].includes(expected));
  return observeNew(folder,1,([setup])=>({...facts(setup,expected),expected}),clock);
}
function describe(evidence){
  const lines=['Replay observation • '+evidence.status+'.'];
  if(evidence.units){
    lines.push(evidence.map+' • assignments at setup only. Check actual orders and shots separately.');
    for(const u of evidence.units.slice(0,6)){
      lines.push('  '+(u.human?'Player':'AI')+' '+u.faction+' '+u.id+' × '+u.initial+' • '+u.drill+' • Can Skirmish '+u.canSkirmish);
    }
    if(evidence.units.length>6)lines.push('  Full roster in local run history.');
  }
  return lines.join('\n');
}
module.exports={observe,describe,observeNew};
