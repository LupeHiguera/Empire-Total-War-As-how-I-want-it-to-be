'use strict';
// Optional. No sound playback, input capture, recording or game process.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {digest}=require('../../coordination/variant.cjs');
const {root,local,save}=require('../company/local.cjs');
const csv=require('../../coordination/csv.cjs');
const {states,gates}=require('./rules.js');
const {measure}=require('./read-pairs.cjs');
const folder=path.join(root,'Sound');
const source='Brothers/CompanyWatch.cs';
const roles=['Militia','Line infantry','Grenadiers','Guards','Light infantry','Veteran','Artillery','Cavalry'];
const reference='6b86358004a76fd419e0dd8551078f0630370e2b407eea0363e4e90f6a96606b';
const present=f=>fs.existsSync(path.join(folder,f));
function read(f){
  const file=path.join(folder,f),stat=fs.lstatSync(file);
  assert(stat.isFile()&&stat.size>0&&stat.size<4*1024*1024,f);
  return fs.readFileSync(file);
}
const rows=(f,n)=>csv(read(f),f,n);
function identity(){
  const watch=digest(read(source));
  assert.equal(watch,reference,'Review the changed optional detector before repeating label tests.');
  const parts=['LabelStudy.cs','LabelGuard.cs','check-ocr.ps1'].map(f=>digest(fs.readFileSync(path.join(__dirname,f))));
  return digest(Buffer.from([watch,...parts].join('\n')));
}
function verifyOcr(result){
  assert.equal(result.identity,identity());
  const expected={solo10:14,solo12:14,solo16:14,solo22:14,retry10:14,mixed:28,pairs:21};
  assert.equal(result.groups.length,Object.keys(expected).length);
  for(const {group,count,before,after} of result.groups){
    assert(Object.hasOwn(expected,group));
    assert.equal(count,expected[group]);
    delete expected[group];
    for(const n of [before,after])assert(Number.isInteger(n)&&n>=0&&n<=count);
    if(group==='mixed'||group==='pairs')assert(after>=before);
    else assert(after<=before);
  }
  measure(result.pairs);
  return result;
}
function readSynthetic(font=null){
  assert.equal(process.platform,'win32');
  assert(font===null||[0,1,2].includes(font));
  const args=font===null?[]:['-ConflictFont',String(font)];
  const {spawnSync}=require('node:child_process');
  const exe=path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');
  const command=spawnSync(exe,['-NoProfile','-NonInteractive','-File',path.join(__dirname,'check-ocr.ps1'),'-BelowNormal',...args],
    {windowsHide:true,timeout:105000,maxBuffer:64000,encoding:'utf8'});
  if(command.error)throw command.error;
  assert.equal(command.status,0,command.stderr.slice(0,1500));
  return command.stdout.trim().split(/\r?\n/);
}
function probe(){
  const id=identity(),lines=readSynthetic();
  const pairs=lines.filter(line=>line.startsWith('pair,')).map(line=>{
    const [,group,...values]=line.split(',');
    assert(values.length===8&&values.every(s=>/^-?\d+$/.test(s)));
    return [group,...values.map(Number)];
  });
  const groups=lines.filter(line=>!line.startsWith('pair,')).map(line=>{
    const [group,count,before,after,...tail]=line.split(',');
    assert(!tail.length);
    return {group,count:+count,before:+before,after:+after};
  });
  const measured=verifyOcr({identity:id,groups,pairs});
  save('morale/label-pairs.json',JSON.stringify(measured,null,2)+'\n');
  return measured;
}
function wav(r){
  assert.match(r.cue,/^\w+$/);
  const b=read('Brothers/Live/'+r.cue+'.wav');
  assert.equal(digest(b),r.sha256);
  assert.equal(b.toString('ascii',0,4),'RIFF');
  assert.equal(b.readUInt32LE(4),b.length-8);
  assert.equal(b.toString('ascii',8,16),'WAVEfmt ');
  assert.equal(b.readUInt32LE(16),16);
  assert.deepEqual([20,22,32,34].map(at=>b.readUInt16LE(at)),[1,1,2,16]);
  assert.deepEqual([24,28].map(at=>b.readUInt32LE(at)),[44100,88200]);
  assert.equal(b.toString('ascii',36,40),'data');
  assert.equal(b.readUInt32LE(40),b.length-44);
  assert.equal(b.length%2,0);
  const frames=(b.length-44)/2;
  assert(frames>0&&Math.abs(frames/44100-Number(r.seconds))<.001);
  return frames;
}
function trace(polls){
  assert(Number.isInteger(polls)&&polls>=1&&polls<=30);
  return gates(states.flatMap((name,i)=>Array.from({length:polls},(_,j)=>({name,ms:(i*polls+j)*520}))));
}
function inspect(tables){
  if(!present(source))return null;
  const hash=identity(),program=read(source).toString('utf8');
  for(const value of [states.join(' '),roles.join('|'),'tick.Interval=520','reads<2','last==n','s-played<6',
    'if(!british||r!="Militia")','Array.IndexOf(Roles,role.Text)','(n+1)'])assert(program.includes(value));
  const armies=read('Brothers/Armies.tsv').toString('utf8').replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/).map(row=>{
    const pair=row.split('\t');
    assert.equal(pair.length,2);
    assert(pair[0].length>0&&pair[0].length<90&&/^[a-z_]{2,12}$/.test(pair[1]));
    return pair;
  });
  assert.equal(armies.length,95);
  assert.equal(new Set(armies.map(r=>r[0])).size,95);
  const banks=[...new Set(armies.map(r=>r[1]))];
  assert.equal(banks.length,16);
  for(const nation of ['Denmark','Sweden'])assert(armies.some(([n,b])=>n===nation&&b==='sw'));
  const frames={},available=rows('Brothers/Live.csv',889);
  for(const r of available){
    assert(banks.includes(r.bank)&&roles.includes(r.role)&&states.includes(r.state));
    assert.equal(r.cue,r.bank+'_'+roles.indexOf(r.role)+'_'+(states.indexOf(r.state)+1));
    assert(!Object.hasOwn(frames,r.cue));
    frames[r.cue]=wav(r);
  }
  for(const b of banks)for(let role=0;role<roles.length;role++)for(let n=1;n<=7;n++)
    assert.equal(Object.hasOwn(frames,b+'_'+role+'_'+n),!(b==='uk'&&role===0));
  let second=null,events=null;
  if(present('Revoice/Decisions.csv')){
    const choices=rows('Revoice/Decisions.csv',989).filter(r=>!r.path);
    const remaining=new Map(available.map(r=>[r.cue,r]));
    const changes={};
    for(const {cue,bank,role,state,decision} of choices){
      const match=remaining.get(cue);
      assert(match&&match.bank===bank&&match.role===role&&match.state===state,cue);
      assert(['VIII','Retake','Reassigned','Correction'].includes(decision));
      changes[decision]=(changes[decision]||0)+1;
      remaining.delete(cue);
    }
    assert.equal(remaining.size,0);
    second=changes;
  }
  if(present('Seven/Paths.csv')){
    const thresholds=rows('Seven/Thresholds.csv',14);
    const seen=new Set();
    for(const {source,state,lower,upper} of thresholds){
      const table=tables.land[({DME_darthmod:'DME',patch2:'patch2'})[source]];
      const rec=table.states.find(x=>x.name===state);
      assert(rec&&lower.length&&Number(lower)===rec.lower);
      assert.equal(upper===''?null:Number(upper),rec.upper);
      seen.add(source+state);
    }
    assert.equal(seen.size,14);
    events={};
    for(const {bank,state,cue,event,sha256} of rows('Seven/Paths.csv',112)){
      assert(banks.includes(bank)&&states.includes(state)&&/^[a-z0-9_+]+$/.test(event));
      assert.equal(cue,bank+'_'+(states.indexOf(state)+1));
      assert(!Object.hasOwn(events,cue));
      assert.equal(digest(read('Seven/Cues/'+cue+'.mp3')),sha256);
      events[cue]=event;
    }
    assert.equal(events.sw_6,'withdraw_gen');
  }
  let ocr=null,measurement=null;
  const file=path.join(local,'morale/label-pairs.json');
  if(fs.existsSync(file)){
    assert(fs.lstatSync(file).isFile()&&fs.statSync(file).size<24576);
    const data=JSON.parse(fs.readFileSync(file,'utf8'));
    if(data.identity===hash){ocr=verifyOcr(data).groups;measurement=measure(data.pairs);}
  }
  const lengths=Object.values(frames);
  return {armies,roles,frames,banks,events,second,ocr,measurement,fast:trace(6),slow:trace(14),
    longest:Math.max(...lengths)/44100,over:lengths.filter(n=>n>44100*6).length};
}
module.exports={inspect,trace,identity,readSynthetic};
if(require.main===module){
  const result=probe(),{groups,...timing}=measure(result.pairs);
  console.table(result.groups);
  console.log('Warm synthetic reads in milliseconds',timing);
  const j=require('./calls.js').ages.indexOf(1300);
  for(const g of groups)console.log(g.name,JSON.stringify(g.results[j]));
}
