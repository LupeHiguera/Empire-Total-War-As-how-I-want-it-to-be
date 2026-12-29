'use strict';
// Rebuild the current geometry and material candidates in memory, or inspect a
// supplied assembled file. No manifest shortcuts and no installer dependency.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os');
const {catalog}=require('../../animation/audit.cjs');
const {header}=require('../../animation/clips.cjs');
const {read,unpack,digest}=require('../../../coordination/variant.cjs');
const {game}=require('../../company/local.cjs');
const {footprints}=require('./coverage.cjs');
const api=require('../../../build.cjs');
const names={rank:'euro_line_infantry',gren:'euro_grenadiers',captain:'euro_officer1',
  lieutenant:'euro_officer2',ensign:'euro_officer_mid',fife:'euro_musician1',drum:'euro_musician2'};
const roles=Object.keys(names);
const materials=['diffuse','normal','gloss_map'];
const archives=['main','anim','models','patch','patch2','patch3','patch4','patch5',
  ...['campaign','BSM_ON','Navy','Forts_OFF','darthmod','Custom','SkinPack','UnitsPack','AUM','HUDTRANS',
    'DFMGEN','Sounds','Music_ON','Fonts1step'].map(n=>'DME_'+n)];
const lower=s=>s.toLowerCase().replaceAll('/','\\');
const model=role=>'svea_upl_'+role;
const sheet=stem=>'unitmodels\\textures\\'+stem;
const mesh=(stem,lod)=>'unitmodels\\'+stem+'_lod'+lod+'.variant_weighted_mesh';
const baseKey=(role,lod)=>mesh(names[role],lod);
const fittedKey=(role,lod)=>mesh(['rank','captain','ensign'].includes(role)?model(role):names[role],lod);
const reference='animations\\reference\\tpose.anim';
const dbPattern=/^db\\(warscape_animated(_lod)?|battle_personalities|unit_stats_land)_tables\\/;
function inspectMesh(b){
  let pos=8;
  assert.equal(b.readUInt32LE(0),0x12345678);assert.equal(b.readUInt32LE(4),1);
  const u=()=>{const a=b.readUInt32LE(pos);pos+=4;return a};
  const text=()=>{const len=b.readUInt16LE(pos)*2;pos+=2;const a=b.toString('utf16le',pos,pos+len);pos+=len;return a};
  const params={};
  for(const width of [1,4])for(let n=u();n;n--){
    const key=text(),values=Array.from({length:width},(_,j)=>b.readFloatLE(pos+4*j));pos+=4*width;
    assert(values.every(Number.isFinite));params[key]=values;
  }
  const material=digest(b.subarray(0,pos));
  const parts=Array.from({length:u()},()=>({name:text(),count:u(),ni:u()}));
  assert.equal(new Set(parts.map(p=>p.name.toLowerCase())).size,parts.length);
  for(const part of parts){
    assert.equal(u(),part.count);
    const start=pos;
    part.inf=new Set();
    part.uv=Array.from({length:part.count},()=>{
      const values=Array.from({length:8},(_,j)=>b.readFloatLE(pos+j*4));
      assert(values.every(Number.isFinite));
      pos+=32;
      const n=u();assert(n===1||n===2,part.name+' influence count');
      let weight=0;
      for(let j=0;j<n;j++){
        const joint=u();assert(joint<41);
        part.inf.add(joint);
        const xyz=Array.from({length:7},(_,k)=>b.readFloatLE(pos+4*k));pos+=28;
        assert(xyz.every(Number.isFinite)&&xyz[6]>=0&&xyz[6]<=1.0001);
        weight+=xyz[6];
      }
      assert(Math.abs(weight-1)<.0001,part.name+' influence sum');
      pos+=16;
      return values.slice(0,2);
    });
    part.vertices=b.subarray(start,pos);
    assert.equal(u(),part.ni);assert.equal(part.ni%3,0);
    const begin=pos;
    part.indices=Array.from({length:part.ni},u);
    assert(part.indices.every(n=>n<part.count));
    part.indexData=b.subarray(begin,pos);
  }
  assert.equal(u(),0);assert.equal(pos,b.length);
  return {parts,params,material};
}
function joinParts(ref,fit,role,lod,coverage){
  const src=inspectMesh(ref),dst=inspectMesh(fit);
  assert.equal(src.material,dst.material);
  for(const k of ['offsetu0','offsetu1','offsetv0','offsetv1'])assert.equal(dst.params[k][0],0,k+' UV offset');
  assert.deepEqual(dst.parts.map(p=>p.name),src.parts.map(p=>p.name),role+' LOD '+lod+' order');
  const faces=[],hats=[];
  let triangles=0;
  for(const [i,p] of dst.parts.entries()){
    const old=src.parts[i];
    assert(p.vertices.subarray(0,old.vertices.length).equals(old.vertices),p.name+' vertex mismatch');
    assert(p.indexData.subarray(0,old.indexData.length).equals(old.indexData),p.name+' index mismatch');
    const trim=role==='rank'&&lod<=3&&p.name==='euro_tricorne_hat01'||
      ['captain','ensign'].includes(role)&&/_body\d+$/i.test(p.name);
    if(trim){
      assert(p.count>old.count&&p.ni>old.ni);
      assert(p.indices.slice(old.ni).every(n=>n>=old.count),p.name+' joined to native triangle');
    }else{assert.equal(p.count,old.count);assert.equal(p.ni,old.ni)}
    if(/hat/i.test(p.name))hats.push(p.name.slice(-2));
    if(!/head|eye|hair|teeth/i.test(p.name))continue;
    for(let j=0;j<p.ni;j+=3){
      coverage.record([p.uv[p.indices[j]],p.uv[p.indices[j+1]],p.uv[p.indices[j+2]]]);
      triangles++;
    }
    if(/head/i.test(p.name))faces.push({id:p.name.slice(-2),vertices:p.count,bones:[...p.inf].sort((a,b)=>a-b),
      uv:digest(JSON.stringify(p.uv)).slice(0,16)});
  }
  assert.equal(faces.length,role==='gren'&&lod===4?1:4);
  if(role==='rank'){
    assert.equal(hats.length,lod===4?1:5);
    if(lod===4)assert(ref.equals(fit));
  }
  return {lod,faces,hats,triangles,parts:dst.parts.length};
}
function readTables(files){
  const records=[...files].filter(([k])=>dbPattern.test(k)).map(([name,data])=>({name,data}));
  const table=(t,fmt)=>api.fragments(t,records,fmt).map(e=>e.row);
  const models=table('warscape_animated','sss'),lods=table('warscape_animated_lod','ssfs');
  const people=table('battle_personalities','sssss'),land=table('unit_stats_land',api.formats.unit_stats_land);
  assert.deepEqual([models.length,lods.length,people.length,land.length],[7,28,5,12]);
  assert.equal(new Set(land.map(r=>r[0])).size,12);
  const routes=new Map(people.map(([id,who,action,equip,type])=>[id,[who,action,equip,type]]));
  const commands={captain:['officer','officer','officer'],lieutenant:['officer','officer','officer'],
    drum:['drummer','drummer','drummer'],fife:['flutist','flutist','flutist'],ensign:['standard_bearer','standard_bearer','standard_bearer']};
  for(const [role,[motion,equipment,type]] of Object.entries(commands)){
    assert.deepEqual(routes.get('svea_upl_cmd_'+role),[model(role),'personality_'+motion,'euro_'+equipment,type]);
  }
  for(const r of land){
    const [,year,n]=r[0].match(/^svea_u(1712|1775)_([1-6])$/);
    const middle=n%3===2;
    assert.deepEqual(r.slice(4,7).map(k=>routes.get(k)[0]),
      [middle?'captain':'lieutenant',n%3===1?'fife':'drum','ensign'].map(model));
    assert.equal(r[7],model(year==='1712'||middle?'rank':'gren'));
    assert.equal(r[9],year==='1712'&&middle?'man_pike':'man_musket');
  }
  return {models,lods,ids:[...routes.keys(),...land.map(r=>r[0])]};
}
function candidate(file){
  if(file){
    const bytes=read(file),files=unpack(bytes);
    assert(![...files.keys()].some(k=>/^fx\\|\.(hlsl|fx)$/.test(k)));
    return {files,...readTables(files),archive:digest(bytes)};
  }
  const {maps,models,lods}=require('../wardrobe.cjs').wardrobe();
  const hats=require('../native-dress.cjs').nativeDress(game);
  const {meshes}=require('../command/baldric.cjs').coats(game);
  return {files:new Map([...maps,...hats,...meshes]),models,lods,ids:[],archive:null};
}
function audit(file){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  const {files,models,lods,ids,archive}=candidate(file);
  const required=new Set([reference,'fx\\weighted.fx']);
  for(const role of roles){
    for(let i=1;i<=4;i++)required.add(baseKey(role,i));
    for(const tag of ['','_sweden'])for(const type of materials)required.add(sheet(names[role])+tag+'_'+type+'.dds');
  }
  const fds=[];
  try{
    const records=catalog(api,game,archives,fds,k=>required.has(k)||dbPattern.test(k)||k.includes('svea_upl_'));
    const privateConflicts=records.filter(r=>r.key.includes('svea_upl_'));assert.equal(privateConflicts.length,0);
    const original=k=>records.find(r=>r.pack==='models'&&r.key===k);
    const keys=[...roles.map(model),...ids,...lods.map(r=>r[0])].map(s=>Buffer.from(s,'utf16le'));
    const database=records.filter(r=>dbPattern.test(r.key));
    for(const row of database){
      const b=row.read();
      for(const key of keys)assert.equal(b.indexOf(key),-1,'Existing identifier in '+row.pack+' '+row.key);
    }
    const skeleton=header(records.find(r=>r.pack==='anim'&&r.key===reference).read()).bones;
    assert.equal(skeleton.length,41);assert.equal(skeleton[19].name,'Head');
    assert.deepEqual(skeleton.slice(22,25).map(b=>b.name),['Brow','Eyes','Jaw']);
    const shaders=records.filter(r=>r.key==='fx\\weighted.fx').map(r=>{
      const program=r.read().toString('latin1');
      assert(/float2\(\s*v\.position0_and_u\.w,\s*v\.position1_and_v\.w\s*\)/.test(program));
      for(const map of ['diffuse','normal','gloss'])assert(program.includes('tex2D(s_'+map+'_map, v.texture_uv'));
      return r.pack;
    });
    assert.deepEqual(shaders,['main','patch']);
    const clips=[...files.keys()].filter(k=>k.startsWith('animations\\'));
    if(file)assert.deepEqual(clips,['animations\\men\\musket\\mus_hg_kills\\mus-hg_kill_high_01.anim']);
    for(const k of clips)assert.deepEqual(header(files.get(k)).bones,skeleton);
    const rows=[];
    assert.equal(new Set(lods.map(r=>r[0])).size,28);
    for(const role of roles){
      const route=models.filter(r=>r[0]===model(role));
      assert.equal(route.length,1);
      assert.equal(lower(route[0][1]),sheet(model(role)));assert.equal(route[0][2],'animation');
      const levels=lods.filter(r=>r[3]===model(role));
      assert.equal(levels.length,4);
      const coverage=footprints(),parts=[];
      for(const [j,distance] of [5,10,15,0].entries()){
        const lod=j+1,k=lower(levels.find(r=>r[2]===distance)[1]);
        assert.equal(k,fittedKey(role,lod));
        const ref=original(baseKey(role,lod)).read();
        if(k===baseKey(role,lod)){
          assert(!files.has(k));
          for(const r of records.filter(e=>e.key===k))assert(r.read().equals(ref),r.pack+' overrides '+k);
        }
        parts.push(joinParts(ref,files.get(k)||ref,role,lod,coverage));
      }
      const surfaces=[];
      for(const type of materials){
        const suffix='_'+type+'.dds';
        const ref=original(sheet(names[role])+'_sweden'+suffix)||original(sheet(names[role])+suffix);
        const k=lower(route[0][1])+suffix;
        assert(files.has(k)&&!files.has(lower(route[0][1])+'_sweden'+suffix));
        surfaces.push({...coverage.compare(ref.read(),files.get(k),type),native:ref.key});
      }
      rows.push({role,parts,surfaces});
    }
    const totals=Object.fromEntries(['bilinear','roundedUV','wide3','wide7'].map(test=>[
      test,rows.flatMap(r=>r.surfaces).reduce((n,r)=>n+r.changed[test],0)]));
    assert.equal(totals.bilinear,0,'Face or teeth material changed');
    assert.equal(totals.roundedUV,0,'Material changed near half-precision facial coordinates');
    return {archive,checkedArchives:archives.length,dbFragments:database.length,shaders,clips,rows,totals};
  }finally{fds.forEach(fd=>fs.closeSync(fd))}
}
module.exports={audit,inspectMesh};
if(require.main===module){
  const {archive,checkedArchives,dbFragments,rows}=audit(process.env.SVEA_IDENTITY_PACK);
  console.log(archive||'Current source only. Supply SVEA_IDENTITY_PACK to verify assembled DB links.');
  console.log(checkedArchives,'archives,',dbFragments,'DB fragments');
  const parts=rows.flatMap(r=>r.parts);
  console.log(parts.length,'LODs,',parts.reduce((n,p)=>n+p.faces.length,0),'heads,',
    parts.reduce((n,p)=>n+p.triangles,0),'head triangles');
  for(const {role,parts,surfaces} of rows){
    const counts=Object.keys(surfaces[0].changed).map(k=>k+'='+surfaces.reduce((s,r)=>s+r.changed[k],0));
    console.log(role,parts.map(p=>p.faces.map(f=>f.id.slice(-1)).join('')).join('/'),counts.join(' '));
  }
}
