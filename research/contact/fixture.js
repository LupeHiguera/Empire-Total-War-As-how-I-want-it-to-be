'use strict';
// Geometric intensity signals, independent of any picture or game asset.
const contactFixture=(()=>{
  const w=240,h=136,frames=56,step=50;
  const preset=t=>t==='ranks'?[[52,65],[119,67],[187,63]]:[[119,34],[121,68],[149,102]];
  const pulses={ranks:[[0,8,2],[1,10,1],[2,12,1],[0,34,1],[1,34,1],[2,34,1]],
    decks:[[0,8,1],[2,10,1],[0,34,1],[1,38,1],[2,42,1]]};
  // One light per firing rank at the times of the doctrine page's Last
  // call example. The cross-check reconstructs these from individual shots.
  const rally={frames:181,a:[[0,60,1],[1,142,1]],b:[[0,60,1],[0,142,1],[1,142,1]]};
  function paint(b,x,y,width,height,color=[255,187,43]){
    for(let yy=Math.max(y,0);yy<Math.min(h,y+height);yy++)for(let xx=Math.max(x,0);xx<Math.min(w,x+width);xx++){
      const k=(yy*w+xx)*4;
      b[k]=color[0];b[k+1]=color[1];b[k+2]=color[2];
    }
  }
  function base(seed=0){
    const b=new Uint8ClampedArray(w*h*4);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=(y*w+x)*4,n=((x*13+y*31+seed*17)%13)+Math.floor(12*x/w)+Math.floor(8*y/h);
      b[i]=35+n;b[i+1]=54+n;b[i+2]=53+n;b[i+3]=255;
    }
    return b;
  }
  // A small calibration target moves as a single surface in the scan.
  // The same opening on its highest rail lights twice. No footage is used.
  const drift={frames:33,first:6,last:26,shift:30};
  function plate(dx,dy){
    if(!Number.isInteger(dx)||!Number.isInteger(dy))throw Error('Use whole sample pixels');
    const b=new Uint8ClampedArray(w*h*4);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const u=x-dx,v=y-dy,j=(y*w+x)*4;
      const layer=Math.floor((v-17)/34),row=v-34-34*layer;
      const station=Math.round((u-119)/33),col=u-119-33*station;
      const wood=layer>=0&&layer<3&&u>53&&u<185;
      let r=22,g=47,t=57;
      if(wood){
        const seed=Math.imul((u+4729)*(v+149)+v*73,0x45d9f3b);
        const grain=((seed>>>20)%27)-13;
        const shade=grain+layer*8+(row%7===0?-13:0)+(Math.abs(col)>=15?-10:0);
        r=105+shade;g=76+shade;t=49+shade;
        if(Math.abs(row)>=15){r=55;g=41;t=30;}
        if(row===-12||row===11){r=175-41*layer;g=139-18*layer;t=68+35*layer;}
        if(Math.abs(row)<=7&&Math.abs(col)<=8){r=48;g=34;t=27;}
        if(Math.abs(row)<=5&&Math.abs(col)<=6){r=19;g=27;t=32;}
        if((col===11||col===-11)&&(row===-8||row===7)){r=185;g=159;t=105;}
        if((Math.abs(col)===13||Math.abs(col)===12)&&row>=2*station-7&&row<=2*station+1){
          r=44;g=74;t=74;
        }
        if(row>=-10&&row<=-8&&Math.abs(col)<=2+layer+station%2){r=161;g=125;t=64;}
      }
      b[j]=r;b[j+1]=g;b[j+2]=t;b[j+3]=255;
    }
    return b;
  }
  function drifting(take,f){
    const k=Math.max(0,Math.min(1,(f-8)/16));
    const dy=take==='drift'?Math.round(drift.shift*k):0;
    const b=plate(0,dy);
    if(f===drift.first||f===drift.last)paint(b,116,31+dy,7,7);
    return b;
  }
  function field(mode,f,take=null){
    if(mode==='decks'&&(take==='drift'||take==='still'))return drifting(take,f);
    const duties=take==='plain'||take==='cover';
    if(take!==null&&(mode!=='ranks'||!duties&&!['a','b'].includes(take)))throw Error('Unknown rank example');
    const b=base(f);
    const points=preset(mode);
    // Identical light in both practice recordings. The example annotations
    // live outside the footage and cannot be inferred by this scanner.
    const pattern=duties?[[0,8,2]]:take?rally[take]:pulses[mode];
    for(const [j,start,duration] of pattern)if(f>=start&&f<start+duration){
      const [x,y]=points[j];paint(b,x-4,y-4,9,9);
    }
    if(take)return b;
    // A white smoke-like block, a persistent glow, one white blink and a cut.
    if(f>=16&&f<=21)paint(b,points[1][0]-4,points[1][1]-5,19,10,[242,242,242]);
    if(f>=19&&f<=27)paint(b,points[0][0]-10,points[0][1]-4,9,9);
    if(f===28)paint(b,points[2][0]-4,points[2][1]-4,9,9,[247,248,244]);
    if(f===49)paint(b,0,0,w,h,[225,184,114]);
    return b;
  }
  return {w,h,frames,step,paint,base,preset,pulses,rally,field,drift,plate};
})();
if(typeof module!=='undefined')module.exports=contactFixture;
