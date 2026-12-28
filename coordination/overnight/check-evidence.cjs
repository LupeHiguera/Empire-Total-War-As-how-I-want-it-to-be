'use strict';
// Full rehearsal using a new private tree, synthetic replay, fake process list
// and simulated timestamps. Never resolve a real profile or start a program.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {coordinator}=require('../lock.cjs');
const {watch,restored}=require('./policy.cjs');
const {journal,inspect,readiness}=require('./attempts.cjs');
const {measure,verify,fileInfo}=require('./evidence.cjs');
const {fixture,defaults}=require('../../research/replays/fixture.cjs');
const {observe}=require('../../research/replays/session.cjs');
const parent=fs.realpathSync(os.tmpdir());
const dir=fs.mkdtempSync(path.join(parent,'empire-rehearsal-'));
const child=name=>{
  const folder=path.join(dir,name);
  fs.mkdirSync(folder,{recursive:true});
  return folder;
};
let release;
try{
  const profile=child('profile'),scripts=child('profile/scripts'),saves=child('profile/save_games');
  const replays=child('profile/replays'),data=child('data'),linked=child('linked');
  const prefs=path.join(scripts,'preferences.empire_script.txt'),modlist=path.join(scripts,'user.empire_script.txt');
  const original=path.join(saves,'PRIVATE_TEST.empire_save'),pack=path.join(data,'Compare.pack');
  const extra=path.join(data,'other.pack'),receipt=path.join(child('linked/local/naval'),'trial-active.json');
  const recording=path.join(replays,'PRIVATE_TEST.empire_replay');
  const write=(f,b)=>fs.writeFileSync(f,b,{flag:'wx'});
  write(prefs,'original');write(original,Buffer.alloc(270000,9));
  write(path.join(scripts,'other.txt'),'another setting');
  write(path.join(data,'base.pack'),'dummy content');
  const guard=coordinator([dir,linked]),other=coordinator([dir,linked]);
  child('local/coordination/history');
  let running=false,now=Date.parse('2026-12-28T08:00:00.000Z');
  const request={name:'firing',requested:new Date(now-10000).toISOString()};
  const desk={guard,pending:()=>[request],processes:()=>running?['Empire']:[]};
  const plan={profile,data,temporary:['compare.pack'],name:'firing'};
  assert.throws(()=>measure(desk,plan),/reservation/);
  release=guard.claim('firing',false,dir);
  assert.throws(()=>other.claim('models',false,linked),/reserved/);
  const baseline=measure(desk,plan);
  assert.equal(baseline.saves,1);assert.equal(baseline.scripts,2);assert.equal(baseline.packs,1);
  assert.equal(baseline.bytes,270023);
  assert.throws(()=>measure(desk,{...plan,temporary:['../unsafe.pack']}),/pack list/);
  assert.throws(()=>measure(desk,{...plan,temporary:['trial.pack','TRIAL.PACK']}),/Duplicate/);
  assert.throws(()=>measure(desk,{...plan,temporary:['base.pack']}),/pack is present/);
  assert.throws(()=>measure(desk,plan,{maxBytes:270022}),/budget/);
  assert.throws(()=>measure(desk,{...plan,data:profile}),/Distinct/);
  assert.throws(()=>measure({...desk,processes:()=>null},plan),/process/);
  const link=path.join(saves,'second.empire_save');
  assert.throws(()=>fileInfo({isFile:()=>true,isSymbolicLink:()=>true,nlink:1n}),/link/);
  assert.throws(()=>fileInfo({isFile:()=>true,isSymbolicLink:()=>false,nlink:2n}),/link/);
  try{
    fs.linkSync(prefs,link);
    assert.throws(()=>measure(desk,plan),/link/);
    fs.unlinkSync(link);
  }catch(e){
    if(e.syscall!=='link'||!['EPERM','ENOSYS','EOPNOTSUPP'].includes(e.code))throw e;
    console.log('Filesystem link creation unavailable. Used simulated link counts.');
  }
  const childDir=child('profile/save_games/unexpected');
  assert.throws(()=>measure(desk,plan),/file or link/);
  fs.rmdirSync(childDir);
  assert.deepEqual(measure(desk,plan),baseline);
  const adapter={mode:'custom',isolated:true,singlePlayer:true,autoSetup:true,autoFinish:true,
    watchdog:true,rollback:true,quiet:true,gameOnlyCapture:true,maxMs:60000,captureBudget:1024**2};
  const adapters=new Map([['firing',adapter]]);
  const reading=()=>({sampledAt:now-1,desktop:true,idleMs:35*60000,profileClear:true,
    reservationFree:true,processClear:true,diskBytes:20*1024**3,freeBytes:6*1024**3,busyPercent:10});
  const ledger=journal(desk,{adapters,clock:()=>now});
  const state=()=>readiness(desk,{now,reading:reading()},adapters);
  const before=baseline.manifest;
  const entered=()=>ledger.begin({...request,before,reading:reading()});
  assert.throws(()=>journal(desk,{clock:()=>now}).begin({...request,before,reading:reading()}),/eligible/);
  const id=entered();
  assert.equal(inspect(desk).open.id,id);
  assert.equal(state().candidate,null);
  let clock=Date.now()-2000;
  const evidence=observe(replays,1,()=>clock);
  write(receipt,'{}');write(pack,'trial');write(modlist,'temporary list');
  fs.writeFileSync(prefs,'temporary');
  running=true;
  const prove=()=>verify(desk,plan,inspect(desk).open.before);
  assert.throws(prove,/receipt/);
  fs.unlinkSync(receipt);
  assert.throws(prove,/process/);
  const commands=[];
  let mode='active';
  const end=now+adapter.maxMs;
  const step=(label,p={})=>{
    now+=100;
    mode=watch(mode,{now,sampledAt:now,end,ownsLock:guard.owner()?.name==='firing',
      ownsWindow:true,desktop:true,inputUnchanged:true,watchdogHealthy:true,...p});
    if(mode==='active')commands.push(label);
    return mode;
  };
  assert.equal(step('synthetic setup'),'active');
  assert.equal(step('synthetic cue'),'active');
  assert.equal(step('would take focus',{inputUnchanged:false}),'passive-only');
  assert.equal(step('late command'),'passive-only');
  assert.deepEqual(commands,['synthetic setup','synthetic cue']);
  const sides=structuredClone(defaults);
  sides[0].units[0].flag=1;
  write(recording,fixture({sides}).bytes);
  clock=Date.now()+2000;
  const result=evidence();
  assert.equal(result.status,'saved flag and rank fire assignment match');
  assert.equal(step('window gone',{ownsWindow:false}),'passive-only');
  assert.equal(step('expired watchdog',{watchdogHealthy:false}),'stop');
  assert.equal(step('attempt to resume'),'stop');
  running=false;
  assert.throws(prove,/mod list/);
  fs.unlinkSync(modlist);
  assert.throws(prove,/pack is present/);
  fs.unlinkSync(pack);
  assert.throws(prove,/manifest/);
  fs.writeFileSync(prefs,'original');
  write(extra,'unexpected');
  assert.throws(prove,/manifest/);
  fs.unlinkSync(extra);
  assert.throws(()=>verify(desk,{...plan,temporary:[]},before),/manifest/);
  const previous=guard.owner().token;
  release();release=undefined;
  assert.throws(prove,/reservation/);
  release=guard.claim('firing',false,dir);
  assert.notEqual(previous,guard.owner().token);
  assert.equal(state().candidate,null);
  const proof=prove();
  assert.equal(proof.scope.saves,1);
  assert.equal(proof.after,baseline.manifest);
  const run=journal(desk,{adapters,clock:()=>now}).finish({id,result:'interrupted',proof});
  assert(restored(run));
  assert.equal(inspect(desk).open,null);
  assert.equal(state().candidate,null);
  assert.equal(fs.readFileSync(prefs,'utf8'),'original');
  assert(fs.existsSync(recording));
  assert(!JSON.stringify([run,proof,result]).includes('PRIVATE_TEST'));
  assert(!JSON.stringify([run,proof,result]).includes(dir));
  // Deliberately alter the disposable fake save at the end. Even a replacement
  // with identical bytes must not produce proof for the previous baseline.
  const moved=path.join(dir,'aside');
  fs.renameSync(original,moved);
  assert.throws(()=>verify(desk,plan,before),/manifest/);
  write(original,fs.readFileSync(moved));
  assert.throws(()=>verify(desk,plan,before),/manifest/);
  fs.writeFileSync(original,Buffer.alloc(270000,8));
  assert.throws(()=>verify(desk,plan,before),/manifest/);
  console.log('Isolated rehearsal passed • real shared lock, simulated process and return, input cutoff, new replay, lost owner and journal recovery.');
  console.log('Cleanup proof rejected leftover packs, active list, wrong preferences, links, exhausted budget and missing, replaced or edited fake saves.');
}finally{
  release?.();
  assert.equal(path.dirname(fs.realpathSync(dir)),parent);
  assert(/^empire-rehearsal-[a-z0-9]{6}$/i.test(path.basename(dir)));
  fs.rmSync(dir,{recursive:true});
}
