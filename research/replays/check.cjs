'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {readStable,replay,preset,shape}=require('./reader.cjs');
const {analyze,scan,inventory,summary}=require('./catalog.cjs');
const {compare}=require('./compare.cjs');
const {page}=require('./report.cjs');
const {observe,describe}=require('./session.cjs');
const {fixture,preference,defaults,player}=require('./fixture.cjs');
require('./check-orders.cjs').test();
const clone=()=>structuredClone(defaults);
const change=(a={},b={})=>{
  const sides=clone();
  Object.assign(sides[0].units[0],a);
  Object.assign(sides[1].units[0],b);
  return sides;
};
const make=(a,b)=>fixture({sides:change(a,b)}).bytes;
const {bytes,marks}=fixture();
const control=replay(bytes),on=make({flag:1}),trial=replay(on);
const short=preset(preference());
const answer='target flag went from off to on';
const hidden=x=>assert(!JSON.stringify(x).includes(player));
hidden([control,trial,short]);
assert.equal(control.sides[0].units[0].drill,'rank_fire');
assert.equal(control.sides[1].units[0].drill,'fire_volley');
assert.equal(control.sides[0].units[0].flag,0);
assert.equal(trial.sides[0].units[0].flag,1);
assert.equal(short.period,'Late');
assert.deepEqual(shape(short),shape(control));
assert.equal(compare(control,trial).status,answer);
assert.equal(compare(trial,control).status,'target flag went from on to off');
assert.equal(compare(control,control).status,'target flag unchanged');
assert.equal(compare(control,trial,'missing').status,'target absent');
assert.equal(compare(control,trial,'horse_test').otherFlags,1);
assert.equal(compare(control,replay(fixture({sides:change({flag:1}),label:'Another label'}).bytes)).status,answer);
assert.equal(compare(control,replay(make({flag:1,setting:1}))).unitSettings,1);
assert.equal(compare(control,replay(make({flag:1,drill:2}))).drills,1);
assert.equal(compare(control,replay(make({flag:1},{drill:4}))).drills,1);
assert.equal(compare(control,replay(make({flag:1},{flag:0}))).otherFlags,1);
assert.equal(compare(control,replay(make({flag:1},{caps:[2,8,9,1,11]}))).capabilities,1);
assert.equal(compare(control,replay(make({flag:1,values:{25:4,28:1}}))).otherStats,1);
assert.equal(compare(control,replay(make({flag:1},{values:{12:1}}))).otherStats,1);
assert.equal(compare(control,replay(make({strength:200,flag:1}))).status,'starting strengths differ');
for(const input of [{map:'other_1v1'},{terrain:'other'},{sides:clone().reverse()},{sides:change({id:'line'})}]){
  assert.equal(compare(control,replay(fixture(input).bytes)).status,'map, seats or ordered roster differ');
}
const sides=clone();
sides[0].units.push({...sides[0].units[0]});
sides[1].units.push({id:'other',strength:100,drill:3});
const multi=replay(fixture({sides}).bytes);
assert.equal(compare(multi,multi).status,'target occurs more than once');
assert.deepEqual(shape(multi),shape(preset(preference({sides,period:'Early'}))));
const reordered=structuredClone(sides);
reordered[1].units.reverse();
assert.match(compare(multi,replay(fixture({sides:reordered}).bytes)).status,/ordered roster/);
for(const id of [0,1,2,3,4,5]){
  const unit=replay(make({drill:id})).sides[0].units[0];
  assert.equal(unit.drill,require('./layout.json').drills[id]);
}
const ai=clone();
ai[0].human=false;
const mismatch=clone();
mismatch[0].resultFaction='other';
for(const input of [{seatMismatch:true},{version:2},{repeated:true},{invalidList:true},{extraShip:true},{sides:ai},
  {sides:mismatch},{sides:[]},{sides:change({id:'bad/../path'})},{sides:change({strength:0})},
  {sides:change({resultStrength:1})},{sides:change({drill:6})},{sides:change({caps:[1,7]})},
  {sides:change({caps:[0,2,3]})},{sides:change({flag:2})},{map:'bad_3v3'},{terrain:'../other'}]){
  assert.throws(()=>replay(fixture(input).bytes));
}
let rejected=0;
for(const [pos,len,newValue] of [[0,4,0],[12,4,32],[marks.stat27,1,6],[marks.stat27+1,1,2],
  [marks['LAND_UNIT_RECORD::STATS']+3,1,4],[marks.BATTLE_SETUP_UNIT+1,2,65535],
  [marks.UNIT_LIST+8,4,65],[marks.UNIT_LIST+12,4,0xffffffff],[marks.UNIT_LIST+4,4,0],
  [marks.UNIT_CAPABILITIES+4,4,bytes.length],[bytes.readUInt32LE(12),2,65535]]){
  const copy=Buffer.from(bytes);
  copy.writeUIntLE(newValue,pos,len);
  assert.throws(()=>replay(copy));rejected++;
}
for(const [parse,data] of [[replay,bytes],[preset,preference()]]){
  for(let i=0;i<data.length;i++){
    assert.throws(()=>parse(data.subarray(0,i)));rejected++;
  }
  assert.throws(()=>parse(Buffer.concat([data,Buffer.alloc(1)])));
}
for(const opts of [{period:'Future'},{map:'open_2v2'},{sides:ai},{sides:change({id:'../unit'})}])
  assert.throws(()=>preset(preference(opts)));
