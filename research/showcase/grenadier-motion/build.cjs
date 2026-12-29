'use strict';
// Only generated under ignored local/. No pack, animation, or map is written out.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const os=require('node:os'),zlib=require('node:zlib');
const {game,local}=require('../../company/local.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const {readSource,geometry,material}=require('../motion/build.cjs');
const {texture,mesh,verifyFaces}=require('../wardrobe.cjs');
const {faceGuard}=require('../livery/masks.cjs');
const {fitCoat}=require('../grenadiers/coat.cjs');
const {parse}=require('../native-dress.cjs');
const {equipment,attachment,rigid,atlas,types}=require('../../melee/fitted/fit.cjs');
const {world,rotate}=require('../../melee/motion.cjs');
const {header,markers}=require('../../animation/clips.cjs');
const {catalog}=require('../../animation/audit.cjs');
const api=require('../../../build.cjs');
const home=path.join(local,'showcase/grenadier-motion');
const motion='animations\\men\\musket\\mus_grenadier\\mus_grenadier.anim';
const fragment='animations\\battleconfiguration\\musket_fragment.txt';
const model=mesh('gren',1).replaceAll('/','\\');
const family='euro_grenadiers',prefix='unitmodels\\textures\\'+family+'_';
const keys=['euro_musket01','gen_plug_bayonet01','gen_handgrenade01'];
function save(name,data){
  assert(/^(?:index\.html|report\.json|cover\.png|phone\.png|still\.png|hold\.png|study\.png)$/.test(name));
  for(const dir of [local,path.dirname(home),home]){
    if(!fs.existsSync(dir))fs.mkdirSync(dir);
    assert(!fs.lstatSync(dir).isSymbolicLink()&&fs.lstatSync(dir).isDirectory());
  }
  const dest=path.join(home,name),old=fs.lstatSync(dest,{throwIfNoEntry:false});
  if(old)assert(old.isFile()&&old.nlink===1&&!old.isSymbolicLink());
  fs.writeFileSync(dest,data);
}
function sources(){
  const handles=[];
  try{
    const wanted=new Set([motion,model,fragment,...types.map(k=>prefix+k+'.dds'),prefix+'sweden_diffuse.dds']);
    const packs=['anim','models','patch','patch2','patch3','patch4','patch5','DME_UnitsPack','DME_darthmod'];
    const rows=catalog(api,game,packs,handles,k=>wanted.has(k));
    const data=new Map(),clips=new Map();
    const fragments=[];
    for(const e of rows){
      const b=e.read();
      if(e.key===fragment){
        const s=b.toString(b.includes(Buffer.from('GRENADIER','utf16le'))?'utf16le':'utf8');
        const row=s.split(/\r?\n/).find(line=>/^\s*GRENADIER\s/.test(line));
        assert(row&&/special\s*=\s*grenade\b/i.test(row),e.pack+' grenade action changed');
        assert.equal(row.match(/filename\s*=\s*"([^"]+)"/i)[1].toLowerCase().replaceAll('/','\\'),motion);
        fragments.push({pack:e.pack,hash:digest(b)});
      }else if(e.key===motion){
        assert(['anim','patch'].includes(e.pack)&&!clips.has(e.pack),'Review the new motion variant');
        clips.set(e.pack,b);
      }else if(e.pack==='models'){
        data.set(e.key,b);
      }
    }
    assert(fragments.some(e=>e.pack==='DME_UnitsPack'));
    assert.equal(clips.size,2);
    return {data,fragments,clips};
  }finally{handles.forEach(fd=>fs.closeSync(fd))}
}
function costume(b,{head=3,hat=1,coat=1}={}){
  // Defaults match the grenadier in studio.cjs. The wing view also checks
  // the other fitted heads, caps and two sets of matching cloth pieces.
  const result=[],selected=[];
  const vec=at=>[0,4,8].map(k=>b.readFloatLE(at+k));
  for(const [name,part] of parse(b).parts){
    const index=Number(name.match(/\d+$/)?.[0]||1);
    if(index!==(/^head/i.test(name)?head:/_hat/i.test(name)?hat:/_(arms|cuffs|legs|body)/i.test(name)?coat:1))continue;
    selected.push({name,digest:digest(part.body)});
    const vertices=part.offsets.map(at=>{
      const n=b.readUInt32LE(at+32);assert(n===1||n===2);
      const weights=Array.from({length:n},(_,k)=>{
        const j=at+36+32*k;
        return {id:b.readUInt32LE(j),p:vec(j+4),n:vec(j+16),w:b.readFloatLE(j+28)};
      });
      return {uv:[b.readFloatLE(at),b.readFloatLE(at+4)],t:vec(at+8),b:vec(at+20),weights};
    });
    const indices=Array.from({length:part.ni},(_,i)=>part.indices.readUInt32LE(i*4));
    result.push({vertices,indices});
  }
  for(const part of ['body','arms','legs','hands','cuffs','crossbelt','hat','head'])
    assert.equal(selected.filter(s=>s.name.toLowerCase().includes(part)).length,1,part);
  assert.equal(result.length,8);
  return {parts:result,selected};
}
function boneTags(b){
  // The shared markers() reader deliberately omits rig-visibility tags.
  const {p,frames,stride}=header(b);
  let at=p+frames*stride;
  const count=()=>{const n=b.readUInt32LE(at);at+=4;assert(n<64);return n};
  const text=()=>{
    const n=2*b.readUInt16LE(at);at+=2;assert(n>0&&at+n<=b.length);
    const s=b.toString('utf16le',at,at+n);at+=n;return s;
  };
  const out={};
  for(let i=count();i;i--){
    const [key,...values]=Array.from({length:count()},text);
    if(!/^(?:ON|OFF)_BONE3$/.test(key))continue;
    assert(values.length===1&&Number.isFinite(+values[0])&&!Object.hasOwn(out,key));
    out[key]=Number(values[0]);
  }
  assert.equal(at,b.length);
  return out;
}
function sample(b,id){
  const tagged=id==='anim';
  const {hz,seconds,frames,bones,p,stride}=header(b);
  assert.deepEqual([hz,frames,seconds,bones.length],tagged?[20,109,5.4,41]:[20,133,6.6,41]);
  assert.deepEqual([0,1,3,19,30].map(i=>bones[i].name),['Hips','Weapon1','Weapon3','Head','RightHand']);
  const {FIRE_TIME:cue,FIRE_POSITION_Y:y}=markers(b);
  const tags=boneTags(b);
  assert.deepEqual(tags,tagged?{ON_BONE3:1.3,OFF_BONE3:3.1}:{});
  assert.equal(cue,tagged?3.12:3.50);
  assert(Number.isFinite(y));
  const on=tagged?tags.ON_BONE3*hz:null,off=tagged?tags.OFF_BONE3*hz:null;
  const after=Math.ceil(cue*hz);
  const poses=new Float32Array(frames*41*16),offsets=[],socket=[],height=[];
  for(let frame=0;frame<frames;frame++){
    const rig=bones.map((_,i)=>Array.from({length:7},(_,j)=>b.readFloatLE(p+frame*stride+i*40+j*4)));
    const {p:pt,q}=world(bones,rig);
    offsets.push(Math.hypot(...pt[3].map((v,k)=>v-pt[30][k])));
    socket.push(pt[3]);
    height.push(pt[30][1]);
    for(let j=0;j<bones.length;j++){
      const at=(frame*41+j)*16;
      // Stock root travel, in the same reflected plate coordinates as studio.
      for(const [i,axis] of [[1,0,0],[0,1,0],[0,0,1]].entries()){
        const [x,y,z]=rotate(q[j],axis);poses.set([-x,y,z,0],at+4*i);
      }
      const [x,y,z]=pt[j];poses.set([-x,y,z,1],at+12);
    }
  }
  assert(poses.every(Number.isFinite));
  // Find a near-constant distance interval independently of the event tag.
  // This is a distance between joint origins, not a gap between surfaces.
  const reference=tagged ? .132 : .120;
  const band=offsets.map((v,i)=>Math.abs(v-reference)<.002?i:-1).filter(i=>i>=0);
  const start=band[0],stop=band.at(-1);
  assert(start>0&&band.length===stop-start+1&&band.length>20,'Grip interval changed');
  const frozen=socket.slice(after).every(r=>r.every((v,j)=>Math.abs(v-socket[after][j])<.0001));
  if(tagged)assert(frozen&&start===on&&stop<off&&Math.abs(socket[after][1]-y)<.01&&offsets[after+1]>.6);
  else assert(!frozen&&stop===frames-1);
  const grip=offsets.slice(start,stop+1);
  const peak=height.indexOf(Math.max(...height));
  assert.equal(peak,tagged?63:66,'Check the displayed hand peak');
  const timing={hz,seconds,frames,cue,after,start,stop,on,off,peak};
  const evidence={...timing,gripMM:[Math.min(...grip),Math.max(...grip)].map(x=>+(x*1000).toFixed(2)),
    tagHeight:y,stationaryFrom:frozen?after:null,clip:digest(b)};
  return {poses,offsets:offsets.map(v=>Math.round(v*1000)),timing,evidence};
}
// Store only the changed rectangle of each masked viewer texture, in both
// directions. Switching coats uploads this region on the existing textures.
function changes(a,b){
  const {w,h}=a;
  assert(w===b.w&&h===b.h);
  const out=[];
  for(const key of ['base','surface']){
    const [before,after]=[a,b].map(m=>zlib.inflateSync(Buffer.from(m[key],'base64')));
    let x=w,y=h,x1=-1,y1=-1;
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const p=4*(j*w+i);
      if(before.readUInt32LE(p)===after.readUInt32LE(p))continue;
      // Same cutouts and normal vectors.
      if(key==='base')assert.equal(before[p+3],after[p+3]);
      else assert.equal(before.readUInt16LE(p),after.readUInt16LE(p));
      x=Math.min(x,i);y=Math.min(y,j);x1=Math.max(x1,i);y1=Math.max(y1,j);
    }
    const width=x1+1-x,height=y1+1-y;
    assert(width>0&&height>0&&width*height<w*h/8);
    const region=src=>{
      const pixels=Buffer.alloc(width*height*4);
      for(let j=0;j<height;j++){
        const p=4*((y+j)*w+x);
        src.copy(pixels,4*width*j,p,p+4*width);
      }
      return zlib.deflateSync(pixels,{level:3}).toString('base64');
    };
    out.push({x,y,width,height,A:region(before),B:region(after)});
  }
  return out;
}
function prepare(){
  const {files,pack,revision}=readSource();
  const {data,fragments,clips}=sources(),raw=data.get(model);
  if(files.has(model))assert(raw.equals(files.get(model)),'Review replacement model before rebuilding');
  const {parts,selected}=costume(raw);
  const guard=faceGuard(game,family),protectedBlocks={};
  const cloth=material(parts,type=>{
    const stock=data.get(prefix+(type==='diffuse'?'sweden_':'')+type+'.dds');
    const fitted=files.get(texture('gren',type));
    protectedBlocks[type]=verifyFaces({role:'gren',stock,guard},fitted);
    return fitted;
  });
  const {maps,report:materials}=fitCoat(files);
  assert.equal(maps.size,files.size);
  const edits=[...files.keys()].filter(k=>files.get(k)!==maps.get(k)).sort();
  assert.deepEqual(edits,['diffuse','gloss_map'].map(k=>texture('gren',k)).sort());
  const study=material(parts,type=>{
    const stock=data.get(prefix+(type==='diffuse'?'sweden_':'')+type+'.dds');
    const proposed=maps.get(texture('gren',type));
    assert.equal(verifyFaces({role:'gren',stock,guard},proposed),protectedBlocks[type]);
    return proposed;
  });
  for(const [i,k] of [[0,'diffuse'],[2,'gloss_map']]){
    assert.equal(materials[k].source,cloth.hashes[i]);
    assert.equal(materials[k].study,study.hashes[i]);
    assert.notEqual(materials[k].source,materials[k].study);
  }
  assert.equal(cloth.hashes[1],study.hashes[1]);
  const gear=equipment(game);
  const objects=keys.map(k=>attachment(gear.get(rigid),'rigid_equip_'+k));
  assert.deepEqual(objects.map(m=>m.bone),[1,1,3]);
  const gearMaps=material(objects,k=>gear.get(atlas+k+'.dds'),true);
  const tracks={},evidence={};
  for(const [id,b] of clips){
    const take=sample(b,id);
    evidence[id]=take.evidence;
    tracks[id]={timing:take.timing,offsets:take.offsets,
      poses:zlib.deflateSync(Buffer.from(take.poses.buffer),{level:3}).toString('base64')};
  }
  const payload={revision,tracks,actor:geometry(parts),cloth:cloth.maps,kit:gearMaps.maps,
    coats:changes(cloth.maps,study.maps),
    musket:geometry(objects.slice(0,2)),grenade:geometry(objects.slice(2)),
  };
  const report={revision,pack,model:digest(raw),selected,protectedBlocks,textures:cloth.hashes,
    materials,studyTextures:study.hashes,defaultCoat:'A',studyInPack:false,
    kit:gearMaps.hashes,gear:keys,fragments,evidence};
  return {payload,report};
}
function page(payload){
  const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
  // Reuse the WebGL2 skinning, shadow and compressed texture loaders from the
  // command study. No other study's model, UI, controls or cache are included.
  const base=read('../motion/view.js');
  const start=base.indexOf('const lit='),end=base.indexOf('function visible()');
  assert(start>=0&&end>start&&base.slice(start,end).includes('function makeShadow()'));
  const html=read('page.html').replace('/*THEME*/',()=>read('theme.css'))
    .replace('/*CACHE*/',()=>JSON.stringify(payload)).replace('/*SHADERS*/',()=>base.slice(start,end))
    .replace('/*VIEW*/',()=>read('view.js'));
  assert(!/https?:\/\/|<script [^>]*src=|<iframe|\.variant_weighted_mesh|\.dds\b|\.anim\b/.test(html));
  return html;
}
function build(check=false){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  const {payload,report}=prepare(),html=page(payload);
  report.page=digest(html);
  if(check){
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(home,'report.json'),'utf8')),report);
    assert.equal(digest(fs.readFileSync(path.join(home,'index.html'))),report.page);
  }else{
    save('index.html',html);save('report.json',JSON.stringify(report,null,2)+'\n');
  }
  console.log(check?'Verified':'Built',report.revision,(html.length/1048576).toFixed(2)+' MiB',report.evidence);
}
module.exports={home,save,sources,sample,motion,costume,model,build,changes};
if(require.main===module)build();
