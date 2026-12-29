// Build nine alternative local mod packs. Neither installation nor launch is part
// of this command. No animation bytes or other media are read into the builder.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {actions,tables}=require('./audit.cjs');
const api=require('../../build.cjs');
const {entries,fragments,unique,land,u32,str,hash}=api;
const data=process.argv[2]||path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Steam','steamapps','common','Empire Total War','data');
const out=path.resolve(__dirname,'../../local/animation/line-transitions');
const target='Osterbottens',alias='svea_ost_motion',fragment=alias+'_fragment';
const tableDir='animations\\animation_tables\\',fragDir='animations\\battleconfiguration\\';
const tablePath=tableDir+alias+'.txt',fragPath=fragDir+fragment+'.txt';
const dbPath='db\\unit_stats_land_tables\\000_'+alias;
const oldFragment=fragDir+'musket_fragment.txt';
const internal=[tablePath,fragPath,dbPath];
const modes=['Control','Charge','Walk','FireBlend','ReloadBlend','KneelLong','KneelShort','MatchedLong','MatchedShort'];
const matching={
  MatchedLong:['COMBAT_READY_KNEEL_TO_KNEEL_RELOAD','mus_gkneel_to_kreload_fast','mus_gkneel_to_kreload_01'],
  MatchedShort:['KNEEL_RELOAD_TO_COMBAT_READY_KNEEL','mus_kreload_to_gkneel','mus_kreload_to_gkneel_fast']
};
const fireSlots=['FIRE','KNEEL_FIRE'];
const reloadSlots=['COMBAT_READY_TO_RELOAD_1','COMBAT_READY_TO_RELOAD_2'];
const kneel='KNEEL_RELOAD';
const walkSlots=['WALK_TRAINED_1','WALK_TRAINED_2','WALK_TRAINED_3'];
const normalized=s=>s.toLowerCase().replaceAll('/','\\');
const samePath=(a,b)=>!path.relative(path.resolve(a),path.resolve(b));
const stem=mode=>'Svea_OsterMotion_'+mode+'_TEST';
assert(!samePath(data,out),'The trial directory must be separate from Empire data');
assert(!fs.existsSync(out)||!fs.lstatSync(out).isSymbolicLink(),'Unexpected output link');

// Use build.cjs to validate the archive structure and index. Seek over all
// unrelated files. The only payloads read by this helper are text configs.
function inspect(pack,root,wanted){
  const index=entries(pack,root,true);
  const fd=fs.openSync(path.join(root,pack+'.pack'),'r');
  const config=new Map();
  try{
    let pos=fs.fstatSync(fd).size-index.reduce((sum,r)=>sum+r.size,0);
    for(const {name,size} of index){
      const key=normalized(name);
      if(wanted(key)){
        assert(key.endsWith('.txt') && size>0 && size<=1024*1024 && !config.has(key),key);
        const bytes=Buffer.alloc(size);
        assert.equal(fs.readSync(fd,bytes,0,size,pos),size);
        config.set(key,bytes.toString('latin1'));
      }
      pos+=size;
    }
    return {index,config};
  } finally {fs.closeSync(fd);}
}

