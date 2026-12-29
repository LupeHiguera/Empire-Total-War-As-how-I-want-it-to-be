'use strict';
// Read-only sampling of the reviewed wing. Build a private, self-contained
// fitting room. One still per person, no simulation or installer.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {digest}=require('../../../coordination/variant.cjs');
const {game,local}=require('../../company/local.cjs');
const {readSource,geometry,material}=require('../motion/build.cjs');
const {changes,model,sources,costume}=require('../grenadier-motion/build.cjs');
const {fitCoat}=require('../grenadiers/coat.cjs');
const {texture}=require('../wardrobe.cjs');
const {pose}=require('../rig.cjs');
const {catalog}=require('../../animation/audit.cjs');
const {header}=require('../../animation/clips.cjs');
const {equipment,attachment,rigid,atlas}=require('../../melee/fitted/fit.cjs');
const {studioKit,shoulder,layout}=require('../../melee/fitted/equipment.cjs');
const {boxes,crossings}=require('../../melee/fitted/check-equipment.cjs');
const {parse}=require('../native-dress.cjs');
const {solid}=require('../raster.cjs');
const {table}=require('../tables.cjs');
const api=require('../../../build.cjs');
const home=path.join(local,'showcase/wing');
function save(file,b){
  assert(/^(index\.html|report\.json|cover\.png|review\.png|overview\.png|phone\.png|original\.png)$/.test(file));
  for(const p of [local,path.dirname(home),home]){
    if(!fs.existsSync(p))fs.mkdirSync(p);
    const s=fs.lstatSync(p);assert(s.isDirectory()&&!s.isSymbolicLink());
  }
  const f=path.join(home,file),s=fs.lstatSync(f,{throwIfNoEntry:false});
  if(s)assert(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1);
  if(!s||!fs.readFileSync(f).equals(Buffer.from(b)))fs.writeFileSync(f,b);
}
function formation(files){
  return spacing(table(files,'unit_stats_land').filter(r=>r[7]==='svea_upl_gren'));
}
function spacing(units){
  assert.deepEqual(units.map(r=>r[0]).sort(),[1,3,4,6].map(i=>'svea_u1775_'+i));
  const u=units[0],men=u[1],rows=u[11],columns=men/rows,dx=u[44],dz=u[45];
  assert.deepEqual([men,rows,columns,dx,dz],[48,3,16,Math.fround(.85),2]);
  for(const r of units)assert.deepEqual([r[1],r[11],r[44],r[45]],[men,rows,dx,dz]);
  return {men,rows,columns,dx,dz};
}
const stills=[['1',12],['1',18],['1',54],['2_alt2',42],['2_alt4',6],['2_alt4',12],['3',18],['3',34],
  ['3',40],['3_alt1',36],['4_alt2',56],['4_alt2',58]];
