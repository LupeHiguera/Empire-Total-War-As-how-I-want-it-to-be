'use strict';
// Render the same soldier twice. Only two private material layers vary.
// This script has no pack writer, profile access, staging or game launch.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),os=require('node:os');
const {createCanvas}=require('@napi-rs/canvas');
const {archive,resources,lineup}=require('../studio.cjs');
const {dds,render}=require('../raster.cjs');
const {texture}=require('../wardrobe.cjs');
const {fitCoat}=require('./coat.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const {local}=require('../../company/local.cjs');
const dir=path.join(local,'showcase/grenadiers');
function write(name,buf){
  assert(/^(?:(?:coat[12]-(?:dress|side|collar|back|detail|full)-[ab]\.webp)|comparison\.png|caps\.png|index\.html|report\.json|proof\.png|mobile\.png)$/.test(name));
  for(const folder of [local,path.dirname(dir),dir]){
    if(!fs.existsSync(folder))fs.mkdirSync(folder);
    const stat=fs.lstatSync(folder);assert(stat.isDirectory()&&!stat.isSymbolicLink());
  }
  const p=path.join(dir,name),old=fs.lstatSync(p,{throwIfNoEntry:false});
  if(old)assert(old.isFile()&&old.nlink===1&&!old.isSymbolicLink());
  if(!old||!buf.equals(fs.readFileSync(p)))fs.writeFileSync(p,buf);
  return digest(buf);
}
const views={
  dress:{cy:1.59,zoom:875,angle:.025},
  side:{cy:1.585,zoom:886,angle:-.61},
  collar:{cy:1.616,zoom:2150,angle:.48},
  back:{cy:1.584,zoom:945,angle:2.57},
  detail:{cy:1.407,zoom:1620,angle:.04},
  full:{cy:1.026,zoom:439,angle:0}
};
function renderPair(subject,maps,view){
  const cfg=views[view],{faces,ground}=subject;
  return [subject.maps,maps].map(material=>render(faces,material,{...cfg,w:864,h:960,cy:cfg.cy+ground}));
}
function poster(pair){
  const w=1680,h=1060,cv=createCanvas(w,h),g=cv.getContext('2d');
  g.fillStyle='#091c29';g.fillRect(0,0,w,h);
  const ink='#f6edd9',gold='#e4bf74',cool='#bcd3db';
  const text=(s,x,y,size,colour=ink,font='Georgia')=>{
    g.fillStyle=colour;g.font=size+'px '+font;g.fillText(s,x,y);
  };
  const rule=(x,y,len,colour='#526575')=>{g.fillStyle=colour;g.fillRect(x,y,len,1)};
  text('S V E A     /     U P P L A N D S   R E G E M E N T E',56,53,18,gold,'Segoe UI');
  text('Grenadiers of Uppland',53,123,62);
  g.textAlign='right';text('1775     /     UNIFORM STUDY',1624,61,23,gold,'Segoe UI');
  text('Same soldier, pose and light',1624,114,29,cool,'Georgia');g.textAlign='left';
  rule(56,153,1568);
  for(let i=0;i<2;i++){
    const x=i*792+56,y=179;
    const bg=g.createRadialGradient(x+390,y+353,32,x+390,y+353,539);
    bg.addColorStop(0,'#59717d');bg.addColorStop(.62,'#304e60');bg.addColorStop(1,'#152d3d');
    g.fillStyle=bg;g.fillRect(x,y,776,685);
    g.save();g.beginPath();g.rect(x,y,776,685);g.clip();
    g.drawImage(pair[i],x+52,y-10,672,747);g.restore();
    g.fillStyle='#0b2231';g.fillRect(x+22,y+20,62,56);
    g.textAlign='center';text(i?'B':'A',x+53,y+59,32,gold);
    g.textAlign='left';
    text(i?'Yellow collar and facings':'Current showcase',x,920,41,ink);
    text(i?'A study of the coat issued to Uppland in 1770.':'Four pairs of gold tabs on a dark blue coat.',x,963,26,cool,'Segoe UI');
  }
  rule(56,992,1568);text('The cap, badge and shoulder trim remain unverified for Uppland.',56,1034,23,gold,'Segoe UI');
  g.textAlign='right';text('Local fitting   /   B is outside the battle pack',1624,1034,22,cool,'Segoe UI');
  return cv;
}
async function build(){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  const {revision,files}=archive(),make=resources(files),base=lineup.find(r=>r.id==='gren');
  const {maps,report:materials}=fitCoat(files);
  const proposal=Object.fromEntries(['diffuse','normal','gloss_map'].map(t=>[t,dds(maps.get(texture('gren',t)))]));
  const report={revision,materials,files:{},views:Object.keys(views),coats:2,inPack:false};
  report.caps=write('caps.png',require('./caps.cjs').plate(make,base));
  for(const coat of [1,2]){
    const subject=make({...base,coat});
    assert(subject.used.includes('Head03'));
    assert(subject.used.includes('Euro_Grenadiers_body0'+coat));
    for(const view of report.views){
      const pair=renderPair(subject,proposal,view);
      if(coat===1&&view==='dress')report.cover=write('comparison.png',poster(pair).toBuffer('image/png'));
      for(let i=0;i<2;i++){
        const name='coat'+coat+'-'+view+'-'+(i?'b':'a')+'.webp';
        report.files[name]=write(name,pair[i].toBuffer('image/webp',97));
      }
      await new Promise(resolve=>setTimeout(resolve,48));
    }
  }
  const html=fs.readFileSync(path.join(__dirname,'page.html'),'utf8').replaceAll('@@REVISION@@',revision);
  report.page=write('index.html',Buffer.from(html));
  write('report.json',Buffer.from(JSON.stringify(report,null,2)+'\n'));
  console.log(revision,'• 2 coat patterns × 6 angles and scales × 2 treatments. Gallery only.');
  return report;
}
module.exports={build,dir,views,write};
if(require.main===module)build().catch(e=>{console.error(e);process.exitCode=1});
