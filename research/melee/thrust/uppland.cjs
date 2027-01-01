'use strict';
// Isolated, local rehearsal only. This does not write a launcher manifest,
// change the selected exhibition, or add a request to the live queue.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const api=require('../../../build.cjs');
const archive=require('../../../coordination/variant.cjs');
const second=require('../../naval/pack.cjs');
const src=require('../build.cjs');
const {target,verifyAttack}=require('../../showcase/attack.cjs');
const {formations}=require('../../showcase/plan.cjs');

const root=path.join(src.home,'thrust');
const landKey='db\\unit_stats_land_tables\\000_svea_uppland_showcase';
const cards=formations.flatMap(f=>f.cards);
const tags=['A','D'];
const trialName=t=>'Svea_Thrust_'+t+'_TEST.pack';
const name=t=>'Svea_Uppland_Thrust_'+t+'_TEST.pack';
const rows=data=>api.fragments('unit_stats_land',[{name:landKey,data}]);

// Splice only the 10 verified man_musket strings. Preserve raw bytes for
// both pikes, all counts, personalities, audio, materials and other fields.
function rewrite(raw,alias){
  const before=rows(raw);
  assert.deepEqual(before.map(v=>v.row[0]),cards.map(c=>c.id));
  const blocks=[],changed=[];
  let cursor=0;
  for(const [i,r] of before.entries()){
    assert.equal(r.version,2);
    assert.equal(r.row[7],cards[i].model);
    const role=cards[i].role;
    if(role==='Pikes'){assert.notEqual(r.row[9],'man_musket');continue;}
    assert(['Grenadiers','Muskets'].includes(role));
    assert.equal(r.row[9],'man_musket');
    assert.equal(r.row[10],'x_euro_musket');
    assert(raw.subarray(r.spans[9],r.spans[10]).equals(api.str('man_musket')));
    assert(r.spans[9]>cursor);
    blocks.push(raw.subarray(cursor,r.spans[9]),api.str(alias));
    cursor=r.spans[10];
    changed.push(i);
  }
  assert.equal(changed.length,10);
  const after=Buffer.concat([...blocks,raw.subarray(cursor)]);
  const decoded=rows(after);
  assert.deepEqual(decoded.map(r=>r.row),before.map((r,i)=>changed.includes(i)?r.row.with(9,alias):r.row));
  for(const [i,r] of before.entries()){
    const s=decoded[i];
    if(!changed.includes(i))assert(raw.subarray(r.start,r.end).equals(after.subarray(s.start,s.end)));
    else{
      assert(raw.subarray(r.start,r.spans[9]).equals(after.subarray(s.start,s.spans[9])));
      assert(raw.subarray(r.spans[10],r.end).equals(after.subarray(s.spans[10],s.end)));
    }
  }
  return after;
}
function exact(left,right){
  assert.equal(left.size,right.size);
  for(const [key,bytes] of left)assert(right.has(key)&&right.get(key).equals(bytes),key);
}
function differences(a,b){
  const changed=[],added=[],removed=[];
  for(const [k,v] of a)if(!b.has(k))removed.push(k);else if(!b.get(k).equals(v))changed.push(k);
  for(const k of b.keys())if(!a.has(k))added.push(k);
  return {changed,removed,added};
}
function plan(files,base,trials){
  verifyAttack(files);
  assert.equal(trials.length,2);
  const privateFiles=trials.map(bytes=>archive.unpack(bytes));
  for(const f of privateFiles)src.verify(f,base,true);
  const [a,d]=privateFiles;
  assert(a.get(src.motionKey).equals(files.get(target)));
  assert.deepEqual(differences(a,d),{changed:[src.motionKey],removed:[],added:[]});
  const [ordinary,...assets]=a.keys();
  assert(ordinary.startsWith('db\\unit_stats_land_tables\\'));
  assert.equal(assets.length,4);
  assert(assets.every(k=>k.startsWith('animations\\')&&!files.has(k)));
  const [row]=api.fragments('unit_stats_land',[{name:ordinary,data:a.get(ordinary)}]);
  const alias=row.row[9];
  assert.equal(alias,'svea_bayonet_01');
  const raw=files.get(landKey),edited=rewrite(raw,alias);
  const pair=privateFiles.map(trial=>{
    const out=new Map(files);
    out.delete(target);
    out.set(landKey,edited);
    for(const k of assets)out.set(k,trial.get(k));
    verifyVariant(files,out,edited,trial,ordinary,assets);
    return out;
  });
  assert.deepEqual(differences(...pair),{changed:[src.motionKey],removed:[],added:[]});
  // A stray shared clip, the ordinary line override, changed pike bytes
  // or a changed sound trigger must all prevent the build.
  const modified=Buffer.from(edited),pike=rows(edited)[cards.findIndex(c=>c.role==='Pikes')];
  modified[pike.spans[1]]^=1;
  for(const [k,v] of [[target,files.get(target)],[ordinary,d.get(ordinary)],[landKey,modified],
    [src.motionKey+'_sound_event',Buffer.from([1])]]){
    const bad=new Map(pair[1]);bad.set(k,v);
    assert.throws(()=>verifyVariant(files,bad,edited,d,ordinary,assets));
  }
  return {pair,summary:{kept:files.size-2,entries:pair[0].size,rows:10,pikes:2,privatePaths:assets.length}};
}
function verifyVariant(files,out,edited,trial,ordinary,assets){
  assert(!out.has(target)&&!out.has(ordinary));
  assert(out.get(landKey).equals(edited));
  assert.deepEqual([...out.keys()].filter(k=>k.toLowerCase().startsWith('animations\\')),assets);
  for(const k of assets)assert(out.get(k).equals(trial.get(k)));
  assert.deepEqual(differences(files,out),{changed:[landKey],removed:[target],added:assets});
}

