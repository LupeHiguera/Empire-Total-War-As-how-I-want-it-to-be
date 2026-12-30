// Single-session display launcher. The saved DME selection is local to this installation.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {execFileSync, spawn} = require('node:child_process');
const {createHash,randomUUID} = require('node:crypto');
const {setTimeout: delay} = require('node:timers/promises');
const root = path.resolve(__dirname, '..');
const local = path.join(root, 'local', 'display');
const helper = path.join(local, 'EmpireBorderless.exe');
const source = path.join(__dirname, 'EmpireBorderless.cs');
const steamDir = path.join(process.env['ProgramFiles(x86)'] || '', 'Steam');
const steam = path.join(steamDir, 'Steam.exe');
const game = path.join(steamDir, 'steamapps', 'common', 'Empire Total War');
const exe = path.join(game, 'Empire.exe');
const data = path.join(game, 'data');
const scripts = path.join(process.env.APPDATA || '', 'The Creative Assembly', 'Empire', 'scripts');
const prefs = path.join(scripts, 'preferences.empire_script.txt');
const user = path.join(scripts, 'user.empire_script.txt');
const battlePrefs = path.resolve(scripts,'../battle_preferences');
const receipt = path.join(local, 'active.json');
const before = path.join(local, 'preferences.before');
const during = path.join(local, 'preferences.during');
const layerKey = 'HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Layers';
const read = fs.readFileSync;
const hash = b => createHash('sha256').update(b).digest('hex');
const run = (tool, args) => execFileSync(tool, args, {encoding:'utf8',windowsHide:true}).trim();
const oldLayer = 'HIGHDPIAWARE', newLayer = '~ DPIUNAWARE';
const dmeHash = '10f400bba723d8a0f1844e7744dd6fb810a45a0532eab69d65f72fe639d4b02c';

