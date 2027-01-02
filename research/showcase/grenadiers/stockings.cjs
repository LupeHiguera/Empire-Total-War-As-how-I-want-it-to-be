'use strict';
// The stocking survey uses only leg parts. The hem study reuses the
// same T-pose reader for torsos. No texture or pack is written.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {catalog}=require('../../animation/audit.cjs');
const {game}=require('../../company/local.cjs');
const {wardrobe,mesh,texture}=require('../wardrobe.cjs');
const {inspectMesh}=require('../identity/audit.cjs');
const {pose}=require('../rig.cjs');
const {fitCoat}=require('./coat.cjs');
const api=require('../../../build.cjs');

function geometry(component='legs'){
  assert(['legs','body'].includes(component));
  const prefix='euro_grenadiers_'+component;
  const tpose='animations\\reference\\tpose.anim',handles=[];
  const names=[1,2,3,4].map(n=>mesh('gren',n).replaceAll('/','\\'));
  try{
    const rows=catalog(api,game,['anim','models'],handles,key=>key===tpose||names.includes(key));
    const read=(pack,key)=>{
      const matches=rows.filter(e=>e.pack===pack&&e.key===key);
      assert.equal(matches.length,1,'Expected one '+key);
      return matches[0].read();
    };
    const bones=pose(read('anim',tpose));
    const levels=names.map(key=>inspectMesh(read('models',key)).parts.filter(p=>p.name.toLowerCase().includes(component)));
    for(const parts of levels){
      assert.deepEqual(parts.map(p=>p.name.toLowerCase()).sort(),[prefix+'01',prefix+'02']);
    }
    return {bones,levels};
  }finally{handles.forEach(fd=>fs.closeSync(fd));}
}
function points(part,bones){
  let i=0;
  const b=part.vertices;
  const out=part.uv.map(uv=>{
    const p=[0,0,0,...uv],count=b.readUInt32LE(i+32);
    i+=36;
    for(let j=0;j<count;j++){
      const bone=bones[b.readUInt32LE(i)],w=b.readFloatLE(i+28);
      const q=bone.rotate([4,8,12].map(d=>b.readFloatLE(i+d)));
      for(let k=0;k<3;k++)p[k]+=(bone.o[k]+q[k])*w;
      i+=32;
    }
    i+=16;
    return p;
  });
  assert.equal(i,b.length);
  return out;
}

// A half-open plane test counts each shared edge once. Interpolate UVs
// through the same triangle as the contact point on the mesh.
const lerp=(a,b,t)=>a.map((x,k)=>x+(b[k]-x)*t);
function section(triangle,y){
  const hits=[];
  triangle.forEach((p,i)=>{
    const q=triangle[(i+1)%3];
    if((p[1]<y)!==(q[1]<y))hits.push(lerp(p,q,(y-p[1])/(q[1]-p[1])));
  });
  if(!hits.length)return null;
  assert.equal(hits.length,2);
  const [a,b]=hits,length=Math.hypot(a[0]-b[0],a[2]-b[2]);
  if(length<1e-10)return null;
  assert(a[0]*b[0]>0,'Section crosses both legs');
  return {a,b,length,side:a[0]<0?'Left':'Right'};
}

// Split where a nearest-texel lookup changes. A short triangle contributes
// only its share of the physical circumference, regardless of UV scale.
function walk({a,b,length},visit){
  const marks=[0,1];
  for(const k of [3,4]){
    const x=a[k]*1024,y=b[k]*1024;
    assert(x>=0&&y>=0&&x<=1024&&y<=1024,'Outside atlas');
    for(let i=Math.floor(Math.min(x,y))+1;i<Math.max(x,y);i++)marks.push((i-x)/(y-x));
  }
  marks.sort((x,y)=>x-y);
  for(let i=1;i<marks.length;i++){
    const low=marks[i-1],high=marks[i];if(high-low<1e-12)continue;
    const p=lerp(a,b,(low+high)/2);
    const x=Math.floor(1024*p[3]),y=Math.floor(1024*p[4]);
    assert(x>=0&&y>=0&&x<1024&&y<1024,'Outside image');
    visit(x,y,(high-low)*length);
  }
}

