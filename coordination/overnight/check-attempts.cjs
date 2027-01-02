'use strict';
// The child writes only to a new disposable folder. It never receives a path from the caller.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const {inspect,readiness,journal}=require('./attempts.cjs');
const tmp=fs.realpathSync(os.tmpdir());
const initial=Date.parse('2026-12-28T08:00:00.000Z');
const first={name:'firing',requested:new Date(initial-10000).toISOString()};
const second={name:'naval',requested:new Date(initial-5000).toISOString()};
const before='1'.repeat(64),proof={before,after:before,packsWithdrawn:true,processClosed:true,
  receiptsClear:true,originalSavesUntouched:true};
const adapter={mode:'custom',isolated:true,singlePlayer:true,autoSetup:true,autoFinish:true,
  watchdog:true,rollback:true,quiet:true,gameOnlyCapture:true,maxMs:20*60000,captureBudget:1024**3};
const adapters=new Map([['firing',adapter],['naval',adapter]]);
const reading={sampledAt:initial-1,desktop:true,idleMs:35*60000,profileClear:true,
  reservationFree:true,processClear:true,diskBytes:20*1024**3,freeBytes:6*1024**3,busyPercent:20};
function fixture(folder){
  const queue=[first,second],owner={name:'firing',pid:process.pid,token:'fixture'};
  const guard={folder,owner:()=>owner,active:()=>[]};
  return {guard,pending:()=>queue,processes:()=>[]};
}
if(process.argv[2]==='--simulate-crash'){
  const dir=fs.mkdtempSync(path.join(tmp,'empire-trial-'));
  fs.writeSync(1,dir);
  fs.mkdirSync(path.join(dir,'history'));
  const desk=fixture(dir);
  journal(desk,{adapters,clock:()=>initial}).begin({...first,before,reading});
  process.exit(23); // End the process before recording any result.
}
const child=spawnSync(process.execPath,[__filename,'--simulate-crash'],
  {encoding:'utf8',windowsHide:true,timeout:10000});
assert(child.stdout,child.stderr);
const root=fs.realpathSync(child.stdout);
assert.equal(path.dirname(root),tmp);
assert.match(path.basename(root),/^empire-trial-[a-zA-Z0-9]+$/);
try{
  assert.equal(child.status,23,child.stderr);
  const desk=fixture(root);
  let now=initial+500;
  const reopen=()=>journal(desk,{adapters,clock:()=>now});
  const ready=(changes={},d=desk)=>readiness(d,{now,reading:{...reading,sampledAt:now-1,...changes}},adapters);
  const {open}=inspect(desk);
  assert.equal(open.attempt,1);
  assert.equal(ready().candidate,null);
  assert.match(ready().blockers.join(' '),/unfinished firing/);
  assert.throws(()=>reopen().begin({...first,before,reading}),/eligible/);
  const outcome={id:open.id,result:'crash',proof};
  assert.throws(()=>reopen().finish({...outcome,id:'other'}),/matching/);
  for(const partial of [{before:'2'.repeat(64),after:'2'.repeat(64)},{after:'3'.repeat(64)},
    {packsWithdrawn:false},{processClosed:false},{receiptsClear:false},{originalSavesUntouched:false}]){
    assert.throws(()=>reopen().finish({...outcome,proof:{...proof,...partial}}),/Cleanup proof/);
    assert.equal(ready().candidate,null);
  }
  desk.processes=()=>['Empire'];
  assert.throws(()=>reopen().finish(outcome),/Active process/);
  desk.processes=()=>[];
  desk.guard.active=()=>['receipt'];
  assert.throws(()=>reopen().finish(outcome),/session receipt/);
  desk.guard.active=()=>[];
  desk.guard.owner().pid++;
  assert.throws(()=>reopen().finish(outcome),/reservation/);
  desk.guard.owner().pid--;
  reopen().finish(outcome);
  assert.throws(()=>reopen().finish(outcome),/matching/);
  assert.equal(ready().candidate,'naval'); // Rotate before the retry.
  const dir=path.join(root,'history');
  const add=(name,data)=>fs.writeFileSync(path.join(dir,name),JSON.stringify(data),{flag:'wx'});
  add('legacy.json',{name:'naval',event:'run',clean:true,at:new Date(now+1).toISOString()});
  add('check.json',{event:'checks'});
  add('archived-done-request.json',second);
  now+=50;
  assert.equal(ready({sampledAt:initial+500}).candidate,'naval'); // Stale retry proof.
  assert.equal(ready().candidate,'firing');
  for(const key of ['freeBytes','diskBytes','busyPercent','desktop','idleMs','profileClear','processClear']){
    const unknown={...reading,sampledAt:now-1,[key]:null};
    assert.equal(ready(unknown).candidate,null);
    assert.throws(()=>reopen().begin({...first,before,reading:unknown}),/eligible/);
  }
  const fresh={...reading,sampledAt:now-1};
  assert.throws(()=>journal(desk,{clock:()=>now}).begin({...first,before,reading:fresh}),/eligible/);
  const id=reopen().begin({...first,before,reading:fresh});
  assert.equal(inspect(desk).open.attempt,2);
  assert.equal(ready().candidate,null);
  now+=200;
  reopen().finish({id,result:'stall',proof});
  now+=200;
  assert.equal(inspect(desk).runs.length,3);
  assert.equal(ready().candidate,'naval');
  assert.throws(()=>reopen().begin({...first,before,reading:{...reading,sampledAt:now-1}}),/eligible/);
  assert.match(ready().rows.find(r=>r.name==='firing').reasons.join(' '),/retry already used/);

  const start='trial-'+open.id+'-start.json',end='trial-'+open.id+'-finish.json';
  const good=file=>fs.readFileSync(path.join(dir,file),'utf8');
  const damaged=[
    {[start]:'{'}, {[start]:good(start),[end]:''}, {[end]:good(end)},
    {[start]:good(start).replace('firing','naval')},
    {[start]:good(start),[end]:good(end).replace('crash','success')},
    {'trial-partial.tmp':'{}'}, {'standalone.json':good(end)},
    {'unclean.json':JSON.stringify({event:'run',name:'naval',at:new Date(initial).toISOString(),clean:false})}
  ];
  for(const [index,files] of damaged.entries()){
    const local=path.join(root,'damaged-'+index),h=path.join(local,'history');
    fs.mkdirSync(h,{recursive:true});
    for(const [file,data] of Object.entries(files))fs.writeFileSync(path.join(h,file),data);
    const blocked=ready({},fixture(local));
    assert.equal(blocked.candidate,null);
    assert.match(blocked.blockers.join(' '),/corrupt|unverified cleanup/);
  }
  assert.equal(ready({},fixture(path.join(root,'missing'))).candidate,null);
  console.log('Disposable child crash, restart, cleanup proof, legacy rotation, resource gaps, single retry and damaged records passed.');
}finally{
  assert.equal(fs.realpathSync(root),root);
  fs.rmSync(root,{recursive:true,force:true});
}
