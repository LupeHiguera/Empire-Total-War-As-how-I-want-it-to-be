// Generate two private, mutually exclusive configurations and one original motion.
// Never start Empire, deploy packs or change the user profile.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const api=require('../../build.cjs');
const {catalog,tables,actions}=require('../animation/audit.cjs');
const {decode,encode}=require('../../animation/codec.cjs');
const archive=require('../../coordination/variant.cjs');
const {author}=require('./motion.cjs');
const {validate}=require('./validate.cjs');
const {u32,str,fragments,unique,land}=api;
const home=path.resolve(__dirname,'../../local/melee');
const root=process.argv[2]||path.join(process.env['ProgramFiles(x86)']||'C:/Program Files (x86)','Steam','steamapps/common/Empire Total War/data');
const target='euro_line_infantry_sweden',alias='svea_bayonet_01',fragment=alias+'_fragment';
const configs='animations\\battleconfiguration\\',definitions='animations\\animation_tables\\';
const dbKey='db\\unit_stats_land_tables\\000_'+alias,tableKey=definitions+alias+'.txt',fragmentKey=configs+fragment+'.txt';
const slot='ATTACK_1',motionKey='animations\\men\\musket\\'+alias+'\\recover.anim';
const cuesKey=motionKey+'_sound_event';
const packs=['anim','main','patch','patch2','patch3','patch4','patch5','sounds_animation_triggers'];
const mods=['campaign','BSM_ON','Navy','Forts_OFF','darthmod','Custom','SkinPack','UnitsPack','AUM','HUDTRANS',
  'DFMGEN','Sounds','Music_ON','Fonts1step'].map(n=>'DME_'+n).filter(n=>fs.existsSync(path.join(root,n+'.pack')));

