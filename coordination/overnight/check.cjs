'use strict';
// Synthetic fixtures only. No desktop probe, game process or writable profile.
const assert=require('node:assert/strict');
const {assess,limits,windowAt,watch}=require('./policy.cjs');
const {summary,cpuBusy}=require('./status.cjs');
const minute=60_000, now=Date.parse('2026-12-28T08:00:00Z'); // 01:00 Phoenix
const at=ms=>new Date(ms).toISOString();
const reading={sampledAt:now-100,desktop:true,idleMs:30*minute,profileClear:true,
  reservationFree:true,processClear:true,diskBytes:limits.diskReserve+1_000_000,
  freeBytes:limits.memoryBytes,busyPercent:35};
const queue=['models','naval','regiments','reserves','firing'].map((name,i)=>({
  name,requested:at(now-(70-i)*minute)}));
const input={now,reading,queue,history:[]};
const adapter={mode:'custom',isolated:true,singlePlayer:true,autoSetup:true,autoFinish:true,
  watchdog:true,rollback:true,quiet:true,gameOnlyCapture:true,maxMs:45*minute,captureBudget:1_000_000};
const fixtures=new Map(queue.map(q=>[q.name,adapter]));
const choose=(patch={},adapters=fixtures)=>assess({...input,...patch},adapters).candidate;
const attempt=(patch={})=>choose({reading:{...reading,...patch}});
let checks=0;
function equal(actual,expected){assert.deepStrictEqual(actual,expected);checks++}

// Before 22:00 there is no launch window. Midnight keeps the previous night's deadline.
equal(windowAt(Date.parse('2026-06-24T04:59:59.999Z')).remainingMs,0);
equal(windowAt(Date.parse('2026-06-24T05:00:00Z')).remainingMs,645*minute);
equal(windowAt(Date.parse('2026-06-24T07:00:00Z')).remainingMs,525*minute);
equal(windowAt(Date.parse('2026-06-24T15:45:00Z')).remainingMs,0);
equal(windowAt(Date.parse('2026-06-24T16:00:00Z')).remainingMs,0);
equal(choose({finishBy:now+60*minute-1}),null);
equal(choose({finishBy:now+60*minute}),'models');
equal(choose({finishBy:NaN}),null);
equal(choose(),'models');
equal(assess(input).candidate,null);
equal(assess(input).rows.every(row=>row.reasons.includes('manual only')),true);
equal(assess({...input,queue:[{...queue[0],...adapter,command:'anything',unattended:true}]}).candidate,null);
equal(choose({queue:[queue[0],queue[0]]}),null);
equal(choose({queue:[{name:'models',requested:'bad'}]}),null);
equal(choose({history:null}),null);
equal(choose({queue:null}),null);
equal(choose({reading:null}),null);
equal(assess().candidate,null);
equal(choose({history:[{}]}),null);
equal(choose({queue:[{name:'../other',requested:queue[0].requested}]}),null);
equal(choose({queue:[{name:'models',requested:at(now+1)}]}),null);
for(const key of Object.keys(reading))equal(attempt({[key]:undefined}),null);
for(const patch of [{desktop:false},{sampledAt:now+1},{sampledAt:now-5001},{idleMs:30*minute-1},
  {idleMs:2**32-1},{profileClear:false},{reservationFree:false},{processClear:false},
  {diskBytes:reading.diskBytes-1},{freeBytes:reading.freeBytes-1},{busyPercent:35.1},{busyPercent:-1}]){
  equal(attempt(patch),null);
}
for(const key of Object.keys(adapter)){
  equal(choose({},new Map([['models',{...adapter,[key]:undefined}]])),null);
}
for(const mode of ['custom','siege','historical','campaign-copy']){
  equal(choose({},new Map([['models',{...adapter,mode,copyVerified:true}]])),'models');
}
for(const mode of ['campaign-copy','campaign','multiplayer','unknown']){
  equal(choose({},new Map([['models',{...adapter,mode}]])),null);
}
const run=(name,ago)=>({name,at:at(now-ago*minute),event:'run',clean:true});
const history=[run('regiments',35),run('models',20),run('naval',10)];
equal(choose({history}),'firing');
equal(choose({history:[...history,run('firing',2)]}),'reserves');
equal(choose({queue:queue.slice().reverse()}),'models');
equal(choose({history:[{...history[0],clean:false}]}),null);
equal(choose({},new Map([['naval',adapter]])),'naval');
const proof={before:'1'.repeat(64),after:'1'.repeat(64),packsWithdrawn:true,processClosed:true,
  receiptsClear:true,originalSavesUntouched:true};
const crash={...run('models',2),requested:queue[0].requested,unattended:true,result:'crash',proof};
const retry=(...runs)=>choose({queue:[queue[0]],history:runs});
equal(retry(crash),'models');
equal(retry({...crash,result:'stall'}),'models');
equal(retry(crash,{...crash,at:at(now-1000)}),null);
equal(retry({...crash,at:at(now)}),null);
equal(retry({...crash,at:at(now-90*minute)}),null);
equal(retry({...crash,result:'success'}),null);
equal(retry({...crash,result:'interrupted'}),null);
equal(retry({...crash,proof:{...proof,after:'0'.repeat(64)}}),null);
equal(retry({...crash,clean:false}),null);
equal(retry({...crash,unattended:undefined}),null);
for(const key of Object.keys(proof))equal(retry({...crash,proof:{...proof,[key]:undefined}}),null);

const tick={now,sampledAt:now,end:now+minute,ownsLock:true,ownsWindow:true,desktop:true,
  inputUnchanged:true,watchdogHealthy:true};
equal(watch('active',tick),'active');
equal(watch('active',null),'stop');
for(const key of Object.keys(tick))equal(watch('active',{...tick,[key]:null})==='active',false);
for(const patch of [{inputUnchanged:false},{ownsWindow:false},{desktop:false},{sampledAt:now-251}]){
  const next=watch('active',{...tick,...patch});
  equal(next,'passive-only');
  equal(watch(next,tick),'passive-only');
}
for(const patch of [{end:now},{ownsLock:false},{watchdogHealthy:false}]){
  equal(watch('active',{...tick,...patch}),'stop');
  equal(watch('stop',tick),'stop');
}
const cpu=(idle,user)=>[{times:{idle,user,sys:0,irq:0,nice:0}}];
equal(cpuBusy(cpu(0,0),cpu(750,250)),25);
equal(cpuBusy(cpu(0,0),cpu(70,30)),null);
equal(cpuBusy(cpu(0,5),cpu(500,2)),null);
equal(cpuBusy([],[]),null);
equal(summary({...assess(input),metrics:{idleMinutes:null}}).startsWith('Offline only'),true);
console.log(checks+' assertions passed for idle, time, resources, manual gates, rotation, cleanup, retry and user return.');