function currentLayer() {
  const result = run('reg.exe', ['query',layerKey,'/v',exe]);
  const match = result.match(/\sREG_SZ\s+([^\r\n]+)$/);
  assert(match, 'Unexpected Windows compatibility value for Empire.');
  return match[1].trim();
}
function changeLayer(from, to) {
  assert.equal(currentLayer(), from, 'Empire compatibility value changed. Leaving it alone.');
  run('reg.exe', ['add',layerKey,'/v',exe,'/t','REG_SZ','/d',to,'/f']);
  assert.equal(currentLayer(), to);
}
function running(name) {
  return run('tasklist.exe', ['/FI','IMAGENAME eq '+name,'/FO','CSV','/NH'])
    .toLowerCase().includes('"'+name.toLowerCase()+'"');
}
function closed() {
  for (const name of ['Empire.exe','DME Platinum.exe','DME_launcher.exe'])
    assert(!running(name), 'Close '+name+' first.');
  for (const file of ['research/firing/session/receipt.json','local/reserves/active.json'])
    assert(!fs.existsSync(path.join(root,file)), 'A battle test is active.');
}
function build(test=false) {
  fs.mkdirSync(local,{recursive:true});
  const target = test ? path.join(local,'CheckDisplay.exe') : helper;
  if (test || !fs.existsSync(helper) || fs.statSync(helper).mtimeMs < fs.statSync(source).mtimeMs) {
    const compiler = path.join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319','csc.exe');
    const args = ['/nologo','/target:exe','/optimize+','/out:'+target,source];
    if (test) args.push('/main:CheckDisplay',path.join(__dirname,'CheckDisplay.cs'));
    run(compiler,args);
  }
  if (test) console.log(run(target,[]));
}
function modList() {
  // A known-good DME-only list, checked against an earlier baseline launch.
  const names = ['campaign','BSM_ON','Navy','Forts_OFF','darthmod','Custom','SkinPack','UnitsPack',
    'AUM','HUDTRANS','DFMGEN','Sounds','Music_ON','Fonts1step'].map(n=>'DME_'+n+'.pack');
  const list = Buffer.from(names.map(n=>'mod '+n+';\r\n').join(''),'utf16le');
  assert.equal(hash(list), dmeHash, 'The saved DME selection changed. Use the DarthMod launcher.');
  for (const name of names) assert(fs.statSync(path.join(data,name)).size > 1, 'Inactive pack '+name);
  return list;
}
const pairHash='8d6e1d996319f8ba51876b7f825a56ff0f61c4c14ed84377893875df1cece5b5';
const upplandHash='36e4ce1da2d2c32afc3d30b0ee7b5751a17e7ef874917cc7767397adb9be8473';
const showcaseHash='7c5dcafd6004b6c4076b2674c8c3b87ac73a2af9f61c66563bce671a1d27d712';
const movementHash='3bb5ef85cc2c940f89aec5038115d203c376f808edd05c66a27595b071ad8788';
const reloadHash='4d5545c946d0ee259a2b24d127f1025fbf407c3997923e8c5f6723a382fb2f2e';
const isUppland=mode=>['uppland','replies','showcase'].includes(mode);
function kitFor(mode){
  if(mode===true)return require('../research/paired/session.cjs');
  if(mode==='movement')return require('../research/movement/session.cjs');
  if(mode==='reload')return require('../research/reload/session.cjs');
  if(mode==='showcase')return require('../research/showcase/session.cjs');
  if(mode==='uppland')return require('../research/uppland/session.cjs');
  if(mode==='replies')return require('../research/uppland/session.cjs').replies;
  assert.equal(mode,false);
  return null;
}
function expectedMods(mode){
  if(mode==='reload')return reloadHash;
  if(mode==='movement')return movementHash;
  if(mode==='showcase')return showcaseHash;
  return isUppland(mode)?upplandHash:mode?pairHash:dmeHash;
}
function settings(buf, geometry, paired=false) {
  const [x_res,y_res,width,height,dpi] = geometry;
  assert(geometry.length===5 && geometry.every(Number.isSafeInteger));
  assert(x_res>=1024 && y_res>=720 && dpi>=96 && dpi<=384);
  assert(Math.abs(x_res*dpi/96-width)<=1 && Math.abs(y_res*dpi/96-height)<=1,'Check primary monitor scaling.');
  let text = buf.toString('utf16le');
  assert(text.startsWith('\uFEFF') && Buffer.from(text,'utf16le').equals(buf));
  for (const [k,v] of Object.entries({x_res,y_res,x_pos:0,y_pos:0,gfx_fullscreen:false,
    fix_window_pos:false,fix_res:true,write_preferences_at_exit:false,
    ...(paired?{gfx_unit_scale:3,limitless_ammo:false}:{}),
    ...(isUppland(paired)?{gfx_shadermodel:1,gfx_low_quality_shaders:false}:{})})) {
    const re = new RegExp('^([\\uFEFF \\t]*'+k+'[ \\t]+)[^;\\r\\n]+;', 'gm');
    assert.equal(text.match(re)?.length,1,'Unexpected setting '+k);
    text = text.replace(re,(_,prefix)=>prefix+v+';');
  }
  return Buffer.from(text,'utf16le');
}
function plan(paired=false) {
  closed();
  assert(fs.existsSync(steam) && fs.existsSync(exe));
  assert(!fs.existsSync(receipt),'Interrupted session. Run restore first.');
  assert(!fs.existsSync(user),'A mod list already exists. Leaving it alone.');
  assert.equal(currentLayer(),oldLayer,'Expected the original Empire-specific Windows scaling preference.');
  build();
  const geometry = run(helper,['geometry',exe]).split(/\s+/).map(Number);
  const original = read(prefs), scaled = settings(original, geometry,paired), base = modList();
  const extension=kitFor(paired);
  const kit=extension?.prepare(root,data,battlePrefs);
  const mods=paired?extension.modList(base):base;
  assert.equal(hash(mods),expectedMods(paired));
  if(isUppland(paired)){
    console.log('Uppland with Swedish orders and weapon effects. Single-player custom land battles only.');
    if(paired==='replies'||paired==='showcase')console.log('Seven selection and movement events use a higher volume setting across nations. Guard and Fire at Will are unchanged.');
    if(paired==='showcase')console.log('Load Svea_1712 for pikes and muskets or Svea_1775 for grenadiers and line. Six Swedish cards per army.');
    else console.log('Load Svea_Uppland for Swedish line and Upplands. Optional Svea_Officers compares the command group.');
  }else if(paired==='reload'){
    console.log('Reload study • attended single-player custom battles only. Watch the right hand and barrel after firing.');
    console.log(kit.buffers.length>1?'Compare Svea_R00_Source and Svea_R01_Control first. R02 and R03 isolate the two preparations. R04 is a preview.':
      'No dry preset. Use Late, Sweden vs one Bavarian line. Compare the original 690 and Control 661 before 662 and 663.');
  }else if(paired==='movement'){
    console.log('Movement • attended single-player custom battles only. G groups are previews. M cards isolate a single unit.');
    console.log(kit.buffers.length>1?'Load Svea_M00_Source then Svea_M01_Control. For a quick look try Svea_G1_Ready. Save one new replay per lineup.':
      'No dry preset. Use Late, Sweden vs one Bavarian line. Compare the original 690 and private Control 681 first.');
  }else if(paired){
    console.log('Single-player custom battles only. New Swedish test card B, no observer or campaign changes.');
    console.log(kit.buffers.length>1?'Load Svea_1A_Line then Svea_1B_Line. Save distinct new replays.':
      'No matching dry preset available. Use Late, original Österbottens then B vs one Bavarian line.');
  }
  const label=isUppland(paired)?'Uppland':paired==='movement'?'Movement':paired==='reload'?'Reload':paired?'Paired test':'DarthMod only';
  console.log(label+'. Empire will render at '+geometry[0]+' x '+geometry[1]+
    ' on a '+geometry[2]+' x '+geometry[3]+' desktop. Windows scaling '+Math.round(100*geometry[4]/96)+'%.');
  console.log('This session restores preferences on exit. Changes made in game options will be temporary.');
  return {original,scaled,mods,kit};
}
function resetScaling() {
  if (currentLayer()===newLayer) changeLayer(newLayer,oldLayer);
  assert.equal(currentLayer(),oldLayer,'Windows scaling preference changed during the session.');
}
function restore() {
  if (!fs.existsSync(receipt)) return;
  closed();
  const r = JSON.parse(read(receipt,'utf8'));
  const found=['uppland','replies','paired','showcase','movement','reload'].filter(k=>r[k]);
  assert(found.length<=1,'Ambiguous display session');
  const mode=found[0]==='paired'?true:found[0]||false;
  assert(r.exe===exe && r.prefs===prefs && r.mods===expectedMods(mode));
  const extension=kitFor(mode),journal=found.length?r[found[0]]:null;
  if (r.layerPending!==false) resetScaling();
  assert.equal(hash(read(before)),r.original);
  assert.equal(hash(read(during)),r.scaled);
  if(extension)extension.inspect(journal,data,battlePrefs);
  if (fs.existsSync(user)) {
    assert.equal(hash(read(user)),r.mods,'Mod list changed. Leaving it alone.');
    fs.unlinkSync(user);
  }
  const current = read(prefs);
  if (hash(current)!==r.original) {
    if (hash(current)!==r.scaled) fs.writeFileSync(path.join(local,'preferences.after-'+Date.now()),current,{flag:'wx'});
    assert(read(prefs).equals(current));
    fs.writeFileSync(prefs,read(before));
  }
  assert.equal(hash(read(prefs)),r.original);
  if(extension)extension.cleanup(journal,data,battlePrefs);
  fs.renameSync(receipt,path.join(local,'closed-'+Date.now()+'.json'));
  console.log('Restored and checked the original preferences, Windows scaling override and mod list.');
}
async function play(paired=false) {
  const {original,scaled,mods,kit} = plan(paired);
  fs.writeFileSync(before,original);
  fs.writeFileSync(during,scaled);
  const session = {exe,prefs,original:hash(original),scaled:hash(scaled),mods:hash(mods),layerPending:true};
  if(kit)session[paired===true?'paired':paired]=kit.journal;
  function persist(){
    const temp=receipt+'.'+randomUUID()+'.tmp';
    fs.writeFileSync(temp,JSON.stringify(session),{flag:'wx',flush:true});
    fs.renameSync(temp,receipt);
  }
  fs.writeFileSync(receipt,JSON.stringify(session),{flag:'wx',flush:true});
  try {
    if(kit){
      const extension=kitFor(paired);
      extension.stage(kit,data,battlePrefs,persist);
      extension.inspect(kit.journal,data,battlePrefs,true);
    }
    assert(read(prefs).equals(original));
    fs.writeFileSync(user,mods,{flag:'wx'});
    fs.writeFileSync(prefs,scaled);
    assert(read(prefs).equals(scaled) && read(user).equals(mods));
    changeLayer(oldLayer,newLayer);
    const launch = spawn(steam,['-applaunch','10500'],{stdio:'ignore'});
    await require('node:events').once(launch,'spawn');
    launch.unref();
    const end = Date.now()+120000;
    while (!running('Empire.exe') && Date.now()<end) await delay(1000);
    assert(running('Empire.exe'),'Steam launch timed out.');
    const watcher = spawn(helper,['watch',exe],{windowsHide:true,stdio:'inherit'});
    const result = require('node:events').once(watcher,'exit').catch(e=>[e.message]);
    await delay(6500);
    resetScaling();
    session.layerPending = false;
    persist();
    console.log('Empire has started. The original Windows override is back in place.');
    const [code] = await result;
    if (code!==0) console.warn('Window check stopped. Close Empire to finish cleanup.');
    while (running('Empire.exe')) await delay(1500);
  } finally {
    if (session.layerPending) resetScaling();
    restore();
  }
}
module.exports = {settings,modList,expectedMods};
if (require.main===module) (async()=>{
  if (['play','paired','uppland','replies','showcase','movement','reload','restore'].includes(process.argv[2]))
    require('../coordination/lock.cjs').claim('display',process.argv[2]==='restore');
  switch (process.argv[2]) {
    case 'check': return build(true);
    case 'play': return play();
    case 'paired': return play(true);
    case 'movement': return play('movement');
    case 'reload': return play('reload');
    case 'uppland': return play('uppland');
    case 'replies': return play('replies');
    case 'showcase': return play('showcase');
    case 'restore': return restore();
    default: return plan();
  }
})().catch(e=>{console.error(e.message);process.exitCode=1});
