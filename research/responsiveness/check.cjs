'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {build,pack,verify,tests}=require('./build.cjs');
const {measure,summarize}=require('./timing.cjs');
const temp=fs.realpathSync(os.tmpdir());
const folder=fs.mkdtempSync(path.join(temp,'svea-response-'));
try {
  const m=build(folder);
  assert.equal(m.linkedRows,383);
  assert.equal(m.packs.length,19);
  assert.equal(new Set(m.packs.map(p=>p.sha256)).size,19);
  const spacing=m.packs.find(p=>p.spacing);
  assert.deepEqual([spacing.before,spacing.after],[Math.fround(.85),Math.fround(1.10)]);
  assert.throws(()=>pack({...spacing,training:'well_trained'}),/One intervention/);
  const {land,unique}=require('../../build.cjs');
  const base=unique(land,'Osterbottens'),wider=pack(spacing);
  const data=wider.subarray(24+wider.readUInt32LE(20)+13);
  const original=base.source.data.subarray(base.spans[0],base.spans[base.row.length]);
  const field=base.spans[44]-base.spans[0];
  assert.equal(data.length,original.length);
  assert.equal(data.readFloatLE(field),Math.fround(1.10));
  assert.deepEqual(data.subarray(0,field),original.subarray(0,field));
  assert.deepEqual(data.subarray(field+4),original.subarray(field+4));
  const control=pack(tests[0]);
  for(const v of tests.filter(t=>t.field)){
    const b=pack(v);
    assert.equal(control.length,b.length);
    const diff=Array.from(b.keys()).filter(i=>control[i]!==b[i]);
    assert(diff.length>0&&diff.at(-1)-diff[0]<4);
  }
  const list=m.packs.filter(p=>p.key);
  assert.equal(new Set(list.map(p=>p.key)).size,12);
  assert.equal(new Set(list.map(p=>p.faction)).size,12);
  const maratha=list.find(p=>p.faction==='maratha');
  assert.equal(maratha.weapon,'musket_matchlock');
  assert.equal(maratha.directRank,false);
  assert.equal(list.filter(p=>p.directRank).length,11);
  const existing=path.resolve(__dirname,'../firing/packs/FireLab_OsterVolley.pack');
  if(fs.existsSync(existing)){
    const data=b=>b.subarray(24+b.readUInt32LE(20));
    assert.deepEqual(data(pack(list[0])),data(fs.readFileSync(existing)));
  }
  const damaged=Buffer.from(control);
  damaged[damaged.length-1]^=1;
  fs.writeFileSync(path.join(folder,'Wrong.pack'),damaged);
  assert.throws(()=>verify(folder,'Wrong',tests[0]));
  assert.throws(()=>verify(folder,'Svea_Response_Target',tests[1]));
  const delayed={fps:30,order:0,mainLine:30,lastMan:90,aim:92,fire:120};
  const early={...delayed,aim:36,fire:60};
  assert.equal(measure(early).shotLead,1);
  assert.equal(measure(delayed).shotBeforeComplete,false);
  assert.equal(measure({fps:60,order:10,contact:15,strike:45}).meleeLag,.5);
  assert.equal(measure({fps:60,order:0}).shotBeforeComplete,null);
  assert.throws(()=>measure({...early,fire:35}));
  assert.throws(()=>measure({...early,fps:0}));
  const s=summarize([early,delayed,{fps:30,order:10}]);
  assert.deepEqual(s.shotBeforeComplete,{early:1,known:2});
  assert.deepEqual(s.orderToFire,{n:2,median:3});
  assert.deepEqual(s.meleeLag,{n:0,median:null});
  console.log('19 pack alternatives, 12 line candidates, four-byte spacing field isolation, charge data, corruption rejection and timing passed.');
} finally {
  assert.equal(path.dirname(fs.realpathSync(folder)),temp);
  assert.match(path.basename(folder),/^svea-response-[a-z0-9]+$/i);
  fs.rmSync(folder,{recursive:true,force:true});
}
