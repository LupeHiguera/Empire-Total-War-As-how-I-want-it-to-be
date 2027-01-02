'use strict';
// Validate the pristine artist template. This check never writes files.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {stock,hash,area,size}=require('./atlas.cjs');
const {plan,out}=require('./build.cjs');
const {psd,png}=require('./format.cjs');
const {evidence,header}=require('./evidence.cjs');
const read=name=>fs.readFileSync(path.join(out,name));
const sources=evidence(process.argv[2]);
assert.deepEqual(header(read('Stock-Heads.psd')),{width:size,height:size,mode:'RGB',channels:4,depth:8});
const lods=stock(process.argv[2]),project=plan(process.argv[2]),layers=project.layers;
assert.equal(layers.length,15);
assert(read('Stock-Heads.psd').equals(psd(layers,project.merged)));
assert(read('UV-guide.png').equals(png(project.merged)));
const manifest=JSON.parse(read('manifest.json'));
for(const [name,sum] of Object.entries(manifest.sha256))assert.equal(hash(read(name)),sum);
const mask=i=>layers[i].alpha;
const pixel=([u,v])=>Math.floor(v)*size+Math.floor(u);
const covered=Array.from({length:4},()=>Buffer.alloc(area));
const side=([a,b],[c,d],x,y)=>(c-a)*(y-b)-(d-b)*(x-a);
let samples=0,protectedEyes=0;
for(const [lod,heads] of lods.entries()){
  for(const group of heads)for(const tri of group){
    const [a,b,c]=tri;
    // The wire must touch every vertex and edge midpoint on each original shape.
    for(let i=0;i<3;i++){
      const p=tri[i],q=tri[(i+1)%3];
      for(const xy of [p,p.map((n,k)=>(n+q[k])/2)]){
        assert(mask(12-lod)[pixel(xy)]>0,'Missing wire at an original UV coordinate');
        samples++;
      }
    }
    const eye=lod!==3&&tri.every(([x,y])=>x>910&&x<979&&y%192>134&&y%192<178);
    const us=tri.map(v=>v[0]),vs=tri.map(v=>v[1]);
    // Independent winding tests at each texel centre, including mirrored UVs.
    if(side(a,b,c[0],c[1])===0)continue;
    for(let y=Math.floor(Math.min(...vs));y<Math.ceil(Math.max(...vs));y++)
      for(let x=Math.floor(Math.min(...us));x<Math.ceil(Math.max(...us));x++){
        const i=y*size+x;
        const p=side(a,b,x+.5,y+.5),q=side(b,c,x+.5,y+.5),r=side(c,a,x+.5,y+.5);
        if(Math.min(p,q,r)<0&&Math.max(p,q,r)>0)continue;
        covered[lod][i]=1;
        if(eye){assert(mask(14)[i]);protectedEyes++}
      }
  }
}
assert.equal(samples,17136);assert(protectedEyes>0);
const counts=[0,0,0,0];
for(let head=0;head<4;head++){
  const safe=mask(1+head);
  assert.equal(mask(5+head),0);
  assert(read('Select-0'+(head+1)+'.png').equals(png([255,255,255,safe])));
  for(let i=0;i<area;i++){
    if(!safe[i])continue;
    assert.equal(safe[i],255);
    const x=i%size,y=Math.floor(i/size);
    assert(x>=704&&Math.floor(y/192)===head);
    assert(!mask(13)[i]&&!mask(14)[i]&&covered.every(m=>m[i]),'Unsafe texel');
    if(!(x%4)&&!(y%4))counts[head]+=16;
    assert(safe[i-x%4-(y%4)*size]);
  }
}
assert.deepEqual(counts,project.counts);
console.log(samples,'UV samples, four eye guards and',counts.reduce((a,b)=>a+b),'whole-block paint texels passed.');
console.log(sources.documents.length,'non-face CS2 document headers and',sources.maps.length,'stock DDS headers passed.');
