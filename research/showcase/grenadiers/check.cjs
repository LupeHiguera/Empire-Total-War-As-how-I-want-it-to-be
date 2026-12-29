'use strict';
// Offline A/B test of the isolated coating delta against the reviewed uniform.
// Never rebuild wardrobe, consult its masks, stage an archive or write a report.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {local,game}=require('../../company/local.cjs');
const {catalog}=require('../../animation/audit.cjs');
const {readStable}=require('../../replays/reader.cjs');
const {unpack,digest}=require('../../../coordination/variant.cjs');
const {verifyList}=require('../session.cjs');
const {file,limit}=require('../plan.cjs');
const {pose}=require('../rig.cjs');
const {inspectMesh}=require('../identity/audit.cjs');
const {footprints}=require('../identity/coverage.cjs');
const {fitCoat}=require('./coat.cjs');
const api=require('../../../build.cjs');
const revision='ff777f4044e49d23';
const prefix='unitmodels\\textures\\svea_upl_gren_';
const diffuse=prefix+'diffuse.dds',gloss=prefix+'gloss_map.dds';
const probes=[[40,132],[51,119],[39,178],[63,101]];
const collarProbes=[[65,82],[86,60],[110,51],[129,44],[159,38],[180,34],[190,33]];
const stockProbes=[[70,36],[97,36],[116,28],[127,27]];

function baseline(){
  const root=path.join(local,'coordination','showcase');
  const manifest=JSON.parse(readStable(path.join(root,'manifest.json'),8192));
  assert.equal(verifyList(manifest.items),revision);
  assert.equal(manifest.revision,revision);
  const bytes=readStable(path.join(root,revision,file),limit),item=manifest.items[0];
  assert.equal(bytes.length,item.size);
  assert.equal(digest(bytes),item.sha256);
  return {bytes,sha:item.sha256};
}

// Resolve the probes through each UV triangle to the original T-pose.
// The folded band wraps from the breast to the back of the neck.
function landmarks(part,rig,origin){
  const b=part.vertices;
  let at=0;
  const positions=part.uv.map(()=>{
    const count=b.readUInt32LE(at+32),xyz=[0,0,0];at+=36;
    for(let j=0;j<count;j++){
      const bone=rig[b.readUInt32LE(at)],w=b.readFloatLE(at+28);
      const q=bone.rotate([4,8,12].map(d=>b.readFloatLE(at+d)));at+=32;
      for(let k=0;k<3;k++)xyz[k]+=(bone.o[k]+q[k])*w;
    }
    at+=16;return xyz;
  });
  assert.equal(at,b.length);
  for(const [u,v] of [...probes,...collarProbes]){
    const x=(origin+u+.5)/1024,y=(v+.5)/1024;
    const sides=new Set();
    for(let i=0;i<part.ni;i+=3){
      const [a,b,c]=part.indices.slice(i,i+3);
      const [[x0,y0],[x1,y1],[x2,y2]]=[a,b,c].map(k=>part.uv[k]);
      const d=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2);
      if(!d)continue;
      const s=((y1-y2)*(x-x2)+(x2-x1)*(y-y2))/d;
      const t=((y2-y0)*(x-x2)+(x0-x2)*(y-y2))/d;
      if(Math.min(s,t,1-s-t)<0)continue;
      const [side,h,z]=positions[a].map((f,k)=>f*s+positions[b][k]*t+positions[c][k]*(1-s-t));
      if(v>=100)assert(Math.abs(side)>.02&&Math.abs(side)<.12&&h>1.32&&h<1.60&&z>.10&&z<.20,'Off chest');
      else{
        assert(Math.abs(side)>.025&&Math.abs(side)<.085&&h>1.595&&h<1.72&&Math.abs(z)<.115,'Off collar');
        if(u<120)assert(z>.02,'Front of fold');
        if(u>150)assert(z<-.04,'Back of fold');
      }
      sides.add(Math.sign(side));
    }
    assert.equal(sides.size,2,part.name+' mirrored cloth');
  }
  // A visual length reference only. The lowest point can be a coat tail,
  // and a rig pivot is an approximation of the anatomical joint.
  const joint=suffix=>['Left','Right'].map(side=>rig.find(b=>b.name===side+suffix).o[1])
    .reduce((a,b)=>(a+b)/2);
  const hip=joint('UpLeg'),knee=joint('Leg'),lowest=Math.min(...positions.map(v=>v[1]));
  assert(hip>lowest&&lowest>knee);
  return (hip-lowest)/(hip-knee);
}
function geometry(){
  const fds=[],body=footprints(),other=footprints(),counts=[],hems=[];
  const ref='animations\\reference\\tpose.anim';
  const keys=[1,2,3,4].map(i=>'unitmodels\\euro_grenadiers_lod'+i+'.variant_weighted_mesh');
  try{
    const source=catalog(api,game,['anim','models'],fds,k=>k===ref||keys.includes(k));
    const rig=pose(source.find(e=>e.pack==='anim'&&e.key===ref).read());
    for(const key of keys){
      const {parts}=inspectMesh(source.find(e=>e.pack==='models'&&e.key===key).read());
      const coats=parts.filter(p=>/_body0[12]$/i.test(p.name));
      assert.equal(coats.length,2);
      for(const id of ['01','02'])hems.push(landmarks(coats.find(p=>p.name.endsWith(id)),rig,id==='01'?0:240));
      for(const word of ['head','hand','hat','crossbelt','arm','cuff','leg'])
        assert(parts.some(p=>p.name.toLowerCase().includes(word)),word+' absent from '+key);
      counts.push(parts.length-coats.length);
      for(const part of parts){
        const group=coats.includes(part)?body:other;
        for(let i=0;i<part.ni;i+=3)group.record([0,1,2].map(k=>part.uv[part.indices[i+k]]));
      }
    }
    assert.equal(hems.length,8);
    return {body,other,counts,hemPercent:[Math.min(...hems),Math.max(...hems)].map(v=>Math.round(v*1000)/10)};
  }finally{for(const fd of fds)fs.closeSync(fd)}
}

