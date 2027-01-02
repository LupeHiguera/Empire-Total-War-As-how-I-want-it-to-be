'use strict';
// Fitted private plates. Render the first frame of an installed standing pose
// with the same camera, light and Swedish dye conventions as the uniform studio.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),os=require('node:os');
const {createCanvas}=require('@napi-rs/canvas');
const {archive}=require('../studio.cjs');
const {add,cross,dds,solid,render}=require('../raster.cjs');
const {catalog}=require('../../animation/audit.cjs');
const {game,local}=require('../../company/local.cjs');
const {verifyNative}=require('../native-dress.cjs');
const {audit}=require('../check-faces.cjs');
const api=require('../../../build.cjs');
const {out}=require('./build.cjs');
const {hash}=require('./atlas.cjs');
const {evidence}=require('./evidence.cjs');
const poseFile='animations\\men\\musket\\mus_stand_trained\\mus_t_idle_1.anim';
const materials=['diffuse','normal','gloss_map'];
const stem='unitmodels\\textures\\';
const key=(id,lod)=>'unitmodels\\'+id+'_lod'+lod+'.variant_weighted_mesh';
const map=(original,type)=>stem+(original?'euro_line_infantry'+(type==='diffuse'?'_sweden':''):'svea_upl_rank')+'_'+type+'.dds';
const styles=['stock','plain','braid'],angles={front:0,profile:Math.PI/2};
const W=512,H=464;

// Resolve parent-space rotations as stored. Do not turn or reposition the head
// independently of the body. Camera angles apply to the whole fitted figure.
function standing(b){
  assert.equal(b.readUInt32LE(8),41);
  let i=12;
  const rig=Array.from({length:41},(_,n)=>{
    const len=b.readUInt16LE(i)*2;i+=2;
    const name=b.toString('utf16le',i,i+len);i+=len;
    const parent=b.readInt32LE(i);i+=4;
    assert(parent>=-1&&parent<n);return {name,parent};
  });
  assert.equal(rig[19].name,'Head');
  assert(b.readUInt32LE(i)>0);i+=4;
  for(const bone of rig){
    const t=Array.from({length:7},(_,j)=>b.readFloatLE(i+4*j));i+=40;
    const p=rig[bone.parent],q=t.slice(3),v=t.slice(0,3);
    assert(Math.abs(Math.hypot(...q)-1)<.001);
    const rotate=x=>add(x,cross(q,add(cross(q,x),x,q[3])),2);
    bone.rotate=x=>p?p.rotate(rotate(x)):rotate(x);
    bone.o=p?add(p.o,p.rotate(v)):v;
    bone.axes=[[1,0,0],[0,1,0],[0,0,1]].map(bone.rotate);
  }
  return rig;
}
function load(){
  const {files,revision}=archive();
  const hashes=verifyNative(files,game);
  const keys=new Set([poseFile,...materials.map(m=>map(true,m)),
    ...[1,2,3,4].map(lod=>key('euro_line_infantry',lod))]);
  const handles=[];
  try{
    const data=catalog(api,game,['models','anim'],handles,k=>keys.has(k));
    const stock=new Map(data.map(e=>[e.key,e.read()]));
    assert.equal(keys.size,stock.size);
    const rig=standing(stock.get(poseFile));
    const maps=original=>Object.fromEntries(materials.map(m=>[m,dds((original?stock:files).get(map(original,m)))]));
    const stockMaps=maps(true),tailoredMaps=maps(false);
    function fit(lod,head,style){
      assert(styles.includes(style));
      const original=style==='stock',hat=style==='braid'||lod===4?1:2;
      const b=original?stock.get(key('euro_line_infantry',lod)):files.get(key('svea_upl_rank',lod));
      const selected=[];
      const faces=solid(b,rig,n=>{
        const index=Number(n.match(/\d+$/)?.[0]||1);
        if(index!==(/head/i.test(n)?head:/hat/i.test(n)?hat:1))return false;
        selected.push(n);return true;
      });
      for(const part of [/head/i,/hat/i,/body/i,/arms/i])assert.equal(selected.filter(n=>part.test(n)).length,1);
      for(const v of new Set(faces.flat())){
        for(const j of [0,5,8,11])v[j]=-v[j];
        assert(v.every(Number.isFinite));
      }
      return {faces:faces.filter(t=>t.some(v=>v[1]>=1.35)),maps:original?stockMaps:tailoredMaps};
    }
    return {revision,hashes,fit,rig};
  }finally{handles.forEach(fd=>fs.closeSync(fd))}
}
function photograph({faces,maps},angle){
  const full=render(faces,maps,{w:W*1.25,h:H*1.25,zoom:1290,cy:1.74,angle,offset:angle ? .018 : 0});
  const thumb=createCanvas(W,H),ctx=thumb.getContext('2d');
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(full,0,0,W,H);return thumb;
}
function save(name,bytes){
  assert(/^(?:plate-[1-4]-[1-4]-(?:stock|plain|braid)-(?:front|profile)\.webp|plates\.json|index\.html)$/.test(name));
  for(const dir of [local,path.dirname(out),out]){
    const stat=fs.lstatSync(dir);
    assert(stat.isDirectory()&&!stat.isSymbolicLink());
  }
  const dest=path.join(out,name),prior=fs.lstatSync(dest,{throwIfNoEntry:false});
  if(prior)assert(prior.isFile()&&!prior.isSymbolicLink()&&prior.nlink===1);
  fs.writeFileSync(dest,bytes);
}
async function plates(){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  const {revision,fit,hashes}=load(),checks=audit();
  assert.equal(revision,checks.revision);
  const result=checks.results.find(r=>r.role==='rank');
  assert(result.changed.head===0&&result.changed.hands===0);
  const report={revision,width:W,height:H,matched:hashes.reduce((n,l)=>n+l.heads.length,0),
    triangles:result.triangles,sha256:{}};
  assert.equal(report.matched,16);
  for(const lod of [1,2,3,4]){
    for(const head of [1,2,3,4])for(const style of styles){
      const model=fit(lod,head,style);
      for(const [view,angle] of Object.entries(angles)){
        const file='plate-'+[lod,head,style,view].join('-')+'.webp';
        const image=photograph(model,angle);
        const bytes=image.toBuffer('image/webp',97);
        assert(bytes.length>4096);
        report.sha256[file]=hash(bytes);save(file,bytes);
        await new Promise(resolve=>setTimeout(resolve,35));
      }
    }
    console.log('Fitted LOD',lod);
  }
  assert.equal(Object.keys(report.sha256).length,96);
  save('plates.json',JSON.stringify(report,null,2)+'\n');
  return report;
}
function page(report=JSON.parse(fs.readFileSync(path.join(out,'plates.json'),'utf8'))){
  const manifest=JSON.parse(fs.readFileSync(path.join(out,'manifest.json'),'utf8'));
  const sources=evidence(game);
  const data={revision:report.revision,triangles:report.triangles,matched:report.matched,
    selection:manifest.safeTexels,layers:manifest.layers.length,
    cs2:sources.documents.length,year2008:sources.documents.filter(d=>d.created.startsWith('2008')).length};
  const html=fs.readFileSync(path.join(__dirname,'loupe.html'),'utf8');
  save('index.html',html.replace('/*PROOF*/null',JSON.stringify(data).replaceAll('<','\\u003c')));
  console.log(path.join(out,'index.html'));
}
module.exports={load,photograph,angles,styles,plates,page};
if(require.main===module)plates().then(page).catch(e=>{console.error(e);process.exitCode=1});
