'use strict';
// Optional lighting study in the fitted viewer. One scalar per vertex.
// It never repaints an atlas, changes a face or writes a game material.
const assert=require('node:assert/strict'),zlib=require('node:zlib');
const api=require('../../../build.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const {catalog}=require('../../animation/audit.cjs');
const {pose}=require('../../showcase/rig.cjs');

function legSet(points,triangles,count){
  const leg=new Set(),near=new Set([8,9,11,12,15,18]);
  for(let i=0;i<count;i++)if(near.has(points[23*i+3])||near.has(points[23*i+11]))leg.add(i);
  assert.equal(leg.size,330);
  assert.equal(triangles.length%3,0);
  assert(triangles.every(i=>i<count));
  let last;
  do{
    last=leg.size;
    for(let i=0;i<triangles.length;i+=3){
      const [a,b,c]=triangles.subarray(i,i+3);
      if(leg.has(a)||leg.has(b)||leg.has(c))leg.add(a).add(b).add(c);
    }
  }while(last!==leg.size);
  // The inspector's stamped grenadier has the first leg part in this
  // contiguous range. Nothing from another part can share a triangle.
  assert.deepEqual([leg.size,Math.min(...leg),Math.max(...leg)],[456,836,1291]);
  let faces=0;
  for(let i=0;i<triangles.length;i+=3){
    const n=triangles.subarray(i,i+3).filter(j=>leg.has(j)).length;
    assert(n===0||n===3);
    if(n)faces++;
  }
  assert.equal(faces,700);
  return leg;
}
function mask(actor,root,handles){
  const [rig]=catalog(api,root,['anim'],handles,s=>s==='animations\\reference\\tpose.anim');
  const bytes=rig.read();
  assert.equal(digest(bytes),'0a22e92eaf3a6a49b3df79f29ae982e3a19e3598d4fd5a0a7f1b21b1c402dc29');
  const bind=pose(bytes);
  assert.deepEqual([actor.vertices,actor.base,actor.trim],[2274,9420,0]);
  const inflate=(value,Type,length)=>{
    const block=zlib.inflateSync(Buffer.from(value,'base64'),{maxOutputLength:Type.BYTES_PER_ELEMENT*length});
    assert.equal(block.length,Type.BYTES_PER_ELEMENT*length);
    return new Type(block.buffer,block.byteOffset,length);
  };
  const points=inflate(actor.points,Float32Array,actor.vertices*23);
  const triangles=inflate(actor.triangles,Uint16Array,actor.base);
  const leg=legSet(points,triangles,actor.vertices);
  const values=new Float32Array(actor.vertices).fill(-4);
  for(const i of leg){
    const v=points.subarray(i*23,i*23+23);
    function world(j){
      const id=v[j+3],bone=bind[id];
      assert([0,4,5,8,9,11,12,15,18].includes(id));
      const pos=bone.rotate(Array.from(v.subarray(j,j+3)));
      return bone.o.map((n,d)=>n+pos[d]);
    }
    const a=world(0),b=world(8),w=v[7];
    const [x,y,z]=a.map((n,d)=>n*w+b[d]*(1-w));
    const knee=bind[x>0?9:8].o,ankle=bind[x>0?12:11].o;
    const t=(y-ankle[1])/(knee[1]-ankle[1]);
    // A shallow forward slope approximately follows the knee strap.
    values[i]=t+.36*(z-(ankle[2]+t*(knee[2]-ankle[2])));
    assert(values[i]>-.17&&values[i]<1.93);
  }
  assert.equal(values.filter(t=>t===-4).length,1818);
  const raw=Buffer.from(values.buffer);
  return {height:zlib.deflateSync(raw).toString('base64'),sha:digest(raw),vertices:leg.size,faces:700};
}

function shade(source){
  function replace(phrase,addition){
    assert(source.includes(phrase)&&source.indexOf(phrase)===source.lastIndexOf(phrase),'Check the fitted shader layout');
    source=source.replace(phrase,()=>addition);
  }
  replace('layout(location=6)in vec3 bitangent;',[
    'layout(location=6)in vec3 bitangent;',
    'layout(location=7)in float stocking;',
    'out float bandHeight;'].join('\n'));
  replace('  uv=coords;','  uv=coords;\n  bandHeight=stocking;');
  replace('uniform bool highlight;','uniform bool highlight;\nuniform bool wool;\nin float bandHeight;');
  replace('  if(albedo.a<0.47)discard;',[
    '  if(albedo.a<0.47)discard;',
    '  if(wool && bandHeight > -.078 && bandHeight < .82){',
    '    float leg=smoothstep(-.078,-.054,bandHeight)*(1.-smoothstep(.785,.82,bandHeight));',
    '    float warm=smoothstep(.063,.14,albedo.r-albedo.b)*smoothstep(.17,.30,albedo.r);',
    '    float luma=dot(albedo.rgb,vec3(.2126,.7152,.0722));',
    '    vec3 fibre=vec3(1.,.97,.908)*(.183+luma*.985);',
    '    albedo.rgb=mix(albedo.rgb,fibre,warm*leg);',
    '  }'].join('\n'));
  return source;
}
module.exports={mask,shade,legSet};
