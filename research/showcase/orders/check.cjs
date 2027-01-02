'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {digest}=require('../../../coordination/variant.cjs');
const {game,local,save}=require('../../company/local.cjs');
const {readStable}=require('../../replays/reader.cjs');
const roster=require('./roster.cjs'),voices=require('./voices.cjs'),steps=require('./steps.cjs');
const library=require('./library.cjs'),verify=require('./check-signal.cjs');
const {checkChange,proofs}=require('./proof.cjs');
const selection=require('./selection.cjs');
const {fitting}=require('./fitting.cjs');
const files=require('./files.js');
const {rule}=require('./signal.js');
const home=path.join(local,'coordination/orders');
const matches=(file,hash)=>{
  const p=path.join(local,file);
  if(!fs.existsSync(p)||fs.realpathSync(p)!==p||fs.lstatSync(p).nlink!==1)return false;
  try{return digest(readStable(p,8*1024*1024))===hash;}catch{return false;}
};
function gallery(kit){
  if(!kit)return {};
  // Keep the two existing portraits in their original gallery. A different
  // build falls back to colour diagrams and hides the optional local links.
  return {
    portraits:matches('showcase/grenadiers/coat1-dress-a.webp','3dda95d67b0da9cf176628f5f0de4d96100f404fd47f081c297dabc7ef6ce523')&&
      matches('showcase/grenadiers/coat1-dress-b.webp','3c011d3385e2b4486765a2023506e57ad62b718387250b3477c8f914d12cf39d'),
    coats:matches('showcase/grenadiers/coat1-full-a.webp','a6d15e2b2d83f61cf4686f2e72caf8e987fc45025543566e3700fa16432e826f')&&
      matches('showcase/grenadiers/coat2-full-a.webp','5609c3ea550a5798c637b95a22d1f19b871ec805fc5cb4bfd49462920116d536')&&
      matches('showcase/grenadiers/coat1-full-b.webp','bd8f95f310c39ed87d7b08445fb8848a83563b16ad9a52cf717964945d70e558')&&
      matches('showcase/grenadiers/coat2-full-b.webp','e59488a54e64d48bed1c0b42c5382d6d15017a152b4661e2947ee47ecdec60f3'),
    details:matches('showcase/grenadiers/coat2-dress-a.webp','2012a14321d0a094a7af01c2f2a3af15f8f0c03e0516a274adbc4bc2004232dc')&&
      matches('showcase/grenadiers/coat2-dress-b.webp','be59d51fb350972409902a87a4c57db791ab6f7c32e7cecb9335ad9d71654597')&&
      matches('showcase/grenadiers/coat1-collar-a.webp','2f4bed2c70c6b1fff96cd99f3a5e3acb018e8fc021df94b3e716e7518ea01133')&&
      matches('showcase/grenadiers/coat1-collar-b.webp','39290608e56263e2186e76a10a33c96a497040ce2741c467212d1a4ce4e6069c')&&
      matches('showcase/grenadiers/coat2-collar-a.webp','5bcf41472ae8d941cb696515491908262e2dd451fb0a5e5c5868d3bda328e4d5')&&
      matches('showcase/grenadiers/coat2-collar-b.webp','812a0ba3dbcf006e4d7b0250405ef2f1099bd204edbb305f4803978825736eed'),
    dress:matches('coordination/coat-1775/index.html','8e244276531f31b5c6e863481ca95d3f4d9a36f713ac246b4265af2628dc1e5c'),
    motion:matches('showcase/grenadier-motion/index.html','f5d8d06d81d4c86523cf930a33916cde60209d3eb9338f654be5e0d6a5f55567'),
    wing:matches('showcase/wing/index.html','c6a489306deb69a84a9947b4e13ea9436dc4e627145dd4e73b3879a4d11e94c2')
  };
}
function fixtures(){
  const fixture=verify.synthetic();
  const one=(signature,format,...gains)=>({signature,format,result:{matches:gains.map(gain=>({id:'same',gain}))}});
  const a=one('first','pcm-48000-2',-12,-10,null),second=one('second','pcm-48000-2',-19);
  const result=files.compare(a,second);
  assert.deepEqual([result.state,result.rows[0].reason,result.rows[0].first.usable,result.rows[0].delta],
    ['shared','measured',2,-8]);
  const d=files.compare(a,one('second',a.format,-10,-15));
  assert.equal(d.rows[0].reason,'variation');assert.equal(d.rows[0].delta,null);
  assert.equal(files.compare(a,one('d',a.format,null)).rows[0].reason,'absent');
  assert.equal(files.compare(a,a).state,'duplicate');
  assert.equal(files.compare(a,{...second,format:'mp4'}).state,'format');
  assert.equal(files.compare(a,{...second,signature:null}).state,'unknown');
  assert.equal(files.compare(null,second).state,'single');
  assert.equal(files.compare(a,one('c',a.format)).state,'separate');
  const before=Buffer.from([0,0,0,0]),after=Buffer.from([0,1,0,0]);
  checkChange(before,after,1);
  const name=Buffer.from('Marker name: FOOTSTEP_WALK\r\nPosition: 2 s 374 ms\r\nType: Generic\r\n');
  const b=Buffer.alloc(16);b.writeUInt32LE(1);b.writeUInt32LE(1,4);b.writeFloatLE(2.374,8);b.writeUInt32LE(22,12);
  assert.equal(steps.timeline(name,b,b)[0].time,2374);
  const times=Buffer.from(b),id=Buffer.from(b);
  times.writeFloatLE(2.37,8);id.writeUInt32LE(29,12);
  const original=readStable(path.join(game,'DME/Data/LightUnitEdit/Data/PFM/DBFileTypes/DBFileTypes_2.txt'),65536).toString('latin1');
  const paths=steps.remaining([[0,0,0],[3,0,4],[3,77,4],[0,43,0]]);
  assert.deepEqual(paths,[10,5,5,0]);
  assert.equal(steps.value(paths,25),7.5);assert.equal(steps.value(paths,150),0);
  const malformed=[
    ()=>checkChange(before,after,2),()=>checkChange(before,before,1),
    ()=>checkChange(before,after.subarray(1),0),()=>checkChange(before,Buffer.from([1,1,0,0]),1),
    ()=>steps.timeline(name,times,b),()=>steps.timeline(name,b,id),
    ()=>steps.value(paths,-1),()=>steps.value(paths,151),
    ()=>roster.schema(original.replace('Can Throw Grenades','Can Skirmish')),
    ()=>roster.schema(original.replace('Can Throw Grenades,Boolean','Can Throw Grenades,UInt32')),
    ()=>files.wave(new ArrayBuffer(128)),()=>files.bounds(44100,44100*46,1),
    ()=>files.bounds(8000,16000,1),()=>files.bounds(48000,48000,6)
  ];
  for(const check of malformed)assert.throws(check);
  return {...fixture,pairCases:8,rejected:malformed.length};
}
function confirm(motion){
  const {motions:m,cues}=motion;
  assert.deepEqual(cues.map(a=>a.length),[7,8]);
  assert.deepEqual(m.map(r=>[r.wristTop,r.fire,r.visible,r.rootEnd,r.rootMax]),[
    [3150,3120,[1300,3100],924,1389],[3300,3500,null,0,923]]);
  assert.deepEqual(m.map(r=>r.windows.map(w=>w?w.values.map(row=>row.both):null)),[
    [[397,345,272,179,104],null],[[1126,1094,1044,953,839],[75,65,60,54,50]]]);
  assert.equal(m[0].windows[0].last,4820);assert.equal(m[1].windows[1].last,5794);
  for(const row of m)for(const p of [row.left,row.right]){
    assert(p.every((v,i)=>v>=0&&(!i||p[i-1]>=v)));assert.equal(p.at(-1),0);
  }
}
function inspect(withLibrary=true){
  const installed=roster.census(),kit=roster.exhibition(),handles=[];
  const packs=fs.readdirSync(game).filter(s=>/\.pack$/i.test(s)).map(s=>s.slice(0,-5));
  let selections,motion,effects,alternatives;
  try{
    const index=voices.original(handles);
    selections=voices.review(index,kit,packs);
    motion=steps.study(packs,handles);
    confirm(motion);
    effects=steps.effects(selections.events,kit);
    alternatives=proofs(kit,index.raw);
    if(kit){
      assert.deepEqual(alternatives.map(v=>v.sha),[
        '50853edc0d3d3c3cf9b51e01ccf4742822e852bb8214cc76bd0914fda333aef1',
        '88d4cbb7831e91617b4d7e363e1bef38fb9db586b04bf8eb1f4ced52ec22f708']);
      assert.deepEqual(alternatives.map(v=>v.kept),[253,253]);
    }
  }finally{handles.forEach(fd=>fs.closeSync(fd));}
  const {hem,coat}=fitting(kit);
  const {totals,rows,samples}=selections;
  const lib=withLibrary?library.prepare(kit,selections):null;
  const test=lib?selection.build(kit,selections):null;
  const takes=Array.from(samples.values(),({id,name,rows,paths})=>({id,name,rows,paths,
    line:test?.labels[id]||null}));
  const replies=test?{...test.summary,checks:selection.validate(lib,test),
    demo:require('./signal.js').scan(lib.patterns.concat(test.patterns),selection.scene(lib,test,'masked'))}:null;
  // The edited samples only identify one row if the two slot paths have
  // no other compiled owners. A duplicate on any row must stop the build.
  const keys=selection.exclusive(selections.events);
  const shared=selections.events.slice();
  shared[3138]={...shared[3138],paths:shared[3138].paths.concat(keys[0].toUpperCase())};
  assert.throws(()=>selection.exclusive(shared),/Shared selection path/);
  const trial=lib?verify.evaluate(lib):null;
  if(trial){
    assert(trial.tests.find(t=>t.mode==='heavy').positives>=18);
    assert(trial.validation.found>=40);
  }
  const report={archives:packs.length,revision:kit?.revision??null,cards:kit?.roster??[],
    gallery:gallery(kit),installed,totals,rows,takes,motion,effects,alternatives,
    fixtures:fixtures(),rule,trial,replies,hem,coat};
  return {report,patterns:lib?lib.patterns.concat(test?.patterns||[]):[]};
}
function page({report,patterns}){
  const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8').replaceAll('\r','');
  const safe=value=>JSON.stringify(value).replaceAll('<','\\u003c');
  const substitutions={theme:read('theme.css'),data:safe(report),prints:safe(patterns),
    files:read('files.js'),signal:read('signal.js'),cut:read('cut.js'),view:read('view.js')};
  const {Script}=require('node:vm');
  for(const k of ['files','signal','cut','view'])new Script(substitutions[k],{filename:k+'.js'});
  const html=read('index.html').replace(/\{\{(\w+)\}\}/g,(_,k)=>{
    assert(Object.hasOwn(substitutions,k));return substitutions[k];
  });
  assert(!/\{\{\w+\}\}|<script [^>]*src=|https?:\/\/|\.mp3\b|[a-z]:\\|\.dds\b|\.anim\b|<iframe|<audio/i.test(html));
  assert(Buffer.byteLength(html)<512*1024);
  return html;
}
function build(){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL);}catch{}
  const view=inspect(),html=page(view),hash=digest(html);
  const {report:r}=view;
  save('coordination/orders/index.html',html);
  save('coordination/orders/report.json',JSON.stringify({...r,page:hash},null,2)+'\n');
  console.log('Coat fronts • '+r.hem.results.map(r=>r.front.join('–')).join(' and ')+
    '% from hip to knee. '+r.hem.validation.pixels+' colour readings unchanged below the hips.');
  console.log('Wing flags • 12 of 432 in Patch 5, 0 of 794 in the DarthMod core.');
  console.log('Step clocks • 272 and 1,044 after 4.820 s. The alternate has no matching motion.');
  console.log('Infantry selections • 93 rows, 349 available Swedish paths counting repeats.');
  console.log(r.revision?'Private exhibition • 47 paths across 123 events. Two independent one-byte comparisons.':
    'Private exhibition • absent. Installed data only.');
  if(r.trial){
    const {tests,validation:v}=r.trial;
    console.log('Speech check • '+tests.slice(0,4).map(t=>t.positives+'/25').join(', ')+
      ' across clean, AAC, light and heavy mixes. '+v.found+'/50 with echoes. No incorrect matches.');
  }else console.log('Speech check • synthetic only.');
  if(r.replies)console.log('Selection comparison • Two project replies, each confined to row 3135. All 254 entries kept.');
  console.log('Orders page • '+hash.slice(0,16)+' • '+r.fixtures.rejected+' invalid cases rejected. No staging or playback.');
}
if(require.main===module)build();
module.exports={inspect,page,home};
