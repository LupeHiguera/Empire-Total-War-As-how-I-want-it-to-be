'use strict';
// One more optional Uppland rehearsal under ignored local/. Compare to the
// D already built for the previous trial. Never activate it or edit a kit.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {plan}=require('../thrust/uppland.cjs');
const src=require('../build.cjs');
const {root,key,checkResults,folder,takes}=require('./check.cjs');
const archive=require('../../../coordination/variant.cjs');
const {digest}=archive;
const other=require('../../naval/pack.cjs');
const {verifyKit}=require('../../showcase/verify-exhibition.cjs');
const file=tag=>'Svea_Uppland_Thrust_'+tag+'_TEST.pack';

function read(name,max){
  const s=fs.lstatSync(name);
  assert(s.isFile()&&s.nlink===1&&s.size>0&&s.size<max&&fs.realpathSync(name)===name);
  const b=fs.readFileSync(name);
  assert.equal(b.length,s.size);
  return b;
}
function put(folder,name,bytes){
  assert([file('E'),'comparison.json'].includes(name));
  const dst=path.join(folder,name);
  if(!fs.existsSync(dst)){
    const tmp=path.join(folder,randomUUID()+'.tmp');
    fs.writeFileSync(tmp,bytes,{flag:'wx'});
    try{fs.copyFileSync(tmp,dst,fs.constants.COPYFILE_EXCL);}
    finally{fs.unlinkSync(tmp);}
  }
  assert(read(dst,64*1024*1024).equals(bytes),'Existing rehearsal has different contents');
  return dst;
}
function compare(before,after,motion,trigger){
  assert.deepEqual([...before.keys()],[...after.keys()]);
  const changed=[...before].filter(([k,data])=>!after.get(k).equals(data)).map(([k])=>k);
  assert.deepEqual(changed,[src.motionKey]);
  assert(after.get(src.motionKey).equals(motion));
  assert(after.get(src.motionKey+'_sound_event').equals(trigger));
}
function inspect(name,expected){
  for(const map of [archive.unpack(archive.read(name)),other.unpack(name)]){
    assert.deepEqual([...map.keys()],[...expected.keys()]);
    for(const [k,data] of map)assert(data.equals(expected.get(k)),k);
  }
}
function run(){
  const os=require('node:os');
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL);}catch{}
  const {files,revision}=verifyKit();
  const report=JSON.parse(read(path.join(root,'report.json'),1024*1024));
  checkResults(report);
  assert.equal(report.revision,revision);
  assert.equal(report.page,digest(read(path.join(root,'index.html'),12*1024*1024)));
  const handles=[];
  try{
    const base=src.source(handles),{a,d,e}=takes(base);
    assert.deepEqual(report.receipts,[a,d,e].map(t=>t.receipt));
    assert(archive.read(path.join(root,key)).equals(e.pack),'Rebuild the private line attack first');
    const old=plan(files,base,[a.pack,d.pack]);
    const next=plan(files,base,[a.pack,e.pack]);
    assert.deepEqual(next.summary,old.summary);
    const {summary}=next;
    const previous=digest(JSON.stringify([revision,summary,a.receipt.motion,d.receipt.motion])).slice(0,16);
    const first=path.join(src.home,'thrust','uppland',previous);
    const prior=JSON.parse(read(path.join(first,'comparison.json'),64000));
    const left=path.join(first,file('D')),record=prior.alternatives[1];
    assert.equal(prior.revision,revision);assert.equal(prior.id,previous);
    assert.equal(record.file,file('D'));
    assert.equal(record.sha256,digest(read(left,64*1024*1024)));
    assert.equal(record.motion,d.receipt.motion);
    inspect(left,old.pair[1]);

    const control=old.pair[1],trial=next.pair[1];
    compare(control,trial,e.bytes,base.triggers);
    // Edits to the sound IDs, unit composition or materials would
    // confound a D/E movement comparison.
    for(const prefix of ['db\\unit_stats_land_tables\\','sounds_packed\\','unitmodels\\textures\\',src.motionKey+'_sound_event']){
      const target=[...trial.keys()].find(k=>k.startsWith(prefix));
      assert(target);
      const bad=new Map(trial);
      bad.set(target,trial.get(target).subarray(1));
      assert.throws(()=>compare(control,bad,e.bytes,base.triggers));
    }
    const contents=archive.pack(trial);
    const two={file:file('E'),bytes:contents.length,sha256:digest(contents),motion:e.receipt.motion};
    const id=digest(JSON.stringify([revision,previous,record,two])).slice(0,16);
    const parent=path.join(root,'uppland'),dest=path.join(parent,id);
    for(const dir of [root,parent,dest])folder(dir);
    inspect(put(dest,two.file,contents),trial);
    assert.equal(require('../../showcase/compat/read.cjs').load().revision,revision);
    assert.equal(record.sha256,digest(archive.read(left)));
    const output={id,revision,previous,summary,alternatives:[record,two],trigger:digest(base.triggers),
      difference:'Private high attack only',sharedOverride:false,coatStudy:false,woolStudy:false,active:false};
    put(dest,'comparison.json',Buffer.from(JSON.stringify(output,null,2)+'\n'));
    console.log('D • local/melee/thrust/uppland/'+previous,record.sha256.slice(0,16));
    console.log('E • local/melee/footwork/uppland/'+id,two.sha256.slice(0,16));
    console.log('Uppland •',summary.rows,'private cards,',summary.pikes,'untouched pikes and',
      summary.kept,'preserved entries. Same four patch triggers. Exhibition dress in both.');
    console.log('Local comparison only. The live queue and launcher have not changed.');
    return output;
  }finally{for(const fd of handles)fs.closeSync(fd);}
}
module.exports={run,compare};
if(require.main===module)run();
