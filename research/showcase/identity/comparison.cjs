'use strict';
// Read-only comparison against installed files and optional older test packs.
// Headers, joint sets and aggregate distances only. No geometry is emitted.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {catalog}=require('../../animation/audit.cjs');
const {read,unpack}=require('../../../coordination/variant.cjs');
const {pose,add}=require('../rig.cjs');
const {game}=require('../../company/local.cjs');
const {inspectMesh}=require('./audit.cjs');
const api=require('../../../build.cjs');

function census(){
  const totals={parsed:0,unparsed:0,maxParts:0,maxGroup:0,maxHeads:0};
  for(const p of ['models','patch','patch2','patch3','patch4','patch5','DME_UnitsPack','DME_SkinPack']){
    const fd=fs.openSync(path.join(game,p+'.pack'),'r');
    try{
      function prefix(at,n){const b=Buffer.alloc(n);assert.equal(fs.readSync(fd,b,0,n,at),n);return b}
      const h=prefix(0,24);
      assert.equal(h.toString('ascii',0,4),'PFH0');
      let off=24+h.readUInt32LE(12)+h.readUInt32LE(20);
      for(const r of api.entries(p,game,true)){
        const at=off;off+=r.size;
        if(!r.name.toLowerCase().endsWith('.variant_weighted_mesh'))continue;
        const b=prefix(at,Math.min(8192,r.size));
        if(b.readUInt32LE()!==0x12345678||b.readUInt32LE(4)!==1){totals.unparsed++;continue}
        let i=8;
        const u=()=>{const n=b.readUInt32LE(i);i+=4;return n};
        const text=()=>{const n=b.readUInt16LE(i)*2;i+=2;const x=b.toString('utf16le',i,i+n);i+=n;return x};
        for(const step of [4,16])for(let n=u();n;n--){text();i+=step}
        const count=u(),groups=new Map();
        let heads=0;
        for(let j=0;j<count;j++){
          const group=text().toLowerCase().replace(/\d+$/,'');
          u();u();if(group.includes('head'))heads++;
          groups.set(group,(groups.get(group)||0)+1);
        }
        totals.parsed++;
        totals.maxParts=Math.max(totals.maxParts,count);
        totals.maxGroup=Math.max(totals.maxGroup,...groups.values());
        totals.maxHeads=Math.max(totals.maxHeads,heads);
      }
      assert.equal(off,fs.fstatSync(fd).size);
    }finally{fs.closeSync(fd)}
  }
  return totals;
}
function summary(mesh,poses){
  const {parts}=inspectMesh(mesh);
  const head=parts.find(p=>/head.*01$/i.test(p.name));
  const hand=parts.find(p=>/hands/i.test(p.name));
  const b=hand.vertices;
  function centres(rig){
    let at=0;
    const sample=[[],[]];
    for(let i=0;i<hand.count;i++){
      const n=b.readUInt32LE(at+32);at+=36;
      let p=[0,0,0],side;
      for(let k=0;k<n;k++){
        const joint=rig[b.readUInt32LE(at)];
        const q=/^Left/.test(joint.name)?0:1;
        if(!k)side=q;
        assert.equal(side,q);
        const local=[4,8,12].map(d=>b.readFloatLE(at+d));
        p=add(p,add(joint.o,joint.rotate(local)),b.readFloatLE(at+28));at+=32;
      }
      sample[side].push(p);at+=16;
    }
    assert.equal(at,b.length);
    return sample.map(points=>points.reduce((c,v)=>add(c,v,1/points.length),[0,0,0]));
  }
  const sorted=s=>[...s].sort((a,b)=>a-b);
  return {parts:parts.length,heads:parts.filter(p=>/head/i.test(p.name)).length,
    head01Vertices:head.count,head01Bones:sorted(head.inf),handBones:sorted(hand.inf),
    poses:poses.map(centres)};
}
function compare(files){
  const fds=[];
  try{
    const keys=new Set(['mus_standt','mus_standt_alt1','mus_t_idle_1','mus_t_idle_2','mus_t_idle_3','mus_t_idle_4']);
    const ref='unitmodels\\euro_line_infantry_lod1.variant_weighted_mesh';
    const records=catalog(api,game,['models','anim'],fds,k=>k===ref||
      k.endsWith('.anim')&&k.includes('\\mus_stand_trained\\')&&keys.has(k.split('\\').at(-1).slice(0,-5)));
    const poses=records.filter(r=>r.pack==='anim').map(r=>pose(r.read()));
    assert.equal(poses.length,keys.size);
    const native=summary(records.find(e=>e.key===ref).read(),poses);
    function compareOne(mesh){
      const {poses:fit,...meta}=summary(mesh,poses);
      const delta=fit.flatMap((frame,j)=>frame.map((point,k)=>Math.hypot(...add(point,native.poses[j][k],-1))));
      return {...meta,maxHandCentreDelta:+Math.max(...delta).toFixed(5)};
    }
    const result={poses:poses.length,stock:compareOne(records.find(e=>e.key===ref).read())};
    for(const [key,b] of files){
      const m=key.match(/^unitmodels\\(svea_(?:line_1712|muster_16|upl_rank))_lod1\.variant_weighted_mesh$/);
      if(m)result[m[1]]=compareOne(b);
    }
    assert(Object.keys(result).length>2,'Expected one line infantry outfit in supplied file');
    return result;
  }finally{for(const fd of fds)fs.closeSync(fd)}
}
module.exports={compare,census};
if(require.main===module){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  console.log(census());
  for(const name of ['SVEA_IDENTITY_PREVIOUS','SVEA_IDENTITY_PACK']){
    if(process.env[name])console.log(name,compare(unpack(read(process.env[name]))));
  }
}
