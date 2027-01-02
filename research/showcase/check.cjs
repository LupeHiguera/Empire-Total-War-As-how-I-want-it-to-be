'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {build,setups}=require('./build.cjs');
const {verify,table}=require('./tables.cjs');
const {lineups,limit}=require('./plan.cjs');
const kit=require('./session.cjs');
const {transaction}=require('../uppland/check.cjs');
const {unpack}=require('../../coordination/variant.cjs');
const {local}=require('../company/local.cjs');
const {locate,standard}=require('../paired/presets.cjs');
const {readStable}=require('../replays/reader.cjs');
async function check(){
  const motion=require('../melee/build.cjs').build();
  assert.equal(motion.commands,475);
  const m=build();
  const audit=require('./check-faces.cjs').audit();
  assert.equal(audit.revision,m.revision);
  assert.equal(audit.results.length,8);
  for(const row of audit.results){
    assert.equal(row.changed.head,0,row.role+' head');
    assert.equal(row.changed.hands,0,row.role+' hands');
    // Pin the inspected contrast edges, including intentional striped
    // sleeves and hose. The independent audit also pins each cloth digest.
    const expected={
      rank:{hat:[20,123,112,536]},gren:{hat:[23,134,4,543]},
      fife:{body:[8,151,96,343],arms:[6,92,608,588],other:[137,85,449,848]},
      drum:{body:[4,62,355,296],arms:[6,143,623,684]}
    };
    const actual=Object.fromEntries(Object.entries(row.seamCandidates)
      .map(([k,{pixels,peak,x,y}])=>[k,[pixels,peak,x,y]]));
    assert.deepEqual(actual,expected[row.role]||{},row.role+' recheck colour edges');
  }
  for(const old of [require('../uppland/session.cjs'),require('../uppland/session.cjs').replies,require('../paired/session.cjs')])
    assert.throws(()=>old.verifyList(m.items));
  assert.equal(kit.verifyList(m.items),m.revision);
  const dir=path.join(local,'coordination/showcase',m.revision);
  const bytes=readStable(path.join(dir,m.items[0].local),limit),files=unpack(bytes);
  verify(files);
  assert(!files.has('text\\localisation.loc'));
  const {verifyAttack}=require('./attack.cjs');
  const {verifyNative}=require('./native-dress.cjs');
  const {wardrobe,verifyFaces}=require('./wardrobe.cjs');
  const {game}=require('../company/local.cjs');
  const broken=new Map(files);
  broken.set('animations\\animation_tables\\svea_bayonet_01.txt',Buffer.from('test'));
  assert.throws(()=>verifyAttack(broken));
  const first='unitmodels\\svea_upl_rank_lod1.variant_weighted_mesh';
  const damaged=Buffer.from(files.get(first));damaged[100]^=1;
  broken.set(first,damaged);assert.throws(()=>verifyNative(broken,game));
  assert(![...files.keys()].some(k=>/muster|line_1712|portraits|\.fx$/i.test(k)));
  const {inputs}=wardrobe();
  for(const [key,input] of Object.entries(inputs)){
    const buf=files.get(key),stride=buf.toString('ascii',84,88)==='DXT1'?8:16;
    const reject=(offset,expected=/native skin or reserved mip block/)=>{
      const mutation=Buffer.from(buf);mutation[offset]^=1;
      assert.throws(()=>verifyFaces(input,mutation),expected);
    };
    reject(128+226*stride-8);
    reject(buf.length-1);
    if(input.type==='diffuse'&&stride===16)reject(128,/BC3 opacity/);
    // This mip-4 block on head 04 is also touched when sampling half-precision UVs.
    if(input.role==='gren')reject(128+stride*(256**2+128**2+64**2+32**2+16*12+13+1)-8);
  }
  const keys=table(files,'unit_stats_land').map(r=>r[0]);
  assert.deepEqual(keys,lineups.flatMap(s=>s.setup.sides[0].units.map(u=>u.id)));
  const corrupt=new Map(files);
  const name='db\\unit_stats_land_tables\\000_svea_uppland_showcase',changed=Buffer.from(files.get(name));
  changed.writeUInt32LE(201,15+2*keys[0].length);corrupt.set(name,changed);
  assert.throws(()=>verify(corrupt));
  const header=locate(standard());header[145]^=1;
  assert.throws(()=>setups(header));
  const swap=structuredClone(m.items);
  [swap[1],swap[2]]=[swap[2],swap[1]];
  assert.throws(()=>kit.verifyList(swap));
  await transaction(m,kit,'showcase',lineups);
  console.log('Upplands • 1712 and 1775, 6 cards and 1,200 men per roster, 4 line heads at each of 4 detail levels, 21 protected maps, 5 command roles, 1 temporary shared attack clip, 116 effects and 47 Swedish speech paths verified.');
}
if(require.main===module)check().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={check};
