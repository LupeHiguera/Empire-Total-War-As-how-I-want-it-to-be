'use strict';
(()=>{
  const api=reviewSignals,fx=contactFixture,duties=reviewDuties;
  const $=id=>document.getElementById(id);
  const put=(id,msg)=>{$(id).textContent=msg;};
  const node=(tag,str,cls='')=>{const n=document.createElement(tag);n.textContent=str;n.className=cls;return n;};
  const fmt=t=>t==null?'—':(t/1000).toFixed(3)+' s';
  const signed=t=>t==null?'—':(t>0?'+':'')+t+' ms';
  const labels=()=>api.areas[current.mode];
  const marks=()=>api.markNames[current.mode];
  const videoLimit=1024*1024*1024;
  const colors=['#f5c876','#61dec2','#a3cfff'];
  const plotColors=['#97502c','#137260','#205e89'];
  const canvas=$('field'),ctx=canvas.getContext('2d');
  const sample=document.createElement('canvas'),pixels=sample.getContext('2d',{willReadFrequently:true});
  const videoOptions=(id,names)=>{
    const value=$(id).value;
    $(id).replaceChildren(...names.map((s,i)=>new Option(s,String(i))));
    if(value&&+value<names.length)$(id).value=value;
  };
  function slot(mode,demo=false,take=null){
    const assignment=take==='plain'||take==='cover';
    const moving=take==='drift'||take==='still';
    const count=moving?fx.drift.frames:take&&!assignment?fx.rally.frames:fx.frames;
    const duration=demo?(count-1)*fx.step:0;
    return {mode,light:'warm',focus:false,source:demo?'sample':'empty',w:fx.w,h:fx.h,duration,
      example:moving?'drift':assignment?'duties':take?'rally':undefined,take,
      at:0,result:null,marks:{},reviews:[],selected:null,zones:api.presets(mode),active:0,
      start:0,length:demo?duration/1000:10,step:demo?'50':'33.333',thumbs:new Map(),media:null,url:null};
  }
  // A link from the range planner only sets the initial study. No plan,
  // recording, sample or inferred observation is transferred to either slot.
  const slots=location.hash==='#decks'?{a:slot('decks'),b:slot('decks')}:
    location.hash==='#ranks'?{a:slot('ranks'),b:slot('ranks')}:
    location.hash==='#drift'?{a:slot('decks',true,'still'),b:slot('decks',true,'drift')}:
    location.hash==='#duties'?{a:slot('ranks',true,'plain'),b:slot('ranks',true,'cover')}:
    location.hash==='#rally'?{a:slot('ranks',true,'a'),b:slot('ranks',true,'b')}:
    {a:slot('ranks',true),b:slot('ranks')};
  const hasNotes=d=>!!d.result||Object.keys(d.marks).length>0||duties.active(d.duties);
  const sameStudy=(a,b)=>a.mode===b.mode&&a.source===b.source&&a.example===b.example&&a.source!=='empty';
  let key='a',current=slots.a,busy=null,pending=null,drag=null,draft=null;
  const motion=motionPanel.init(select);
  const ledger=dutyView.editor({
    get:()=>current,slots,changed:report,locked:()=>!!(busy||pending||draft),
    go(id,at,index){
      if(busy||pending||draft)return;
      if(id!==key){key=id;current=slots[key];drag=null;setup();}
      if(index!==undefined)select(index);
      else seek(at);
      canvas.scrollIntoView({block:'center'});
    }
  });
  function message(msg,warn=false){
    put('status',msg);$('status').classList.toggle('warn',warn);
  }
  function setup(){
    const d=current;
    for(const k of ['a','b'])$(k).setAttribute('aria-pressed',String(k===key));
    $('mode').value=d.mode;$('light').value=d.light;$('focus').value=d.focus?'detail':'full';
    $('deckTip').hidden=d.mode!=='decks';
    put('watchGuide',d.mode==='decks'?
      'For one broadside, mark Order or In range, then Turn, Out of range or End cycle. Use the same marks in both clips.':
      'For one volley, mark Fire order or In range, then Contact or End cycle. Use the same marks in both clips.');
    videoOptions('zone',labels());$('zone').value=String(d.active);
    videoOptions('anchor',marks());
    $('start').value=d.start/1000;$('length').value=d.length;$('step').value=d.step;
    $('bar').max=d.duration/1000;
    sample.width=d.w;sample.height=d.h;
    canvas.width=Math.max(d.w,720);canvas.height=Math.round(canvas.width*d.h/d.w);
    edit();
    message(d.source==='sample'?'Synthetic sample · no battle footage':d.source==='empty'?'Choose a clip for this slot.':
      'Local recording · '+d.media.videoWidth+' × '+d.media.videoHeight+' · '+fmt(d.duration));
    seek(d.at);
    controls();report();
  }
  function controls(){
    const lock=!!(busy||pending||draft),empty=current.source==='empty';
    for(const id of ['a','b','file','demo','mode','light','defaults','reverse','zone',
      'export','overlay','anchor','clearMarks'])$(id).disabled=lock;
    for(const id of ['redraw','apply','x','y','w','h'])$(id).disabled=!!(busy||pending)||empty;
    put('redraw',draft?'Cancel redraw':'Draw all three');
    for(const id of ['scan','back','next','bar'])$(id).disabled=lock||empty;
    for(const id of ['length','step','start','here','focus'])$(id).disabled=lock||current.source!=='video';
    $('copy').disabled=lock||empty||key!=='b'||slots.a.mode!==current.mode||slots.a.source!==current.source;
    $('scan').hidden=!!busy;$('halt').hidden=!busy;
    $('recheck').disabled=lock||!canRecheck(current);
    $('export').disabled=lock||(!hasNotes(slots.a)&&!hasNotes(slots.b));
    for(const b of document.querySelectorAll('#marks button,#events button,#selected button,#runs button'))b.disabled=lock;
    if(empty)for(const b of $('marks').children)b.disabled=true;
    ledger.enable();motion.lock(lock);
    preview();
  }
  function edit(){
    for(const id of ['x','y','w','h'])$(id).value=+(current.zones[current.active][id]*100).toFixed(2);
    put('areaNote',draft?'Draw '+labels()[draft.length]+' or set its percentages. Your last scan stays until all three areas are ready.':'');
  }
  function release(d){
    if(d.media){
      d.media.onseeked=null;d.media.onerror=null;d.media.pause();
      d.media.removeAttribute('src');d.media.load();
    }
    if(d.url)URL.revokeObjectURL(d.url);
    d.file=null;
  }
  function place(next){
    release(current);
    current=slots[key]=next;drag=null;setup();
  }
  function replaceFile(file){
    if(!file||busy||pending)return;
    if(file.size<24||file.size>videoLimit||!/\.(mp4|webm)$/i.test(file.name)){
      message('Choose an MP4 or WebM game clip up to 1 GiB.',true);return;
    }
    const d=slot(current.mode),v=document.createElement('video');
    d.light=current.light;d.focus=current.focus;
    v.muted=true;v.defaultMuted=true;v.volume=0;v.playsInline=true;
    v.disableRemotePlayback=true;v.disablePictureInPicture=true;v.preload='auto';
    d.media=v;d.file=file;d.url=URL.createObjectURL(file);
    pending=d;controls();message('Reading local video…');
    const fail=()=>{
      if(pending!==d)return;
      clearTimeout(timer);pending=null;release(d);controls();
      message('No usable video or duration. Try a short MP4 or WebM with a seekable timeline.',true);
    };
    const timer=setTimeout(fail,12000);
    v.onerror=fail;
    v.onloadeddata=()=>{
      if(pending!==d)return;
      try{
        d.rawW=v.videoWidth;d.rawH=v.videoHeight;
        [d.w,d.h]=api.dimensions(d.rawW,d.rawH);
        if(!Number.isFinite(v.duration)||v.duration<.3||v.duration>86400)throw Error('Duration');
      }catch{return fail();}
      clearTimeout(timer);pending=null;
      d.source='video';d.duration=Math.floor(v.duration*1000);v.onloadeddata=null;
      v.onseeked=()=>{if(d===current&&!busy){draw();preview();}};
      v.onerror=()=>{
        if(current!==d)return;
        if(busy)stop(false,'The decoder stopped.');
        message('This video can no longer be decoded. Choose another recording.',true);
      };
      place(d);
    };
    v.src=d.url;
  }
  function draw(){
    const d=current;
    if(d.source==='sample'){
      const f=Math.round(Math.min(d.at,d.duration)/fx.step);
      pixels.putImageData(new ImageData(fx.field(d.mode,f,d.take),fx.w,fx.h),0,0);
    }else if(d.media?.readyState>=2)pixels.drawImage(d.media,0,0,d.w,d.h);
    else{
      pixels.fillStyle='#133e35';pixels.fillRect(0,0,d.w,d.h);
    }
    paint();
  }
  function paint(){
    const d=current,w=canvas.width,h=canvas.height;
    ctx.drawImage(sample,0,0,w,h);
    if(d.source==='empty'){
      ctx.textAlign='center';ctx.fillStyle='#fffcf4';ctx.font='28px Georgia';
      ctx.fillText('Choose a recording or sample',w/2,h/2);
      return;
    }
    ctx.textAlign='left';
    if($('overlay').getAttribute('aria-pressed')==='true'||drag||draft){
      const shown=draft?(drag?[...draft,drag.box]:draft):d.zones;
      shown.forEach((zone,i)=>{
        const z=drag&&d.active===i?drag.box:zone;
        const x=z.x*w,y=z.y*h;
        ctx.strokeStyle=colors[i];ctx.lineWidth=d.active===i?3:1.8;
        ctx.setLineDash(i===d.active?[]:[8,5]);
        ctx.strokeRect(x,y,z.w*w,z.h*h);ctx.setLineDash([]);
        const tag=labels()[i];
        ctx.font='bold 18px Segoe UI';
        const labelWidth=ctx.measureText(tag).width+16,tx=Math.min(w-labelWidth,x),ty=y<28?y:y-26;
        ctx.fillStyle=colors[i];ctx.fillRect(tx,ty,labelWidth,26);
        ctx.fillStyle='#143e37';ctx.fillText(tag,tx+8,ty+20);
      });
    }
    if(d.source==='sample'){
      ctx.fillStyle='#d6e8df';ctx.font='bold 15px Segoe UI';
      ctx.fillText('SYNTHETIC  /  '+(d.at/1000).toFixed(2)+' s',16,h-15);
    }
  }
  const thumbKey=(zone,at)=>zone+'-'+at;
  // Keep the exact pixels the scanner saw around one lit point. Seeked video
  // can show a neighbouring frame, especially after millisecond rounding.
  function crop(frame,box,x,y){
    const w=Math.min(160,box.right-box.left),h=Math.min(96,box.bottom-box.top);
    const left=Math.max(box.left,Math.min(box.right-w,x-Math.floor(w/2)));
    const top=Math.max(box.top,Math.min(box.bottom-h,y-Math.floor(h/2)));
    const out=new ImageData(w,h);
    for(let row=0;row<h;row++){
      const pos=((top+row)*frame.width+left)*4;
      out.data.set(frame.data.subarray(pos,pos+w*4),row*w*4);
    }
    return out;
  }
  function keepFrames(b,frame,edges,at){
    if(b.mode==='decks'&&!b.first)b.first=frame;
    // Resolve a pulse before registering any new rise in that same frame.
    for(const {zone,at:start,x,y} of edges.faded){
      const saved=b.rises[zone];
      if(saved?.at===start&&b.thumbs.size<100){
        const images=[saved.before,saved.atFrame,frame].map(im=>crop(im,b.boxes[zone],x,y));
        const item={images};
        if(b.first){
          const pair=deckMotion.capture(b.first,saved.atFrame,{area:zone,x,y},b.boxes);
          item.motion={pair,pins:[null,null]};
        }
        b.thumbs.set(thumbKey(zone,start),item);
      }
      b.rises[zone]=null;
    }
    for(const zone of edges.rising)b.rises[zone]={at,before:b.lastImage,atFrame:frame};
    b.lastImage=frame;
  }
  function stills(d,e){
    const item=e&&d.thumbs.get(thumbKey(e.area,e.at));
    motion.show(d,e,item);
    const images=item?.images;
    const strip=$('stills');
    strip.replaceChildren();
    if(!images)return;
    const times=[e.from,e.at,e.until];
    images.forEach((im,i)=>{
      const fig=node('figure',''),c=node('canvas','');
      const caption=['Before','Signal','Faded'][i]+' · '+fmt(times[i]);
      c.width=im.width;c.height=im.height;c.setAttribute('aria-label',caption);
      c.getContext('2d').putImageData(im,0,0);
      fig.append(c,node('figcaption',caption));strip.append(fig);
    });
  }
  function preview(){
    ledger.cursor();
    const d=current,e=d.result?.events[d.selected];if(!e)return;
    const z=d.zones[e.area],c=$('crop'),ratio=z.w*d.w/(z.h*d.h);
    const cached=d.thumbs.has(thumbKey(e.area,e.at)),same=d.at===e.at;
    $('stills').hidden=!same||!cached;
    c.hidden=!$('stills').hidden;
    if(!c.hidden){
      c.width=Math.max(6,Math.min(600,Math.round(210*ratio)));c.height=Math.max(6,Math.round(c.width/ratio));
      c.getContext('2d').drawImage(sample,z.x*d.w,z.y*d.h,z.w*d.w,z.h*d.h,0,0,c.width,c.height);
    }
    const ready=same&&(cached||!d.media?.seeking)&&!busy&&!pending&&!draft;
    for(const id of ['visible','exclude','uncertain'])$(id).disabled=!ready;
    $('another').disabled=!!(busy||pending||draft)||!d.reviews.some((s,i)=>s==='uncertain'&&d.selected!==i);
    put('tip',ready?(cached?'Sampled crops around the signal. Mark only a flash you can see.':
      'Approximate seek preview only. Rescan a shorter interval for sampled crops.'):
      'Approximate preview at '+fmt(d.at)+'. Return to the candidate before deciding.');
  }
  function timeline(ms){
    current.at=ms;$('bar').value=ms/1000;put('time',fmt(ms));
  }
  function seek(ms){
    if(busy||pending)return;
    const d=current;
    let at=Math.max(0,Math.min(d.duration,Math.round(ms)));
    if(d.source==='sample')at=Math.round(at/fx.step)*fx.step;
    timeline(at);
    if(d.media&&Math.abs(d.media.currentTime-at/1000)>.0004)d.media.currentTime=at/1000;
    draw();preview();
  }
  function frame(n){
    seek(current.at+Math.round(n*Number(current.step)));
  }
  function scanExample(d){
    if(d.source!=='sample')throw Error('A synthetic study requires a sample slot');
    const s=api.scan({mode:d.mode,light:d.light,zones:d.zones,width:d.w,height:d.h});
    const b={mode:d.mode,thumbs:new Map(),boxes:api.bounds(d.w,d.h,d.zones),rises:[]};
    for(let i=0;i*fx.step<=d.duration;i++){
      const frame=new ImageData(fx.field(d.mode,i,d.take),d.w,d.h);
      keepFrames(b,frame,s.push(i*fx.step,frame.data),i*fx.step);
    }
    d.result=s.finish();d.thumbs=b.thumbs;d.reviews=d.result.events.map(()=>'uncertain');
    d.selected=d.result.events.length?0:null;
  }
  function analyzeDemo(){
    scanExample(current);
    report();seek(current.result.events[0]?.at??0);
  }
  function setAreas(zones,next){
    if(busy||pending)return;
    const d=current;
    try{
      if(draft){
        const proposed=[...draft,zones[d.active]];
        api.partialBounds(d.w,d.h,proposed);
        if(proposed.length<3){
          draft=proposed;
          d.active=draft.length;$('zone').value=String(d.active);edit();paint();return;
        }
        zones=proposed;next=0;draft=null;
      }
      api.bounds(d.w,d.h,zones);
    }
    catch(e){put('areaNote',e.message+'. The last valid areas are still active.');paint();return;}
    d.duties=undefined;
    d.zones=zones;d.active=next;$('zone').value=String(next);edit();
    d.result=null;d.selected=null;d.reviews=[];d.thumbs.clear();report();paint();
    put('areaNote','Areas updated. Scan again to check these positions.');
  }
  function point(e){
    const r=canvas.getBoundingClientRect();
    const clamp=n=>Math.min(1,Math.max(0,n));
    return {x:clamp((e.clientX-r.left)/r.width),y:clamp((e.clientY-r.top)/r.height)};
  }
  function rectangle(a,b){return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)};}
  canvas.onpointerdown=e=>{
    if(busy||pending||current.source==='empty'||e.button!==0||drag)return;
    canvas.setPointerCapture(e.pointerId);
    const first=point(e);drag={id:e.pointerId,first,box:rectangle(first,first)};
    paint();
  };
  canvas.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    drag.box=rectangle(drag.first,point(e));paint();
  };
  canvas.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return;
    const zones=current.zones.slice();zones[current.active]=rectangle(drag.first,point(e));
    drag=null;canvas.releasePointerCapture(e.pointerId);
    $('overlay').setAttribute('aria-pressed','true');
    setAreas(zones,(current.active+1)%3);
  };
  canvas.onlostpointercapture=canvas.onpointercancel=()=>{drag=null;paint();};
  // A cut or a pan can move the whole picture. Rechecking only helps
  // when we missed samples or the beginning or end of the requested span.
  const coverageGaps=r=>r.gaps.filter(g=>g.reason==='samples'||g.reason==='boundary');
  const canRecheck=d=>d.source==='video'&&d.result?.range&&coverageGaps(d.result).length>0;
  function stop(commit,reason=''){
    const b=busy;
    if(!b)return;
    busy=null;
    clearTimeout(b.timeout);
    const v=b.d.media;
    v.pause();v.playbackRate=1;
    v.onended=null;v.onplaying=null;
    v.removeEventListener('seeked',b.begin);
    if(b.id!==null)v.cancelVideoFrameCallback(b.id);
    if(commit){
      try{
        const result=b.scanner.finish(b.range);
        if(result.end-result.start<200)throw Error('Not enough distinct frames in that interval.');
        if(b.recheck&&coverageGaps(result).length)throw Error('The slower pass still missed part of the interval.');
        result.view=b.view;
        b.d.result=result;b.d.thumbs=b.thumbs;b.d.reviews=result.events.map(()=>'uncertain');
        b.d.selected=result.events.length?0:null;
        const missed=coverageGaps(result).length>0;
        message('Completed · '+result.frames+' frames sampled. '+(missed?
          'Missing samples. Check the interruptions before judging the flashes.':
          b.recheck?'Interval rechecked. Review each new candidate.':'Check the marked intervals.'),missed);
      }catch(err){reason=err.message;}
    }
    if(reason)message(reason+' Previous completed results retained.',true);
    report();seek(commit&&!reason?b.d.result.events[0]?.at??b.d.result.start:b.original);
  }
  function layout(d){
    return api.layout(d.rawW,d.rawH,d.zones,d.focus);
  }
  function scan(recheck=false){
    const d=current,v=d.media;
    if(busy||pending||d.source==='empty')return;
    if(draft||recheck&&!canRecheck(d))return;
    if(!v){analyzeDemo();return;}
    if(!v.requestVideoFrameCallback){message('This browser lacks video frame timestamps.',true);return;}
    // Re-read just the previous interval in one pass. Never splice two
    // recordings together or carry a verdict onto a newly detected flash.
    let start,finish;
    const speed=recheck ? .25 : .5;
    if(recheck){
      ({start,end:finish}=d.result.range);
    }else{
      start=Math.round($('start').valueAsNumber*1000);
      const len=$('length').valueAsNumber;
      if(!Number.isFinite(start)||start<0||start>d.duration-300||!(len>=1&&len<=30)){
        message('Choose a start within the clip and a length of 1 to 30 seconds.',true);return;
      }
      finish=Math.min(d.duration,start+Math.round(len*1000));
      d.start=start;d.length=len;
    }
    const view=layout(d),{width,height,zones}=view;
    const scanner=api.scan({mode:d.mode,light:d.light,width,height,zones});
    const buffer=document.createElement('canvas');
    buffer.width=width;buffer.height=height;
    const chosen=view.w===view.sourceWidth&&view.h===view.sourceHeight?
      pixels:buffer.getContext('2d',{willReadFrequently:true});
    const b={mode:d.mode,scanner,d,original:d.at,id:null,last:null,frames:0,presented:null,recheck,
      range:{start,end:finish},view,thumbs:new Map(),boxes:api.bounds(width,height,zones),rises:[]};
    busy=b;controls();message(recheck?'Rechecking the previous interval at ¼ speed…':'Reading selected interval…');
    b.timeout=setTimeout(()=>{if(busy===b)stop(false,'Time limit reached.');},(finish-start)/speed+12000);
    function sampleFrame(now,meta){
      if(busy!==b)return;
      if(document.hidden){stop(false,'Review tab hidden.');return;}
      const at=Math.round(meta.mediaTime*1000);
      if(at>finish){stop(true);return;}
      if(at>=start&&at!==b.last){
        try{
          if(v.videoWidth!==view.sourceWidth||v.videoHeight!==view.sourceHeight)throw Error('Video dimensions changed.');
          chosen.drawImage(v,view.x,view.y,view.w,view.h,0,0,width,height);
          const skipped=b.presented===null?0:Math.max(0,meta.presentedFrames-b.presented-1);
          const frame=chosen.getImageData(0,0,width,height);
          keepFrames(b,frame,scanner.push(at,frame.data,skipped),at);
          b.last=at;b.presented=meta.presentedFrames;
          timeline(at);
          if(++b.frames%3===1){
            if(chosen!==pixels)pixels.drawImage(v,0,0,d.w,d.h);
            paint();message('Scanning silently · '+b.frames+' frames · '+fmt(at));
          }
        }catch(err){stop(false,err.message);return;}
      }
      if(at>=finish){stop(true);return;}
      b.id=v.requestVideoFrameCallback(sampleFrame);
    }
    b.begin=()=>{
      if(busy!==b)return;
      v.removeEventListener('seeked',b.begin);
      v.muted=true;
      try{v.playbackRate=speed;}catch{stop(false,'This browser could not set the scan speed.');return;}
      b.id=v.requestVideoFrameCallback(sampleFrame);
      v.play().catch(()=>{if(busy===b)stop(false,'Playback was unavailable.');});
    };
    v.onended=()=>{if(busy===b)stop(true);};
    if(!v.seeking&&Math.abs(v.currentTime-start/1000)<.0004)b.begin();
    else{
      v.addEventListener('seeked',b.begin,{once:true});
      v.currentTime=start/1000;
    }
  }
  function table(id,rows){
    const body=$(id).tBodies[0];body.replaceChildren();
    for(const columns of rows){
      const tr=document.createElement('tr');
      columns.forEach((str,i)=>tr.append(node(i?'td':'th',str)));
      body.append(tr);
    }
  }
  function watch(){
    const pair=duties.pair(slots.a,slots.b);
    const own=pair.rows?pair[key]:api.cycle(current);
    return {own,pair};
  }
  function showSequences(observations,both){
    const box=$('runs');
    box.replaceChildren();
    if(!observations.some(o=>o.rows.some(r=>r.flashes.length)))return;
    $('sequence').hidden=false;
    const limited=observations.some(o=>o.state!=='ready'||o.rows.some(r=>r.pending||r.edges));
    put('runNote','Select an offset to inspect the original candidate. Each dot marks the first bright frame of a flash. Gold marks later flashes in the same area. '+
      (observations.some(o=>o.partial||o.gaps)?'Hatching marks gaps. ':'')+
      (limited?'Some frames or candidates remain unresolved. ':'')+
      'One light can represent many muskets or guns. Repeated light cannot identify a second volley.');
    const axis=node('div','','axis'),times=node('span','');
    axis.setAttribute('aria-hidden','true');
    for(const v of [0,.5,1])times.append(node('b',fmt(v*observations[0].duration)));
    axis.append(node('span',''),times);box.append(axis);
    for(let i=0;i<3;i++)for(const [j,o] of observations.entries()){
      const side=both?(j?'b':'a'):key;
      const row=o.rows[i],group=node('div',''),title=side.toUpperCase()+' · '+row.name;
      const rail=node('span','','rail'),buttons=node('span','','buttons');
      rail.setAttribute('aria-hidden','true');
      function segment(start,end,cls){
        if(end<=start)return;
        const mark=node('i','',cls);
        mark.style.left=(100*start/o.duration)+'%';
        mark.style.width=(100*(end-start)/o.duration)+'%';
        rail.append(mark);
      }
      const r=slots[side].result;
      for(const gap of [...r.gaps,{from:o.from,to:r.start},{from:r.end,to:o.to}]){
        segment(Math.max(0,gap.from-o.from),Math.min(o.duration,gap.to-o.from),'gap');
      }
      group.append(node('strong',title),rail,buttons);
      if(!row.flashes.length)buttons.append(node('span','Unconfirmed','note'));
      for(const [k,p] of row.flashes.entries()){
        const b=node('button',signed(p.offset),k?'later':'');
        b.dataset.slot=side;b.dataset.index=p.index;
        b.setAttribute('aria-label',title+' at '+fmt(p.at)+' · '+signed(p.offset)+' from '+o.start);
        b.title='Onset after '+signed(p.interval[0])+' and by '+signed(p.interval[1]);
        b.onclick=()=>{
          if(busy||pending||draft)return;
          if(key!==side)$(side).click();
          select(p.index);
          $('selected').scrollIntoView({block:'center'});
          $('jump').focus({preventScroll:true});
        };
        segment(p.interval[0],p.interval[1],k?'again':'');
        buttons.append(b);
      }
      box.append(group);
    }
  }
  function cycleReport(){
    const {own,pair}=watch(),both=!!pair.rows;
    $('sequence').hidden=true;
    $('runs').replaceChildren();
    $('rallyTip').hidden=true;
    $('oneCycle').hidden=['marks','unscanned'].includes(own.state);
    if($('oneCycle').hidden)return;
    const source=current.source==='sample'?'Synthetic sample':'Local recording';
    put('cycleType',source+' · '+(both?(pair.mismatch?'A and B · timing withheld':'Matched A and B'):'Slot '+key.toUpperCase()));
    $('cycleRows').hidden=!own.rows;
    if(!own.rows){
      put('cycleSummary','Check the marks. '+own.stop+' must come after '+own.start+'.');
      put('cycleNote','Use a single approach or volley. Clear any marks left over from another cycle.');
      put('cycleQuality','');return;
    }
    const span=own.start+' → '+own.stop+' · '+own.duration+' ms';
    put('cycleSummary',span+(both?' from each start. '+(pair.a.shortened||pair.b.shortened?
      'Both clips use the shorter interval.':''):' · '+fmt(own.from)+' to '+fmt(own.to)));
    for(const [id,single,two] of [['columnA','Seen','A offset'],['columnB','Offset','B offset'],['columnD','At edge','B − A']]){
      put(id,both?two:single);
    }
    table('cycleRows',both?pair.rows.map(r=>[r.name,...r.offsets.map(signed),signed(r.delta)]):
      own.rows.map(r=>[r.name,fmt(r.at),signed(r.offset),String(r.edges)]));
    const caveats=[];
    if(!both){
      if(pair.state==='settings')caveats.push('Match the study, recording type, light filter and framing.');
      else if(pair.state==='marks')caveats.push('The other slot needs matching start and end marks.');
      else caveats.push('Scan a second clip for an equal-duration comparison.');
    }
    const observations=both?[pair.a,pair.b]:[own];
    showSequences(observations,both);
    $('rallyTip').hidden=!(current.example==='rally'&&both&&!$('sequence').hidden);
    for(const [i,row] of observations.entries()){
      const notes=[],sum=k=>row.rows.reduce((n,r)=>n+r[k],0);
      if(row.partial)notes.push('part of this interval was outside the scan');
      if(row.gaps)notes.push('interruptions · '+row.gaps);
      if(sum('pending'))notes.push('still to review · '+sum('pending'));
      if(sum('edges'))notes.push('confirmed at a boundary · '+sum('edges'));
      if(notes.length)caveats.push((both?(i?'B':'A'):key.toUpperCase())+' · '+notes.join(', ')+'.');
    }
    if(both){
      const reasons=[...new Set(pair.rows.map(r=>r.reason).filter(Boolean))];
      if(reasons.length)caveats.push('Timing withheld · '+reasons.join(' / '));
      const spans=pair.rows.filter(r=>r.bounds).map(r=>r.name+' '+r.bounds.map(signed).join(' to '));
      if(spans.length)caveats.push('Sampling limits for B − A · '+spans.join(' · ')+'.');
      if(pair.state==='interrupted')caveats.push('A gap or incomplete scan prevents a timing comparison.');
      if(observations.some(o=>o.rows.some(r=>r.blocked)))caveats.push('Earlier uncertain flashes prevent some timing comparisons.');
    }
    put('cycleNote','Green marks the interval. Offsets use the first reviewed flash entirely inside it. A dash leaves the timing unconfirmed. Silence cannot prove a gun or rank held fire.');
    put('cycleQuality',caveats.join(' '));
  }
  function chart(){
    const svg=$('chart'),d=current,r=d.result;
    svg.replaceChildren();
    $('chart').hidden=!r;svg.style.display=r?'block':'none';if(!r)return;
    function add(tag,attrs,value=''){
      const item=document.createElementNS('http://www.w3.org/2000/svg',tag);
      for(const [key,value] of Object.entries(attrs))item.setAttribute(key,value);
      item.textContent=value;svg.append(item);return item;
    }
    const width=Math.min(832,Math.max(310,Math.floor(svg.parentNode.clientWidth-32)));
    const start=width<500?72:100,end=width-40,ticks=width<500?2:4;
    svg.setAttribute('viewBox','0 0 '+width+' 158');
    const range=r.range||r;
    const x=t=>start+(end-start)*(t-range.start)/(range.end-range.start);
    const {own}=watch();
    if(own.rows){
      const left=Math.max(own.from,range.start),right=Math.min(own.to,range.end);
      if(left<right)add('rect',{id:'cycleBand',x:x(left),y:10,width:x(right)-x(left),height:109,fill:'#d7ebdf'});
    }
    for(const g of r.gaps)add('rect',{x:x(g.from),y:10,width:Math.max(2,x(g.to)-x(g.from)),height:109,fill:'#edd9cf'});
    labels().forEach((label,i)=>{
      const y=29+i*36;
      add('text',{x:3,y:y+5,fill:'#163d34','font-size':16},label);
      add('line',{x1:start,x2:end,y1:y,y2:y,stroke:'#b5c9bf'});
    });
    for(const t of Object.values(d.marks))if(t>=range.start&&t<=range.end)
      add('line',{x1:x(t),x2:x(t),y1:9,y2:119,stroke:'#6b877a','stroke-dasharray':'5 3','stroke-width':2});
    for(let i=0;i<=ticks;i++){
      const at=range.start+(range.end-range.start)*i/ticks;
      add('text',{x:x(at),y:142,fill:'#435e58','font-size':14,'text-anchor':'middle'},(at/1000).toFixed(2)+' s');
    }
    r.events.forEach((e,i)=>{
      const state=d.reviews[i],cx=x(e.at),cy=29+e.area*36;
      if(i===d.selected)add('circle',{cx,cy,r:12,fill:'none',stroke:plotColors[e.area],'stroke-width':1.7});
      const dot=add('circle',{cx,cy,r:6.5,stroke:plotColors[e.area],'stroke-width':2.4,
        fill:state==='visible'?plotColors[e.area]:'#fffcf4',opacity:state==='exclude'?.35:1,cursor:'pointer'});
      dot.onclick=()=>select(i);
    });
  }
  function details(){
    const d=current,r=d.result,e=r?.events[d.selected];
    $('selected').hidden=!e;
    stills(d,e);
    if(!e)return;
    put('eventTitle',labels()[e.area]+' · '+fmt(e.at)+' · '+({uncertain:'Unsure',visible:'Visible',exclude:'Excluded'})[d.reviews[d.selected]]);
    put('interval','Previous frame '+fmt(e.from)+' · faded by '+fmt(e.until));
    for(const b of $('events').children)b.setAttribute('aria-current',String(+b.value===d.selected));
    for(const b of $('runs').querySelectorAll('button'))
      b.setAttribute('aria-current',String(b.dataset.slot===key&&+b.dataset.index===d.selected));
    preview();
  }
  function select(i){
    if(busy||pending||draft||!current.result?.events[i])return;
    current.selected=i;
    seek(current.result.events[i].at);chart();details();
  }
  function review(value){
    if(!current.result||busy||pending||current.selected===null||$(value).disabled)return;
    current.reviews[current.selected]=value;
    report();
  }
  function compare(){
    const {a,b}=slots,anchor=marks()[+$('anchor').value];
    const here=current;
    const hand=sameStudy(a,b)&&!duties.context(a,b)?api.manualPair(a,b):[];
    $('elapsed').hidden=hand.length===0;
    table('waits',hand.map(v=>[v.name,signed(v.a),signed(v.b),signed(v.delta)]));
    put('handSource',a.source==='sample'?'Synthetic examples':'Manually marked recordings');
    const rel=here.result&&here.marks[anchor]!=null?
      api.summarize(here.result,here.marks,here.reviews).rows.filter(r=>r.visible!==null)
        .map(r=>r.name+' '+signed(r.visible-here.marks[anchor])):[];
    put('relative',rel.length?'From '+anchor+' · '+rel.join(' · '):'');
    const unavailable=msg=>{table('compare',[]);put('comparison',msg);};
    if(!a.result||!b.result)return unavailable('Load and scan both slots. Mark the same event in both, then confirm visible flashes.');
    if(!sameStudy(a,b))return unavailable('Use the same study and two recordings, or the same synthetic example.');
    if(a.light!==b.light)return unavailable('Use the same light filter in both slots.');
    if(a.focus!==b.focus)return unavailable('Use the same framing option in both slots.');
    if(duties.involved(a,b))return unavailable('Action notes apply to the marked cycle only. Compare clear areas there.');
    const report=api.compare(a,b,anchor);
    table('compare',report.map(c=>[c.label,...c.offsets.map(signed),signed(c.delta)]));
    const bounds=report.filter(c=>c.bounds).map(c=>c.label+' '+c.bounds.map(signed).join(' to '));
    put('comparison',a.marks[anchor]==null||b.marks[anchor]==null?'Mark '+anchor+' on A and B to align the runs.':
      (a.source==='sample'?'Synthetic examples. ':'')+'Positive means later in the trial. '+
      (bounds.length?'Sampling windows assume exact marks. '+bounds.join(' · ')+'. Check gaps in both clips.':
        'Confirm one flash in the same area of both clips to compare timing.'));
  }
  function report(){
    ledger.paint(key);
    const d=current,r=d.result;
    const view=d.source==='video'?layout(d):null;
    put('resolution',view?(view.w===view.sourceWidth&&view.h===view.sourceHeight?
      'Full view':'Tight view')+' · '+view.w+' × '+view.h+' → '+view.width+' × '+view.height+
      (d.focus&&view.w===view.sourceWidth?' · No extra detail at this scale.':''):
      'For small flashes in a 4K clip, draw three close areas and try Around areas.');
    put('cursor',d.example==='drift'?'Practice · two lights from the top row. Check whether the target stays in its box.':
      d.example==='duties'?'Practice · geometric flash only. The action tags are hypothetical.':
      d.example==='rally'?'Last call · planted rank signals. The sample uses 181 frames at 50 ms intervals.':
      d.source==='sample'?'Synthetic pulses and a cut illustrate the review. The sample uses all 56 frames at 50 ms intervals.':
      d.source==='video'?'Seek and step by approximate clip time. Select a candidate to inspect its area. The original clip stays on this device.':
      'MP4 or WebM · up to 1 GiB · game window only');
    $('marks').replaceChildren();
    for(const label of marks()){
      const ms=d.marks[label];
      const b=node('button',label+(ms==null?'':' · '+fmt(ms)));
      b.setAttribute('aria-pressed',String(ms!=null));
      b.onclick=()=>{
        if(busy||pending||d.media?.seeking)return;
        if(ms===d.at)delete d.marks[label];else d.marks[label]=d.at;
        report();
      };
      $('marks').append(b);
    }
    const summary=r?api.summarize(r,d.marks,d.reviews):null;
    const intervals=Object.entries(api.manual(d.mode,d.marks));
    put('measurements',intervals.length?intervals.map(([k,v])=>k+' '+signed(v)).join(' · '):
      'Select a mark to set it here. Select it again at the same time to remove it.');
    put('health',r?r.events.length+' candidates · '+r.gaps.length+' interruptions':'No completed scan for this view.');
    $('missing').hidden=!canRecheck(d);
    if(canRecheck(d)){
      const gaps=coverageGaps(r),first=gaps[0];
      put('missedAt',gaps.length+(gaps.length===1?' sampling gap':' sampling gaps')+
        ' in the last scan. First gap from '+fmt(first.from)+' to '+fmt(first.to)+'.');
      put('recoverRange',fmt(r.range.start)+' – '+fmt(r.range.end));
    }
    put('sample',r?(d.source==='sample'?'Sample · ':'')+r.frames+' frames · '+fmt(r.start)+' to '+fmt(r.end):'Awaiting frames');
    $('empty').hidden=!!r?.events.length;
    put('empty',r?'No candidates passed. Look for hidden flashes, white smoke, motion or missing frames.':'Scan a clip or load the sample above.');
    $('quality').hidden=!r;
    $('events').replaceChildren();
    if(r){
      for(const [i,e] of r.events.entries()){
        const state=d.reviews[i],b=node('button',labels()[e.area]+' · '+fmt(e.at),state==='visible'?'yes':state==='exclude'?'no':'');
        b.value=i;b.title=state;b.onclick=()=>select(i);
        $('events').append(b);
      }
      const reasons={persistent:'long glow',interrupted:'lost candidate',edge:'no end frame',wide:'large change',grouped:'repeat',drift:'moving light'};
      put('rejecting','Longest sample interval '+r.peakGap+' ms. '+Object.entries(r.rejects).map(([k,n])=>reasons[k]+' '+n).join(' · ')+
        '. Shaded strips mark sampling gaps or widespread changes. Dashed lines show manual marks.');
      $('problems').replaceChildren(...r.gaps.map(g=>node('li',fmt(g.from)+' to '+fmt(g.to)+' · '+
        (g.reason==='motion'?'Large frame change':g.reason==='boundary'?'Missing end or start frames':
          g.missed?g.missed+' skipped callback frames':'Sample gap'))));
    }
    put('before',d.mode==='ranks'?'Before contact':'Before range exit');
    table('observed',summary?summary.rows.map(v=>[v.name,fmt(v.first),fmt(v.visible),v.before==null?'—':v.before?'Visible':'Unconfirmed']):[]);
    put('spread',summary?.spread==null?'Confirm one flash in each area to measure the interval between their first visible samples.':
      'First visible samples span '+summary.spread+' ms. Sampling window '+summary.bounds.join('–')+
      ' ms. Coincident samples cannot prove simultaneous shots.');
    chart();cycleReport();compare();controls();
    details();
  }
  // A visible byte difference rules out a renamed copy. Two edits of the
  // same battle can still differ. No filenames or fingerprints are exported.
  async function compareMedia(a,b){
    if(!a||!b)return 'unknown';
    if(a.size!==b.size)return 'different';
    const size=Math.min(a.size,65536);
    try{
      for(const start of new Set([0,Math.floor((a.size-size)/2),a.size-size])){
        const read=async file=>new Uint8Array(await file.slice(start,start+size).arrayBuffer());
        const left=await read(a),right=await read(b);
        if(left.length!==size||right.length!==size)return 'unknown';
        if(left.some((x,i)=>x!==right[i]))return 'different';
      }
      return 'indistinct';
    }catch{return 'unknown';}
  }
  async function notes(){
    function record(d){
      if(!hasNotes(d))return null;
      const {source,mode,zones,result,reviews,marks}=d;
      const extra=duties.active(d.duties)?{duties:d.duties}:{};
      return {source,example:d.example,mode,zones,marks,reviews,result,...extra,manual:api.manual(mode,marks),cycle:api.cycle(d),
        summary:result?api.summarize(result,marks,reviews):null};
    }
    const {a,b}=slots,anchor=marks()[+$('anchor').value];
    const pair=a.result&&b.result&&sameStudy(a,b)&&a.light===b.light&&a.focus===b.focus;
    const limited=duties.pair(a,b);
    const doc={schema:1,units:'media milliseconds',warning:'Suggestions require visual review. Missing evidence is inconclusive.',
      a:record(a),b:record(b),manualComparison:sameStudy(a,b)&&!duties.context(a,b)?api.manualPair(a,b):[],
      cycleComparison:limited.rows?limited:null,
      comparison:pair?{anchor,rows:duties.whole(a,b,anchor)}:null};
    const snapshot=structuredClone(doc);
    snapshot.mediaPair=await compareMedia(a.file,b.file);
    const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)+'\n'],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='Empire-review-'+Date.now()+'.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
  }
  $('file').onchange=()=>{const f=$('file').files[0];$('file').value='';replaceFile(f);};
  $('demo').onclick=()=>{place({...slot(current.mode,true),light:current.light});analyzeDemo();};
  for(const k of ['a','b'])$(k).onclick=()=>{
    if(k===key||busy||pending)return;
    key=k;current=slots[k];drag=null;setup();
  };
  $('mode').onchange=()=>{
    const d=current;
    if(d.take){
      place({...slot($('mode').value,true),light:d.light});analyzeDemo();return;
    }
    d.duties=undefined;d.dutyArea=0;
    d.mode=$('mode').value;d.zones=api.presets(d.mode);d.active=0;
    d.result=null;d.reviews=[];d.marks={};d.selected=null;d.thumbs.clear();setup();
    if(d.source==='sample')analyzeDemo();
  };
  $('focus').onchange=$('light').onchange=()=>{
    const d=current;
    d.light=$('light').value;d.focus=$('focus').value==='detail';
    d.result=null;d.selected=null;d.reviews=[];d.thumbs.clear();
    if(d.source==='sample')analyzeDemo();
    else{report();message('Filter updated. Scan again to check this setting.');}
  };
  $('zone').onchange=()=>{current.active=+$('zone').value;edit();paint();};
  $('redraw').onclick=()=>{
    drag=null;draft=draft?null:[];
    current.active=0;$('zone').value='0';
    $('overlay').setAttribute('aria-pressed','true');
    edit();controls();paint();
  };
  $('reverse').onclick=()=>setAreas(current.zones.slice().reverse(),0);
  $('copy').onclick=()=>setAreas(slots.a.zones.map(z=>({...z})),0);
  $('defaults').onclick=()=>setAreas(api.presets(current.mode),0);
  $('apply').onclick=()=>{
    const zones=current.zones.slice();
    zones[current.active]=Object.fromEntries(['x','y','w','h'].map(k=>[k,$(k).valueAsNumber/100]));
    setAreas(zones,current.active);
  };
  $('overlay').onclick=()=>{
    $('overlay').setAttribute('aria-pressed',String($('overlay').getAttribute('aria-pressed')!=='true'));paint();
  };
  $('back').onclick=()=>frame(-1);$('next').onclick=()=>frame(1);
  $('step').onchange=()=>{current.step=$('step').value;};
  $('bar').oninput=()=>seek(+$('bar').value*1000);
  $('start').onchange=()=>{current.start=+$('start').value*1000;};
  $('length').onchange=()=>{current.length=+$('length').value;};
  $('here').onclick=()=>{current.start=current.at;$('start').value=current.at/1000;};
  $('scan').onclick=()=>scan();$('halt').onclick=()=>stop(false,'Scan stopped.');
  $('recheck').onclick=()=>scan(true);
  $('jump').onclick=()=>{select(current.selected);canvas.scrollIntoView({block:'center'});};
  $('another').onclick=()=>{
    const d=current;
    for(let n=1;n<d.reviews.length;n++){
      const i=(d.selected+n)%d.reviews.length;
      if(d.reviews[i]==='uncertain'){select(i);break;}
    }
  };
  $('visible').onclick=()=>review('visible');$('exclude').onclick=()=>review('exclude');$('uncertain').onclick=()=>review('uncertain');
  $('clearMarks').onclick=()=>{current.marks={};report();};
  $('anchor').onchange=compare;
  $('export').onclick=notes;
  window.addEventListener('resize',chart);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&busy)stop(false,'Review tab hidden.');});
  window.addEventListener('pagehide',e=>{
    if(busy)stop(false,'Page closed.');
    if(!e.persisted){for(const s of Object.values(slots))release(s);if(pending)release(pending);}
  });
  if(current.example==='drift'){
    for(const d of [slots.a,slots.b]){
      scanExample(d);
      d.selected=1;d.at=fx.drift.last*fx.step;
      d.marks={Order:0,'End cycle':d.duration};
    }
    key='b';current=slots.b;setup();
  }else if(current.example==='duties'){
    for(const [i,d] of [slots.a,slots.b].entries()){
      scanExample(d);
      d.marks={'In range':100,'End cycle':2250};
      d.reviews=d.result.events.map(e=>e.area===0&&e.at===400?'visible':'uncertain');
      d.duties={...duties.blank(d.duration),phase:'first',setting:i?'works':'charge'};
      for(let n=0;n<3;n++)duties.rate(d,n,!i&&n===1?'partial':'clear');
      const log=i?[
        {at:700,area:0,kind:'pass',to:1},{at:1050,area:1,kind:'pass',to:2},
        {at:1500,area:2,kind:'reload'}
      ]:[{at:1050,area:0,kind:'reload'}];
      for(const event of log)duties.add(d,event);
      d.at=400;
    }
    ledger.open();setup();
  }else if(current.example==='rally'){
    // Only the two generated fixtures have known pulse times. Starting a
    // fresh scan, changing a region or opening a recording clears reviews.
    for(const d of Object.values(slots)){
      scanExample(d);
      d.reviews=d.result.events.map(e=>fx.rally[d.take].some(([area,f])=>
        area===e.area&&f*fx.step===e.at)?'visible':'uncertain');
      d.marks={'In range':0,Contact:d.duration};
      d.selected=d.result.events.findIndex(e=>e.at===7100);
      if(d.selected<0)d.selected=null;
      d.at=d.result.events[d.selected]?.at??0;
    }
    key='b';current=slots.b;setup();
  }else{
    setup();if(current.source==='sample')analyzeDemo();
  }
})();
