'use strict';
// Analytic fixtures first, then all four mesh levels in the installed files.
const assert=require('node:assert/strict'),os=require('node:os');
const {section,walk,reader,verifyLoop,measure,survey}=require('./stockings.cjs');
try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}

const point=(x,y,z,u,v)=>[x,y,z,u/1024,v/1024];
const triangle=[point(-1,0,0,0,0),point(-1,1,0,0,0),point(-1,1,2,8,8)];
const hit=section(triangle,.5);
assert.equal(hit.side,'Left');
assert.equal(hit.length,1);
assert.equal(section(triangle,-.1),null);
assert.equal(section(triangle,0),null);
assert.equal(section(triangle,1).length,2);
assert.equal(section(triangle.map(([x,...q])=>[-x,...q]),.5).side,'Right');
assert.throws(()=>section([triangle[0],triangle[1],point(3,1,2,8,8)],.5),/both legs/);

const corners=[[1,0,0],[1,0,1],[2,0,1],[2,0,0]];
const loop=corners.map((a,k)=>({a,b:corners[(k+1)%4]}));
verifyLoop([loop[2],loop[0],loop[3],{a:loop[1].b,b:loop[1].a}]);
assert.throws(()=>verifyLoop(loop.slice(0,-1)),/Open leg loop/);
assert.throws(()=>verifyLoop([...loop,loop[1]]),/branching/);
const second=loop.map(({a,b})=>({a:[a[0]+5,0,a[2]],b:[b[0]+5,0,b[2]]}));
assert.throws(()=>verifyLoop([...loop,...second]),/Multiple loops/);

function pieces(s){
  const out=[];
  walk(s,(x,y,d)=>out.push([x,y,d]));
  return out;
}
assert.deepEqual(pieces(hit),[0,1,2,3].map(n=>[n,n,.25]));
assert.deepEqual(pieces(section([triangle[0],triangle[2],triangle[1]],.5)),pieces(hit).reverse());
const one={a:point(-1,1,0,3.5,7),b:point(-1,1,.4,5.5,7),length:.4};
assert.deepEqual(pieces(one),[[3,7,.1],[4,7,.2],[5,7,.1]]);
assert.throws(()=>pieces({...one,b:point(-1,1,.4,1025,7)}),/atlas/);
const read=x=>[x===4?255:0,11,85];
assert.deepEqual(measure([one],Array(4).fill(read)).battle,[128,11,85]);
assert.throws(()=>measure([one],[read,read,read,()=>[0,11,85]]),/Study altered/);
assert.throws(()=>measure([one],[read,()=>[0,11,85],read,read]),/DME cloth/);
assert.throws(()=>measure([],Array(4).fill(read)),/circumference/);

function fixture(fmt,a,b){
  const stride=fmt==='DXT1'?8:16;
  const d=Buffer.alloc(128+stride*256*256);
  d.write('DDS ');d.writeUInt32LE(1024,12);d.writeUInt32LE(1024,16);d.write(fmt,84);
  const at=128+257*stride+stride-8;
  d.writeUInt16LE(a,at);d.writeUInt16LE(b,at+2);d.writeUInt32LE(0xe4000000,at+4);
  return d;
}
const bc1=fixture('DXT1',0xf800,0x001f);
const row=im=>[4,5,6,7].map(x=>reader(im)(x,7));
const sequence=[[255,0,0],[0,0,255],[170,0,85],[85,0,170]];
assert.deepEqual(row(bc1),sequence);
const bc3=fixture('DXT5',0x001f,0xf800);
bc3.fill(0xff,128+257*16,128+257*16+8);
assert.deepEqual(row(bc3),[sequence[1],sequence[0],sequence[3],sequence[2]]);
const punch=reader(fixture('DXT1',0,65535));
assert.deepEqual(punch(6,7),[128,128,128]);
assert.throws(()=>punch(7,7),/Transparent/);
assert.throws(()=>reader(fixture('DXT3',0,0)),/compression/);
assert.throws(()=>reader(bc1.subarray(0,-1)),/Incomplete/);

const rows=survey();
const expected=new Set();
for(let lod=1;lod<=4;lod++)for(const variant of [1,2])for(const side of ['Left','Right'])
  for(const percent of [25,40,55,70])expected.add([lod,variant,side,percent].join('/'));
for(const {lod,variant,side,percent,battle,study,cloth,pieces} of rows){
  assert(expected.delete([lod,variant,side,percent].join('/')));
  assert(pieces>100);
  assert.deepEqual(battle,study);
  assert.deepEqual(battle,cloth);
}
assert.equal(expected.size,0);
const range=(filter,layer)=>{
  const values=rows.filter(filter).map(r=>r[layer][0]-r[layer][2]);
  return [Math.min(...values),Math.max(...values)];
};
assert.deepEqual(range(r=>r.variant===1,'native'),[-1,0]);
assert.deepEqual(range(r=>r.variant===2,'native'),[23,26]);
assert.deepEqual(range(()=>true,'battle'),[63,75]);
const sample=rows.filter(r=>r.lod===1&&r.side==='Left'&&r.percent===55).sort((a,b)=>a.variant-b.variant);
assert.deepEqual(sample.map(r=>r.battle),[[156,124,82],[156,125,82]]);
console.log(rows.length+' lower-leg sections across two variants, both sides and four mesh levels. '+
  'DME cloth, A and B match across '+rows.reduce((sum,r)=>sum+r.pieces,0)+' sampled intervals.');
console.log('The mean red channel exceeds blue by 63 to 75 on a 0 to 255 scale. Unlit texture only. Grenadier issue unverified.');