function sources(reserved=''){
  const stock=['anim','main','patch','patch2','patch3','patch4','patch5'];
  const mod=['campaign','BSM_ON','Navy','Forts_OFF','darthmod','Custom','SkinPack','UnitsPack',
    'AUM','HUDTRANS','DFMGEN','Sounds','Music_ON','Fonts1step'].map(n=>'DME_'+n);
  const tablesBySource=[],musket={},paths=new Set(),checked=[];
  for(const pack of [...stock,...mod]){
    if(mod.includes(pack)&&!['DME_darthmod','DME_UnitsPack'].includes(pack)&&
       !fs.existsSync(path.join(data,pack+'.pack')))continue;
    const {index,config}=inspect(pack,data,k=>k===oldFragment||(k.startsWith(tableDir)&&k.endsWith('.txt')));
    checked.push(pack);
    for(const entry of index){
      const key=normalized(entry.name);
      assert(!internal.includes(key),'Existing private path in '+pack);
      if(reserved)assert(!key.includes(reserved),'Private animation path in use');
      if(key.endsWith('.anim')||key.startsWith(fragDir))paths.add(key);
      if(mod.includes(pack)&&pack!=='DME_darthmod')
        assert(!key.startsWith('db\\unit_stats_land_tables\\'),'Review additional land overrides in '+pack);
    }
    for(const [key,text] of config){
      if(reserved)assert(!text.toLowerCase().includes(reserved),'Private animation identifier in use');
      if(key===oldFragment){musket[pack]=text;continue;}
      for(const d of tables(text)){
        assert(d.name.toLowerCase()!==alias&&!d.fragments.some(s=>s.toLowerCase()===fragment),'Existing private key');
        if(d.name==='man_musket')tablesBySource.push({pack,key,text,d});
      }
    }
  }
  assert.deepEqual(Object.keys(musket).sort(),['DME_UnitsPack','DME_darthmod','anim']);
  assert(musket.DME_UnitsPack===musket.DME_darthmod,'Musket command sources disagree');
  assert.equal(new Set(tablesBySource.map(x=>x.d.signature)).size,1,'Review alternative man_musket declarations');
  const cores=tablesBySource.filter(e=>e.pack==='DME_darthmod');
  assert.equal(cores.length,1);
  const [{text,d}]=cores;
  assert.equal(d.fragments.filter(n=>n==='musket_fragment').length,1);
  for(const name of d.fragments)assert(paths.has(fragDir+name+'.txt'),name);
  const blocks=text.match(/^[\t ]*animation_table[\t ]+man_musket\s*\{[^{}]*\}/gm);
  assert.equal(blocks?.length,1);
  const privateBlock=blocks[0].replace(/\bman_musket\b/,alias).replace(/\bmusket_fragment\b/,fragment);
  const table='version 1\r\n\r\n'+privateBlock+'\r\n';
  assert(!land.some(x=>normalized(x.row[9])===alias));
  const owner=fragments('units_to_exclusive_faction_permissions',[...api.patch5,...api.db],'ssb')
    .map(r=>r.row).filter(r=>r[0]===target&&r[2]).map(r=>r[1]);
  assert.deepEqual([...new Set(owner)],['sweden']);
  const source=unique(land,target),field=9;
  assert.equal(source.version,2);
  assert.equal(source.row[field],'man_musket');
  assert.equal(source.row[40],'drill_set_infantry_line');
  assert.equal(source.row[41],'trained');
  const original=source.source.data;
  const db=Buffer.concat([original.subarray(0,9),u32(1),original.subarray(source.start,source.spans[field]),
    str(alias),original.subarray(source.spans[field+1],source.end)]);
  return {base:musket.DME_darthmod,stock:musket.anim,table,db,source,paths,checked,signature:d.signature};
}

function changes({base,stock}){
  assert(!/[^\x00-\x7f]/.test(base+stock));
  const charge=base.replace(/^([\t ]*CHARGE[\t ]+.*?blend_in_time[\t ]*=[\t ]*)0\.25([\t ]*)$/gm,(_,before,after)=>before+'0.5'+after);
  const added=[];
  let walk=base;
  for(const key of walkSlots){
    const row=new RegExp('^[\\t ]*'+key+'[\\t ]+filename[^\\r\\n]*','gm');
    const old=base.match(row),pool=stock.match(row);
    assert.equal(old?.length,2);
    assert.equal(pool?.length,5);
    const extra=pool.filter(line=>!old.some(prev=>actions(prev)[0].clip===actions(line)[0].clip));
    assert.equal(extra.length,3);
    added.push(...extra);
    const pair=old.join('\r\n');
    assert.equal(walk.split(pair).length,2);
    walk=walk.replace(pair,()=>[...old,...extra].join('\r\n'));
  }
  assert.equal(added.length,9);
  const restored=added.reduce((text,line)=>text.replace('\r\n'+line,''),walk);
  assert(restored===base,'Unexpected edits outside added walks');
  assert(charge.replace(/^([\t ]*CHARGE[\t ]+.*?blend_in_time[\t ]*=[\t ]*)0\.5([\t ]*)$/gm,(_,before,after)=>before+'0.25'+after)===base,'Unexpected edit outside charge');
  // Change only the numeric blend in the two named commands. Compare with
  // the stock action independently when reading the complete pack back.
  const fire=base.replace(/^([\t ]*(?:FIRE|KNEEL_FIRE)[\t ]+.*?blend_in_time[\t ]*=[\t ]*)0\.5([\t ]*)$/gm,
    (_,before,after)=>before+'0'+after);
  const reload=base.replace(/^([\t ]*COMBAT_READY_TO_RELOAD_[12][\t ]+.*?blend_in_time[\t ]*=[\t ]*)0\.65([\t ]*)$/gm,
    (_,before,after)=>before+'0.25'+after);
  const pair=base.match(/^[\t ]*KNEEL_RELOAD[\t ]+filename[^\r\n]*\r\n/gm);
  assert.equal(pair?.length,2);
  assert.equal(new Set(pair).size,2);
  assert(pair.every(line=>/\bspecial\s*=\s*musket_ramrod\s*$/.test(line)));
  const long=base.replace(pair[1],''),short=base.replace(pair[0],'');
  const variants={Control:base,Charge:charge,Walk:walk,FireBlend:fire,ReloadBlend:reload,KneelLong:long,KneelShort:short};
  for(const [name,[slot,from,to]] of Object.entries(matching)){
    const source=name==='MatchedLong'?long:short;
    const line=new RegExp('^'+slot+'[\\t ]+filename[^\\r\\n]*','gm');
    assert.equal(source.match(line)?.length,1);
    variants[name]=source.replace(line,row=>row.replace(new RegExp(from+'(?=\\.anim")','i'),to));
    assert.notEqual(variants[name],source);
  }
  return variants;
}

