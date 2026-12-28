// Offline comparison of animation references. Only summary data leaves this module.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {header,idleMotion,markers}=require('./clips.cjs');
const project=path.resolve(__dirname,'../..');
const stock=['anim','main','patch','patch2','patch3','patch4','patch5'];
const mod=['DME_UnitsPack','DME_darthmod'];
const normalize=s=>s.replaceAll('/','\\').toLowerCase();
const clean=s=>s.replace(/\/\/.*$/gm,'').trim();
const distinct=a=>[...new Set(a)];
const tablePrefix='animations\\animation_tables\\';
const fragmentPrefix='animations\\battleconfiguration\\';

function catalog(api,root,packs,handles,select) {
  const records=[];
  for(const pack of packs){
    const fd=fs.openSync(path.join(root,pack+'.pack'),'r');
    handles.push(fd);
    const read=(at,n)=>{
      assert(n<=16*1024*1024,'Unexpectedly large animation entry');
      const b=Buffer.alloc(n);
      assert.equal(fs.readSync(fd,b,0,n,at),n,'Incomplete animation entry');
      return b;
    };
    const h=read(0,24);
    let at=24+h.readUInt32LE(12)+h.readUInt32LE(20);
    // Reuse the builder's PFH0 checks. Seek past all unrelated files.
    for(const {name,size} of api.entries(pack,root,true)){
      const key=normalize(name), offset=at;
      if(select?select(key,pack):key.startsWith('animations\\') && /\.(txt|anim)$/.test(key)){
        records.push({pack,key,read:()=>read(offset,size)});
      }
      at+=size;
    }
    assert.equal(at,fs.fstatSync(fd).size);
  }
  return records;
}

function tables(text) {
  return [...clean(text).matchAll(/\banimation_table\s+(\w+)\s*\{([^{}]*)\}/gi)].map(([,name,body])=>({
    name,fragments:[...body.matchAll(/\bfragment\s+(\w+)/gi)].map(m=>m[1]),
    signature:body.toLowerCase().replace(/\s/g,'')
  }));
}

function actions(text){
  const result=[];
  for(const raw of clean(text).split(/\r?\n/)){
    const line=raw.trim();
    if(!line || /^version\s+1$/i.test(line))continue;
    const cancel=line.match(/^(\w+)\s+cancel\s*$/i);
    if(cancel){result.push({slot:cancel[1],cancel:true});continue;}
    const match=line.match(/^(\w+)\s+filename\s*=\s*"([^"]+\.anim)"/i);
    assert(match,'Unknown animation entry format');
    const blend=line.match(/\bblend_in_time\s*=\s*([^,\s]+)/i);
    const value=blend?Number(blend[1]):null;
    assert(value===null || (Number.isFinite(value)&&value>=0),'Invalid blend');
    result.push({slot:match[1],clip:normalize(match[2]),blend:value,
      signature:normalize(line).replace(/\s+/g,' ')});
  }
  return result;
}

function comparison(records){
  const index=new Map(records.map(r=>[r.key,r]));
  function fetch(key){const file=index.get(key);assert(file,'Missing '+key);return file;}
  const cache=new Map();
  function stats(key,idle=false){
    if(!cache.has(key)){
      const b=fetch(key).read();
      const {hz,seconds,frames}=header(b);
      cache.set(key,idle?idleMotion(b):{hz,seconds,frames});
    }
    if(idle&&!cache.get(key).hipY)cache.set(key,idleMotion(fetch(key).read()));
    return cache.get(key);
  }
  function inspect(fragment){
    const source=fetch(fragmentPrefix+fragment+'_fragment.txt');
    const refs=actions(source.read().toString('utf8'));
    const slots=new Map();
    for(const entry of refs){
      const {slot,clip}=entry;
      if(!slots.has(slot))slots.set(slot,[]);
      if(clip)stats(clip,/^STAND(_TRAINED)?(_IDLE_\d+)?$/.test(slot));
      slots.get(slot).push(entry);
    }
    const references=refs.filter(a=>a.clip);
    return {source:source.pack,slots,refs:references.length,uniqueClips:distinct(references.map(x=>x.clip)).length,
      cancelled:refs.length-references.length};
  }
  function summary(list){
    const refs=list.filter(r=>r.clip);
    return {references:refs.length,variants:distinct(refs.map(r=>r.clip)).length,
      blends:distinct(refs.map(r=>r.blend)),seconds:distinct(refs.map(r=>stats(r.clip).seconds)),
      cancelled:list.length-refs.length};
  }
  function motion(source){
    return [...source.slots].filter(([k])=>/^STAND(_TRAINED)?(_IDLE_\d+)?$/.test(k)).map(([slot,list])=>{
      const clips=distinct(list.filter(r=>r.clip).map(r=>r.clip));
      const measures=clips.map(c=>stats(c,true));
      const max=(k,field)=>measures.length?Math.max(...measures.map(m=>m[k][field])):null;
      return {slot,...summary(list),families:distinct(clips.map(c=>c.split('\\')[2])),
        maxHipRange:max('hipY','range'),maxHipStep:max('hipY','maxStep'),maxLowerFootRange:max('lowerFootY','range'),
        maxLowerFootStep:max('lowerFootY','maxStep'),maxHipEndGap:max('hipY','endGap')};
    });
  }
  const parts={};
  for(const key of ['musket','swordsman_movement','musician','drummer','officer','standard_bearer']){
    parts[key]=inspect(key);
  }
  if(index.has(fragmentPrefix+'swordsman_officer_fragment.txt'))parts.swordsman_officer=inspect('swordsman_officer');
  const fragments=Object.fromEntries(Object.entries(parts).map(([name,{slots,...rest}])=>[name,{...rest,slots:slots.size}]));
  const idles=Object.fromEntries(Object.entries(parts).map(([name,part])=>[name,motion(part)]));
  const tags=clip=>markers(fetch(clip).read());
  return {parts,summary,stats,tags,fragments,idles,clips:cache.size};
}

