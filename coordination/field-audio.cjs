'use strict';
// Correlate the sound owner's optional listening page with the current
// louder-replies kit. Read data only. Never execute the HTML or stage a pack.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {unpack,digest}=require('./variant.cjs');
const {readStable}=require('../research/replays/reader.cjs');
const csv=require('./csv.cjs');
const pagePath='local/sound/Uppland/Listen.html';
const root=path.resolve(__dirname,'..');
// Cover controls, captions, cue order and data, then verify the recording
// assignments independently against the current local pack and catalogue.
const reviewed='202a2732a9dd4dc109d5e3a8e25c041f0ce7aaed5f97b22114930d58e3265c81';
const prefix=revision=>'Field session matches replies '+revision+'.';
const MiB=1024*1024;
function local(name,max){
  const file=path.resolve(root,name);
  assert(file.startsWith(root+path.sep)&&fs.realpathSync(file)===file);
  const stat=fs.lstatSync(file);
  assert(stat.isFile()&&stat.nlink===1&&stat.size<=max);
  return readStable(file,max);
}
function preview(){
  const html=local(pagePath,20*MiB).toString('utf8').replaceAll('\r\n','\n');
  assert(!html.includes('\uFFFD'));
  return html;
}
function parse(html){
  assert.equal(digest(html),reviewed,'Recheck the updated listening page');
  const start=html.indexOf('<script>const catalog='),end=html.indexOf(';</script>',start);
  assert(start>0&&end>start);
  const at=start+8;
  const data=html.slice(at,end);
  assert(!/[<>]/.test(data));
  assert.deepEqual([...data.matchAll(/, (raw|drill|test|shots|extra)=/g)].map(m=>m[1]),
    ['raw','drill','test','shots','extra']);
  const chunks=data.slice('const catalog='.length).split(/, (?:raw|drill|test|shots|extra)=/);
  assert.equal(chunks.length,6);
  const [catalog,raw,drill,test,shots,extra]=chunks.map(part=>JSON.parse(part));
  return {catalog,raw,drill,test,shots,extra};
}
function checkRecordings({catalog,raw},pack,paths){
  assert.equal(Object.keys(catalog).length,61);
  assert.deepEqual(Object.keys(catalog).sort(),Object.keys(raw).sort());
  const hashes=new Set(),voices=new Set(),weapons=new Set();
  const groups={Replies:0,Muskets:0,Signals:0};
  for(const [id,item] of Object.entries(catalog)){
    assert(/^\w+$/.test(id)&&Object.hasOwn(groups,item.group));
    groups[item.group]++;
    assert(typeof item.seconds==='number'&&item.seconds>0&&item.seconds<6);
    assert(Array.isArray(item.source)&&item.source.length>=1&&item.source.length<=47);
    assert(typeof raw[id]==='string'&&raw[id].length>0&&raw[id].length<2*MiB);
    const bytes=Buffer.from(raw[id],'base64');
    assert(bytes.toString('base64')===raw[id]&&digest(bytes)===item.sha);
    hashes.add(item.sha);
    for(const name of item.source){
      if(item.group==='Signals'){
        // A separate signal library. Never infer a Swedish game assignment.
        assert(!pack.has(name));
        const line=paths.get(name);
        assert(line&&line.sha256===item.sha);
        assert(id==='fife'?line.cue==='field_fife'&&!name.startsWith('sw/'):
          id.startsWith('drum_')&&name.includes('/emp_cus_snare_'));
      }else{
        assert(pack.has(name)&&digest(pack.get(name))===item.sha);
        if(item.group==='Replies'){
          assert(name.startsWith('sw/')&&!voices.has(name));
          voices.add(name);
        }else{
          assert(name.includes('musketfire')&&!weapons.has(name));
          weapons.add(name);
        }
      }
    }
  }
  assert.equal(hashes.size,61);
  assert.deepEqual(groups,{Replies:25,Muskets:25,Signals:11});
  assert.equal(voices.size,47);assert.equal(weapons.size,25);
  for(const k of pack.keys()){
    if(k.startsWith('sw/'))assert(voices.has(k));
    if(k.includes('musketfire')&&k.endsWith('.wav'))assert(weapons.has(k));
  }
}
function checkRoute({catalog,drill,test,shots,extra},events){
  assert.equal(events.changedBytes,7);assert.equal(events.from,.1);assert.equal(events.to,.3);
  assert.equal(events.changed.length,7);assert.equal(test.length,7);
  const changes=new Set(events.changed);
  assert.equal(changes.size,7);
  assert.deepEqual(new Set(test.map(r=>'unit_voices_'+r[3])),changes);
  assert.equal(drill.length,12);assert.equal(shots.length,15);assert.equal(extra.length,4);
  const line=new Set(Array.from({length:15},(_,i)=>'line'+(i+1)));
  let previous=-1,finish=0;
  for(const [at,key,gain,pan] of shots){
    assert(Number.isFinite(at)&&at>=0&&at>previous&&line.delete(key));
    assert(catalog[key].group==='Muskets'&&catalog[key].tag==='Line');
    assert(Number.isFinite(gain)&&gain>0&&gain<=1&&Number.isFinite(pan)&&Math.abs(pan)<=1);
    previous=at;finish=Math.max(finish,at+catalog[key].seconds);
  }
  assert.equal(shots[0][0],0);assert.equal(previous,.616);
  for(const seq of [drill,test]){
    let last=0,volleys=0;
    for(const [at,key,,event] of seq){
      assert(Number.isFinite(at)&&at>=last);
      if(key==='volley'){
        assert.equal(event,'');volleys++;last=at+finish;
      }else{
        assert.equal(catalog[key].group,'Replies');
        assert.equal(catalog[key].raised,changes.has('unit_voices_'+event));
        last=at+catalog[key].seconds;
      }
    }
    assert.equal(volleys,seq===drill?1:0);
    assert(last<=30);
  }
  for(const [at,key,gain,pan] of extra){
    assert(Number.isFinite(at)&&at>=0&&key.startsWith('drum_')&&catalog[key].group==='Signals');
    assert(at+catalog[key].seconds<=30);
    assert(Number.isFinite(gain)&&gain>0&&gain<=1&&Number.isFinite(pan)&&Math.abs(pan)<=1);
  }
}

