// Every worktree shares the primary checkout's ignored local directory.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {randomUUID} = require('node:crypto');
const here = path.resolve(__dirname,'..');
function worktrees() {
  if (!fs.existsSync(path.join(here,'.git'))) return [here]; // isolated tests
  const listing = execFileSync('git',['-C',here,'worktree','list','--porcelain','-z'],{encoding:'utf8',windowsHide:true});
  const roots = listing.split('\0').filter(s=>s.startsWith('worktree ')).map(s=>path.resolve(s.slice(9)));
  if (!roots.length) throw Error('Cannot locate the main Empire worktree.');
  return roots;
}
const receipts = {
  display:'local/display/active.json', models:'local/display-uppland/active.json',
  firing:'research/firing/session/receipt.json', reserves:'local/reserves/active.json',
  naval:'local/naval/trial-active.json'
};
function coordinator(roots) {
  const folder=path.join(roots[0],'local','coordination'),file=path.join(folder,'owner.json');
  function owner() {
    try { return JSON.parse(fs.readFileSync(file,'utf8')); }
    catch(e) { if(e.code==='ENOENT')return null; throw Error('The shared test lock is being written or needs inspection.'); }
  }
  function active() {
    const sessions=[];
    for(const root of roots) for(const [name,relative] of Object.entries(receipts)){
      const receipt=path.join(root,relative);
      if(fs.existsSync(receipt))sessions.push({name,root,receipt});
    }
    return sessions;
  }
  function claim(name,restore=false,root=here) {
    if(!Object.hasOwn(receipts,name) && name!=='profile')throw Error('Unknown Empire launcher.');
    fs.mkdirSync(folder,{recursive:true});
    const token=randomUUID();
    const info={name,token,pid:process.pid,root,started:new Date().toISOString()};
    try { fs.writeFileSync(file,JSON.stringify(info),{flag:'wx'}); }
    catch(e) {
      if(e.code!=='EEXIST')throw e;
      const holder=owner();
      throw Error('Empire is reserved by '+(holder?.name||'another launcher')+'. No launch. Check the shared queue.');
    }
    function release(){
      if(owner()?.token===token)fs.unlinkSync(file);
      process.removeListener('exit',release);
    }
    process.once('exit',release);
    try {
      const live=active();
      if(live.length && !(restore && live.length===1 && live[0].name===name && path.relative(root,live[0].root)===''))
        throw Error('An Empire session still owns the profile: '+live.map(r=>r.name).join(', ')+'. Wait for its cleanup.');
    } catch(e) { release(); throw e; }
    return release;
  }
  // Explicit recovery only. Leave the receipt and the profile for their own launcher.
  function unlock() {
    const dir=path.join(folder,'unlocking');
    fs.mkdirSync(dir);
    try {
      const lost=owner();
      if(!lost || !Number.isSafeInteger(lost.pid) || lost.pid<=0 || !lost.token)
        throw Error('No verifiable test owner.');
      try {
        process.kill(lost.pid,0);
        throw Error('The launcher is still running.');
      } catch(e) { if(e.code!=='ESRCH')throw e; }
      if(owner()?.token!==lost.token)throw Error('Test owner changed.');
      fs.renameSync(file,path.join(folder,'interrupted-'+randomUUID()+'.json'));
    } finally { fs.rmdirSync(dir); }
  }
  return {folder,owner,active,claim,unlock};
}
function shared() { return coordinator(worktrees()); }
module.exports={worktrees,coordinator,shared,claim:(...args)=>shared().claim(...args)};
