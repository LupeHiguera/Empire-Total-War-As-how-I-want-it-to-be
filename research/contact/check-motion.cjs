'use strict';
const assert=require('node:assert/strict');
const api=require('./signal.js'),fx=require('./fixture.js'),motion=require('./deck-motion.js');
const zones=api.presets('decks');
const {width,height,maxX,maxY}=motion;
const boxes=api.bounds(width,height,zones);
const point={x:48,y:56,area:1};
function texture(seed){
  const f={width,height,data:new Uint8ClampedArray(width*height*4)};
  for(let i=0;i<f.data.length;i+=4){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const value=30+(seed>>>25);
    f.data[i]=f.data[i+1]=f.data[i+2]=value;f.data[i+3]=255;
  }
  return f;
}
function shifted(ref,dx,dy,other=dx){
  // Synthetic local translation with a changed exposure and a new flash.
  // No wraparound, no structure outside the original image.
  const out=new Uint8ClampedArray(ref.data.length);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const sx=x-(x<point.x?dx:other),sy=y-dy,i=(y*width+x)*4;
    const value=sx<0||sx>=width||sy<0||sy>=height?0:
      Math.round(ref.data[4*(sy*width+sx)]*.91+12+(x+y)%4);
    out[i]=out[i+1]=out[i+2]=value;out[i+3]=255;
    if(Math.max(Math.abs(x-point.x),Math.abs(y-point.y))<=3){
      out[i]=255;out[i+1]=193;out[i+2]=68;
    }
  }
  return {width,height,data:out};
}
function check(){
  const ref=texture(741);
  const calc=(x,y,b=x)=>motion.estimate(motion.capture(ref,shifted(ref,x,y,b),point,boxes));
  let count=0;
  for(let dy=-maxY+1;dy<maxY;dy++)for(let dx=-maxX+1;dx<maxX;dx++){
    assert.deepEqual(calc(dx,dy),{state:'ok',dx,dy});
    count++;
  }
  for(const sign of [-1,1]){
    assert.equal(calc(sign*maxX,1).state,'limit');
    assert.equal(calc(0,sign*maxY).state,'limit');
    for(const distance of [1,6,16]){
      assert.notEqual(calc(sign*(maxX+distance),0).state,'ok');
      assert.notEqual(calc(1,sign*(maxY+distance)).state,'ok');
    }
  }
  assert.equal(calc(-2,1,3).state,'disagree');
  const flat=texture(13);flat.data.fill(90);
  assert.equal(motion.estimate(motion.capture(flat,flat,point,boxes)).state,'flat');
  const repeated=texture(46);
  for(let i=1;i<height/8;i++)repeated.data.copyWithin(i*8*width*4,0,8*width*4);
  assert.equal(motion.estimate(motion.capture(repeated,repeated,point,boxes)).state,'repeat');
  const tiny={width,height:64,data:new Uint8ClampedArray(width*64*4)};
  assert.equal(motion.estimate(motion.capture(tiny,tiny,{...point,y:32},api.bounds(width,64,zones))).state,'edge');
  assert.equal(motion.estimate(motion.capture(ref,texture(18),point,boxes)).state,'weak');

  // All vertical placements of the inverse shift, including the edges.
  const v=motion.capture(ref,ref,point,boxes);
  for(let dy=-100;dy<=100;dy++){
    const y=point.y-dy;
    const index=boxes.findIndex(b=>y>=b.top&&y<b.bottom);
    const state=y<0||y>=height?'outside':index<0?'gap':
      Math.min(y-boxes[index].top,boxes[index].bottom-1-y)<2?'edge':
      index===point.area?'same':'different';
    assert.deepEqual(motion.locate(v,0,dy),{state,x:point.x,y,index});
  }
  assert.equal(motion.locate(v,point.x-boxes[1].left,0).state,'edge');
  assert.equal(motion.locate(v,point.x-boxes[1].right,0).state,'gap');
  assert.throws(()=>motion.locate(v,.5,0));
  assert.throws(()=>motion.capture(tiny,ref,point,boxes));
  assert.throws(()=>motion.capture(ref,ref,{...point,area:2},boxes));
  assert.throws(()=>motion.capture(ref,ref,{...point,x:width},boxes));
  assert.throws(()=>motion.capture(ref,ref,point,boxes.slice(1)));
  assert.throws(()=>motion.capture({...ref,data:new Uint8ClampedArray(15)},ref,point,boxes));
  assert.throws(()=>motion.capture(ref,ref,point,[{...boxes[0],top:-1},...boxes.slice(1)]));

  // The real detector runs over both moving and still targets. The broad
  // scene-change guard alone misses this local motion.
  const w=fx.w,h=fx.h,regions=api.bounds(w,h,zones);
  const image=data=>({data,width:w,height:h});
  for(const take of ['still','drift']){
    const areas=take==='still'?[0,0]:[0,1];
    const scan=api.scan({mode:'decks',zones,width:w,height:h});
    for(let t=0;t<fx.drift.frames;t++)scan.push(t*fx.step,fx.field('decks',t,take));
    const result=scan.finish();
    assert.deepEqual(result.gaps,[]);
    assert.deepEqual(result.events.map(e=>e.area),areas);
    assert.deepEqual(result.events.map(e=>e.at),[300,1300]);
    for(const e of result.events){
      const first=image(fx.field('decks',0,take)),signal=image(fx.field('decks',e.at/fx.step,take));
      const pair=motion.capture(first,signal,e,regions);
      first.data.fill(0);signal.data.fill(0);
      const t=motion.estimate(pair);
      assert.deepEqual(t,{state:'ok',dx:0,dy:e.area===0?0:30});
      const verdict=motion.locate(pair,t.dx,t.dy);
      assert.equal(verdict.index,0);assert.equal(verdict.state,e.area===0?'same':'different');
    }
  }
  // Strong vertical repetition is allowed to defeat the matcher. Do not
  // treat a declined match as evidence that the camera held still.
  let plain=0,found=0,total=0;
  const first=image(fx.plate(0,0));
  for(const dx of [-8,-3,0,3,8])for(let dy=-33;dy<=33;dy++){
    const next=image(fx.plate(dx,dy));
    fx.paint(next.data,116,65,7,7);
    const pair=motion.capture(first,next,{x:119,y:68,area:1},regions);
    const base=motion.estimate(pair,false),t=motion.estimate(pair);
    if(base.state==='ok'){
      assert.deepEqual([base.dx,base.dy],[dx,dy]);plain++;
    }
    total++;
    if(t.state==='ok'){
      assert.deepEqual([t.dx,t.dy],[dx,dy]);
      found++;
    }
  }
  assert(found>plain&&found===total);
  let outside=0;
  for(const dx of [-12,-6,0,6,12])for(let dy=-50;dy<=50;dy+=2){
    if(Math.abs(dx)<maxX&&Math.abs(dy)<maxY)continue;
    const next=image(fx.plate(dx,dy));
    fx.paint(next.data,116,65,7,7);
    const t=motion.estimate(motion.capture(first,next,{x:119,y:68,area:1},regions));
    assert.notEqual(t.state,'ok');outside++;
  }
  console.log('Deck motion • '+count+' textured shifts. Rail matches improved from '+plain+' to '+found+
    ' of '+total+'. Declined '+outside+' shifts at or beyond the search edge. A 30 px slide moved one pulse from Upper to Middle without a scan gap.');
}
check();
