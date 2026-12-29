'use strict';
// A private cover plate rendered from the same nine fitting-room records.
// The landscape, haze, parading columns and equipment study are illustrative.
const {archive,resources,storeFile,lineup}=require('./studio.cjs');
const {render}=require('./raster.cjs');
const {createCanvas}=require('@napi-rs/canvas');
const os=require('node:os');
const {digest}=require('../../coordination/variant.cjs');
const width=2304,height=1120;
function dice(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function sky(g,rnd){
  const noise=Float32Array.from({length:65536},rnd),t=x=>x*x*(3-2*x);
  const mix=(a,b,k)=>a*(1-k)+b*k,at=(i,j)=>noise[(i&255)+((j&255)<<8)];
  function sample(x,y){
    const i=x|0,j=y|0,u=t(x-i),v=t(y-j);
    return mix(mix(at(i,j),at(i+1,j),u),mix(at(i,j+1),at(i+1,j+1),u),v);
  }
  const base=createCanvas(width/2,height/2),bg=base.getContext('2d'),img=bg.createImageData(base.width,base.height);
  for(let j=0,p=0;j<base.height;j++)for(let i=0;i<base.width;i++,p+=4){
    const y=j/base.height,x=i/base.width;
    const edge=Math.abs(x-.654),lift=Math.max(0,1-(edge*1.32)**2-(y-.45)**2*1.64);
    const u=2.63*x+1.2,v=1.8*y+.5+.36*x;
    let m=0;
    const warp=sample(u*1.4,v*1.4)*.5;
    for(let k=0,f=1,gain=.57;k<8;k++,f*=2.08,gain*=.509)
      m+=gain*sample(f*(u+.19*warp),f*(v+.3*warp));
    const glow=lift*Math.min(1,y*1.16+.04),mist=Math.min(1,Math.max(0,(m-.27)*1.68*lift));
    img.data[p]=24+glow*159+mist*91;
    img.data[p+1]=46+glow*121+mist*80;
    img.data[p+2]=63+glow*83+mist*63;
    img.data[p+3]=255;
  }
  bg.putImageData(img,0,0);g.drawImage(base,0,0,width,height);
  for(let i=0;i<10;i++){
    const x=440+rnd()*430,y=230+rnd()*248,n=4+rnd()*11;
    g.save();g.translate(x,y);g.rotate((rnd()-.4)*.75);
    g.fillStyle='rgba(23,38,44,.66)';g.beginPath();
    g.moveTo(-n,-n/3);g.quadraticCurveTo(-n/3,-n/3,0,0);
    g.quadraticCurveTo(n/3,-n/2,n,-n/4);g.quadraticCurveTo(n/3,-n/3,0,.18*n);
    g.quadraticCurveTo(-n/3,-n/4,-n,-n/3);g.fill();g.restore();
  }
}
function haze(g,x,y,w,h,rgb,alpha){
  const grad=g.createRadialGradient(0,0,.01,0,0,1);
  grad.addColorStop(0,'rgba('+rgb+','+alpha+')');grad.addColorStop(1,'rgba('+rgb+',0)');
  g.save();g.translate(x,y);g.scale(w,h);g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore();
}
function men(g,rnd){
  for(let i=0;i<5;i++){
    const size=34+18*i;
    g.fillStyle=g.strokeStyle='rgba(18,35,47,'+(.19+i*.059)+')';
    for(let x=-40;x<width+40;x+=size*(.8+rnd()*.3)){
      const y=680+i*49+rnd()*24+24*Math.sin(x/356);
      g.save();g.translate(x,y);g.scale(size/60,size/60);g.beginPath();
      g.moveTo(-18,17);g.lineTo(-12,9);g.lineTo(-14,-5);g.lineTo(-30,-10);
      g.lineTo(-12,-20);g.lineTo(13,-20);g.lineTo(30,-10);
      g.lineTo(12,-5);g.lineTo(13,9);g.lineTo(32,19);g.lineTo(43,260);g.lineTo(-41,260);g.closePath();g.fill();
      g.translate(-20,44);g.rotate(-.25+.27*rnd());g.lineWidth=3.9;
      const y1=-111-36*rnd();g.beginPath();g.moveTo(0,78);g.lineTo(0,y1);g.stroke();
      g.lineWidth=1.5;g.beginPath();g.moveTo(0,y1);g.lineTo(4,y1);g.lineTo(4,y1-(rnd()<.17?170:44));g.stroke();g.restore();
    }
    for(let j=0;j<8;j++)haze(g,rnd()*width,733+i*57+rnd()*70,260+rnd()*450,81+rnd()*85,'220,198,159',.21);
  }
}
async function build(){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL);}catch{}
  const {files,revision}=archive(),make=resources(files),rnd=dice(17751712);
  const plate=createCanvas(width,height),g=plate.getContext('2d');
  sky(g,rnd);men(g,rnd);haze(g,1150,277,793,710,'255,220,147',.54);
  const rows=[
    // id, centre of chest, approximate hat top, pixels per metre, turn, haze
    ['pike',2222,356,460,-35,.24],
    ['ensign',857,470,380,24,.15],
    ['fife',667,560,371,18,.2],
    ['rank',2048,393,536,1,.13],
    ['corporal',1077,320,646,-30,.04],
    ['drum',1812,298,660,26,.04],
    ['captain',1440,185,791,-17,0]
  ];
  for(const [id,x,top,zoom,deg,fog] of rows){
    const {faces,maps,ground}=make(lineup.find(r=>r.id===id));
    const w=Math.round(zoom*(id==='ensign'?3.45:2.1));
    const cy=ground+1.94+(top-height/2)/zoom;
    const body=render(faces,maps,{w,h:height,zoom,cy,angle:deg*Math.PI/180});
    g.save();g.shadowColor='rgba(5,12,20,.47)';g.shadowBlur=30;g.shadowOffsetX=15;g.shadowOffsetY=15;
    g.drawImage(body,Math.floor(x-w/2),0);g.restore();
    if(fog)haze(g,x,top+400,zoom*1.42,740,'244,222,185',fog);
    await new Promise(resolve=>setTimeout(resolve,40));
  }
  for(let i=0;i<18;i++)haze(g,rnd()*width,1090+rnd()*92,200+rnd()*430,80+rnd()*164,'19,33,42',.34);
  const frame=g.getImageData(0,0,width,height),pixels=frame.data;
  for(let i=0;i<pixels.length;i+=4){
    const n=(rnd()+rnd()-1)*12;
    pixels[i]=pixels[i]*.99+5+n;pixels[i+1]=pixels[i+1]*.975+6+n;pixels[i+2]=pixels[i+2]*.942+7+n;
  }
  g.putImageData(frame,0,0);
  const webp=plate.toBuffer('image/webp',93);
  storeFile('field.webp',webp);
  const thumb=createCanvas(1152,560);thumb.getContext('2d').drawImage(plate,0,0,1152,560);
  const png=thumb.toBuffer('image/png');
  storeFile('field.png',png);
  storeFile('field.json',JSON.stringify({revision,webp:digest(webp),png:digest(png)},null,2)+'\n');
  console.log('Uppland cover • '+revision);
}
if(require.main===module)build().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={build};
