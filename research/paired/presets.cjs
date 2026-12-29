'use strict';
// Work from an observed Dry Grassy Flatlands header. Only settings before the
// first player are retained. Never export player names or rewrite a source file.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {readStable,preset}=require('../replays/reader.cjs');
const {digest}=require('../../coordination/variant.cjs');
const {map,presets}=require('./plan.cjs');
const headerBytes=508,headerHash='b4cf72d5706abe52f50e77606724f0e8efb09c0ab38e7143d869437a9fc4c602';
const unitFooter=Buffer.from('00000000010000','hex');
const armyHeader=Buffer.from('000100000001000000030000000200000010270000','hex');
const extension='.empire_battle_preferences';
function header(bytes){
  const source=preset(bytes);
  assert(source.map===map&&source.period==='Late','Expected Late Grassy Flatlands');
  const settings=bytes.subarray(0,headerBytes);
  assert.equal(digest(settings),headerHash,'Unsupported weather, funds, scenario or language');
  assert(bytes.subarray(headerBytes,headerBytes+armyHeader.length).equals(armyHeader));
  return Buffer.from(settings);
}
function locate(folder){
  if(!folder||!fs.existsSync(folder))return null;
  const stat=fs.lstatSync(folder);
  if(!stat.isDirectory()||stat.isSymbolicLink()||path.relative(folder,fs.realpathSync(folder)))return null;
  const files=fs.readdirSync(folder).filter(f=>f.toLowerCase().endsWith(extension));
  if(files.length>64)return null;
  for(const name of files){
    if(/^svea_/i.test(name))continue;
    try{
      const target=path.join(folder,name);
      if(fs.lstatSync(target).nlink!==1)continue;
      return header(readStable(target,65536));
    }catch{/* Unsupported setups are left alone. */}
  }
  return null;
}
function counted(s,wide=false){
  assert(/^[a-zA-Z0-9_]{1,64}$/.test(s));
  const n=Buffer.alloc(2);n.writeUInt16LE(s.length);
  return Buffer.concat([n,Buffer.from(s,wide?'utf16le':'ascii')]);
}
function army(side){
  assert(side.units.length>0&&side.units.length<=6);
  const count=Buffer.alloc(4);count.writeUInt32LE(side.units.length);
  return Buffer.concat([armyHeader,counted(side.faction),Buffer.from([Number(side.human)]),
    counted(side.human?'Lead':'Rival',true),count,
    ...side.units.flatMap(u=>[counted(u.id,true),unitFooter]),Buffer.alloc(3)]);
}
function generate(settings,lineups=presets){
  assert.equal(settings.length,headerBytes);assert.equal(digest(settings),headerHash);
  const files=new Map();
  for(const {name,setup} of lineups){
    assert(/^[a-z0-9_]{1,32}$/i.test(name)&&!files.has(name+extension));
    assert.equal(setup.sides.length,2);
    const bytes=Buffer.concat([settings,...setup.sides.map(army),Buffer.alloc(1)]);
    assert.deepEqual(preset(bytes),setup);
    assert(header(bytes).equals(settings));
    files.set(name+extension,bytes);
  }
  return files;
}
function standard(){
  return process.env.APPDATA?path.join(process.env.APPDATA,'The Creative Assembly','Empire','battle_preferences'):null;
}
module.exports={locate,generate,standard,header,extension};
