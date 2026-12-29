'use strict';
const api=require('../../build.cjs');
const assert=require('node:assert/strict');
const {formations,enemy}=require('./plan.cjs');
const {walk}=require('../company/names.cjs');
const {outfits,model}=require('./wardrobe.cjs');
const definitions={...api.formats,
  warscape_animated:'sss',warscape_animated_lod:'ssfs',
  units_to_exclusive_faction_permissions:'ssb',battle_personalities:'sssss'
};
const rolePrefix='svea_upl_cmd_';
const namePath='text\\svea_uppland_showcase.loc';
const titlePrefix='units_on_screen_name_';
const cards=formations.flatMap(f=>f.cards);
function table(files,t){
  const records=[...files].filter(([k])=>k.startsWith('db\\')).map(([name,data])=>({name,data}));
  return api.fragments(t,records,definitions[t]).map(x=>x.row);
}
function field(type,v){
  if(type==='s'){assert.equal(typeof v,'string');return api.str(v);}
  if(type==='?')return v===null?Buffer.from([0]):Buffer.concat([Buffer.from([1]),field('s',v)]);
  if(type==='b'){assert(v===0||v===1);return Buffer.from([v]);}
  assert(['i','f'].includes(type)&&Number.isFinite(v));
  const b=Buffer.alloc(4);
  if(type==='i'){assert(Number.isInteger(v));b.writeInt32LE(v);}else b.writeFloatLE(v);
  return b;
}
function writeTable(files,t,rows){
  const fmt=definitions[t],version=({unit_stats_land:2,units:3})[t]||0;
  const header=version?[api.u32(0xfffefdfc),api.u32(version)]:[];
  const name='db\\'+t+'_tables\\000_svea_uppland_showcase';
  assert(rows.length&&!files.has(name));
  for(const r of rows)assert.equal(r.length,fmt.length);
  files.set(name,Buffer.concat([...header,Buffer.from([1]),api.u32(rows.length),
    ...rows.flatMap(r=>r.map((v,i)=>field(fmt[i],v)))]));
  assert.deepEqual(table(files,t),rows);
}
function person(id){return rolePrefix+id;}
function register(files,roles,clothes){
  const people=table(roles,'battle_personalities');
  assert.deepEqual(people.map(r=>r[0]),['captain','lieutenant','drum','fife','ensign'].map(n=>'svea_companies_se_'+n));
  // Keep the grounded sword controller tested with a real musician. The
  // spontoon and the earlier two-officer slot experiment stay out of this set.
  assert.deepEqual(people[0].slice(1),['euro_officer1','man_spontoon','euro_officer_spontoon','officer']);
  people[0].splice(2,2,'personality_officer','euro_officer');
  for(const r of people){
    const name=r[0].slice('svea_companies_se_'.length);
    assert.equal(r[1],outfits[name]);r[0]=person(name);r[1]=model(name);
  }
  writeTable(files,'warscape_animated',clothes.models);
  writeTable(files,'warscape_animated_lod',clothes.lods);
  const units=[],land=[],permissions=[],abilities=[],names=[];
  for(const c of cards){
    const u=api.unique(api.units,c.from).row.slice(),l=api.unique(api.land,c.from).row.slice();
    assert(!api.units.some(x=>x.row[0]===c.id));
    u[0]=l[0]=c.id;u[1]=c.title;
    for(const i of [4,5,7,8])u[i]=Math.round(u[i]*c.men/l[1]);
    u[12]=u[13]=c.plate;
    // Use the installed early pike / late grenadier availability patterns.
    const season=api.unique(api.units,c.year===1712?'euro_pikemen':'euro_grenadiers').row;
    u.splice(18,3,...season.slice(18,21));
    l[1]=c.men;l[4]=person(c.officer);l[5]=person(c.music);l[6]=person('ensign');l[7]=c.model;
    // DME has infantry with both depth values. Deployment orders can change them.
    assert.equal(l[43],4);l[43]=c.ranks;
    if(c.role!=='Pikes'){
      assert.equal(l[9],'man_musket');assert.equal(l[10],'x_euro_musket');
      // Keep the installed controller for standing, movement, reload and melee.
    }
    units.push(u);land.push(l);permissions.push([c.id,'sweden',1]);
    abilities.push(...api.abilityLinks.filter(r=>r[0]===c.from).map(([,key])=>[c.id,key]));
    names.push([titlePrefix+c.id,c.title,0]);
  }
  writeTable(files,'units',units);
  writeTable(files,'unit_stats_land',land);
  writeTable(files,'units_to_exclusive_faction_permissions',permissions);
  writeTable(files,'unit_to_unit_abilities_junctions',abilities);
  writeTable(files,'battle_personalities',people);
  const prefix=Buffer.from('fffe4c4f430001000000','hex');
  files.set(namePath,Buffer.concat([prefix,api.u32(names.length),
    ...names.flatMap(([k,v,b])=>[api.str(k),api.str(v),Buffer.from([b])])]));
  verify(files);
}
function verify(files){
  const units=table(files,'units'),land=table(files,'unit_stats_land'),roles=table(files,'battle_personalities');
  const links=table(files,'unit_to_unit_abilities_junctions'),permissions=table(files,'units_to_exclusive_faction_permissions');
  const names=[];
  walk(files.get(namePath),(...r)=>names.push(r.slice(0,3)));
  const ids=cards.map(c=>c.id);
  assert.equal(new Set(ids).size,12);
  for(const group of [units,land,permissions])assert.deepEqual(group.map(r=>r[0]),ids);
  assert.deepEqual(names,cards.map(c=>[titlePrefix+c.id,c.title,0]));
  assert.deepEqual(permissions,ids.map(k=>[k,'sweden',1]));
  assert.deepEqual(roles.map(r=>r[1]),['captain','lieutenant','drum','fife','ensign'].map(model));
  assert.deepEqual(roles.map(r=>r.slice(2)),[
    ['personality_officer','euro_officer','officer'],['personality_officer','euro_officer','officer'],
    ['personality_drummer','euro_drummer','drummer'],['personality_flutist','euro_flutist','flutist'],
    ['personality_standard_bearer','euro_standard_bearer','standard_bearer']]);
  assert.equal(links.length,48);
  const actor=new Map(roles.map(r=>[r[0],r]));
  const byKey=new Map(land.map(r=>[r[0],r]));
  for(const [i,c] of cards.entries()){
    const l=land[i],u=units[i];
    const src=api.unique(api.land,c.from).row;
    const changed=l.flatMap((v,j)=>v===src[j]?[]:[j]);
    assert(changed.every(j=>[0,1,4,5,6,7,43].includes(j)),c.id);
    assert.equal(l[1],c.men);assert.equal(l[7],c.model);assert.equal(l[43],c.ranks);assert.equal(l[53],0);
    assert.deepEqual(l.slice(4,7),[c.officer,c.music,'ensign'].map(person));
    assert.deepEqual(l.slice(9,11),c.role==='Pikes'?['man_pike','x_euro_pike']:['man_musket','x_euro_musket']);
    assert.equal(l[33],c.role==='Pikes'?'pike':'plug_bayonet');
    assert.deepEqual(links.filter(r=>r[0]===c.id).map(r=>r[1]),api.abilityLinks.filter(r=>r[0]===c.from).map(r=>r[1]));
    assert.deepEqual(u.slice(12,14),[c.plate,c.plate]);
    assert.deepEqual(u.slice(18,21),c.year===1712?[1,0,0]:[0,1,1]);
    for(const set of ['icons','info'])for(const suffix of ['','_mask'])
      assert(files.has('ui\\units\\'+set+'\\'+c.plate+suffix+'.tga'));
  }
  for(const {year,cards:roster} of formations){
    assert.equal(new Set(roster.map(c=>c.plate)).size,6);
    for(const battalion of ['I','II']){
      const rows=roster.filter(c=>c.battalion===battalion).map(c=>byKey.get(c.id));
      assert.deepEqual(rows.map(r=>r[1]),year===1712?[200,200,200]:[48,504,48]);
      assert.deepEqual(rows.map(r=>r[10]),year===1712?['x_euro_musket','x_euro_pike','x_euro_musket']:Array(3).fill('x_euro_musket'));
      assert.deepEqual(rows.map(r=>actor.get(r[5])[4]),['flutist','drummer','drummer']);
      assert(rows.every(r=>actor.get(r[4])[4]==='officer'&&actor.get(r[6])[4]==='standard_bearer'));
      assert.equal(rows.reduce((n,r)=>n+r[1],0),600);
    }
  }
  assert.deepEqual(enemy.map(id=>api.unique(api.land,id).row[1]),[120,450,450,120]);
  for(const i of [4,5])for(const army of [units.slice(0,6),units.slice(6),enemy.map(k=>api.unique(api.units,k).row)])
    assert(army.reduce((n,r)=>n+r[i],0)<=10000);
}
module.exports={register,table,verify};