// Read the top-level RGB channels before lighting. DXT5 stores a separate
// eight-byte alpha stream, but always uses four colours in its colour block.
function reader(buf){
  assert.equal(buf.toString('ascii',0,4),'DDS ');
  assert.deepEqual([buf.readUInt32LE(12),buf.readUInt32LE(16)],[1024,1024]);
  const format=buf.toString('ascii',84,88),bc1=format==='DXT1';
  assert(bc1||format==='DXT5','Unexpected compression');
  const stride=bc1?8:16;
  assert(buf.length>=128+stride*256*256,'Incomplete top image');
  return (x,y)=>{
    const at=128+stride*((y>>2)*256+(x>>2))+stride-8;
    const a=buf.readUInt16LE(at),b=buf.readUInt16LE(at+2);
    const index=(buf.readUInt32LE(at+4)>>>(((y&3)*4+(x&3))*2))&3;
    assert(!bc1||a>b||index!==3,'Transparent sample');
    const rgb=n=>[(n>>11)*255/31,((n>>5)&63)*255/63,(n&31)*255/31];
    const ratio=index<2?index:(bc1&&a<=b)?0.5:(index-1)/3;
    return lerp(rgb(a),rgb(b),ratio).map(Math.round);
  };
}

// Adjacent triangles can have different UVs at a seam. Their positions
// still have to join into one closed loop on this side of the model.
function verifyLoop(segments){
  assert(segments.length>=3,'Incomplete leg loop');
  const close=(p,q)=>Math.hypot(p[0]-q[0],p[2]-q[2])<1e-7;
  const [{a:start,b:first},...rest]=segments;
  let end=first;
  while(rest.length){
    assert(!close(start,end),'Multiple loops');
    const matches=rest.filter(e=>close(e.a,end)||close(e.b,end));
    assert.equal(matches.length,1,'Missing or branching leg edge');
    const next=matches[0];
    rest.splice(rest.indexOf(next),1);
    end=close(end,next.a)?next.b:next.a;
  }
  assert(close(start,end),'Open leg loop');
}

function measure(segments,lookups){
  const sums=lookups.map(()=>[0,0,0]);
  let total=0,cover=0,pieces=0;
  for(const segment of segments){
    total+=segment.length;
    walk(segment,(x,y,d)=>{
      const [native,cloth,battle,study]=lookups.map(lookup=>lookup(x,y));
      assert.deepEqual(cloth,battle,'Unexpected difference from DME cloth');
      assert.deepEqual(battle,study,'Study altered a leg sample');
      [native,cloth,battle,study].forEach((rgb,j)=>{
        for(let k=0;k<3;k++)sums[j][k]+=d*rgb[k];
      });
      cover+=d;
      pieces++;
    });
  }
  assert(total>.15&&total<.70,'Expected one lower-leg circumference');
  assert(Math.abs(cover-total)<1e-8,'Unmeasured arc');
  const [native,cloth,battle,study]=sums.map(ch=>ch.map(n=>Math.round(n/total)));
  return {native,cloth,battle,study,pieces};
}

// Use the unlit texture for each separate mesh level. These are four
// geometric checks, not a simulation of mip selection by the game.
function survey(){
  const {bones,levels}=geometry(),key=texture('gren','diffuse');
  const {maps,inputs}=wardrobe({livery:false}),source=inputs[key];
  const lookups=[source.stock,source.dress,maps.get(key),fitCoat(maps).maps.get(key)].map(reader);
  const rows=[];
  for(const [lod,parts] of levels.entries())for(const part of parts){
    const pts=points(part,bones);
    for(const side of ['Left','Right']){
      const joint=name=>bones.find(b=>b.name===side+name).o[1];
      const ankle=joint('Foot'),knee=joint('Leg');
      assert(knee-ankle>.4&&knee-ankle<.6);
      for(const percent of [25,40,55,70]){
        const height=ankle+percent*(knee-ankle)/100;
        const segments=[];
        for(let i=0;i<part.ni;i+=3){
          const line=section(part.indices.slice(i,i+3).map(j=>pts[j]),height);
          if(line&&line.side===side)segments.push(line);
        }
        verifyLoop(segments);
        const variant=Number(part.name.slice(-1));
        rows.push({lod:lod+1,variant,side,percent,...measure(segments,lookups)});
      }
    }
  }
  return rows;
}

module.exports={section,walk,reader,verifyLoop,measure,survey,geometry,points};
if(require.main===module)console.log(JSON.stringify(survey(),null,2));
