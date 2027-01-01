'use strict';
// The optional 3D comparison uses the user's existing, verified exhibition
// dressing. Only the new A and D motions drive it. Nothing leaves local/.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const zlib=require('node:zlib');
const {digest,unpack}=require('../../../coordination/variant.cjs');
const {pose}=require('../../showcase/rig.cjs');
const {motionKey,home}=require('../build.cjs');
const {add,sub,scale,len,dot,cross,rotate}=require('../motion.cjs');
const {at}=require('./measure.cjs');
const {face,transforms,skin}=require('./coat.cjs');
const root=path.resolve(home,'../showcase/grenadier-motion');

// Use the alternate material only on the torso. Even untouched
// neighbours in a texture atlas can bleed together in coarse mip levels.
function torso(actor,proof){
  const {catalog}=require('../../animation/audit.cjs');
  const {parse}=require('../../showcase/native-dress.cjs');
  const model=require('../../showcase/wardrobe.cjs').mesh('gren',1).replaceAll('/','\\');
  const {game}=require('../../company/local.cjs');
  const handles=[];
  try{
    const records=catalog(require('../../../build.cjs'),game,['models'],handles,k=>k===model);
    assert.equal(records.length,1);
    const raw=records[0].read();
    assert.equal(digest(raw),proof.model);
    // Read the stored indices directly. Importing the gallery builder
    // would also require its optional native canvas renderer here.
    const {parts}=parse(raw);
    const names=['Euro_Grenadiers_arms01','Euro_Grenadiers_hat01','Euro_Grenadiers_crossbelt01',
      'Euro_Grenadiers_body01','Euro_Grenadiers_legs01','Euro_Expat_Infantry_hands_New',
      'Euro_Grenadiers_cuffs01','Head03'];
    assert.deepEqual(proof.selected.map(r=>r.name),names);
    assert.deepEqual([...parts.keys()].filter(k=>names.includes(k)),names);
    const index=zlib.inflateSync(Buffer.from(actor.triangles,'base64'),{maxOutputLength:65536});
    let first=0,start=0,body;
    for(const part of proof.selected){
      const {nv,ni,indices,body:source}=parts.get(part.name);
      assert.equal(digest(source),part.digest);
      for(let j=0;j<ni;j++)assert.equal(index.readUInt16LE((j+first)*2),indices.readUInt32LE(j*4)+start);
      if(part.name==='Euro_Grenadiers_body01')body={first,count:ni};
      first+=ni;start+=nv;
    }
    assert.deepEqual([first,start,index.length],[actor.base,actor.vertices,actor.base*2]);
    assert.deepEqual(body,{first:1740,count:1386});
    return body;
  }finally{for(const fd of handles)fs.closeSync(fd);}
}

function dressing(revision){
  const read=(name,max)=>{
    const f=path.join(root,name),s=fs.lstatSync(f);
    assert(s.isFile()&&s.nlink===1&&s.size<=max&&fs.realpathSync(f)===f);
    return fs.readFileSync(f,'utf8');
  };
  const proof=JSON.parse(read('report.json',32000)),html=read('index.html',5000000);
  assert.equal(proof.revision,revision);
  assert.equal(proof.page,digest(html));
  assert.equal(proof.defaultCoat,'A');
  assert.equal(proof.studyInPack,false);
  assert.equal(proof.studyTextures[1],proof.textures[1]);
  assert.deepEqual(proof.protectedBlocks,{diffuse:23942,normal:23942,gloss_map:23942});
  assert.deepEqual(proof.gear.slice(0,2),['euro_musket01','gen_plug_bayonet01']);
  for(const name of ['Euro_Grenadiers_body01','Euro_Grenadiers_hat01','Head03'])
    assert(proof.selected.some(p=>p.name===name));
  const start='const source=',i=html.indexOf(start),j=html.indexOf('const lit=',i);
  assert(i>=0&&j>i);
  const data=JSON.parse(html.slice(i+start.length,j).trim().slice(0,-1));
  assert.equal(data.revision,revision);
  // Keep just the five display resources. The throw, grenade, hand socket
  // and source playback data belong to a different study.
  const {actor,cloth,kit,coats,musket}=data;
  const stamp=digest(JSON.stringify([actor,cloth,kit,coats,musket]));
  assert.equal(stamp,'41f172d793b4daf1d0b74c4b35721d43129c61a0f9accb33d7659e6ffd351413','Review new grenadier dressing');
  return {actor,cloth,kit,coats,musket,stamp,torso:torso(actor,proof)};
}

