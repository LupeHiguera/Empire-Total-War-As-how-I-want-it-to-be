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
  function field(mode,f,take=null){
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
  return {w,h,frames,step,paint,base,preset,pulses,rally,field};
})();
if(typeof module!=='undefined')module.exports=contactFixture;