function compareMusket(a,b){
  const left=a.parts.musket.slots, right=b.parts.musket.slots;
  const slots={};
  for(const key of distinct([...left.keys(),...right.keys()])){
    const x=left.get(key)||[],y=right.get(key)||[];
    const same=field=>JSON.stringify(x.map(r=>r[field]))===JSON.stringify(y.map(r=>r[field]));
    slots[key]={stock:a.summary(x),dme:b.summary(y),sameOrderedReferences:same('clip'),sameCommands:same('signature')};
  }
  const combat={};
  for(const family of ['CHARGE_COMBAT','COMBAT','ATTACK']){
    const relevant=Object.keys(slots).filter(k=>new RegExp('^'+family+'_\\d+$').test(k));
    combat[family]={slots:relevant.length,changed:relevant.filter(k=>!slots[k].sameCommands)};
  }
  const pairs=[];
  for(let n=1;n<=6;n+=2){
    const keys=[n,n+1].map(i=>'CHARGE_COMBAT_'+i);
    const clips=keys.map(key=>{
      const rows=right.get(key);
      assert.equal(rows.length,1,key);
      return rows[0].clip;
    });
    const [first,second]=clips.map(c=>b.stats(c));
    pairs.push({keys,pairedNames:clips[0].endsWith('_a.anim')&&clips[0].replace(/_a\.anim$/,'_b.anim')===clips[1],
      seconds:[first.seconds,second.seconds],sameFrameGrid:first.hz===second.hz&&first.frames===second.frames});
  }
  const tags={};
  for(const slot of ['COMBAT_READY_TO_AIM','AIM','FIRE','KNEEL_FIRE','COMBAT_READY_TO_RELOAD_1','MISFIRE',
    'ATTACK_1','ATTACK_2',...pairs.flatMap(p=>p.keys)]){
    const read=(list,part)=>list.get(slot).map(r=>part.tags(r.clip));
    tags[slot]={stock:read(left,a),dme:read(right,b)};
  }
  return {slots,combat,pairs,tags};
}

function wallComparison(custom,b){
  const read=name=>{
    const file=custom.find(e=>e.key===fragmentPrefix+name+'_fragment.txt');
    assert(file,name);
    const refs=actions(file.read().toString('utf8'));
    const map=new Map(refs.map(r=>[r.slot,r]));
    assert.equal(map.size,refs.length,'Multiple Uppland assignments in the same wall slot');
    return map;
  };
  const guard=read('uplmx_sabre'), line=read('uplmx_front');
  assert.deepEqual([...guard.keys()].sort(),[...line.keys()].sort());
  return [...guard].map(([slot,entry])=>{
    const idle=slot.endsWith('_IDLE');
    const a=b.stats(entry.clip,idle),c=b.stats(line.get(slot).clip,idle);
    return {slot,guardSeconds:a.seconds,lineSeconds:c.seconds,sameFrameGrid:a.frames===c.frames&&a.hz===c.hz,
      ...(slot.endsWith('_THRUST_1')?{guardTags:b.tags(entry.clip),lineTags:b.tags(line.get(slot).clip)}:{}),
      ...(idle?{guardMotion:a,lineMotion:c}:{})};
  });
}

