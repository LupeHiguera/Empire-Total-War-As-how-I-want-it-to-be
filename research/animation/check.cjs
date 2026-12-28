'use strict';
const assert=require('node:assert/strict');
const {header,idleMotion,markers}=require('./clips.cjs');
const {audit,tables,actions}=require('./audit.cjs');
const {save}=require('./report.cjs');

// A made-up three-node rig with 90-degree Z rotation. Both feet translate
// in the rotated coordinate frame. No external assets required for the fixture.
function fixture(){
  const integer=(n,size=4)=>{const b=Buffer.alloc(size);b.writeIntLE(n,0,size);return b;};
  const number=n=>{const b=Buffer.alloc(4);b.writeFloatLE(n);return b;};
  const bone=(name,parent)=>Buffer.concat([integer(name.length,2),Buffer.from(name,'utf16le'),integer(parent)]);
  const frame=(x,y,z,w)=>Buffer.concat([x,y,0,0,0,z,w,0,0,0].map(number));
  const v=Math.SQRT1_2;
  return Buffer.concat([number(20),number(.1),integer(3),bone('Hips',-1),bone('LeftFoot',0),bone('RightFoot',0),
    integer(3),...[0,1,0].flatMap(y=>[frame(0,2+y,v,v),frame(-1-y,0,0,1),frame(0,0,0,1)]),integer(0)]);
}
function verifyReader(){
  const b=fixture(),m=idleMotion(b);
  assert.deepEqual(m.hipY,{range:1,maxStep:1,endGap:0});
  assert.deepEqual(m.lowerFootY,{range:0,maxStep:0,endGap:0});
  assert.deepEqual(markers(b),{});
  assert.throws(()=>markers(Buffer.concat([b,Buffer.alloc(1)])),/Unexpected event suffix/);
  assert.throws(()=>header(b.subarray(0,b.length-5)),/Truncated transforms/);
  const damaged=Buffer.from(b);
  damaged.writeInt32LE(1,22);
  assert.throws(()=>header(damaged),/Invalid parent/);
  damaged.set(b);
  damaged.writeFloatLE(NaN,header(b).p);
  assert.throws(()=>idleMotion(damaged),/Invalid clip/);
  const commands=actions('version 1\n// IGNORE\nX filename="Mock/A.anim", blend_in_time = 0\nX filename="MOCK/b.anim"\nY cancel');
  assert.equal(commands.length,3);
  assert.equal(commands[1].clip,'mock\\b.anim');
  assert.equal(commands[0].blend,0);
  assert.equal(commands[1].blend,null);
  assert(commands[2].cancel);
  assert.throws(()=>actions('X filename = "a.anim" blend_in_time = -1'));
  assert.throws(()=>actions('X unknown action'));
  assert.deepEqual(tables('// animation_table no {}\nanimation_table yes { fragment first\nfragment second }')[0].fragments,['first','second']);
}
function verifyData(r){
  const {slots,combat,pairs}=r.musket;
  assert.equal(r.stock.fragments.musket.refs,484);
  assert.equal(r.dme.fragments.musket.refs,475);
  for(const k of [1,2,3]){
    const walk=slots['WALK_TRAINED_'+k];
    assert.deepEqual([walk.stock.variants,walk.dme.variants],[5,2]);
  }
  for(const [slot,stock,dme] of [['CHARGE',.5,.25],['FIRE',0,.5],['COMBAT_READY_TO_AIM',.25,.5],['COMBAT_READY_TO_RELOAD_1',.25,.65]]){
    assert(slots[slot].sameOrderedReferences,slot);
    assert.deepEqual(slots[slot].stock.blends,[stock],slot);
    assert.deepEqual(slots[slot].dme.blends,[dme],slot);
  }
  assert.equal(slots.CHARGE.dme.variants,5);
  assert.equal(combat.CHARGE_COMBAT.slots,6);
  assert.equal(combat.COMBAT.slots,89);
  assert.equal(combat.ATTACK.slots,2);
  for(const family of Object.values(combat))assert.deepEqual(family.changed,[]);
  assert.equal(pairs.length,3);
  assert(pairs.every(p=>p.pairedNames&&p.sameFrameGrid));
  const tags=r.musket.tags;
  assert.deepEqual(tags.FIRE.dme,[{FIRE_POSITION_Y:1.65}]);
  assert.deepEqual(tags.KNEEL_FIRE.dme,[{FIRE_POSITION_Y:1.18}]);
  assert.equal(tags.COMBAT_READY_TO_AIM.dme[0].FIRE_TIME,0);
  for(const name of ['FIRE','KNEEL_FIRE','ATTACK_1','ATTACK_2'])assert.deepEqual(tags[name].stock,tags[name].dme);
  assert.equal(new Set(r.routes.personality_officer.map(d=>d.variant)).size,3);
  assert.equal(new Set(r.routes.man_musket.map(d=>d.variant)).size,1);
  assert.equal(r.dme.idles.swordsman_officer.filter(a=>a.slot.startsWith('STAND_TRAINED')).length,7);
  if(r.control){
    const {ids,earlyCosts,differentLandFields,wall}=r.control;
    assert.deepEqual(earlyCosts,[692,696]);
    assert.deepEqual(differentLandFields,[0,4,5,6]);
    const [first,last]=ids.map(id=>r.roster.find(r=>r.id===id));
    assert.equal(first.officer.animation,last.officer.animation);
    assert.equal(first.musicianSlot.animation,'uplmx_sabre');
    assert.equal(last.musicianSlot.animation,'personality_drummer');
    assert.equal(wall.length,27);
    assert.equal(wall.filter(e=>e.guardTags&&e.lineTags).length,3);
    for(const tier of ['FRONT','DEEP','HIGH']){
      const group=wall.filter(e=>e.slot.startsWith('PIKEMEN_CHARGED_'+tier+'_'));
      assert.equal(group.length,9);
      assert(group.some(e=>e.guardMotion&&e.lineMotion));
    }
  }
}
verifyReader();
const data=audit();
verifyData(data);
save(data);
console.log('Animation audit passed. '+data.stock.clips+' stock and '+data.dme.clips+' DME clip headers, 97 musket combat slots, three charge pairs, synthetic motion checks.');
console.log(data.control?'Uppland comparison passed including 27 wall slots.':'Uppland not present. Optional wall checks skipped.');
console.log('See local/animation/line-audit/report.md and report.json. No game session.');
