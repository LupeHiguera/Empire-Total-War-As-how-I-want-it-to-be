'use strict';
// Assemble a new isolated pack from pinned, local inputs. Never mount a donor.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {worktrees}=require('../../coordination/lock.cjs');
const {digest,pack,unpack}=require('../../coordination/variant.cjs');
const {readStable,preset}=require('../replays/reader.cjs');
const {locate,standard,generate,extension}=require('../paired/presets.cjs');
const {save,local,game}=require('../company/local.cjs');
const {file,lineups,limit}=require('./plan.cjs');
const {register,verify,table}=require('./tables.cjs');
const api=require('../../build.cjs');
const {nativeDress,verifyNative}=require('./native-dress.cjs');
const {wardrobe,verifyFaces}=require('./wardrobe.cjs');
const attack=require('./attack.cjs');
const {motionKey}=require('../melee/build.cjs');
const donor={
  command:['companies/Svea_Companies_SE','e45d6d2b274d520ca74e76a8c3efe0d0f2f756bbcab1dc7cd15bb5e83d41b14e']
};
const meleeHash='b546358c4f51c4e9576764daf223030de04f172472a644483ee879a650a827f8';
const mixHash='21ec7532ecba2d55ba4accedbe19c5e910397ce585116eac0f031ea043505ac5';
function loadPack(target,sha){
  const b=readStable(target,limit);
  assert.equal(digest(b),sha,'Changed input '+path.basename(target));
  return unpack(b);
}
function sources(){
  const roots=worktrees().filter(r=>fs.existsSync(path.join(r,'display/uppland.cjs')));
  assert.equal(roots.length,1,'Expected one model worktree');
  const dir=path.join(roots[0],'local/swedish-line');
  const inputs=Object.fromEntries(Object.entries(donor).map(([k,[f,sha]])=>[k,loadPack(path.join(dir,f+'.pack'),sha)]));
  // Re-validate the shared sound bank owners and the prior attended mix.
  const m=require('../uppland/build.cjs').build('replies');
  assert.equal(require('../uppland/session.cjs').replies.verifyList(m.items),m.revision);
  const folder=path.join(local,'coordination/replies',m.revision);
  inputs.field=loadPack(path.join(folder,m.items[0].local),mixHash);
  inputs.credits=readStable(path.join(folder,'Uppland_Plates-CREDITS.md'),32768);
  inputs.melee=loadPack(path.join(local,'melee/Svea_Bayonet_Trial_TEST.pack'),meleeHash);
  inputs.marked=require('./markers/index.cjs').markers(inputs.field);
  inputs.orderCredits=fs.readFileSync(path.join(__dirname,'markers/CREDITS.md'));
  inputs.clothes=wardrobe();
  inputs.coats=require('./command/baldric.cjs').coats(game);
  inputs.route=attack.audit(inputs.melee);
  return inputs;
}
function checkAssets(files,src){
  const all=[...files.keys()];
  assert.equal(all.filter(k=>k.startsWith('db\\')).length,7);
  assert.equal(all.filter(k=>k.startsWith('sfx\\weapons\\')).length,116);
  assert.equal(all.filter(k=>k.startsWith('sw\\')).length,47);
  assert.equal(all.filter(k=>k.startsWith('sounds_packed\\')).length,1);
  assert.equal(all.filter(k=>k.startsWith('ui\\')).length,48);
  assert.equal(all.filter(k=>k.startsWith('animations\\')).length,1);
  assert.equal(all.filter(k=>k.startsWith('unitmodels\\')).length,33);
  assert.equal(all.length,254);
  attack.verifyAttack(files);
  for(const k of all){
    const b=files.get(k);
    if(k.startsWith('db\\'))assert(/^db\\\w+_tables\\000_svea_/.test(k));
    else if(k.startsWith('animations\\'))assert(k===attack.target&&b.equals(src.melee.get(motionKey)));
    else if(k.startsWith('unitmodels\\'))assert(/^unitmodels\\(?:textures\\)?svea_upl_/.test(k));
    else if(k.startsWith('text\\'))assert.equal(k,'text\\svea_uppland_showcase.loc');
    else if(k.startsWith('ui\\'))assert(b.equals(src.marked.files.get(k)),k);
    else assert(b.equals(src.field.get(k)),k);
  }
  const lods=table(files,'warscape_animated_lod'),models=table(files,'warscape_animated');
  assert.equal(lods.length,28);assert.equal(new Set(lods.map(r=>r[0])).size,28);
  assert.deepEqual(models,src.clothes.models);assert.deepEqual(lods,src.clothes.lods);
  const existing=[...api.patch5,...api.db,...api.entries('DME_UnitsPack')];
  const existingModels=api.fragments('warscape_animated',existing,'sss'),existingLod=api.fragments('warscape_animated_lod',existing,'ssfs');
  const stockPaths=new Set(api.entries('models',game,true).map(x=>x.name.toLowerCase()));
  for(const [key] of models){
    assert(!existingModels.some(r=>r.row[0]===key));
    const rows=lods.filter(r=>r[3]===key);
    assert.deepEqual(rows.map(r=>r[2]),[5,10,15,0]);
    for(const [id,p] of rows){
      assert(!existingLod.some(r=>r.row[0]===id));
      const keypath=p.replaceAll('/','\\');
      if(['svea_upl_rank','svea_upl_captain','svea_upl_ensign'].includes(key))assert(files.has(keypath));
      else assert(stockPaths.has(keypath));
    }
  }
  const inventory=new Set(['models','patch','patch2','patch3','patch4','patch5','DME_SkinPack','DME_UnitsPack']
    .flatMap(p=>api.entries(p,undefined,true).map(x=>x.name.toLowerCase())));
  for(const k of all)if(!/^(sfx|sw|sounds_packed)\\/.test(k))assert(!inventory.has(k.toLowerCase()),'Shared path '+k);
  const paths=new Set(existingLod.filter(r=>r.row[3]==='euro_pikeman').map(r=>r.row[1].replaceAll('/','\\').toLowerCase()));
  assert.equal(paths.size,4);
  for(const key of paths)assert(inventory.has(key),key);
  for(const [k,buf] of src.coats.meshes)assert(files.get(k).equals(buf),k);
  for(const row of table(files,'units'))assert.equal(row[12],src.marked.names.get(row[0]));
  const headReport=verifyNative(files,game);
  assert.equal(headReport.length,4);
  for(const [name,b] of src.clothes.maps){
    const registered=files.get(name);
    assert(b.equals(registered),name);
    verifyFaces(src.clothes.inputs[name],registered);
  }
  return headReport;
}
function assemble(src){
  const files=new Map();
  function add(k,b){assert(!files.has(k),k);files.set(k,b);}
  for(const [k,b] of src.field)if(/^(?:sfx\\weapons\\|sw\\|sounds_packed\\sound_events$)/.test(k))add(k,b);
  for(const [k,b] of src.marked.files)add(k,b);
  for(const [k,b] of src.coats.meshes)add(k,b);
  add(attack.target,src.melee.get(motionKey));
  for(const [k,b] of src.clothes.maps)add(k,b);
  for(const [k,b] of nativeDress(game))add(k,b);
  register(files,src.command,src.clothes);
  const b=pack(files),back=unpack(b);
  assert(b.length<limit);
  verify(back);src.heads=checkAssets(back,src);
  return b;
}
function setups(settings){
  // The pinned header contains exactly one counted period string at byte 140.
  // Late is byte-identical. Early changes just that string, not the roster tail.
  const late=api.str('Late'),early=api.str('Early'),i=140;
  assert.equal(settings.indexOf(late),i);assert.equal(settings.lastIndexOf(late),i);
  const outputs=new Map();
  for(const {name,setup} of lineups){
    const key=name+extension;
    const raw=generate(settings,[{name,setup:{...setup,period:'Late'}}]).get(key);
    const replace=(src,from,to)=>Buffer.concat([src.subarray(0,i),to,src.subarray(i+from.length)]);
    const b=setup.period==='Early'?replace(raw,late,early):raw;
    if(b!==raw)assert(replace(b,early,late).equals(raw));
    assert.deepEqual(preset(b),setup);
    outputs.set(key,b);
  }
  return outputs;
}
function build(){
  const src=sources(),settings=locate(standard());
  assert(settings,'The verified Dry Grassy Flatlands setup is missing');
  const outputs=new Map([[file,assemble(src)],...setups(settings)]);
  const items=[...outputs].map(([target,b])=>({target,sha256:digest(b),size:b.length,
    local:target===file?target:target.slice(0,-extension.length)+'.candidate'}));
  const revision=digest(JSON.stringify(items)).slice(0,16),manifest={revision,items};
  const folder='coordination/showcase/'+revision+'/';
  for(const item of items){
    const p=save(folder+item.local,outputs.get(item.target),{immutable:true});
    assert.equal(digest(readStable(p,limit)),item.sha256);
  }
  save(folder+'audit.json',JSON.stringify({heads:src.heads,wardrobe:src.clothes.report,tailoring:src.clothes.changes,coats:src.coats.report,motion:src.route},null,2)+'\n',{immutable:true});
  save(folder+'Uppland_Plates-CREDITS.md',src.credits,{immutable:true});
  save(folder+'Order-Marks-CREDITS.md',src.orderCredits,{immutable:true});
  save('coordination/showcase/manifest.json',JSON.stringify(manifest,null,2)+'\n');
  return manifest;
}
module.exports={build,sources,assemble,setups,checkAssets};
if(require.main===module){
  const m=build();console.log(digest(JSON.stringify(m.items)),m);
}
