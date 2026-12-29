'use strict';
// One below-normal-priority render at a time. All 24 angles are actual
// projections of the posed mesh, displayed as local stills in the gallery.
const {archive,resources,storeFile,lineup}=require('./studio.cjs');
const {render}=require('./raster.cjs');
const {digest}=require('../../coordination/variant.cjs');
const {createCanvas}=require('@napi-rs/canvas');
const os=require('node:os');
const steps=24;
const name=(id,n)=>id+'-spin-'+String(n).padStart(2,'0')+'.webp';
const angle={rank:-15,corporal:-15,pike:-30,gren:15,lieutenant:15,captain:-15,ensign:30,drum:15,fife:15};
function overview(id,view,deg){
  const {faces,maps}=view;
  const a=Math.PI*deg/180,c=Math.cos(a),s=Math.sin(a);
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const tri of faces)for(const p of tri){
    const x=p[0]*c+p[2]*s;
    x0=Math.min(x,x0);x1=Math.max(x,x1);
    y0=Math.min(p[1],y0);y1=Math.max(p[1],y1);
  }
  const w=940,h=1520;
  const img=render(faces,maps,{w,h,angle:a,zoom:.945*Math.min(w/(x1-x0),h/(y1-y0)),cy:(y0+y1)/2,offset:(x0+x1)/2});
  const b=img.toBuffer('image/webp',94);
  storeFile(id+'-kit.webp',b);
  return {sha:digest(b),width:w,height:h};
}
async function build(){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL);}catch{}
  const {revision,files}=archive(),make=resources(files),list={revision,steps,rows:[]};
  const c=createCanvas(624,976),g=c.getContext('2d');
  g.imageSmoothingQuality='high';
  for(const member of lineup){
    const fit=make(member),{faces,maps,ground}=fit,id=member.id;
    const proof={id,start:(steps+angle[id]/15)%steps,kit:overview(id,fit,angle[id]),spins:[]};
    for(let i=0;i<steps;i++){
      const spin=render(faces,maps,{w:780,h:1220,zoom:550,cy:ground+1.026,angle:2*Math.PI*i/steps});
      g.clearRect(0,0,c.width,c.height);
      g.drawImage(spin,0,0,c.width,c.height);
      const buf=c.toBuffer('image/webp',92);
      storeFile(name(id,i),buf);
      proof.spins.push(digest(buf));
      await new Promise(resolve=>setTimeout(resolve,110));
    }
    list.rows.push(proof);
    console.log(id+' • '+proof.spins.length+' angles and full kit');
  }
  storeFile('turn.json',JSON.stringify(list,null,2)+'\n');
}
if(require.main===module)build().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={steps,name,angle,build};