function inspect(){
  const manifest='local/coordination/replies/manifest.json';
  if(!fs.existsSync(path.join(root,pagePath))||!fs.existsSync(path.join(root,manifest)))return null;
  const {revision,items}=JSON.parse(local(manifest,65536));
  require('../research/uppland/session.cjs').replies.verifyList(items);
  assert.equal(revision,digest(JSON.stringify(items)).slice(0,16));
  const base='local/coordination/replies/'+revision+'/';
  const pack=local(base+items[0].local,32*MiB);
  assert.equal(pack.length,items[0].size);assert.equal(digest(pack),items[0].sha256);
  const entries=new Map([...unpack(pack)].map(([name,b])=>[name.toLowerCase().replaceAll('\\','/'),b]));
  const events=JSON.parse(local(base+'events.json',MiB));
  assert.equal(digest(entries.get('sounds_packed/sound_events')),events.candidate);
  const files=csv(local('Sound/Paths.csv',MiB),'Signal catalogue',844);
  const paths=new Map(files.map(r=>[r.path,r]));
  const page=parse(preview());
  checkRecordings(page,entries,paths);
  checkRoute(page,events);

  // Exercise failures on private, in-memory copies. No open page, playback,
  // output audio or writes to the listening room.
  const changes=[
    q=>{q.shots[0][1]=q.shots[1][1];},
    q=>{q.shots[14][0]=4;},
    q=>{q.test[0][3]=q.test[1][3];},
    q=>{q.extra[0][1]='fife';},
    q=>{q.drill[0][0]=q.drill[1][0];},
    q=>{q.catalog[q.test[0][1]].raised=false;}
  ];
  for(const edit of changes){
    const sample=structuredClone({...page,raw:null});
    edit(sample);assert.throws(()=>checkRoute(sample,events));
  }
  const bad={...page.raw,line1:page.raw.line2};
  assert.throws(()=>checkRecordings({...page,raw:bad},entries,paths));
  assert.throws(()=>checkRecordings(page,new Map(),paths));
  return prefix(revision)+' 61 recordings, 47 reply slots, 25 muskets, seven gain events and 15 reports over 616 ms. '+
    'Eight mismatches rejected. Optional signals remain separate.';
}
function matches({results,kits},read){
  // Revalidate the file at report generation in case it has changed since
  // the sound check. A stale or unavailable private demo only hides its link.
  const sound=results.find(r=>r.name==='Sound cue integrity');
  const kit=kits?.rows?.find(r=>r.mode==='replies');
  if(sound?.status!=='PASS'||kits?.unavailable||!kit||!/^[0-9a-f]{16}$/.test(kit.current)||kit.state==='invalid'||
    !sound.detail?.split(/\r?\n/).some(line=>line.startsWith(prefix(kit.current))))return false;
  try{return read()===reviewed;}catch{return false;}
}
function eligible(report){return matches(report,()=>digest(preview()));}
function test(){
  const current='0123456789abcdef';
  const report={results:[{name:'Sound cue integrity',status:'PASS',detail:prefix(current)}],
    kits:{rows:[{mode:'replies',current,state:'same'}]}};
  assert(matches(report,()=>reviewed));
  assert(!matches(report,()=>digest('changed')));
  assert(!matches(report,()=>{throw Error('missing');}));
  for(const update of [
    r=>{r.results[0].status='FAIL';},r=>{r.results[0].detail='';},
    r=>{r.kits.rows[0].current='0000000000000000';},r=>{r.kits.rows[0].state='invalid';},
    r=>{r.kits=null;},r=>{r.kits.unavailable=true;}
  ]){
    const changed=structuredClone(report);update(changed);assert(!matches(changed,()=>reviewed));
  }
}
module.exports={pagePath,inspect,eligible,test};
if(require.main===module){
  test();
  console.log(inspect()||'Link checks passed. Optional local field session unavailable.');
}
