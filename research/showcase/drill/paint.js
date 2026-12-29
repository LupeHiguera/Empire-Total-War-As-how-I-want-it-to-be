'use strict';
// Original overhead symbols. Work at a fixed aspect ratio, cache the field,
// and redraw only while the clock or inspection point changes.
const Parade=(()=>{
  const W=1176,H=660;
  const {ease,noise,pose,clamp}=Drill;
  function painter(g){
    function circle(x,y,r,c){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fill();}
    function oval(x,y,w,h,c,a=0){g.fillStyle=c;g.beginPath();g.ellipse(x,y,w,h,a,0,2*Math.PI);g.fill();}
    function line(x,y,u,v,c,w=1){
      g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
    }
    function poly(c,...v){
      g.fillStyle=c;g.beginPath();g.moveTo(v[0],v[1]);
      for(let i=2;i<v.length;i+=2)g.lineTo(v[i],v[i+1]);g.closePath();g.fill();
    }
    return {circle,oval,line,poly};
  }
  function scenery(){
    const layer=document.createElement('canvas');
    layer.width=W;layer.height=H;
    const g=layer.getContext('2d',{alpha:false}),{oval,line,circle}=painter(g);
    const grass=g.createLinearGradient(0,H,W*.35,0);
    grass.addColorStop(0,'#6e845e');grass.addColorStop(.45,'#96a16a');grass.addColorStop(1,'#b2ad72');
    g.fillStyle=grass;g.fillRect(0,0,W,H);
    g.lineCap='round';
    for(let i=0;i<390;i++){
      const x=W*noise(i),y=H*noise(i+132);
      oval(x,y,18+noise(i+98)*117,4+22*noise(i+42),i%2?'#dfeab212':'#333b2710',-.17);
    }
    // Old wheel tracks in the grass.
    for(let i=0;i<2;i++){
      const x=166+i*27;
      g.strokeStyle='#caba8131';g.lineWidth=12;
      g.beginPath();g.moveTo(x,680);g.bezierCurveTo(x+81,475,x-84,224,x+75,-10);g.stroke();
    }
    for(let i=0;i<4800;i++){
      const x=W*noise(i*2),y=H*noise(i*2+1);
      const c=['#edf0b939','#5462383d','#34473333','#ffffe32a'][i%4];
      line(x,y,x+noise(i+94)*4,y-noise(i+313)*3,c,1.4);
      if(i%21===0){
        line(x-1,y,x-3,y-6,c,1.6);line(x,y,x+2,y-7,c,1.6);
        line(x,y,x+6,y-4,c,1.6);
      }
    }
    for(let i=0;i<50;i++){
      const x=noise(i*47)*W,y=noise(i*59)*H;
      for(let j=0;j<5;j++)circle(x+noise(i+j)*10,y+noise(9*i+j)*10,1.25,j%3?'#ded886a3':'#fbf7dac0');
    }
    function tree(x,y,s){
      g.save();g.translate(x,y);g.scale(s,s);
      oval(14,18,37,33,'#172f2360');
      for(let i=0;i<18;i++){
        const a=2.4*i,d=27-i*1.4;
        const u=Math.cos(a)*d,v=Math.sin(a)*d,r=9+noise(i+13)*11;
        circle(u+4,v+4,r,'#31472e');circle(u,v,r,['#49663c','#586e3d','#516535'][i%3]);
        circle(u-4,v-4,.7*r,['#607e45','#718442','#798a45'][i%3]);
        circle(u-5,v-7,3,'#bac27072');
      }
      g.restore();
    }
    for(const sign of [-1,1]){
      const base=sign<0?5:W-5;
      for(let k=0;k<13;k++){
        const y=k*55-9,x=base-sign*(noise(k+34*sign)*38-9);
        if(k===4||k===5)continue;
        tree(x,y,.68+noise(k*3+sign*11)*.65);
      }
      for(let k=0;k<7;k++){
        const x=base-sign*(39+Math.sin(k*.48)*21),y=k*36+170;
        line(x,y,x+sign*7,y+34,'#302e22a3',5);line(x-1,y,x+sign*7-1,y+32,'#af935e',2);
        circle(x,y,4,'#372f26');circle(x-1,y-1,3,'#d5b277');
      }
    }
    const light=g.createRadialGradient(W*.51,H*.48,115,W*.51,H*.48,655);
    light.addColorStop(0,'#ffe9bb04');light.addColorStop(.76,'#1b3b2515');light.addColorStop(1,'#17322492');
    g.fillStyle=light;g.fillRect(0,0,W,H);
    return layer;
  }
  function make(canvas){
    const art=scenery(),g=canvas.getContext('2d',{alpha:false});
    const {circle,oval,line,poly}=painter(g);
    const hits=[];
    function at(x,y,r,key,title,note){hits.push({x,y,r,key,title,note});}
    function hat(trim,mark){
      poly('#141c23',-9,-6,0,-3,9,-6,7,2,0,7,-7,2);
      line(-8,-5,0,6,trim,1.4);line(0,6,8,-5,trim,1.4);
      oval(0,-2,5,3,'#30353b');circle(5,0,1.7,mark);
    }
    function rider(x,y,i,t,closing){
      const pace=4.3*i+128*t,swing=Math.sin(pace)*closing;
      const dark=i%4===0?'#635041':i%4===1?'#3c3027':i%4===2?'#735034':'#6a3c28';
      const coat=i%4===0?'#c1aa8c':i%4===1?'#5c4939':i%4===2?'#a37350':'#8e5337';
      const edge='#352824';
      g.save();g.translate(x,y);g.rotate(.026*closing*Math.sin(pace*.42));
      oval(6,5,20,31,'#132c284f',-.1);
      line(0,-18,Math.sin(pace*.4)*4,-34+2*swing,edge,6);
      for(const sign of [-1,1]){
        line(9*sign,-11,11*sign,-23+7*sign*swing,edge,5);
        line(8*sign,10,10*sign,21+8*sign*swing,edge,5);
        circle(10*sign,21+8*sign*swing,2.7,'#26231d');
      }
      oval(0,-2,13,25,edge);oval(-1,-4,11.8,22,dark);
      oval(-2,-13,8,8,coat);
      poly('#801f1a',-14,-13,14,-13,14,11,0,15,-14,11);
      line(-13,-12,13,-12,'#ddaf56',2);
      oval(0,16,9,17,dark);oval(-1,19,7,13,coat);
      oval(0,28,6,5,edge);line(0,6,-2,19,edge,4);
      line(-6,23,6,23,'#d9b680',2);
      for(const s of [-1,1]){
        line(7*s,5,7*s,21,'#4d3523',1.3);
        line(9*s,-4,14*s,5,'#221f22',4);
        oval(12*s,3,2.9,5,'#272329');
      }
      oval(0,-1,13,8,'#591e1d');oval(-1,-3,11,6.5,'#b94130');
      line(-7,-6,7,0,'#f4e4bc',2.3);
      line(-10,0,-13,9,'#b9422c',5);
      line(-13,8,-18+3*swing,30,'#d7dadd',2.6);line(-16,11,-9,12,'#e6b140',2);
      line(9,0,6,9,'#bd412b',5);
      g.save();g.rotate(Math.PI);hat('#edc870','#cb442b');g.restore();g.restore();
      at(x,y,25,'r'+i,'Cavalry','Illustrative riders. Contact follows the selected pace regardless of fire.');
    }
    function infantry(p,m,t,f,effects){
      const {x,y,step,kneel,rush,shot,fold}=f;
      const bob=Math.sin(t*151+m.id*7)*step,compact=1-fold*.2;
      const pike=m.pike,turn=(noise(m.id+12)-.5)*step;
      const status=Drill.state(p,m,t);
      const raised=!pike&&(status==='Still loading'||status==='Reloading');
      const angle=pike ? .3*(1-ease(t,.29,.51)):raised ? .77 : .44*step+.04*m.wing;
      const length=pike?65:raised?22:rush>.7?35:29;
      g.save();g.translate(x,y);g.rotate(turn);g.scale(compact,1);
      oval(4,kneel?4:5,11,kneel?6:10,'#1526185b');
      line(-3,0,-3,9+bob*4,'#27272a',4);line(3,0,3,9-bob*4,'#27272a',4);
      if(kneel)oval(0,6,9,4,'#eed294');
      const coat=m.gren?'#17628c':'#1f4e86';
      oval(0,0,11,8,'#0b2845');oval(-1,-1,9.5,6.5,coat);
      line(-7,3,5,-5,'#f8ead5',2);line(7,3,-4,-5,'#dfc596',2);
      oval(0,5,5,2.5,'#ad772d');
      line(-8,-2,-6,-9+3*bob,coat,5);line(8,-2,7,-8,coat,5);
      line(-7,-7,-5,-9,'#f4c355',3);line(6,-7,8,-8,'#f4c355',3);
      g.save();g.translate(8,-4);g.rotate(angle);
      line(0,10,0,-length,'#352d22',3.3);line(-.2,10,-.2,-length,pike?'#c99456':'#a6773c',1.7);
      if(!pike)line(0,-11,0,-length,'#afb5ad',1.9);
      if(pike||rush>.8)poly('#f6eaca',-2.2,-length+1,0,-length-8,2.2,-length+1);
      g.restore();
      if(m.gren){
        oval(0,0,7,7,'#112537');poly('#d1a144',-6,-1,0,-11,6,-1,5,5,-5,5);
        line(-3,0,3,0,'#283446',1.5);circle(0,-4,1.6,'#f9e896');
      }else hat(pike?'#fff1c1':'#e8c578','#f3d359');
      if(kneel)line(-6,10,6,10,'#fff7cd',2);
      g.restore();
      if(shot>=0&&shot<.17){
        effects.push({x:x+8*compact,y:y-33,age:shot,id:m.id});
      }
      at(x,y,15,'s'+m.id,m.role+' · rank '+(m.rank+1)+' · file '+(m.file+1),status+(m.shot!==null&&t>=m.shot?' · Fired once':''));
    }
    function staff(x,y,key,t,note){
      g.save();g.translate(x,y);
      oval(5,7,14,9,'#17291d57');
      line(-4,0,-4,9,'#282521',4);line(4,0,4,9,'#282521',4);
      const music=key==='Drummer'||key==='Fifer';
      oval(0,0,13,9,'#102841');oval(-1,-2,11,7,music?'#bb4931':'#1f5182');
      line(-8,5,8,-6,key==='Captain'?'#f1be4f':'#f5e3b3',3);
      if(key==='Drummer'){
        oval(-11,-5,10,9,'#733c24');circle(-11,-8,8,'#f0cb83');circle(-11,-8,6,'#ffeecc');
        line(0,0,-15,-10+Math.sin(115*t)*3,'#6d4022',2);
      }else if(key==='Fifer'){
        line(-12,-8,13,-12,'#593624',4);line(-12,-9,13,-13,'#f9d77b',2);
      }else if(key==='Ensign'){
        line(0,0,4,-48,'#3d2d21',4);line(1,0,5,-48,'#eac377',2);
        circle(5,-48,3.6,'#fad276');
        const sway=3*Math.sin(37*t);
        poly('#f1c26a',5,-44,21,-47+sway,43,-41,43,-15,21,-20+sway,3,-17);
        poly('#ab3420',6,-42,21,-45+sway,41,-39,41,-18,21,-22+sway,5,-19);
        circle(22,-30+sway,7,'#ffd46b');line(22,-43+sway,22,-32+sway,'#ffd46b',2);
        line(18,-40+sway,26,-40+sway,'#ffd46b',2);line(16,-30+sway,28,-30+sway,'#ad4820',1.5);
      }else{
        line(8,-4,13,-12,'#e5b349',4);line(13,-12,22,-36,'#ede9cf',3);
        line(9,-15,18,-12,'#f5c471',2);
      }
      hat(music?'#eee1c8':'#f8c558','#d13d2b');
      g.restore();
      at(x,y,22,'staff'+key,key,note+' Representative marker outside the shot count.');
    }
    function plume({age,x,y,id}){
      const f=age/.17,wiggle=noise(id*5)-.5;
      if(age<.028){
        const core=clamp(1-age/.028),r=8+core*13;
        const glow=g.createRadialGradient(x,y,1,x,y,r);
        glow.addColorStop(0,'#ffeeba');glow.addColorStop(.48,'#ffaf2eb0');glow.addColorStop(1,'#ed602100');
        g.fillStyle=glow;g.fillRect(x-r,y-r,2*r,2*r);
        poly('#fff8c5',x-3,y+2,x-7,y-11,x-2,y-9,x+wiggle*5,y-r,x+3,y-8,x+8,y-12,x+4,y+2);
      }
      g.save();
      g.globalAlpha=(1-f)*.57;
      const r=5+f*22+noise(id+231)*6;
      for(let i=0;i<3;i++){
        const u=x+wiggle*28*f+f*22+(i-1)*r*.64,v=y-12-f*72+Math.sin(i*4+id)*r*.6;
        circle(u,v,r*(.8+.15*i),['#d6d2bc','#e7e4cf','#faf2dc'][i]);
      }
      g.restore();
    }
    function render(p,t,focus){
      const factor=canvas.width/W;
      g.setTransform(factor,0,0,factor,0,0);
      g.lineJoin='round';g.lineCap='round';
      g.drawImage(art,0,0);
      hits.length=0;
      // Keep the same riders and formation for every change of order.
      const spacing=p.early?54:64;
      const riders=p.early?13:15;
      const advance=t<p.entry?41+142*t/p.entry:183+169*clamp((t-p.entry)/(p.contact-p.entry));
      const motion=1-ease(t,p.contact-.012,p.contact+.035);
      for(let row=1;row>=0;row--){
        for(let i=0;i<riders-row;i++){
          const index=i+row*riders;
          const x=588+(i-(riders-1)/2+row*.5)*spacing+Math.sin(14*t+index)*4;
          const y=advance-row*74-noise(index+97)*19+Math.sin(index+t*112)*motion*2;
          if(y<-36)continue;
          if(row===1){
            for(let k=0;k<5;k++){
              const u=x+Math.sin(index*7+k)*15,v=y-51-k*25;
              oval(u,v,14+k*3,17+k*3,'#ebd09b19');
              oval(u-6,v-8,9+k,10+k,'#f5ddb51a');
            }
          }
          oval(x+3,y-30,10,17,'#d4b47742');
          rider(x,y,index,t,motion);
        }
      }
      const effects=[];
      for(const m of p.men)infantry(p,m,t,pose(p,m,t),effects);
      const y=580+47*(1-ease(t,0,.28)),span=p.early?255:345;
      staff(588-span,y,'Lieutenant',t,'Wing officer.');
      staff(490,y,'Fifer',t,'Signals with a fife.');
      staff(575,y,'Ensign',t,'Carries the colour.');
      staff(679,y,'Drummer',t,'Marks the cadence.');
      staff(588+span,y,'Captain',t,'Commands the detachment.');
      for(const effect of effects)plume(effect);
      const hit=hits.find(h=>h.key===focus);
      if(hit){
        g.beginPath();g.arc(hit.x,hit.y,hit.r+3,0,2*Math.PI);
        g.strokeStyle='#ffe5a5';g.lineWidth=2.7;g.stroke();
      }
      return hit;
    }
    function inspect(x,y){
      let closest=null,min=Infinity;
      for(const h of hits){
        const d=Math.hypot(h.x-x,h.y-y)/h.r;
        if(d<min&&d<1.24){min=d;closest=h;}
      }
      return closest;
    }
    function resize(){
      const size=Math.round(Math.min(W*1.65,Math.max(680,canvas.clientWidth*devicePixelRatio))/W*98);
      canvas.width=size*12;canvas.height=size*660/98;
    }
    return {render,inspect,resize,W,H};
  }
  return {make};
})();