function source(handles){
  const records=catalog(api,root,[...packs,...mods],handles,key=>
    key.startsWith('animations\\')||key.startsWith('db\\unit_stats_land_tables\\'));
  const paths=new Set(records.map(e=>e.key));
  for(const key of paths)assert(!key.includes(alias),key);
  for(const e of records){
    if(e.key.startsWith('db\\')&&mods.includes(e.pack))assert.equal(e.pack,'DME_darthmod','Inspect overlapping land data.');
  }
  const matching=key=>records.filter(e=>e.key===key);
  const read=(key,pack)=>{
    const hits=matching(key).filter(e=>e.pack===pack);
    assert.equal(hits.length,1,key);
    return hits[0].read();
  };
  const definitionsUsed=records.filter(e=>e.key.startsWith(definitions)&&e.key.endsWith('.txt'))
    .flatMap(e=>tables(e.read().toString('latin1')));
  assert(!definitionsUsed.some(d=>d.name===alias||d.fragments.includes(fragment)));
  const signatures=new Set(definitionsUsed.filter(d=>d.name==='man_musket').map(d=>d.signature));
  assert.equal(signatures.size,1,'Ambiguous musket tables');
  const table=Buffer.from(['version 1','','animation_table '+alias,'{','  skeleton_type man',
    '  fragment man_common_fragment',
    ...['musket_death_fragment','climb_fragment',fragment].map(k=>'  fragment '+k+' default_equipment_display = primary_weapon, ambient'),
    '}',''].join('\r\n'));
  assert(signatures.has(tables(table.toString())[0].signature.replace(fragment,'musket_fragment')));
  const baseKey=configs+'musket_fragment.txt';
  const text=read(baseKey,'DME_darthmod').toString('latin1');
  assert(text===read(baseKey,'DME_UnitsPack').toString('latin1'));
  const stock=actions(text),attacks=stock.filter(row=>row.slot===slot);
  assert.equal(stock.length,475);
  assert.equal(attacks.length,1);
  const attack=attacks[0];
  assert.match(attack.signature,/\bequipment_usage\s*=\s*rifle_bayonet\b/);
  assert.deepEqual(matching(attack.clip).map(r=>r.pack),['anim']);
  // Decode the one incoming pose for the static rig and attachment constraints.
  // No source sequence, vertices, textures, sound or video leave the archive.
  const spec=decode(read(attack.clip,'anim'),true);
  assert.deepEqual(spec.events,[['IMPACT_TIME','0.73'],['IMPACT_POSITION','0.37','2.01','2.14']]);
  const cues=read(attack.clip+'_sound_event','patch');
  const older=read(attack.clip+'_sound_event','sounds_animation_triggers');
  const audioTiming=[716,770,1519,1913],triggerParts=[u32(1),u32(audioTiming.length)];
  const ids=[];
  for(const b of [cues,older]){
    assert.equal(b.length,40);assert.equal(b.readUInt32LE(0),1);assert.equal(b.readUInt32LE(4),4);
    assert.deepEqual(audioTiming.map((_,i)=>Math.round(1000*b.readFloatLE(8+i*8))),audioTiming);
    ids.push(audioTiming.map((_,i)=>b.readUInt32LE(12+i*8)));
  }
  // Retain patch metadata on the new path, including the patch's rattle ID.
  // There are no sound samples in a timing table.
  ids[0].forEach((id,i)=>{
    const t=Buffer.alloc(4);t.writeFloatLE(cues.readFloatLE(8+i*8));
    triggerParts.push(t,u32(id));
  });
  const triggers=Buffer.concat(triggerParts);
  assert(triggers.equals(cues));
  const cueDifferences=audioTiming.filter((_,i)=>ids[0][i]!==ids[1][i]);
  const row=unique(land,target);
  assert.equal(row.version,2);
  assert.deepEqual([9,33,38,40,41].map(i=>row.row[i]),['man_musket','plug_bayonet','foot_bayonet','drill_set_infantry_line','trained']);
  const faction=fragments('units_to_exclusive_faction_permissions',[...api.patch5,...api.db],'ssb')
    .map(r=>r.row).filter(r=>r[0]===target&&r[2]).map(r=>r[1]);
  assert.deepEqual([...new Set(faction)],['sweden']);
  assert(!land.some(e=>e.row[9]===alias));
  const raw=row.source.data;
  const db=Buffer.concat([raw.subarray(0,9),u32(1),raw.subarray(row.start,row.spans[9]),str(alias),raw.subarray(row.spans[10],row.end)]);
  const trialText=text.replace(/^([ \t]*ATTACK_1[ \t]+filename\s*=\s*")[^"]+(")/m,
    (_,prefix,suffix)=>prefix+motionKey.replaceAll('\\','/')+suffix);
  return {spec,stock,table,db,text,trialText,paths,row,triggers,audioTiming,cueDifferences};
}

function verify(payload,base,trial){
  const {stock,table,db,row,paths,triggers}=base;
  assert.deepEqual([...payload.keys()],[dbKey,tableKey,fragmentKey,...(trial?[motionKey,cuesKey]:[])]);
  for(const key of payload.keys())assert(!paths.has(key));
  assert(payload.get(dbKey).equals(db));
  assert(payload.get(tableKey).equals(table));
  const rows=fragments('unit_stats_land',[{name:dbKey,data:payload.get(dbKey)}]);
  assert.deepEqual(rows.map(r=>r.row),[row.row.with(9,alias)]);
  const list=actions(payload.get(fragmentKey).toString('latin1'));
  assert.equal(stock.length,list.length);
  let redirects=0;
  for(const [i,item] of list.entries()){
    assert(paths.has(item.clip)||payload.has(item.clip));
    if(trial&&item.slot===slot){
      assert.equal(item.clip,motionKey);
      assert.equal(item.signature,stock[i].signature.replace(stock[i].clip,motionKey));
      redirects++;
    }else assert.deepEqual(item,stock[i]);
  }
  assert.equal(redirects,Number(trial));
  if(trial)assert(payload.get(cuesKey).equals(triggers));
}

function save(file,b){
  const destination=path.join(home,file);
  if(fs.existsSync(destination)){
    assert(fs.lstatSync(destination).isFile());
    if(fs.readFileSync(destination).equals(b))return;
  }
  const tmp=destination+'.'+require('node:crypto').randomUUID()+'.tmp';
  fs.writeFileSync(tmp,b,{flag:'wx'});fs.renameSync(tmp,destination);
}
// A second offline comparison uses the same isolated equipment, database
// row, private names, single action slot and cue bytes as this trial.
function trialBytes(base,generated){
  return archive.pack(new Map([[dbKey,base.db],[tableKey,base.table],
    [fragmentKey,Buffer.from(base.trialText,'latin1')],[motionKey,generated],[cuesKey,base.triggers]]));
}
function build(){
  const handles=[];
  let base;
  try{base=source(handles);}finally{for(const fd of handles)fs.closeSync(fd);}
  const motion=author(base.spec);
  const generated=encode(base.spec,motion.frames);
  const mandatory=[[dbKey,base.db],[tableKey,base.table]];
  const control=archive.pack(new Map([...mandatory,[fragmentKey,Buffer.from(base.text,'latin1')]]));
  const trial=trialBytes(base,generated);
  assert.deepEqual(archive.diff(control,trial),{changed:[fragmentKey],added:[motionKey,cuesKey],removed:[]});
  verify(archive.unpack(control),base,false);verify(archive.unpack(trial),base,true);
  const verified=validate(base.spec,motion,decode(generated));
  fs.mkdirSync(home,{recursive:true});
  assert(!fs.lstatSync(home).isSymbolicLink());
  const files=[];
  for(const [mode,bytes] of [['Control',control],['Trial',trial]]){
    const file='Svea_Bayonet_'+mode+'_TEST.pack';
    save(file,bytes);
    const back=archive.read(path.join(home,file));
    assert(back.equals(bytes));verify(archive.unpack(back),base,mode==='Trial');
    files.push({file,sha256:archive.digest(back),bytes:back.length});
  }
  const player=fs.readFileSync(path.join(__dirname,'review.html'),'utf8');
  const manifest={target,alias,slot,field:9,files,scanned:[...packs,...mods],commands:base.stock.length,
    cuesMs:base.audioTiming,alternateCueIdAtMs:base.cueDifferences,metrics:verified.metrics,
    scope:'Local files only. Timing and rig tests are offline. No claims about engine selection, collisions, sounds or damage.'};
  const view=fs.readFileSync(path.join(__dirname,'view.js'),'utf8');
  save('review.html',Buffer.from(player.replace('/*MOTION*/',JSON.stringify(verified)).replace('/*VIEW*/',()=>view)));
  save('manifest.json',Buffer.from(JSON.stringify(manifest,null,2)+'\n'));
  return manifest;
}
module.exports={build,source,verify,home,motionKey,fragmentKey,trialBytes,mods:[...mods]};
if(require.main===module)console.log(build().metrics);