const sample=records=>({records,available:true,unsupported:0,deferred:0,seen:records.length});
const land=defaults.map(s=>{const u=s.units[0],row=[u.id];row[53]=u.flag??0;return {row};});
const single=analyze(sample([control]),sample([short]),land);
assert.equal(single.changed,0);
assert.deepEqual(single.matchingBooleanSlots,[27]);
assert.equal(single.compositions[0].matchingRosters,1);
const result=analyze(sample([control,trial,trial,replay(make({flag:1,drill:3})),multi]),sample([short]),land);
assert.equal(result.changed,3);
assert.equal(result.unknown,1);
assert.equal(result.groups.length,2);
assert.equal(result.groups[0].distinctStartingStates,3);
assert.equal(result.groups[0].pairs.length,2);
assert.equal(result.groups[0].pairs[0].status,answer);
assert.equal(result.groups[0].pairs[1].drills,1);
assert.equal(result.groups[1].pairs.length,0);
assert.equal(result.compositions[0].matchingRosters,4);
assert.deepEqual(result.matchingBooleanSlots,[]);
assert.equal(analyze(sample([trial]),sample([]),[]).target.length,1);
assert.match(summary(result),/measured flag change • 1\/2/);
hidden([summary(result),result]);
const html=page(result);
hidden(html);
assert.match(html,/1 of 2 Österbottens pairs/);
assert.match(html,/assigned drills \(1\)/);
assert(!html.includes('{{'));
assert(!page({...result,groups:[{...result.groups[0],map:'<script>bad</script>'}]}).includes('<script>'));
assert.match(page(single),/No paired Österbottens/);
const temp=fs.realpathSync(os.tmpdir());
const root=fs.mkdtempSync(path.join(temp,'empire-reader-'));
try{
  const folder=path.join(root,'replays'),ext='.empire_replay';
  assert.equal(inventory(root,land).recordings.available,false);
  fs.mkdirSync(folder);
  const save=(name,b)=>{const f=path.join(folder,player+name+ext);fs.writeFileSync(f,b,{flag:'wx'});return f;};
  const a=save('a',bytes),b=save('b',on),bad=save('bad',Buffer.from('bad'));
  save('empty',Buffer.alloc(0));
  fs.mkdirSync(path.join(folder,'not-a-file'+ext));
  fs.writeFileSync(path.join(folder,'other'),on);
  const read=inventory(root,land);
  assert.equal(read.recordings.parsed,2);assert.equal(read.recordings.unsupported,3);
  assert.equal(read.groups[0].pairs[0].status,answer);
  hidden(read);
  assert.equal(scan(folder,ext,replay,{maxFiles:1}).deferred,2);
  assert.equal(scan(folder,ext,replay,{maxBytes:0}).deferred,3);
  assert.equal(scan(folder,ext,replay,{maxFile:2}).unsupported,5);
  assert.throws(()=>readStable(a,128));
  assert.throws(()=>readStable(folder));
  const cli=(status,...args)=>{
    const r=spawnSync(process.execPath,[path.join(__dirname,'compare.cjs'),...args],{encoding:'utf8',windowsHide:true,timeout:5000});
    assert.equal(r.status,status);hidden([r.stdout,r.stderr]);return r.stdout;
  };
  assert.match(cli(0,a,b),/rank_fire/);cli(1,a,bad);cli(2,b,a);cli(2,a,b,'other');
  assert.deepEqual(fs.readFileSync(a),bytes);
  assert.deepEqual(fs.readFileSync(b),on);
  const runs=path.join(root,'attended');
  assert.match(observe(runs,1)().status,/baseline unavailable/);
  fs.mkdirSync(runs);
  const fresh=name=>path.join(runs,player+name+ext);
  const interval=(stage=1,span=2000)=>{
    let now=Date.now()-span;
    const read=observe(runs,stage,()=>now);
    now+=2*span;
    return read;
  };
  const baseline=interval(0);
  assert.match(baseline().status,/no new replay/);
  fs.writeFileSync(fresh('first'),bytes);
  const seen=baseline();
  assert.match(seen.status,/flag and rank fire assignment match/);
  assert.equal(seen.units[0].human,true);
  assert.equal(seen.units[1].human,false);
  assert.equal(seen.units[0].canSkirmish,0);
  assert.match(describe(seen),/AI russia horse_test/);
  hidden([seen,describe(seen)]);
  const added=interval(),wrongFlag=interval(0);
  fs.writeFileSync(fresh('second'),on);
  assert.match(added().status,/flag and rank fire assignment match/);
  assert.equal(added().units[0].canSkirmish,1);
  assert.match(wrongFlag().status,/unexpected saved/);
  assert.match(baseline().status,/several new/);
  const wrongDrill=interval();
  fs.writeFileSync(fresh('noRank'),make({flag:1,drill:0}));
  assert.match(wrongDrill().status,/not assigned/);
  const duplicate=interval();
  fs.writeFileSync(fresh('copy'),on);
  assert.match(duplicate().status,/duplicate/);
  const old=interval();
  fs.writeFileSync(fresh('old'),make({flag:1,setting:1}));
  fs.utimesSync(fresh('old'),1,1);
  assert.match(old().status,/timestamp/);
  const damaged=interval();
  fs.writeFileSync(fresh('incomplete'),Buffer.from('incomplete'));
  assert.match(damaged().status,/unreadable/);
  const replaced=interval();
  fs.writeFileSync(fresh('first'),on);
  assert.match(replaced().status,/earlier recording changed/);
  const removed=interval();
  fs.unlinkSync(fresh('first'));
  assert.match(removed().status,/earlier recording changed/);
  const corruptClock=interval(1,-100);
  assert.match(corruptClock().status,/clock unavailable/);
  for(let j=0;j<49;j++)fs.writeFileSync(fresh('excess'+j),on);
  assert.match(observe(runs,1)().status,/baseline unavailable/);
}finally{
  assert.equal(path.dirname(fs.realpathSync(root)),temp);
  assert(/^empire-reader-[a-z0-9]{6}$/i.test(path.basename(root)));
  fs.rmSync(root,{recursive:true});
}
console.log('Replay fixtures passed • six configured drills, both armies, strict flag pairing, multi-unit presets, privacy, bounded scan and CLI.');
console.log('Rejected '+rejected+' truncated or malformed buffers. No game profile required.');
