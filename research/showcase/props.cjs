'use strict';
// Original scale props for the local dressing room. These simple cylinders,
// tapers and cloth panels are separate from the equipment Empire attaches.
const {add,cross,unit}=require('./raster.cjs');
const wood=[119,69,36],iron=[81,87,90,85],gold=[212,155,60,115],steel=[189,196,197,150];
const hide=[221,201,154],blue=[24,59,91],leather=[53,37,28],oak=[154,103,56];
function props(group,role){
  const sub=(a,b)=>add(a,b,-1),v=(p,n)=>[...p,0,0,...n,1,0,0,0,1,0];
  const triangle=(a,b,c,pigment)=>{const t=[a,b,c];t.pigment=pigment;group.push(t);};
  function rod(a,b,r,col,s=r,count=12){
    const z=unit(sub(b,a)),x=unit(cross(z,Math.abs(z[0])>.95?[0,0,1]:[1,0,0])),y=cross(x,z);
    const n=i=>add(x.map(q=>q*Math.cos(2*Math.PI*i/count)),y,Math.sin(2*Math.PI*i/count));
    for(let i=0;i<count;i++){
      const l=n(i),h=n(i+1);
      const aa=add(a,l,r),ab=add(a,h,r),ba=add(b,l,s),bb=add(b,h,s);
      triangle(v(aa,l),v(ab,h),v(ba,l),col);triangle(v(ab,h),v(bb,h),v(ba,l),col);
      const cap=z.map(q=>-q);
      triangle(v(a,cap),v(aa,cap),v(ab,cap),col);
      triangle(v(b,z),v(ba,z),v(bb,z),col);
    }
  }
  const between=(a,b,t)=>add(a,sub(b,a),t);
  if(role==='drum'){
    const center=[.18,1.04,.372],axis=unit([-.30,1,-.09]);
    const right=unit(cross(axis,[0,0,1])),side=cross(axis,right);
    const cylinder=(a,b,r,s)=>rod(add(center,axis,a),add(center,axis,b),r,s,r,36);
    cylinder(-.166,.166,.213,blue);
    for(const j of [1,-1]){
      cylinder(j*.159,j*.194,.224,gold);cylinder(j*.17,j*.181,.225,blue);
      cylinder(j*.194,j*.196,.211,hide);
    }
    const p=(angle,r,h)=>add(add(add(center,right,r*Math.cos(angle)),side,r*Math.sin(angle)),axis,h);
    for(let i=0;i<14;i++){
      const a=2*i*Math.PI/14;
      for(const sign of [1,-1])rod(p(a,.218,.162),p(a+sign*Math.PI/14,.218,-.162),.0038,hide,.0038,6);
      rod(p(a,.218,.16),p(a,.218,.19),.006,gold);
      rod(p(a,.217,.1),p(a,.217,.054),.016,leather,.012);
    }
    for(const [hand,tip] of [[[.425,1.425,.19],[.21,1.245,.355]],[[-.045,1.48,.377],[.086,1.37,.41]]]){
      rod(between(hand,tip,-.32),tip,.011,oak,.006);rod(tip,between(hand,tip,1.06),.009,wood);
    }
  }else if(role==='fife'){
    const a=[.013,1.766,.169],b=[-.425,1.674,.167];
    rod(a,b,.012,oak);
    for(const r of [.01,.075,.88,.98])rod(between(a,b,r),between(a,b,r+.021),.0135,gold);
    for(const t of [.29,.355,.42,.595,.666,.737]){
      const f=between(a,b,t);rod(f,add(f,[0,.003,.013]),.0034,leather);
    }
  }else if(role==='ensign'){
    rod([0,.09,.397],[0,3.62,.397],.019,oak);
    rod([0,3.62,.397],[0,3.81,.397],.041,gold,.001);
    const w=60,h=36;
    const cloth=(i,j)=>{
      const u=i/w,t=j/h;
      const wave=8*u+2*t,d=.19*u*Math.sin(wave);
      return v([1.48*u,3.55-1.19*t-.21*u+.12*u*Math.cos(wave),.397+d],unit([-.8*u*Math.cos(wave),.18*u*Math.sin(wave),1]));
    };
    for(let i=0;i<w;i++)for(let j=0;j<h;j++){
      const col=(i>=16&&i<24)||(j>=15&&j<21)?[250,190,64]:[27,71,126];
      const a=cloth(i,j),b=cloth(i+1,j),c=cloth(i+1,j+1),d=cloth(i,j+1);
      triangle(a,b,c,col);triangle(a,c,d,col);
    }
  }else if(role==='captain'||role==='lieutenant'){
    rod([-.29,1.10,.059],[-.29,.87,.059],.016,leather);
    rod([-.39,.88,.059],[-.19,.88,.059],.012,gold);
    rod([-.29,.875,.059],[-.63,.051,.105],.016,steel,.002);
    rod([-.29,1.10,.059],[-.29,1.14,.059],.022,gold);
    rod([-.38,.88,.059],[-.336,1.072,.059],.007,gold);
    rod([-.336,1.072,.059],[-.29,1.106,.059],.007,gold);
  }else if(role==='pike'){
    rod([-.19,.01,.224],[.08,5.04,.25],.018,wood,.013);
    rod([.08,5.04,.25],[.083,5.1,.25],.019,iron,.029);
    rod([.083,5.1,.25],[.095,5.34,.25],.029,steel,.001);
  }else{
    const point=(d,x=0,y=0)=>[.223-.021*d+x,1.346+.963*d,.036-.269*d-y];
    const part=(a,b,r,m,x=0,y=0,tip)=>rod(point(a,x,y),point(b,x,y),r,m,tip);
    part(-.426,-.14,.052,wood,0,0,.033);part(-.433,-.414,.052,gold);
    part(-.14,.94,.032,wood,0,0,.018);part(-.12,1.035,.016,iron,.022,-.016);
    for(const h of [-.09,.32,.63,.88])part(h,h+.022,.029,gold,.009,-.006);
    part(-.13,.035,.017,steel,0,-.029);part(-.044,.037,.012,iron,.025,-.036,.009);
    part(.985,1.055,.019,steel,.022,-.016);
    rod(point(1.04,.02,-.016),point(1.066,.058,-.016),.009,iron);
    part(1.066,1.39,.009,steel,.058,-.016,.0006);
    rod([.235,1.26,.056],[.25,.98,-.07],.017,wood);
    rod([.23,1.06,.07],[.277,1.049,-.137],.011,gold);
    rod([.25,1.03,-.07],[.31,.25,-.536],.019,leather,.013);
    rod([.31,.25,-.536],[.312,.21,-.56],.016,gold,.008);
    if(role==='gren'){
      rod([-.224,1.075,.132],[-.224,1.25,.132],.06,leather);
      rod([-.224,1.24,.132],[-.224,1.266,.132],.062,gold);
    }
  }
}
module.exports={props};
