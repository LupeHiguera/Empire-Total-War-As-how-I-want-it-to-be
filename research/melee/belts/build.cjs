'use strict';
// Private WebGL comparison. The only disk products are a local review page,
// its measurements and the optional independent sweep and browser checks.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const zlib=require('node:zlib'),{randomUUID}=require('node:crypto');
const {digest}=require('../../../coordination/variant.cjs');
const {local}=require('../../company/local.cjs');
const {folder}=require('../footwork/check.cjs');
const {atlas}=require('../fitted/fit.cjs');
const {material,geometry}=require('../../showcase/motion/build.cjs');
const {wardrobe,texture,verifyFaces}=require('../../showcase/wardrobe.cjs');
const {fitCoat}=require('../../showcase/grenadiers/coat.cjs');
const {load,sample}=require('./mesh.cjs');
const {fit}=require('./fit.cjs');
const {posed,neighbours,equipment,inspect,distortion,flags,parts,cap}=require('./measure.cjs');
const {trace,paths}=require('./trace.cjs');
const root=path.join(local,'melee/belts');
const key='index.html',limit=16*1024*1024;
const round=v=>+v.toFixed(4)||0;
function save(name,bytes){
  assert(/^(?:index\.html|report\.json|sweep\.json|chest\.png|back\.png|toss\.png|phone\.png|detail\.png|side\.png|kneel\.png)$/.test(name));
  assert(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=limit);
  for(const dir of [local,path.dirname(root),root])folder(dir);
  const file=path.join(root,name),st=fs.lstatSync(file,{throwIfNoEntry:false});
  if(st){
    assert(st.isFile()&&st.nlink===1&&st.size<=limit&&fs.realpathSync(file)===file);
    if(fs.readFileSync(file).equals(bytes))return;
  }
  const tmp=file+'.'+randomUUID()+'.tmp';
  fs.writeFileSync(tmp,bytes,{flag:'wx'});
  fs.renameSync(tmp,file);
  assert(fs.readFileSync(file).equals(bytes));
}
function read(name){
  assert(['index.html','report.json','sweep.json'].includes(name));
  const file=path.join(root,name),s=fs.lstatSync(file);
  assert(s.isFile()&&s.nlink===1&&s.size<=limit&&fs.realpathSync(file)===file);
  return fs.readFileSync(file);
}
function prepare(){
  const base=load();
  const pairs=base.levels.map(stock=>{
    const {fitted,receipt,restore}=fit(stock,base.bind);
    assert(restore(fitted.raw).equals(stock.raw));
    const path=paths(stock);
    assert.deepEqual(paths(fitted),path);
    return {stock,fitted,receipt,path};
  });
  return {base,pairs};
}
function stats(){
  return {samples:0,main:[0,0],otherStrap:[0,0],occluded:[0,0],nearestMM:cap*1000,
    smaller:1,larger:1,turnDegrees:0,
    flags:Object.fromEntries(Object.keys(flags).map(k=>[k,[0,0]])),newContacts:0,newMain:0,newNeighbours:0};
}
function addedContacts(before,after){
  const mask=after.mask&~before.mask;
  const wide=after.wide&~before.wide,narrow=after.narrow&~before.narrow;
  return {main:mask&7,side:(mask&~7)|wide|narrow};
}
function update(s,row){
  const {before,after,shape,coverage}=row;
  s.samples++;
  s.nearestMM=Math.min(s.nearestMM,after.gap);
  s.smaller=Math.min(s.smaller,shape.minLength);
  s.larger=Math.max(s.larger,shape.maxLength);
  s.turnDegrees=Math.max(s.turnDegrees,shape.peakTurn);
  for(const [i,q] of [before,after].entries()){
    if(q.mask&7)s.main[i]++;
    if(q.mask&6)s.otherStrap[i]++;
    if(coverage&&coverage[i].some(v=>v>0))s.occluded[i]++;
    for(const [k,value] of Object.entries(flags))if(q.mask&value)s.flags[k][i]++;
  }
  const gains=addedContacts(before,after);
  if(gains.main)s.newMain++;
  if(gains.side)s.newNeighbours++;
  if(gains.main||gains.side)s.newContacts++;
}
function rounded(s){
  for(const k of ['nearestMM','smaller','larger','turnDegrees'])s[k]=round(s[k]);
  return s;
}
function compare(pair,rig,gear,options={}){
  const {stock,fitted,path}=pair;
  const a=posed(stock,rig),b=posed(fitted,rig),props=neighbours(stock,rig,gear);
  const shape=distortion(a,b);
  const lines=options.lines?[{},{}]:null;
  const overlay=side=>lines&&((i,j,u,v)=>{
    // Sparse world-space line pairs in integer micrometres for the viewer.
    const list=lines[i][side*2+j]??=[];
    for(const p of [u,v])list.push(...reflect(p).map(x=>Math.round(x*1e6)||0));
  });
  const cover=options.skipTrace?null:[trace(a,path,stock,rig,overlay(0)),trace(b,path,fitted,rig,overlay(1))];
  const result=[];
  for(const i of [0,1]){
    const before=inspect(a,i,props),after=inspect(b,i,props);
    const coverage=cover&&cover.map(c=>c[i]);
    const row={before,after,coverage,shape,lines:lines?.[i]};
    if(options.inspect)options.inspect({a,b,i,row});
    result.push(row);
  }
  return result;
}
const reflect=([x,y,z])=>[-x,y,z];
function poseBuffer(rig,values,frame){
  for(const [i,bone] of rig.entries()){
    for(const [j,v] of [...bone.axes,bone.o].entries()){
      values.set([...reflect(v),+(j===3)],(frame*41+i)*16+4*j);
    }
  }
}
function reasons(before,after){
  const descriptions=[];
  const added=after.mask&~before.mask;
  if(added&1)descriptions.push('the lighter strap and the coat');
  if(added&6)descriptions.push('the two straps');
  if(added&256)descriptions.push('the darker strap and the coat');
  for(const [key,part] of [['wide','lighter'],['narrow','darker']]){
    const extra=after[key]&~before[key];
    const names=['a sleeve','a cuff','the breeches','a hand','the cap','the head'];
    for(let i=0;i<6;i++)if(extra&(1<<i))descriptions.push('the '+part+' strap and '+names[i]);
    const ids=[1,2,3,4,5,6].filter(i=>extra&(1<<(i+5)));
    if(ids.length){
      const guns=ids.length===6?'all six musket options':(ids.length===1?'musket ':'muskets ')+ids.join(', ');
      descriptions.push('the '+part+' strap and '+guns);
    }
    if(extra&(1<<12))descriptions.push('the '+part+' strap and the bayonet');
    if(extra&(1<<13))descriptions.push('the '+part+' strap and the grenade');
  }
  return descriptions.join(' and ');
}
function reading(row){
  const {before,after,coverage}=row;
  const m=before.marks;
  const extra=addedContacts(before,after);
  const mark=m.coat||m.front||m.rear;
  const added=!!(extra.main||extra.side);
  return {old:before.mask,fit:after.mask,added,...(added?{reason:reasons(before,after)}:{}),
    gap:round(after.gap),coverage,lines:row.lines,
    mark:mark?reflect(mark).map(round):null};
}
function review({base,pairs},check){
  function group(){return {total:stats(),levels:pairs.map(stats),clips:{}};}
  const primary=group(),guard=group(),tracks={},series={},reference=stats();
  // The reference pose keeps its own measurements outside the motion totals.
  const kit=equipment(base.weapons,base.bind,false);
  for(const pair of pairs)for(const row of compare(pair,base.bind,kit))update(reference,row);
  for(const [name,clip] of Object.entries({...base.clips,...base.movements})){
    const {total,levels,clips}=Object.hasOwn(base.clips,name)?primary:guard;
    const size=clip.frames.length;
    const s=stats(),poses=name==='stock'?null:new Float32Array(size*41*16);
    const rows=Array.from({length:8},()=>[]);
    for(let frame=0;frame<size;frame++){
      const ms=frame*50,rig=sample(clip,ms);
      const gear=equipment(base.weapons,rig,name==='anim'&&frame>=26&&frame<62);
      if(poses)poseBuffer(rig,poses,frame);
      for(const [j,pair] of pairs.entries()){
        const inspect=check?data=>check({...data,name,frame,j,rig,pair}):null;
        const values=compare(pair,rig,gear,{inspect,lines:!!poses});
        for(const [i,row] of values.entries()){
          for(const out of [s,total,levels[j]])update(out,row);
          if(poses)rows[2*j+i].push(reading(row));
        }
      }
    }
    clips[name]=rounded(s);
    if(poses){
      assert(poses.every(Number.isFinite));
      tracks[name]=zlib.deflateSync(Buffer.from(poses.buffer),{level:3}).toString('base64');
      series[name]=rows;
    }
  }
  for(const group of [primary,guard]){
    rounded(group.total);
    group.levels.forEach(rounded);
  }
  const report={...primary,guard,reference:rounded(reference),series,
    flags,parts,hashes:base.hashes,models:pairs.map(p=>p.receipt)};
  return {report,tracks};
}
function uniforms({base,pairs}){
  // Reproduce the verified Swedish cloth from its local sources. A and B
  // share their normal map and protected skin. Only torsos use study B.
  const {maps,inputs}=wardrobe({livery:false}),study=fitCoat(maps);
  const models=[],pieces=[],torsos=[];
  for(const {stock,fitted} of pairs){
    pieces.push(stock.belt,...stock.coats,...new Set(stock.outfits.flat()));
    torsos.push(...stock.coats);
    const sets=[stock,fitted].map(m=>({belt:geometry([m.belt]),bodies:m.coats.map(p=>geometry([p]))}));
    models.push({sets,props:stock.outfits.map(parts=>geometry(parts)),head:stock.head});
  }
  function cloth(map,selected){
    return material(selected,type=>{
      const k=texture('gren',type),value=map.get(k);
      assert.equal(verifyFaces(inputs[k],value),23942);
      return value;
    });
  }
  const a=cloth(maps,pieces),b=cloth(study.maps,torsos);
  assert.equal(a.hashes[1],b.hashes[1]);
  const gear=[base.weapons[0],...base.weapons.slice(-2)];
  const kit=material(gear,type=>base.kit.get(atlas+type+'.dds'),true);
  const summary={base:a.hashes,study:b.hashes,head:models.map(m=>m.head),
    keptBlocks:23942,kit:kit.hashes};
  return {summary,cache:{models,cloth:a.maps,study:b.maps,kit:kit.maps,
    musket:geometry(gear.slice(0,2)),grenade:geometry(gear.slice(2))}};
}
function page(data){
  const source=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
  const shared=source('../../showcase/motion/view.js');
  const start=shared.indexOf('const lit='),stop=shared.indexOf('function visible()');
  assert(start>0&&stop>start&&shared.slice(start,stop).includes('function makeShadow()'));
  const html=source('index.html').replace('/*CSS*/',()=>source('theme.css'))
    .replace('/*DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
    .replace('/*GL*/',()=>shared.slice(start,stop)).replace('/*VIEW*/',()=>source('view.js'));
  assert(!/\/\*(CSS|DATA|GL|VIEW)\*\/|https?:\/\/|<script[^>]*\bsrc=|<iframe|<img|<audio|<video|\b(?:eval|fetch)\s*\(|\.dds\b|\.variant_weighted_mesh|\.anim\b/.test(html));
  assert(Buffer.byteLength(html)<=limit);
  return Buffer.from(html);
}
function build(check){
  const state=prepare();
  const {report,tracks}=review(state,check),{summary,cache}=uniforms(state);
  report.dress=summary;
  report.cache=digest(JSON.stringify({tracks,cache}));
  const html=page({report,tracks,cache});
  return {report:{...report,page:digest(html)},html};
}
function write({report,html}){
  save(key,html);
  save('report.json',Buffer.from(JSON.stringify(report)+'\n'));
  assert(read(key).equals(html));
  assert.deepEqual(JSON.parse(read('report.json')),report);
}
module.exports={build,review,prepare,write,read,save,root,stats,update,rounded,compare,uniforms,page};
if(require.main===module){
  try{require('node:os').setPriority(0,10);}catch{}
  const result=build();
  write(result);
  console.log('Local crossbelt comparison',result.report.page,result.report.total);
}
