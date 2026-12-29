'use strict';
// Show each installed model option on the same unmodified head at one scale.
// Hide long weapons so the barrel does not obscure the side and rear views.
const assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const {render}=require('../raster.cjs');
const {digest}=require('../../../coordination/variant.cjs');
function plate(make,base){
  const w=1680,h=1210,cv=createCanvas(w,h),g=cv.getContext('2d');
  const ink='#f6edda',gold='#e4bf74',cool='#bfd4dd';
  const text=(s,x,y,size,c=ink,font='Georgia',align='left')=>{
    g.fillStyle=c;g.font=size+'px '+font;g.textAlign=align;g.fillText(s,x,y);
  };
  const rule=y=>{g.fillStyle='#456071';g.fillRect(56,y,1568,1)};
  g.fillStyle='#091c29';g.fillRect(0,0,w,h);
  text('S V E A     /     U P P L A N D S   R E G E M E N T E',56,52,18,gold,'Segoe UI');
  text('Two grenadier caps',54,120,62);
  text('1775     /     MODEL STUDY',1624,58,22,gold,'Segoe UI','right');
  text('Same original head, light and scale',1624,110,27,cool,'Georgia','right');
  rule(149);
  const angles=[0,82,-164],labels=['FRONT','PROFILE','BACK'],checks=[];
  for(const [i,label] of labels.entries())text(label,312+i*528,192,20,cool,'Segoe UI','center');
  for(const hat of [1,2]){
    const {faces,maps,used,ground}=make({...base,hat});
    assert(used.includes('Head03')&&used.includes('Euro_Grenadiers_hat0'+hat));
    const body=faces.filter(t=>!t.pigment);assert(body.length&&body.length<faces.length);
    for(const [i,deg] of angles.entries()){
      const x=56+i*528,y=214+(hat-1)*440;
      const bg=g.createRadialGradient(x+250,y+200,35,x+260,y+200,346);
      bg.addColorStop(0,'#607c89');bg.addColorStop(.62,'#304e60');bg.addColorStop(1,'#152d3d');
      g.fillStyle=bg;g.fillRect(x,y,512,422);
      const fitted=render(body,maps,{w:512,h:422,zoom:895,cy:1.875+ground,angle:deg*Math.PI/180});
      // Keep the full silhouette in view, including the top of the plate.
      const alpha=fitted.getContext('2d').getImageData(0,0,512,422).data;
      const visible=y=>alpha.some((a,n)=>n<512*4*y&&n%4===3&&a>0);
      assert(!visible(20)&&visible(60),'Check the top of the cap');
      checks.push(digest(fitted.toBuffer('image/png')));
      g.drawImage(fitted,x,y);
      if(!i){
        g.fillStyle='#0b2231';g.fillRect(x+17,y+18,86,44);
        text('CAP 0'+hat,x+60,y+47,19,gold,'Segoe UI','center');
      }
    }
  }
  assert.equal(new Set(checks).size,6);
  rule(1100);
  text('The two front ornaments and the bands around the crown differ.',56,1143,30,ink);
  text('Neither ornament has been verified for Uppland in 1775.',56,1182,24,gold,'Segoe UI');
  text('Local fitting   /   Both options come from the installed model',1624,1182,22,cool,'Segoe UI','right');
  return cv.toBuffer('image/png');
}
module.exports={plate};
