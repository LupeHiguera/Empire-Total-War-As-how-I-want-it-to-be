'use strict';
// The shared owner lock serializes writers. Immutable records survive a launcher exit.
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {assess,restored}=require('./policy.cjs');
const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
const idFor=({name,requested,attempt})=>hash([name,requested,attempt]);
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const iso=value=>typeof value==='string'&&new Date(value).toISOString()===value;
const outcomes=['success','crash','stall','interrupted','failed'];
const folder=desk=>path.join(desk.guard.folder,'history');

function append(desk,kind,entry){
  const file=path.join(folder(desk),'trial-'+entry.id+'-'+kind+'.json');
  // Even a torn file is evidence. Never replace, truncate or remove an earlier record.
  fs.writeFileSync(file,JSON.stringify({...entry,checksum:hash(entry)})+'\n',{flag:'wx',flush:true});
}

function inspect(desk){
  const dir=folder(desk),runs=[],starts=new Map(),ends=new Map();
  for(const file of fs.readdirSync(dir)){
    const trial=/^trial-([0-9a-f]{64})-(start|finish)\.json$/.exec(file);
    assert(trial||!/^trial-/i.test(file),'Unexpected trial file');
    if(!file.endsWith('.json'))continue;
    const key=path.join(dir,file);
    assert(fs.lstatSync(key).isFile());
    const data=JSON.parse(fs.readFileSync(key,'utf8'));
    if(!trial){
      assert(data.unattended===undefined||data.unattended===false,'Unpaired unattended run');
      if(data.event==='run')runs.push(data);
      else assert(data.event==='checks'||/-(cancel|done)-/.test(file),'Unknown history event');
      continue;
    }
    const {checksum,...entry}=data;
    assert(checksum===hash(entry)&&entry.id===trial[1]&&entry.id===idFor(entry),'Inconsistent trial file');
    assert(/^[a-z][a-z0-9-]*$/.test(entry.name)&&[1,2].includes(entry.attempt)&&
      iso(entry.at)&&iso(entry.requested)&&entry.requested<=entry.at&&entry.unattended===true);
    if(trial[2]==='start'){
      assert(entry.event==='attempt'&&digest(entry.before));
      starts.set(entry.id,entry);
    }else{
      assert(entry.event==='run'&&outcomes.includes(entry.result)&&restored(entry));
      ends.set(entry.id,entry);
    }
  }
  for(const [id,end] of ends){
    const start=starts.get(id);
    assert(start&&end.startHash===hash(start)&&end.proof.before===start.before&&end.at>=start.at,
      'Unmatched trial completion');
    runs.push(end);
  }
  let open=null;
  for(const start of starts.values()){
    if(start.attempt===2){
      const prior=ends.get(idFor({...start,attempt:1}));
      assert(prior&&prior.at<start.at&&['crash','stall'].includes(prior.result),'Unexpected retry');
    }
    if(!ends.has(start.id)){
      assert(!open,'Overlapping unfinished trials');
      open=start;
    }
  }
  return {runs,open};
}

function readiness(desk,{now,reading,finishBy},adapters){
  let ledger,queue;
  try{ledger=inspect(desk)}catch{/* Missing, inaccessible or damaged records must block all trials. */}
  try{queue=desk.pending()}catch{/* The policy rejects an unavailable queue. */}
  const history=ledger?.open?null:ledger?.runs;
  const state=assess({now,reading,finishBy,queue,history},adapters);
  if(!history){
    const why=ledger?.open?'unfinished '+ledger.open.name+' attempt requires verified cleanup':
      'attempt history unavailable or corrupt';
    state.blockers=state.blockers.map(b=>b==='run history unavailable or inconsistent'?why:b);
  }
  return state;
}

function verifyOwner(desk,name){
  const owner=desk.guard.owner();
  assert(owner?.pid===process.pid&&owner.token&&owner.name===(name==='regiments'?'reserves':name),
    'Current process must hold the matching reservation');
  assert(desk.guard.active().length===0&&desk.processes().length===0,'Active process or session receipt');
}

// Call after acquiring the reservation and before changing the profile. Empty by default.
function journal(desk,{adapters=new Map(),clock=Date.now}={}){
  function begin({name,requested,before,reading,finishBy}){
    assert(digest(before),'Missing baseline manifest digest');
    verifyOwner(desk,name);
    const now=clock();
    const state=readiness(desk,{now,reading:{...reading,reservationFree:true},finishBy},adapters);
    assert(state.candidate===name&&typeof name==='string','No eligible trial for this request');
    assert(desk.pending().some(q=>q.name===name&&q.requested===requested),'Request changed');
    const attempt=state.rows.find(row=>row.name===name).attempt;
    const id=idFor({name,requested,attempt});
    append(desk,'start',{event:'attempt',unattended:true,id,name,requested,attempt,before,at:new Date(now).toISOString()});
    return id;
  }
  function finish({id,result,proof}){
    const {open}=inspect(desk);
    assert(open&&open.id===id,'No matching unfinished trial');
    verifyOwner(desk,open.name);
    const {name,requested,attempt}=open;
    const run={event:'run',unattended:true,id,name,requested,attempt,result,proof,
      clean:true,at:new Date(clock()).toISOString(),startHash:hash(open)};
    assert(outcomes.includes(result)&&run.at>=open.at,'Unknown outcome or reversed clock');
    assert(restored(run)&&proof.before===open.before,'Cleanup proof missing or mismatched');
    append(desk,'finish',run);
    return run;
  }
  return {begin,finish};
}
module.exports={inspect,readiness,journal};
