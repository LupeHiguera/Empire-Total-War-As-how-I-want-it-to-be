'use strict';
const assert=require('node:assert/strict');
const {fixture,player}=require('./fixture.cjs');
const {replay}=require('./reader.cjs');
const {describeOrders}=require('./orders.cjs');
// These synthetic records exercise counters. Padding is opaque to the reader.
function event(code,length=7){
  const b=Buffer.alloc(length);
  b.writeUInt16LE(length);b.writeUInt32BE(code,2);
  return b;
}
function toggle(on,sizes=[0,1,0,0],code=0xf9c02425){
  const n=sizes.reduce((p,q)=>p+q);
  const fire=code===0x53cb542e;
  const b=event(code,7+20+5*n+(fire?5:2));
  let at=7;
  for(const size of sizes){b[at]=4;b.writeUInt32LE(size,at+1);at+=5;}
  sizes.forEach((size,i)=>{
    for(let k=0;k<size;k++){
      b[at]=[43,39,41,40][i];
      b.writeUInt32LE(123456789,at+1);at+=5;
    }
  });
  if(fire){b[at++]=7;b.writeUInt32LE(on,at);}
  else {b[at++]=1;b[at]=on;}
  return b;
}
const phase=()=>event(0x4dac1519,16),move=()=>event(0x33786b9f,69);
const record=(...packets)=>({queues:[packets]});
function history(extra=[],before=[],after=[]){
  return [{repeat:255},record(...before,phase()),{repeat:23},record(...extra,phase()),
    {rate:0},record(...after,event(0xe843aa0d,27),event(0x9dc3dd4a,11)),{repeat:12}];
}
function test(){
  const read=history=>replay(fixture({history}).bytes).orders;
  const empty=read(history());
  assert.deepEqual(empty,{segments:[{},{},{}],clock:1,quit:1});
  assert.match(describeOrders(empty),/No tactical requests/);
  assert.match(describeOrders(read(undefined)),/unavailable/);
  assert.equal(read([]),null);
  const movements=history(Array.from({length:15},move));
  const moves=read(movements);
  assert.deepEqual(moves.segments,[{},{move:15},{}]);
  assert.match(describeOrders(moves),/Between markers/);
  const different=history([move(),toggle(1)],[event(0x62a66fa4)],[toggle(0,[1,2,3,4]),event(0xa752757f)]);
  different[3].queues.unshift([event(0xe26e8b88),event(0xfedcba98,20)]);
  const parsed=read(different);
  assert.deepEqual(parsed.segments,[{halt:1},{move:1,'skirmish on request':1,withdraw:1,unclassified:1},
    {'attack unit':1,'skirmish off request':1}]);
  assert(!new RegExp(player+'|123456789|fedcba98','i').test(JSON.stringify(parsed)));
  // The same bytes inside an unrelated message have no skirmish meaning.
  const unrelated=toggle(1);unrelated.writeUInt32BE(0xabcddcba,2);
  assert.deepEqual(read(history([unrelated])).segments[1],{unclassified:1});
  assert.equal(read(history([phase()])),null);
  assert.equal(read(history().slice(2)),null);
  assert.equal(read(history([toggle(2)])),null);
  const fire=value=>toggle(value,[0,1,0,0],0x53cb542e);
  const modes=read(history([fire(0),fire(1),fire(2),toggle(1,[1,0,0,0],0x14233d6f),toggle(0,[0,2,0,0],0x0a8c1f87)]));
  assert.deepEqual(modes.segments[1],{
    'fire at will on request':1,'fire at will off request':1,
    'fire at will option 2 (off input on land)':1,'guard on request':1,'melee off request':1
  });
  assert.equal(read(history([fire(3)])),null);
  const mistagged=fire(1);mistagged[32]=1;
  assert.equal(read(history([mistagged])),null);
  assert.equal(read(history([toggle(1,[0,0,0,0])])),null);
  const {bytes,marks}=fixture({history:history([toggle(1)])});
  const p=marks.packet3_0_0;
  let bad=0;
  for(const [offset,len,value] of [
    [marks.SAVED_TICK+3,1,2],[marks.SAVED_TICK+8,4,65537],
    [marks.tick0,1,8],[marks.tick0+1,1,254],[marks.tick1+5,1,0],[marks.tick1+5,1,2],
    [marks.QUEUES+3,1,3],[marks.QUEUES+8,4,1000],[marks.QUEUES+12,4,0],
    [p-5,1,72],[p-4,4,p+1],[p,2,0],[p,2,65535],[p,2,6],[p+7,1,8],
    [p+8,4,0xffffffff],[p+27,1,43],[p+32,1,2],[p+33,1,9],[marks.tail,1,70],[marks.tail+1,4,0]
  ]){
    const corrupt=Buffer.from(bytes);
    corrupt.writeUIntLE(value,offset,len);
    const partial=replay(corrupt);
    assert.equal(partial.orders,null,'invalid field '+offset);
    assert.equal(partial.sides[0].units[0].drill,'rank_fire');
    bad++;
  }
  const {analyze}=require('./catalog.cjs'),{page}=require('./report.cjs');
  const records=[history(),history(),movements,different,undefined].map(h=>replay(fixture({history:h}).bytes));
  const result=analyze({records,available:true},{records:[]},[]);
  const g=result.groups[0];
  assert.equal(g.distinctStartingStates,1);
  assert.deepEqual(g.trials[0].orders.map(x=>x.count),[2,1,1,1]);
  const html=page(result);
  for(const re of [/Between markers/,/skirmish off request/,/unavailable/])assert.match(html,re);
  assert(!html.includes(player));
  g.trials[0].orders[0].note='<script>throw 1</script>';
  assert(!page(result).includes('<script>'));
  console.log('Saved orders • repeated ticks, multiple queues, marker segments, explicit toggles and '+bad+' corruptions checked.');
}
module.exports={test,history,toggle,move};
if(require.main===module)test();
