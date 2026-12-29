'use strict';
// Exercise the real display transaction in a private tree. Native programs and
// the registry are in-memory stand-ins. No child process can be created here.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {compileFunction}=require('node:vm'),{EventEmitter}=require('node:events');
const {digest}=require('../../coordination/variant.cjs');
async function test(root,m,mode=true){
  assert(mode===true||['uppland','replies','showcase','movement'].includes(mode));
  const key=mode===true?'paired':mode;
  const family=mode===true?'paired':mode==='movement'||mode==='showcase'?mode:'uppland';
  const session=require('../'+family+'/session.cjs');
  const pair=mode==='replies'?session.replies:session;
  const file=m.items[0].target;
  const display=path.join(root,'display'),local=path.join(root,'local/display');
  const app=path.join(root,'profile'),steam=path.join(root,'Steam'),scripts=path.join(app,'The Creative Assembly/Empire/scripts');
  const preferences=path.resolve(scripts,'../battle_preferences'),game=path.join(steam,'steamapps/common/Empire Total War');
  const data=path.join(game,'data'),receipt=path.join(local,'active.json');
  const prefs=path.join(scripts,'preferences.empire_script.txt'),user=path.join(scripts,'user.empire_script.txt');
  const save=path.resolve(scripts,'../save_games/fixture.empire_save'),target=path.join(data,file);
  for(const d of [display,local,scripts,preferences,data,path.dirname(save)])fs.mkdirSync(d,{recursive:true});
  const original=Buffer.from('\uFEFFwrite_preferences_at_exit true;\r\n'+
    'x_res 1920;\r\ny_res 1080;\r\nx_pos 80;\r\ny_pos 90;\r\ngfx_fullscreen false;\r\n'+
    'fix_window_pos true;\r\nfix_res false;\r\ngfx_unit_scale 0;\r\nlimitless_ammo true;\r\n'+
    'gfx_shadermodel 0;\r\ngfx_low_quality_shaders true;\r\n','utf16le');
  fs.writeFileSync(prefs,original);fs.writeFileSync(save,'Keep original');
  fs.writeFileSync(path.join(display,'EmpireBorderless.cs'),'fixture');
  for(const f of [path.join(local,'EmpireBorderless.exe'),path.join(steam,'Steam.exe'),path.join(game,'Empire.exe')])
    fs.writeFileSync(f,'stub');
  for(const n of ['campaign','BSM_ON','Navy','Forts_OFF','darthmod','Custom','SkinPack','UnitsPack',
    'AUM','HUDTRANS','DFMGEN','Sounds','Music_ON','Fonts1step'])fs.writeFileSync(path.join(data,'DME_'+n+'.pack'),'fixture');
  const journal=()=>JSON.parse(fs.readFileSync(receipt,'utf8'));
  let layer='HIGHDPIAWARE',alive=false,fail=false,paired=true,starts=0;
  const originalData=fs.readdirSync(data);
  const fake={
    execFileSync(tool,args){
      if(tool==='reg.exe'){
        if(args[0]==='query')return 'Empire.exe    REG_SZ    '+layer;
        assert.equal(args[0],'add');layer=args[args.indexOf('/d')+1];return '';
      }
      if(tool==='tasklist.exe')return alive&&args.includes('IMAGENAME eq Empire.exe')?'"Empire.exe","1"':'';
      assert.equal(tool,path.join(local,'EmpireBorderless.exe'));assert.equal(args[0],'geometry');
      return '2194 1234 3840 2160 168';
    },
    spawn(tool,args){
      const child=new EventEmitter();child.unref=()=>{};
      if(tool===path.join(steam,'Steam.exe')){
        starts++;
        assert.deepEqual(args,['-applaunch','10500']);assert.equal(layer,'~ DPIUNAWARE');
        assert.equal(digest(fs.readFileSync(user)),journal().mods);
        assert.equal(digest(fs.readFileSync(prefs)),journal().scaled);
        const text=fs.readFileSync(prefs,'utf16le');
        assert(text.includes('x_res 2194;')&&text.includes('y_res 1234;'));
        assert(text.includes('gfx_unit_scale '+(paired?'3':'0')+';'));
        assert(text.includes('limitless_ammo '+(paired?'false':'true')+';'));
        const adjusted=paired&&['uppland','replies','showcase'].includes(key);
        assert(text.includes('gfx_shadermodel '+(adjusted?'1':'0')+';'));
        assert(text.includes('gfx_low_quality_shaders '+(adjusted?'false':'true')+';'));
        assert.equal(fs.existsSync(target),paired);
        if(paired){
          assert.equal(journal()[key].created.length,m.items.length);
          pair.inspect(journal()[key],data,preferences,true);
          assert(fs.readFileSync(user,'utf16le').startsWith('mod '+file+';\r\nmod DME_campaign.pack;'));
          assert.equal(fs.readdirSync(preferences).length,m.items.length-1);
        }else assert.equal(journal()[key],undefined);
        if(fail)throw Error('synthetic Steam failure');
        alive=true;queueMicrotask(()=>child.emit('spawn'));
      }else{
        assert.equal(tool,path.join(local,'EmpireBorderless.exe'));assert.equal(args[0],'watch');
        queueMicrotask(()=>{alive=false;child.emit('exit',0);});
      }
      return child;
    }
  };
  const modules={'node:child_process':fake,'node:fs':fs,'node:path':path,'node:assert/strict':assert,
    'node:crypto':require('node:crypto'),'node:timers/promises':{setTimeout:async()=>{}},
    'node:events':require('node:events'),['../research/'+family+'/session.cjs']:session};
  const restricted=name=>{assert(Object.hasOwn(modules,name),name);return modules[name];};
  const source=fs.readFileSync(path.resolve(__dirname,'../../display/play.cjs'),'utf8');
  const exercise=compileFunction(source+'\nreturn {play,restore};',['require','module','__dirname','process','console']);
  const {play,restore}=exercise(restricted,{exports:{}},display,{env:{APPDATA:app,'ProgramFiles(x86)':root}},{log(){},warn(){}});
  function clean(){
    assert.equal(layer,'HIGHDPIAWARE');
    assert.deepEqual(fs.readdirSync(data),originalData);assert.deepEqual(fs.readdirSync(preferences),[]);
    assert(!fs.existsSync(user)&&!fs.existsSync(receipt)&&!alive);
    assert(fs.readFileSync(prefs).equals(original));assert.equal(fs.readFileSync(save,'utf8'),'Keep original');
  }
  fs.writeFileSync(user,'external');
  await assert.rejects(play(mode),/mod list already/);assert.equal(starts,0);
  assert.equal(fs.readFileSync(user,'utf8'),'external');fs.unlinkSync(user);
  await play(mode);clean();
  fail=true;await assert.rejects(play(mode),/synthetic Steam failure/);clean();
  fail=false;paired=false;await play();clean();
  assert.equal(starts,3);
  // Recover a persisted partial transaction as if the process ended before Steam.
  const kit=pair.prepare(root,data,preferences);
  const prior=fs.readdirSync(local).find(f=>f.startsWith('closed-')&&
      JSON.parse(fs.readFileSync(path.join(local,f)))[key]);
  const interrupted=JSON.parse(fs.readFileSync(path.join(local,prior)));
  interrupted[key]=kit.journal;interrupted.layerPending=true;
  // Previous runs share the same originals, but have separate during snapshots.
  const scaled=require('../../display/play.cjs').settings(original,[2194,1234,3840,2160,168],mode);
  fs.writeFileSync(path.join(local,'preferences.during'),scaled);fs.writeFileSync(prefs,scaled);
  layer='~ DPIUNAWARE';
  assert.throws(()=>pair.stage(kit,data,preferences,()=>{
    fs.writeFileSync(receipt,JSON.stringify(interrupted));
    throw Error('interrupt');
  }),/interrupt/);
  alive=true;assert.throws(restore,/Close Empire/);assert(fs.existsSync(receipt)&&fs.existsSync(target));
  alive=false;restore();clean();
  console.log('Borderless transaction • '+key+', original display, simulated Steam failure, busy game and interrupted recovery passed.');
}
module.exports={test};
