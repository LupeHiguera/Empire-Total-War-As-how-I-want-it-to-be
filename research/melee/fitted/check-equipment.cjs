'use strict';
// Exercise the actual studio plate path. Test for edge crossings against all
// clothing and head meshes. Grip intersections with fingers are expected.
// This is a surface check, not a test of penetration depth or engine behavior.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {archive,lineup,resources}=require('../../showcase/studio.cjs');
const {mesh}=require('../../showcase/wardrobe.cjs');
const {render}=require('../../showcase/raster.cjs');
const {catalog}=require('../../animation/audit.cjs');
const api=require('../../../build.cjs'),{game}=require('../../company/local.cjs');
const {cursor}=require('./fit.cjs'),{layout}=require('./equipment.cjs'),{home}=require('./build.cjs');
const {createCanvas}=require('@napi-rs/canvas');
const {dot,cross}=require('../motion.cjs');
// Vertices include the material fields after XYZ. Test positions alone.
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
function intersects(l,r,[a,b,c]){
  const d=sub(r,l),e1=sub(b,a),e2=sub(c,a),q=cross(d,e2),det=dot(e1,q);
  if(Math.abs(det)<1e-12)return false;
  const offset=sub(l,a),u=dot(offset,q)/det;
  if(u<0||u>1)return false;
  const s=cross(offset,e1),v=dot(d,s)/det;
  if(v<0||u+v>1)return false;
  const t=dot(e2,s)/det;
  return t>0&&t<1;
}
const axes=[0,1,2];
function boxes(tris){
  return tris.map(t=>({
    min:axes.map(i=>Math.min(t[0][i],t[1][i],t[2][i])),
    max:axes.map(i=>Math.max(t[0][i],t[1][i],t[2][i])),t
  }));
}
function crossings(left,right){
  let hits=0;
  for(const a of left)for(const b of right){
    if(a.min[0]>b.max[0]||a.max[0]<b.min[0]||a.min[1]>b.max[1]||a.max[1]<b.min[1]||
      a.min[2]>b.max[2]||a.max[2]<b.min[2])continue;
    for(const i of axes){
      if(intersects(a.t[i],a.t[(i+1)%3],b.t)||intersects(b.t[i],b.t[(i+1)%3],a.t)){hits++;break}
    }
  }
  return hits;
}
const model=id=>mesh(['corporal','pike'].includes(id)?'rank':id,1).replaceAll('/','\\');
function partCounts(files){
  const handles=[],keys=new Set(Object.keys(layout).map(model));
  try{
    const originals=catalog(api,game,['models'],handles,k=>keys.has(k));
    const out={};
    for(const key of keys){
      const source=files.get(key)||originals.find(e=>e.key===key).read();
      const {u,s,props}=cursor(source);
      assert.equal(u(),0x12345678);assert.equal(u(),1);props();
      out[key]=new Map();
      for(let n=u();n>0;n--){
        const name=s();u();
        const triangles=u()/3;assert(Number.isInteger(triangles));
        out[key].set(name,triangles);
      }
    }
    return out;
  }finally{handles.forEach(fd=>fs.closeSync(fd))}
}
function check({proof=false}={}){
  assert(intersects([0,0,-1],[0,0,1],[[-1,-1,0],[1,-1,0],[0,1,0]]));
  assert(!intersects([0,0,-1],[0,0,-.9],[[-1,-1,0],[1,-1,0],[0,1,0]]));
  const {files,revision}=archive(),make=resources(files),counts=partCounts(files);
  const sheets={primary:['rank','pike'],corps:['gren','corporal'],band:['drum','fife']};
  for(const [name,ids] of Object.entries(sheets)){
    const w=210,h=350,canvas=proof&&createCanvas(w*3,h*ids.length),g=canvas&&canvas.getContext('2d');
    if(g){g.fillStyle='#688091';g.fillRect(0,0,canvas.width,canvas.height)}
    for(const [i,id] of ids.entries()){
      const row=lineup.find(r=>r.id===id);
      const {faces,maps,mounted,ground,used}=make(row);
      assert.equal(mounted,true,'Wire studioKit in the studio preview before the clearance check.');
      const props=faces.filter(t=>typeof t.pigment==='function');
      const kit=boxes(props);
      assert(kit.length>0);
      let at=0,hands=0;
      for(const part of used){
        const n=counts[model(id)].get(part);
        assert(Number.isInteger(n));
        const hits=crossings(boxes(faces.slice(at,at+n)),kit);
        if(/hands/i.test(part))hands+=hits;
        else assert.equal(hits,0,id+' equipment crosses '+part);
        at+=n;
      }
      assert(hands>0,id+' no grip contact');
      assert.equal(at+kit.length,faces.length);
      for(const t of props)assert(t.every(v=>v.length===14&&v.every(Number.isFinite)));
      if(g)for(const [j,deg] of [0,90,157].entries()){
        const still=render(faces,maps,{w,h,zoom:157,cy:ground+1.027,angle:deg*Math.PI/180});
        g.drawImage(still,j*w,i*h);
      }
      console.log(id+' • '+kit.length+' equipment triangles • intersections limited to hands');
    }
    if(g){
      fs.mkdirSync(home,{recursive:true});
      assert(!fs.lstatSync(home).isSymbolicLink());
      const file=path.join(home,name+'.png');
      if(fs.existsSync(file))assert(fs.lstatSync(file).isFile());
      fs.writeFileSync(file,canvas.toBuffer('image/png'));
    }
  }
  console.log('Checked six studio equipment fits on '+revision);
}
if(require.main===module)check({proof:true});
module.exports={check,boxes,crossings};
