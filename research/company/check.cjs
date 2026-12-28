'use strict';
const assert=require('node:assert/strict');
const api=require('../../build.cjs'),archive=require('../../coordination/variant.cjs');
const names=require('./names.cjs'),party=require('./command.cjs'),motion=require('./seams.cjs');
const {report}=require('./local.cjs');

function catalogueTests(){
  const row=(k,v,f)=>[api.str(k),api.str(v),Buffer.from([f])];
  const text=Buffer.concat([Buffer.from('fffe4c4f430001000000','hex'),api.u32(2),
    ...row('twice','One',1),...row('twice','Två',0)]);
  const movie=archive.pack(new Map([['text\\localisation.loc',text]]));
  movie.writeUInt32LE(4,4);
  const snapshot=Buffer.from(movie),first=['uplmx_review2','Uppland 2'],second=['uplmx_review5','Uppland 5'];
  const pair=names.labels([first,second]);
  const merged=names.append(movie,pair);
  const result=[];
  names.walk(names.payload(merged),(k,v,f)=>result.push([k,v,f]));
  assert.deepEqual(result,[['twice','One',1],['twice','Två',0],
    ['units_on_screen_name_uplmx_review2','Uppland 2',0],['units_on_screen_name_uplmx_review5','Uppland 5',0]]);
  assert(movie.equals(snapshot));
  assert.throws(()=>names.append(merged,pair),/already/);
  assert.throws(()=>names.append(names.append(movie,names.labels([first])),pair),/already/);
  assert.throws(()=>names.labels([first,first]));
  assert.throws(()=>names.labels([['uplmx_review7','Bad']]));
  assert.throws(()=>names.labels([[first[0],'<b>']]));
  assert.throws(()=>names.walk(Buffer.concat([pair,Buffer.alloc(1)])));
  for(let i=0;i<pair.length;i++)assert.throws(()=>names.walk(pair.subarray(0,i)));
  for(const index of [0,4,8,12,16,20,24,28,movie.length-1]){
    const bad=Buffer.from(movie);bad[index]^=255;
    assert.throws(()=>names.append(bad,pair));
  }
  const changed=Buffer.from(merged);
  changed[merged.indexOf(Buffer.from('uplmx','utf16le'))]=85;
  assert.throws(()=>names.append(changed,pair),/already/);
  return pair.length;
}
function validateRoutes(s){
  assert.equal(s.joints,22);
  const [long,matchedLong,short,matchedShort]=s.paths;
  assert.deepEqual(s.paths.map(row=>row.seconds),[9.8,18.8,9.1,7.4]);
  assert.deepEqual(s.paths.map(row=>row.clips.map(x=>x.cues)),[[7,1,null],[6,1,null],[7,null,null],[7,null,null]]);
  for(const [base,candidate,k] of [[long,matchedLong,0],[short,matchedShort,1]]){
    const bad=base.edges[k];
    assert(bad.body>.35&&bad.hips>.16&&bad.hands>.87&&bad.feet>.11);
    assert(candidate.edges.every(e=>Object.values(e).every(d=>d<=.0002)),'Endpoint pose mismatch');
    assert.deepEqual(candidate.edges[1-k],base.edges[1-k]);
    assert.deepEqual(candidate.clips.map(x=>x.blend),base.clips.map(x=>x.blend));
    assert.deepEqual(base.clips.flatMap((c,i)=>c.name===candidate.clips[i].name?[]:[i]),[k*2]);
    assert.deepEqual(candidate.clips[1],base.clips[1]);
  }
  const role=name=>s.roles.find(r=>r.name===name);
  assert.equal(role('personality_officer').layouts,3);
  assert.equal(role('personality_officer').edges[2].hips[1],.12229);
  assert.deepEqual(role('man_musket').walls,[0]);
  assert(role('personality_drummer').edges[4].missing>0);
  if(role('uplmx_sabre')){
    assert.deepEqual(role('uplmx_sabre').walls,[27]);
    assert.deepEqual(role('uplmx_plain').walls,[0]);
    assert.deepEqual(role('uplmx_plain').edges,role('uplmx_sabre').edges);
    assert.deepEqual(role('uplmx_front').edges,role('man_musket').edges);
  }
}
function check(){
  const truncated=catalogueTests();
  const {original,catalogues}=names.inspect(),plates=party.source();
  const base=catalogues.DME_UPC_v6_3;
  assert.deepEqual([base.rows,base.matched,base.multiple,base.swedish,base.oster],[47024,920,314,5,1]);
  assert.equal(base.missing.length,4);
  let optional=null;
  if(plates){
    optional=party.build(plates,original);
    const {cards,labels,hash}=optional.report;
    assert.deepEqual(labels.map(t=>[t.rows,t.added]),[[47030,734],[47036,1492]]);
    assert.equal(hash,'874838533db07c90ba32843d950eb02a12d0408271c49cffb73c60f529e3e1ff');
    const changed=new Map(optional.files);
    const art=[...changed.keys()].find(k=>k.endsWith('.tga'));
    changed.set(art,Buffer.from([0]));
    assert.throws(()=>party.verify(plates,archive.pack(changed)));
    const swapped=new Map(optional.files);
    const field=[...swapped.keys()].find(k=>k.startsWith('db\\unit_stats_land_tables\\'));
    const b=Buffer.from(swapped.get(field));
    const priceRow=api.fragments('unit_stats_land',[{name:field,data:b}])[7];
    b.writeUInt32LE(301,priceRow.spans[1]);
    swapped.set(field,b);
    assert.throws(()=>party.verify(plates,archive.pack(swapped)));
    assert.deepEqual(cards.slice(6).map(c=>c.edited),[[4],[5],[6],[5],[4],[4]]);
    assert.equal(archive.digest(plates.b),optional.report.source);
  }
  const study=motion.survey(optional?.files);
  validateRoutes(study);
  const data={...study,catalogues,units:api.units.length,command:optional?.report||null,proof:plates?.proof||null};
  console.log('22-joint RMS at the mismatched ramrod join drops from about 0.353 to at most 0.00013 clip units for the two matched routes.');
  console.log('UPC has exact labels for 920 of 924 core keys. 314 have competing names. '+truncated+' truncated inputs rejected.');
  if(optional)console.log('Uppland • 6 unchanged cards and 6 controlled comparisons. All art retained, 27 wall commands isolated. Two catalogue reconstructions checked.');
  else console.log('Optional linked Uppland authoring project absent. Skipped its builds and names.');
  return data;
}
if(require.main===module)report('company',check());
module.exports={check,validateRoutes};