function cutout(b,i){
  const bits=b.readUInt32LE(i+4);
  return b.readUInt16LE(i)<=b.readUInt16LE(i+2)&&(bits&(bits>>>1)&0x55555555)!==0;
}
function rgb(b,step,x,y){
  const i=128+((y>>2)*256+(x>>2))*step+step-8;
  const a=b.readUInt16LE(i),c=b.readUInt16LE(i+2);
  const f=(b.readUInt32LE(i+4)>>>((y%4*4+x%4)*2))&3;
  const decode=m=>[(m>>11)*255/31,((m>>5)&63)*255/63,(m&31)*255/31],q=decode(c);
  return decode(a).map((n,k)=>Math.round(f===0?n:f===1?q[k]:
    step===8&&a<=c?(f===3?0:(n+q[k])/2):((4-f)*n+(f-1)*q[k])/3));
}
function surface(original,trial,step,geometry){
  const name=step===8?'diffuse':'gloss_map';
  assert.equal(trial.length,original.length);
  assert(trial.subarray(0,128).equals(original.subarray(0,128)),'DDS header changed');
  assert.equal(trial.toString('ascii',84,88),step===8?'DXT1':'DXT5');
  assert.equal(trial.readUInt32LE(28),10);
  let at=128;
  const blocks=[];
  for(let m=0;m<10;m++){
    let count=0;
    for(let i=0;i<Math.max(1,256>>m)**2;i++,at+=step){
      if(step===16)assert.equal(trial.readBigUInt64LE(at),original.readBigUInt64LE(at),'DXT5 alpha');
      if(trial.readBigUInt64LE(at+step-8)===original.readBigUInt64LE(at+step-8))continue;
      assert(m<6,'Changed mip tail');
      if(step===8)assert(!cutout(original,at)&&!cutout(trial,at),'DXT1 cutout');
      count++;
    }
    blocks.push(count);
  }
  assert.equal(at,trial.length);
  const total=blocks.reduce((a,b)=>a+b,0);
  // Union of all non-torso pieces, including any unfamiliar names. Test a
  // whole changed compression block, even if only one colour selector moved.
  const outside=geometry.other.compare(original,trial,name).changed;
  for(const [test,n] of Object.entries(outside))assert.equal(n,0,name+' non-body '+test);
  const inside=geometry.body.compare(original,trial,name).changed;
  assert.equal(inside.bilinear,total,'Outside coat');
  assert.equal(inside.roundedUV,total,'Outside rounded coat');
  for(const origin of [0,240]){
    let changes=0;
    for(const [u,v] of probes){
      const colour=rgb(trial,step,u+origin,v),[r,g,b]=colour;
      const before=rgb(original,step,u+origin,v);
      if(colour.some((c,i)=>c!==before[i]))changes++;
      if(step===8)assert(r>130&&r>g&&g>b+25,'Breast facing colour');
      else assert(r<80&&g<35&&b>235,'Breast gloss colour');
    }
    // Some gloss texels already have the desired quantised colour.
    assert(changes>=(step===8?probes.length:2),'Unchanged chest');
    for(const [u,v] of collarProbes){
      const [r,g,b]=rgb(trial,step,u+origin,v);
      if(step===8)assert(r>120&&r>g&&g>b+25,'Collar colour');
      else assert(r<80&&g<35&&b>235,'Collar gloss');
    }
    for(const [u,v] of stockProbes)
      assert.deepEqual(rgb(trial,step,u+origin,v),rgb(original,step,u+origin,v),'Neck stock');
  }
  return {blocks,total,outside};
}
function verify(files,maps,geometry){
  assert.equal(maps.size,files.size,'Archive entry count');
  const changed=[];
  for(const [name,b] of files){
    assert(maps.has(name),'Missing entry');
    if(!b.equals(maps.get(name)))changed.push(name);
  }
  assert.deepEqual(changed.sort(),[diffuse,gloss],'Unexpected map selection');
  return {diffuse:surface(files.get(diffuse),maps.get(diffuse),8,geometry),
    gloss_map:surface(files.get(gloss),maps.get(gloss),16,geometry)};
}
function audit(){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  const {bytes,sha}=baseline(),files=unpack(bytes);
  const {maps,report}=fitCoat(new Map(files)),mesh=geometry();
  assert.equal(digest(bytes),sha,'Modified baseline');
  const results=verify(files,maps,mesh);
  for(const [key,name] of [[diffuse,'diffuse'],[gloss,'gloss_map']]){
    assert.equal(report[name].source,digest(files.get(key)));
    assert.equal(report[name].study,digest(maps.get(key)));
    assert.deepEqual(report[name].blocks,results[name].blocks);
  }
  // Every fault uses a private copy of one proposed surface in memory.
  let rejected=0;
  function reject(key,damage,reason){
    const bad=new Map(maps),b=Buffer.from(maps.get(key));bad.set(key,b);damage(b);
    assert.throws(()=>verify(files,bad,mesh),reason);
    rejected++;
  }
  const chestIndex=128+((132>>2)*256+(40>>2))*8;
  reject(prefix+'normal.dds',b=>b[132]^=1,/Unexpected map selection/);
  reject(diffuse,b=>b[16]^=1,/DDS header/);
  reject(diffuse,b=>{b.fill(0,chestIndex,chestIndex+4);b[chestIndex+4]=255},/DXT1 cutout/);
  reject(gloss,b=>b[128]^=1,/DXT5 alpha/);
  reject(diffuse,b=>b[b.length-1]^=1,/mip tail/);
  reject(gloss,b=>b[128+(10*256+225)*16+8]^=1,/non-body bilinear/);
  reject(gloss,b=>b[128+(256**2+128**2+64**2+6*32)*16+8]^=1,/non-body wide3/);
  reject(diffuse,b=>files.get(diffuse).copy(b,chestIndex,chestIndex,chestIndex+8),/Breast facing colour/);
  reject(gloss,b=>{
    for(const [u,v] of probes){
      const at=128+((v>>2)*256+((u+240)>>2))*16;
      files.get(gloss).copy(b,at,at,at+16);
    }
  },/Unchanged chest/);
  const foldIndex=128+((60>>2)*256+((86+240)>>2))*8;
  reject(diffuse,b=>files.get(diffuse).copy(b,foldIndex,foldIndex,foldIndex+8),/Collar colour/);
  assert.equal(digest(bytes),sha);
  return {revision,protectedPartsByLod:mesh.counts,hemPercent:mesh.hemPercent,mirroredChestHits:probes.length*2*2*4,
    mirroredCollarHits:collarProbes.length*2*2*4,stockChecks:stockProbes.length*2*2,rejected,...results};
}
module.exports={audit};
if(require.main===module)console.log(audit());
