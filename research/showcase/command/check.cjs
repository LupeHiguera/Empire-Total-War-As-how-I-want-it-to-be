'use strict';
// Verify the final archive matches the inspected meshes and protect the entire
// original vertex/index stream before measuring the moving additions.
const path=require('node:path'),assert=require('node:assert/strict'),os=require('node:os');
const fs=require('node:fs'),{randomUUID}=require('node:crypto');
const {local,game}=require('../../company/local.cjs');
const {unpack,digest}=require('../../../coordination/variant.cjs');
const {readStable}=require('../../replays/reader.cjs');
const kit=require('../session.cjs');
const {limit}=require('../plan.cjs');
const {audit}=require('../livery/fit-audit.cjs');
const {sources,stock,output,stems}=require('./baldric.cjs');
const {inspect}=require('./clearance.cjs');
const {parse}=require('../native-dress.cjs');
const {allowances,key}=require('./weave.cjs');
const {wardrobe}=require('../wardrobe.cjs');
function save(dense,report){
  const dirs=[local,path.join(local,'showcase'),path.join(local,'showcase/livery')];
  for(const dir of dirs){
    if(!fs.existsSync(dir))fs.mkdirSync(dir);
    assert(fs.lstatSync(dir).isDirectory());
  }
  const dest=path.join(dirs[2],dense?'fit-heads.json':'fit-audit.json');
  const prior=fs.lstatSync(dest,{throwIfNoEntry:false});
  if(prior)assert(prior.isFile()&&prior.nlink===1&&prior.size<32*1024*1024);
  const temp=path.join(dirs[2],randomUUID()+'.tmp');
  fs.writeFileSync(temp,JSON.stringify(report)+'\n',{flag:'wx'});
  fs.renameSync(temp,dest);
}
function commandBytes(role,old,now,lod){
  const a=parse(old),b=parse(now);
  assert(a.header.equals(b.header));
  assert.deepEqual([...a.parts.keys()],[...b.parts.keys()]);
  let bodies=0;
  for(const [name,src] of a.parts){
    const dst=b.parts.get(name);
    if(!name.includes('_body')){
      assert(src.entry.equals(dst.entry)&&src.body.equals(dst.body),name);
      continue;
    }
    bodies++;
    const n=[56,44,36,28][lod-1],rows=[4,3,2,2][lod-1];
    const r=role==='captain'?[5,4,3,2][lod-1]:0,c=[16,12,10,6][lod-1];
    assert.equal(dst.ni-src.ni,6*(n*rows+c*r));
    assert.equal(dst.nv-src.nv,n*(rows+1)+(r>0?(c+1)*(r+1):0));
    assert(src.indices.equals(dst.indices.subarray(0,src.indices.length)));
    assert(src.vertices.equals(dst.vertices.subarray(0,src.vertices.length)));
    const referenced=new Set();
    for(let j=src.ni;j<dst.ni;j++){
      const id=dst.indices.readUInt32LE(j*4);
      assert(id>=src.nv&&id<dst.nv);
      referenced.add(id);
    }
    assert.equal(referenced.size,dst.nv-src.nv);
    for(let j=src.nv;j<dst.nv;j++){
      const at=dst.offsets[j],u=now.readFloatLE(at)*1024,v=now.readFloatLE(at+4)*1024;
      assert(v>=812&&v<=852);
      assert((u>=528&&u<=592)||(r>0&&u>=616&&u<=664));
      const count=now.readUInt32LE(at+32);assert(count===1||count===2);
      let total=0;
      for(let k=0;k<count;k++){
        const offset=at+36+32*k;
        assert([0,4,5,6,10,13,14,17].includes(now.readUInt32LE(offset)));
        const w=now.readFloatLE(offset+28);
        assert(w>0&&w<=1);total+=w;
      }
      assert(Math.abs(total-1)<1e-5);
    }
  }
  assert.equal(bodies,2);
}
function cloth(role,before,after){
  assert.equal(before.length,after.length);
  assert(before.subarray(0,128).equals(after.subarray(0,128)));
  const levels=before.readUInt32LE(28);
  assert([10,11].includes(levels));
  assert.equal(before.toString('ascii',84,88),'DXT5');
  const used=allowances(game,role).slice(0,levels);
  let changed=0,i=128;
  for(const level of used)for(const allowed of level){
    const a=before.subarray(i,i+16),b=after.subarray(i,i+16);
    assert.equal(a.length,16);
    if(!a.equals(b)){
      assert(allowed,'Existing panel or out-of-bounds edit');
      assert.equal(a.readBigUInt64LE(),b.readBigUInt64LE(),'Alpha');
      changed++;
    }
    i+=16;
  }
  assert.equal(i,before.length);
  assert(changed>0);
  return changed;
}
function check({all=false,write=false}={}){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  const dir=path.join(local,'coordination/showcase');
  const manifest=JSON.parse(readStable(path.join(dir,'manifest.json'),8192));
  const revision=kit.verifyList(manifest.items),item=manifest.items[0];
  assert.equal(manifest.revision,revision);
  const b=readStable(path.join(dir,revision,item.local),limit);
  assert.equal(digest(b),item.sha256);
  const files=unpack(b),{m}=sources(game);
  const baseMaps=wardrobe({livery:false}).maps;
  for(const role of Object.keys(stems)){
    const old=baseMaps.get(key(role)),now=files.get(key(role));
    console.log(role,cloth(role,old,now),'edited BC3 colour blocks in unused cloth space');
    const bad=Buffer.from(now);bad[128]^=1;
    assert.throws(()=>cloth(role,old,bad),/out-of-bounds|Alpha/);
    for(let lod=1;lod<=4;lod++){
      const src=m.get(stock(role,lod)),dst=files.get(output(role,lod));
      commandBytes(role,src,dst,lod);
      const mask=Buffer.from(dst);
      const head=[...parse(dst).parts].find(([k])=>k.toLowerCase().includes('_head'));
      assert(head&&head[1].nv>5);
      mask[head[1].offsets[2]]^=1;
      assert.throws(()=>commandBytes(role,src,mask,lod),/head/i);
    }
  }
  const fit=inspect();
  assert.equal(fit.length,16);
  assert(fit.every(r=>!r.hits.length));
  for(const dense of [true,false]){
    const stats=audit(4,dense,all),s=stats.summary;
    assert.equal(s.clips,14);
    const expected=(dense||all)?566:56;
    assert.equal(s.frames,expected);assert.equal(s.fits,8*expected);
    assert.equal(stats.report.length,8);
    for(const row of stats.report)assert.equal(digest(files.get(output(row.role,row.lod))),row.sha256);
    for(const part of ['head','hat','teeth','flipped','collapsed'])assert.equal(s[part],0,part);
    if(!dense)assert.equal(s.self,0);
    assert(s.peak.ratio<=1.52,'Check strap stretch');
    const totals={};
    for(const {role,lod,runs} of stats.results){
      const count=totals[role+' '+lod]={};
      for(const run of runs){
        assert.equal(run.winding,0);
        for(const pose of run.samples){
          assert(!pose.hits.body,role+' LOD '+lod+' coat '+run.body+' at '+pose.id);
          if(pose.id==='fitting')continue;
          for(const k of Object.keys(pose.hits))count[k]=(count[k]||0)+1;
        }
      }
    }
    if(write){
      const report={revision,...stats,posesWithContact:totals};
      save(dense,report);
    }
    console.log(s.scope,s.fits,'moving fits, peak edge ratio',s.peak.ratio,'at',s.peak.pose);
    if(!dense)console.log('Strict garment crossings by moving fit',totals);
  }
  console.log(revision,'• all 16 fittings clear of the original coat in the fitting pose');
}
if(require.main===module)check({all:true,write:true});
module.exports={check};
