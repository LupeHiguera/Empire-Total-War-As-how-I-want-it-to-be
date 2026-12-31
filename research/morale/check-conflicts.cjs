'use strict';
// Single-read recognition only. No timers, live source, voices or playback.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {identity,readSynthetic}=require('./voices.cjs');
const {digest}=require('../../coordination/variant.cjs');
const {game,local,save}=require('../company/local.cjs');
const filename='morale/label-conflicts.json';
const sizes=[10,11,12,16];
const fonts=[0,1,2],scales=[2,3];
const groups=['One label','Ordinary context','Unsupported conflict','Two regular states'];
const policies=['Current','Exact veto','Spelling veto','One line'];
const stamp=()=>digest([identity(),...['ConflictGuard.cs','ConflictStudy.cs'].map(
  f=>digest(fs.readFileSync(path.join(__dirname,f))))].join('\n'));

function grid(){
  const keys=[];
  for(const font of fonts)for(let label=0;label<7;label++)for(const theme of [0,1])
    for(const size of sizes)for(const type of [0,1,2+(label+theme+size+2*font)%5])
      for(const scale of scales)keys.push([font,label,theme,size,type,scale]);
  return keys;
}
function analyze(rows){
  assert(Array.isArray(rows)&&rows.length===1008);
  const expected=new Set(grid().map(key=>key.join('/')));
  const second=new Map(),agreement={alone:0,context:0,conflicts:0,mislabeled:0};
  const records=scales.map(scale=>({scale,times:[],groups:groups.map(name=>({
    name,n:0,correct:policies.map(()=>0),wrong:policies.map(()=>0)
  }))}));
  for(const r of rows){
    assert(Array.isArray(r)&&r.length===11&&r.every(Number.isSafeInteger));
    assert(expected.delete(r.slice(0,6).join('/')),'Missing, repeated or invalid fixture');
    const [,label,,,type,scale,raw,exact,near,single,duration]=r;
    assert(raw>=-1&&raw<=6&&(exact===-1||exact===raw));
    assert((near===-1||near===exact)&&(single===-1||single===exact));
    assert(duration>0&&duration<90000*10000);
    // Match both enlargements by bitmap identity even when their execution
    // order differs. Equal outputs on one image do not count as two frames.
    const key=r.slice(0,5).join('/');
    if(second.has(key)){
      if(near>=0&&second.get(key)===near){
        if(type>=2)agreement.conflicts++;
        else if(near!==label)agreement.mislabeled++;
        else if(!type)agreement.alone++;
        else agreement.context++;
      }
      second.delete(key);
    }else second.set(key,near);
    const part=records[scale-2];
    part.times.push(duration);
    const sample=part.groups[type===6?3:Math.min(type,2)];
    sample.n++;
    for(const [k,out] of [raw,exact,near,single].entries()){
      if(out===-1)continue;
      if(type<=1&&out===label)sample.correct[k]++;
      else sample.wrong[k]++;
    }
  }
  assert.equal(expected.size,0);assert.equal(second.size,0);
  const results=records.map(({scale,groups,times})=>{
    times.sort((a,b)=>a-b);
    const p=q=>Math.round(times[Math.ceil(times.length*q)-1]/1000)/10;
    assert.equal(times.length,504);
    return {scale,groups,median:p(.5),high:p(.95),max:p(1)};
  });
  return {results,agreement};
}
function test(){
  const data=grid().map(key=>{
    const i=key[1],t=key[4];
    return [...key,i,t===6?-1:i,t<2?i:-1,t===0?i:-1,400000];
  });
  const sample=analyze(data);
  assert.deepEqual(sample.agreement,{alone:168,context:168,conflicts:0,mislabeled:0});
  assert.deepEqual(analyze(data.slice().reverse()),sample);
  for(const r of sample.results){
    const [a,b,c,d]=r.groups;
    assert.equal(r.high,40);
    assert.deepEqual(a.correct,[168,168,168,168]);assert.deepEqual(b.correct,[168,168,168,0]);
    assert.deepEqual(c.wrong,[c.n,c.n,0,0]);assert.deepEqual(d.wrong,[d.n,0,0,0]);
    assert.equal(c.n+d.n,168);assert(d.n>0&&c.n>0);
  }
  const mistaken=structuredClone(data);mistaken[0].splice(6,4,1,1,-1,-1);
  assert.deepEqual(analyze(mistaken).results[0].groups[0].wrong,[1,1,0,0]);
  assert.equal(analyze(mistaken).agreement.alone,167);
  const matchingError=structuredClone(data);
  for(const i of [4,5])matchingError[i].splice(6,4,0,0,0,-1);
  assert.equal(analyze(matchingError).agreement.conflicts,1);
  for(const change of [v=>v.pop(),v=>{v[0]=v[1];},v=>v[0].push(1),
    ...[[0,3],[1,7],[2,2],[3,9],[4,-1],[5,4],[6,-2],[7,3],[8,3],[9,3],[10,0],[10,NaN]]
      .map(([i,n])=>v=>{v[0][i]=n;})]){
    const bad=structuredClone(data);change(bad);assert.throws(()=>analyze(bad));
  }
}
function cached(){
  const file=path.join(local,filename);
  if(!fs.existsSync(file))return null;
  const stats=fs.lstatSync(file);
  assert(stats.isFile()&&stats.nlink===1&&stats.size<131072);
  const data=JSON.parse(fs.readFileSync(file,'utf8'));
  return data.stamp===stamp()?analyze(data.rows):null;
}
function run(){
  // The shared save helper checks this path before writing any report.
  // Validate it before requesting the three recognition batches.
  assert(fs.statSync(game).isDirectory(),'Empire data path must be a directory');
  const before=stamp(),rows=[];
  for(const font of fonts){
    const lines=readSynthetic(font);
    assert.equal(lines.length,336);
    for(const line of lines){
      const items=line.split(',');
      assert(items.length===11&&items.every(v=>/^-?\d+$/.test(v)));
      assert.equal(Number(items[0]),font);
      rows.push(items.map(Number));
    }
  }
  const result=analyze(rows);
  assert.equal(stamp(),before);
  save(filename,JSON.stringify({stamp:before,rows})+'\n');
  assert.deepEqual(cached(),result);
  console.log('Agreement after spelling veto',result.agreement);
  for(const r of result.results){
    console.log(r.scale+'x enlargement. Median '+r.median+' ms. 95th percentile '+r.high+' ms.');
    for(const [i,g] of r.groups.entries())console.log(g.name+' ('+g.n+') '+(i<2?'correct ':'incorrect ')+
      policies.map((p,k)=>p+' '+(i<2?g.correct:g.wrong)[k]).join(' / '));
  }
}
module.exports={test,analyze,cached};
if(require.main===module){
  test();
  if(process.argv.includes('--portable'))console.log('Nearby label controls passed.');
  else{
    assert(process.argv.length===2||process.argv.length===3&&!process.argv[2].startsWith('-'),
      'Supply the Empire data directory or use --portable for the data checks.');
    run();
  }
}
