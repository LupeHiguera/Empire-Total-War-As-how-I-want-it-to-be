'use strict';
// Small grayscale templates in source pixels. The caller supplies only the
// requested windows. There is no detector for people, feet or game events.
const PatchStudy=(()=>{
  const roles=['Subject','Ground 1','Ground 2'];
  const sizes=[5,8,11],durations=[250,500,1000,1500];
  const insist=(value,why)=>{if(!value)throw Error(why);};
  const round=v=>Math.round(1000*v)/1000;
  const range=r=>r+6;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const difference=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
  function dimensions(w,h){
    insist([w,h].every(v=>Number.isInteger(v)&&v>=96&&v<=8192)&&w*h<=34000000,'Unsupported frame dimensions.');
  }
  function validate({width,height,points,radius}){
    dimensions(width,height);
    insist(sizes.includes(radius),'Choose a listed patch size.');
    insist(Array.isArray(points)&&points.length===3&&points.every(p=>p&&Number.isInteger(p.x)&&Number.isInteger(p.y)),
      'Mark the subject and two distinct patches of ground.');
    const edge=radius+range(radius);
    for(const [i,p] of points.entries()){
      insist(p.x>=edge&&p.y>=edge&&p.x<width-edge&&p.y<height-edge,roles[i]+' is too close to the picture edge.');
    }
    for(const i of [1,2])insist(distance(points[0],points[i])>radius*3,'Separate the subject and ground patches.');
    insist(distance(points[1],points[2])>=radius*6,'Choose ground patches farther apart.');
  }
  function grayscale(rgba){
    insist(rgba instanceof Uint8ClampedArray&&rgba.length%4===0,'Unreadable crop.');
    const out=new Uint8Array(rgba.length/4);
    for(let i=0;i<out.length;i++){
      const j=4*i;
      out[i]=(77*rgba[j]+150*rgba[j+1]+29*rgba[j+2]+128)>>8;
    }
    return out;
  }
  function template(tile,n,r,x,y){
    const d=2*r+1,values=new Float64Array(d*d);
    let mean=0,k=0;
    for(let j=y-r;j<=y+r;j++)for(let i=x-r;i<=x+r;i++)mean+=values[k++]=tile[j*n+i];
    mean/=values.length;
    let power=0;
    for(let i=0;i<values.length;i++){values[i]-=mean;power+=values[i]**2;}
    if(power<values.length*7**2)return null;
    const norm=Math.sqrt(power);
    for(let i=0;i<values.length;i++)values[i]/=norm;
    return values;
  }
  // Normalized cross-correlation cancels a common change of brightness
  // and contrast. Do not accept a second, similarly plausible location.
  function locate(tile,r,ref){
    const s=range(r),n=2*(r+s)+1,d=2*r+1,width=2*s+1,N=d*d;
    const scores=new Float64Array(width*width);
    let best=-Infinity,x=0,y=0;
    for(let j=0;j<width;j++)for(let i=0;i<width;i++){
      let sum=0,dot=0,sq=0,k=0;
      for(let v=0;v<d;v++){
        const start=(j+v)*n+i;
        for(let u=start;u<start+d;u++){
          const a=tile[u];sum+=a;sq+=a*a;dot+=a*ref[k++];
        }
      }
      const energy=sq-sum*sum/N,score=energy<N*49?-1:dot/Math.sqrt(energy);
      scores[j*width+i]=score;
      if(score>best){best=score;x=i;y=j;}
    }
    const exclusion=Math.max(3,Math.floor(r*.55));
    let second=-1;
    for(let j=0;j<width;j++)for(let i=0;i<width;i++){
      if((x-i)**2+(y-j)**2>=exclusion**2)second=Math.max(second,scores[j*width+i]);
    }
    if(best<.86)throw Error('lost the feature');
    if(best-second<.06)throw Error('found two similar features');
    if(x===0||y===0||x===width-1||y===width-1)throw Error('reached the search boundary');
    return {x:x-s,y:y-s,score:best};
  }
  function tracker(config){
    validate(config);
    const {width,height,radius:r}=config,s=range(r),edge=s+r,w=2*edge+1;
    const initial=config.points.map(({x,y})=>({x,y}));
    const samples=[];
    let current=initial,prior=null,failure=null,finished=false;
    function tile(get,p){
      insist(p.x>=edge&&p.y>=edge&&p.x<width-edge&&p.y<height-edge,'left the safe crop area');
      const crop=get(p.x-edge,p.y-edge,w);
      insist(crop instanceof Uint8Array&&crop.length===w*w,'invalid crop size');
      return crop;
    }
    function advance(get,p,i){
      try{
        const old=prior?.[i],region=tile(get,p);
        if(!old){
          const ref=template(region,w,r,edge,edge);
          insist(ref,'needs more texture');
          const stable=locate(region,r,ref);
          insist(stable.x===0&&stable.y===0,'is not unique');
          return {p,region,ref,base:ref,quality:1};
        }
        const match=locate(region,r,old.ref);
        const next={x:p.x+match.x,y:p.y+match.y};
        const area=tile(get,next),ref=template(area,w,r,edge,edge);
        insist(ref,'needs more texture');
        const back=locate(old.region,r,ref);
        insist(Math.hypot(back.x,back.y)<=1,'cannot be matched in reverse');
        let fixed=0;
        for(let j=0;j<ref.length;j++)fixed+=ref[j]*old.base[j];
        insist(fixed>=.78,'no longer resembles the original');
        return {p:next,region:area,ref,base:old.base,quality:Math.min(match.score,back.score,fixed)};
      }catch(e){throw Error(roles[i]+' · '+e.message+'.');}
    }
    function push(t,get){
      insist(!finished&&!failure,'Start a new measurement.');
      try{
        insist(Number.isSafeInteger(t)&&t>=0&&t<=86400000,'Invalid requested time.');
        if(samples.length)insist(t-samples.at(-1).t===50,'Interrupted sample sequence.');
        insist(samples.length<31,'Too many samples.');
        const next=current.map((p,i)=>advance(get,p,i));
        const [raw,a,b]=next.map((o,i)=>difference(o.p,initial[i]));
        const disagreement=distance(a,b);
        insist(disagreement<=1.5,'Ground patches diverged. Check zoom, perspective and nearby movement.');
        const camera={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
        const relative=difference(raw,camera),px=Math.hypot(relative.x,relative.y);
        const step=samples.length?distance(relative,samples.at(-1).relative):0;
        samples.push({t,raw,camera,relative,px:round(px),step:round(step),disagreement:round(disagreement),
          correlation:round(Math.min(...next.map(o=>o.quality)))});
        prior=next;current=next.map(o=>o.p);
        return current.map(p=>({...p}));
      }catch(e){failure=e.message;throw e;}
    }
    function finish(){
      insist(!finished,'Already finished.');finished=true;
      insist(!failure,'Incomplete sequence. '+failure);
      const span=samples.length?samples.at(-1).t-samples[0].t:0;
      insist(durations.includes(span),'Select one complete interval.');
      const peak=samples.reduce((n,v,i)=>v.px>samples[n].px?i:n,0);
      const jump=samples.reduce((n,v,i)=>v.step>samples[n].step?i:n,1);
      return {width,height,radius:r,span,peak,maximum:samples[peak].px,final:samples.at(-1).px,jump,largestStep:samples[jump].step,
        disagreement:Math.max(...samples.map(v=>v.disagreement)),
        correlation:Math.min(...samples.map(v=>v.correlation)),samples};
    }
    return {push,finish};
  }
  function compare(a,b){
    const skip=why=>({why,delta:null,stepDelta:null});
    if(!a.result||!b.result)return skip('Measure both clips to compare.');
    if(a.source!==b.source||!['example','video'].includes(a.source))return skip('Keep examples separate from game clips.');
    for(const k of ['width','height','span','radius']){
      if(a.result[k]!==b.result[k])return skip('Use matching resolution, interval and patch size.');
    }
    if(a.source==='video'&&(!a.checked||!b.checked))return skip('Review the three crops in both clips and confirm the same camera scale and action.');
    return {delta:round(b.result.maximum-a.result.maximum),stepDelta:round(b.result.largestStep-a.result.largestStep),
      why:a.source==='example'?'Illustration only':'Reviewed screen displacement'};
  }
  return {dimensions,validate,grayscale,tracker,compare,range,sizes,durations};
})();
if(typeof module!=='undefined')module.exports=PatchStudy;
