'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const archive=require('../../coordination/variant.cjs');
const {installed,table}=require('./catalog.cjs');
const {unique,u32,str,fragments}=require('../../build.cjs');
const {readBase,inspect,prepare,verifyLocal}=require('./ship.cjs');
const {calculate,sample}=require('./study.js');
const geometryChecks=require('./check-math.cjs');
function archiveTest(){
  const rows=new Map([['db\\first',Buffer.of(1,2)],['misc\\second',Buffer.of(2)]]);
  const b=archive.pack(rows);
  assert.deepEqual(archive.unpack(b),rows);
  for(let n=0;n<b.length;n++)assert.throws(()=>archive.unpack(b.subarray(0,n)));
  for(const at of [0,4,8,12,16,20,24,28]){
    const other=Buffer.from(b);other[at]=255;assert.throws(()=>archive.unpack(other));
  }
  for(const k of ['db\\FIRST','db/first','db\\..\\outside','C:\\test','../outside','db\\\\other','db\\a.']){
    assert.throws(()=>archive.pack(new Map([...rows,[k,Buffer.of(4)]])));
  }
  assert.throws(()=>archive.unpack(Buffer.concat([b,Buffer.of(0)])));
  const c=archive.pack(new Map([['db\\first',Buffer.of(0,2)],['misc\\third',Buffer.of(3)]]));
  assert.deepEqual(archive.diff(b,c),{changed:['db\\first'],removed:['misc\\second'],added:['misc\\third']});
  const data=Buffer.concat([Buffer.of(1),u32(1),Buffer.of(0xfe,0xff)]);
  const entry={name:'db\\sample_tables\\abc',data};
  assert.equal(fragments('sample',[entry],'h')[0].row[0],65534);
  assert.throws(()=>fragments('sample',[entry],'z'));
}
function rehearsal(data){
  // Exercise the isolated builder even on a checkout without custom artwork.
  // Use two scratch rows, never write them to the game or expose them in the report.
  const ids=['3rd_rate','3rd_rate_admiral'];
  const slot='db\\unit_stats_naval_tables\\000_svea_nord';
  const body=ids.map(key=>{
    const r=unique(data.source.naval,key);
    return Buffer.concat([r.source.data.subarray(r.start,r.spans[9]),Buffer.of(1),str('naval_12_pounder'),
      r.source.data.subarray(r.spans[10],r.end)]);
  });
  const db=Buffer.concat([u32(0xfffefdfc),u32(2),Buffer.of(1),u32(2),...body]);
  const files=new Map([[slot,db],['test\\dummy.bin',Buffer.of(4,9,16)]]);
  const base={digest:archive.digest(db),records:table(files,'unit_stats_naval'),files};
  const results=prepare(base,data.source);
  const root=fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'svea-sea-'));
  const plan=verifyLocal(base,results,false,root);
  const dir=path.join(root,plan.version);
  const names=[...plan.files.map(f=>f.file),'manifest.json'];
  try{
    assert(!plan.built);
    assert(verifyLocal(base,results,true,root).built);
    const control=path.join(dir,names[0]);
    const time=fs.statSync(control).mtimeMs;
    assert(verifyLocal(base,results,true,root).built);
    assert.equal(fs.statSync(control).mtimeMs,time);
    fs.appendFileSync(control,Buffer.of(1));
    assert.throws(()=>verifyLocal(base,results,false,root),/Preserved changed/);
    assert.throws(()=>verifyLocal(base,results,true,root),/Preserved changed/);
    assert.equal(fs.statSync(control).size,results[0].bytes.length+1);
  } finally {
    for(const name of names){
      const target=path.join(dir,name);
      if(fs.existsSync(target))fs.unlinkSync(target);
    }
    if(fs.existsSync(dir))fs.rmdirSync(dir);
    fs.rmdirSync(root);
  }
}
function assemble(){
  const data=installed(),{summary,fleet,ammo}=data;
  const result={summary,fleet:fleet.filter(v=>v.ports.length),ammo,ship:null};
  assert.equal(summary.armed,121);assert.equal(summary.overlap,47);assert.equal(summary.ports,427);
  assert.equal(summary.changes.length,5);
  assert(summary.changes.every(c=>!c.prior));
  const affected=new Set();
  let short=0,ambiguous=0;
  for(const {key} of result.fleet){
    const read=(mode,distance)=>calculate(result,key,'stock',mode,distance);
    const near=read('grape',150),gap=read('grape',160),far=read('grape',170);
    assert.equal(near.inside,near.total);
    assert.equal(far.inside,gap.inside);
    assert.equal(read('grape',171).inside,0);
    assert.equal(read('round',160).inside,gap.total);
    assert.equal(read('chain',160).inside,gap.total);
    assert.equal(gap.unresolved,0);
    const count=gap.rows.reduce((s,row)=>s+Number(row.short)*row.count,0);
    assert.equal(gap.beyond,count);
    if(count){
      affected.add(key);
      assert.equal(read('improved',160).inside,gap.total);
      short+=count;
    }
    if(read('rifled',160).unresolved)ambiguous++;
  }
  assert.equal(affected.size,summary.overlap);
  assert.equal(short,summary.ports);
  summary.ambiguous=ambiguous;
  const base=readBase(data);
  const calibration=require('./height.cjs').start(data,base);
  result.height=calibration.study;
  if(base){
    const geometry=inspect(base);
    const local=verifyLocal(base,prepare(base,data.source));
    const {active,candidateMatches,comparison,digest}=base;
    const ship=result.ship={active,candidateMatches,comparison,digest,geometry,local};
    const {inspectRefit,describe}=require('./refit.cjs');
    calibration.current(geometry);
    const refit=inspectRefit(base,geometry,false,calibration.observe);
    if(refit){
      result.refit=refit;
      require('./check-fittings.cjs').checkDistances(refit);
      console.log(describe(refit));
    }
    const bench=(fit,mode,distance)=>calculate(result,active.key,fit,mode,distance);
    for(const x of [0,149,150,150.01,160,170,170.01,500]){
      for(const fit of ['stock','range','mass']){
        assert.equal(bench(fit,'grape',x).inside,x>170?0:x>150&&fit==='stock'?21:35);
        assert.equal(bench(fit,'improved',x).inside,x>170?0:35);
        assert.equal(bench(fit,'round',x).inside,35);
        assert.equal(bench(fit,'chain',x).inside,x<=250?35:0);
      }
    }
    assert.equal(bench('stock','rifled',160).unresolved,13);
    assert.equal(bench('stock','round',501).inside,0);
    assert.equal(bench('stock','round',500).weight,552);
    assert.equal(bench('mass','round',500).weight,510);
    assert.throws(()=>calculate(result,'3rd_rate','range','grape',160));
    assert.throws(()=>bench('stock','grape',NaN));
    assert.throws(()=>sample(ship,1,0,1));
    for(const side of [1,-1]){
      assert.deepEqual(sample(ship,0,0,side).states,[35,0,0]);
      for(const heel of geometry.angles)for(const bearing of geometry.angles){
        const row=sample(ship,heel,bearing,side);
        assert.equal(row.states.reduce((a,b)=>a+b),35);
      }
    }
    console.log('Hull '+digest.slice(0,12)+' • '+geometry.faces+' display triangles • '+
      geometry.stations.length*2*geometry.angles.length**2+' station samples. Level 70 of 70 clear.');
    console.log('At 160, ordinary grape covers 21 of 35 in the table and 35 in the isolated range trial. '+
      (local.built?'All three local builds match.':'Variants checked in memory only.'));
    if(candidateMatches===false)console.log('Candidate and current hull differ. Inspect the active file.');
  }
  rehearsal(data);
  return result;
}
function check(){
  archiveTest();
  const checks=geometryChecks();
  require('./check-fittings.cjs')();
  const result=assemble();
  require('./check-reach.cjs')(result);
  require('./check-height.cjs').verify(result.height);
  require('./check-sight.cjs')(result);
  console.log('39 installed models, 132 naval records. 47 records use the shorter grape range across 427 positions on one side.');
  console.log('Five cross-calibre links, '+checks+' reference distances, damaged pack checks and a disposable build rehearsal passed.');
  return result;
}
if(require.main===module){
  const result=check();
  const folder=path.resolve(__dirname,'../../local/coordination');
  fs.mkdirSync(folder,{recursive:true});
  require('./report.cjs')(result,folder);
}
module.exports={check,assemble};
