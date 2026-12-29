'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const {readStable}=require('../../replays/reader.cjs');
const {formations}=require('../plan.cjs');
const {markers,paths}=require('./index.cjs');
const {decode,sizes}=require('./tga.cjs');
const root=path.resolve(__dirname,'../../..');
const dest=path.join(root,'local/showcase/markers');
function save(name,bytes){
  assert(/^(?:1712|1775)-(?:icons|info)(?:-2x)?\.png$/.test(name));
  let current=root;
  for(const part of ['local','showcase','markers']){
    current=path.join(current,part);
    if(!fs.existsSync(current))fs.mkdirSync(current);
    const st=fs.lstatSync(current);
    assert(st.isDirectory()&&!st.isSymbolicLink()&&!path.relative(fs.realpathSync(current),current));
  }
  assert.equal(current,dest);
  const target=path.join(dest,name);
  const old=fs.lstatSync(target,{throwIfNoEntry:false});
  if(old)assert(!old.isSymbolicLink()&&old.isFile()&&old.nlink===1);
  fs.writeFileSync(target,bytes,{flag:old?'w':'wx'});
  assert(readStable(target,10*1024*1024).equals(bytes));
}
function strip(result,year,kind,scale){
  assert([1,2].includes(scale));
  const [w,h]=sizes[kind],cards=formations.find(f=>f.year===year).cards;
  const all=createCanvas(w*6*scale,h*scale),g=all.getContext('2d');
  g.imageSmoothingEnabled=false;
  for(const [i,c] of cards.entries()){
    const name=result.names.get(c.id),src=result.files.get(paths(kind,name));
    const {pixels}=decode(src,kind);
    const canvas=createCanvas(w,h),ctx=canvas.getContext('2d'),image=ctx.createImageData(w,h);
    image.data.set(pixels);ctx.putImageData(image,0,0);
    g.drawImage(canvas,i*w*scale,0,w*scale,h*scale);
  }
  const bytes=all.toBuffer('image/png');
  assert.equal(bytes.readUInt32BE(16),w*6*scale);
  assert.equal(bytes.readUInt32BE(20),h*scale);
  return bytes;
}
function build(original){
  const result=markers(original);
  for(const {year} of formations)for(const kind of Object.keys(sizes))for(const scale of [1,2]){
    save(year+'-'+kind+(scale===2?'-2x':'')+'.png',strip(result,year,kind,scale));
  }
  return dest;
}
if(require.main===module){
  assert(!process.argv[2]);
  const files=require('./inputs.cjs').original();
  console.log(build(files));
}
module.exports={build,strip};
