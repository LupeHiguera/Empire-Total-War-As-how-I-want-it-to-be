'use strict';
// Extension for the attended display session. Destinations come from the fixed
// roster, never from a manifest, journal, replay, preset or queue entry.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {digest}=require('../coordination/variant.cjs');
const {readStable}=require('../research/replays/reader.cjs');
module.exports=function sessionKit(folderName,file,targets,signatures,limit){
  assert(['paired','uppland','replies','showcase','movement','reload'].includes(folderName));
  assert.equal(targets[0],file);
  assert(targets.every(n=>/^[a-z0-9_]+\.(?:pack|empire_battle_preferences)$/i.test(n)));
  const exists=p=>Boolean(fs.lstatSync(p,{throwIfNoEntry:false}));
  function directory(dir){
    const s=fs.lstatSync(dir,{bigint:true});
    assert(s.isDirectory()&&!s.isSymbolicLink()&&path.relative(dir,fs.realpathSync(dir))==='','Check the test session directory');
    return [s.dev,s.ino].join('-');
  }
  function identity(p){
    const s=fs.lstatSync(p,{bigint:true});
    assert(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1n&&s.ino!==0n,'Unexpected paired file type or link');
    return [s.dev,s.ino,s.birthtimeNs].join('-');
  }
  function verifyList(items){
    assert(Array.isArray(items)&&Object.hasOwn(signatures,items.length));
    const sha=digest(JSON.stringify(items));
    assert.equal(sha,signatures[items.length],'Different comparison kit. Check the build first.');
    items.forEach((item,i)=>assert.equal(item.target,targets[i]));
    return sha.slice(0,16);
  }
  function modList(base){
    return Buffer.concat([Buffer.from('mod '+file+';\r\n','utf16le'),base]);
  }
  function prepare(root,data,preferences){
    const folder=path.join(root,'local','coordination',folderName);
    directory(folder);
    const m=JSON.parse(readStable(path.join(folder,'manifest.json'),8192).toString('utf8'));
    const revision=verifyList(m.items),source=path.join(folder,revision);
    directory(source);
    const dirs=m.items.length===1?[data]:[data,preferences];
    const journal={items:m.items,roots:dirs.map(directory),created:[]};
    assert(!fs.readdirSync(data).some(n=>/^(?:Svea|FireLab|Uppland|Uplmx).*\.pack$/i.test(n)),'Another test pack exists. Leave it alone.');
    const buffers=m.items.map(({local,sha256},i)=>{
      const b=readStable(path.join(source,local),limit);
      assert.equal(digest(b),sha256,'Comparison kit changed');
      assert(!exists(path.join(dirs[Number(i>0)],targets[i])),'Existing comparison file. Leave it alone.');
      return b;
    });
    return {journal,buffers};
  }
  function locations(journal,data,preferences){
    const {items,roots,created}=journal;
    verifyList(items);
    const dirs=items.length===1?[data]:[data,preferences];
    assert.deepEqual(dirs.map(directory),roots,'Session directory changed');
    assert(Array.isArray(created)&&created.length<=items.length&&created.every(n=>typeof n==='string'&&/^\d+-\d+-\d+$/.test(n)));
    return items.map((_,i)=>path.join(dirs[Number(i>0)],targets[i]));
  }
  function stage(plan,data,preferences,persist){
    const {journal,buffers}=plan;
    assert.equal(journal.created.length,0);
    assert.equal(journal.items.length,buffers.length);
    for(const [i,b] of buffers.entries()){
      const p=locations(journal,data,preferences)[i];
      assert.equal(digest(b),journal.items[i].sha256);
      fs.writeFileSync(p,b,{flag:'wx'});
      journal.created.push(identity(p));
      persist();
      assert(readStable(p,limit).equals(b));
    }
  }
  function inspect(journal,data,preferences,complete=false){
    const paths=locations(journal,data,preferences);
    for(const [i,p] of paths.entries()){
      if(!exists(p)){
        assert(!complete,'A comparison file is missing');
        continue;
      }
      assert.equal(identity(p),journal.created[i],'Unowned or replaced comparison file. Leave it alone.');
      assert.equal(digest(readStable(p,limit)),journal.items[i].sha256,'Comparison file changed. Leave it alone.');
    }
    return paths;
  }
  function cleanup(journal,data,preferences){
    const paths=inspect(journal,data,preferences);
    for(const [i,p] of paths.entries()){
      if(!exists(p))continue;
      assert.equal(identity(p),journal.created[i]);
      assert.equal(digest(readStable(p,limit)),journal.items[i].sha256);
      fs.unlinkSync(p);
    }
    assert(!paths.some(exists));
  }
  return {verifyList,modList,prepare,stage,inspect,cleanup};
};
