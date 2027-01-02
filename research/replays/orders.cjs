'use strict';
// Read the supported saved-tick layout. Keep totals only. No command bytes,
// targets, IDs, selection lists, camera positions or timestamps leave this reader.
const assert=require('node:assert/strict');
const types=require('./order-types.json');
const names=new Map(types.map(([,code,name])=>[parseInt(code,16),name]));
assert.equal(names.size,types.length);
const stageNames=['Before marker 1','Between markers','After marker 2'];
const unknown='Order check unavailable. Review the recording.';
function decode(b,record,node,expect){
  const u32=i=>b.readUInt32LE(i);
  const header=node(record.start,record.end);
  assert.equal(header.type,14);
  const ticks=expect(node(header.end,record.end),'SAVED_TICK',1,129);
  // The trailing 32-bit array supplies an independent length check for this
  // layout. We do not interpret its elements or convert steps to seconds.
  assert(ticks.end+5<=record.end&&b[ticks.end]===72&&u32(ticks.end+1)===record.end);
  const counts=Array.from({length:3},()=>new Map());
  let phase=0,clock=0,quit=0,steps=0,total=0;
  function entries(list,max,callback){
    const n=u32(list.start);
    assert(n>=1&&n<=max);
    let at=list.start+4;
    for(let i=0;i<n;i++){
      assert(at+4<=list.end);
      const end=u32(at);
      assert(end<=list.end&&end>at+4);
      callback(at+4,end);at=end;
    }
    assert.equal(at,list.end);
  }
  // A typed option follows four counted sets. Fire at will has a separate
  // three-way representation. Read the complete selection shape first.
  function setting(kind,pos,end){
    const fire=kind==='fire at will',size=fire?5:2;
    assert(pos+20+size<=end);
    const tags=[0x2b,0x27,0x29,0x28],sizes=[];
    for(let k=0;k<4;k++){
      assert.equal(b[pos],4);
      sizes.push(u32(pos+1));pos+=5;
    }
    const n=sizes.reduce((p,q)=>p+q,0);
    assert(n&&pos+n*5+size===end);
    for(let k=0;k<4;k++)for(let j=0;j<sizes[k];j++){
      assert.equal(b[pos],tags[k]);pos+=5;
    }
    if(fire){
      const mode=u32(pos+1);
      assert(b[pos]===7&&mode<=2);
      return kind+[' on request',' off request',' option 2 (off input on land)'][mode];
    }
    assert(b[pos]===1&&b[pos+1]<=1);
    return kind+(b[pos+1]?' on request':' off request');
  }
  function queue(start,end){
    assert(start+5<end&&b[start]===70&&u32(start+1)===end&&end-start-5<=0x5000);
    for(let p=start+5;p<end;){
      total++;
      assert(p+7<=end&&total<=65536);
      const length=b.readUInt16LE(p);
      assert(length>=7&&p+length<=end);
      let kind=names.get(b.readUInt32BE(p+2))||'unclassified';
      if(['skirmish','guard','melee','fire at will'].includes(kind))
        kind=setting(kind,p+7,p+length);
      if(kind==='phase'){
        phase++;
        assert(length===16&&phase<=2);
      }else if(kind==='clock'){
        assert.equal(length,27);clock++;
      }else if(kind==='quit'){
        assert.equal(length,11);quit++;
      }else{
        const segment=counts[phase];
        segment.set(kind,(segment.get(kind)||0)+1);
      }
      p+=length;
    }
  }
  entries(ticks,65536,(start,end)=>{
    assert(start+4<=end&&b[start]===6&&b[start+2]===6);
    const repeat=b[start+1];
    steps+=repeat||1;
    if(repeat){assert.equal(start+4,end);return;}
    assert(start+6<=end&&b[start+4]===1&&b[start+5]<=1);
    if(!b[start+5]){assert.equal(start+6,end);return;}
    const queues=expect(node(start+6,end),'QUEUES',0,129);
    assert.equal(queues.end,end);
    entries(queues,64,queue);
  });
  assert.equal(record.end-ticks.end-5,(steps+1)*4);
  assert.equal(phase,2);
  return {segments:counts.map(set=>Object.fromEntries([...set].sort(([a],[b])=>a<b?-1:a>b?1:0))),clock,quit};
}
function readOrders(...args){
  try{return decode(...args);}catch(error){
    if(error instanceof assert.AssertionError||error instanceof RangeError)return null;
    throw error;
  }
}
function describeOrders(data){
  if(!data)return unknown;
  const parts=data.segments.flatMap((row,i)=>{
    const counts=Object.entries(row).map(([type,n])=>type+' × '+n);
    return counts.length?[stageNames[i]+' · '+counts.join(', ')]:[];
  });
  if(!parts.length)parts.push('No tactical requests found in the saved queues');
  return parts.join('. ')+'.';
}
module.exports={readOrders,describeOrders};
