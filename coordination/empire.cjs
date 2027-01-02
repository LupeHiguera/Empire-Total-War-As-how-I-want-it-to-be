'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {spawnSync,execFileSync}=require('node:child_process');
const {createHash,randomUUID}=require('node:crypto');
const {worktrees,coordinator}=require('./lock.cjs');
const roots=worktrees(), main=roots[0], guard=coordinator(roots);
const queue=path.join(guard.folder,'requests'), history=path.join(guard.folder,'history');
const modelRoots=roots.filter(r=>fs.existsSync(path.join(r,'display/uppland.cjs')));
const scripts=path.join(process.env.APPDATA||'.','The Creative Assembly','Empire','scripts');
const script=path.join(scripts,'user.empire_script.txt');
const prefs=path.join(scripts,'preferences.empire_script.txt');
const digest=b=>createHash('sha256').update(b).digest('hex');
const stamp=f=>fs.existsSync(f)?digest(fs.readFileSync(f)):null;
const read=f=>fs.readFileSync(f,'utf8');
const jobs={
  display:['Check menu margins during another borderless battle','display/play.cjs','play'],
  firing:['Late, Österbottens vs Bavarian line, check drill and movement','research/firing/session.cjs','volley-custom'],
  animation:['Compare isolated casualty Control and Trial separately after baseline'],
  movement:['Isolate Österbottens charge, reforming and melee transitions'],
  models:['Uppland cards, uniforms and officers','display/uppland.cjs','play'],
  naval:['Swedish ship appearance and gun positions','research/naval/sea-trial.cjs','run'],
  sound:['Verify event triggers, morale detection and voice levels'],
  regiments:['Verify 26 units and halt / release in r12','research/reserves/session.cjs','trial','regiments'],
  reserves:['Compare reserve placements using r12','research/reserves/session.cjs','trial','baseline']
};
function job(name){
  assert(Object.hasOwn(jobs,name),'Choose '+Object.keys(jobs).join(', '));
  return path.join(queue,name+'.json');
}
function write(file,data) {
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
}
function record(data){
  write(path.join(history,Date.now()+'-'+randomUUID()+'.json'),{at:new Date().toISOString(),...data});
}
function request(name,note=''){
  const file=job(name);
  try { write(file,{name,requested:new Date().toISOString(),note:note.replace(/[\x00-\x1f]/g,' ').slice(0,320)}); }
  catch(e){ if(e.code!=='EEXIST')throw e; return false; }
  return true;
}
function pending(){
  return Object.keys(jobs).filter(n=>fs.existsSync(job(n))).map(n=>{
    const r=JSON.parse(read(job(n)));
    assert(r.name===n && typeof r.requested==='string' && typeof r.note==='string');
    return r;
  }).sort((a,b)=>a.requested.localeCompare(b.requested));
}
function archive(name,reason){
  assert(['done','cancel'].includes(reason));
  const file=job(name);
  fs.mkdirSync(history,{recursive:true});
  fs.renameSync(file,path.join(history,Date.now()+'-'+name+'-'+reason+'-'+randomUUID()+'.json'));
}
function annotate(name,text){
  const file=job(name), temp=path.join(queue,randomUUID()+'.tmp');
  const row=JSON.parse(read(file));
  assert(row.name===name && typeof row.note==='string' && text.trim(),'Invalid request update.');
  const note=text.replace(/[\x00-\x1f]/g,' ').slice(0,320);
  if(row.note===note)return;
  write(temp,{...row,note,prior:[...(row.prior||[]),{at:new Date().toISOString(),note:row.note}]});
  fs.renameSync(temp,file);
}
function displayEvidence(text){
  let released=false, covered=false, confined=false, recovered=false, resized=false, stopped=false, fitted=false;
  for(const line of text.split(/\r?\n/)){
    if(line.includes('Menu margins released') && covered){released=true;covered=false;}
    if(line.includes('Menu margins covered')){
      if(released && fitted)recovered=true;
      covered=true;
    }
    if(line.includes('fitted=')){
      fitted=line.includes('fitted=True');
      if(released && line.includes('cursorBounds=0,0 3840x2160'))confined=true;
      if(line.includes('4388x2468'))resized=true;
    }
    if(/Stopping|Leaving its window alone|Window check stopped/.test(line))stopped=true;
  }
  return {covered,released,confined,resized,fitted,recovered,stopped};
}
function displayReport(print=true){
  const logs=[];
  for(const root of roots)for(const dir of ['display','display-uppland']){
    const local=path.join(root,'local',dir),log=path.join(local,'borderless.log');
    if(!fs.existsSync(log))continue;
    const text=read(log),e=displayEvidence(text);
    const stats=require('../display/resources.cjs').resources(text);
    const active=fs.existsSync(path.join(local,'active.json'));
    const evidence=e.stopped?'helper stopped':e.recovered?'menu frame returned, scene unverified by log alone':
      e.confined?'waiting for menu return':e.released?'frame released, battle not confirmed':
      e.covered?'menu frame detected':'no frame detection yet';
    if(print)console.log('  '+dir+' / '+(active?'active':'last run')+' / '+evidence);
    logs.push({dir,active,evidence,stats,updated:fs.statSync(log).mtime.toISOString(),...e});
  }
  return logs;
}
function processes(){
  const list=execFileSync('tasklist.exe',['/FO','CSV','/NH'],{encoding:'utf8',windowsHide:true,stdio:'pipe',timeout:10000});
  assert(/^"[^"]+","\d+"/m.test(list),'Cannot verify Windows processes');
  return [...list.matchAll(/^"(Empire|DME Platinum|DME_launcher)\.exe","(\d+)"/gim)].map(m=>m[1]);
}
function status(){
  const sessions=guard.active(),owner=guard.owner();
  console.log('EMPIRE  /  SHARED TEST DESK');
  console.log('Profile    '+(sessions.map(s=>s.name).join(', ')||owner?.name||(fs.existsSync(script)?'external mod list':'no staged test')));
  try {console.log('Running    '+(processes().join(', ')||'no game or DME launcher'));}
  catch{console.log('Running    process check unavailable, launch requires a fresh check');}
  displayReport();
  const overnight=require('./overnight/status.cjs');
  console.log(overnight.summary(overnight.snapshot()));
  console.log('\nRequests   No automatic launches');
  const rows=pending();
  if(!rows.length)console.log('  No open requests');
  for(const row of rows)console.log('  '+row.name.padEnd(12)+(row.note||jobs[row.name][0]));
  const last=path.join(guard.folder,'checks.json');
  if(fs.existsSync(last)){
    const report=JSON.parse(read(last));
    if(report.kits){
      console.log('\nKit comparisons at last check');
      for(const line of require('./receipts.cjs').lines(report.kits))console.log('  '+line);
    }
    console.log('\nLast offline checks   '+report.at);
    for(const t of report.results)console.log('  '+t.status+'  '+t.name);
  }
}
function run(root,args,timeout=120000){
  return spawnSync(process.execPath,args,{cwd:root,encoding:'utf8',windowsHide:true,timeout,maxBuffer:2**20});
}
function checks(){
  // Run tests one at a time, at below-normal priority where the OS permits.
  const os=require('node:os');
  try {os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL);} catch {}
  const started=Date.now();
  const snapshot=()=>[stamp(prefs),stamp(script)];
  const before=snapshot();
  const tests=[
    ['Shared lock and queue',main,'coordination/check.cjs'],
    ['Overnight safety and rotation',main,'coordination/overnight/check.cjs'],
    ['Interrupted overnight recovery',main,'coordination/overnight/check-attempts.cjs'],
    ['Isolated session and cleanup evidence',main,'coordination/overnight/check-evidence.cjs'],
    ['Replay reader and controlled comparisons',main,'research/replays/check.cjs'],
    ['Saved setup inventory',main,'research/replays/catalog.cjs'],
    ['Paired Swedish firing and recovery',main,'research/paired/check.cjs'],
    ['Display and transitions',main,'display/play.cjs','check'],
    ['Process and frame timing analysis',main,'display/resources.cjs','check'],
    ['Profile rollback and packs',main,'check.cjs'],
    ['Infantry movement and national firing trials',main,'research/responsiveness/check.cjs'],
    ['Formation width and firing waits',main,'research/responsiveness/check-formation.cjs'],
    ['Threat-aware infantry decisions',main,'research/doctrine/check.cjs'],
    ['Two infantry lines against cavalry',main,'research/firing/support/check.cjs'],
    ['Animation transitions',main,'research/animation/check.cjs'],
    ['Private movement, shot and reload settings',main,'research/animation/check-transition.cjs'],
    ['Swedish movement cards and guard poses',main,'research/movement/check.cjs'],
    ['Musket sound cues and motion timing',main,'research/animation/check-cues.cjs'],
    ['Bayonet thrust and coat clearance',main,'research/melee/thrust/check.cjs'],
    ['Footfalls and high attack timing',main,'research/melee/footwork/check.cjs'],
    ['Grenadier crossbelt fitting',main,'research/melee/belts/check.cjs'],
    ['Standing reload cards and sound comparison',main,'research/reload/check.cjs'],
    ['Kneeling reload joins and Swedish command roles',main,'research/company/check.cjs'],
    ['Morale, cavalry contact and recovery',main,'research/morale/check.cjs'],
    ['Local frame review for ranks and decks',main,'research/contact/check.cjs'],
    ['Movement, firing and animation pack conflicts',main,'research/responsiveness/compatibility.cjs'],
    ['FireLab simulated launches',main,'research/firing/check-range.cjs'],
    ['Firing policy examples',main,'research/firing/engine/check.cjs'],
    ['Reserves and replay analysis',main,'research/reserves/check.cjs'],
    ['Nordstjernan model',main,'research/naval/check-nord.cjs'],
    ['Broadside ranges and hull clearance',main,'research/broadside/check.cjs'],
    ['Naval recoil and interior clearance',main,'research/broadside/recoil/check.cjs'],
    ['Naval launch and rollback simulation',main,'research/naval/check-trial.cjs'],
    ['Sound cue integrity',main,'coordination/check-audio.cjs'],
    ['Uppland grenadier stockings',main,'research/showcase/grenadiers/check-stockings.cjs'],
    ['Uppland regiment and exhibition',main,'research/showcase/verify-exhibition.cjs'],
    ['Grenadier orders and Swedish replies',main,'research/showcase/orders/check.cjs'],
    ['Uppland coat visibility and seam controls',main,'research/showcase/grenadiers/sight/check.cjs']
  ];
  const models=modelRoots.length===1?modelRoots[0]:null;
  tests.push(['Uppland display helper',models,'display/uppland.cjs','check'],
    ['Uppland menu, names and portraits',models,'models/euro_line_infantry_sweden/check-menu.cjs'],
    ['Uppland localization conflicts',models,'models/euro_line_infantry_sweden/check-card-names.cjs']);
  // Checks can rebuild individual comparison packs. Read only their final lists.
  tests.push(['Closed display kit receipts',main,'coordination/check-receipts.cjs'],
    ['Battle evidence and first-cycle review',main,'coordination/evidence/check.cjs']);
  const results=[];
  let kits,queue;
  for(const [name,root,...args] of tests){
    const begin=Date.now();
    const absent=!root || !fs.existsSync(path.join(root,args[0])) ||
      (args[0]==='research/showcase/verify-exhibition.cjs'&&
        !['local/showcase/index.html','local/coordination/showcase/manifest.json'].every(k=>fs.existsSync(path.join(root,k)))) ||
      (args[0]==='research/replays/catalog.cjs'&&!process.env.APPDATA) ||
      (args[0]==='coordination/check-audio.cjs' && !fs.existsSync(path.join(root,'Sound/Brothers')));
    const r=absent?null:run(root,args);
    let status=!r?'SKIP':r.status===0?'PASS':'FAIL';
    let detail=!r?'Missing project or local inputs, or multiple model worktrees.':
      [r.stdout,r.stderr,r.error?.message].filter(Boolean).join('\n').trim().slice(-2200);
    if(args[0]==='coordination/check-receipts.cjs'&&status==='PASS'){
      try{
        const receipts=require('./receipts.cjs');
        kits=receipts.inspect(main);
        detail+='\n'+receipts.lines(kits).join('\n');
        if(kits.unavailable||kits.rows.some(k=>k.state==='invalid'))status='FAIL';
      }catch{
        kits={unavailable:true,rows:[]};
        detail+='\nCould not compare the local display kits.';status='FAIL';
      }
    }
    if(args[0]==='coordination/evidence/check.cjs'&&status==='PASS'){
      try{
        queue=pending();
        detail+='\n'+require(path.join(main,'coordination/evidence/build.cjs')).publish({at:new Date().toISOString(),queue,kits,results});
      }catch{
        detail+='\nCould not build the local evidence page from this inventory.';status='FAIL';
      }
    }
    console.log(status+'  '+name);
    if(status==='FAIL')console.error(detail);
    results.push({name,status,detail,ms:Date.now()-begin});
  }
  const unchanged=JSON.stringify(before)===JSON.stringify(snapshot());
  results.push({name:'Preferences and mod list unchanged during checks',status:unchanged?'PASS':'FAIL',detail:
    unchanged?'Same file presence and hashes at both snapshots.':'Profile changed during checks. Investigate before launching.'});
  const overnight=require('./overnight/status.cjs');
  const readiness=overnight.snapshot();
  const report={at:new Date().toISOString(),ms:Date.now()-started,results,kits,logs:displayReport(false),queue:queue||pending(),readiness,
    summary:overnight.summary(readiness)};
  record({event:'checks',...report});
  const temp=path.join(guard.folder,randomUUID()+'.json');
  write(temp,report);
  fs.renameSync(temp,path.join(guard.folder,'checks.json'));
  const file=path.join(guard.folder,'report.md');
  fs.writeFileSync(file,render(report));
  fs.writeFileSync(path.join(guard.folder,'index.html'),require('./report.cjs').page(report,main,models));
  console.log(file);
  if(results.some(t=>t.status==='FAIL'))process.exitCode=1;
}
function render(report) {
  const passed=report.results.filter(t=>t.status==='PASS').length;
  const lines=['# Empire • night review','',new Date(report.at).toLocaleString()+' local time • '+(report.ms/1000).toFixed(1)+' seconds',
    '',passed+' of '+report.results.length+' offline checks passed. No game was launched by these checks.',
    '',report.summary||'','', '## Requests at check time',''];
  if(!report.queue.length)lines.push('No pending tests.');
  for(const row of report.queue)lines.push('- **'+row.name+'**  '+(row.note||jobs[row.name][0]).replace(/[<>\[\]*_]/g,'\\$&'));
  if(report.results.some(r=>r.name==='Battle evidence and first-cycle review'&&r.status==='PASS'))
    lines.push('','[Open the checklist and rank comparison](evidence.html)');
  if(report.kits)lines.push('','## Closed display kits','',
    'The newest saved receipt for each kit describes temporary files. It cannot prove a battle was loaded or identify what fired.','',
    ...require('./receipts.cjs').lines(report.kits).map(s=>'- '+s));
  lines.push('','## Display observations','');
  for(const l of report.logs){
    lines.push('- '+l.dir+' • '+l.updated+' • '+l.evidence);
    if(l.stats)lines.push('  '+require('../display/resources.cjs').describe(l.stats));
  }
  lines.push('','## Offline checks','');
  for(const t of report.results)lines.push('### '+t.status+' • '+t.name+(t.ms==null?'':' • '+t.ms+' ms'),'',
    ...t.detail.split(/\r?\n/).map(s=>'    '+s),'');
  return lines.join('\n');
}
function launchArgs(name,options=[]){
  assert(Object.hasOwn(jobs,name),'Unknown test');
  const args=jobs[name].slice(1);
  if(!options.length)return args;
  if(name==='movement'&&options.length===1&&options[0]==='cards')return ['display/play.cjs','movement'];
  if(name==='movement'&&options.length===1&&options[0]==='reload')return ['display/play.cjs','reload'];
  if(name==='models'&&options.length===1&&options[0]==='sound')return ['display/play.cjs','uppland'];
  if(name==='models'&&options.length===1&&['replies','showcase'].includes(options[0]))return ['display/play.cjs',options[0]];
  assert(name==='firing'&&options.length===1&&['control','trial','paired'].includes(options[0]),
    'Use models with sound, replies or showcase, firing with control, trial or paired, or movement with cards or reload.');
  if(options[0]==='paired')return ['display/play.cjs','paired'];
  return [args[0],options[0]==='control'?'observe':'volley-custom'];
}
function start(name,options){
  // Only an explicit, named run can start one session. Queue text is never a command.
  assert(fs.existsSync(job(name)),'No pending request for this test.');
  const args=launchArgs(name,options);
  assert(args.length,'Observation request only. No approved standalone launcher for '+name);
  if(name==='models')assert(modelRoots.length===1,'Choose one Uppland checkout first.');
  const combined=name==='models'&&['uppland','replies','showcase'].includes(args[1]);
  const root=name==='models'&&!combined?modelRoots[0]:main;
  const launcher=path.join(root,args[0]);
  assert(fs.existsSync(launcher),'That project launcher is unavailable in this checkout.');
  assert(read(launcher).includes('lock.cjs'),'Launcher has no shared reservation support.');
  const checks={
    models:['models/euro_line_infantry_sweden/check-menu.cjs'],
    naval:['research/naval/check-nord.cjs'],
    firing:['research/firing/check-range.cjs'],
    regiments:['research/reserves/check.cjs'],
    reserves:['research/reserves/check.cjs'],
    display:['display/play.cjs','check']
  };
  const paired=name==='firing'&&args[1]==='paired';
  const movement=name==='movement'&&args[1]==='movement';
  const reload=name==='movement'&&args[1]==='reload';
  const modelCheck=args[1]==='showcase'?'research/showcase/check.cjs':args[1]==='replies'?'research/uppland/check-replies.cjs':'research/uppland/check.cjs';
  const kitCheck=reload?'research/reload/check.cjs':movement?'research/movement/check.cjs':
    paired?'research/paired/check.cjs':combined?modelCheck:null;
  for(const test of kitCheck?[[kitCheck],checks.display]:[checks[name]]){
    const verified=run(root,test);
    assert(verified.status===0,'The fresh '+name+' check failed. Request kept. '+(verified.stderr||verified.error||''));
  }
  const roster=movement||reload?require('../research/movement/roster.cjs')(args[1]):null;
  const replay=roster?require('../research/movement/compare.cjs').forRoster(roster.mode):
    paired?require('../research/paired/compare.cjs'):name==='firing'?require('../research/replays/session.cjs'):null;
  const recordings=path.resolve(scripts,'../replays');
  const observation=(paired||roster)?replay.observe(recordings):replay?.observe(recordings,Number(args[1]==='volley-custom'));
  if(movement)console.log('Movement • start with M00 and M01. Save one fresh recording per lineup. Group previews are logged separately.');
  else if(reload)console.log('Reload • check R00 vs R01 before R02 and R03. Save one replay per setup. Use one uninterrupted side view at constant speed.');
  else if(paired)console.log('Paired firing • save one fresh recording per lineup. Start with 1A and 1B. No need to finish all six.');
  else if(observation)console.log('Firing '+(args[1]==='observe'?'control':'trial')+' • save one new replay if available. Keep earlier recordings intact.');
  assert(!guard.owner() && !guard.active().length && !fs.existsSync(script) && processes().length===0,
    'Another test, profile or process is in use. Request kept in queue.');
  const original=stamp(prefs);
  assert(original,'Preferences unavailable');
  const witness=roster?require('../research/movement/receipt.cjs').witness(root,Date.now,roster.mode):null;
  const r=spawnSync(process.execPath,args,{cwd:root,stdio:'inherit',windowsHide:true});
  const clean=stamp(prefs)===original && !fs.existsSync(script) && !guard.active().length && !guard.owner() && !processes().length;
  const logs=displayReport();
  const evidence=observation&&clean&&r.status===0?observation():undefined;
  const extra=roster?{mode:roster.event,revision:clean&&r.status===0?witness():null}:
    paired?{mode:'paired'}:combined?{mode:args[1]==='showcase'?'uppland-showcase':args[1]==='replies'?'uppland-replies':'uppland-sound'}:{};
  record({name,event:'run',code:r.status,clean,logs,unattended:false,evidence,...extra});
  assert(clean && r.status===0,'Check session and cleanup history. No follow-up launch.');
  console.log('Session closed and profile restored. Record the outcome separately before retiring the request.');
  if(evidence)console.log(replay.describe(evidence));
  if(paired||roster){
    const scriptName=roster?'research/'+roster.mode+'/report.cjs':'research/paired/report.cjs';
    const card=run(root,[scriptName]);
    if(card.status===0)console.log('Refresh the local scorecard • '+card.stdout.trim());
    else console.warn('Run details saved. Scorecard did not refresh. Run node '+scriptName+' separately.');
  }
}
module.exports={jobs,displayEvidence,request,pending,archive,annotate,guard,render,processes,launchArgs};
if(require.main===module){
  const [action='status',name,...detail]=process.argv.slice(2);
  try {
    if(action==='request')console.log(request(name,detail.join(' '))?'Queued. No launch.':'Already queued.');
    else if(action==='note')annotate(name,detail.join(' '));
    else if(action==='done'||action==='cancel')archive(name,action);
    else if(action==='status')status();
    else if(action==='check')checks();
    else if(action==='unlock'){
      assert(!processes().length,'Close game and DME before inspecting the abandoned lock.');
      guard.unlock();
      console.log('Archived the abandoned lock. Session receipts remain in force.');
    }
    else if(action==='start')start(name,detail);
    else throw Error('Use status, check, request, note, start, done, cancel or unlock.');
  } catch(e){console.error(e.message);process.exitCode=1;}
}
