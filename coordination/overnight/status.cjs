'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {readiness}=require('./attempts.cjs');

function sample(read) {
  try {return read()} catch {return null}
}
function idle() {
  if(process.platform!=='win32')return {};
  const host=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  const text=execFileSync(host,['-NoProfile','-NonInteractive','-File',path.join(__dirname,'idle.ps1')],
    {windowsHide:true,timeout:8000,stdio:'pipe',encoding:'utf8',maxBuffer:8192});
  const {desktop,idleMs,sampledAt}=JSON.parse(text);
  return {desktop,idleMs,sampledAt};
}
function cpuBusy(before,after) {
  if(!before?.length||before.length!==after?.length)return null;
  let idle=0,total=0;
  for(let i=0;i<before.length;i++){
    for(const name of ['user','nice','sys','idle','irq']){
      const diff=after[i].times[name]-before[i].times[name];
      if(!Number.isFinite(diff)||diff<0)return null;
      total+=diff;
      if(name==='idle')idle+=diff;
    }
  }
  if(total<before.length*250)return null;
  return Math.ceil((total-idle)*100/total);
}
function profileClear() {
  if(!process.env.APPDATA)return false;
  const dir=path.join(process.env.APPDATA,'The Creative Assembly','Empire','scripts');
  const file=path.join(dir,'preferences.empire_script.txt');
  const pref=fs.lstatSync(file);
  fs.accessSync(file,fs.constants.R_OK);
  return pref.isFile() && pref.size>0 && !fs.readdirSync(dir)
    .some(n=>n.toLowerCase()==='user.empire_script.txt');
}
function snapshot() {
  const desk=sample(()=>require('../empire.cjs'));
  const before=sample(()=>os.cpus());
  const processClear=sample(()=>desk.processes().length===0);
  const input=sample(idle);
  const reading={
    ...input,processClear,
    profileClear:sample(profileClear),
    reservationFree:sample(()=>desk.guard.owner()===null&&desk.guard.active().length===0),
    busyPercent:sample(()=>cpuBusy(before,os.cpus())),
    freeBytes:sample(()=>os.freemem()),
    diskBytes:sample(()=>{
      const {bavail,bsize}=fs.statfsSync(path.dirname(desk.guard.folder));
      return bavail*bsize;
    })
  };
  const now=Date.now();
  // Every launcher currently needs a human. The real adapter registry is intentionally empty.
  const state=readiness(desk,{now,reading});
  const {idleMs,sampledAt,...metrics}=reading;
  const idleMinutes=Number.isSafeInteger(idleMs)&&idleMs>=0&&idleMs<2**31?Math.floor(idleMs/60000):null;
  return {at:new Date(now).toISOString(),metrics:{...metrics,idleMinutes},...state};
}
function summary(state){
  const {idleMinutes}=state.metrics;
  const idle=idleMinutes===null?'idle time unknown':idleMinutes+' min idle';
  const count=state.rows.filter(r=>r.reasons.includes('manual only')).length;
  const line=[state.window?.time+' Phoenix',idle,count+' manual requests',...state.blockers];
  return (state.candidate?'Candidate '+state.candidate:'Offline only')+' • '+line.join(' • ');
}
module.exports={snapshot,summary,cpuBusy};
if(require.main===module){
  const state=snapshot();
  if(process.argv.includes('--json'))console.log(JSON.stringify(state,null,2));
  else {
    console.log(summary(state));
    for(const row of state.rows)console.log('  '+row.name+'  '+(row.reasons.join(', ')||'awaiting shared reservation'));
  }
}
