'use strict';
// Planning only. No dispatcher, game calls, window handles or synthetic inputs.
const MIN=60_000, GIB=1024**3;
const limits=Object.freeze({idleMs:30*MIN,staleMs:5_000,cleanupMs:15*MIN,
  memoryBytes:4*GIB,diskReserve:10*GIB,busyPercent:35});
const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Phoenix',
  hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const valid=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>valid(n)&&n>0;
const timestamp=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&
  new Date(s).toISOString()===s ? Date.parse(s) : NaN;

function windowAt(now,finishBy) {
  if(!positive(now)||now>8.64e15 || (finishBy!==undefined&&!positive(finishBy)))return null;
  const time=clock.format(now);
  const [h,m,s]=time.split(':').map(Number);
  const left=((h>=22?33:9)-h)*60*MIN-m*MIN-s*1000-now%1000;
  const end=Math.min(now+left,finishBy??Infinity);
  return {time,end,remainingMs:Math.max(0,end-now-limits.cleanupMs)};
}

// Treat the two historical experiments as one project in the rotation.
const project=name=>['reserves','regiments'].includes(name)?'historical':name;
function rotation(queue,history) {
  const seen=new Map(),last=new Map();
  for(const r of history) {
    const k=project(r.name),t=timestamp(r.at);
    seen.set(k,Math.max(t,seen.get(k)||0));
    last.set(r.name,Math.max(t,last.get(r.name)||0));
  }
  return [...queue].sort((a,b)=>
    (seen.get(project(a.name))||0)-(seen.get(project(b.name))||0) ||
    (last.get(a.name)||0)-(last.get(b.name)||0) ||
    timestamp(a.requested)-timestamp(b.requested) || a.name.localeCompare(b.name));
}

// A successful exit code cannot by itself certify an interrupted run.
function restored(r) {
  if(r.clean!==true)return false;
  if(r.unattended===false)return true;
  // Legacy manual records contain no automated outcome or retry information.
  if(r.unattended===undefined)return r.requested===undefined&&r.proof===undefined&&r.result===undefined;
  const p=r.proof;
  return r.unattended===true && typeof p?.before==='string' && /^[0-9a-f]{64}$/.test(p.before) &&
    p.before===p.after && p.packsWithdrawn===true && p.processClosed===true &&
    p.receiptsClear===true && p.originalSavesUntouched===true;
}
function manualOnly(adapter) {
  return !adapter || !['custom','campaign-copy','historical','siege'].includes(adapter.mode) ||
    !['isolated','singlePlayer','autoSetup','autoFinish','watchdog','rollback','quiet','gameOnlyCapture']
      .every(key=>adapter[key]===true) ||
    !positive(adapter.maxMs) || !positive(adapter.captureBudget) ||
    (adapter.mode==='campaign-copy' && adapter.copyVerified!==true);
}
function environment(now,reading,finishBy) {
  const w=windowAt(now,finishBy), blockers=[];
  const test=(ok,why)=>{if(!ok)blockers.push(why)};
  test(w?.remainingMs>0,'outside the work window or cleanup time reserved');
  test(positive(reading.sampledAt)&&valid(now-reading.sampledAt)&&now-reading.sampledAt<=limits.staleMs,
    'fresh idle sample unavailable');
  test(reading.desktop===true,'local unlocked desktop unverified');
  test(valid(reading.idleMs)&&reading.idleMs>=limits.idleMs&&reading.idleMs<2**31,
    '30 minutes of uninterrupted idle time unverified');
  test(reading.profileClear===true,'profile or mod list in use or unavailable');
  test(reading.reservationFree===true,'another launcher or recovery record may be active');
  test(reading.processClear===true,'Empire or DarthMod may be running');
  test(valid(reading.diskBytes)&&reading.diskBytes>=limits.diskReserve,'disk reserve unavailable');
  test(valid(reading.freeBytes)&&reading.freeBytes>=limits.memoryBytes,'memory headroom unavailable');
  test(Number.isFinite(reading.busyPercent)&&reading.busyPercent>=0&&reading.busyPercent<=limits.busyPercent,
    'CPU busy or unavailable');
  return {window:w,blockers};
}

// Adapter metadata is separate from the shared queue. No JSON request can enable a launcher.
function assess({now,reading,queue,history,finishBy}={},adapters=new Map()) {
  reading??={};
  const {window,blockers}=environment(now,reading,finishBy);
  const sane=r=>r&&typeof r.name==='string'&&/^[a-z][a-z0-9-]*$/.test(r.name);
  const requested=r=>positive(timestamp(r.requested))&&timestamp(r.requested)<=now;
  const recorded=r=>sane(r)&&r.event==='run'&&positive(timestamp(r.at))&&timestamp(r.at)<=now&&
    (r.unattended!==true || (requested(r)&&timestamp(r.requested)<=timestamp(r.at)));
  if(!Array.isArray(queue)||!queue.every(r=>sane(r)&&requested(r))||
      new Set(queue.map(r=>r.name)).size!==queue.length){
    blockers.push('queue unavailable or inconsistent');
    queue=[];
  }
  if(!Array.isArray(history)||!history.every(recorded)){
    blockers.push('run history unavailable or inconsistent');
    history=[];
  }
  if(history.some(r=>!restored(r)))blockers.push('unverified cleanup in run history');
  if(!queue.length)blockers.push('no queued requests');
  const rows=rotation(queue,history).map(({name,requested})=>{
    const adapter=adapters.get(name),reasons=[];
    if(manualOnly(adapter))reasons.push('manual only');
    else {
      if(!(adapter.maxMs<=window?.remainingMs))reasons.push('too little time before cleanup');
      if(!(reading.diskBytes-limits.diskReserve>=adapter.captureBudget))reasons.push('capture budget unavailable');
    }
    const runs=history.filter(r=>r.unattended===true&&r.name===name&&r.requested===requested);
    if(runs.length>1)reasons.push('retry already used');
    if(runs.length===1){
      const prior=runs[0];
      if(!['crash','stall'].includes(prior.result))reasons.push('attempt complete or outcome uncertain');
      if(!restored(prior)||!(timestamp(prior.at)<reading.sampledAt))reasons.push('fresh checks after cleanup required');
    }
    return {name,attempt:runs.length+1,reasons};
  });
  if(rows.length&&rows.every(r=>r.reasons.length))blockers.push('no ready automated scenario');
  const candidate=blockers.length?null:rows.find(r=>!r.reasons.length).name;
  return {window,blockers,rows,candidate};
}

// A future runner must check its own lock and observe input before every action.
// A single change, including an unexplained synthetic event, ends control for this run.
function watch(previous,sample) {
  const {now,sampledAt,end,ownsLock,ownsWindow,desktop,inputUnchanged,watchdogHealthy}=sample??{};
  if(previous==='stop'||!positive(now)||!positive(end)||now>=end||ownsLock!==true||
     watchdogHealthy!==true)return 'stop';
  if(previous!=='active'||!positive(sampledAt)||!valid(now-sampledAt)||now-sampledAt>250||
     ownsWindow!==true||desktop!==true||inputUnchanged!==true)return 'passive-only';
  return 'active';
}
module.exports={limits,windowAt,rotation,restored,assess,watch};
