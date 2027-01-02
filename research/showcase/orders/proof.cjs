'use strict';
// The shared checks exercise the two edits independently in memory. Running
// this file separately also saves inert alternatives in ignored local storage.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {unpack,digest}=require('../../../coordination/variant.cjs');
const second=require('../../naval/pack.cjs');
const {save}=require('../../company/local.cjs');
const {key,parse,verify}=require('../../uppland/gain.cjs');
const voices=require('./voices.cjs');
const {target,reference,sourceSHA,landKey,records,exhibition}=require('./roster.cjs');

function forWing(files){
  const row=records(files).find(r=>r.row[0]===target);
  assert(row&&row.row[1]===48&&row.row[40]==='drill_set_infantry_grenadiers');
  assert.deepEqual(row.row.slice(52,54),[0,0]);
  return {key:landKey,offset:row.spans[52],from:0,to:1};
}
function checkChange(before,after,spot){
  assert.equal(before.length,after.length);
  assert(Number.isSafeInteger(spot)&&spot>=0&&spot<before.length);
  assert.notEqual(before[spot],after[spot]);
  assert(before.subarray(0,spot).equals(after.subarray(0,spot))&&before.subarray(spot+1).equals(after.subarray(spot+1)),
    'Unexpected bytes outside the intended one-byte comparison');
}
function compare(kind,kit,original,write=false){
  assert(['call','wing'].includes(kind)&&kit);
  const {bytes,files}=kit;
  assert.equal(digest(bytes),sourceSHA,'Unexpected exhibition source');
  const bank=files.get(key);
  verify(original,bank);
  const change=kind==='call'?voices.forCall(bank):forWing(files);
  const entry=files.get(change.key);
  const at=entry.byteOffset-bytes.byteOffset+change.offset;
  assert(entry.buffer===bytes.buffer&&at>=24+bytes.readUInt32LE(20)&&at<bytes.length);
  const copy=Buffer.from(bytes);
  const field=kind==='call'?4:1;
  assert.equal(copy.readUIntLE(at,field),change.from);
  copy.writeUIntLE(change.to,at,field);
  checkChange(bytes,copy,at);
  const result=unpack(copy);
  assert.deepEqual([...result.keys()],[...files.keys()]);
  assert.deepEqual([...files.keys()].filter(k=>!files.get(k).equals(result.get(k))),[change.key]);
  const report={kind,source:sourceSHA,sha:digest(copy),size:copy.length,entry:change.key,
    position:at,within:change.offset,kept:files.size-1,from:change.from,to:change.to};
  if(kind==='call'){
    const before=parse(bank).events,after=parse(result.get(key)).events;
    const changed=after.flatMap((event,i)=>before[i].id===event.id?[]:[i]);
    assert.deepEqual(changed,[3135]);
    assert.equal(after[3135].name,voices.grenadiers);
    assert.equal(after[3135].id,265);
    assert.deepEqual(after[3135].paths,before[3135].paths);
    const base=parse(original).events;
    assert.equal(base.filter((event,i)=>event.id!==after[i].id).length,8);
    assert(records(result).every(r=>r.row[52]===0));
    report.rows=after.length;
  }else{
    const before=records(files),after=records(result);
    const expected=before.map(({row})=>row.slice());
    expected.find(r=>r[0]===target)[52]=1;
    assert.deepEqual(after.map(r=>r.row),expected);
    const row=id=>after.find(r=>r.row[0]===id).row;
    assert.deepEqual([row(reference)[52],row(target)[52],row(target)[53]],[0,1,0]);
    verify(original,result.get(key));
    report.rows=after.length;
  }
  if(write){
    const name='coordination/orders/trials/'+kind+'-'+report.sha.slice(0,16)+'.candidate';
    const file=save(name,copy,{immutable:true});
    const readback=second.unpack(file);
    assert.equal(readback.size,result.size);
    for(const [k,b] of result)assert(readback.get(k).equals(b));
  }
  // Restore in memory only. Confirm both the original and the restored
  // working copy, including index, setup-independent metadata and payloads.
  copy.writeUIntLE(change.from,at,field);
  assert(copy.equals(bytes)&&digest(copy)===sourceSHA);
  return report;
}
function proofs(kit,raw,write=false){
  if(!kit)return [];
  const a=compare('call',kit,raw,write);
  const b=compare('wing',kit,raw,write);
  assert(a.position!==b.position&&a.sha!==b.sha);
  return [a,b];
}
module.exports={checkChange,proofs};
if(require.main===module){
  const handles=[];
  try{
    const kit=exhibition();
    assert(kit,'The signed exhibition is required to build these alternatives');
    const {raw}=voices.original(handles);
    console.log(proofs(kit,raw,true));
  }finally{handles.forEach(fd=>fs.closeSync(fd));}
}