function assemble({table,db},body){
  const payload=[Buffer.from(table,'latin1'),Buffer.from(body,'latin1'),db];
  const ix=Buffer.concat(internal.flatMap((k,i)=>[u32(payload[i].length),Buffer.from(k+'\0')]));
  return Buffer.concat([Buffer.from('PFH0'),u32(3),u32(0),u32(0),u32(3),u32(ix.length),ix,...payload]);
}

function verifyCommands(mode,src,text){
  const old=actions(src.base),stock=actions(src.stock),next=actions(text);
  assert.equal(old.length,475);
  assert(modes.includes(mode));
  const single=/^(?:Matched|Kneel)(?:Short|Long)$/.test(mode);
  assert.equal(next.length,mode==='Walk'?484:single?474:475);
  assert(!next.some(r=>!r.clip||!src.paths.has(r.clip)),'Missing or invalid clip reference');
  const selected=(rows,key)=>rows.filter(a=>a.slot===key);
  const charge=selected(next,'CHARGE');
  assert.equal(charge.length,5);
  assert(charge.every(a=>a.blend===(mode==='Charge' ? 0.5 : 0.25)));
  assert(selected(old,'CHARGE').every(a=>a.blend===.25));
  assert.equal(selected(stock,'CHARGE').length,5);
  assert(selected(stock,'CHARGE').every(a=>a.blend===.5));
  assert.deepEqual(charge.map(a=>a.clip),selected(old,'CHARGE').map(a=>a.clip));
  for(const key of walkSlots){
    const refs=selected(next,key);
    const pool=selected(mode==='Walk'?stock:old,key);
    assert.deepEqual(refs.map(a=>a.clip),pool.map(a=>a.clip));
    assert.equal(new Set(refs.map(a=>a.clip)).size,mode==='Walk'?5:2);
    assert(refs.every(a=>a.blend===.25));
  }
  for(const [keys,version,original,restored] of [[fireSlots,'FireBlend',.5,0],[reloadSlots,'ReloadBlend',.65,.25]]){
    for(const key of keys){
      const a=selected(old,key),b=selected(stock,key),c=selected(next,key);
      assert.deepEqual([a.length,b.length,c.length],[1,1,1]);
      assert.equal(a[0].blend,original);
      assert.equal(b[0].blend,restored);
      assert.equal(a[0].clip,b[0].clip);
      assert.deepEqual(c[0],mode===version?b[0]:a[0]);
    }
  }
  const both=selected(old,kneel),choice=selected(next,kneel);
  assert.equal(both.length,2);
  assert.deepEqual(selected(stock,kneel),[both[0]]);
  assert(both[1].clip.endsWith('\\mus_kreload_fast.anim'));
  assert(both.every(r=>/\bspecial\s*=\s*musket_ramrod$/.test(r.signature)));
  assert.deepEqual(choice,single?[both[Number(mode.endsWith('Short'))]]:both);
  if(single){
    const expected=old.filter(r=>r!==both[Number(mode.endsWith('Long'))]);
    if(Object.hasOwn(matching,mode)){
      const [slot,from,to]=matching[mode];
      const oldRow=selected(expected,slot)[0];
      assert(oldRow.clip.endsWith('\\'+from+'.anim'));
      const update=s=>s.replace(from+'.anim',to+'.anim');
      const revised={...oldRow,clip:update(oldRow.clip),signature:update(oldRow.signature)};
      // The same equipment directive, blend duration, slot and directory must survive.
      assert(revised.clip.endsWith('\\'+to+'.anim'));
      expected[expected.indexOf(oldRow)]=revised;
    }
    assert.deepEqual(next,expected);
  }
  const unchanged=r=>!(mode==='Charge'&&r.slot==='CHARGE')&&!(mode==='Walk'&&walkSlots.includes(r.slot))&&
    !(mode==='FireBlend'&&fireSlots.includes(r.slot))&&!(mode==='ReloadBlend'&&reloadSlots.includes(r.slot))&&
    !(single&&r.slot===kneel)&&r.slot!==matching[mode]?.[0];
  assert.deepEqual(next.filter(unchanged).map(a=>a.signature),old.filter(unchanged).map(a=>a.signature));
  return {directives:next.length,chargeBlend:charge[0].blend,walkVariants:walkSlots.map(k=>selected(next,k).length),
    fireBlend:selected(next,'FIRE')[0].blend,reloadBlend:selected(next,reloadSlots[0])[0].blend,
    kneelOptions:choice.map(a=>a.clip===both[0].clip?'long':'short')};
}

