'use strict';
// Verify the rebuilt page and the independent skeleton reconstruction. The
// viewing convention mirrors X, places the feet on the ground and adjusts
// the attachment bone for the musket. No simulation or runtime assumptions.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {build,spacing,stills}=require('./build.cjs');
const {table}=require('../tables.cjs');
const {readSource}=require('../motion/build.cjs');
const {world,rotate}=require('../../melee/motion.cjs');
const {header}=require('../../animation/clips.cjs');
const {catalog}=require('../../animation/audit.cjs');
const {game}=require('../../company/local.cjs');
const {shoulder}=require('../../melee/fitted/equipment.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const api=require('../../../build.cjs');
const {data,report}=build(true);
assert.equal(report.studyInPack,false);
assert.equal(report.seats.length,48);
assert.deepEqual(data.seats,report.seats);
assert.deepEqual(data.dims,{men:48,rows:3,columns:16,dx:Math.fround(.85),dz:2});
const {files}=readSource();
const units=table(files,'unit_stats_land').filter(r=>r[7]==='svea_upl_gren');
assert.deepEqual(spacing(units),data.dims);
assert.throws(()=>spacing(units.slice(1)));
const corrupt=[[0,units[0][0]],[1,47],[11,4],[44,.75],[45,1.8]];
for(const [field,value] of corrupt){
  const rows=units.map(r=>r.slice());rows[3][field]=value;
  assert.throws(()=>spacing(rows));
}
for(const [name,variants,n] of [['head',[1,2,3,4],12],['coat',[1,2],24],['frame',stills.map((_,i)=>i),4]]){
  for(const v of variants)assert.equal(data.seats.filter(s=>s[name]===v).length,n);
}
const areas=[];
for(const [i,s] of data.seats.entries()){
  assert.equal(s.c,i%16);assert.equal(s.r,Math.floor(i/16));
  assert(Math.abs(s.x-(s.c-7.5)*.85)<1e-6);
  assert.equal(s.z,2-2*s.r);assert(data.heads[s.head]&&data.coats[s.coat]);
  const {extent:[x,y,z],lift,grip}=report.evidence[s.frame];
  assert(grip>0&&y[0]+lift===0&&y[1]+lift>1.6);
  const box=[x[0]+s.x,x[1]+s.x,z[0]+s.z,z[1]+s.z];
  for(const [l,r,b,t] of areas)assert(r<box[0]||l>box[1]||t<box[2]||b>box[3],'Overlapping placement');
  areas.push(box);
}
const key=id=>'animations\\men\\musket\\mus_stand_trained\\mus_t_idle_'+id+'.anim';
const wanted=new Set(stills.map(([id])=>key(id))),fds=[];
assert.equal(wanted.size,6);
assert.equal(data.poses.length,12);assert.equal(report.evidence.length,12);
let maxError=0;
try{
  const clips=catalog(api,game,['anim'],fds,k=>wanted.has(k));
  for(const [i,{id,frame,hash,lift}] of report.evidence.entries()){
    assert.deepEqual([id,frame],stills[i]);
    const bytes=clips.find(r=>r.key===key(id)).read();
    assert.equal(hash,digest(bytes));
    const {bones,p,stride,frames}=header(bytes);
    assert(frame>=0&&frame<frames&&bones.length===41);
    const raw=bones.map((_,j)=>Array.from({length:7},(_,k)=>bytes.readFloatLE(p+frame*stride+j*40+k*4)));
    const pos=world(bones,raw);
    const pose=data.poses[i];assert.equal(pose.length,41*16);
    for(let j=0;j<41;j++){
      const vectors=[[1,0,0],[0,1,0],[0,0,1]].map(v=>rotate(pos.q[j],v)).concat([pos.p[j]]);
      for(let col=0;col<4;col++){
        const [x,y,z]=vectors[col],point=col===3;
        const v=j===1?shoulder([-x,y,z],point):[-x,y,z];
        if(point)v[1]+=lift;
        v.push(Number(point));
        v.forEach((value,k)=>{maxError=Math.max(maxError,Math.abs(pose[j*16+col*4+k]-value))});
      }
    }
  }
}finally{fds.forEach(fd=>fs.closeSync(fd))}
assert(maxError<2e-5,'Skeleton disagreement '+maxError);
console.log('48 places, 1128 separated pairs, 492 bone matrices, 6 rejected row changes. Peak error',maxError.toExponential(2));