// Never replace an existing result with different bytes. Publish the
// receipt last, after independent archive reads and a source recheck.
function put(folder,file,bytes){
  assert([name('A'),name('D'),'comparison.json'].includes(file));
  const full=path.join(folder,file);
  if(!fs.existsSync(full)){
    const temp=path.join(folder,randomUUID()+'.tmp');
    fs.writeFileSync(temp,bytes,{flag:'wx'});
    try{
      fs.copyFileSync(temp,full,fs.constants.COPYFILE_EXCL);
    }finally{
      fs.unlinkSync(temp);
    }
  }
  const s=fs.lstatSync(full);
  assert(s.isFile()&&s.nlink===1&&s.size===bytes.length);
  assert(fs.readFileSync(full).equals(bytes));
  return full;
}
function run(){
  assert.equal(fs.realpathSync(root),root);
  const read=(file,limit)=>{
    const full=path.join(root,file),stat=fs.lstatSync(full);
    assert(stat.isFile()&&stat.nlink===1&&stat.size<limit);
    const bytes=fs.readFileSync(full);
    assert.equal(bytes.length,stat.size);
    return bytes;
  };
  const report=JSON.parse(read('report.json',2000000));
  const {files,revision}=require('../../showcase/verify-exhibition.cjs').verifyKit();
  assert.match(revision,/^[a-f0-9]{16}$/);
  assert.equal(report.showcase?.revision,revision,'Run the thrust checks against the selected exhibition');
  require('./guard.cjs').verify(report.guard);
  assert(read('index.html',2000000).equals(require('./check.cjs').page(report)),'Stale motion viewer');
  const handles=[];
  let results;
  try{
    const base=src.source(handles);
    const {encode}=require('../../../animation/codec.cjs');
    const {author,wideGuard}=require('../motion.cjs');
    const trials=tags.map((t,i)=>{
      const file=trialName(t),bytes=read(file,200000);
      const receipt=report.receipts.find(v=>v.name===file);
      assert.equal(receipt.sha256,archive.digest(bytes));
      const clip=encode(base.spec,[author,wideGuard][i](base.spec).frames);
      assert.equal(receipt.motion,archive.digest(clip));
      assert(src.trialBytes(base,clip).equals(bytes));
      return bytes;
    });
    results=plan(files,base,trials);
    assert.deepEqual(results.summary,report.showcase.rehearsal);
  }finally{for(const fd of handles)fs.closeSync(fd);}
  const {pair,summary}=results;
  const id=archive.digest(JSON.stringify([revision,summary,...pair.map(p=>archive.digest(p.get(src.motionKey)))])).slice(0,16);
  const parent=path.join(root,'uppland'),folder=path.join(parent,id);
  for(const dir of [parent,folder]){
    if(!fs.existsSync(dir))fs.mkdirSync(dir);
    assert.equal(fs.realpathSync(dir),dir);
    assert(fs.lstatSync(dir).isDirectory());
  }
  const alternatives=[];
  for(const [i,t] of tags.entries()){
    const data=archive.pack(pair[i]),key=name(t);
    const file=put(folder,key,data);
    exact(pair[i],archive.unpack(archive.read(file)));
    exact(pair[i],second.unpack(file));
    alternatives.push({file:key,bytes:data.length,sha256:archive.digest(data),
      motion:archive.digest(pair[i].get(src.motionKey))});
  }
  assert.equal(require('../../showcase/compat/read.cjs').load().revision,revision);
  const audit={revision,id,summary,alternatives,sharedOverride:false,active:false};
  put(folder,'comparison.json',Buffer.from(JSON.stringify(audit,null,2)+'\n'));
  console.log('Uppland rehearsal • local/melee/thrust/uppland/'+id);
  console.log('Source',revision,'•',summary.kept,'unchanged entries. 10 private controllers. Both pikes unchanged.');
  for(const v of alternatives)console.log(v.file,v.bytes,v.sha256.slice(0,16));
  console.log('Only the private attack differs. No shared attack override. No launcher, queue or profile changes.');
}
module.exports={plan,run};
if(require.main===module)run();
