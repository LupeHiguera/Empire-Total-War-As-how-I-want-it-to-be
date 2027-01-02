'use strict';
const assert=require('node:assert/strict');
const {digest}=require('../../../coordination/variant.cjs');
const {sub,cross,dot,len}=require('../motion.cjs');
const {face,distance2}=require('../thrust/coat.cjs');
const {fit}=require('./fit.cjs');
const {surface,touches,flags}=require('./measure.cjs');
const {union,covered}=require('./trace.cjs');
const {build,write}=require('./build.cjs');

function exercises(){
  const indices=[0,1,2];
  const flat=[[0,0,0],[1,0,0],[0,1,0]];
  const test=(a,b,z=1)=>covered([[-.5,.25,a],[1.5,.25,b]],flat,[...indices,2,1,0],['coat','coat'],z);
  assert.equal(test(-.004,-.004),750);
  assert.equal(test(-.0005,-.0005),0);
  assert.equal(test(.004,.004),0);
  assert.equal(test(.004,.004,-1),750);
  assert.equal(test(-.005,.003),500);
  assert(Math.abs(union([[.7,.85],[.4,.6],[.5,1],[.1,.2]])-.7)<1e-12);
  const a=surface(flat,{indices});
  for(const [p,hit] of [
    [[[.25,.25,-1],[.25,.25,1],[.7,.7,1]],true],
    [[[.1,.1,0],[.2,.1,0],[.1,.2,0]],true],
    [[[1,0,0],[2,0,0],[2,1,0]],true],
    [[[.6,.6,0],[.8,.6,0],[.6,.8,0]],false],
    [[[0,0,.0001],[0,1,.0001],[1,0,.0001]],false]
  ]){
    const b=surface(p,{indices});
    assert.equal(touches(a,b),hit);
    assert.equal(touches(b,a),hit);
    assert.equal(sat(face(...flat),face(...p)),hit);
  }
  // A single contact in the last partial block of a multi-block mesh.
  const remote=flat.map(([x,y,z])=>[x+3,y,z]);
  const mesh=surface([...remote,...flat],{indices:[...Array(13).fill(indices).flat(),3,4,5]});
  assert(touches(mesh,a)&&touches(a,mesh));
}

// Independent separating-axis check. Both face normals, cross-products
// of edge pairs and the in-plane normals for coplanar triangles.
function sat(a,b){
  function separated(axis){
    const h=len(axis);
    if(h<1e-15)return false;
    const x=a.v.map(v=>dot(axis,v)),y=b.v.map(v=>dot(axis,v));
    return Math.min(...x)>Math.max(...y)+h*1e-9||Math.min(...y)>Math.max(...x)+h*1e-9;
  }
  if(separated(a.u)||separated(b.u))return false;
  const edges=t=>t.v.map((v,i)=>sub(t.v[(i+1)%3],v));
  const x=edges(a),y=edges(b);
  for(const p of x){
    if(separated(cross(p,a.u)))return false;
    for(const q of y)if(separated(cross(p,q)))return false;
  }
  return !y.some(q=>separated(cross(q,b.u)));
}
function brute(look,i){
  let mask=0,nearest=.002;
  const {shell,kind}=look.coats[i];
  for(const p of look.belt.all){
    const a=face(p.a,p.b,p.c);
    for(const q of shell.all){
      let far=false;
      for(let k=0;k<3;k++){
        if(Math.max(q.a[k],q.b[k],q.c[k])+nearest<a.min[k]||
           Math.min(q.a[k],q.b[k],q.c[k])-nearest>a.max[k]){far=true;break;}
      }
      if(far)continue;
      const b=face(q.a,q.b,q.c);
      if(sat(a,b))mask|=flags[kind[q.k]];
      nearest=Math.min(nearest,Math.sqrt(distance2(a,b)));
    }
  }
  return {mask,mm:nearest*1000};
}
// Decode the same packed positions and joint matrices as the browser.
// The renderer uses a reflected X axis and derives the second weight from
// the first. Check both choices independently against the measured poses.
function renderCheck(data,probes){
  const {inflateSync}=require('node:zlib');
  function unpack(value){
    const b=inflateSync(Buffer.from(value,'base64'),{maxOutputLength:2*1024*1024});
    return new Float32Array(b.buffer,b.byteOffset,b.length/4);
  }
  const clips=Object.fromEntries(Object.entries(data.tracks).map(([k,v])=>[k,unpack(v)]));
  const models=data.cache.models.map(m=>m.sets.map(s=>[s.belt,...s.bodies].map(p=>unpack(p.points))));
  let worst=0,count=0;
  for(const {name,frame,level,side,group,points} of probes){
    const m=clips[name],part=models[level][side][group];
    assert.equal(points.length*23,part.length);
    for(let i=0;i<points.length;i++){
      const o=i*23;
      function transform(k,j){
        const a=frame*656+part[k+3]*16+j;
        return m[a]*part[k]+m[a+4]*part[k+1]+m[a+8]*part[k+2]+m[a+12];
      }
      const w=part[o+7];
      for(let j=0;j<3;j++){
        const actual=w*transform(o,j)+(1-w)*transform(o+8,j);
        const expected=points[i][j]*(j===0?-1:1);
        worst=Math.max(worst,Math.abs(actual-expected));
      }
      count++;
    }
  }
  assert(count>80000&&worst<.000005,'Mismatch between viewer geometry and contact test');
  return count;
}
function independent(){
  let count=0;
  const probes=[];
  const inspect=({a,b,i,j,row,name,frame,pair})=>{
    if(!i&&frame===0&&name==='stock'){
      const edited=Buffer.from(pair.fitted.raw);
      edited[edited.length-1]^=1;
      assert.throws(()=>pair.restore(edited));
      assert.throws(()=>fit({...pair.stock,raw:edited},null),/verified model/);
    }
    if(![0,15,40,63,67,120].includes(frame))return;
    for(const [side,[sample,s]] of [[a,row.before],[b,row.after]].entries()){
      if(name!=='stock'){
        const tag={name,frame,level:j,side};
        if(i===0)probes.push({...tag,group:0,points:sample.belt.points});
        probes.push({...tag,group:i+1,points:sample.coats[i].shell.points});
      }
      const ref=brute(sample,i);
      assert.equal(ref.mask,s.mask&7,name+' contact at frame '+frame);
      assert(Math.abs(ref.mm-s.gap)<1e-5);
      count++;
    }
  };
  return {inspect,count:()=>count,probes};
}

