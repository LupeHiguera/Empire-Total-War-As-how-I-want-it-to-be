'use strict';
// English unit names from a single known UPC edition. Original archives stay read-only.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {digest,read}=require('../../coordination/variant.cjs');
const api=require('../../build.cjs'),{catalog}=require('../animation/audit.cjs');
const {game,save}=require('./local.cjs');
const loc='text\\localisation.loc',tag='units_on_screen_name_';
const upc='DME_UPC_v6_3';
const supported='ffac01d53e27cae816e8176d5ffef957d7eb8b0ec6728ecc5d88d05b21c7e02e';
const header=Buffer.from('fffe4c4f430001000000','hex');
const length=24+4+loc.length+1;
function walk(b,visitor=()=>{}){
  assert(Buffer.isBuffer(b)&&b.length>=14&&b.length<=16*1024*1024&&b.subarray(0,10).equals(header),'Expected a LOC v1 catalogue');
  const count=b.readUInt32LE(10);
  let at=14;
  assert(count<=100000&&count*7<=b.length-14,'Unexpected label count');
  function field(){
    assert(at+2<=b.length,'Missing string length');
    const size=b.readUInt16LE(at)*2;
    at+=2;
    assert(at+size<b.length,'Incomplete label');
    const result=b.toString('utf16le',at,at+size);
    at+=size;
    return result;
  }
  for(let i=0;i<count;i++){
    const k=field(),v=field(),flag=b[at++];
    assert(k&&flag<=1,'Invalid key or flag');
    visitor(k,v,flag,i);
  }
  assert.equal(at,b.length,'Unexpected LOC suffix');
  return count;
}
function labels(cards){
  const seen=new Set();
  const rows=cards.map(([id,title])=>{
    assert(/^uplmx_(?:review[1-6]|test\d{3})$/.test(id)&&!seen.has(id));
    assert(typeof title==='string'&&title.trim()===title&&/^[A-Za-z0-9 -]{1,72}$/.test(title));
    seen.add(id);
    return [tag+id,title,0];
  });
  assert(rows.length>0&&rows.length<=16);
  const b=Buffer.concat([header,api.u32(rows.length),...rows.flatMap(([k,v,f])=>[api.str(k),api.str(v),Buffer.from([f])])]);
  const back=[];
  walk(b,(k,v,f)=>back.push([k,v,f]));
  assert.deepEqual(back,rows);
  return b;
}
function collect(b){
  const index=new Map();
  const count=walk(b,(k,v)=>{
    if(!k.startsWith(tag))return;
    const id=k.slice(tag.length);
    if(!index.has(id))index.set(id,[]);
    index.get(id).push(v);
  });
  const missing=[],ambiguous=[];
  for(const {row:[key]} of api.units){
    const pool=new Set((index.get(key)||[]).filter(v=>v.trim()));
    if(!pool.size)missing.push(key);
    if(pool.size>1)ambiguous.push(key);
  }
  return {count,matched:api.units.length-missing.length,multiple:ambiguous.length,missing,
    swedish:(index.get('euro_line_infantry_sweden')||[]).length,oster:(index.get('Osterbottens')||[]).length};
}
function payload(b){
  assert(Buffer.isBuffer(b)&&b.length>=length+14);
  assert.equal(b.toString('latin1',0,4),'PFH0');
  assert.deepEqual([4,8,12,16,20,24].map(k=>b.readUInt32LE(k)),[4,0,0,1,length-24,b.length-length]);
  assert.equal(b.toString('latin1',28,length),loc+'\0');
  return b.subarray(length);
}
function append(original,extra){
  const catalog=payload(original);
  const additions=new Map();
  const n=walk(extra,(k,v,f)=>{
    const normalized=k.toLowerCase();
    assert(/^units_on_screen_name_uplmx_(?:review[1-6]|test\d{3})$/.test(k)&&f===0&&v.trim());
    assert(!additions.has(normalized),'Duplicate custom label');
    additions.set(normalized,v);
  });
  assert(n>=1&&n<=16);
  const total=walk(catalog,k=>assert(!additions.has(k.toLowerCase()),'Catalogue already has a custom key'));
  const suffix=extra.subarray(14);
  const result=Buffer.concat([original,suffix]);
  result.writeUInt32LE(catalog.length+suffix.length,24);
  result.writeUInt32LE(total+n,length+10);
  const check=payload(result);
  assert.equal(walk(check,(k,v,f,i)=>{
    if(i>=total){
      assert.equal(f,0);
      assert.equal(additions.get(k),v);additions.delete(k);
    }
  }),total+n);
  assert.equal(additions.size,0);
  assert(check.subarray(14,catalog.length).equals(catalog.subarray(14)));
  assert(check.subarray(catalog.length).equals(suffix));
  // A byte-exact inverse also checks the original index, row order, flags and duplicates.
  const restored=Buffer.from(result.subarray(0,original.length));
  restored.writeUInt32LE(catalog.length,24);restored.writeUInt32LE(total,length+10);
  assert(restored.equals(original));
  return result;
}
function inspect(){
  const handles=[];
  const catalogues={};
  const original=read(path.join(game,upc+'.pack'));
  assert.equal(digest(original),supported,'Different UPC edition. Recheck before using any name recipe.');
  try{
    const list=catalog(api,game,['local_en','patch_en',upc],handles,k=>k===loc);
    assert.deepEqual(list.map(e=>e.pack),['local_en','patch_en',upc]);
    for(const file of list){
      const b=file.read(),s=collect(b);
      if(file.pack===upc)assert(b.equals(payload(original)));
      catalogues[file.pack]={rows:s.count,matched:s.matched,multiple:s.multiple,swedish:s.swedish,oster:s.oster,
        ...(file.pack===upc?{missing:s.missing}:{})};
    }
  }finally{for(const fd of handles)fs.closeSync(fd);}
  return {original,catalogues};
}
function prepare(original,extra,edition,write=false){
  assert.equal(digest(original),supported);
  assert(['Plates','Command'].includes(edition));
  const combined=append(original,extra);
  const data={edition,original:supported,delta:digest(extra),added:extra.length-14,
    oldRows:payload(original).readUInt32LE(10),rows:payload(combined).readUInt32LE(10),hash:digest(combined)};
  if(write){
    // A non-loadable suffix prevents accidental discovery as a movie pack.
    const name='company/'+data.hash.slice(0,16)+'/English_'+edition+'.candidate';
    const file=save(name,combined,{immutable:true});
    assert.equal(digest(read(file)),data.hash);
    console.log('Private local catalogue only • '+name);
  }
  return data;
}
module.exports={append,walk,labels,inspect,prepare,payload};
