// Standalone profile tool. Preview by default. Uses no downloads or registry settings.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const profiles={
  // Leave rendering quality, camera controls and resize behavior alone.
  'alt-tab':{x_res:1920,y_res:1080,x_pos:128,y_pos:40,gfx_fullscreen:false,fix_window_pos:false},
  '4k':{x_res:3840,y_res:2160,gfx_fullscreen:true,gfx_aa:0,gfx_ssao:false,gfx_depth_of_field:false},
  'dual':{x_res:3200,y_res:1800,x_pos:160,y_pos:100,gfx_fullscreen:false,fix_res:false,fix_window_pos:false,
          gfx_aa:0,gfx_ssao:false,gfx_depth_of_field:false,ui_mouse_scroll:false},
  'compact':{x_res:1920,y_res:1080,x_pos:40,y_pos:30,gfx_fullscreen:false,fix_res:false,fix_window_pos:false,
          gfx_aa:0,gfx_ssao:false,gfx_depth_of_field:false,ui_mouse_scroll:false},
  'readable':{x_res:2560,y_res:1440,x_pos:150,y_pos:100,gfx_fullscreen:false,fix_res:false,fix_window_pos:false,
          gfx_aa:0,gfx_ssao:false,gfx_depth_of_field:false,ui_mouse_scroll:false}
};
const pref='preferences.empire_script.txt', script='user.empire_script.txt';
const scripts=path.join(process.env.APPDATA||'.','The Creative Assembly','Empire','scripts');
function decode(buf){
  const enc=buf[0]===255&&buf[1]===254?'utf16le':buf[1]===0?'utf16le':'utf8';
  const text=buf.toString(enc);
  assert.ok(buf.equals(Buffer.from(text,enc))&&!text.includes('\0'),'Unrecognized encoding');
  return {text,enc};
}
function profile(raw,name){
  const {text,enc}=decode(raw);
  let result=text;
  const diff=[];
  if(name==='forts'){
    const modLine=String.raw`^[ \t]*mod[ \t]+["']?PACK\.pack["']?[ \t]*;[ \t]*(?:(?:#|\/\/)[^\r\n]*)?(?=\r?$)`;
    const find=pack=>new RegExp(modLine.replace('PACK',pack),'gim');
    const src=text.replace(/^\uFEFF/,'');
    assert.equal(src.match(find('DME_darthmod'))?.length,1,'No prepared DarthMod list. Use manual launch first.');
    assert.equal(src.match(find('DME_Forts_OFF'))?.length,1,'Expected exactly one DME_Forts_OFF entry. No edit needed if already absent.');
    result=text.slice(0,text.length-src.length)+src.replace(find('DME_Forts_OFF'),'');
    diff.push('Skip only DME_Forts_OFF.pack in this generated list.');
  }else{
    assert.ok(Object.hasOwn(profiles,name),'Choose alt-tab, 4k, dual, readable, compact or forts.');
    for(const [k,v] of Object.entries(profiles[name])){
      const rx=new RegExp('^([\\t \\uFEFF]*'+k+'[ \\t]+)([^;\\r\\n]+)(;)', 'gm');
      assert.equal(result.match(rx)?.length,1,'Expected one '+k);
      result=result.replace(rx,(_,prefix,old,suffix)=>{
        if(old!==String(v))diff.push(k+'   '+old+' -> '+v);
        return prefix+v+suffix;
      });
    }
  }
  return {bytes:Buffer.from(result,enc),diff};
}
function run(dir,action,name){
  assert.ok(['preview','apply','restore'].includes(action));
  assert.ok(name==='forts'||Object.hasOwn(profiles,name));
  const file=path.join(dir,name==='forts'?script:pref);
  const bak=file+'.svea-backup', staged=file+'.svea-applied';
  if(!fs.existsSync(file))throw Error('Missing '+file+'. Prepare the profile in DarthMod first.');
  const raw=fs.readFileSync(file);
  if(action==='preview')return profile(raw,name).diff;
  if(action==='apply'){
    const {bytes,diff}=profile(raw,name);
    if(bytes.equals(raw))return ['Already set'];
    assert.ok(!fs.existsSync(bak)&&!fs.existsSync(staged),'Restore the previous profile first.');
    fs.writeFileSync(bak,raw,{flag:'wx'});
    fs.writeFileSync(staged,bytes,{flag:'wx'});
    assert.ok(fs.readFileSync(file).equals(raw),'Profile changed during preparation.');
    fs.writeFileSync(file,bytes);
    assert.ok(fs.readFileSync(file).equals(bytes));
    return [...diff,'Backup: '+bak];
  }
  const previous=fs.readFileSync(bak),applied=fs.readFileSync(staged);
  let restored=previous;
  if(!raw.equals(previous)&&!raw.equals(applied)){
    assert.notEqual(name,'forts','Launcher list changed. Check .svea-backup. Refusing to overwrite a new list.');
    // Retain unrelated changes made while playing, even if the file was reformatted.
    const original=decode(previous).text,active=decode(applied).text,{text,enc}=decode(raw);
    let merged=text;
    for(const k of new Set(Object.values(profiles).flatMap(p=>Object.keys(p)))){
      const re=new RegExp('^([\\t \\uFEFF]*'+k+'[ \\t]+)([^;\\r\\n]+)(;)','gm');
      const one=s=>{
        const hits=[...s.matchAll(re)];
        assert.ok(hits.length<=1,'Repeated setting '+k);
        return hits[0]?.[2];
      };
      const before=one(original),after=one(active);
      if(before===after)continue;
      const now=one(merged);
      // Empire can save a new position after a drag. Preserve it without
      // blocking a return to fullscreen. Negative offsets are valid too.
      if((k==='x_pos'||k==='y_pos')&&now!==after&&/^-?\d+$/.test(now))continue;
      assert.ok(now===before||now===after,'Conflicting change to '+k+'. Check .svea-backup before restoring.');
      merged=merged.replace(re,(_,prefix,_v,end)=>prefix+before+end);
    }
    restored=Buffer.from(merged,enc);
  }
  assert.ok(fs.readFileSync(file).equals(raw),'The source changed during restore.');
  if(!raw.equals(restored))fs.writeFileSync(file,restored);
  assert.ok(fs.readFileSync(file).equals(restored));
  fs.unlinkSync(staged); fs.unlinkSync(bak);
  return ['Restored '+file];
}
module.exports={profile,run,profiles};
if(require.main===module){
  const [action='preview',name='dual']=process.argv.slice(2);
  try{
    if(action!=='preview'){
      require('./coordination/lock.cjs').claim('profile');
      const {execFileSync}=require('node:child_process');
      const result=execFileSync('tasklist.exe',['/FI','IMAGENAME eq Empire.exe','/FO','CSV','/NH'],{encoding:'utf8'});
      assert.ok(!/Empire\.exe/i.test(result),'Close Empire before making a change.');
    }
    console.log(run(scripts,action,name).join('\n'));
  }catch(e){console.error(e.message);process.exitCode=1}
}
