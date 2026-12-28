'use strict';
// Optional isolated diagnostic derived from the linked team's own Plates build.
// No changes to the authoring checkout or to the lead's selected launcher.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {worktrees}=require('../../coordination/lock.cjs');
const {pathToFileURL}=require('node:url');
const archive=require('../../coordination/variant.cjs');
const api=require('../../build.cjs'),{tables,actions}=require('../animation/audit.cjs');
const {save}=require('./local.cjs');
const names=require('./names.cjs');
const platesHash='3295b0f33f45bd20c9c8ec4268fc7d830ddb7708c3a72990ed1bf2a356e77d71';
const creditsHash='4246211428476cee53b75674db56b90b37442d26daf388fe86d57a36f6f3062e';
const loc='text\\uplmx_battle.loc';
const table='animations\\animation_tables\\uplmx_sabre.txt',plain=table.replace('_sabre','_plain');
const roles='battle_personalities',permissions='units_to_exclusive_faction_permissions';
const abilities='unit_to_unit_abilities_junctions';
const formats={units:api.formats.units,unit_stats_land:api.formats.unit_stats_land,
  [roles]:'sssss',[permissions]:'ssb',[abilities]:'ss'};
const reference='uplmx_review2';
const trials=[
  [697,'First officer',4,'euro_officer2','Use the first command slot from 696. Two installed records disagree on his weapon.'],
  [698,'Drummer',5,'euro_drummer1','Keep the captain and flag. Change just the second officer to the drummer from 696.'],
  [699,'Flag bearer',6,'euro_standard_bearer','Change just the ensign to the bearer from 696. Inspect the flag during a turn.'],
  [701,'Lieutenant control',5,'uplmx_plain_guard','Remove the lieutenant’s explicit wall fragment. Compare with 692.'],
  [702,'Captain control',4,'uplmx_plain_captain','First officer uses the private foot table without the wall fragment. Compare with 703.'],
  [703,'Captain wall',4,'uplmx_wall_captain','Same first officer as 702, with the 27 explicit sabre wall commands.']
];
function source(){
  const owners=worktrees().filter(r=>fs.existsSync(path.join(r,'display/uppland.cjs')));
  if(!owners.length)return null;
  assert.equal(owners.length,1,'Multiple Uppland worktrees. Identify the intended test build.');
  const dir=path.join(owners[0],'local/swedish-line/mixed');
  const b=archive.read(path.join(dir,'Uppland_Plates.pack'));
  assert.equal(archive.digest(b),platesHash,'Review a changed Plates source before rebuilding');
  const credits=archive.read(path.join(dir,'Uppland_Plates-CREDITS.md'));
  assert.equal(archive.digest(credits),creditsHash,'Check the updated artwork attribution');
  const strip=path.join(dir,'plates-native.png');
  const proof=fs.existsSync(strip)&&fs.lstatSync(strip).isFile()?pathToFileURL(strip).href:null;
  return {b,files:archive.unpack(b),credits,proof};
}
function decode(files){
  const db=[...files].filter(([k])=>k.startsWith('db\\')).map(([name,data])=>({name,data}));
  return Object.fromEntries(Object.entries(formats).map(([t,f])=>[t,api.fragments(t,db,f)]));
}
function rewrite(record,changes){
  const out=[];
  for(const [i,value] of record.row.entries()){
    if(!Object.hasOwn(changes,i)){out.push(record.source.data.subarray(record.spans[i],record.spans[i+1]));continue;}
    const v=changes[i];
    if(typeof value==='number'){assert([4,5].includes(i)&&Number.isInteger(v)&&v>0&&v<1000);out.push(api.u32(v));}
    else{
      assert(typeof value==='string'&&typeof v==='string'&&v.length&&v.length<80);
      if(record.version===2&&[5,6].includes(i))out.push(Buffer.from([1]));
      out.push(api.str(v));
    }
  }
  return Buffer.concat(out);
}
function derive(plates){
  const original=plates.files,files=new Map(original),db=decode(files);
  assert.equal(files.size,35);
  assert.equal(db.units.length,6);
  assert(names.labels(db.units.map(x=>x.row)).equals(files.get(loc)));
  const base=api.unique(db.units,reference);
  const soldier=api.unique(db.unit_stats_land,reference);
  assert.deepEqual(soldier.row.slice(4,7),['uplmx_sword','uplmx_guard','uplmx_ensign']);
  const current=original.get(table).toString('latin1');
  const revised=current.replace('animation_table uplmx_sabre','animation_table uplmx_plain')
    .replace(/^[ \t]*fragment uplmx_sabre_fragment[^\r\n]*\r?\n/m,'');
  const [full]=tables(current),[reduced]=tables(revised);
  assert.equal(reduced.name,'uplmx_plain');
  assert.deepEqual(full.fragments,[...reduced.fragments,'uplmx_sabre_fragment']);
  assert.equal(actions(original.get('animations\\battleconfiguration\\uplmx_sabre_fragment.txt').toString('latin1')).length,27);
  files.set(plain,Buffer.from(revised,'latin1'));
  const extra=Object.fromEntries(Object.keys(formats).map(t=>[t,[]]));
  const people=[['uplmx_plain_guard','uplmx_guard','uplmx_plain'],['uplmx_plain_captain','uplmx_sword','uplmx_plain'],
    ['uplmx_wall_captain','uplmx_sword','uplmx_sabre']];
  for(const [id,from,routing] of people)extra[roles].push(rewrite(api.unique(db[roles],from),{0:id,2:routing}));
  for(const [price,label,col,role] of trials){
    const id='uplmx_test'+price;
    assert(!api.units.some(({row:r})=>r[0]===id||r[4]===price||r[5]===price-40),'Price or identifier overlaps the installed core');
    extra.units.push(rewrite(base,{0:id,1:'Uppland '+price+' - '+label,4:price,5:price-40}));
    extra.unit_stats_land.push(rewrite(soldier,{0:id,[col]:role}));
    for(const key of [permissions,abilities])for(const r of db[key].filter(q=>q.row[0]===reference))
      extra[key].push(rewrite(r,{0:id}));
  }
  for(const [key,list] of Object.entries(extra)){
    const members=db[key];
    assert(members.every(m=>m.source===members[0].source));
    const {start,source}=members[0];
    assert.equal(start,source.data.readUInt32LE(0)===0xfffefdfc?13:5);
    files.set(source.name,Buffer.concat([source.data.subarray(0,start-4),api.u32(members.length+list.length),
      source.data.subarray(start),...list]));
  }
  files.set(loc,names.labels(decode(files).units.map(x=>x.row)));
  return archive.pack(files);
}
function verify(plates,b){
  const files=archive.unpack(b),before=decode(plates.files),after=decode(files);
  const diff=archive.diff(plates.b,b);
  assert.deepEqual(diff.added,[plain]);assert.deepEqual(diff.removed,[]);
  assert.deepEqual(diff.changed.sort(),[loc,...Object.values(before).map(a=>a[0].source.name)].sort());
  for(const [name,items] of Object.entries(before))
    assert.deepEqual(after[name].slice(0,items.length).map(x=>x.row),items.map(x=>x.row));
  assert.deepEqual(Object.values(after).map(rows=>rows.length),[12,12,8,12,59]);
  assert(names.labels(after.units.map(x=>x.row)).equals(files.get(loc)));
  const officer=api.unique(before[roles],'uplmx_sword').row;
  const guard=api.unique(before[roles],'uplmx_guard').row;
  assert.deepEqual(after[roles].slice(-3).map(x=>x.row),[
    ['uplmx_plain_guard',guard[1],'uplmx_plain',...guard.slice(3)],
    ['uplmx_plain_captain',officer[1],'uplmx_plain',...officer.slice(3)],
    ['uplmx_wall_captain',officer[1],'uplmx_sabre',...officer.slice(3)]]);
  const original=tables(files.get(table).toString('latin1'));
  const expected=original[0].signature.replace('fragmentuplmx_sabre_fragmentdefault_equipment_display=primary_weapon','');
  assert.deepEqual(tables(files.get(plain).toString('latin1')),[{name:'uplmx_plain',signature:expected,
    fragments:original[0].fragments.slice(0,-1)}]);
  const one=(key,id)=>api.unique(after[key],id).row;
  const links=(key,id)=>after[key].filter(a=>a.row[0]===id).map(a=>a.row.slice(1));
  const ruler=one('unit_stats_land',reference),control=one('units',reference);
  const cards=after.units.map(({row:card},i)=>{
    const [id,title,,,early,late]=card,land=one('unit_stats_land',id);
    const edited=land.flatMap((v,k)=>k&&v!==ruler[k]?[k]:[]);
    assert.equal(land[1],300);
    assert.deepEqual(links(permissions,id),[['sweden',1]]);
    const inputs=land.slice(4,7);
    if(i>=6){
      const [price,label,key,who]=trials[i-6];
      assert.deepEqual([early,late,id,title],[price,price-40,'uplmx_test'+price,'Uppland '+price+' - '+label]);
      assert.deepEqual(card.slice(2,4),control.slice(2,4));
      assert.deepEqual(card.slice(6),control.slice(6));
      assert.deepEqual(edited,[key]);assert.equal(land[key],who);
      assert.deepEqual(links(abilities,id),links(abilities,reference));
    }
    return {title,early,late,inputs,edited,note:i>=6?trials[i-6][4]:null};
  });
  assert.deepEqual(cards[5].inputs,cards.slice(6,9).map((c,i)=>c.inputs[i]));
  assert.deepEqual(cards[5].edited,[4,5,6]);
  assert.equal(new Set(cards.map(c=>c.early)).size,12);
  assert.equal(new Set(cards.map(c=>c.late)).size,12);
  return cards;
}
function build(plates,original,write=false){
  const bytes=derive(plates),hash=archive.digest(bytes);
  const cards=verify(plates,bytes);
  const files=archive.unpack(bytes);
  const folder='company/'+hash.slice(0,16)+'/';
  const file='Svea_Uppland_Command_TEST.pack';
  const labels=[names.prepare(original,plates.files.get(loc),'Plates',write),
    names.prepare(original,files.get(loc),'Command',write)];
  const actors=[...api.fragments(roles,api.patch5,'sssss'),...api.fragments(roles,api.db,'sssss'),
    ...api.fragments(roles,api.entries('DME_UnitsPack'),'sssss'),...decode(files)[roles]];
  const candidates=Object.fromEntries([...new Set(cards.flatMap(c=>c.inputs))].map(id=>{
    const choices=actors.filter(a=>a.row[0]===id).map(a=>a.row.slice(1));
    assert(choices.length>0,id);
    return [id,[...new Map(choices.map(x=>[JSON.stringify(x),x])).values()]];
  }));
  assert.equal(candidates.euro_officer2.length,2);
  const report={source:platesHash,hash,file,cards,labels,candidates};
  save(folder+'CREDITS.md',plates.credits,{immutable:true});
  const disk=save(folder+file,bytes,{immutable:true});
  assert.deepEqual(verify(plates,archive.read(disk)),cards);
  const check=api.fragments('unit_stats_land',api.entries(path.basename(file,'.pack'),path.dirname(disk)));
  assert.deepEqual(check.map(q=>q.row),decode(files).unit_stats_land.map(q=>q.row));
  save(folder+'manifest.json',JSON.stringify(report,null,2)+'\n');
  return {report,files};
}
module.exports={source,build,derive,verify};
