'use strict';
// Resolve the unit, the equipment names and the actual rigid attachments
// separately. An item named in a table is not a record of a battle.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const api=require('../../../build.cjs');
const archive=require('../../../coordination/variant.cjs');
const {catalog}=require('../../animation/audit.cjs');
const {mods,motionKey}=require('../build.cjs');
const coat=require('./coat.cjs');
const {rigid,attachment}=require('../fitted/fit.cjs');
const {len,sub}=require('../motion.cjs');
const types=['plug','ring','socket'];
const required=['euro_musket',...types.map(t=>t+'_bayonet')];
const rows=(key,entries,fmt)=>api.fragments(key,entries.map(e=>({name:e.key,data:e.read()})),fmt).map(e=>e.row);
const tag=r=>[r[9],r[10],r[33],r[38]];
const armed=['man_musket','x_euro_musket','plug_bayonet','foot_bayonet'];
const likeLine=r=>armed.every((v,i)=>tag(r)[i]===v);

function itemLayout({pack,read}){
  // The DME overlay declares 146 and ends after 146 strings. The other
  // two declare 76 and end after 152 strings. Never read through EOF,
  // silently repair a header or claim which layout the game consumes.
  const b=read();
  assert(b.length>=5&&b.length<=16384&&b[0]===1);
  const n=b.readUInt32LE(1),values=[];
  for(let at=5;at<b.length;){
    assert(at+2<=b.length);
    const end=at+2+2*b.readUInt16LE(at);
    assert(end<=b.length&&end>at+2&&end-at<=130);
    const v=b.toString('utf16le',at+2,end);
    assert.match(v,/^\w+$/);
    values.push(v);at=end;
  }
  const overlay=pack==='DME_UnitsPack';
  assert.deepEqual([n,values.length],overlay?[146,146]:[76,152]);
  for(const id of required){
    const i=values.indexOf(id);
    assert(i>=0&&i%2===0&&values[i+1]===id,'Missing adjacent equipment names');
  }
  return {declared:n,strings:values.length};
}

function endpoint(part){
  assert.equal(part.bone,1,'Expected Weapon1');
  assert(part.indices.length>0&&part.indices.length%3===0);
  const ids=[...new Set(part.indices)];
  const vertices=ids.map(i=>{
    const v=part.vertices[i].weights;
    assert(v.length===1&&v[0].id===1&&v[0].w===1);
    assert(v[0].p.length===3&&v[0].p.every(Number.isFinite));
    return v[0].p;
  });
  const ordered=vertices.slice().sort((a,b)=>b[0]-a[0]);
  // The point occurs twice across the UV seam. It is a single position.
  assert(ordered.length>=3&&ordered[0][0]>1.5&&ordered[0][0]<1.8);
  assert.deepEqual(ordered[0],ordered[1]);
  assert(ordered[1][0]-ordered[2][0]>.03,'Ambiguous blade tip');
  return {point:ordered[0],vertices,ids};
}

function inspectEquipment(root,base,handles){
  const names=['main','models','patch','patch2','patch3','patch4','patch5',...mods];
  const entries=catalog(api,root,names,handles,k=>k===rigid||k.startsWith('db\\warscape_equipment_')||
    k.startsWith('db\\warscape_animated_lod_tables\\')||/^unitmodels\\euro_(?:line_infantry|grenadiers)_lod[1-4]\.variant_weighted_mesh$/.test(k));
  const pick=type=>entries.filter(e=>e.key.startsWith('db\\warscape_equipment_'+type+'_tables\\'));
  assert.deepEqual(tag(base.row.row),armed);
  assert.equal(base.row.row[0],'euro_line_infantry_sweden');
  const grenadier=api.unique(api.land,'euro_grenadiers').row;
  assert.deepEqual(tag(grenadier),armed);
  const themed=rows('warscape_equipment_themes',pick('themes'),'s?????').filter(r=>r[0]===armed[1]);
  assert.equal(themed.length,5);
  assert(themed.every(r=>r[1]==='euro_musket'));
  const items=pick('items');
  assert.deepEqual(items.map(e=>e.pack),['main','patch','DME_UnitsPack']);
  const counts=items.map(itemLayout);
  const enable=api.get('technology_effects_junction','ssf');
  for(const name of required.slice(1)){
    const key='military_army_'+name;
    assert.equal(api.fragments('technologies').filter(r=>r.row[0]===key).length,1);
    assert.deepEqual(enable.filter(r=>r[1]==='enable_'+name),[[key,'enable_'+name,1]]);
  }
  const attacks=base.stock.filter(a=>/\brifle_bayonet\b/.test(a.signature));
  assert.deepEqual(attacks.map(a=>a.slot),['ATTACK_1']);
  assert(!base.stock.some(a=>/\b(plug|ring|socket)_bayonet\b/.test(a.signature)));
  const equipment=entries.filter(e=>e.key===rigid);
  assert.deepEqual(equipment.map(e=>e.pack),['models']);
  const mesh=equipment[0].read();
  assert.equal(archive.digest(mesh),'67899024bb48d600c8386aee496495a4ffa065b9625a904be0a22348ac49aa06');
  const mounts=Array.from({length:6},(_,i)=>{
    const m=attachment(mesh,'rigid_equip_euro_musket0'+(i+1));
    assert.equal(m.bone,1);
    return Math.max(...m.vertices.map(v=>v.weights[0].p[0]));
  });
  assert(mounts.every(x=>x>1.27&&x<1.28));
  const blades=types.map(t=>endpoint(attachment(mesh,'rigid_equip_gen_'+t+'_bayonet01')));
  assert.deepEqual(blades.map(d=>d.ids.filter((v,i)=>len(sub(d.vertices[i],d.point))<1e-8).sort((a,b)=>a-b)),
    [[4,11],[15,23],[18,36]]);
  const coats=coat.load(entries,mesh,base.row.row[7],grenadier[7]);
  return {blades,coats,clipKey:attacks[0].clip,summary:{themes:themed.length,counts,muskets:mounts.length,
    sameTag:api.land.filter(e=>likeLine(e.row)).length,land:api.land.length,actions:base.stock.length}};
}

