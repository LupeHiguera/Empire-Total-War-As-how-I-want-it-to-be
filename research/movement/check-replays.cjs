'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {player,fixture}=require('../replays/fixture.cjs');
const {replay}=require('../replays/reader.cjs');
const {history,move}=require('../replays/check-orders.cjs');
const roster=require('./roster.cjs');
const {lastRun}=require('./receipt.cjs');
function recording({lineups,terrain},id,modify=()=>{}){
  const p=structuredClone(lineups[id].setup);
  p.terrain=terrain.split('/')[2];p.history=history();
  for(const {units} of p.sides)for(const u of units)Object.assign(u,{strength:300,flag:0,drill:5,caps:[2,2,3,0]});
  modify(p,p.sides[0].units[0],p.sides[1].units[0]);
  return fixture(p).bytes;
}
module.exports=function test(root,revision,mode='movement'){
  const {event,plan}=roster(mode),{presets,pairs,cards,groups}=plan;
  const {summarize,describe,observe}=require('./compare.cjs').forRoster(mode);
  const input=(id,modify)=>recording(plan,id,modify);
  const other=roster(mode==='movement'?'reload':'movement');
  const bytes=presets.map((_,i)=>input(i)),raw=bytes.map(replay);
  const full=summarize(raw);
  assert.equal(full.matched,pairs.length);
  assert.equal(full.seen.length,cards.length);
  assert(!JSON.stringify(full).includes(player));
  assert(!describe(full).includes(player));
  assert.deepEqual(full,summarize(raw.slice().reverse()));
  const shows=groups.map(g=>input(presets.length+g.id));
  const clips=shows.map(replay);
  const all=summarize([...raw,...clips]);
  assert.equal(all.matched,full.matched);assert.deepEqual(all.groups,full.groups);
  assert.equal(all.previews.length,groups.length);assert(all.previews.every(p=>p.expected));
  const foreign=replay(recording(other.plan,1));
  assert.equal(summarize([raw[0],foreign]).seen.length,0);
  assert.deepEqual(summarize([...clips,...raw].reverse()),all);
  assert.equal(summarize([...raw,clips[0],clips[0]]).seen.length,0);
  assert.deepEqual(summarize([clips[0],clips[0]]).previews,[]);
  for(let mask=1;mask<2**groups.length;mask++){
    const sample=clips.filter((_,i)=>mask&1<<i),out=summarize(sample);
    assert.equal(out.matched,0);assert.equal(out.seen.length,0);assert.equal(out.groups.length,0);
    assert.equal(out.previews.length,sample.length);
    const pair=summarize([...sample,raw[1],raw[2]]);
    assert.equal(pair.matched,1);assert.equal(pair.previews.length,sample.length);
  }
  for(const change of [p=>p.sides[0].units.reverse(),p=>p.sides[1].units.pop(),p=>p.terrain='Elsewhere']){
    const out=summarize([raw[1],raw[2],replay(input(presets.length,change))]);
    assert(!out.matched&&!out.previews.length);
  }
  const badGroup=summarize([replay(input(presets.length,p=>p.sides[1].units.at(-1).flag=1))]);
  assert.deepEqual(badGroup.previews,[{id:0,expected:false}]);assert(!badGroup.matched);
  const count=2**presets.length;
  for(let mask=1;mask<count;mask++){
    const batch=raw.filter((_,i)=>mask&1<<i);
    const n=pairs.filter(p=>(mask&1<<p.a)&&(mask&1<<p.b)).length;
    const out=summarize(batch);
    assert.equal(out.seen.length,batch.length);
    assert.equal(out.groups.length,n);assert.equal(out.matched,n);
  }
  assert.equal(summarize([raw[1],raw[2],raw[2]]).seen.length,0);
  for(const change of [
    p=>p.map='Other_1v1',p=>p.terrain='Elsewhere',p=>p.sides.reverse(),
    (_,u)=>u.id='svea_ost_b01',(_,u,v)=>v.id='Osterbottens'
  ])assert.equal(summarize([raw[1],replay(input(2,change))]).seen.length,0);
  for(const change of [
    (_,u)=>u.drill=0,(_,u,v)=>v.drill=0,(_,u)=>u.flag=1,(_,u,v)=>v.flag=1,
    (_,u)=>u.values={0:4},(_,u)=>u.strength=301,(_,u,v)=>v.strength=299,
    (_,u)=>u.caps=[2,3,2,0],(_,u)=>u.setting=3,(_,u,v)=>v.setting=3
  ]){
    const result=summarize([raw[1],replay(input(2,change))]);
    assert.equal(result.groups.length,1);assert.equal(result.matched,0);
  }
  const marked=replay(input(2,p=>p.history=history([move()])));
  marked.orders.clock++;
  const orders=summarize([raw[1],marked]);
  assert.equal(orders.matched,1);
  assert.equal(orders.groups[0].orders,'different');assert.equal(orders.groups[0].clock,'different');
  const none=replay(input(2,p=>delete p.history));
  assert.equal(summarize([raw[1],none]).groups[0].orders,'unavailable');
  assert.equal(raw[2].sides[0].units[0].id,cards[2].key);
  const folder=path.join(root,'recordings');
  fs.mkdirSync(folder);
  const add=(i,b)=>fs.writeFileSync(path.join(folder,player+i+'.empire_replay'),b,{flag:'wx'});
  let time=Date.now()-2000;
  const finish=observe(folder,()=>time);
  time+=4000;
  assert.match(finish().status,/no new/);
  for(const [i,b] of bytes.entries())add(24-i,b);
  assert.deepEqual(finish(),full);
  for(const [i,b] of shows.entries())add(i,b);
  assert.deepEqual(finish(),all);
  const another=observe(folder,()=>time);
  add('other',bytes[0]);
  assert.match(another().status,/duplicate/);
  assert.match(finish().status,/several new/);
  const logs=path.join(root,'history');
  fs.mkdirSync(logs);
  const entry={at:new Date().toISOString(),event:'run',name:'movement',mode:event,revision,
    code:0,clean:true,unattended:false,evidence:full};
  let id=1234567890123;
  const write=o=>fs.writeFileSync(path.join(logs,(id++)+'-'+'f'.repeat(36)+'.json'),
    typeof o==='string'?o:JSON.stringify(o),{flag:'wx'});
  const recent=()=>lastRun(logs,revision,mode);
  assert.equal(recent(),null);
  write({...entry,mode:other.event});assert.equal(recent(),null);
  write(entry);assert.equal(recent().state,'observed');
  assert.equal(recent().groups.length,pairs.length);
  assert(!JSON.stringify(recent()).includes('orders found'));
  write({...entry,evidence:badGroup});assert.deepEqual(recent().previews,badGroup.previews);
  write({...entry,evidence:all});assert.equal(recent().previews.length,groups.length);
  const unsafe=structuredClone(all);unsafe.previews[0].expected=player;
  write({...entry,evidence:unsafe});assert.deepEqual(recent(),{state:'unreadable'});
  const problem=summarize([replay(input(1,(_,u)=>u.flag=1))]);
  write({...entry,evidence:problem});assert.deepEqual(recent().warnings,[1]);
  write({...entry,revision:'0000000000000000'});assert.equal(recent().state,'unverified');
  write({...entry,clean:false});assert.equal(recent().state,'interrupted');
  write({...entry,evidence:{status:player}});assert.equal(recent().state,'no-recording');
  const wrong=structuredClone(entry);wrong.evidence.groups[0].orders=player;
  write(wrong);assert.deepEqual(recent(),{state:'unreadable'});
  write(entry);write('{');assert.deepEqual(recent(),{state:'unreadable'});
  console.log((count-1)+' single lineup subsets, '+(2**groups.length-1)+' group subsets, mixed sessions, mismatches and stale recordings checked.');
}
