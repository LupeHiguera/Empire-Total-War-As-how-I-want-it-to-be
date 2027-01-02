'use strict';
// Closed receipt fixtures in a fresh temporary directory. No live paths,
// launcher calls, installed assets, personal settings or actual mod lists.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pack,digest}=require('./variant.cjs');
const {expectedMods}=require('../display/play.cjs');
const {definitions,inspect,receipt,describe,compare,packChanges,lines}=require('./receipts.cjs');
const temp=fs.realpathSync(os.tmpdir()),root=fs.mkdtempSync(path.join(temp,'svea-records-'));
assert.equal(path.dirname(fs.realpathSync(root)),temp);
const made=new Map(),when=1800000000000;
function loc(f){
  const p=path.resolve(root,f);
  assert(p.startsWith(root+path.sep));return p;
}
function write(f,data){
  const name=loc(f);
  const parts=path.relative(root,path.dirname(name)).split(path.sep);
  let up=root;
  for(const s of parts){
    up=path.join(up,s);
    if(!made.has(up)){fs.mkdirSync(up);made.set(up,true)}
  }
  const bytes=typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data);
  fs.writeFileSync(name,bytes,{flag:made.has(name)?'w':'wx'});made.set(name,false);
}
const blob=o=>pack(new Map(Object.entries(o).map(([k,v])=>[k,Buffer.from(v)])));
const before=blob({'db\\mixed':'aa','db\\name':'bb','units\\kept':'common','ui\\gone':'d'});
const after=blob({'DB\\mixed':'ac','ui\\new':'bb','units\\kept':'common','units\\same':'common'});
const def=definitions();
const lists={};
function manifest(mode,body,option='dry'){
  const spec=def[mode],files=[{local:spec.file,target:spec.file,bytes:body}];
  if(option)for(const label of spec.labels)files.push({
    local:label+'.candidate',target:label+'.empire_battle_preferences',bytes:Buffer.from(label+' '+option)
  });
  const items=files.map(({local,target,bytes})=>({target,sha256:digest(bytes),size:bytes.length,local}));
  const key=digest(JSON.stringify(items)),revision=key.slice(0,16);
  const base='local/coordination/'+mode+'/';
  for(const part of files)write(base+revision+'/'+part.local,part.bytes);
  const m={revision,items};write(base+'manifest.json',m);
  // These synthetic fixtures cannot be selected by the real kit verifier.
  assert.throws(()=>definitions()[mode].verify(items));
  def[mode].verify=rows=>{assert.equal(digest(JSON.stringify(rows)),key);return revision};
  return m;
}
function closed(mode,m){
  return {exe:'hidden program',prefs:'hidden preferences',original:'a'.repeat(64),scaled:'b'.repeat(64),
    mods:expectedMods(mode==='paired'?true:mode),layerPending:false,
    [mode]:{items:m.items,roots:m.items.length===1?['1-1']:['1-1','1-2'],created:m.items.map((_,i)=>'1-2-'+i)}};
}
const log=(n,r)=>write('local/display/closed-'+(when+n)+'.json',r);
const snapshot=()=>inspect(root,def,when+1000);
const get=(k='showcase')=>snapshot().rows.find(r=>r.mode===k);
try{
  assert(snapshot().rows.every(r=>r.state==='missing'));
  assert.deepEqual(packChanges(before,after),{before:4,after:4,identical:1,changed:1,added:2,removed:2,reused:2,retained:1});
  for(const [i,mode] of Object.keys(def).entries()){
    const m=lists[mode]=manifest(mode,before,mode==='paired'?null:'dry');
    assert.equal(get(mode).state,'fresh');
    log(i,closed(mode,m));
    const r=get(mode);
    assert.equal(r.state,'same');assert.equal(r.previous,m.revision);
    assert.equal(r.presets,mode==='paired'?0:def[mode].labels.length);
  }
  const combined=manifest('showcase',after);
  assert.equal(get().state,'pack');assert.equal(get().archive,'verified');
  assert.equal(get().delta.reused,2);
  assert.match(lines(snapshot()).join(' '),/Same setup files/);
  manifest('paired',before,'wet');assert.equal(get('paired').state,'setups');
  manifest('movement',before,null);assert.equal(get('movement').state,'setups');
  const movement=closed('movement',lists.movement);
  movement.movement.items.pop();movement.movement.created.pop();
  assert.throws(()=>receipt(movement,def));
  assert.equal(get('reload').presets,5);
  const reload=closed('reload',lists.reload);
  reload.mods=expectedMods('movement');
  assert.throws(()=>receipt(reload,def));
  manifest('reload',before,null);
  assert.equal(get('reload').state,'setups');
  manifest('replies',after,'wet');assert.equal(get('replies').state,'both');
  const m=lists.showcase,old=closed('showcase',m),latest=closed('showcase',combined);
  const legacy=closed('uppland',lists.uppland);
  legacy.uppland.items.pop();legacy.uppland.created.pop();
  assert(receipt(legacy,def).complete);
  const diff=describe(m.items,def.showcase);
  const reordered=m.items.map(({local,target,size,sha256})=>({size,target,local,sha256}));
  assert.equal(compare(diff,describe(reordered,def.showcase)),'list');
  const packPath=rev=>'local/coordination/showcase/'+rev+'/'+def.showcase.file;
  write(packPath(m.revision),Buffer.from('bad'));
  assert.equal(get().state,'pack');assert.equal(get().archive,'unavailable');assert(!get().delta);
  write(packPath(m.revision),before);
  const flipped=Buffer.from(after);flipped[25]^=1;
  write(packPath(combined.revision),flipped);
  assert.equal(get().state,'invalid');assert.equal(get().current,null);
  write(packPath(combined.revision),after);
  const at='local/coordination/showcase/manifest.json';
  write(at,{...combined,revision:m.revision});assert.equal(get().state,'invalid');
  write(at,'x'.repeat(32769));assert.equal(get().state,'invalid');
  write(at,combined);
  const malformed=[
    r=>r.showcase.items[0].local='../foreign.pack',r=>r.showcase.items[0].target='other.pack',
    r=>r.showcase.items[1].sha256='X'.repeat(64),r=>r.showcase.items[1].size=65537,
    r=>r.mods=expectedMods(true),r=>r.original='',
    r=>r.showcase.roots=['1-1'],r=>r.showcase.created.push('3-5-7'),
    r=>r.showcase.created[1]=r.showcase.created[0],r=>r.showcase.items[0].extra=true,
    r=>r.paired=structuredClone(r.showcase),r=>r.experiment={},r=>r.showcase.extra=true,
    r=>{r.showcase.items.pop();r.showcase.created.pop()},
    r=>r.showcase.created[0]='hidden',r=>r.showcase.items.push(r.showcase.items[1])
  ];
  for(const spoil of malformed){
    const r=structuredClone(old);spoil(r);assert.throws(()=>receipt(r,def));
  }
  const incomplete=structuredClone(latest);incomplete.showcase.created.pop();log(10,incomplete);
  assert.equal(get().state,'partial');
  log(11,{...latest,layerPending:true});assert.equal(get().state,'partial');
  log(12,latest);assert.equal(get().state,'same');
  log(13,'{');assert(snapshot().rows.every(r=>r.state==='unknown'));
  log(14,latest);assert.equal(get().state,'same');assert.equal(get('paired').state,'unknown');
  const plain={original:'0'.repeat(64),scaled:'0'.repeat(64),mods:expectedMods(false)};
  log(15,plain);
  // A plain historic session is unrelated. Never inspect an active receipt.
  write('local/display/active.json','{');
  assert.equal(get().state,'same');
  const result=snapshot();
  assert.equal(result.ignored,1);assert.equal(result.incomplete,1);
  assert(!/hidden|1-2-|\.pack|\.candidate|\.empire_battle_preferences|[a-f0-9]{64}/i.test(JSON.stringify(result)));
  log(1001,latest);
  assert(snapshot().rows.every(r=>r.state==='unknown'));
  for(let i=20;i<154;i++)log(i,plain);
  const cut=inspect(root,def,when+1001);
  assert(cut.cut&&cut.scanned===128);
  assert.equal(cut.rows[0].state,'same');
  assert.equal(cut.rows[1].state,'fresh');
  console.log(Object.keys(def).length+' kit families, pack and setup drift, content reuse, missing files, a 128-receipt bound and '+malformed.length+' invalid records checked.');
}finally{
  // Only files and directories created by this fixture in its dedicated root.
  assert.equal(path.dirname(fs.realpathSync(root)),temp);
  assert(/^svea-records-[a-z0-9]+$/i.test(path.basename(root)));
  for(const [p,isDir] of [...made].reverse()){
    assert(p.startsWith(root+path.sep)&&path.relative(p,fs.realpathSync(p))==='');
    if(isDir)fs.rmdirSync(p);else fs.unlinkSync(p);
  }
  fs.rmdirSync(root);
}
