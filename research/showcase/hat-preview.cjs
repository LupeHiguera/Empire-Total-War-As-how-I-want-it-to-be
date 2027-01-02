'use strict';
// Use the exact same head, hat, pose and materials as the comparison viewer.
// Move the camera around the whole figure. Never swivel only the head joint.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const {local}=require('../company/local.cjs');
const {render}=require('./raster.cjs');
const {load}=require('./paint/loupe.cjs');
const {fit,revision}=load();
function portrait(head,degrees){
  const {faces,maps}=fit(1,head,head===2?'braid':'plain');
  return render(faces,maps,{w:1280,h:1060,zoom:2210,cy:1.76,angle:degrees*Math.PI/180});
}

const canvas=createCanvas(1280,710),g=canvas.getContext('2d');
const ivory='#f6efe0',brass='#d9b576',gold='#b5935b';
function label(x,y,text,font,colour,align='left'){
  g.fillStyle=colour;g.font=font;g.textAlign=align;g.fillText(text,x,y);
}
g.fillStyle='#101e29';g.fillRect(0,0,1280,710);
label(34,44,'Uppland','31px Georgia',ivory);
label(184,42,'SWEDISH  LINE  INFANTRY','bold 15px Segoe UI',brass);
label(1247,42,'MODEL PREVIEW    /    LOD 1','bold 15px Segoe UI','#bac6cc','right');
for(const i of [0,1]){
  const x=i*640,mid=x+320;
  const sky=g.createRadialGradient(mid,300,30,mid,330,450);
  sky.addColorStop(0,'#829399');sky.addColorStop(.55,'#475e68');sky.addColorStop(1,'#1a2c39');
  g.fillStyle=sky;g.fillRect(x,70,640,530);
  const portraitImage=portrait(i+1,i?17:-14);
  g.drawImage(portraitImage,x,70,640,530);
  label(mid,650,i?'Corporal':'Musketeer','34px Georgia',ivory,'center');
  label(mid,682,i?'STOCK HEAD 02     /     PALE HAT BRAID':'STOCK HEAD 01     /     PLAIN BRIM','bold 15px Segoe UI',brass,'center');
}
g.fillStyle=gold;
g.fillRect(0,69,1280,1);g.fillRect(0,600,1280,1);g.fillRect(639,69,1,616);
const out=path.join(local,'showcase/field-hat.png');
for(const dir of [local,path.dirname(out)])assert(fs.lstatSync(dir).isDirectory());
const stat=fs.lstatSync(out,{throwIfNoEntry:false});
if(stat)assert(stat.isFile()&&stat.nlink===1);
fs.writeFileSync(out,canvas.toBuffer('image/png'));
console.log(revision,out);
