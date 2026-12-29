'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {build}=require('./build.cjs'),control=require('./session.cjs');
const {local}=require('../company/local.cjs');
const {preset,readStable}=require('../replays/reader.cjs');
const {lineups}=require('./plan.cjs');
async function check(mode='uppland'){
  const m=build(mode),kit=mode==='replies'?control.replies:control;
  assert.throws(()=>(mode==='replies'?control:control.replies).verifyList(m.items));
  await transaction(m,kit,mode,lineups);
  console.log('Uppland • 6 cards, 116 weapon effects, 47 Swedish voice paths, 4 setups, all interrupted writes and existing file protection passed.');
}
async function transaction(m,kit,mode,rosters){
  assert.equal(kit.verifyList(m.items),m.revision);
  const invalid=structuredClone(m.items);invalid[0].target='Other.pack';
  assert.throws(()=>kit.verifyList(invalid));
  const src=path.join(local,'coordination',mode);
  const tmp=fs.realpathSync(os.tmpdir()),root=fs.mkdtempSync(path.join(tmp,'svea-uppland-'));
  try{
    const folder=path.join(root,'local/coordination',mode);
    fs.mkdirSync(path.join(folder,m.revision),{recursive:true});
    fs.copyFileSync(path.join(src,'manifest.json'),path.join(folder,'manifest.json'));
    for(const [i,item] of m.items.entries()){
      const file=path.join(folder,m.revision,item.local);
      fs.copyFileSync(path.join(src,m.revision,item.local),file);
      if(i)assert.deepEqual(preset(readStable(file)),rosters[i-1].setup);
    }
    const data=path.join(root,'Data'),prefs=path.join(root,'setups');
    for(const d of [data,prefs])fs.mkdirSync(d);
    const prepare=()=>kit.prepare(root,data,prefs);
    const target=path.join(data,m.items[0].target),original=path.join(prefs,m.items[1].target);
    fs.writeFileSync(original,'existing');assert.throws(prepare,/Existing comparison/);
    assert.equal(fs.readFileSync(original,'utf8'),'existing');fs.unlinkSync(original);
    for(let stop=1;stop<=m.items.length;stop++){
      const trial=prepare();
      assert.throws(()=>kit.stage(trial,data,prefs,()=>{
        if(trial.journal.created.length===stop)throw Error('interrupt');
      }),/interrupt/);
      if(stop===m.items.length){
        kit.inspect(trial.journal,data,prefs,true);
        fs.appendFileSync(original,'extra');
        assert.throws(()=>kit.cleanup(trial.journal,data,prefs),/changed/);
        assert(fs.existsSync(target));fs.writeFileSync(original,trial.buffers[1]);
      }
      kit.cleanup(trial.journal,data,prefs);kit.cleanup(trial.journal,data,prefs);
      assert.deepEqual([...fs.readdirSync(data),...fs.readdirSync(prefs)],[]);
    }
    await require('../paired/check-display.cjs').test(root,m,mode);
  }finally{
    assert.equal(path.dirname(fs.realpathSync(root)),tmp);
    assert.match(path.basename(root),/^svea-uppland-[a-zA-Z0-9]{6}$/);
    fs.rmSync(root,{recursive:true});
  }
}
if(require.main===module)check().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={check,transaction};
