'use strict';
// Read-only. No destinations, no activation, no profile access, no exports of native records.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {game,hash,decode,encode,digest}=require('../../reserves/formations.cjs');
const {preset,readStable}=require('../../replays/reader.cjs');
const {file,limit,formations,lineups}=require('../plan.cjs');
const local=path.resolve(__dirname,'../../../local/coordination/showcase');
const pins={
  groupformations:'76993c8ac4b27d093f4b6bb8eb96a59747c36ba5ddcf692fbdedcb75e7e33079',
  patch:'7d743081c33e1778ce8e9e2543d3875e9b773deeb34f2ee0f8e48376e908b8b4',
  patch5:'9705fe25dc99b159319c592caed107f412bc990fdfce1810467769c8b2322172',
  DME_darthmod:digest
};
const scenarios={
  brandywine:'b3f0df5f29dea4e8ef801a8d57ff338b221743cae8efa55d0013404c71e4307d',
  fontenoy:'f451a96ccba3e122e3843fc21041a659251c1e68afd0d0fa6b59de7c6985292f',
  rossbach:'5ba774a57559e84ab6ff93f44155aa98bf9cce2a0c0da2314497afa676e4999d'
};
const fields={Muskets:'infantry_line',Pikes:'infantry_melee',Grenadiers:'infantry_grenadiers'};
const expectedPresets=[
  '170256dbfcd34667e0247f3e08e20cce7d5bc7cf77a93e1035408a9aeb288a71',
  '2fc28ca5ac820869b00a3ddcc21860ae69ff9ed66ff1c91bca50d0f963cd42fb'
];
function plain(filename){
  assert(!path.relative(filename,fs.realpathSync(filename)),'Linked input');
  const a=fs.lstatSync(filename,{bigint:true});
  assert(a.isFile()&&!a.isSymbolicLink()&&a.nlink===1n,'Expected one regular file');
  return a;
}
// Seek only the named members. The private pack digest is streamed, never copied.
function members(filename,names,artifact=null){
  const before=plain(filename),size=Number(before.size);
  const fd=fs.openSync(filename,'r');
  function read(start,n){
    assert(n>=1&&n<=8*1024*1024&&start>=0&&start+n<=size);
    const bytes=Buffer.alloc(n);
    assert.equal(fs.readSync(fd,bytes,0,n,start),n);
    return bytes;
  }
  try{
    const h=read(0,24);
    assert.equal(h.toString('latin1',0,4),'PFH0');
    const indexStart=24+h.readUInt32LE(12),index=read(indexStart,h.readUInt32LE(20));
    const selected=new Map();
    let cursor=0,offset=indexStart+index.length;
    for(let j=0;j<h.readUInt32LE(16);j++){
      const n=index.readUInt32LE(cursor),end=index.indexOf(0,cursor+4);
      assert(end>cursor+4&&offset+n<=size);
      const key=index.toString('utf8',cursor+4,end).toLowerCase();
      if(names.includes(key)){
        assert(!selected.has(key)&&n<=128*1024,'Ambiguous or oversized member');
        selected.set(key,read(offset,n));
      }
      if(artifact)assert(key!=='groupformations.bin'&&!key.startsWith('scenarios\\'),'Unexpected shared formation or scenario');
      cursor=end+1;offset+=n;
    }
    assert.equal(offset,size);assert.equal(cursor,index.length);assert.equal(selected.size,names.length);
    if(artifact){
      assert.equal(size,artifact.size);assert(size<=limit);
      const sum=createHash('sha256'),chunk=Buffer.alloc(256*1024);
      for(let at=0;at<size;at+=chunk.length){
        const n=Math.min(chunk.length,size-at);
        assert.equal(fs.readSync(fd,chunk,0,n,at),n);
        sum.update(chunk.subarray(0,n));
      }
      assert.equal(sum.digest('hex'),artifact.sha256,'Private pack differs from manifest');
    }
    for(const current of [plain(filename),fs.fstatSync(fd,{bigint:true})]){
      for(const key of ['dev','ino','size','mtimeNs','ctimeNs'])assert.equal(current[key],before[key],'Unstable input');
    }
    return names.map(n=>selected.get(n));
  } finally {fs.closeSync(fd);}
}
function installed(pack,...keys){return members(path.join(game,pack+'.pack'),keys);}
function nativeTemplates(){
  const records={},versions=[];
  for(const [pack,expected] of Object.entries(pins)){
    const [raw]=installed(pack,'groupformations.bin');
    assert.equal(hash(raw),expected,'Unsupported '+pack+' formation data');
    const forms=decode(raw);
    assert(encode(forms).equals(raw),'Incomplete template round trip');
    const swedish=forms.find(f=>f.name==='Swedish Pike and Musket');
    assert.deepEqual(swedish.factions,['sweden']);
    assert(forms.every(f=>[f.name,...f.factions].every(key=>!key.includes('svea_u'))));
    versions.push({pack,templates:forms.length,swedishPriority:swedish.priority});
    records[pack]=forms;
  }
  const dme=records.DME_darthmod,record=name=>dme.find(f=>f.name===name);
  const swedish=record('Swedish Pike and Musket');
  const p5=records.patch5.find(f=>f.name===swedish.name);
  assert.deepEqual({...swedish,priority:p5.priority},p5);
  assert.equal(swedish.priority,0);assert.equal(p5.priority,1);
  const prefs=b=>b.preferences.map(p=>p.category);
  assert.deepEqual(prefs(swedish.blocks[0]),[19]);
  for(const i of [1,2]){
    assert.equal(swedish.blocks[i].relativeTo,0);
    assert.deepEqual(prefs(swedish.blocks[i]),[0,1,2]);
  }
  const drag=record('Multiple Selection Drag Out Land').blocks;
  assert.equal(drag.length,1);assert.deepEqual(prefs(drag[0]),[46]);
  const standard=record('Single Line Standard').blocks[0];
  const weights=[15,18,19].map(c=>standard.preferences.find(p=>p.category===c).weight);
  assert.deepEqual(weights,[1,1,1]);
  return {versions,swedishBlocks:swedish.blocks.length,swedishMinimum:swedish.minimum,
    singleLineWeights:weights,dragBlocks:drag.length,dragSpacing:drag[0].spacing};
}
function shortcuts(){
  const [keys]=installed('patch2','text\\default_keys.xml');
  assert.equal(hash(keys),'4ff829d3d1c7e405c6ca6ad7c3938cb57d581c665937cbf45636c7bc41f216e5');
  const s=keys.toString('utf8');
  assert.match(s,/<func name="toggle_group"[^>]*>\s*<key>G<\/key>/);
  assert.match(s,/<func name="battle_land_formation_single_line"[^>]*>\s*<key modifier\s*="ALT">4<\/key>/);
  return {toggleGroup:'G',singleLine:'Alt+4'};
}
function inspectPreset(b,index){
  const setup=preset(b);
  assert.deepEqual(setup,lineups[index].setup,'Unexpected roster, order, map or period');
  assert.equal(hash(b),expectedPresets[index],'Unreviewed settings or per-unit bytes');
  // Only the pinned shape is supported. Verify each ID and each of the seven
  // opaque bytes directly following it, including repeated Russian cards.
  let cursor=0;
  for(const side of setup.sides){
    for(const {id} of side.units){
      const text=Buffer.from(id,'utf16le'),pos=b.indexOf(text,cursor);
      assert(pos>1&&b.readUInt16LE(pos-2)===id.length);
      cursor=pos+text.length;
      assert.equal(b.subarray(cursor,cursor+7).toString('hex'),'00000000010000');
      cursor+=7;
    }
  }
  return {bytes:b.length,perCardTailBytes:7,distinctTails:1};
}
function lineup(cards,units,land,classes){
  const rows=cards.map((card,i)=>{
    const u=units[i],l=land[i];
    assert.equal(u[0],card.id);assert.equal(l[0],card.id);
    assert.equal(u[2],'infantry');assert.equal(u[3],fields[card.role]);
    const category=classes.indexOf(u[3]);
    assert(category>=0);assert.equal(l[1],card.men);assert.equal(l[43],card.ranks);
    assert.equal(l[44],Math.fround(.85));assert.equal(l[45],2);
    assert.equal(card.files,l[1]/l[43]);
    return {category,files:card.files};
  });
  assert.equal(rows.length,6);assert.deepEqual(rows.slice(3),rows.slice(0,3));
  const counts=new Map();
  let permutations=1;
  for(const {category} of rows){
    const n=(counts.get(category)||0)+1;counts.set(category,n);permutations*=n;
  }
  assert.equal(permutations,48);
  return {classes:rows.map(r=>r.category),files:rows.map(r=>r.files),permutations,
    filePitch:+land[0][44].toFixed(3),rankPitch:land[0][45]};
}
function privateInputs(){
  const manifest=path.join(local,'manifest.json');
  plain(manifest);
  const bytes=readStable(manifest,16384),{revision,items}=JSON.parse(bytes);
  assert.match(revision,/^[0-9a-f]{16}$/);
  assert.equal(items.length,3);assert.equal(hash(JSON.stringify(items)).slice(0,16),revision);
  assert.equal(items[0].target,file);assert.equal(items[0].local,file);
  const folder=path.join(local,revision);
  const names=['units','unit_stats_land'].map(t=>'db\\'+t+'_tables\\000_svea_uppland_showcase');
  const db=members(path.join(folder,file),names,items[0]);
  const [classBytes]=installed('main','db\\unit_class_tables\\unit_class');
  assert.equal(hash(classBytes),'ce7bed2206bc374c9568a2c5266ed74c59cb394ec202910e8f94dd10cbdbe733');
  // Import mode of the existing DB parser checks its stock inputs and returns
  // before the builder. Never permit an alternate game path from argv.
  assert(!process.argv[2]);
  const api=require('../../../build.cjs');
  const classes=api.fragments('unit_class',[{name:'db\\unit_class_tables\\unit_class',data:classBytes}],'ss').map(r=>r.row[0]);
  assert.equal(classes.length,45);assert.equal(new Set(classes).size,45);
  assert.deepEqual([0,1,2,15,18,19].map(i=>classes[i]),['artillery_fixed','artillery_foot','artillery_horse',
    'infantry_grenadiers','infantry_line','infantry_melee']);
  const tables=['units','unit_stats_land'].map((key,i)=>{
    assert.equal(db[i].readUInt32LE(),0xfffefdfc);assert.equal(db[i].readUInt32LE(4),[3,2][i]);
    const rows=api.fragments(key,[{name:names[i],data:db[i]}],api.formats[key]).map(x=>x.row);
    assert.equal(rows.length,12);return rows;
  });
  const years=formations.map(({year,cards},i)=>{
    const item=items[i+1],key='Svea_'+year;
    assert.equal(item.local,key+'.candidate');assert.equal(item.target,key+'.empire_battle_preferences');
    const candidate=path.join(folder,item.local);plain(candidate);
    const b=readStable(candidate,65536);
    assert.equal(item.size,b.length);assert.equal(item.sha256,hash(b));
    const info=inspectPreset(b,i);
    const [units,land]=tables.map(t=>t.slice(i*6,i*6+6));
    return {year,...info,...lineup(cards,units,land,classes)};
  });
  assert(bytes.equals(readStable(manifest,16384)),'Showcase changed during audit');
  return {revision,years};
}
// A conservative XML subset for the three pinned local examples. This does
// not infer that campaign or ordinary custom battles consume scenario XML.
function readScenario(xml){
  const sides=[...xml.matchAll(/<alliance\b[^>]*>([\s\S]*?)<\/alliance>/g)];
  assert.equal(sides.length,2);
  return sides.map(([,part])=>{
    const units=[...part.matchAll(/<unit\s+[^>]*>([\s\S]*?)<\/unit>/g)];
    assert(units.length>0&&units.length<=64);
    assert.equal(units.length,(part.match(/<unit\b/g)||[]).length);
    return units.map(([,u])=>{
      function one(pattern){
        const values=[...u.matchAll(pattern)];
        assert.equal(values.length,1,'Missing or repeated unit property');
        return values[0].slice(1);
      }
      one(/<unit_type type="([\w]+)"\s*\/>/g);
      const [x,y]=one(/<position x="([-.\d]+)" y="([-.\d]+)"\s*\/>/g).map(Number);
      const [a]=one(/<orientation radians="([-.\d]+)"\s*\/>/g).map(Number);
      const [width]=one(/<width metres="([-.\d]+)"\s*\/>/g).map(Number);
      assert([x,y,a,width].every(Number.isFinite)&&width>0);
      return {x,y,a};
    });
  });
}
function scenarioStudy(){
  const cases=Object.keys(scenarios);
  const xml=installed('patch',...cases.map(k=>'scenarios\\battle_of_'+k+'.xml'));
  const samples=[];
  for(const [i,b] of xml.entries()){
    assert.equal(hash(b),scenarios[cases[i]],'Unexpected scenario source');
    const sides=readScenario(b.toString('utf8'));
    for(const [j,side] of sides.entries()){
      const enemy=sides[1-j];
      const mean=k=>enemy.reduce((sum,p)=>sum+p[k],0)/enemy.length;
      const x=mean('x'),y=mean('y');
      for(const p of side)samples.push({dx:x-p.x,dy:y-p.y,s:Math.sin(p.a),c:Math.cos(p.a)});
    }
  }
  // Facing the opposite roster's centre is a proxy. Flank deployments, reserve
  // units and ambushes are good reasons for the proxy to be wrong.
  const scores=[];
  for(const swap of [false,true])for(const h of [1,-1])for(const v of [1,-1]){
    const count=samples.filter(({dx,dy,s,c})=>dx*h*(swap?c:s)+dy*v*(swap?s:c)>0).length;
    scores.push({swap,h,v,count});
  }
  scores.sort((a,b)=>b.count-a.count);
  assert.deepEqual(scores[0],{swap:false,h:1,v:1,count:94});
  return {cases,units:samples.length,forwardHypothesis:'x = sin(angle), y = cos(angle)',
    enemyInFrontHalfPlane:scores[0].count,runnerUp:scores[1].count};
}
function audit(){
  assert(!process.argv[2],'This reader accepts no arguments');
  return {templates:nativeTemplates(),defaultBindings:shortcuts(),scenario:scenarioStudy(),showcase:privateInputs()};
}
module.exports={audit,inspectPreset,readScenario,lineup};
if(require.main===module)console.log(JSON.stringify(audit(),null,2));
