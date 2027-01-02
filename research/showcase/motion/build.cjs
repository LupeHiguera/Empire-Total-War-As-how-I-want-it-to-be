'use strict';
// Generate the private, offline WebGL study under local/. The portable
// source contains neither stock geometry nor image or movement data.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const os=require('node:os'),zlib=require('node:zlib');
const {game,local}=require('../../company/local.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const {samples}=require('../livery/fit-audit.cjs');
const {sources,output,stock}=require('../command/baldric.cjs');
const {texture}=require('../wardrobe.cjs');
const {parse}=require('../native-dress.cjs');
const {equipment,attachment,rigid,atlas}=require('../../melee/fitted/fit.cjs');
const {dds}=require('../../melee/fitted/paint.cjs');
const {header}=require('../../animation/clips.cjs');
const {catalog}=require('../../animation/audit.cjs');
const api=require('../../../build.cjs');
const home=path.join(local,'showcase/motion');
const plans={
  captain:['cap_stand','sab_walk_100','sab_charge','sab_mguard','sab_mg_stab_kill_01','sab_crouch_turn_cw90'],
  ensign:['fla_idle1','fla_march','fla_charge','fla_mguard_cut_1','fla_mguard_lunge','fla_stand_to_crouch']
};
const faces={captain:3,ensign:1};
const manifest=path.join(local,'coordination/showcase/manifest.json');
function readSource(){
  // This is intentionally the same signed-kit reader as the static plates.
  // Geometry and material readers are also used without the optional canvas studio.
  const {archive}=require('../studio.cjs');
  const {files,revision}=archive();
  const index=JSON.parse(fs.readFileSync(manifest,'utf8'));
  assert.equal(index.revision,revision);
  return {files,revision,pack:index.items[0].sha256};
}
function save(name,data){
  assert(/^(?:index\.html|report\.json|cover\.png|phone\.png|still\.png|close\.png)$/.test(name));
  fs.mkdirSync(home,{recursive:true});
  for(const d of [local,path.dirname(home),home])assert(fs.lstatSync(d).isDirectory()&&!fs.lstatSync(d).isSymbolicLink());
  const dest=path.join(home,name),old=fs.lstatSync(dest,{throwIfNoEntry:false});
  if(old)assert(old.isFile()&&old.nlink===1&&!old.isSymbolicLink());
  fs.writeFileSync(dest,data);
}
const compress=raw=>zlib.deflateSync(Buffer.from(raw.buffer,raw.byteOffset,raw.byteLength),{level:3}).toString('base64');
function assets(files,role,base){
  const src=files.get(output(role,1)),original=base.m.get(stock(role,1));
  const before=parse(original),after=parse(src);
  const parts=[],selected=[];
  assert(after.header.equals(before.header));
  const vec=i=>[0,4,8].map(j=>src.readFloatLE(i+j));
  for(const [name,part] of after.parts){
    const old=before.parts.get(name);
    if(/_body/i.test(name)){
      assert(part.vertices.subarray(0,old.vertices.length).equals(old.vertices));
      assert(part.indices.subarray(0,old.indices.length).equals(old.indices));
    }else assert(part.body.equals(old.body),'Source character part changed '+name);
    const index=Number(name.match(/\d+$/)?.[0]||1);
    if(index!==(/_head/i.test(name)?faces[role]:1))continue;
    selected.push(name);
    const vertices=part.offsets.map(at=>{
      const n=src.readUInt32LE(at+32);assert(n===1||n===2);
      const weights=Array.from({length:n},(_,k)=>{
        const start=at+36+k*32;
        return {id:src.readUInt32LE(start),p:vec(start+4),n:vec(start+16),w:src.readFloatLE(start+28)};
      });
      return {uv:[src.readFloatLE(at),src.readFloatLE(at+4)],t:vec(at+8),b:vec(at+20),weights};
    });
    const indices=Array.from({length:part.ni},(_,k)=>part.indices.readUInt32LE(k*4));
    parts.push({vertices,indices,native:old.ni});
  }
  for(const key of ['head','hands','hat','arms','legs','body','cuffs'])assert.equal(selected.filter(n=>n.toLowerCase().includes(key)).length,1);
  const fresh=digest(src),head=selected.find(n=>/_head/i.test(n));
  return {parts,selected,fresh,native:digest(original),head:digest(after.parts.get(head).body)};
}
function geometry(parts){
  const values=[],surface=[],strap=[];
  for(const {vertices,indices,native=indices.length} of parts){
    const offset=values.length/23;
    for(const {uv,t,b,weights} of vertices){
      const a=weights[0],c=weights[1]||a;
      assert(a.id<41&&c.id<41&&Math.abs(weights.reduce((s,r)=>s+r.w,0)-1)<1e-5);
      values.push(...a.p,a.id,...a.n,a.w,...c.p,c.id,...c.n,...uv,...t,...b);
    }
    assert(indices.every(i=>i>=0&&i<vertices.length));
    surface.push(...indices.slice(0,native).map(i=>i+offset));
    strap.push(...indices.slice(native).map(i=>i+offset));
  }
  assert(values.every(Number.isFinite)&&values.length%23===0&&values.length/23<65535);
  return {points:compress(new Float32Array(values)),triangles:compress(new Uint16Array([...surface,...strap])),
    vertices:values.length/23,base:surface.length,trim:strap.length};
}
// Build only the visible material footprint. Keep each unselected head,
// unrelated costume and unused equipment region out of the render buffers.
function footprint(parts,w,h){
  const mask=new Uint8Array(w*h);
  for(const {indices,vertices} of parts)for(let i=0;i<indices.length;i+=3){
    const pts=indices.slice(i,i+3).map(j=>[vertices[j].uv[0]*w,vertices[j].uv[1]*h]);
    const xs=pts.map(v=>v[0]),ys=pts.map(v=>v[1]);
    const y0=Math.floor(Math.min(...ys)),y1=Math.ceil(Math.max(...ys));
    for(let y=y0;y<=y1;y++){
      const span=[];
      for(let j=0;j<3;j++){
        const [a,b]=pts[j],[c,d]=pts[(j+1)%3];
        if(b>=y-1&&b<=y+1)span.push(a);
        for(const row of [y,y+1])if((b<row)!==(d<row))span.push(a+(c-a)*(row-b)/(d-b));
      }
      if(!span.length)continue;
      const x0=Math.floor(Math.min(...span)),x1=Math.ceil(Math.max(...span));
      for(let t=y-3;t<=y+3;t++)for(let x=x0-3;x<=x1+3;x++)mask[(t&(h-1))*w+(x&(w-1))]=1;
    }
  }
  return mask;
}
function material(parts,get,gear=false){
  const keys=['diffuse','normal','gloss_map'],data=keys.map(get);
  const [d,n,g]=data.map(dds),{w,h}=d;
  const mask=footprint(parts,w,h);
  const colour=Buffer.alloc(w*h*4),surface=Buffer.alloc(w*h*4),dye=[.0588,.357,.6];
  let used=0;
  for(let p=0;p<mask.length;p++){
    if(!mask[p])continue;
    used++;
    const k=p*4;
    for(let j=0;j<3;j++)colour[k+j]=Math.round(d.rgba[k+j]*(gear?1:1-(1-dye[j])*g.rgba[k+3]/255));
    colour[k+3]=d.rgba[k+3];
    surface[k]=n.rgba[k];surface[k+1]=n.rgba[k+3];surface[k+2]=g.rgba[k];surface[k+3]=g.rgba[k+1];
  }
  assert(used>0&&used<w*h);
  return {maps:{w,h,base:compress(colour),surface:compress(surface)},hashes:data.map(digest),coverage:+(used/(w*h)).toFixed(4)};
}
function timing(){
  const wanted=new Set(Object.values(plans).flat().map(n=>n+'.anim')),handles=[];
  try{
    const entries=catalog(api,game,['anim','patch','patch2','patch3','patch4','patch5','DME_UnitsPack'],handles,
      k=>k.startsWith('animations\\men\\')&&wanted.has(k.split('\\').pop()));
    return Object.fromEntries([...wanted].map(file=>{
      const source=entries.findLast(r=>r.key.endsWith('\\'+file)).read();
      const {frames,hz}=header(source);assert.equal(hz,20);
      return [file.split('.')[0],{frames,hz,hash:digest(source)}];
    }));
  }finally{handles.forEach(fd=>fs.closeSync(fd))}
}
function movement(poses,id,count){
  const list=poses.filter(v=>v.id.startsWith(id+'#'));
  assert.equal(list.length,count);
  const data=new Float32Array(count*41*16);
  for(const [frame,{id:label,rig}] of list.entries()){
    assert.equal(label,id+'#'+frame);
    const [tx,,tz]=rig[0].o;
    for(const [j,bone] of rig.entries()){
      const at=(frame*41+j)*16;
      // Mirror into the same plate coordinates as studio.cjs. Follow the
      // horizontal hip position while preserving vertical body movement.
      for(const [k,[x,y,z]] of bone.axes.entries())data.set([-x,y,z,0],at+4*k);
      const [x,y,z]=bone.o;
      data.set([tx-x,y,z-tz,1],at+12);
    }
  }
  assert(data.every(Number.isFinite));
  return {id,count,data:compress(data)};
}
function page(payload){
  const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8');
  const html=read('page.html').replace('/*THEME*/',()=>read('theme.css')).replace('/*VIEW*/',()=>read('view.js'))
    .replace('/*CACHE*/',()=>JSON.stringify(payload));
  assert(!/https?:\/\/|<script [^>]*src=|<iframe|\.variant_weighted_mesh|\.dds\b|\.anim\b/.test(html));
  return html;
}
function build(){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  const {files,revision,pack}=readSource();
  const base=sources(game),seq=samples(base.rig,1,true),durations=timing();
  const payload={revision,roles:{}},report={revision,pack,roles:{},motions:durations};
  for(const [role,names] of Object.entries(plans)){
    const src=assets(files,role,base);
    const geom=geometry(src.parts),mat=material(src.parts,k=>files.get(texture(role,k)));
    assert(geom.trim>0);
    const clips=names.map(id=>movement(seq[role],id,durations[id].frames));
    payload.roles[role]={...geom,maps:mat.maps,clips};
    report.roles[role]={mesh:src.fresh,native:src.native,head:src.head,selected:src.selected,
      textures:mat.hashes,coverage:mat.coverage,vertices:geom.vertices,bodyTriangles:geom.base/3,beltTriangles:geom.trim/3};
  }
  const gear=equipment(game);
  const weapons=['euro_rapier01','euro_flagpole01'].map(name=>attachment(gear.get(rigid),'rigid_equip_'+name));
  assert.deepEqual(weapons.map(w=>w.bone),[2,3]);
  const surface=material(weapons,k=>gear.get(atlas+k+'.dds'),true);
  payload.equipment={maps:surface.maps,sword:geometry([weapons[0]]),staff:geometry([weapons[1]])};
  report.equipment={hashes:surface.hashes,coverage:surface.coverage};
  const html=page(payload);report.page=digest(html);
  save('index.html',html);save('report.json',JSON.stringify(report,null,2)+'\n');
  console.log('Built '+revision+' private actor review, '+(html.length/1048576).toFixed(2)+' MiB');
  return report;
}
module.exports={build,home,save,plans,readSource,timing,assets,page,material,geometry};
if(require.main===module)build();
