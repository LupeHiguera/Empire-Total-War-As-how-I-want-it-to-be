'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const {archive,resources,lineup}=require('../studio.cjs');
const {texture,wardrobe}=require('../wardrobe.cjs');
const {dds,render}=require('../raster.cjs');
const {local}=require('../../company/local.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const folder=path.join(local,'showcase/livery');
const roles=['rank','gren','captain','lieutenant','ensign','fife','drum'];
const names=['Line','Grenadier','Captain','Lieutenant','Ensign','Fifer','Drummer'];
const kinds=['diffuse','normal','gloss_map'];
function write(name,b){
  assert(['distance.png','distance.json','distance-delta.png'].includes(name));
  for(const dir of [local,path.dirname(folder),folder]){
    if(!fs.existsSync(dir))fs.mkdirSync(dir);
    assert(fs.lstatSync(dir).isDirectory());
  }
  const f=path.join(folder,name),old=fs.lstatSync(f,{throwIfNoEntry:false});
  if(old)assert(old.isFile()&&old.nlink===1);
  if(old&&b.equals(fs.readFileSync(f)))return;
  fs.writeFileSync(f,b);
}
function maps(files,id,level){
  return Object.fromEntries(kinds.map(k=>[k,dds(files.get(texture(id,k)),level)]));
}
function compare(before,after){
  const {width:w,height:h}=before;
  const raw=c=>c.getContext('2d').getImageData(0,0,w,h).data;
  const a=raw(before),b=raw(after);
  const diff=createCanvas(w,h),g=diff.getContext('2d'),d=g.createImageData(w,h);
  const totals={visible:0,changed:0,large:0,peak:0,alpha:0};
  for(let i=0;i<a.length;i+=4){
    if(a[i+3]!==b[i+3])totals.alpha++;
    if(!a[i+3]&&!b[i+3])continue;
    const delta=Math.max(...[0,1,2,3].map(k=>Math.abs(a[i+k]-b[i+k])));
    if(delta>=4)totals.changed++;
    if(delta>=30)totals.large++;
    totals.visible++;
    totals.peak=Math.max(totals.peak,delta);
    const value=Math.min(1,delta/60);
    for(let k=0;k<3;k++)d.data[i+k]=b[i+k]*.28*(1-value)+[255,161,37][k]*value;
    d.data[i+3]=255;
  }
  g.putImageData(d,0,0);
  return {diff,totals};
}
async function build({candidate=false}={}){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  const {revision,files}=archive(),load=resources(files);
  const target=candidate?wardrobe().maps:files;
  const report={revision,rows:[]};
  const width=206,height=252,margin=104,top=120;
  const board=createCanvas(margin+7*width+20,top+height*6+65),g=board.getContext('2d');
  const back=(g,diff)=>{
    g.fillStyle='#0b1e2e';g.fillRect(0,0,board.width,board.height);
    g.fillStyle='#fff2d6';g.font='35px Georgia';
    g.fillText(diff?'Uppland    /    Colour differences':'Uppland    /    Uniforms at a distance',24,48);
    g.fillStyle='#cadee6';g.font='18px Segoe UI';g.textAlign='right';
    g.fillText(diff?'Gold shows differences from the reference.':'Same pose, mesh and lighting in every row',board.width-28,45);
    g.font='bold 17px Segoe UI';g.fillStyle='#ebc785';g.textAlign='center';
    for(let i=0;i<names.length;i++)g.fillText(names[i],margin+width*(i+.5),94);
    for(let level=0;level<6;level++){
      const y=top+height*(level+.5);
      g.fillText((1024>>level)+' px',margin/2,y-2);
      g.fillStyle='#b6c3c9';g.font='15px Segoe UI';g.fillText('Mip '+level,margin/2,y+22);
      g.fillStyle='#ebc785';g.font='bold 17px Segoe UI';
    }
    g.textAlign='left';g.fillStyle='#b3c9d4';g.font='16px Segoe UI';
    g.fillText('Fixed studio close-ups of the stored texture levels. Empire can blend between levels and change the mesh separately.',25,board.height-23);
    g.textAlign='right';g.fillText(candidate?'Unpacked candidate':revision,board.width-30,board.height-23);
  };
  back(g,false);
  const diff=candidate?createCanvas(board.width,board.height).getContext('2d'):null;
  if(diff)back(diff,true);
  for(const [i,id] of roles.entries()){
    const {faces,ground}=load(lineup.find(r=>r.id===id));
    for(let level=0;level<=5;level++){
      const x=margin+i*width,y=top+level*height;
      const view={w:width*2,h:height*2,angle:id==='ensign'?.42:-.23,zoom:427,cy:ground+1.42};
      const a=render(faces,maps(target,id,level),view);
      const sky=g.createLinearGradient(x,y,x,y+height);
      sky.addColorStop(0,'#93a9ac');sky.addColorStop(1,'#3c5867');g.fillStyle=sky;
      g.fillRect(x+1,y,width-2,height-2);
      g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
      g.drawImage(a,x+1,y,width-2,height-2);
      const entry={id,level,sha256:digest(a.toBuffer('image/png'))};
      if(diff){
        const b=render(faces,maps(files,id,level),view);
        const {diff:m,totals}=compare(b,a);
        diff.drawImage(m,x+1,y,width-2,height-2);
        entry.totals=totals;
      }
      report.rows.push(entry);
      await new Promise(r=>setTimeout(r,20));
    }
  }
  if(candidate){
    write('distance-delta.png',diff.canvas.toBuffer('image/png'));
    for(const id of roles)console.log(id,report.rows.filter(r=>r.id===id).map(({totals:t})=>
      (100*t.large/t.visible).toFixed(2)+'%/'+t.peak+'/'+t.alpha).join(' '));
  }else{
    const data=board.toBuffer('image/png');
    report.cover=digest(data);write('distance.png',data);
    write('distance.json',Buffer.from(JSON.stringify(report,null,2)+'\n'));
    console.log(revision,'• 42 stored texture comparisons');
  }
  return report;
}
module.exports={build};
if(require.main===module)build().catch(e=>{console.error(e);process.exitCode=1});