// Independently locate strict crossings of an edge and the interior of
// the other face. Draw a real crossing near the middle of the cluster.
// A near miss, tangency or coplanar overlap alone cannot place a ring.
function pierce(a,b,t){
  if(t.sq<1e-26)return;
  const u=dot(sub(a,t.v[0]),t.u),v=dot(sub(b,t.v[0]),t.u);
  if(u*v>=0)return;
  const p=add(a,scale(sub(b,a),u/(u-v)));
  for(let j=0;j<3;j++){
    const x=t.v[j],y=t.v[(j+1)%3];
    if(dot(cross(sub(y,x),sub(p,x)),t.u)<=t.sq*1e-12)return;
  }
  return p;
}
function triangles(v,ix){
  const list=[];
  for(let i=0;i<ix.length;i+=3)list.push(face(v[ix[i]],v[ix[i+1]],v[ix[i+2]]));
  return list;
}
function marker(motion,coat,gun){
  const map=transforms(motion);
  const cloth=triangles(coat.verts.map(v=>skin(v,map)),coat.ix);
  const points=[];
  for(const a of cloth)for(const b of gun){
    if(a.max[0]<b.min[0]||a.min[0]>b.max[0]||a.max[1]<b.min[1]||
      a.min[1]>b.max[1]||a.max[2]<b.min[2]||a.min[2]>b.max[2])continue;
    for(const [edge,t] of [[a,b],[b,a]])for(let i=0;i<3;i++){
      const p=pierce(edge.v[i],edge.v[(i+1)%3],t);
      if(p)points.push(p);
    }
  }
  if(!points.length)return null;
  const center=scale(points.reduce(add),1/points.length);
  const best=points.reduce((a,b)=>len(sub(a,center))<len(sub(b,center))?a:b);
  const [x,y,z]=add(rotate(motion.q[1],best),motion.p[1]);
  return [-x,y,z].map(v=>+v.toFixed(6)||0);
}

function bake(take,times,check){
  const frames=times.length,matrices=new Float32Array(frames*41*16);
  assert(frames>=41&&frames<=801&&times[0]===0&&times.at(-1)===2000);
  assert(times.every((v,i)=>Number.isInteger(v)&&(!i||v>times[i-1])));
  const bytes=unpack(take.pack).get(motionKey);
  assert.equal(digest(bytes),take.receipt.motion);
  for(let i=0;i<frames;i++){
    const ms=times[i],motion=at(take.clip,ms);
    const axes=ms%50===0?pose(bytes,ms/50):null;
    for(let bone=0;bone<41;bone++){
      const offset=(i*41+bone)*16,orientation=motion.q[bone];
      const vectors=[[1,0,0],[0,1,0],[0,0,1]].map(v=>rotate(orientation,v));
      vectors.push(motion.p[bone]);
      for(const [n,[x,y,z]] of vectors.entries()){
        matrices.set([-x,y,z,Number(n===3)],offset+4*n);
        if(axes){
          const origin=axes[bone],expected=n===3?origin.o:origin.axes[n];
          assert(len(sub(expected,[x,y,z]))<.00001,'Joint transform disagrees with the studio solver');
        }
      }
    }
    check(motion,i);
  }
  assert(matrices.every(Number.isFinite));
  const raw=Buffer.from(matrices.buffer);
  const poses=zlib.deflateSync(raw,{level:3}).toString('base64');
  assert(zlib.inflateSync(Buffer.from(poses,'base64')).equals(raw));
  return {poses,hash:take.receipt.motion};
}
function track(take,body,coats,series,first){
  const markers=[],g=coats.gear[0],gun=triangles(g.verts,g.ix);
  const data=bake(take,Array.from({length:401},(_,i)=>i*5),(motion,i)=>{
    for(const [bone,j] of [[0,0],[8,3],[19,11],[26,15],[30,17]]){
      assert.deepEqual(motion.p[bone].map(n=>Math.round(n*10000)||0),body[i*2][j]);
    }
    const p=marker(motion,coats.gren.groups[0],gun);
    const bits=first?series[2*i].masks:series[2*i].fixedMasks;
    assert.equal(Boolean(p),Boolean(bits[0]&1),'Review surface crossing at '+(5*i)+' ms');
    markers.push(p);
  });
  return {poses:data.poses,markers,hash:data.hash};
}
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
function renderer(){
  const shared=read('../../showcase/motion/view.js');
  const i=shared.indexOf('const lit='),j=shared.indexOf('function visible()');
  assert(i>=0&&j>i&&shared.slice(i,j).includes('function makeShadow()'));
  return shared.slice(i,j)+'\n'+read('render.js');
}
function page(source){
  const html=read('studio.html').replace('/*SHADERS*/',renderer)
    .replace('/*DATA*/',()=>JSON.stringify(source).replaceAll('<','\\u003c')).replace('/*VIEW*/',()=>read('studio.js'));
  assert(!/\/\*(SHADERS|DATA|VIEW)\*\/|https?:\/\/|<script[^>]+src=|<iframe|<video|<audio|\.variant_weighted_mesh|\.dds\b|\.anim\b/.test(html));
  return Buffer.from(html);
}
function prepare(takes,gear,report){
  if(!report.showcase||!fs.existsSync(path.join(root,'report.json')))return null;
  const {revision}=report.showcase;
  const costume=dressing(revision);
  const a=track(takes[0],report.a.body,gear.coats,report.guard.series,true);
  const d=track(takes[3],report.guard.body,gear.coats,report.guard.series,false);
  assert(a.markers[0]&&a.markers[50]&&!a.markers[146]&&a.markers[400]);
  assert.equal(a.markers.filter(Boolean).length,194);
  assert(d.markers.every(v=>v===null));
  const html=page({revision,...costume,a,d});
  const summary={revision,stamp:costume.stamp,frames:401,interval:5,shown:[a.hash,d.hash],
    crossings:[a,d].map(v=>v.markers.filter(Boolean).length),html:digest(html)};
  return {summary,html};
}
module.exports={prepare,page,pierce,track,bake,renderer,dressing,root};
