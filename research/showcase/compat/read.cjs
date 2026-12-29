'use strict';
// Static evidence only. No launcher, user profile, saved setups or output files.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {unpack,digest}=require('../../../coordination/variant.cjs');
const stock=require('../../naval/pack.cjs');
const {readStable,preset}=require('../../replays/reader.cjs');
const {formations,file,limit,lineups}=require('../plan.cjs');
const {game,local}=require('../../company/local.cjs');
const {inspectPreset}=require('../formations/read.cjs');
const session=require('../session.cjs');
const list=['campaign','BSM_ON','Navy','Forts_OFF','darthmod','Custom','SkinPack','UnitsPack',
  'AUM','HUDTRANS','DFMGEN','Sounds','Music_ON','Fonts1step'].map(name=>'DME_'+name);
const costs=[4,5],columns={Early:18,Late:20};
const source={
  Muskets:'euro_line_infantry_sweden',Pikes:'euro_pikemen',Grenadiers:'euro_grenadiers'
};
const formats={
  units_to_exclusive_faction_permissions:'ssb',units_to_groupings_military_permissions:'ss',
  battle_personalities:'sssss',battle_type_setup_limits:'ssssiiiiiii',
  warscape_animated:'sss',warscape_animated_lod:'ssfs',unit_to_unit_abilities_junctions:'ss'
};
function rows(table,entries){
  const api=require('../../../build.cjs');
  return api.fragments(table,entries,formats[table]||api.formats[table]).map(v=>v.row);
}
function unique(rows,key){
  const hits=rows.filter(r=>r[0]===key);
  assert.equal(hits.length,1,'Missing or repeated '+key);return hits[0];
}
function compactSchema(table,version){
  const base=path.join(game,'DME/Data/LightUnitEdit/Data/PFM/DBFileTypes');
  const raw=readStable(path.join(base,'DBFileTypes_'+version+'.txt'),65536).toString('latin1');
  const fields=raw.split(new RegExp('^'+table+'\\t','m'))[1].split(/\r?\n\r?\n/)[0].split(';').map(s=>s.trim()).filter(Boolean);
  return fields.filter(f=>!f.endsWith(',Boolean,1')).map(f=>f.split(',')[0]);
}
function installed(){
  assert(!process.argv[2],'No alternate data path');
  const api=require('../../../build.cjs');
  // The v3 fragment is binary verified by the project parser. The adjacent
  // v2 and v4 text schemas agree through the MP limit, with optional flags
  // folded into their adjacent string fields by this project's row reader.
  const older=compactSchema('units',2),newer=compactSchema('units',4);
  assert.deepEqual(newer.slice(0,24),older);
  assert.deepEqual([4,5,16,18,19,20,23].map(i=>older[i]),
    ['MP Cost Early','MP Cost Late','Unit Limit','Early Availability','unknown','Late Availability','MP Unit Limit']);
  assert(api.units.every(x=>x.version===3)&&api.land.every(x=>x.version===2));
  const baseExtensions=Buffer.from(list.map(p=>'mod '+p+'.pack;\r\n').join(''),'utf16le');
  assert.equal(digest(baseExtensions),'10f400bba723d8a0f1844e7744dd6fb810a45a0532eab69d65f72fe639d4b02c');
  const additions=[];
  for(const pack of list){
    if(pack==='DME_darthmod')continue;
    const files=stock.unpack(path.join(game,pack+'.pack'),n=>/^db\\(?:units|unit_stats_land|battle_personalities|factions|units_to_exclusive_faction_permissions|units_to_groupings_military_permissions)_tables\\/i.test(n));
    for(const [name,data] of files){
      assert(/^(?:db\\factions_tables\\|db\\battle_personalities_tables\\)/i.test(name),'Unreviewed roster override in '+pack);
      additions.push({name,data});
    }
  }
  const factions=stock.decode('factions',additions.find(e=>e.name.startsWith('db\\factions_tables\\')).data);
  const faction=unique(factions,'russia')[34];
  assert.equal(faction,'russia_poland_group');
  const all=[...api.patch5,...api.db,...additions];
  const ex=rows('units_to_exclusive_faction_permissions',all),groups=rows('units_to_groupings_military_permissions',api.db);
  for(const [id,f] of [['euro_line_infantry_russia','russia'],['euro_line_infantry_sweden','sweden']]){
    assert.deepEqual(ex.filter(([u])=>u===id),[[id,f,1]]);
    assert(!groups.some(([u])=>u===id));
  }
  assert(groups.some(([id,g])=>id==='euro_regiment_of_horse'&&g===faction));
  assert(!ex.some(([id,f,v])=>id==='euro_regiment_of_horse'&&f==='russia'&&!v));
  const limits=rows('battle_type_setup_limits',api.db);
  assert.equal(limits.length,144);
  const medium=limits.filter(r=>r[0]==='classic'&&r[2]==='medium');
  assert.deepEqual([...new Set(medium.map(r=>r[3]))].sort(),['early','late','middle']);
  const people=rows('battle_personalities',all);
  const units=api.units.map(e=>e.row),land=api.land.map(e=>e.row);
  const infantry=land.flatMap(l=>units.filter(u=>u[0]===l[0]&&u[2]==='infantry').map(u=>({u,l})));
  assert.equal(infantry.length,496);
  return {units,land,people,infantry,abilities:api.abilityLinks,medium,
    baselineKeys:new Set([...units,...land,...people,...ex,...groups].map(r=>r[0]))};
}
function evidence(db){
  const late=db.infantry.filter(({u})=>u[20]===1);
  const lines=late.filter(({u})=>u[3]==='infantry_line');
  const grens=late.filter(({u})=>u[3]==='infantry_grenadiers');
  const count=(a,fn)=>a.filter(fn).length;
  const range=a=>[Math.min(...a.map(({l})=>l[1])),Math.max(...a.map(({l})=>l[1]))];
  const deep=lines.filter(({l})=>l[43]===3);
  const art=db.land.filter(l=>l[1]===48).map(l=>unique(db.units,l[0])[3]);
  const classBounds={};
  for(const period of ['early','late']){
    const r=db.medium.filter(v=>v[3]===period);
    assert.equal(r.length,4);
    classBounds[period]=[Math.min(...r.map(v=>v[4])),Math.max(...r.map(v=>v[4]))];
  }
  return {infantryRows:db.infantry.length,lateRows:late.length,lateSizeRange:range(late),
    late500LinesAtDepth4:count(lines,({l})=>l[1]===500&&l[43]===4),
    lateThreeDeepLines:deep.length,lateThreeDeepLineRange:range(deep),
    lateThreeDeepGrenadiers:count(grens,({l})=>l[43]===3),
    lateGrenadierRange:range(grens),all48ManLandClasses:art,
    above500:count(db.infantry,({l})=>l[1]>500),firstUnknownClassicMediumRange:classBounds};
}
function headerFunds(b,i){
  inspectPreset(b,i); // exact supported setup digest including all opaque fields
  const {period,sides}=preset(b);
  const field=Buffer.from(period,'utf16le');
  const first=b.indexOf(field);
  assert(first>1&&first===b.lastIndexOf(field)&&b.readUInt16LE(first-2)===period.length);
  let pos=first+field.length;
  for(let j=0;j<2;j++)pos+=2+b.readUInt16LE(pos)*2;
  const budget=b.readUInt32LE(pos);
  assert.equal(budget,10000);
  for(const side of sides){
    const id=Buffer.from(side.faction,'ascii');
    const start=b.indexOf(id,pos);
    assert(start>=6&&b.readUInt16LE(start-2)===id.length);
    assert.equal(b.readUInt32LE(start-6),budget);
  }
  return budget;
}
function load(){
  const root=path.join(local,'coordination','showcase');
  const read=(key,max)=>{
    const filename=path.join(root,key);
    assert(!path.relative(fs.realpathSync(filename),filename)&&fs.lstatSync(filename).nlink===1);
    return readStable(filename,max);
  };
  const original=read('manifest.json',8192),{items,revision}=JSON.parse(original);
  assert.equal(items.length,3);
  assert.match(revision,/^[0-9a-f]{16}$/);assert.equal(digest(JSON.stringify(items)).slice(0,16),revision);
  const names=[file,...lineups.map(s=>s.name+'.candidate')];
  assert.deepEqual(items.map(a=>a.local),names);
  assert.deepEqual(items.map(a=>a.target),[file,...lineups.map(s=>s.name+'.empire_battle_preferences')]);
  const [pack,...presets]=items.map((v,i)=>{
    const bytes=read(path.join(revision,v.local),i?65536:limit);
    assert.equal(bytes.length,v.size);assert.equal(digest(bytes),v.sha256);return bytes;
  });
  const files=unpack(pack);
  const entries=Array.from(files,([name,data])=>({name,data}));
  const tables=Object.fromEntries(['units','unit_stats_land','units_to_exclusive_faction_permissions',
    'battle_personalities','warscape_animated','warscape_animated_lod','unit_to_unit_abilities_junctions']
    .map(t=>[t,rows(t,entries)]));
  const loc=stock.decode('loc',files.get('text\\svea_uppland_showcase.loc'));
  assert(read('manifest.json',8192).equals(original),'Manifest changed while reading');
  let sessionMatch=false;
  try{sessionMatch=session.verifyList(items)===revision;}catch(e){if(e.code!=='ERR_ASSERTION')throw e;}
  return {revision,sessionMatch,files,presets,tables,loc};
}
function rosterCost(army,period,budget){
  const seen=new Map();let men=0;
  for(const {u,l} of army){
    assert.equal(u[0],l[0]);
    assert.equal(u[columns[period]],1,'Disabled for '+period+' '+u[0]);
    const count=(seen.get(u[0])||0)+1;seen.set(u[0],count);
    for(const n of [u[16],u[23]])assert(n===0||Number.isInteger(n)&&n>=count,'Cap exceeded on '+u[0]);
    assert(costs.every(i=>Number.isInteger(u[i])&&u[i]>0));
    men+=l[1];
  }
  const prices=costs.map(k=>army.reduce((s,v)=>s+v.u[k],0));
  assert(prices.every(p=>p<=budget),'Over budget');
  return {men,prices,balance:prices.map(n=>budget-n)};
}
function verify(bundle,db){
  const {tables:t,loc,files,presets}=bundle;
  const people=t.battle_personalities,cmd=t.warscape_animated;
  assert.equal(people.length,5);assert.equal(cmd.length,7);
  const ids=formations.flatMap(f=>f.cards.map(c=>c.id));
  assert.deepEqual(t.units.map(u=>u[0]),ids);
  assert.deepEqual(t.unit_stats_land.map(l=>l[0]),ids);
  assert.deepEqual(t.units_to_exclusive_faction_permissions,ids.map(k=>[k,'sweden',1]));
  assert([...ids,...people.map(r=>r[0])].every(id=>!db.baselineKeys.has(id)));
  const precedents={};
  const snapshots=formations.map(({cards,period,year},i)=>{
    const setup=preset(presets[i]),budget=headerFunds(presets[i],i);
    assert.deepEqual(setup,lineups[i].setup);
    assert.deepEqual(setup.sides[0].units.map(u=>u.id),cards.map(c=>c.id));
    const swedish=cards.map((c,j)=>{
      const u=unique(t.units,c.id),l=unique(t.unit_stats_land,c.id),src=source[c.role];
      const baseUnit=unique(db.units,src),baseLine=unique(db.land,src);
      assert.deepEqual(u.slice(2,4),baseUnit.slice(2,4));
      assert.equal(u[17],'mp_infantry');
      for(const k of [4,5])assert.equal(u[k],Math.round(baseUnit[k]*c.men/baseLine[1]));
      for(const k of [10,16,23])assert.equal(u[k],baseUnit[k]);
      const mask=unique(db.units,year===1712?'euro_pikemen':'euro_grenadiers').slice(18,21);
      assert.deepEqual(u.slice(18,21),mask);
      assert.equal(u[columns[year===1712?'Late':'Early']],0);
      assert.deepEqual([l[1],l[43],l[44],l[45]],[c.men,c.ranks,Math.fround(.85),2]);
      assert.equal(l[1]/l[43],c.files);assert(Number.isInteger(c.files));
      assert.deepEqual(l.slice(8,43),baseLine.slice(8,43));
      assert.deepEqual(l.slice(44),baseLine.slice(44));
      const links=t.unit_to_unit_abilities_junctions.filter(r=>r[0]===c.id).map(r=>r[1]).sort();
      assert.deepEqual(links,db.abilities.filter(r=>r[0]===src).map(r=>r[1]).sort());
      const assigned=l.slice(4,7).map(k=>unique(people,k));
      assert.deepEqual(assigned.map(r=>r[4]),['officer',j%3===0?'flutist':'drummer','standard_bearer']);
      assert.deepEqual(l.slice(4,7),[c.officer,c.music,'ensign'].map(k=>'svea_upl_cmd_'+k));
      assert.equal(l[7],c.model);
      for(const name of [l[7],...assigned.map(a=>a[1])]){
        unique(cmd,name);
        assert.equal(t.warscape_animated_lod.filter(r=>r[3]===name).length,4);
      }
      // Compare behavior, equipment and role, excluding private model identity.
      const match=assigned.map(a=>new Set(db.people.filter(b=>a.slice(2).every((v,k)=>b[k+2]===v)).map(b=>b[0])));
      const key=u[3]+'/'+assigned[1][4];
      precedents[key]=db.infantry.filter(({u:v,l:r})=>v[3]===u[3]&&match.every((set,k)=>set.has(r[k+4]))).length;
      assert(precedents[key]>0,'No installed matching role sequence');
      assert.equal(unique(loc,'units_on_screen_name_'+c.id)[1],c.title);
      for(const [type,key] of [['icons',u[12]],['info',u[13]]]){
        assert.equal(key,c.plate);
        for(const suffix of ['','_mask'])assert(files.has('ui\\units\\'+type+'\\'+key+suffix+'.tga'));
      }
      return {u,l};
    });
    const russian=setup.sides[1].units.map(({id})=>({u:unique(db.units,id),l:unique(db.land,id)}));
    const sweden=rosterCost(swedish,period,budget),russia=rosterCost(russian,period,budget);
    assert.equal(sweden.men,1200);assert.equal(russia.men,1140);
    assert.equal(new Set(swedish.map(a=>a.u[12])).size,6);
    return {year,period,budget,sweden,russia,filesPerBattalion:cards.slice(0,3).map(c=>c.files)};
  });
  return {revision:bundle.revision,sessionMatch:bundle.sessionMatch,snapshots,precedents,stock:evidence(db)};
}
if(require.main===module){
  assert(!process.argv[2]);
  const report=verify(load(),installed());
  console.log(JSON.stringify(report,null,2));
  if(!report.sessionMatch){console.error('Offline candidate only. Session signature differs.');process.exitCode=1;}
}
module.exports={installed,load,verify,rosterCost,headerFunds,evidence};
