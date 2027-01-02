'use strict';
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict');
const archive=require('../../coordination/variant.cjs'),{build,make,internal,verify}=require('./build.cjs');
const {original,trial,presets,file}=require('./plan.cjs');
const {header,generate,extension}=require('./presets.cjs');
const {preset}=require('../replays/reader.cjs');
const session=require('./session.cjs');
const folder=path.resolve(__dirname,'../../local/coordination/paired');
function tampering(){
  const b=make(),parsed=archive.unpack(b),land=internal('unit_stats_land');
  for(const change of [
    p=>p.delete(internal('units')),p=>p.set('db\\other_tables\\test',Buffer.from([0])),
    p=>p.get(land).write(original,13+2,'utf16le'),p=>p.get(land).writeUInt32LE(301,13+2+trial.length*2),
    p=>p.get(land)[p.get(land).length-1]^=1,
    p=>p.get(internal('units_to_exclusive_faction_permissions'))[5]=0,
    p=>p.get(internal('unit_to_unit_abilities_junctions'))[8]=1,
    p=>p.get('text\\svea_ost_b01.loc').fill(0,14,20)
  ]){
    const map=archive.unpack(Buffer.from(b));change(map);assert.throws(()=>verify(archive.pack(map)));
  }
  assert.equal(parsed.size,6);
}
function verifySetups(m){
  const revision=session.verifyList(m.items);
  assert.equal(m.revision,revision);
  if(m.items.length===1)return;
  const records=m.items.slice(1).map(({local},i)=>{
    const bytes=archive.read(path.join(folder,revision,local));
    assert.deepEqual(preset(bytes),presets[i].setup);
    assert.deepEqual(generate(header(bytes)).get(presets[i].name+extension),bytes);
    const label=Buffer.from('Lead','utf16le'),other=Buffer.from('Rival','utf16le');
    assert(bytes.includes(label)&&bytes.includes(other));
    return bytes;
  });
  for(let i=0;i<records.length;i+=2){
    const a=records[i],b=Buffer.from(records[i+1]);
    const at=b.indexOf(Buffer.from(trial,'utf16le'));
    assert(at>508&&at===b.lastIndexOf(Buffer.from(trial,'utf16le')));
    b.write(original,at,'utf16le');
    assert(a.equals(b),'A and B must differ only in the unit key');
  }
  const damaged=Buffer.from(records[0]);damaged[180]^=1;
  assert.throws(()=>header(damaged));
}
function sessionTests(root,m,sourceRevision=m.revision){
  const data=path.join(root,'Data'),prefs=path.join(root,'preferences');
  const base=path.join(root,'local/coordination/paired'),source=path.join(base,m.revision);
  for(const d of [data,prefs,source])fs.mkdirSync(d,{recursive:true});
  const original=path.join(prefs,'Original'+extension);
  fs.writeFileSync(original,'Keep this setup');
  for(const item of m.items)fs.copyFileSync(path.join(folder,sourceRevision,item.local),path.join(source,item.local));
  fs.writeFileSync(path.join(base,'manifest.json'),JSON.stringify(m));
  const plan=()=>session.prepare(root,data,prefs);
  const place=path.join(data,file);
  function unchanged(){
    assert(!fs.existsSync(place));assert.deepEqual(fs.readdirSync(prefs),[path.basename(original)]);
    assert.equal(fs.readFileSync(original,'utf8'),'Keep this setup');
  }
  // Crash after each persisted file. The same recovery can be called twice.
  for(let stop=1;stop<=m.items.length;stop++){
    const kit=plan();
    let journal;
    assert.throws(()=>session.stage(kit,data,prefs,()=>{
      journal=structuredClone(kit.journal);
      if(journal.created.length===stop)throw Error('cut power');
    }),/cut power/);
    assert.equal(journal.created.length,stop);
    session.cleanup(journal,data,prefs);session.cleanup(journal,data,prefs);unchanged();
  }
  const kit=plan();
  session.stage(kit,data,prefs,()=>{});
  const paths=session.inspect(kit.journal,data,prefs,true);
  assert.throws(plan,/Another test/);
  const forged=structuredClone(kit.journal);forged.items[0].target='../other.pack';
  assert.throws(()=>session.cleanup(forged,data,prefs));
  fs.appendFileSync(paths.at(-1),'x');
  assert.throws(()=>session.cleanup(kit.journal,data,prefs),/changed/);
  assert(paths.every(p=>fs.existsSync(p)));
  fs.writeFileSync(paths.at(-1),kit.buffers.at(-1));
  fs.renameSync(paths.at(-1),paths.at(-1)+'.preserved');
  fs.writeFileSync(paths.at(-1),kit.buffers.at(-1));
  assert.throws(()=>session.cleanup(kit.journal,data,prefs),/replaced/);
  fs.unlinkSync(paths.at(-1));fs.renameSync(paths.at(-1)+'.preserved',paths.at(-1));
  session.cleanup(kit.journal,data,prefs);unchanged();
  const race=plan();
  fs.writeFileSync(paths.at(-1),kit.buffers.at(-1),{flag:'wx'});
  assert.throws(()=>session.stage(race,data,prefs,()=>{}),/EEXIST/);
  assert.throws(()=>session.cleanup(race.journal,data,prefs),/Unowned/);
  fs.unlinkSync(paths.at(-1));session.cleanup(race.journal,data,prefs);unchanged();
  const trial=plan();trial.buffers[0][10]^=1;
  assert.throws(()=>session.stage(trial,data,prefs,()=>{}));unchanged();
  console.log('Recovery • '+m.items.length+' staged boundaries, repeated restore, collision, replacement, foreign edits and immutable original checked.');
}
async function main(){
  const m=build();
  const score=require('./report.cjs').page(m,null);
  const fields=JSON.parse(score.match(/const KIT=(.+?);<\/script>/)[1]).lineups;
  assert.deepEqual(fields.map(f=>f.price),[690,691,690,691,690,691]);
  tampering();verifySetups(m);
  require('./skirmish.cjs').check();
  const prior=path.resolve(__dirname,'../firing/packs/FireLab_OsterVolley.pack');
  if(fs.existsSync(prior)){
    const record=internal('unit_stats_land');
    const before=archive.unpack(archive.read(prior)),after=archive.unpack(make()).get(record);
    assert.equal(before.size,1);
    const old=[...before.values()][0],at=13+2+original.length*2;
    assert.equal(old.toString('utf16le',15,at),original);
    assert(old.subarray(at).equals(after.subarray(at)));
    console.log('Original cavalry trial verified byte for byte after the unit key.');
  }
  const tmp=fs.realpathSync(os.tmpdir()),root=fs.mkdtempSync(path.join(tmp,'svea-pair-'));
  try{
    sessionTests(root,m);
    require('./check-replays.cjs').test(root);
    await require('./check-display.cjs').test(root,m);
    if(m.items.length>1){
      const manual=path.join(root,'manual'),items=m.items.slice(0,1);
      const alternate={...m,items,revision:session.verifyList(items)};
      sessionTests(manual,alternate,m.revision);
      await require('./check-display.cjs').test(manual,alternate);
    }
    const recent=path.join(root,'history');
    fs.mkdirSync(recent);
    const write=(id,data)=>fs.writeFileSync(path.join(recent,String(id)+'-12345678-1234-1234-1234-123456789abc.json'),JSON.stringify(data));
    const last=()=>require('./report.cjs').lastRun(recent);
    const result={at:new Date().toISOString(),event:'run',name:'firing',mode:'paired',code:0,clean:true,unattended:false,
      evidence:{status:'fixture',groups:[{id:1,status:'confirmed',match:true,extra:'omit'}]}};
    assert.equal(last(),null);write(1234567890123,result);write(1234567890124,{event:'checks'});
    assert.deepEqual(last(),{at:result.at,status:'fixture',pairs:[{id:1,status:'confirmed',match:true}]});
    result.evidence.groups[0].orderReview=['A · No tactical requests','B · Between markers'];
    write(1234567890125,result);
    assert.deepEqual(last().pairs[0].orderReview,result.evidence.groups[0].orderReview);
    result.evidence.groups[0].orderReview=[{private:true}];write(1234567890126,result);
    assert(!('orderReview' in last().pairs[0]));
    write(1234567890127,{...result,clean:false});assert.match(last().status,/interrupted/);
  }finally{
    const here=fs.realpathSync(root);
    assert.equal(path.dirname(here),tmp);assert.match(path.basename(here),/^svea-pair-[a-zA-Z0-9]{6}$/);
    fs.rmSync(here,{recursive:true});
  }
  require('./report.cjs').write();
  console.log('One extra Swedish card • '+(m.items.length-1)+' optional local setups • '+m.sha256.slice(0,12)+'. No real profile changes.');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
