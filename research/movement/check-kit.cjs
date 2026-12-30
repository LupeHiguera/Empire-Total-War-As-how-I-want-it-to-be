'use strict';
// Exercise both private rosters using the same isolated files and fake Steam.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {extension}=require('../paired/presets.cjs');
const {expectedMods}=require('../../display/play.cjs');
const {witness,readKit}=require('./receipt.cjs');
function put(root,product,mode,kit){
  const m=product.manifest,folder=path.join(root,'local/coordination',mode),dir=path.join(folder,m.revision);
  fs.mkdirSync(dir,{recursive:true});
  for(const item of m.items)fs.writeFileSync(path.join(dir,item.local),product.files.get(item.target),{flag:'wx'});
  fs.writeFileSync(path.join(folder,'manifest.json'),JSON.stringify(m),{flag:'wx'});
  assert.equal(kit.verifyList(m.items),m.revision);
}
function recovery(root,product,kit){
  const m=product.manifest;
  const data=path.join(root,'Data'),prefs=path.join(root,'settings');
  fs.mkdirSync(data);fs.mkdirSync(prefs);
  const original=path.join(prefs,'original'+extension);
  fs.writeFileSync(original,'unchanged',{flag:'wx'});
  const load=()=>kit.prepare(root,data,prefs);
  const clean=()=>{
    assert.deepEqual(fs.readdirSync(data),[]);assert.deepEqual(fs.readdirSync(prefs),[path.basename(original)]);
    assert.equal(fs.readFileSync(original,'utf8'),'unchanged');
  };
  for(let stop=1;stop<=m.items.length;stop++){
    const plan=load();
    let journal;
    assert.throws(()=>kit.stage(plan,data,prefs,()=>{
      journal=structuredClone(plan.journal);
      if(journal.created.length===stop)throw Error('interrupted');
    }),/interrupted/);
    assert.equal(journal.created.length,stop);
    kit.cleanup(journal,data,prefs);kit.cleanup(journal,data,prefs);clean();
  }
  const plan=load();
  const dest=path.join(m.items.length===1?data:prefs,m.items.at(-1).target);
  fs.writeFileSync(dest,plan.buffers.at(-1),{flag:'wx'});
  assert.throws(load);
  assert.throws(()=>kit.stage(plan,data,prefs,()=>{}),/EEXIST/);
  assert.throws(()=>kit.cleanup(plan.journal,data,prefs),/Unowned/);
  assert(fs.readFileSync(dest).equals(plan.buffers.at(-1)));
  fs.unlinkSync(dest);kit.cleanup(plan.journal,data,prefs);clean();
  const verify=load();kit.stage(verify,data,prefs,()=>{});
  const fake=structuredClone(verify.journal);fake.items[0].target='bad.pack';
  assert.throws(()=>kit.cleanup(fake,data,prefs));
  fs.appendFileSync(dest,'x');assert.throws(()=>kit.cleanup(verify.journal,data,prefs),/changed/);
  assert(fs.existsSync(path.join(data,m.items[0].target)));
  fs.writeFileSync(dest,verify.buffers.at(-1));
  fs.renameSync(dest,dest+'.fixture');fs.writeFileSync(dest,verify.buffers.at(-1),{flag:'wx'});
  assert.throws(()=>kit.cleanup(verify.journal,data,prefs),/replaced/);
  fs.unlinkSync(dest);fs.renameSync(dest+'.fixture',dest);
  kit.cleanup(verify.journal,data,prefs);clean();
  const conflict=path.join(data,'Svea_Ost_Pair_TEST.pack');
  fs.writeFileSync(conflict,'fixture',{flag:'wx'});assert.throws(load,/Another test/);
  assert.equal(fs.readFileSync(conflict,'utf8'),'fixture');fs.unlinkSync(conflict);clean();
  console.log(m.items.length+' staging boundaries, conflicting trial, write collision, edited and replaced files, repeat cleanup passed.');
}

function verifyWitness(root,m,mode){
  const folder=path.join(root,'local/display');
  fs.mkdirSync(folder,{recursive:true});
  const record={original:'a'.repeat(64),scaled:'b'.repeat(64),mods:expectedMods(mode),layerPending:false,
    [mode]:{items:m.items,roots:m.items.length===1?['1-1']:['1-1','1-2'],created:m.items.map((_,i)=>'1-2-'+i)}};
  let now=1700000000000;
  const write=(r,t=++now)=>fs.writeFileSync(path.join(folder,'closed-'+t+'.json'),JSON.stringify(r),{flag:'wx'});
  const check=()=>witness(root,()=>now,mode);
  const fresh=check();assert.equal(fresh(),null);
  const other=witness(root,()=>now,mode==='reload'?'movement':'reload');
  write(record);assert.equal(fresh(),m.revision);assert.equal(other(),null);
  write(record);assert.equal(fresh(),null);
  for(const change of [
    r=>r.layerPending=true,r=>r[mode].created.pop(),r=>r[mode].items[0].target='bad.pack',
    r=>r[mode].items[0].sha256='0'.repeat(64),r=>r.mods=expectedMods(true),
    r=>r.paired=structuredClone(r[mode])
  ]){
    const cut=check(),bad=structuredClone(record);
    change(bad);write(bad);assert.equal(cut(),null);
  }
  const stale=check();write(record,now-100);assert.equal(stale(),null);
}
function cleanup(root,tmp){
  // Only our disposable tree. Refuse links or an unrecognized root.
  const home=fs.realpathSync(root);
  assert.equal(path.dirname(home),tmp);assert.match(path.basename(home),/^svea-motion-[a-z0-9]{6}$/i);
  function clear(dir){
    assert(fs.lstatSync(dir).isDirectory()&&path.relative(dir,fs.realpathSync(dir))==='');
    for(const name of fs.readdirSync(dir)){
      const p=path.join(dir,name),s=fs.lstatSync(p);
      assert(p.startsWith(home+path.sep)&&!s.isSymbolicLink());
      if(s.isDirectory())clear(p);
      else {assert(s.isFile()&&s.nlink===1);fs.unlinkSync(p);}
    }
    fs.rmdirSync(dir);
  }
  clear(home);
}
async function exercise(mode,products){
  assert(['movement','reload'].includes(mode));
  const kit=require('../'+mode+'/session.cjs');
  const tmp=fs.realpathSync(os.tmpdir()),root=fs.mkdtempSync(path.join(tmp,'svea-motion-'));
  try{
    require('./check-replays.cjs')(root,products.active.manifest.revision,mode);
    for(const product of new Set([products.active,products.manual])){
      const dir=path.join(root,product.manifest.revision);
      put(dir,product,mode,kit);
      recovery(dir,product,kit);
      await require('../paired/check-display.cjs').test(dir,product.manifest,mode);
      assert.equal(readKit(path.join(dir,'local','coordination'),mode).revision,product.manifest.revision);
      verifyWitness(path.join(dir,'logs'),product.manifest,mode);
    }
  }finally{cleanup(root,tmp);}
}
module.exports={exercise};
