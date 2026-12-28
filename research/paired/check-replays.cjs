'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {fixture,player}=require('../replays/fixture.cjs'),{replay}=require('../replays/reader.cjs');
const {presets,sets,terrain,trial,original}=require('./plan.cjs');
const {describe,summarize,observe}=require('./compare.cjs');
function input(entry,mutate=()=>{}){
  const {setup,set,card}=entry,params=structuredClone(setup);
  params.terrain=terrain.split('/')[2];
  for(const s of params.sides){
    const swedish=s.faction==='sweden';
    Object.assign(s.units[0],{strength:swedish?300:set.strength,flag:swedish?card.flag:0,
      drill:swedish||set.id===1?5:0,caps:[2,2,3,0]});
  }
  mutate(params,params.sides[set.swedishPlayer?0:1].units[0],params.sides[set.swedishPlayer?1:0].units[0]);
  return fixture(params).bytes;
}
function test(root){
  const buffers=presets.map(p=>input(p)),all=buffers.map(replay);
  assert.equal(summarize(all).matched,3);
  const {history,toggle,move}=require('../replays/check-orders.cjs');
  const saved=(i,h)=>replay(input(presets[i],p=>p.history=h));
  const a=saved(0,history()),b=saved(1,history([move(),toggle(1)]));
  const flagged=summarize([b,a]);
  assert.equal(flagged.matched,1);
  assert.match(describe(flagged),/orders differ/);
  assert.match(describe(flagged),/skirmish on request/);
  assert(!describe(flagged).includes(player));
  const same=summarize([a,saved(1,history())]);
  assert.doesNotMatch(describe(same),/orders differ/);
  const partial=summarize([a,all[1]]);
  assert.match(describe(partial),/Order check unavailable/);
  assert.doesNotMatch(describe(partial),/orders differ/);
  const altered=saved(1,history());altered.orders.clock++;
  assert.match(describe(summarize([a,altered])),/Time control counts/);
  assert(!JSON.stringify(summarize(all)).includes(player));
  assert.equal(summarize([all[1],all[0]]).matched,1);
  assert.equal(summarize([all[3],all[0]]).groups.length,2);
  assert.equal(summarize([all[2],all[2],all[3]]).matched,0);
  let combinations=0;
  function permute(left,order=[]){
    if(!left.length){
      assert.deepEqual(summarize(order),summarize(all));
      combinations++;return;
    }
    left.forEach((x,i)=>permute(left.filter((_,j)=>i!==j),[...order,x]));
  }
  permute(all);
  assert.equal(combinations,720);
  for(let i=1;i<64;i++){
    const chosen=all.filter((_,k)=>i&(1<<k));
    const expected=sets.filter((_,k)=>(i&(3<<(2*k)))===(3<<(2*k))).length;
    assert.equal(summarize(chosen).matched,expected);
  }
  const changes=[
    p=>p.map='other_1v1',p=>p.terrain='other',p=>p.sides.reverse(),
    p=>p.sides[0].faction='other',p=>p.sides[0].units.push({...p.sides[0].units[0]}),
    (_,u)=>u.flag=0,(_,u)=>u.id=original,(_,u)=>u.strength--,(_,u)=>u.drill=0,
    (_,u)=>u.values={28:1},(_,u)=>u.caps=[1,2,0],(_,u)=>u.setting=12,
    (_,u,v)=>v.flag=1,(_,u,v)=>v.id='other',(_,u,v)=>v.strength--,
    (_,u,v)=>v.caps=[2,3,2,0],(_,u,v)=>v.setting=3,(_,u,v)=>v.values={0:4}
  ];
  for(let n=0;n<all.length;n+=2){
    for(const change of changes){
      const changed=replay(input(presets[n+1],change));
      assert.equal(summarize([all[n],changed]).matched,0);
    }
    assert.equal(summarize([replay(input(presets[n],(_,u)=>u.flag=1)),all[n+1]]).matched,0);
  }
  for(const change of [(_,u)=>u.drill=0,(_,u,v)=>v.drill=0,(_,u,v)=>v.flag=1]){
    assert.equal(summarize(presets.slice(0,2).map(p=>replay(input(p,change)))).matched,0);
  }
  assert.equal(all[1].sides[0].units[0].id,trial,'Do not mutate an original replay');
  const folder=path.join(root,'recordings');
  fs.mkdirSync(folder);
  const add=(name,b)=>fs.writeFileSync(path.join(folder,player+name+'.empire_replay'),b,{flag:'wx'});
  let now=Date.now()-2000;
  const baseline=observe(folder,()=>now);
  now+=4000;
  assert.match(baseline().status,/no new/);
  for(const [i,b] of buffers.entries())add(8-i,b);
  const seen=baseline();
  assert.equal(seen.matched,3);
  assert(!describe(seen).includes(player));
  const prior=observe(folder,()=>now);
  add('copy',buffers[0]);
  assert.match(prior().status,/duplicate/);
  assert.match(baseline().status,/several/);
  console.log('Paired replays • 720 orderings, 63 nonempty subsets, changed settings, duplicates and partial matches checked.');
}
module.exports={test};
