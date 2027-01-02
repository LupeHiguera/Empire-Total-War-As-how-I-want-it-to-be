'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const os=require('node:os');
const {save,local}=require('../../../company/local.cjs');
const {readStable}=require('../../../replays/reader.cjs');
const {digest}=require('../../../../coordination/variant.cjs');
const {prepare,dress,camera,project,measure,poses,bearings,pitches,size,rate,steps,sizes,fingerprints,contrast}=require('./observe.cjs');
const {examine,controls,stats}=require('./verify.cjs');
const {testEdge}=require('./edge.cjs');
const location='coordination/orders/sight/',folder=path.resolve(local,location);
const limit=12*1024*1024;
function finer(set,centre,bearing,pitch,source){
 const cam=camera(centre,bearing,pitch,size*2,rate*2);
 const {U,V,part}=project(cam,set,source.alpha);
 let count=0;
 for(let i=0;i<part.length;i++)if(part[i]===0&&contrast(source.changes.maps[0],U[i],V[i])>=steps[1])count++;
 return count/4;
}
function alterations(marks,other){
 // The only alternative bits belong to the 64 and 32 pixel images.
 const flags=new Uint8Array(size*size);
 for(const encoded of [marks,other]){
  const b=Buffer.from(encoded,'base64');
  for(let j=0;j<b.length;j+=3)flags[b.readUInt16LE(j)]^=b[j+2];
 }
 const diff=[];
 for(const [i,v] of flags.entries())if(v){
  assert.equal(v&48,v);
  diff.push(i&255,i>>8,v);
 }
 return Buffer.from(diff).toString('base64');
}
function survey(){
 const tests=controls(),src=prepare(),verification=stats(),rows=[],images=[];
 const edge=testEdge(...src.cloth),proof=stats();
 const compare={alpha:src.alpha,changes:edge.changes,cloth:[src.cloth[0],edge.buf]};
 const blend=testEdge(...src.cloth,.5),check=stats();
 const soft={alpha:src.alpha,changes:blend.changes,cloth:[src.cloth[0],blend.buf]};
 let maxGap=0;
 for(const [name,,frame] of poses){
  const {sets,centre}=dress(src.src,name,frame);
  for(const set of sets)for(const pitch of pitches)for(const angle of bearings){
   const cam=camera(centre,angle,pitch);
   const view=project(cam,set,src.alpha);
   const {shape,marks,...row}=measure(view,src.changes.maps);
   examine({...row,shape,marks},view,cam,set,src,verification);
   const candidate=measure(view,edge.changes.maps);
   examine(candidate,view,cam,set,compare,proof);
   const mid=measure(view,blend.changes.maps);
   examine(mid,view,cam,set,soft,check);
   assert.equal(candidate.shape,shape);
   assert.equal(mid.shape,shape);
   for(const i of [0,1,2,3,6]){
    assert.deepEqual(candidate.levels[i],row.levels[i]);
    assert.deepEqual(mid.levels[i],row.levels[i]);
   }
   const near=set.level===1?finer(set,centre,angle,pitch,src):null;
   if(near!==null)maxGap=Math.max(maxGap,Math.abs(near-row.levels[0].thresholds[1]));
   rows.push({pose:name,detail:set.level,cut:set.coat,pitch,angle,near,...row,
    trial:candidate.levels.slice(4,6),blend:mid.levels.slice(4,6)});
   images.push([shape,marks,alterations(marks,mid.marks),alterations(marks,candidate.marks)]);
  }
 }
 const {diffuse,gloss_map:gloss}=src.report;
 const metadata={size,rate,thresholds:steps,sizes,poses,bearings,pitches,
  mapHashes:fingerprints,colourBlocks:diffuse.blocks,glossBlocks:gloss.blocks,
  head:src.src.levels.map(q=>q.head),weapons:[0,6].map(n=>src.src.weapons[n].name),
  motion:poses.map(([k])=>src.src.hashes[k]),models:require('../../../melee/belts/mesh.cjs').revision};
 const verified={tests,...verification,largest:+verification.largest.toPrecision(4),maxGap,
  fine:rows.filter(r=>r.near!==null).length};
 const boundary={...edge.proof,verified:{...proof,largest:+proof.largest.toPrecision(4)}};
 const midpoint={...blend.proof,verified:{...check,largest:+check.largest.toPrecision(4)}};
 return {report:{metadata,verified,boundary,midpoint,rows},images};
}
function summary(r){
 const {rows}=r;
 const count=(r,i=0)=>r.levels[i].thresholds[1];
 const stand=rows.filter(x=>x.pitch===0&&x.pose==='stand'&&x.detail===1);
 const front=stand.filter(x=>x.angle===0),rear=stand.filter(x=>x.angle===180);
 const map=(s,i=0)=>s.map(q=>count(q,i));
 const total=s=>s.reduce((a,b)=>a+b,0);
 return {verified:r.verified,front:map(front),rear:map(rear),boundary:r.boundary,midpoint:r.midpoint,
  trial:['blend','trial'].flatMap(kind=>[4,5].map(i=>[sizes[i],...[...front,...rear].map(q=>q[kind][i-4].thresholds[1]),
   ...[1,2].map(k=>{
    const subset=rows.filter(q=>q.cut===k);
    return [total(subset.map(q=>q.levels[i].edge[1])),total(subset.map(q=>q[kind][i-4].edge[1])),
     total(map(subset,i)),total(subset.map(q=>q[kind][i-4].thresholds[1]))];
   })])),
  resolution:sizes.map((w,i)=>[w,...map(front,i),...map(rear,i),total(map(rows,i)),rows.filter(r=>!count(r,i)).length]),
  byPose:poses.map(([k])=>{
   const s=rows.filter(r=>r.pose===k&&r.pitch===0&&r.angle===0&&r.detail===1);
   return [k,...map(s),...s.map(q=>q.levels[0].behind)];
  })};
}
function confirm(r){
 const {rows,metadata:m,verified:v}=r;
 assert.equal(rows.length,768);assert.equal(v.fine,192);
 assert.equal(v.tests,11);assert(v.rays>4000&&v.colour>16000&&v.largest<.00003);
 assert.deepEqual(m.colourBlocks,[1696,471,134,38,6,1,0,0,0,0]);
 assert.deepEqual(m.glossBlocks,[1604,451,130,31,6,0,0,0,0,0]);
 assert.deepEqual(m.head,['Head03','Head03','Head03','Head01']);
 assert.equal(new Set(rows.map(q=>[q.pose,q.detail,q.cut,q.pitch,q.angle].join(':'))).size,rows.length);
 const s=summary(r);
 assert.deepEqual(s.front,[1282,960]);
 assert.deepEqual(s.rear,[111,108]);
 assert.deepEqual(s.byPose[1],['fire_med',238,204,95,69]);
 assert.deepEqual(s.trial,[
  [64,526,1031,0,0,[1166,0,47768,46602],[0,0,107018,104199]],
  [32,0,559,0,0,[4844,0,4844,0],[0,0,68610,62657]],
  [64,526,999,0,0,[1166,0,47768,46602],[0,0,107018,99577]],
  [32,0,360,0,0,[4844,0,4844,0],[0,0,68610,38443]]
 ]);
 assert.deepEqual([s.midpoint.digest,s.boundary.digest],[
  '13271fcf6dea471a201e816a11f2ed6b2b50225bdf49bfd9212dba0231d01d57',
  '83ba91cac804cd7d78a800b25037ce36eb4d8d0d5c84a2d30d3560546821a757'
 ]);
 for(const b of [s.midpoint,s.boundary]){
  assert.equal(b.touched,10);
  assert(b.verified.rays>7000&&b.verified.colour>30000&&b.verified.largest<.00003);
 }
 for(const r of rows){
  assert.equal(r.levels.length,sizes.length);assert(r.pixels>0);
  assert(r.levels.at(-1).thresholds.every(n=>!n));
 }
}
function page({report,images}){
 const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replaceAll('\r','');
 const payload=JSON.stringify({report,images}).replaceAll('<','\\u003c');
 const code=read('view.js');new (require('node:vm').Script)(code);
 const html=read('index.html').replace('{{payload}}',()=>payload).replace('{{view}}',()=>code);
 assert(!/https?:\/\/|[A-Z]:\\|\.dds\b|\.anim\b|\.mp3\b|\.pack\b|<img|<iframe|<script src|<audio|<video|\{\{\w+\}\}/i.test(html));
 assert(Buffer.byteLength(html)<=limit);
 return html;
}
function write(data){
 confirm(data.report);
 const html=page(data),sha=digest(html);
 const index=save(location+'index.html',html);
 const json=save(location+'report.json',JSON.stringify({...data.report,page:sha})+'\n');
 assert.equal(digest(readStable(index,limit)),sha);
 assert.equal(JSON.parse(readStable(json,limit)).page,sha);
 const r=data.report,s=summary(r);
 console.log('Coat visibility • '+r.rows.length+' views, '+r.verified.rays+' direct rays on the yellow study.');
 console.log('Viewed at rest • '+s.front.join(' and ')+' exposed changes from the front, '+s.rear.join(' and ')+' from the rear.');
 console.log('Seam controls • '+r.midpoint.touched+' existing palette choices per alternative. Neither trial changes the kit.');
 console.log('Back edge • The 32 pixel map loses the yellow front on coat 1. Faint colour spill can survive the midpoint test.');
 console.log('Sight page • '+sha.slice(0,16)+' • '+r.verified.fine+' finer projections checked.');
}
if(require.main===module){
 try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL);}catch{}
 write(survey());
}
module.exports={survey,summary,confirm,write,page,folder,location,limit};
