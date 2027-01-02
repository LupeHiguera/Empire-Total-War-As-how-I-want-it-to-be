'use strict';
// Read only. Called explicitly by a supervisor under its reservation. Never run
// a full save scan in a status probe or continuously while the game is active.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {performance}=require('node:perf_hooks');
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const metadata=s=>[s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs,s.birthtimeNs,s.nlink].map(String);
const stat=f=>fs.lstatSync(f,{bigint:true});
const same=(x,y,msg)=>assert(sha(x)===sha(y),msg);
function fileInfo(s){
  assert(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1n,'Unsupported file or link in proof scope');
  return metadata(s);
}
function folder(dir){
  assert(path.isAbsolute(dir)&&path.relative(fs.realpathSync(dir),dir)==='','Expected a direct directory');
  const s=stat(dir);
  assert(s.isDirectory()&&!s.isSymbolicLink(),'Unexpected directory link');
  return [String(s.dev),String(s.ino)];
}
function ensure(desk,name,token){
  const owner=desk.guard.owner();
  assert(owner?.pid===process.pid&&owner.token&&owner.name===(name==='regiments'?'reserves':name)&&
    (!token||token===owner.token),'Matching reservation required');
  const receipts=desk.guard.active(),processes=desk.processes();
  assert(Array.isArray(receipts)&&receipts.length===0,'Unresolved session receipt');
  assert(Array.isArray(processes)&&processes.length===0,'Game or launcher process still present');
  assert(desk.guard.owner()?.token===owner.token,'Reservation changed during verification');
  return owner.token;
}
function measure(desk,{name,profile,data,temporary},limits={}){
  const cap=limits.maxBytes??256*1024*1024,timeout=limits.maxMs??30000;
  assert(Number.isSafeInteger(cap)&&cap>0&&cap<=4*1024**3&&
    Number.isSafeInteger(timeout)&&timeout>0&&timeout<=120000,'Invalid verification budget');
  const deadline=performance.now()+timeout;
  const tick=()=>assert(performance.now()<deadline,'Verification time budget exceeded');
  const token=ensure(desk,name);
  assert(Array.isArray(temporary)&&temporary.length<=32&&temporary.every(f=>
    typeof f==='string'&&/^[a-z0-9_-]{1,150}\.pack$/i.test(f)),'Explicit temporary pack list required');
  const targets=temporary.map(f=>f.toLowerCase()).sort();
  assert(new Set(targets).size===targets.length,'Duplicate pack target');
  const scripts=path.join(profile,'scripts'),saves=path.join(profile,'save_games');
  const dirs=[profile,data,scripts,saves];
  const identify=()=>dirs.map(d=>[path.resolve(d),...folder(d)]);
  const roots=identify();
  assert(new Set(roots.map(r=>r.slice(1).join('-'))).size===dirs.length,'Distinct roots required');
  const scratch=Buffer.alloc(256*1024);
  let bytes=0;
  function inventory(root,filter=()=>true){
    tick();
    const names=fs.readdirSync(root).filter(filter).sort();
    assert(names.length<=4096&&new Set(names.map(n=>n.toLowerCase())).size===names.length,'Unsupported directory contents');
    return names.map(file=>{
      tick();
      return [file,fileInfo(stat(path.join(root,file)))];
    });
  }
  function files(){
    const scriptFiles=inventory(scripts),saveFiles=inventory(saves),packs=inventory(data,n=>/\.pack$/i.test(n));
    const pref=scriptFiles.find(([n])=>n.toLowerCase()==='preferences.empire_script.txt');
    assert(pref&&Number(pref[1][2])>0&&!scriptFiles.some(([n])=>n.toLowerCase()==='user.empire_script.txt'),
      'Missing preferences or an active mod list');
    assert(!packs.some(([n])=>targets.includes(n.toLowerCase())),'Temporary pack is present');
    return {scriptFiles,saveFiles,packs};
  }
  function content(dir,rows,keepIdentity){
    return rows.map(([file,info])=>{
      const size=Number(info[2]);
      bytes+=size;
      assert(Number.isSafeInteger(size)&&size>=0&&bytes<=cap,'File verification budget exceeded');
      const hash=createHash('sha256'),fd=fs.openSync(path.join(dir,file),'r');
      try{
        const verify=()=>same(info,metadata(fs.fstatSync(fd,{bigint:true})),'File changed during verification');
        verify();
        for(let offset=0;offset<size;){
          tick();
          const len=Math.min(size-offset,scratch.length);
          assert(fs.readSync(fd,scratch,0,len,offset)===len,'Incomplete verification read');
          hash.update(scratch.subarray(0,len));offset+=len;
        }
        verify();
      }finally{fs.closeSync(fd);}
      return [file,keepIdentity?info:null,hash.digest('hex')];
    });
  }
  const index=files();
  assert([...index.saveFiles,...index.scriptFiles].reduce((sum,[,m])=>sum+BigInt(m[2]),0n)<=BigInt(cap),
    'File verification budget exceeded');
  const scriptsHash=sha(content(scripts,index.scriptFiles,false));
  const savesHash=sha(content(saves,index.saveFiles,true));
  same(identify(),roots,'Directory changed during verification');
  same(files(),index,'Files changed during verification');
  ensure(desk,name,token);
  tick();
  // A restored preferences file may have a different timestamp. Original saves
  // must retain the same identities and metadata as well as the same bytes.
  const manifest=sha([1,name,roots,targets,scriptsHash,savesHash,index.packs]);
  return {manifest,scripts:index.scriptFiles.length,saves:index.saveFiles.length,packs:index.packs.length,bytes};
}
function verify(desk,plan,before,limits){
  assert(typeof before==='string'&&/^[a-f0-9]{64}$/.test(before),'Expected original manifest digest');
  const {manifest:after,...scope}=measure(desk,plan,limits);
  assert(after===before,'Restored state differs from the original manifest');
  return {before,after,packsWithdrawn:true,processClosed:true,receiptsClear:true,
    originalSavesUntouched:true,scope};
}
module.exports={measure,verify,fileInfo};
