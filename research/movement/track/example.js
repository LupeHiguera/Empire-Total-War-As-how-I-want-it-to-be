'use strict';
// Original illustration for a known, integer-pixel translation test. Nothing
// in this scene is read from the game or sampled from a recording.
const BootExample=(()=>{
  const width=960,height=480,points=[{x:490,y:243},{x:202,y:343},{x:763,y:337}];
  const bg=document.createElement('canvas'),shoe=document.createElement('canvas');
  function paint(c){
    c.width=width;c.height=height;
    const g=c.getContext('2d');
    function path(d,fill,stroke='',line=1){
      const p=new Path2D(d);
      if(fill){g.fillStyle=fill;g.fill(p);}
      if(stroke){g.strokeStyle=stroke;g.lineWidth=line;g.stroke(p);}
    }
    function grad(y,h,...stops){
      const a=g.createLinearGradient(0,y,0,y+h);stops.forEach((s,i)=>a.addColorStop(i/(stops.length-1),s));return a;
    }
    function fleck(x,y,w,h,color){
      g.fillStyle=color;g.fillRect(x,y,w,h);
    }
    function ellipse(x,y,w,h,color){
      g.fillStyle=color;g.beginPath();g.ellipse(x,y,w,h,0,0,2*Math.PI);g.fill();
    }
    return {g,path,grad,fleck,ellipse};
  }
  function ground(){
    const {g,path,grad,fleck,ellipse}=paint(bg);
    g.fillStyle=grad(0,480,'#9ebec7','#dddec0','#8c9262');g.fillRect(0,0,width,height);
    ellipse(758,69,33,33,'#faefc8');
    path('M0 146 L120 113Q206 97 302 151L556 145L693 134Q779 112 865 95L960 90V260H0Z','#869e96');
    path('M0 185Q112 132 213 145T619 176Q769 124 960 163V262H0Z','#607f74');
    for(let i=0;i<45;i++){
      const x=28+i*21,y=170+20*Math.sin(i/6),a=7+14*Math.sin(i*3)**2;
      path('M'+x+' '+(y-a*1.8)+'l'+a*.58+' '+a*2+'h-'+a*1.16+'Z','#47685c');
    }
    path('M0 181Q402 206 690 168L960 186V480H0Z',grad(174,300,'#95995e','#737e48','#94734e','#5e583e'));
    path('M0 339Q100 303 211 304T464 287T749 293L960 349V381Q603 351 303 386T0 366Z','#a48a5e');
    let seed=31;
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(let i=0;i<3250;i++){
      const x=rand()*width,y=194+rand()*290,s=(y-175)/135;
      const gravel=y>282&&y<379;
      fleck(x,y,(gravel?1:2)+rand()*5*s,1+rand()*s,rand()<.5?'#393e3375':'#e3d28d70');
      if(!gravel&&i%5===0)path('M'+x+' '+y+'l'+(-3+rand()*7)+' '+(-3-rand()*10*s),'',rand()<.5?'#465531':'#b1b065',s);
    }
    for(const [x,y,flip] of [[202,343,1],[763,337,-1]]){
      g.save();g.translate(x,y);g.scale(flip,1);
      ellipse(1,8,39,5,'#443c2eb0');
      path('M-29 9L-11 -12L8 -18L24 -10L31 4L14 9Z','#666356');
      path('M-29 9L-11 -12L8 -18L24 -10L9 -6L-6 -4L-12 3Z','#e4dab3');
      path('M-12 3L-6 -4L9 -6L15 2L4 7Z','#aca584');
      path('M-9 -8L-1 -3L1 1L-3 6M4 -11L3 -4L8 4','', '#38372d',2.6);
      path('M-36 9L-44 -7L-36 4L-33 -14L-30 8Z','#43582f');
      for(let i=0;i<50;i++)fleck(-8+Math.floor(rand()*17),-9+Math.floor(rand()*16),1+rand()*2,1+rand(),rand()<.48?'#fff4cc':'#29291c');
      g.restore();
    }
  }
  function boot(){
    const {g,path,grad,fleck,ellipse}=paint(shoe);
    ellipse(503,311,179,11,'#30291777');
    path('M334 -2H512L506 57L473 167L499 228H370L373 123L345 86Z','#453e30');
    path('M347 -2H499L493 48L467 155L479 218L381 215L385 121L351 86Z',grad(0,222,'#fff3c5','#ddd0ac','#98886c'));
    path('M353 53L432 63L486 42L451 78L356 73Z M387 112L474 92L439 121L382 128Z M377 149L466 140L466 159Z','#b2a27d');
    path('M335 -2H509L505 28L423 42L339 28Z','#1c4160');
    path('M339 18L424 29L505 15V25L423 39L339 28Z','#e9b55f');
    path('M368 43L392 47L419 199L391 194Z','#78694c');
    for(let i=0;i<6;i++){
      ellipse(382+i*4,55+i*23,5,5,'#383834');
      ellipse(383+i*4,53+i*23,4,4,'#e0d19e');
    }
    path('M354 182L436 196L491 182L503 219L551 252Q564 258 628 259Q663 260 665 287L660 301L493 303L444 293L419 300H337L332 274L351 233Z',
      grad(182,126,'#564f47','#393d3c','#292c2d','#141e24'),'#161b1d',3);
    path('M356 198L421 208L490 196M349 229L416 240L494 217','', '#6d6656',4);
    path('M531 255Q568 266 623 265L651 272L634 277L563 274Z M350 249L371 239L380 266L347 272Z','#666257');
    path('M338 293H445L435 312H339Z M335 282L431 281Q497 300 663 285L669 300Q654 314 520 312L431 296L335 293Z','#171c1f');
    path('M341 287L436 288Q533 310 662 293','', '#836743',3);
    path('M440 263L482 211L526 232L487 271Z','#1a252a','#86785c',2);
    g.save();g.translate(490,243);g.rotate(.47);
    path('M-21 -15H20V15H-21Z','#352e23','#b67b3f',7);
    path('M-22 13V-16H21M21 13H-22M-20 0H10','', '#f7d985',4);
    path('M-5 4L2 -8L8 6Z','#fff6be','#d0993d',2);
    for(const i of [-12,12])ellipse(i,-7,2,2,'#cebb85');
    g.restore();
    for(let i=0;i<12;i++)fleck(480+i*2,250-(i*3)%7,1,2,i%2?'#ffea8c':'#453525');
  }
  ground();boot();
  function draw(canvas,step,steps,letter){
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    const g=canvas.getContext('2d'),f=step/steps;
    const x=Math.round(10*f),y=-Math.round(3*f);
    const extra=Math.round((letter==='a'?12:3)*Math.min(1,f*2.5,(1-f)*2.5));
    g.fillStyle='#707445';g.fillRect(0,0,width,height);
    g.drawImage(bg,x,y);g.drawImage(shoe,x+extra,y);
  }
  return {draw,width,height,points};
})();
