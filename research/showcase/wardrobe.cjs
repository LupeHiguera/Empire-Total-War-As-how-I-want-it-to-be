'use strict';
// Cloth and head UVs share one atlas. Keep the original head blocks compressed
// and unaltered at every distance. Start with installed DME cloth, then fit
// the four command outfits on guarded blocks. Never synthesize faces.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {digest}=require('../../coordination/variant.cjs');
const api=require('../../build.cjs');
const {catalog}=require('../animation/audit.cjs');
const {faceGuard}=require('./livery/masks.cjs');
const {game}=require('../company/local.cjs');
const base='unitmodels\\textures\\';
const names=['euro_line_infantry','euro_pikeman','euro_grenadiers','euro_officer1','euro_officer2','euro_officer_mid','euro_musician1','euro_musician2'];
const materials=['diffuse','normal','gloss_map'];
const outfits={
  rank:'euro_line_infantry',gren:'euro_grenadiers',captain:'euro_officer1',lieutenant:'euro_officer2',
  ensign:'euro_officer_mid',fife:'euro_musician1',drum:'euro_musician2'
};
const model=role=>'svea_upl_'+role;
const texture=(role,type)=>base+model(role)+'_'+type+'.dds';
const mesh=(role,level)=>'unitmodels/'+(['rank','captain','ensign'].includes(role)?model(role):outfits[role])+'_lod'+level+'.variant_weighted_mesh';
function load(){
  const handles=[];
  try{
    const keys=new Set(names.flatMap(name=>materials.flatMap(m=>['','_sweden'].map(tag=>base+name+tag+'_'+m+'.dds'))));
    const rows=catalog(api,game,['models','DME_UnitsPack','DME_SkinPack'],handles,k=>keys.has(k));
    const fingerprint=rows.map(e=>[e.pack,e.key,digest(e.read())]).sort((a,b)=>(a[0]+a[1]).localeCompare(b[0]+b[1],'en'));
    assert.equal(digest(JSON.stringify(fingerprint)),'95f2364894228a5dc4a9c9b2cdd794148587aea5e4c52f59fb793481890ab0c1','Recheck apparel, face regions and map sources');
    const inputs={};
    for(const [role,name] of Object.entries(outfits)){
      const guard=faceGuard(game,name);
      for(const type of materials){
        const f=stem=>base+stem+'_'+type+'.dds';
        const find=(pack,stem)=>rows.find(r=>r.pack===pack&&r.key===f(stem));
        const original=find('models',name+'_sweden')||find('models',name);
        const cloth=find('DME_SkinPack',name+'_sweden')||find('DME_UnitsPack',name+'_sweden')||original;
        inputs[texture(role,type)]={stock:original.read(),dress:cloth.read(),role,type,guard};
      }
    }
    return inputs;
  }finally{handles.forEach(fd=>fs.closeSync(fd));}
}
function header(b){
  assert.equal(b.toString('ascii',0,4),'DDS ');
  assert.equal(b.readUInt32LE(4),124);
  assert.deepEqual([12,16].map(i=>b.readUInt32LE(i)),[1024,1024]);
  const mips=b.readUInt32LE(28),fmt=b.toString('ascii',84,88);
  assert([10,11].includes(mips)&&['DXT1','DXT5'].includes(fmt));
  const bytes=fmt==='DXT1'?8:16;
  let size=128;
  for(let i=0;i<mips;i++)size+=Math.max(1,256>>i)**2*bytes;
  assert.equal(size,b.length);
  return {mips,bytes};
}
// Texel extents measured over all four original meshes, with conservative
// padding for bilinear sampling and a separate wrap guard at the atlas edge.
function firstHead(role,level){
  const left=['rank','gren'].includes(role)?[704,704,704]:[696,696,688];
  return left[level]??0;
}
function handBlock(role,x0,y0,x1,y1,step){
  const pad=step/8;
  if(x1<512-pad||x0>687+pad)return false;
  if(y0===0&&(role==='gren'?step>=16:step>=64))return true;
  if(role==='rank')return y1>=776-pad&&y0<=948+pad;
  if(role==='lieutenant')return (y1>=772-pad&&y0<=1018+pad)||(x1>=534-pad&&y1>=205-pad&&y0<=250+pad);
  return y1>=896-pad;
}
function tailor({stock,dress,role,type,guard}){
  const a=header(stock),b=header(dress),out=Buffer.from(stock);
  assert(b.mips>=a.mips);
  let pos=128,source=128,protectedBlocks=0,inserted=0;
  for(let level=0;level<a.mips;level++){
    const width=Math.max(1,256>>level),step=4<<level;
    const left=firstHead(role,level);
    for(let y=0;y<width;y++)for(let x=0;x<width;x++,pos+=a.bytes,source+=b.bytes){
      const x0=x*step,y0=y*step,x1=x0+step,y1=y0+step;
      // Faces, the cap/cockade cutouts, hands and tiny mip tail stay intact.
      const head=level>5||guard[level][y*width+x]||(level<3&&((x0>=left&&y0<800)||(role==='gren'&&x===0)));
      const hands=level<3&&handBlock(role,x0,y0,x1,y1,step);
      // Keep all other islands continuous. Cutting a rectangle around just
      // the breast separates the two halves of a sleeve and the coat skirts.
      if(head||hands){protectedBlocks++;continue;}
      if(a.bytes===8&&b.bytes===16){
        // DXT1 alpha cutouts are authoritative. Transfer only opaque blocks
        // whose DXT5 colour palette is also valid four-colour DXT1.
        if(dress[source]!==255||dress.readUIntLE(source+2,6)!==0||
          dress.readUInt16LE(source+8)<=dress.readUInt16LE(source+10)||
          (stock.readUInt16LE(pos)<=stock.readUInt16LE(pos+2)&&
          (stock.readUInt32LE(pos+4)&(stock.readUInt32LE(pos+4)>>>1)&0x55555555)))continue;
        dress.copy(out,pos,source+8,source+16);
      }else{
        assert.equal(a.bytes,b.bytes,role+' '+type);
        // Retain the native diffuse cutout at every scale. Alpha in the
        // normal and gloss maps encodes other material properties.
        const skip=type==='diffuse'&&a.bytes===16?8:0;
        dress.copy(out,pos+skip,source+skip,source+b.bytes);
      }
      inserted++;
    }
  }
  assert.equal(pos,out.length);assert(protectedBlocks>0);
  if(type==='diffuse')assert(inserted>0&&!stock.equals(out));
  return {out,protectedBlocks,inserted};
}
function verifyFaces(input,b){
  const {stock}=input,meta=header(stock);
  assert.equal(stock.length,b.length);
  assert(stock.subarray(0,128).equals(b.subarray(0,128)));
  let pos=128,protectedBlocks=0;
  for(let level=0;level<meta.mips;level++){
    const w=Math.max(1,256>>level),stride=w*meta.bytes;
    const step=4<<level,left=firstHead(input.role,level);
    if(level<=5)assert.equal(input.guard[level].length,w*w);
    for(let j=0;j<w*w;j++){
      const x=(j%w)*step,y=Math.floor(j/w)*step;
      const local=level<3&&((x>=left&&y<800)||(input.role==='gren'&&!x)||handBlock(input.role,x,y,x+step,y+step,step));
      const off=pos+j*meta.bytes;
      if(input.type==='diffuse'&&meta.bytes===16)
        assert.equal(stock.readBigUInt64LE(off),b.readBigUInt64LE(off),input.role+' BC3 opacity changed');
      if(level<=5&&!input.guard[level][j]&&!local)continue;
      assert(stock.subarray(off,off+meta.bytes).equals(b.subarray(off,off+meta.bytes)),
        input.role+' native skin or reserved mip block changed at '+[level,x,y].join('/'));
      protectedBlocks++;
    }
    pos+=stride*w;
  }
  assert.equal(pos,stock.length);
  return protectedBlocks;
}
function wardrobe({livery=true}={}){
  const maps=new Map(),inputs=load(),report=[];
  for(const [path,input] of Object.entries(inputs)){
    const {out,inserted}=tailor(input);
    const protectedBlocks=verifyFaces(input,out);
    maps.set(path,out);
    report.push({path,protectedBlocks,clothBlocks:inserted,sha256:digest(out)});
  }
  const models=[],lods=[];
  for(const [i,role] of Object.keys(outfits).entries()){
    const k=model(role);
    models.push([k,'unitmodels/textures/'+k,'animation']);
    [5,10,15,0].forEach((v,j)=>lods.push([String(171217710+i*4+j),mesh(role,j+1),v,k]));
  }
  if(!livery)return {maps,models,lods,report,inputs};
  const music=require('./livery/music.cjs').musicians(maps,game);
  const belts=require('./command/weave.cjs').weave(music.maps,game);
  const changes=[...music.report,...belts.report];
  for(const r of report){
    const bytes=belts.maps.get(r.path);
    verifyFaces(inputs[r.path],bytes);
    if(!maps.get(r.path).equals(bytes)){
      r.baseSha256=r.sha256;
      r.sha256=digest(bytes);
    }
  }
  assert.equal(report.filter(r=>r.baseSha256).length,4);
  return {maps:belts.maps,models,lods,report,inputs,changes};
}
module.exports={wardrobe,model,texture,mesh,outfits,verifyFaces};
if(require.main===module)console.log(wardrobe().report.map(x=>[x.path.split('\\').pop(),x.clothBlocks]));
