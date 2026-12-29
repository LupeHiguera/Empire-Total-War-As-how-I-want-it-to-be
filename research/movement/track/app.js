'use strict';
(()=>{
  const S=PatchStudy,E=BootExample,$=id=>document.getElementById(id);
  const put=(id,value)=>{$(id).textContent=value;};
  const select=key=>Array.from(document.querySelectorAll('[data-'+key+']'));
  const links=['private','steady','high','charge','march','shot','load','short','long','stroke'];
  if(links.includes(location.hash.slice(1)))$('return').hash=location.hash;
  const canvas=(w,h)=>{
    const item=document.createElement('canvas');
    item.width=w;item.height=h;return item;
  };
  const drawing=canvas(E.width,E.height);
  const card=(letter,example=true)=>({
    letter,source:example?'example':'video',width:E.width,height:E.height,
    at:0,duration:0,span:500,radius:8,mark:0,
    points:example?E.points.map(p=>({...p})):[null,null,null],
    first:null,checked:false,result:null,frames:[],video:null,url:null
  });
  const slots={a:card('a'),b:card('b')};
  let current=slots.a,job=null;
  const isDemo=d=>d.source==='example';
  const seconds=ms=>(ms/1000).toFixed(3),px=n=>Number(n.toFixed(2))+' px';
  const say=(msg,error=false)=>{
    put('message',msg);$('message').classList.toggle('error',error);
  };
  function dispose(d){
    if(!d.video)return;
    d.video.pause();d.video.removeAttribute('src');d.video.load();
    URL.revokeObjectURL(d.url);d.url=null;d.video=null;
  }
  function resetMeasure(d){
    d.checked=false;d.result=null;d.frames=[];
  }
  function controls(){
    const d=current,locked=!!job;
    for(const e of document.querySelectorAll('button, input, select'))e.disabled=locked;
    $('stop').hidden=!job?.scan;
    $('stop').disabled=!job?.scan;
    $('scan').hidden=!!job?.scan;
    $('scan').disabled=locked||!d.first||!d.points.every(Boolean);
    $('export').disabled=locked||!(slots.a.result||slots.b.result);
    $('back').disabled=locked||d.at===0;
    $('next').disabled=locked||d.at>=d.duration-1;
    $('board').setAttribute('aria-busy',String(locked));
  }
  // Only one operation can own a player. No background playback, autoplay
  // or camera access. Every listener and deadline is released on exit.
  async function run(task,scan=false){
    if(job)return;
    const signal=new AbortController();
    job={scan,signal};controls();
    const timer=setTimeout(()=>signal.abort(Error('The clip took too long. Try a shorter recording.')),scan?20000:9000);
    try{await task(signal.signal);}
    catch(e){say(e.message||'Could not read this clip.',true);}
    finally{clearTimeout(timer);job=null;controls();}
  }
  function waitFor(v,name,start,signal,timeout=3200){
    return new Promise((resolve,reject)=>{
      signal.throwIfAborted();
      const end=err=>{
        clearTimeout(timer);
        v.removeEventListener(name,ok);v.removeEventListener('error',bad);
        signal.removeEventListener('abort',cancel);
        if(err)reject(err);else resolve();
      };
      const ok=()=>end(),bad=()=>end(Error('Cannot decode this recording. Try a seekable WebM or MP4.'));
      const cancel=()=>end(signal.reason);
      const timer=setTimeout(()=>end(Error('Frame unavailable. Try a short, seekable recording.')),timeout);
      v.addEventListener(name,ok);v.addEventListener('error',bad);
      signal.addEventListener('abort',cancel);
      try{start();}catch(e){end(e);}
    });
  }
  async function seek(d,at,signal){
    signal.throwIfAborted();
    const v=d.video;
    if(v.seeking||v.readyState<2||Math.abs(v.currentTime-at/1000)>.0004){
      await waitFor(v,'seeked',()=>{v.currentTime=at/1000;},signal);
    }
    signal.throwIfAborted();
    if(v.seeking||v.readyState<2||v.videoWidth!==d.width||v.videoHeight!==d.height||Math.abs(v.currentTime-at/1000)>.003)
      throw Error('The requested sample was unavailable. Choose a continuous, constant-size clip.');
    return v;
  }
  function firstFrame(d,src){
    const ratio=Math.min(1,1920/d.width,1080/d.height);
    const base=canvas(Math.round(ratio*d.width),Math.round(ratio*d.height));
    base.getContext('2d').drawImage(src,0,0,base.width,base.height);
    d.first=base;
  }
  function sizeFor(d){return d.radius*2+1;}
  function copyCrop(src,p,w){
    const c=canvas(w,w),r=(w-1)/2;
    c.getContext('2d').drawImage(src,p.x-r,p.y-r,w,w,0,0,w,w);
    return c;
  }
  function drawMarks(){
    const d=current,board=$('board');
    board.width=d.first.width;board.height=d.first.height;
    const g=board.getContext('2d'),scale=board.width/d.width;
    g.drawImage(d.first,0,0);
    const unit=Math.max(.5,board.width/960,board.height/720);
    for(const [i,b] of select('mark').entries()){
      const p=d.points[i],icon=b.querySelector('canvas');
      b.setAttribute('aria-pressed',String(i===d.mark));
      b.querySelector('small').textContent=p?p.x+' / '+p.y:'Place mark';
      icon.width=icon.height=31;
      if(!p)continue;
      const iconG=icon.getContext('2d');
      // Preview crops use the reduced first frame. Tracking always samples
      // the original video or the full-resolution example.
      const src=isDemo(d)||d.video?.seeking||Math.abs(d.video.currentTime*1000-d.at)>.4?d.first:d.video;
      const ratio=src===d.first?scale:1;
      iconG.drawImage(src,(p.x-15)*ratio,(p.y-15)*ratio,31*ratio,31*ratio,0,0,31,31);
      iconG.fillStyle='#ffffff';iconG.fillRect(15,15,1,1);
      const x=(p.x+.5)*scale,y=(p.y+.5)*board.height/d.height;
      g.save();g.translate(x,y);g.scale(unit,unit);
      const color=i===0?'#ffcd6e':'#89f3df',r=i===d.mark?19:15;
      for(const [stroke,line] of [['#0b2435',5],[color,2]]){
        g.strokeStyle=stroke;g.lineWidth=line;g.beginPath();g.arc(0,0,r,0,2*Math.PI);g.stroke();
        g.beginPath();
        for(const k of [-1,1]){g.moveTo(0,6*k);g.lineTo(0,13*k);g.moveTo(6*k,0);g.lineTo(13*k,0);}
        g.stroke();
      }
      const dx=x+48*unit>board.width?-31:31,dy=y-42*unit<0?25:-25;
      g.translate(dx,dy);g.fillStyle='#0b2435';g.beginPath();g.arc(0,0,15,0,2*Math.PI);g.fill();
      g.fillStyle=color;g.font='bold 18px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(i+1,0,1);
      g.restore();
    }
  }
  function pair(){
    const a=slots.a,b=slots.b;
    for(const d of [a,b]){
      put(d.letter+'Max',d.result?px(d.result.maximum):'—');
      put(d.letter+'Step',d.result?'Largest step '+px(d.result.largestStep):'');
      put(d.letter+'Type',(isDemo(d)?'Illustration':'Recording')+(d.result?' · '+d.span+' ms':' · No result'));
    }
    const {delta,why,stepDelta}=S.compare(a,b);
    const signed=v=>(v>0?'+':'')+px(v).replace('-','−');
    put('difference',delta===null?'—':signed(delta));
    put('stepDifference',stepDelta===null?'':'Largest step difference '+signed(stepDelta));
    put('gate',why);
  }
  function chart(){
    const d=current,r=d.result,index=+$('position').value;
    const svg=$('travel'),doc=document;
    svg.replaceChildren();
    const paint=(name,props,text='')=>{
      const el=doc.createElementNS('http://www.w3.org/2000/svg',name);
      for(const [k,v] of Object.entries(props))el.setAttribute(k,v);
      el.textContent=text;svg.appendChild(el);
    };
    const raw=s=>Math.hypot(s.raw.x,s.raw.y);
    const scale=Math.max(2,Math.ceil(Math.max(...r.samples.map(raw),r.maximum)/2)*2);
    const X=i=>57+464*i/(r.samples.length-1),Y=value=>147-value*128/scale;
    const label={fill:'#d9e9eb','font-family':'Segoe UI, Arial, sans-serif','font-size':15};
    for(const f of [0,.25,.5,.75,1]){
      const y=Y(scale*f);
      paint('line',{x1:52,x2:525,y1:y,y2:y,stroke:'#486477'});
      paint('text',{x:44,y:y+5,'text-anchor':'end',...label},scale*f);
    }
    for(const f of [0,.5,1])paint('text',{x:X(f*(r.samples.length-1)),y:173,'text-anchor':f===0?'start':f===1?'end':'middle',...label},'+'+r.span*f+' ms');
    paint('line',{x1:X(index),x2:X(index),y1:10,y2:151,stroke:'#c1d6db','stroke-dasharray':'3 4'});
    const sample=r.samples[index];
    for(const [value,c,dash] of [[raw,'#f9cd77','6 4'],[s=>s.px,'#9ee2dc','none']]){
      const points=r.samples.map((s,i)=>X(i)+','+Y(value(s))).join(' ');
      paint('polyline',{points,stroke:c,'stroke-dasharray':dash,fill:'none','stroke-width':3});
      paint('circle',{cx:X(index),cy:Y(value(sample)),fill:c,r:5,stroke:'#12324e'});
    }
    const stamp=v=>'+'+(v.t-d.at)+' ms';
    put('moment',stamp(sample));
    put('sample','Subject '+px(raw(sample))+' · Ground shift '+px(Math.hypot(sample.camera.x,sample.camera.y))+
      ' · Relative '+px(sample.px)+' · Last step '+px(sample.step)+'. Requested '+seconds(sample.t)+' s. The decoder may repeat or skip pictures.');
    const table=$('crops');
    table.replaceChildren();
    const cell=text=>{const span=document.createElement('span');span.textContent=text;table.appendChild(span);};
    for(const text of ['','Subject','Ground 1','Ground 2'])cell(text);
    for(const [label,i] of [['First',0],[index===r.peak?'Peak':'Cursor',index],['Last',r.samples.length-1]]){
      cell(label);
      for(const item of d.frames[i]){
        const c=canvas(item.width,item.height);
        c.getContext('2d').drawImage(item,0,0);table.appendChild(c);
      }
    }
  }
  function render(){
    const d=current,r=d.result;
    for(const b of select('slot'))b.setAttribute('aria-pressed',String(b.dataset.slot===d.letter));
    put('source',isDemo(d)?'Illustration · No game footage':'Local recording · '+seconds(d.duration)+' s');
    $('source').classList.toggle('real',!isDemo(d));
    put('summary',r?px(r.maximum):'—');
    put('kind',(isDemo(d)?'Example ':'Clip ')+d.letter.toUpperCase());
    $('transport').hidden=isDemo(d);
    $('timeline').max=Math.max(0,d.duration-1);$('timeline').value=d.at;
    $('seconds').max=seconds(Math.max(0,d.duration-1));$('seconds').value=seconds(d.at);
    put('caption',isDemo(d)?'Known shift · '+(d.letter==='a'?12:3)+' px relative to the ground':'First requested sample · '+seconds(d.at)+' s');
    put('dim',d.width+' × '+d.height);
    $('span').value=d.span;$('radius').value=d.radius;
    $('findings').hidden=!r;
    $('confirmRow').hidden=isDemo(d);
    $('confirm').checked=d.checked;
    if(r){
      put('metrics','Peak '+px(r.maximum)+' · End '+px(r.final)+' · Ground disagreement ≤ '+px(r.disagreement));
      $('position').max=r.samples.length-1;$('position').value=r.peak;
      put('jump','Largest step · '+px(r.largestStep));
      chart();
    }else{
      $('crops').replaceChildren();$('travel').replaceChildren();put('metrics','');put('moment','');put('sample','');
    }
    drawMarks();pair();controls();
  }
  function show(){
    const d=current;
    render();
    if(d.result)say((isDemo(d)?'Example only. ':'')+d.result.samples.length+' requested positions. Check the three paths below. Lowest similarity '+d.result.correlation.toFixed(3)+'.');
    else say('Set the three points on the same first frame. All times are seek requests.');
  }
  function startScan(d){
    const tracker=S.tracker(d);
    const scratch=canvas(1,1),g=scratch.getContext('2d',{willReadFrequently:true});
    const frames=[];
    function sample(i,src){
      const positions=tracker.push(d.at+i*50,(x,y,w)=>{
        if(scratch.width!==w)scratch.width=scratch.height=w;
        g.drawImage(src,x,y,w,w,0,0,w,w);
        return S.grayscale(g.getImageData(0,0,w,w).data);
      });
      frames.push(positions.map(p=>copyCrop(src,p,sizeFor(d)+16)));
    }
    function finish(){d.result=tracker.finish();d.frames=frames;}
    return {sample,finish};
  }
  function example(d){
    const steps=d.span/50,task=startScan(d);
    for(let i=0;i<=steps;i++){
      E.draw(drawing,i,steps,d.letter);
      if(!i)firstFrame(d,drawing);
      task.sample(i,drawing);
    }
    task.finish();
  }
  async function scan(signal){
    const d=current;
    resetMeasure(d);render();
    if(isDemo(d)){example(d);show();return;}
    if(d.at+d.span>=d.duration)throw Error('Choose an earlier start or a shorter interval. The final request must be inside the clip.');
    const steps=d.span/50,task=startScan(d);
    for(let i=0;i<=steps;i++){
      say('Sampling '+(i+1)+' of '+(steps+1)+' · '+seconds(d.at+i*50)+' s');
      const src=await seek(d,d.at+i*50,signal);
      try{task.sample(i,src);}catch(e){throw Error('At +'+i*50+' ms · '+e.message+' Try a different detail or a shorter interval.');}
    }
    signal.throwIfAborted();task.finish();show();
  }
  async function open(file,signal){
    if(!file||!/\.(mp4|webm)$/i.test(file.name)||file.size<1||file.size>768*1024*1024)
      throw Error('Choose a nonempty MP4 or WebM up to 768 MiB.');
    say('Checking a muted local clip…');
    const d=card(current.letter,false),v=d.video=document.createElement('video');
    v.defaultMuted=true;v.muted=true;v.playsInline=true;v.preload='auto';v.pause();
    d.url=URL.createObjectURL(file);
    try{
      await waitFor(v,'loadeddata',()=>{v.src=d.url;v.load();},signal,7800);
      d.width=v.videoWidth;d.height=v.videoHeight;S.dimensions(d.width,d.height);
      d.duration=Math.floor(v.duration*1000);
      if(!Number.isFinite(d.duration)||d.duration<=250||d.duration>7200000)
        throw Error('Use a seekable clip longer than 250 ms and at most two hours.');
      if(d.duration<=500)d.span=250;
      firstFrame(d,await seek(d,0,signal));
    }catch(e){dispose(d);throw e;}
    dispose(current);slots[d.letter]=current=d;show();
  }
  function changeStart(ms){
    if(job||isDemo(current))return;
    const d=current;
    if(!Number.isFinite(ms)||ms<0||ms>d.duration-1){render();say('Choose a start inside the clip.',true);return;}
    if(ms===d.at){render();return;}
    run(async signal=>{
      try{
        const media=await seek(d,ms,signal);
        firstFrame(d,media);d.at=ms;d.mark=0;d.points=[null,null,null];resetMeasure(d);show();
      }catch(e){render();throw e;}
    });
  }
  function setMark(x,y){
    const d=current;
    if(job)return;
    d.points[d.mark]={x:Math.min(d.width-1,Math.max(0,x)),y:Math.min(d.height-1,Math.max(0,y))};
    resetMeasure(d);
    const empty=d.points.indexOf(null);
    if(empty>=0)d.mark=empty;
    show();
  }
  $('board').onclick=event=>{
    const box=$('board').getBoundingClientRect();
    setMark(Math.floor((event.clientX-box.left)*current.width/box.width),
      Math.floor((event.clientY-box.top)*current.height/box.height));
  };
  $('board').onkeydown=e=>{
    const key={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(!key||job)return;
    e.preventDefault();
    const d=current,pos=d.points[d.mark]||{x:Math.floor(d.width/2),y:Math.floor(d.height/2)};
    if(d.points[d.mark])setMark(pos.x+key[0],pos.y+key[1]);
    else setMark(pos.x,pos.y);
  };
  for(const el of select('slot'))el.onclick=()=>{if(!job){current=slots[el.dataset.slot];show();}};
  for(const el of select('mark'))el.onclick=()=>{
    if(!job){current.mark=+el.dataset.mark;drawMarks();$('board').focus({preventScroll:true});}
  };
  for(const key of ['span','radius'])$(key).onchange=()=>{
    if(!job){current[key]=+$(key).value;resetMeasure(current);show();}
  };
  $('open').onclick=()=>$('file').click();
  $('file').onchange=()=>{
    const file=$('file').files[0];$('file').value='';
    if(file)run(signal=>open(file,signal));
  };
  $('reset').onclick=()=>{
    if(job)return;
    const d=card(current.letter);example(d);dispose(current);slots[d.letter]=current=d;show();
  };
  $('stop').onclick=()=>job?.signal.abort(Error('Scan stopped. No partial result was saved.'));
  $('scan').onclick=()=>run(scan,true);
  $('back').onclick=()=>changeStart(Math.max(0,current.at-50));
  $('next').onclick=()=>changeStart(Math.min(current.duration-1,current.at+50));
  $('timeline').oninput=()=>{$('seconds').value=seconds(+$('timeline').value);};
  $('timeline').onchange=()=>changeStart(+$('timeline').value);
  $('seconds').onchange=()=>changeStart(Math.round($('seconds').valueAsNumber*1000));
  $('position').oninput=chart;
  for(const key of ['peak','before','jump'])$(key).onclick=()=>{
    const r=current.result;
    if(!job&&r){$('position').value=key==='peak'?r.peak:key==='before'?r.jump-1:r.jump;chart();}
  };
  $('confirm').onchange=()=>{current.checked=$('confirm').checked;pair();};
  $('export').onclick=()=>{
    const values={format:'movement-1',interval:'Requested 50 ms seeks. Decoded frames may repeat or skip.',
      units:'Native picture pixels. Subtract the average ground translation.',comparison:S.compare(slots.a,slots.b)};
    for(const d of Object.values(slots))values[d.letter]={source:d.source,checked:d.checked,result:d.result};
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(values,null,2)],{type:'application/json'}));
    a.download='movement-review.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  window.addEventListener('pagehide',ev=>{
    if(ev.persisted)return;
    job?.signal.abort();for(const d of Object.values(slots))dispose(d);
  });
  example(slots.a);example(slots.b);show();
})();
