'use strict';
// Two small pieces of the hull can support a local translation estimate.
// Retain only the matching crops. Never warp frames, assign a shot, or
// feed these estimates back into the light detector or the timing export.
const deckMotion=(()=>{
  const width=96,height=112,maxX=10,maxY=34,margin=2;
  const integer=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
  function need(x){if(!x)throw RangeError('Invalid deck comparison');}
  function image(f){
    need(f&&integer(f.width,6,768)&&integer(f.height,6,432)&&
      f.data instanceof Uint8ClampedArray&&f.data.length===f.width*f.height*4);
  }
  function cut(f,x,y,w,h){
    const data=new Uint8ClampedArray(w*h*4);
    for(let i=0;i<h;i++){
      const p=4*((y+i)*f.width+x);
      data.set(f.data.subarray(p,p+4*w),4*i*w);
    }
    return {width:w,height:h,data};
  }
  function capture(first,signal,point,boxes){
    image(first);image(signal);
    const {width:W,height:H}=first;
    need(W===signal.width&&H===signal.height&&W>=96&&H>=64);
    need(integer(point?.x,0,W-1)&&integer(point.y,0,H-1)&&integer(point.area,0,2));
    need(Array.isArray(boxes)&&boxes.length===3&&boxes.every(b=>integer(b.left,0,W-1)&&
      integer(b.right,b.left+1,W)&&integer(b.top,0,H-1)&&integer(b.bottom,b.top+1,H)));
    const b=boxes[point.area];
    need(b.left<=point.x&&point.x<b.right&&b.top<=point.y&&point.y<b.bottom);
    const w=Math.min(W,width),h=Math.min(H,height);
    const x=Math.max(0,Math.min(W-w,point.x-Math.floor(w/2)));
    const y=Math.max(0,Math.min(H-h,point.y-Math.floor(h/2)));
    return {first:cut(first,x,y,w,h),signal:cut(signal,x,y,w,h),
      spot:{x:point.x-x,y:point.y-y},area:point.area,
      boxes:boxes.map(b=>({left:b.left-x,right:b.right-x,top:b.top-y,bottom:b.bottom-y}))};
  }
  function luma(im){
    const a=im.data,g=new Uint8Array(a.length/4);
    for(let i=0;i<g.length;i++)g[i]=(a[i*4]+2*a[i*4+1]+a[i*4+2])>>2;
    return g;
  }
  // Compare textured surroundings rather than the bright core. All shifts
  // see the same target pixels, including near an edge of the original clip.
  function fit(view,side,ref,now,fine=false){
    const {signal:{width:w,height:h,data},spot:{x,y}}=view;
    const indices=[],values=[];
    let sum=0,sq=0;
    const pad=fine?2:0,minPower=fine?100:36;
    for(let j=y-20;j<=y+20;j+=2)for(let i=4+pad;i<=24+pad;i+=2){
      const u=x+side*i;
      if(u<maxX+pad||u>=w-maxX-pad||j<maxY||j>=h-maxY)continue;
      const p=j*w+u;
      if((!fine&&now[p]>214)||data[4*p]>193&&data[4*p+1]>90&&data[4*p+2]<190)continue;
      indices.push(p);values.push(now[p]);sum+=now[p];sq+=now[p]*now[p];
    }
    const n=indices.length;
    if(n<65)return {state:'edge'};
    const power=sq-sum*sum/n;
    if(power<minPower*n)return {state:'flat'};
    // Zero-mean normalized correlation. A runner-up away from the peak
    // makes repeated rails or ports ambiguous even at a perfect match.
    let peak=-1,dx=0,dy=0,k=0;
    const scores=new Float64Array((2*maxX+1)*(2*maxY+1));
    for(let v=-maxY;v<=maxY;v++)for(let u=-maxX;u<=maxX;u++){
      let s=0,s2=0,cross=0;
      const shift=v*w+u;
      for(let j=0;j<n;j++){
        const p=ref[indices[j]-shift];
        s+=p;s2+=p*p;cross+=p*values[j];
      }
      const q=s2-s*s/n;
      const r=q<minPower*n?-1:(cross-s*sum/n)/Math.sqrt(power*q);
      scores[k++]=r;
      if(r>peak){peak=r;dx=u;dy=v;}
    }
    if(peak<.90)return {state:'weak'};
    if(Math.abs(dx)===maxX||Math.abs(dy)===maxY)return {state:'limit'};
    let second=-1;k=0;
    for(let v=-maxY;v<=maxY;v++)for(let u=-maxX;u<=maxX;u++){
      if(Math.abs(u-dx)>1||Math.abs(v-dy)>1)second=Math.max(second,scores[k]);
      k++;
    }
    return {state:peak-second<.08?'repeat':'ok',dx,dy};
  }
  // A repeated horizontal rail can dominate raw brightness. On a close
  // second peak, try cancelling that rail with a horizontal difference.
  // Small features must uniquely corroborate the original best shift.
  function detail(g,w){
    const out=new Int16Array(g.length);
    for(let i=2;i<g.length-2;i++)if(i%w>=2&&i%w<w-2)out[i]=2*g[i]-g[i-2]-g[i+2];
    return out;
  }
  function estimate(view,refine=true){
    const ref=luma(view.first),now=luma(view.signal);
    let details;
    function half(side){
      const base=fit(view,side,ref,now);
      if(base.state!=='repeat')return base;
      if(refine){
        const w=view.first.width;
        details??=[detail(ref,w),detail(now,w)];
        const alt=fit(view,side,...details,true);
        if(alt.state==='ok'&&alt.dx===base.dx&&alt.dy===base.dy)return alt;
      }
      return {state:'repeat'};
    }
    const a=half(-1);
    if(a.state!=='ok')return a;
    const b=half(1);
    if(b.state!=='ok')return b;
    if(a.dx!==b.dx||a.dy!==b.dy)return {state:'disagree'};
    return a;
  }
  // Apply the inverse of a hypothetical local translation to the detector's
  // anchor pixel. Check an inclusive square around that pixel against the
  // half-open boxes. This tolerance is illustrative and is no confidence bound.
  function locate(view,dx,dy){
    const {width:w,height:h}=view.signal;
    need(integer(dx,1-w,w-1)&&integer(dy,1-h,h-1));
    const x=view.spot.x-dx,y=view.spot.y-dy;
    const index=view.boxes.findIndex(b=>b.left<=x&&x<b.right&&b.top<=y&&y<b.bottom);
    const inside=x>=0&&x<w&&y>=0&&y<h;
    if(!inside)return {x,y,state:'outside',index:-1};
    const b=view.boxes[index];
    const clear=b&&x-margin>=b.left&&x+margin<b.right&&y-margin>=b.top&&y+margin<b.bottom;
    const state=!b?'gap':!clear?'edge':index===view.area?'same':'different';
    return {x,y,state,index};
  }
  return {capture,estimate,locate,maxX,maxY,width,height,margin};
})();
if(typeof module!=='undefined')module.exports=deckMotion;