function verify(report,count){
  const {total,levels,clips,models,dress,series,guard,reference}=report;
  assert.equal(count,1040);
  assert.equal(total.samples,3248);
  assert.deepEqual(total.main,[3013,0]);
  assert.deepEqual(total.otherStrap,[1725,0]);
  assert.deepEqual(total.occluded,[967,0]);
  assert.deepEqual(total.flags.coat,[2650,0]);
  assert.deepEqual(levels.map(s=>s.main[0]),[801,635,812,765]);
  assert.deepEqual(Object.values(clips).map(s=>s.main[0]),[305,324,327,327,771,959]);
  for(const s of [total,...levels,...Object.values(clips)]){
    assert.equal(s.newContacts,0);
    assert.equal(s.main[1],0);
    assert.equal(s.occluded[1],0);
    assert(s.nearestMM>.1&&s.nearestMM<=2);
    assert(s.smaller>.8&&s.larger<1.17&&s.turnDegrees<30);
  }
  assert.equal(reference.samples,8);
  assert.deepEqual(reference.main,[6,0]);
  assert.equal(Object.keys(guard.clips).length,17);
  assert.equal(guard.total.samples,6440);
  assert.equal(guard.total.main[0],6367);
  assert.equal(guard.total.occluded[0],4587);
  assert.equal(guard.total.main[1],1092);
  assert.equal(guard.total.occluded[1],1711);
  assert.deepEqual([guard.total.newContacts,guard.total.newMain,guard.total.newNeighbours],[36,8,28]);
  assert.deepEqual(total.flags.sleeve,[549,430]);
  assert.deepEqual(total.flags.frontCloth,[1712,1653]);
  assert(guard.total.turnDegrees<50&&guard.total.smaller>.73&&guard.total.larger<1.32);
  assert.equal(guard.clips.kreload.main[1],184);
  for(const name of ['stand','march_363cm','run_543','charge_651cm','hguard','mpoise']){
    assert.equal(guard.clips[name].main[1],0,name);
  }
  assert.deepEqual(models.map(m=>m.after),[
    'f2be569260a9d4d8fcea3ca85912b11efcfcee42d59a656d5d5dcd44ac73c894',
    '2aa6e63b89541eb877ec7d6bcad9bc746cbba7438f3487759a8035e68441c3d2',
    '0ce991ce8be0f53ca19f3258c6c4daf9e9f77fbf49fc9a534dbda9911dd98dec',
    'f80e8eee560beac5e8212f079b1f7c0c01a4cdfecb6df115dd1e932ebad2d042'
  ]);
  assert.deepEqual(models.map(m=>m.guides),[2,2,0,0]);
  assert.deepEqual(models.map(m=>m.heads),[4,4,4,1]);
  assert.deepEqual(models.map(m=>m.flexVertices),[0,4,0,2]);
  assert.deepEqual(models.map(m=>m.positions),[132,62,60,43]);
  assert.deepEqual(models.map(m=>m.proof.map(p=>p.vertices)),
    [[92,6,4],[26,8,4],[26,6,4],[20,6,4]]);
  assert(models.every(m=>m.errorMicrons<.1&&m.before!==m.after));
  assert.deepEqual(dress.head,['Head03','Head03','Head03','Head01']);
  assert.equal(dress.keptBlocks,23942);
  assert.deepEqual(dress.base,[
    "3c6b2686a09a858d504c4421ba630e73fc52b29e4fb33b251c05e9c3dd52c5c6",
    "4b296c3873a265d90ee3df94d6ab24dfc2703e892c4bfaf0dea6143898c95d1f",
    "499020b0a4983f0ff87dc4cf345fb55a0dc808127f5ff117d9b2d769b86f0b5f"
  ]);
  assert.deepEqual(dress.study,[
    "6a52aa1b69d696992e6da6710e63b3744363abcbd09b52bca231e327f4700005",
    "4b296c3873a265d90ee3df94d6ab24dfc2703e892c4bfaf0dea6143898c95d1f",
    "14743b004a01f7db9d4baa394be5fb32643aa8492cfc0c790cda0de7eeadc1fd"
  ]);
  assert(!series.stock);
  const motions={...clips,...guard.clips};
  assert.equal(Object.keys(series).length,22);
  for(const key of ['A','D','E','anim','patch',...Object.keys(guard.clips)]){
    assert.equal(series[key].length,8);
    assert(series[key].every(v=>v.length===motions[key].samples/8));
    const rows=series[key].flat();
    assert.equal(rows.filter(r=>r.fit&7).length,motions[key].main[1]);
    assert.equal(rows.filter(r=>r.old&7).length,motions[key].main[0]);
    assert.equal(rows.filter(r=>r.added).length,motions[key].newContacts);
    for(const i of [0,1])assert.equal(rows.filter(r=>r.coverage[i].some(v=>v>0)).length,motions[key].occluded[i]);
    for(const row of series[key].flat()){
      assert(row.gap>=0&&row.gap<=2);
      assert.equal(!!row.reason,row.added);
      if(Object.hasOwn(clips,key))assert(row.gap>0&&!(row.fit&7));
      for(const i of [0,1])for(const j of [0,1]){
        const lines=row.lines[2*i+j]??[];
        assert(lines.every(Number.isSafeInteger)&&lines.length%6===0);
        let mm=0;
        for(let k=0;k<lines.length;k+=6)mm+=len(sub(lines.slice(k,k+3),lines.slice(k+3,k+6)))/1000;
        assert(Math.abs(mm-row.coverage[i][j])<.006+.002*lines.length/6,'Trace and measurement disagree');
      }
      if(row.mark)assert(row.old&7&&row.mark.length===3&&row.mark.every(Number.isFinite));
    }
  }
  assert(report.series.kreload.flat().every(row=>row.fit&7));
  for(const tag of ['D','E']){
    assert.deepEqual(series[tag].slice(0,2).map(v=>v[0].coverage),
      [[[34.79,0],[0,0]],[[73.5,0],[0,0]]]);
  }
}
function run(){
  try{require('node:os').setPriority(0,10);}catch{}
  exercises();
  const reader=independent();
  const result=build(reader.inspect);
  const {report,html}=result;
  verify(report,reader.count());
  const data=JSON.parse(html.toString().match(/<script type="application\/json" id="source">([^<]+)<\/script>/)[1]);
  const {page,...rest}=report;
  assert.deepEqual(data.report,rest);
  const plotted=renderCheck(data,reader.probes);
  assert.equal(plotted,243908);
  assert.equal(digest(JSON.stringify({tracks:data.tracks,cache:data.cache})),report.cache);
  assert.equal(digest(html),page);
  write(result);
  const {total:t}=report;
  console.log('Belt fit •',t.samples,'pose and body comparisons. Contacts with the coat or other strap',t.main.join(' to ')+'.');
  console.log('Centre line •',t.occluded.join(' to '),'samples with at least 1 mm of cover. Smallest sampled gap',t.nearestMM,'mm.');
  console.log('Other contacts •',t.flags.sleeve[1],'sleeve and',t.flags.frontCloth[1],'second strap and coat overlaps remain.');
  console.log('Round trip • Four original meshes restored byte for byte.',reader.count(),'independent comparisons.');
  const g=report.guard.total;
  console.log('Drill limits •',g.samples,'extra comparisons.',g.main.join(' to '),'main contacts and',g.newContacts,'cases with an added contact.');
  console.log('Viewer geometry •',plotted,'vertex positions checked against the measurements.');
  console.log('Belt preview •',page.slice(0,16),'• local/melee/belts/index.html');
}
module.exports={run,brute,sat,exercises,verify};
if(require.main===module)run();
