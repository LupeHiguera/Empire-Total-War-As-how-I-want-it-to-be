// Prepare three sets of three local alternatives for a single-player historical slot. The
// original XML and scripts are fingerprinted in memory. No game script is run.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {catalog}=require('../../animation/audit.cjs');
const {game,save}=require('../../company/local.cjs');
const {pack,unpack,digest,read,diff}=require('../../../coordination/variant.cjs');
const {modes,codes,baseMode,standard}=require('./policy.js');
const slot='scenarios\\battle_of_brandywine';
const map=slot+'.xml',script=slot+'.battle_script';
const known=new Map([
  ['main/'+map,'8532ef8ff0fded63bc2d5628d8f4a0fcf4c9ada6cd98ce9da6147bb3e4f14a52'],
  ['main/'+script,'52a8d0296b405fe67a8d81e9cadee9433c0b9f9f5284947cc404cf91c7fd80b4'],
  ['patch/'+map,'b3f0df5f29dea4e8ef801a8d57ff338b221743cae8efa55d0013404c71e4307d'],
  ['patch/'+script,'83fa9d1480e8002e22384470747c7c7506e5cbba19150490397b1f9748ed9db9']
]);
const source=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replaceAll('\r\n','\n');
function verify(records) {
  const pending=new Map(known);
  let xml;
  for(const row of records){
    const id=row.pack.toLowerCase()+'/'+row.key;
    assert(pending.has(id),'Extra or duplicate scenario entry');
    const bytes=row.read();
    assert.equal(digest(bytes),pending.get(id),'Unrecognized scenario content');
    pending.delete(id);
    if(id==='patch/'+map)xml=bytes.toString('utf8');
  }
  assert.equal(pending.size,0,'Missing scenario entry');
  return xml;
}
function installed(){
  const api=require('../../../build.cjs');
  for(const key of [map,script])
    assert(!fs.existsSync(path.join(game,...key.split('\\'))),'Loose scenario override');
  const handles=[],archives=fs.readdirSync(game).filter(p=>/\.pack$/i.test(p)).sort().map(p=>p.slice(0,-5));
  try{
    const hits=catalog(api,game,archives,handles,k=>k===map||k===script);
    return {xml:verify(hits),archives:archives.length};
  }finally{for(const fd of handles)fs.closeSync(fd);}
}
function resolve(xml) {
  // This is a schema check for the fingerprinted patch, not a general parser.
  const armies=[...xml.matchAll(/<army>([\s\S]*?)<\/army>/g)];
  assert.equal(armies.length,2);
  const army=armies.map(([,body],k)=>{
    const faction=k?'united_states':'britain';
    assert(body.includes('<faction>'+faction+'</faction>'));
    const units=[...body.matchAll(/<unit\s+([^>]*\bscript_name="(\w+)"[^>]*)>([\s\S]*?)<\/unit>/g)];
    assert.equal(units.length,k?19:16);
    return units.map(([,header,name,unit])=>{
      assert.match(name,/^[a-z][a-z0-9_]{1,79}$/);
      const [,type]=unit.match(/<unit_type type="(\w+)"\/>/);
      const [,a,b]=unit.match(/<position x="(-?[\d.]+)" y="(-?[\d.]+)"\/>/);
      const x=Number(a),z=Number(b);
      assert(Number.isFinite(x)&&Number.isFinite(z));
      return {side:k+1,name,header,unit,type,x,z};
    });
  });
  const all=army.flat();
  assert.equal(new Set(all.map(u=>u.name)).size,35);
  const lines=army[0].filter(u=>u.type==='euro_line_infantry_britain');
  const horse=army[1].filter(u=>u.type==='euro_generals_bodyguard');
  assert.equal(lines.length,2);
  assert.equal(horse.length,1);
  for(const u of lines){
    assert.match(u.header,/unit_category="infantry" num_soldiers="80"/);
    for(const field of ['<width metres="29.58"/>','<firing_drill>rank_fire</firing_drill>',
      '<special_ability>square_formation</special_ability>','<bayonet_type>socket_bayonets</bayonet_type>',
      '<unit_experience level="0"/>'])assert(u.unit.includes(field),'Unexpected line configuration');
  }
  assert.match(horse[0].header,/unit_category="cavalry" num_soldiers="16"/);
  assert(lines[1].z>lines[0].z);
  const active=[...lines,...horse],rest=all.filter(u=>!active.includes(u));
  assert.equal(rest.length,32);
  const roster=[...active,...rest].map(u=>[u.side,u.name]);
  return {roster,rest};
}
function route(rest) {
  // Preserve A's last leg from the solo test. Keep B on its original side.
  const start={x:-55,z:370},end={x:-112,z:360},approach={x:-257,z:335};
  const axis={x:end.x-start.x,z:end.z-start.z};
  const offset=38/Math.hypot(axis.x,axis.z);
  const shifted=p=>({x:p.x+offset*axis.z,z:p.z-offset*axis.x});
  const legs=[[start,end],[shifted(start),shifted(end)]];
  for(const j of [0,1]){
    const x=legs[1][j].x-legs[0][j].x,z=legs[1][j].z-legs[0][j].z;
    assert(Math.abs(x*axis.x+z*axis.z)<1e-9);
    assert(Math.abs(Math.hypot(x,z)-38)<1e-9);
  }
  assert.equal(standard.screen,29.58/2+2);
  const closest=Math.min(...rest.flatMap(u=>legs.map(([p])=>{
    const a=u.x-p.x,b=u.z-p.z;
    const k=Math.min(1,Math.max(0,(a*axis.x+b*axis.z)/(axis.x**2+axis.z**2)));
    return Math.hypot(a-k*axis.x,b-k*axis.z);
  })));
  assert(closest>45,'Another starting centre too close to a final leg');
  return {march:{1:legs[0],2:legs[1],axis,approach},closest};
}
function literal(v){
  if(typeof v==='number'){assert(Number.isFinite(v));return String(v);}
  if(typeof v==='string'){assert.match(v,/^\w+$/);return '"'+v+'"';}
  if(Array.isArray(v))return '{'+v.map(literal).join(',')+'}';
  return '{'+Object.entries(v).map(([k,x])=>{
    assert.match(k,/^(?:[a-zA-Z]+|[12])$/);
    return (/^\d/.test(k)?'['+k+']':k)+'='+literal(x);
  }).join(',')+'}';
}
function filename(mode){
  assert(codes.includes(mode));
  // Keep different trial names even on a case-insensitive file system.
  const prefix=modes.includes(mode)?'':codes.indexOf(mode)>=6?'FLEX_':'HOLD_';
  return 'Svea_Support_'+prefix+baseMode(mode)+'_TEST.pack';
}
function create(){
  const {xml,archives}=installed(),{roster,rest}=resolve(xml);
  const {march,closest}=route(rest),rules=source('rules.lua').trimEnd();
  const tokens={SETTINGS:literal(standard),ROSTER:literal(roster),MARCH:literal(march),RULES:rules};
  const template=source('trial.lua').replace(/__(\w+?)__/g,(match,key)=>Object.hasOwn(tokens,key)?tokens[key]:match);
  assert.deepEqual(template.match(/__\w+?__/g),['__MODE__','__SERIES__']);
  const id=digest(template).slice(0,16);
  const alternatives=codes.map(mode=>{
    const lua=template.replace('__MODE__',mode).replace('__SERIES__',id);
    assert(!lua.includes('__')&&/^[\x20-\x7e\n]+$/.test(lua));
    assert(!/\b(?:io|os|require|load|package|dofile|loadstring|debug|loadfile|execute)\b/.test(lua));
    const archive=pack(new Map([[script,Buffer.from(lua)]]));
    return {mode,lua,archive,sha256:digest(archive),file:filename(mode)};
  });
  for(const [i,a] of alternatives.entries())for(const b of alternatives.slice(i+1)){
    assert.deepEqual(diff(a.archive,b.archive),{added:[],removed:[],changed:[script]});
    assert.equal(a.archive.length,b.archive.length);
    const j=a.archive.findIndex((c,n)=>b.archive[n]!==c);
    assert.equal(a.archive[j],a.mode.charCodeAt(0));
    assert.equal(b.archive[j],b.mode.charCodeAt(0));
    assert(a.archive.subarray(j+1).equals(b.archive.subarray(j+1)));
  }
  return {id,archives,march,roster,closest,alternatives,rules};
}
function write(build) {
  const {id,march,closest,alternatives}=build;
  assert.match(id,/^[a-f0-9]{16}$/);
  const put=(f,b)=>save('coordination/support/'+id+'/'+f,b,{immutable:true});
  const items=alternatives.map(({mode,archive,sha256,file,lua})=>{
    assert.equal(file,filename(mode));
    const fileBytes=read(put(file,archive));
    assert.equal(digest(fileBytes),sha256);
    const content=unpack(fileBytes);
    assert.deepEqual([...content.keys()],[script]);
    assert.equal(content.get(script).toString('utf8'),lua);
    return {mode,file,sha256,size:fileBytes.length};
  });
  const receipt={id,scenario:script,installedXML:known.get('patch/'+map),options:standard,
    width:29.58,spacing:38,closestReserveCentre:closest,march,items};
  const p=put('audit.json',JSON.stringify(receipt,null,2)+'\n');
  assert.deepEqual(JSON.parse(fs.readFileSync(p,'utf8')),receipt);
  return receipt;
}
module.exports={create,write,source,script,installed,verify,resolve,route};
if(require.main===module){
  const build=create();
  console.log('Offline historical alternatives • '+write(build).id+' • no installation or launcher change');
}
