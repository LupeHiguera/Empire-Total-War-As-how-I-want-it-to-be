'use strict';
// A reading copy. The separately exported wire and protection maps stay 1:1.
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const fs=require('node:fs'),path=require('node:path');
const {out}=require('./build.cjs');
async function preview(){
  const atlas=await loadImage(path.join(out,'UV-guide.png'));
  const sheet=createCanvas(1440,1030),g=sheet.getContext('2d');
  const gold='#e8bc74',ivory='#f7f0df',grey='#afc2ca',navy='#101e29',blue='#6ed5f4',green='#69d8b0',red='#f66f6a';
  function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h)}
  function text(x,y,s,font,c=ivory,align='left'){
    g.font=font;g.fillStyle=c;g.textAlign=align;g.fillText(s,x,y);
  }
  function grid(x,y,w,h,step){
    rect(x,y,w,h,'#162d3c');
    for(let i=x;i<x+w;i+=step)rect(i,y,1,h,'#213b4a');
    for(let j=y;j<y+h;j+=step)rect(x,j,w,1,'#213b4a');
  }
  const small='bold 16px Segoe UI',mono='18px Consolas';
  rect(0,0,1440,1030,navy);
  text(48,48,'UPPLAND    /    SWEDISH LINE INFANTRY',small,gold);
  text(46,111,'Stock face UV guides','52px Georgia');
  text(1392,61,'PHOTOSHOP     /     RGB  8-BIT',small,gold,'right');
  text(1392,102,'15 layers    ·    4 blank paint layers','21px Segoe UI',grey,'right');
  rect(48,143,1344,1,'#846e4e');
  for(let i=0;i<4;i++){
    const x=48+(i%2)*510,y=211+Math.floor(i/2)*377;
    const mask=await loadImage(path.join(out,'Select-0'+(i+1)+'.png'));
    text(x,y-18,'Head 0'+(i+1),'27px Georgia');
    text(x+480,y-19,'Y   '+String(192*i).padStart(3,'0')+' – '+String(192*i+191).padStart(3,'0'),mono,grey,'right');
    grid(x,y,480,288,24);
    const piece=createCanvas(320,192),p=piece.getContext('2d');
    p.drawImage(mask,704,192*i,320,192,0,0,320,192);
    p.globalCompositeOperation='source-in';p.fillStyle=green;p.fillRect(0,0,320,192);
    g.globalAlpha=.25;g.drawImage(piece,x,y,480,288);g.globalAlpha=1;
    g.drawImage(atlas,704,192*i,320,192,x,y,480,288);
  }
  const x=1104;
  text(x,193,'Full sheet','27px Georgia');
  text(1392,192,'1024 × 1024',mono,grey,'right');
  grid(x,211,288,288,18);
  g.drawImage(atlas,x,211,288,288);
  g.strokeStyle=gold;g.lineWidth=1.5;g.strokeRect(x+198,211,90,216);
  text(x,535,'X   704 – 1023',mono,gold);
  text(x,565,'Y   000 – 767',mono,gold);
  rect(x,591,288,1,'#52606a');
  text(x,640,'Guide layers','27px Georgia');
  for(const [i,[c,name]] of [[blue,'Wire at LOD 1'],[gold,'UV boundaries'],[red,'Protect eyes and lids'],[green,'Safe paint blocks']].entries()){
    rect(x,671+i*54,18,18,c);
    text(x+36,688+i*54,name,'20px Segoe UI',ivory);
  }
  rect(48,922,1344,1,'#846e4e');
  text(48,980,'Ctrl-click a Select thumbnail, then brush on the matching Paint layer.','23px Segoe UI');
  text(1392,977,'PREVIEW ONLY    /    USE THE PSD AT 1:1',small,gold,'right');
  fs.writeFileSync(path.join(out,'preview.png'),sheet.toBuffer('image/png'));
}
preview().catch(e=>{console.error(e.message);process.exitCode=1});