// The optional exhibition uses a shared clip. Only verify the local revision.
// Never change a card, a manifest, a launcher or a selected build.
function showcase(clipKey,coats,base,takes,folder=path.resolve(__dirname,'../../../local/coordination/showcase')){
  const file=path.join(folder,'manifest.json');
  if(!fs.existsSync(file))return null;
  const stat=fs.lstatSync(file);
  assert(stat.isFile()&&stat.size<1024*1024);
  const {revision,items}=JSON.parse(fs.readFileSync(file,'utf8'));
  assert.match(revision,/^[0-9a-f]{16}$/);
  const name='Svea_Uppland_Showcase_TEST.pack';
  const matches=items.filter(i=>i.target===name);
  assert.equal(matches.length,1);
  const [item]=matches;
  assert.equal(item.local,name);
  const directory=path.join(folder,revision);
  assert.equal(fs.realpathSync(directory),directory);
  const bytes=archive.read(path.join(directory,name));
  assert.equal(bytes.length,item.size);
  assert.equal(archive.digest(bytes),item.sha256);
  const files=archive.unpack(bytes);
  assert.deepEqual([...files.keys()].filter(k=>k.startsWith('animations\\')),[clipKey]);
  assert(files.get(clipKey).equals(archive.unpack(takes[0].pack).get(motionKey)),'Exhibition has a different motion');
  const db=[...files].filter(([k])=>k.startsWith('db\\')).map(([name,data])=>({name,data}));
  const land=api.fragments('unit_stats_land',db).map(r=>r.row);
  const {formations}=require('../../showcase/plan.cjs');
  const cards=formations.flatMap(f=>f.cards);
  assert.deepEqual(land.map(r=>r[0]),cards.map(c=>c.id));
  const mix={Muskets:0,Grenadiers:0,Pikes:0};
  for(const [i,c] of cards.entries()){
    const r=land[i];
    assert(Object.hasOwn(mix,c.role));
    mix[c.role]++;
    assert.deepEqual(tag(r),tag(api.unique(api.land,c.from).row));
    assert.equal(likeLine(r),c.role!=='Pikes');
    assert.equal(r[7],c.role==='Grenadiers'?'svea_upl_gren':'svea_upl_rank');
  }
  assert.deepEqual(mix,{Muskets:6,Grenadiers:4,Pikes:2});
  coat.checkRank(files,coats.checks);
  const gren=api.fragments('warscape_animated_lod',db,'ssfs').map(r=>r.row).filter(r=>r[3]==='svea_upl_gren');
  assert.deepEqual(gren.map(r=>r[1].toLowerCase().replaceAll('/','\\')).sort(),coats.gren.keys);
  for(const key of coats.gren.keys)assert(!files.has(key));
  const {summary:rehearsal}=require('./uppland.cjs').plan(files,base,[takes[0].pack,takes[3].pack]);
  return {revision,mix,rehearsal};
}
module.exports={types,inspectEquipment,endpoint,itemLayout,showcase};
