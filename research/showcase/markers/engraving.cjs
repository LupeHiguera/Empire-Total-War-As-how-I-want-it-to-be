'use strict';
// Small vector engravings for the information plate. The player-facing card
// uses a separate hand-fitted pixel design so its letters survive at 66 px.
const assert=require('node:assert/strict');
const alphabet={
  1:['124047','1777'],
  2:['02106072740777'],
  5:['70000353647476671706'],
  7:['7000','7027'],
  A:['07304077','1565'],
  D:['07005071765707'],
  E:['70000777','0363'],
  G:['71601001061767767444'],
  I:['1070','4047','1777'],
  K:['0007','7004','2377'],
  M:['070034447077'],
  N:['07007770'],
  P:['07006071736404'],
  R:['07006071736404','4477'],
  S:['716010010213637476671706'],
  T:['0070','4047'],
  U:['000617677670']
};
function engrave(src,card,palette){
  const {w,h}=src,pixels=Buffer.from(src.pixels);
  assert.equal(w,280);assert.equal(h,300);
  const zoom=4,ox=44,oy=172,bw=192,bh=76,sw=bw*zoom,sh=bh*zoom;
  const grid=new Uint8Array(sw*sh);
  const first=card.battalion==='I';
  const {ink,metal,paper,navy}=palette;
  const colours=[null,ink,metal,first?navy:paper,first?paper:navy,first?metal:navy];
  function span(y,left,right,c){
    const x1=Math.max(0,Math.ceil((left-ox)*zoom-.5));
    const x2=Math.min(sw,Math.ceil((right-ox)*zoom-.5));
    if(y>=0&&y<sh&&x1<x2)grid.fill(c,y*sw+x1,y*sw+x2);
  }
  function poly(c,...points){
    const ys=points.filter((v,i)=>i%2),lo=Math.floor((Math.min(...ys)-oy)*zoom),hi=Math.ceil((Math.max(...ys)-oy)*zoom);
    for(let k=lo;k<hi;k++){
      const y=oy+(k+.5)/zoom,xs=[];
      for(let i=0;i<points.length;i+=2){
        const j=(i+2)%points.length;
        const x1=points[i],x2=points[j],y1=points[i+1],y2=points[j+1];
        if((y1>y)!==(y2>y))xs.push(x1+(x2-x1)*(y-y1)/(y2-y1));
      }
      xs.sort((a,b)=>a-b);
      for(let i=0;i<xs.length;i+=2)span(k,xs[i],xs[i+1],c);
    }
  }
  function disc(x,y,r,c){
    const lo=Math.floor((y-r-oy)*zoom),hi=Math.ceil((y+r-oy)*zoom);
    for(let k=lo;k<hi;k++){
      const dy=oy+(k+.5)/zoom-y;
      const dx=Math.sqrt(Math.max(0,r*r-dy*dy));
      span(k,x-dx,x+dx,c);
    }
  }
  function line(x,y,u,v,width,c){
    const d=Math.hypot(u-x,v-y);
    if(!d)return;
    const a=(v-y)*width/2/d,b=(x-u)*width/2/d;
    poly(c,x-a,y-b,x+a,y+b,u+a,v+b,u-a,v-b);
    disc(x,y,width/2,c);disc(u,v,width/2,c);
  }
  function body(n,c){
    const l=53+n,r=w-l,t=180+n,b=220-n;
    poly(c,l+10,t,r-10,t,r,t+10,r,b-10,r-10,b,l+10,b,l,b-10,l,t+10);
  }
  // Narrow caption beneath the number and emblem.
  for(const [n,c] of [[0,1],[1.5,2],[2.5,3]]){
    poly(c,65+n,215,215-n,215,215-n,235-n,209-n,241-n,71+n,241-n,65+n,235-n);
  }
  const label=String(card.year)+' '+card.role.toUpperCase(),pitch=label.length>13?9:10;
  const scale=(pitch-3)/7;
  for(const [index,char] of [...label].entries()){
    const x=(280-(label.length-1)*pitch)/2+pitch*index-(pitch-3)/2;
    if(char===' '){disc(x+3,229.5,1.5,5);continue;}
    for(const stroke of alphabet[char]){
      let last=null;
      for(let j=0;j<stroke.length;j+=2){
        const pt=[x+scale*Number(stroke[j]),224+1.48*Number(stroke[j+1])];
        if(last)line(...last,...pt,1.28,4);
        last=pt;
      }
    }
  }
  body(0,1);body(1.7,2);body(3.1,3);
  for(const x of [64,216]){
    disc(x,200,3.25,5);disc(x,200,1.5,3);
  }
  // Roman serifs.
  function stem(x){
    poly(4,x-6,188,x+6,188,x+6,189.5,x+2,190.5,x+2,209.5,x+6,210.5,x+6,212,
      x-6,212,x-6,210.5,x-2,209.5,x-2,190.5,x-6,189.5);
  }
  for(const x of first?[92]:[84.5,99.5])stem(x);
  if(card.position==='Left'){
    stem(183);poly(4,182,212,198,212,199,205,197.5,205,194,209.5,183,209.5);
  }else if(card.position==='Centre'){
    disc(188,200,12.5,4);disc(189,200,10,3);
    poly(3,195,193,206,189,206,211,195,207);
    poly(4,196,188,198,187,198,195,196.5,195,194,190);
    poly(4,196,212,198,213,198,205,196.5,205,194,210);
  }else{
    stem(182);
    poly(4,181,188,190,188,194,189,197,192,197,196,195,199,191,201,198,210,202,211,202,212,195,212,
      187,201,182,201,182,199,189,199,192,197,193,194,192,191.5,189,190,182,190);
  }
  // A weapon silhouette in a ruled roundel.
  disc(140,200,18,5);disc(140,200,16.9,3);
  if(card.role==='Muskets'){
    line(133,205,150,188.5,2.3,4);
    poly(4,126.5,207.5,132,205,135,201,139,201,133,208,130,213);
    line(137,200,135,197,1.6,4);
    line(139,201,141,202,1.2,4);
    line(141,202,138,205,1.2,4);
    line(138,205,136,204,1.2,4);
    line(145,191,150,196,1.4,4);
    line(149,195,154,190,1.4,4);
  }else if(card.role==='Pikes'){
    line(140,196,140,214,2.6,4);
    poly(4,140,184,145,196,140,201,135,196);
    line(140,190,140,197,1,3);
    line(135,202,145,202,1.6,4);
    line(137,206,143,206,1.4,4);
  }else{
    disc(140,205,8.4,4);disc(137,202.5,1.6,3);
    line(136,196,144,196,2,4);
    poly(4,137,195,132,191,132,187,136,191,139,185,141,191,147,186,146,191,143,195);
  }
  for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){
    const dst=((y+oy)*w+ox+x)*4;
    if(pixels[dst+3]<244)continue;
    const weights=[0,0,0,0,0,0];
    for(let y1=0;y1<zoom;y1++)for(let x1=0;x1<zoom;x1++)weights[grid[(y*zoom+y1)*sw+x*zoom+x1]]++;
    if(weights[0]===zoom*zoom)continue;
    for(let i=0;i<3;i++){
      let sum=pixels[dst+i]*weights[0];
      for(let k=1;k<6;k++)sum+=colours[k][i]*weights[k];
      pixels[dst+i]=Math.round(sum/(zoom*zoom));
    }
  }
  return {...src,pixels};
}
module.exports={engrave};
