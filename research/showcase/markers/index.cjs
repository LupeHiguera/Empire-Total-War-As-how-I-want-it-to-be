'use strict';
// Pure in-memory option. No changes to the input map, database or live game.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {formations}=require('../plan.cjs');
const {decode,encode,sizes}=require('./tga.cjs');
const {stamp}=require('./ribbon.cjs');
const hash=b=>createHash('sha256').update(b).digest('hex');
const signature='82acc8aad417d82db183c76f7bf8d15df09fbe7d74090b8d3ecd6e5453e6453e';
const plates=['line','wall','melee','lieutenant','captain','drummer'];
const paths=(kind,name,mask=false)=>'ui\\units\\'+kind+'\\'+name+(mask?'_mask':'')+'.tga';
function verified(files){
  assert(files instanceof Map);
  const rows=[];
  for(const kind of Object.keys(sizes)){
    for(const plate of plates){
      for(const mask of [false,true]){
        const k=paths(kind,'uplmx_plate_'+plate,mask),b=files.get(k);
        assert(Buffer.isBuffer(b)&&b.length>44&&b.length<512*1024,'Missing or invalid '+k);
        rows.push([k,hash(b)]);
      }
    }
  }
  rows.sort(([a],[b])=>a<b?-1:a>b?1:0);
  assert.equal(hash(JSON.stringify(rows)),signature,'Expected the original 24 Uppland_Plates files');
}
function source(card){
  if(card.role==='Pikes')return card.battalion==='I'?'wall':'melee';
  if(card.position==='Centre'){
    assert.equal(card.officer,'captain');
    return 'captain';
  }
  if(card.position==='Right'){
    assert.equal(card.music,'drum');
    return 'drummer';
  }
  // The plate collection has no verified grenadier portrait. The wing's
  // grenade glyph and the large card text identify its assigned role.
  return 'line';
}
function markers(originalFiles){
  verified(originalFiles);
  const files=new Map(),names=new Map(),sources=new Map();
  const taken=new Set([...originalFiles.keys()].map(k=>k.toLowerCase()));
  function add(k,b){
    assert(/^ui\\units\\(?:icons|info)\\svea_upl_o(?:1712|1775)_[1-6](?:_mask)?\.tga$/.test(k));
    assert(!files.has(k)&&!taken.has(k),'Duplicate or occupied plate path '+k);
    files.set(k,b);
  }
  for(const {year,cards} of formations){
    assert.equal(cards.length,6);
    for(const [i,c] of cards.entries()){
      assert.equal(c.id,'svea_u'+year+'_'+(i+1));
      assert.equal(c.battalion,i<3?'I':'II');assert.equal(c.position,['Left','Centre','Right'][i%3]);
      const name='svea_upl_o'+year+'_'+(i+1),art='uplmx_plate_'+source(c);
      names.set(c.id,name);sources.set(c.id,art);
      for(const kind of Object.keys(sizes)){
        const base=originalFiles.get(paths(kind,art)),mask=originalFiles.get(paths(kind,art,true));
        const src=decode(base,kind);
        decode(mask,kind);
        const marked=stamp(src,c),encoded=encode(marked);
        assert(decode(encoded,kind).pixels.equals(marked.pixels));
        add(paths(kind,name),encoded);
        add(paths(kind,name,true),Buffer.from(mask));
      }
    }
  }
  assert.equal(names.size,12);assert.equal(new Set(names.values()).size,12);assert.equal(files.size,48);
  return {files,names,sources};
}
module.exports={markers,paths,verified};