const key=id=>'animations\\men\\musket\\mus_stand_trained\\mus_t_idle_'+id+'.anim';
function poses(raw,dims){
  const fds=[],wanted=new Set(stills.map(([id])=>key(id)));
  const result=[],evidence=[];
  try{
    const rows=catalog(api,game,['anim'],fds,k=>wanted.has(k));
    assert.equal(rows.length,wanted.size);
    const parts=parse(raw).parts,mount=studioKit(game);
    for(const [id,frame] of stills){
      const clip=rows.find(e=>e.key===key(id)).read(),meta=header(clip);
      assert.equal(meta.bones.length,41);assert.equal(meta.hz,20);
      const rig=pose(clip,frame);
      // Check every variant, including the second coat and both caps. The
      // static prop adapter re-seats the musket in the hand for display.
      const body=solid(raw,rig,()=>true),gun=[];
      for(const v of new Set(body.flat()))v[0]*=-1;
      mount(gun,'gren',rig);
      const kit=boxes(gun);
      let start=0,grip=0;
      for(const [name,part] of parts){
        const end=start+part.ni/3;
        const hits=crossings(boxes(body.slice(start,end)),kit);
        if(/hand/i.test(name))grip+=hits;
        else assert.equal(hits,0,id+' '+frame+' crosses '+name);
        start=end;
      }
      assert.equal(start,body.length);assert(grip>0);
      const all=body.concat(gun).flat(),extent=[0,1,2].map(k=>{
        const axis=all.map(v=>v[k]);return [Math.min(...axis),Math.max(...axis)];
      });
      const lift=-extent[1][0];
      assert(Math.abs(lift)<.04&&extent[1][1]+lift<3.2);
      for(const [i,d] of [[0,dims.dx],[2,dims.dz]])assert(Math.max(...extent[i].map(Math.abs))<d*.5);
      const poseBuffer=new Float32Array(41*16);
      for(const [i,bone] of rig.entries()){
        const align=(v,point=false)=>{
          const mirrored=[-v[0],v[1],v[2]];
          return i===1?shoulder(mirrored,point):mirrored;
        };
        for(let n=0;n<3;n++)poseBuffer.set([...align(bone.axes[n]),0],16*i+4*n);
        const [x,y,z]=align(bone.o,true);
        poseBuffer.set([x,y+lift,z,1],16*i+12);
      }
      assert(poseBuffer.every(Number.isFinite));result.push(Array.from(poseBuffer));
      evidence.push({id,frame,hash:digest(clip),grip,extent,lift});
    }
    return {result,evidence};
  }finally{fds.forEach(fd=>fs.closeSync(fd))}
}
function roll({rows,columns,dx,dz}){
  // Body and head choices are illustrative. Balance both halves of the
  // wing and keep the same individual in the same place through all views.
  const seats=[];
  for(let r=0;r<rows;r++)for(let c=0;c<columns;c++){
    const head=1+((c+2*r+Math.floor(c/4))%4);
    const coat=1+((Math.floor(c/2)+r+Math.floor(c/8))%2);
    const frame=(7*c+4*r)%stills.length;
    seats.push({r,c,x:(c-(columns-1)/2)*dx,z:((rows-1)/2-r)*dz,head,coat,frame});
  }
  return seats;
}
function make(){
  const {revision,files,pack}=readSource();
  const dims=formation(files),seats=roll(dims);
  const raw=sources().data.get(model),{result,evidence}=poses(raw,dims);
  const family=new Map(),coats={},heads={},hats={};
  for(const coat of [1,2])for(const hat of [1,2])for(const head of [1,2,3,4]){
    const {parts,selected}=costume(raw,{coat,head,hat});
    const outfit=[];
    for(const [i,part] of parts.entries()){
      const name=selected[i].name;
      if(!family.has(name))family.set(name,part);
      if(/_hat/i.test(name))hats[hat]??=geometry([part]);
      else if(/^head/i.test(name))heads[head]??=geometry([part]);
      else outfit.push(part);
    }
    assert.equal(outfit.length,6);
    coats[coat]??=geometry(outfit);
  }
  assert.equal(family.size,16);
  const {maps,report:materials}=fitCoat(files);
  const fabrics=[files,maps].map(set=>material([...family.values()],k=>set.get(texture('gren',k))));
  const gear=equipment(game);
  const gun=layout.gren.map(([,id])=>attachment(gear.get(rigid),'rigid_equip_'+id));
  assert(gun.every(v=>v.bone===1));
  const kit=material(gun,k=>gear.get(atlas+k+'.dds'),true);
  const data={revision,dims,seats,poses:result,coats,heads,hats,gun:geometry(gun),
    kit:kit.maps,cloth:fabrics[0].maps,changes:changes(fabrics[0].maps,fabrics[1].maps)};
  const report={revision,pack,model:digest(raw),dims,seats,materials,evidence,
    source:fabrics[0].hashes,study:fabrics[1].hashes,kit:kit.hashes,studyInPack:false};
  return {data,report};
}
// Share the two-map lighting and mesh decoder with the single-figure viewer.
// Widen its shadow volume and add a perspective camera for the longer line.
function shaders(){
  const base=fs.readFileSync(path.join(__dirname,'../motion/view.js'),'utf8');
  const start=base.indexOf('const lit='),end=base.indexOf('function visible()');
  assert(start>0&&end>start);
  const js=base.slice(start,end)
    .replace('uniform bool shadow;','uniform bool shadow;uniform float perspective;')
    .replace("'highlight'].map","'highlight','perspective'].map")
    .replace('-dot(d,eye)/8.0,1);','-dot(d,eye)/64.0,1.0-dot(d,eye)*perspective);')
    .replaceAll('/2.6,','/8.8,').replace('-dot(sp,light)/6.0','-dot(sp,light)/18.0')
    .replace('mid.z-.00055-.00080','mid.z-.00022-.00040');
  assert(js.includes("1.0-dot(d,eye)*perspective")&&js.includes("'perspective'].map"));
  return js;
}
function build(check=false){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  const {data,report}=make();
  const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
  const html=read('page.html').replace('/*SOURCE*/',()=>JSON.stringify(data))
    .replace('/*RENDER*/',()=>shaders()).replace('/*PROGRAM*/',()=>read('view.js'));
  assert(!/https?:\/\/|<script [^>]*src=|<iframe|\.variant_weighted_mesh|\.dds\b|\.anim\b/.test(html));
  report.page=digest(html);
  if(check){
    assert.equal(report.page,digest(fs.readFileSync(path.join(home,'index.html'))));
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(home,'report.json'))),JSON.parse(JSON.stringify(report)));
  }else{
    save('index.html',html);
    save('report.json',JSON.stringify(report,null,2)+'\n');
  }
  console.log(report.revision,'•',data.seats.length,'places,',report.evidence.length,'checked stills,',(html.length/(1<<20)).toFixed(2),'MiB');
  return {data,report};
}
module.exports={home,save,build,make,formation,spacing,roll,stills};
if(require.main===module)build();
