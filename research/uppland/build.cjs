'use strict';
// Assemble a local-only comparison from the vetted Uppland portraits, weapon
// effects and Swedish speech. No third-party artwork or audio goes into Git.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {digest,unpack,pack}=require('../../coordination/variant.cjs');
const {worktrees}=require('../../coordination/lock.cjs');
const {readStable,preset}=require('../replays/reader.cjs');
const {locate,standard,generate,extension}=require('../paired/presets.cjs');
const {map}=require('../paired/plan.cjs');
const {root,save}=require('../company/local.cjs');
const {file,lineups}=require('./plan.cjs');
const pinned={
  Arms:'77a7b10d69961e50fa2f3aab890d41e6144e37a531514810334279cd9570b64f',
  Orders:'c34aa1f150dcb58b590f9cffa740c9eb35eeb0f546563064827e64a43504ced4',
  FieldOrders:'492fc8dd2d95c06c191460a0a77b6ff337b2b8afa57614690b6cfdae97f24e4c'
};
function inputs(){
  const models=worktrees().filter(r=>fs.existsSync(path.join(r,'display/uppland.cjs')));
  assert.equal(models.length,1,'Expected a single Uppland checkout');
  const dir=path.join(models[0],'local/swedish-line/mixed');
  const art=readStable(path.join(dir,'Uppland_Plates.pack'),2*1024*1024);
  assert.equal(digest(art),'3295b0f33f45bd20c9c8ec4268fc7d830ddb7708c3a72990ed1bf2a356e77d71');
  const files=unpack(art);assert.equal(files.size,35);
  const api=require('../../build.cjs');
  const records=[...files].map(([name,data])=>({name,data}));
  const table=t=>api.fragments(t,records,api.formats[t]).map(r=>r.row);
  const ids=Array.from({length:6},(_,i)=>'uplmx_review'+(i+1));
  const units=table('units'),land=table('unit_stats_land');
  assert.deepEqual(units.map(u=>u[0]),ids);assert.deepEqual(land.map(u=>u[0]),ids);
  for(const [i,u] of units.entries()){
    assert.deepEqual(u.slice(4,6),[691+i,651+i]);
    assert.equal(land[i][1],300);assert.equal(land[i][53],0);
    assert(files.has('ui\\units\\icons\\'+u[12]+'.tga'));
  }
  assert.equal(api.unique(api.land,'euro_line_infantry_bava').row[1],300);
  const sound=path.join(root,'Sound');
  const catalog=require('../../coordination/csv.cjs')(readStable(path.join(sound,'Paths.csv')),'Paths.csv',844);
  const rows=new Map(catalog.map(r=>[r.path.replaceAll('/','\\').toLowerCase(),r]));
  const counts={};
  for(const [name,hash] of Object.entries(pinned)){
    const b=readStable(path.join(sound,'Svea_'+name+'.pack'),24*1024*1024);
    assert.equal(digest(b),hash,'Recheck the '+name+' sound build');
    counts[name]=0;
    for(const [target,sample] of unpack(b)){
      if(name!=='Arms'&&!target.startsWith('sw\\'))continue;
      const r=rows.get(target.toLowerCase());
      assert(r&&r.module===name&&r.sha256===digest(sample)&&Number(r.bytes)===sample.length,target);
      if(name==='Arms'){
        assert(target.startsWith('sfx\\weapons\\')&&target.endsWith('.wav'));
        assert.equal(sample.toString('ascii',0,4),'RIFF');assert.equal(sample.toString('ascii',8,12),'WAVE');
        assert.equal(sample.readUInt32LE(4),sample.length-8);
      }else{
        assert(target.endsWith('.mp3')&&sample.readUInt16BE(0)>>>5===2047);
      }
      assert(!files.has(target));files.set(target,sample);counts[name]++;
    }
  }
  assert.deepEqual(counts,{Arms:116,Orders:4,FieldOrders:6});
  assert.equal([...files.keys()].filter(s=>s.includes('musket')).length,25);
  const credits=readStable(path.join(dir,'Uppland_Plates-CREDITS.md'),32768);
  return {files,credits};
}
function build(mode='uppland'){
  assert(['uppland','replies'].includes(mode));
  const {files,credits}=inputs();
  require('./regiment.cjs').adapt(files);
  const voice=require('./voices.cjs').mix(files);
  assert.equal(voice.paths,47);
  assert.equal(voice.levels.length,25);
  const control=pack(files);
  let packed=control,events;
  if(mode==='replies'){
    const gain=require('./gain.cjs');
    events=gain.comparison();
    assert.equal(digest(control),'5cf4ced9659123fec2bcb0f67acbb984eda6314c160c37e9d75fd6035dc64d40');
    assert(!files.has(gain.key));
    files.set(gain.key,events.out);
    packed=pack(files);
    const diff=require('../../coordination/variant.cjs').diff(control,packed);
    assert.deepEqual(diff,{changed:[],added:[gain.key],removed:[]});
    gain.verify(events.original,unpack(packed).get(gain.key));
  }
  require('./regiment.cjs').verifyChoices(unpack(packed));
  const outputs=new Map([[file,packed]]);
  const settings=locate(standard());
  assert(settings,'The verified dry Grassy Flatlands setup is missing.');
  for(const [name,b] of generate(settings,lineups)){
    const s=preset(b);
    assert.equal(s.map,map);assert.equal(s.sides[0].units.length,s.sides[1].units.length);
    assert(s.sides[0].units.every(u=>/^uplmx_(?:review[1-6]|test(?:698|702))$/.test(u.id)));
    assert(s.sides[1].units.every(u=>u.id==='euro_line_infantry_bava'));
    outputs.set(name,b);
  }
  const items=[...outputs].map(([target,b])=>({target,sha256:digest(b),size:b.length,
    local:target===file?target:target.slice(0,-extension.length)+'.candidate'}));
  const signature=digest(JSON.stringify(items)),revision=signature.slice(0,16);
  const manifest={revision,items},folder='coordination/'+mode+'/'+revision+'/';
  for(const item of items){
    const out=save(folder+item.local,outputs.get(item.target),{immutable:true});
    assert.equal(digest(readStable(out,24*1024*1024)),item.sha256);
  }
  save(folder+'Uppland_Plates-CREDITS.md',credits,{immutable:true});
  save(folder+'mix.json',JSON.stringify(voice,null,2)+'\n',{immutable:true});
  if(events)save(folder+'events.json',JSON.stringify(events.report,null,2)+'\n',{immutable:true});
  save('coordination/'+mode+'/manifest.json',JSON.stringify(manifest,null,2)+'\n');
  return manifest;
}
module.exports={inputs,build};
if(require.main===module){
  const m=build();console.log(digest(JSON.stringify(m.items)),m);
}