function links(api,uppland){
  const people=api.fragments('battle_personalities',[...api.patch5,...api.db,...uppland],'sssss').map(r=>r.row);
  const extras=api.fragments('unit_stats_land',uppland), costs=api.fragments('units',uppland);
  const base=['euro_line_infantry_sweden','Osterbottens'].map(id=>api.unique(api.land,id));
  function role(id){
    const rows=people.filter(r=>r[0]===id);
    assert(rows.length && distinct(rows.map(r=>JSON.stringify(r))).length===1,'Unresolved role '+id);
    const [,model,animation,equipment,type]=rows[0];
    return {id,type,model,animation,equipment};
  }
  const roster=[...base,...extras].map(({row})=>({
    id:row[0],animation:row[9],entity:row[8],drill:row[40],training:row[41],
    officer:role(row[4]),musicianSlot:role(row[5]),standard:role(row[6])
  }));
  let control=null;
  if(extras.length){
    const ids=['uplmx_review2','uplmx_review6'];
    const [a,b]=ids.map(id=>api.unique(extras,id).row);
    control={ids,earlyCosts:ids.map(id=>api.unique(costs,id).row[4]),
      differentLandFields:a.flatMap((v,i)=>v===b[i]?[]:[i])};
  }
  return {roster,control};
}

function findMenu(){
  if(!fs.existsSync(path.join(project,'.git')))return null;
  const paths=execFileSync('git',['-C',project,'worktree','list','--porcelain','-z'],{encoding:'utf8',windowsHide:true});
  const dirs=paths.split('\0').filter(x=>x.startsWith('worktree '))
    .map(x=>path.join(x.slice(9),'local','swedish-line','mixed'))
    .filter(dir=>fs.existsSync(path.join(dir,'Uppland_Menu.pack')));
  assert(dirs.length<=1,'Multiple Uppland_Menu packs. Supply a single models directory as the second argument.');
  return dirs[0]||null;
}

function audit({includeMenu=true}={}){
  const api=require('../../build.cjs');
  const root=process.argv[2]||path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Steam','steamapps','common','Empire Total War','data');
  const menu=includeMenu?(process.argv[3]||findMenu()):null;
  const handles=[];
  try{
    const base=catalog(api,root,stock,handles), overlays=catalog(api,root,mod,handles);
    const custom=menu?catalog(api,menu,['Uppland_Menu'],handles):[];
    const {roster,control}=links(api,menu?api.entries('Uppland_Menu',menu):[]);
    const definitions=[...base,...overlays,...custom].filter(e=>e.key.startsWith(tablePrefix))
      .flatMap(e=>tables(e.read().toString('utf8')).map(t=>({...t,pack:e.pack,file:e.key.split('\\').at(-1)})));
    const used=distinct(roster.flatMap(r=>[r.animation,r.officer.animation,r.musicianSlot.animation,r.standard.animation]));
    const all=new Set([...base,...overlays,...custom].map(e=>e.key));
    const routes={};
    for(const name of used){
      const candidates=definitions.filter(d=>d.name===name);
      assert(candidates.length,'No animation table for '+name);
      const identities=distinct(candidates.map(c=>c.signature));
      routes[name]=candidates.map(c=>{
        for(const frag of c.fragments)assert(all.has(fragmentPrefix+frag+'.txt'),'Unknown fragment '+frag);
        return {pack:c.pack,file:c.file,variant:identities.indexOf(c.signature)+1,fragments:c.fragments};
      });
    }
    const collisions=[];
    for(const a of overlays.filter(r=>r.pack===mod[0])){
      const b=overlays.find(r=>r.pack===mod[1]&&r.key===a.key);
      if(b&&!a.read().equals(b.read()))collisions.push(a.key.split('\\').at(-1));
    }
    const muskets=overlays.filter(e=>e.key===fragmentPrefix+'musket_fragment.txt');
    assert.equal(muskets.length,2);
    assert(muskets[0].read().equals(muskets[1].read()),'Musket configuration differs between DME packs');
    const a=comparison(base),b=comparison([...base,...overlays]);
    if(control)control.wall=wallComparison(custom,b);
    return {
      scope:'Static local file comparison. Runtime priority, blending, orders, terrain, animation selection and gameplay are unmeasured.',
      packs:{stock,mod,uppland:!!menu},roster,control,routes,collisions,
      stock:{fragments:a.fragments,clips:a.clips,idles:a.idles},
      dme:{fragments:b.fragments,clips:b.clips,idles:b.idles},
      musket:compareMusket(a,b)
    };
  } finally {for(const fd of handles)fs.closeSync(fd);}
}
module.exports={audit,actions,tables,catalog};