function verifyPack(src,mode,body,bytes){
  const basename=stem(mode);
  const {index,config}=inspect(basename,out,k=>k.endsWith('.txt'));
  assert.deepEqual(index.map(e=>e.name),internal,'Unexpected pack member');
  assert.equal(config.size,2);
  const readTable=config.get(tablePath);
  assert.equal(readTable,src.table);
  const declaration=tables(readTable);
  assert.equal(declaration.length,1);
  assert.equal(declaration[0].name,alias);
  assert.equal(declaration[0].signature.replace(fragment,'musket_fragment'),src.signature);
  const readText=config.get(fragPath);
  assert(readText===body,'Config readback mismatch');
  const summary=verifyCommands(mode,src,readText);
  const rows=fragments('unit_stats_land',entries(basename,out));
  assert.equal(rows.length,1);
  const r=rows[0];
  assert.equal(r.version,2);
  const expected=src.source.row.slice();
  expected[9]=alias;
  assert.deepEqual(r.row,expected);
  assert.deepEqual(r.source.data,src.db);
  const file=basename+'.pack';
  const disk=fs.readFileSync(path.join(out,file));
  assert(disk.equals(bytes));
  assert.deepEqual([4,8,12,16].map(i=>disk.readUInt32LE(i)),[3,0,0,3]);
  return {file,sha256:hash(disk),...summary};
}

function build(){
  const src=sources(),configs=changes(src);
  for(const mode of modes)verifyCommands(mode,src,configs[mode]);
  // Wrong label, a dropped command, or a second experimental change must fail.
  assert.throws(()=>verifyCommands('Control',src,configs.Charge));
  assert.throws(()=>verifyCommands('Charge',src,configs.Walk));
  assert.throws(()=>verifyCommands('Walk',src,configs.Walk.replace(/^WALK_TRAINED_1[^\r\n]*/m,'')));
  assert.throws(()=>verifyCommands('Charge',src,configs.Charge.replace(/^FIRE[\t ]/m,'MISSING ')));
  assert.throws(()=>verifyCommands('FireBlend',src,configs.ReloadBlend));
  assert.throws(()=>verifyCommands('KneelLong',src,configs.KneelShort));
  for(const name of Object.keys(matching)){
    const original=name.replace('Matched','Kneel');
    assert.throws(()=>verifyCommands(name,src,configs[original]));
    assert.throws(()=>verifyCommands(original,src,configs[name]));
  }
  assert.throws(()=>verifyCommands('KneelShort',src,configs.KneelShort.replaceAll('musket_ramrod','wrong_equipment')));
  assert.throws(()=>verifyCommands('ReloadBlend',src,configs.ReloadBlend.replace('blend_in_time = 0.25','blend_in_time = 5.25')));
  fs.mkdirSync(out,{recursive:true});
  const save=(name,bytes)=>{
    const file=path.join(out,name);
    if(fs.existsSync(file)){
      assert(fs.lstatSync(file).isFile(),'Refusing a link or directory in the trial output');
      if(fs.readFileSync(file).equals(bytes))return;
    }
    const tmp=file+'.'+require('node:crypto').randomUUID()+'.tmp';
    fs.writeFileSync(tmp,bytes,{flag:'wx'});
    fs.renameSync(tmp,file);
  };
  const trials=modes.map(mode=>{
    const bytes=assemble(src,configs[mode]);
    save(stem(mode)+'.pack',bytes);
    return verifyPack(src,mode,configs[mode],bytes);
  });
  const manifest={target,alias,field:9,original:src.source.row[9],core:api.expected,
    scanned:src.checked,internal,trials,scope:'Single regiment, every instance of its row. One trial at a time. Effective priority and playback require in-game verification.'};
  assert.equal(new Set(trials.map(t=>t.sha256)).size,modes.length);
  save('manifest.json',Buffer.from(JSON.stringify(manifest,null,2)+'\n'));
  console.log('Österbottens • nine uninstalled private configurations passed readback. Only land field 9 redirects to a private table.');
  for(const t of trials)console.log(t.file+' | '+t.directives+' commands | charge '+t.chargeBlend+' | walks '+t.walkVariants.join('/')+
    ' | fire '+t.fireBlend+' | ready to reload '+t.reloadBlend+' | kneel '+t.kneelOptions.join('/'));
  console.log('Local outputs in local/animation/line-transitions. No runtime behavior tested.');
}
module.exports={sources,changes,verifyCommands};
if(require.main===module)build();
