'use strict';
// Separate geometric proof. Build forbidden footprints with a triangle / box
// separating-axis test, independent of the painter's horizontal sweep.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os');
const api=require('../../../build.cjs');
const {game}=require('../../company/local.cjs');
const {catalog}=require('../../animation/audit.cjs');
const {wardrobe,texture,verifyFaces}=require('../wardrobe.cjs');
const {musicians}=require('./music.cjs');
const {garments}=require('./masks.cjs');
const {paint}=require('./blocks.cjs');
const {digest}=require('../../../coordination/variant.cjs');

function scan(b,visit){
  let i=8;
  const u=()=>{const v=b.readUInt32LE(i);i+=4;return v};
  const s=()=>{const len=b.readUInt16LE(i)*2;i+=2;const v=b.toString('utf16le',i,i+len);i+=len;return v};
  for(const width of [4,16])for(let n=u();n;n--){s();i+=width}
  const parts=Array.from({length:u()},()=>[s(),u(),u()]);
  for(const [name,nv,ni] of parts){
    const part=name.toLowerCase().match(/_(body|arms|cuffs|legs)\d+$/)?.[1];
    const flag=({body:1,arms:2,cuffs:4,legs:8})[part]||16;
    assert.equal(nv,u());
    const uv=Array.from({length:nv},()=>{
      const pair=[b.readFloatLE(i),b.readFloatLE(i+4)];
      const weights=b.readUInt32LE(i+32);i+=52+32*weights;return pair;
    });
    assert.equal(u(),ni);
    for(let j=0;j<ni;j+=3)visit([uv[u()],uv[u()],uv[u()]],flag);
  }
  assert.equal(u(),0);assert.equal(i,b.length);
}
function intersect(tri,usage,bit,w){
  const xs=tri.map(v=>v[0]*w),ys=tri.map(v=>v[1]*w);
  const axes=tri.map((_,j)=>{
    const a=ys[(j+1)%3]-ys[j],b=xs[j]-xs[(j+1)%3];
    const p=tri.map((_,i)=>a*xs[i]+b*ys[i]);
    const pad=.625*(Math.abs(a)+Math.abs(b));
    return [a,b,Math.min(...p)-pad,Math.max(...p)+pad];
  });
  const xmin=Math.floor(Math.min(...xs)-.125),xmax=Math.floor(Math.max(...xs)+.125);
  const ymin=Math.floor(Math.min(...ys)-.125),ymax=Math.floor(Math.max(...ys)+.125);
  for(let y=ymin;y<=ymax;y++)for(let x=xmin;x<=xmax;x++){
    const hit=axes.every(([a,b,min,max])=>{
      const c=a*(x+.5)+b*(y+.5);return min<=c&&c<=max;
    });
    if(hit)usage[(x&(w-1))+(y&(w-1))*w]|=bit;
  }
}
function inspect(meshes,before,after,role){
  assert.equal(meshes.length,4);
  const usage=Array.from({length:before.readUInt32LE(28)},(_,m)=>new Uint8Array(Math.max(1,256>>m)**2));
  let tris=0;
  for(const r of meshes)scan(r.read(),(tri,part)=>{
    tris++;
    for(const [m,level] of usage.entries())intersect(tri,level,part,Math.max(1,256>>m));
  });
  assert.equal(before.length,after.length);assert(before.subarray(0,128).equals(after.subarray(0,128)));
  let at=128,protectedBlocks=0,touched=0,guard=-1;
  for(const [m,level] of usage.entries())for(const bits of level){
    if(bits&16){protectedBlocks++;if(guard<0)guard=at}
    if(before.readBigUInt64LE(at)!==after.readBigUInt64LE(at)){
      assert([1,2,4,8].includes(bits)&&m<=5,'Blocked or shared texels in '+role+' mip '+m);
      const a=before.readUInt16LE(at),b=before.readUInt16LE(at+2),p=before.readUInt32LE(at+4);
      assert(a>b||!(p&(p>>>1)&0x55555555),'Lost alpha cutout');
      assert(after.readUInt16LE(at)>after.readUInt16LE(at+2),'New BC1 cutout');
      touched++;
    }
    at+=8;
  }
  assert.equal(at,after.length);
  return {tris,protectedBlocks,touched,guard};
}
function colour(b,x,y){
  const offset=128+8*((x>>2)+256*(y>>2)),idx=(x&3)+4*(y&3);
  const col=c=>[(c>>11)*255/31,((c>>5)&63)*255/63,(c&31)*255/31];
  const a=col(b.readUInt16LE(offset)),c=col(b.readUInt16LE(offset+2));
  const t=[0,1,1/3,2/3][b.readUInt32LE(offset+4)>>(idx*2)&3];
  return Buffer.from(a.map((v,j)=>Math.round(v*(1-t)+c[j]*t))).toString('hex');
}
function check(){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  const {maps:base,inputs}=wardrobe({livery:false});
  const hashes=new Map([...base].map(([k,b])=>[k,digest(b)]));
  const {maps,report}=musicians(base,game);
  assert.deepEqual([...maps.keys()],[...base.keys()]);
  for(const [key,b] of base){
    assert.equal(digest(b),hashes.get(key));
    if(!report.some(e=>e.key===key))assert.equal(maps.get(key),b);
  }
  const examples={fife:[[196,216,'d6a23f'],[31,250,'194173'],[557,206,'194379'],[80,870,'193963']],
    drum:[[560,90,'c39437'],[560,94,'f7efce'],[560,98,'162845'],[80,870,'192e4d']]};
  const handles=[];
  try{
    const models=catalog(api,game,['models'],handles,k=>/unitmodels\\euro_musician[12]_lod[1-4]\.variant_weighted_mesh$/.test(k));
    for(const [i,{role,key,changed}] of report.entries()){
      const group=models.filter(e=>e.key.includes('musician'+(i+1))),before=base.get(key),after=maps.get(key);
      const {tris,protectedBlocks,touched,guard}=inspect(group,before,after,role);
      assert.equal(touched,changed.reduce((a,b)=>a+b));
      assert(guard>=128&&touched>10000&&protectedBlocks>10000);
      verifyFaces(inputs[key],after);
      for(const [x,y,c] of examples[role])assert.equal(colour(after,x,y),c);
      if(role==='drum')for(let y=856;y<960;y+=4){
        const src=128+8*(y/4*256+64);
        assert(before.subarray(src,src+512).equals(after.subarray(src,src+512)),'Boot variant recoloured');
      }
      const tampered=Buffer.from(after);tampered[guard]^=1;
      assert.throws(()=>inspect(group,before,tampered,role),/Blocked or shared/);
      console.log(role,tris,'triangles,',protectedBlocks,'reserved blocks,',touched,'edited blocks.',digest(after));
    }
  }finally{handles.forEach(fd=>fs.closeSync(fd))}
  const source=base.get(texture('captain','diffuse')),mask=garments(game,'euro_officer1').arms;
  assert.equal(source.toString('ascii',84,88),'DXT5');
  assert(paint(source,mask,()=>null).equals(source));
  const test=paint(source,mask,()=>[191,142,42]);
  assert(!test.equals(source));
  for(let i=128;i<test.length;i+=16)assert.equal(test.readBigUInt64LE(i),source.readBigUInt64LE(i));
  console.log('Two BC1 overlays verified, all BC3 test alpha blocks intact.');
}
if(require.main===module)check();
module.exports={check};
