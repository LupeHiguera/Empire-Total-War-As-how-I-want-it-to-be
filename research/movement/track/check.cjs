'use strict';
const assert=require('node:assert/strict'),S=require('./core.js');
const points=[{x:170,y:94},{x:58,y:180},{x:281,y:172}];
const config={width:350,height:235,points,radius:8};
function feature(x,y){
  let n=(Math.imul(x+167,73133)^Math.imul(y+612,219223))>>>0;
  n=Math.imul((n>>>13)^n,0x7feb352d);
  n=Math.imul(n^(n>>>15),0x846ca68b);return 32+((n^(n>>>16))&191);
}
// Three independent translating tiles. No video, artwork or executable required.
function frame({camX=0,camY=0,x=0,y=0,drift=0,flat=false,repeated=false,light=0,noise=0,hide=false}={}){
  return (sx,sy,w)=>{
    const out=new Uint8Array(w*w),id=sy+w/2<130?0:sx+w/2<170?1:2;
    for(let j=0,n=0;j<w;j++)for(let i=0;i<w;i++){
      const a=sx+i-camX-(id===0?x:0)-(id===2?drift:0),b=sy+j-camY-(id?0:y);
      const sample=feature(repeated?a%6:a,b+(hide&&id===0?100:0));
      out[n++]=flat?120:Math.max(0,Math.min(255,Math.round(sample*(1-light/200)+light+noise*((i+2*j)%3-1))));
    }
    return out;
  };
}
function test(){
  let runs=0;
  for(const radius of S.sizes)for(const span of S.durations)for(const amplitude of [0,3,9,15])for(const sign of [-1,1]){
    const scan=S.tracker({...config,radius});
    const last=span/50,dy=Math.round(amplitude/3);
    for(let t=0;t<=last;t++){
      const w=t/last;
      scan.push(900+t*50,frame({camX:Math.round(6*w),camY:-Math.round(3*w),x:sign*Math.round(amplitude*w),
        y:Math.round(w*dy),noise:2,light:Math.round(35*w)}));
    }
    const r=scan.finish();
    assert.equal(r.maximum,Math.round(1000*Math.hypot(amplitude,dy))/1000);
    assert.equal(r.final,r.maximum);assert.equal(r.span,span);
    for(let i=1;i<r.samples.length;i++){
      const a=r.samples[i-1].relative,b=r.samples[i].relative;
      assert.equal(r.samples[i].step,Math.round(Math.hypot(b.x-a.x,b.y-a.y)*1000)/1000);
    }
    assert(r.jump>=1&&r.jump<=last);assert.equal(r.samples[r.jump].step,r.largestStep);
    assert.equal(r.largestStep,Math.max(...r.samples.map(s=>s.step)));
    assert.equal(r.samples.at(-1).relative.x,sign*amplitude||0);
    assert.deepEqual(r.samples.at(-1).camera,{x:6,y:-3});
    assert.equal(r.disagreement,0);assert(r.correlation>.97);
    assert.throws(()=>scan.finish());assert.throws(()=>scan.push(950+span,frame()));
    runs++;
  }
  for(const [params,reason] of [
    [{drift:2},/diverged/],[{flat:true},/lost/],[{x:14},/boundary/],[{y:20},/lost/],[{hide:true},/lost/]
  ]){
    const scan=S.tracker(config);
    scan.push(0,frame());assert.throws(()=>scan.push(50,frame(params)),reason);
    assert.throws(()=>scan.finish(),/Incomplete/);
  }
  assert.throws(()=>S.tracker(config).push(0,frame({flat:true})),/texture/);
  assert.throws(()=>S.tracker(config).push(0,frame({repeated:true})),/similar/);
  const dropped=S.tracker(config);dropped.push(50,frame());assert.throws(()=>dropped.push(150,frame()),/Interrupted/);
  const tooShort=S.tracker(config);tooShort.push(0,frame());assert.throws(()=>tooShort.finish(),/interval/);
  for(const data of [{width:Infinity},{height:80000},{width:8000,height:8000},{points:[]},
    {points:[points[0],points[2],points[2]]},{radius:6},{points:[{x:0,y:0},points[1],points[2]]}]){
    assert.throws(()=>S.tracker({...config,...data}));
  }
  function path(xs){
    const t=S.tracker(config);
    for(const [i,x] of xs.entries())t.push(i*50,frame({x,camX:i,camY:-i}));
    return {source:'video',result:t.finish(),checked:true};
  }
  const smooth=path([0,2,4,6,8,10]),abrupt=path([0,0,10,10,10,10]);
  assert.equal(S.compare(smooth,abrupt).delta,0);
  assert.equal(S.compare(smooth,abrupt).stepDelta,8);
  assert.equal(abrupt.result.jump,2);assert.equal(smooth.result.jump,1);
  const paused=path([0,0,0,0,0,0]);
  assert.equal(paused.result.jump,1);assert.equal(paused.result.largestStep,0);
  const a={source:'video',result:{...config,span:500,maximum:7,largestStep:2},checked:true},b={...a,result:{...a.result,maximum:3}};
  assert.equal(S.compare(a,b).delta,-4);
  for(const c of [{...b,checked:false},{...b,result:null},{...b,source:'example'},...['width','height','radius','span']
    .map(k=>({...b,result:{...b.result,[k]:0}}))])assert.equal(S.compare(a,c).delta,null);
  assert.deepEqual(Array.from(S.grayscale(new Uint8ClampedArray([255,255,255,255,0,0,0,255]))),[255,0]);
  console.log(runs+' translated sequences, camera compensation, gain, noise, repeated textures, occlusion and interrupted scans passed.');
}
module.exports=test;
if(require.main===module)test();
