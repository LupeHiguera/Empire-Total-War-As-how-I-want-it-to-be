'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),zlib=require('node:zlib');
const {home,plans,readSource,timing,page,assets,geometry,material}=require('./build.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const {sources,output}=require('../command/baldric.cjs');
const {texture}=require('../wardrobe.cjs');
const {samples}=require('../livery/fit-audit.cjs');
const {game}=require('../../company/local.cjs');
function raw(text,Type){
  const bytes=zlib.inflateSync(Buffer.from(text,'base64'),{maxOutputLength:16*1024*1024});
  return new Type(bytes.buffer,bytes.byteOffset,bytes.length/Type.BYTES_PER_ELEMENT);
}
function check(){
  const read=f=>fs.readFileSync(path.join(home,f),'utf8');
  const report=JSON.parse(read('report.json')),html=read('index.html');
  const {files,revision,pack}=readSource();
  assert.equal(report.revision,revision);assert.equal(report.pack,pack);
  assert.equal(report.page,digest(html));
  assert(html.includes("connect-src 'none'"));
  assert(!/\bfetch\s*\(|XMLHttpRequest|<img\b|https?:\/\/|<script [^>]*src=|<iframe|\.variant_weighted_mesh|\.dds\b|\.anim\b/.test(html));
  const start='<script>const source=',a=html.indexOf(start),b=html.indexOf(';\n',a);
  assert(a>=0&&b>a);
  const data=JSON.parse(html.slice(a+start.length,b));
  assert.equal(data.revision,revision);
  assert.equal(digest(page(data)),report.page,'Out-of-date page scripts');
  const source=sources(game),seq=samples(source.rig,1,true),clips=timing();
  assert.deepEqual(report.motions,clips);
  function inspectMesh(mesh){
    const v=raw(mesh.points,Float32Array),t=raw(mesh.triangles,Uint16Array);
    assert(v.length===mesh.vertices*23&&v.every(Number.isFinite));
    assert.equal(t.length,mesh.base+mesh.trim);assert(t.every(i=>i<mesh.vertices));
    for(let i=0;i<v.length;i+=23){
      for(const o of [3,11])assert(Number.isInteger(v[i+o])&&v[i+o]>=0&&v[i+o]<41);
      assert(v[i+7]>0&&v[i+7]<=1);
    }
  }
  function inspectMaps(maps){
    for(const k of ['base','surface']){
      const map=raw(maps[k],Uint8Array);
      assert.equal(map.length,maps.w*maps.h*4);
      assert(map.includes(255)&&map.includes(0));
    }
  }
  let frames=0,triangles=0;
  for(const role of Object.keys(plans)){
    const actor=data.roles[role],proof=report.roles[role],src=assets(files,role,source);
    assert.deepEqual(proof.selected,src.selected);
    assert.equal(proof.head,src.head);assert.equal(proof.native,src.native);
    assert.equal(proof.mesh,digest(files.get(output(role,1))));
    assert.deepEqual(proof.textures,['diffuse','normal','gloss_map'].map(t=>digest(files.get(texture(role,t)))));
    const baked=material(src.parts,k=>files.get(texture(role,k))),expected=geometry(src.parts);
    for(const field of ['points','triangles'])assert(expected[field]===actor[field],role+' surface buffer differs');
    for(const field of ['base','surface'])assert(baked.maps[field]===actor.maps[field],role+' material buffer differs');
    inspectMesh(actor);inspectMaps(actor.maps);
    assert(actor.trim>0&&actor.trim===proof.beltTriangles*3);
    triangles+=actor.trim/3;
    assert.deepEqual(actor.clips.map(c=>c.id),plans[role]);
    for(const c of actor.clips){
      const poses=raw(c.data,Float32Array),rows=seq[role].filter(item=>item.id.startsWith(c.id+'#'));
      assert.equal(c.count,clips[c.id].frames);assert.equal(rows.length,c.count);
      assert.equal(poses.length,c.count*41*16);frames+=rows.length;
      for(const [i,{rig}] of rows.entries()){
        const [x,,z]=rig[0].o;
        for(const [id,bone] of rig.entries()){
          const at=(i*41+id)*16;
          const expected=bone.axes.flatMap(([a,b,c])=>[-a,b,c,0]).concat(x-bone.o[0],bone.o[1],bone.o[2]-z,1);
          for(let j=0;j<16;j++)assert(Math.abs(poses[at+j]-expected[j])<.00001);
        }
      }
    }
  }
  inspectMesh(data.equipment.sword);inspectMesh(data.equipment.staff);inspectMaps(data.equipment.maps);
  console.log('Verified '+revision+', both native heads, '+triangles+' belt triangles and '+frames+' complete 41-bone poses.');
}
if(require.main===module)check();
module.exports={check};
