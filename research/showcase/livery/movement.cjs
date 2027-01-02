'use strict';
// Local stills for inspecting the moving garments. Keep object-space skinning
// intact and rotate the whole scene with the camera around the chest.
const os=require('node:os'),path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const {samples}=require('./fit-audit.cjs');
const {game,local}=require('../../company/local.cjs');
const {wardrobe,texture}=require('../wardrobe.cjs');
const {coats,sources,output,stock}=require('../command/baldric.cjs');
const {weave}=require('../command/weave.cjs');
const {solid,render,dds}=require('../raster.cjs');
const out=path.join(local,'showcase/livery');
const scenes={
  captain:[['Stand','cap_stand#59'],['Walk','sab_walk_100#7'],['Charge','sab_charge#5'],
    ['Low turn','sab_crouch_turn_cw90#11'],['Thrust','sab_mg_stab_kill_01#9']],
  ensign:[['Stand','fla_idle1#0'],['March','fla_march#6'],['Run','fla_runt#6'],
    ['Guard cut','fla_mguard_cut_1#21'],['Crouch','fla_stand_to_crouch#11']]
};
function fitting(){
  const base=wardrobe({livery:false}).maps;
  const {maps}=weave(base,game);
  const {meshes,report}=coats(game),{rig,m:originals}=sources(game);
  const needed=new Set(Object.values(scenes).flat().map(s=>s[1]));
  const motions=samples(rig,1,true,needed),cloth={},untouched={};
  for(const role of Object.keys(scenes)){
    cloth[role]=Object.fromEntries(['diffuse','normal','gloss_map'].map(k=>[k,dds(maps.get(texture(role,k)))]));
    untouched[role]={...cloth[role],diffuse:dds(base.get(texture(role,'diffuse')))};
  }
  function study(role,i,lod=1,coat=1,head=role==='captain'?1:3,original=false){
    const [name,id]=scenes[role][i],bones=motions[role].find(m=>m.id===id)?.rig;
    assert(bones,'Missing pose '+id);
    const selected=[];
    const bytes=original?originals.get(stock(role,lod)):meshes.get(output(role,lod));
    const faces=solid(bytes,bones,k=>{
      const n=Number(k.match(/\d+$/)?.[0]||1);
      const part=/_head/i.test(k)?head:/_(arms|legs|cuffs|body)/i.test(k)?coat:1;
      if(n===part)selected.push(k);
      return n===part;
    });
    for(const key of ['head','hat','body','arms','hands'])assert.equal(selected.filter(s=>s.toLowerCase().includes(key)).length,1,key+' '+selected);
    const [tx,ty,tz]=bones[10].o;
    for(const v of new Set(faces.flat())){
      v[0]=tx-v[0];v[1]-=ty;v[2]-=tz;
      for(const k of [5,8,11])v[k]=-v[k];
      assert(v.every(Number.isFinite));
    }
    const [x,,z]=bones[14].o,[xx,,zz]=bones[17].o;
    const yaw=Math.atan2(z-zz,xx-x);
    return {name,id,faces,maps:original?untouched[role]:cloth[role],yaw};
  }
  return {study,report};
}
function save(name,c){
  fs.mkdirSync(out,{recursive:true});
  for(const dir of [local,path.dirname(out),out])assert(fs.lstatSync(dir).isDirectory());
  assert(/^movement(-back|-detail|-baseline)?\.png$/.test(name));
  const dest=path.join(out,name),stat=fs.lstatSync(dest,{throwIfNoEntry:false});
  if(stat)assert(stat.isFile()&&stat.nlink===1);
  fs.writeFileSync(dest,c.toBuffer('image/png'));
}
async function plate(fit,mode){
  const detail=mode==='detail',back=mode==='back',baseline=mode==='baseline',cols=detail||baseline?4:5;
  const w=detail?410:334,h=detail?432:450;
  const c=createCanvas(cols*w,2*h+174),g=c.getContext('2d');
  const title=baseline?'Matched movement':detail?'Four levels of detail':back?'Rear fit':'Movement study';
  const caption=baseline?'NATIVE COAT    /    FITTED DRESS':detail?'THRUST AND CROUCH    /    COAT 02':'COAT 01    /    LOD 1';
  g.fillStyle='#0e2030';g.fillRect(0,0,c.width,c.height);
  g.fillStyle='#f9f0de';g.font='34px Georgia';g.fillText('Uppland   /   '+title,20,42);
  g.fillStyle='#e5c484';g.font='bold 15px Segoe UI';g.textAlign='right';g.fillText(caption,c.width-22,38);
  const haze=(x,y)=>{
    const sky=g.createRadialGradient(x+w/2,y+h*.42,12,x+w/2,y+h*.42,h*.76);
    sky.addColorStop(0,'#afbab6');sky.addColorStop(.62,'#738b95');sky.addColorStop(1,'#314b5b');
    g.fillStyle=sky;g.fillRect(x+1,y,w-2,h);
  };
  for(const [j,role] of ['captain','ensign'].entries())for(let i=0;i<cols;i++){
    const worst=baseline&&i>=2,original=baseline&&i%2===0;
    const lod=detail?i+1:worst?4:1,x=i*w,y=92+j*(h+46);
    const frame=fit.study(role,detail||worst?4:baseline?0:i,lod,detail||worst?2:1,detail||worst?4:role==='captain'?1:3,original);
    const {faces,maps,name,id,yaw}=frame;
    const theta=back||baseline&&!worst?Math.PI:detail||worst?(j?Math.PI-.45:-.58):0;
    const img=render(faces,maps,{w:w*1.5,h:h*1.5,zoom:detail?760:475,cy:detail ? .216 : j ? .02 : .135,angle:yaw+theta});
    haze(x,y);g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.drawImage(img,x,y,w,h);
    g.font='bold 15px Segoe UI';g.fillStyle='#e5c484';g.textAlign='center';
    const suffix=baseline?(original?'Native':'Fitted')+' LOD '+lod:detail?'LOD '+lod:'Frame '+id.split('#').pop();
    g.fillText((j?'Ensign':'Captain')+'    /    '+name+'    /    '+suffix,x+w/2,y-15);
    await new Promise(resolve=>setTimeout(resolve,35));
  }
  g.textAlign='left';g.font='14px Segoe UI';g.fillStyle='#c4d0d7';
  g.fillText('Stored Empire animation frames in studio light. Camera follows the torso. Equipment omitted for cloth inspection.',20,c.height-12);
  g.textAlign='right';g.fillText('Frames numbered from zero',c.width-22,c.height-12);
  const file='movement'+(mode?'-'+mode:'')+'.png';save(file,c);return file;
}
async function build(){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  const fit=fitting();
  console.log('Geometry',fit.report.map(r=>r.sha256.slice(0,8)).join(' '));
  for(const mode of ['','back','detail','baseline'])console.log(await plate(fit,mode));
}
module.exports={fitting,plate,build};
if(require.main===module)build().catch(e=>{console.error(e);process.exitCode=1});
