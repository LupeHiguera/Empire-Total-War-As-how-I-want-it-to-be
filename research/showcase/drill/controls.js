'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const text=(id,label)=>{if($(id).textContent!==String(label))$(id).textContent=String(label);};
  const buttons=key=>Array.from(document.querySelectorAll('[data-'+key+']'));
  const mark=(key,value)=>buttons(key).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset[key]===String(value))));
  const canvas=$('field'),stage=Parade.make(canvas),q=new URLSearchParams(location.search);
  const options={year:q.get('year')==='1712'?1712:1775,pace:q.get('pace')==='steady'?'steady':'rush',
    mode:Drill.modes.includes(q.get('mode'))?q.get('mode'):'threat'};
  const custom=()=>options.mode==='manual';
  const tooltip=$('tooltip');
  let plan,time=0,focus=null,playing=false,request=null,last=0,preview=!custom(),trigger=null;
  // Both paces share the same elapsed time to first range. Slow down contact
  // just enough to inspect the pose, with no idle tail after the collision.
  const msec=13200;
  function build(){
    const {year,pace,mode}=options;
    plan=Drill.plan(year,pace,mode,trigger);
    for(const [key,value] of Object.entries(options))mark(key,value);
    for(const a of document.querySelectorAll('.study'))a.href='../tactics.html?year='+year+'&stage=0';
    text('roster',plan.subtitle);
    text('brief',year+'   /   '+(plan.early?'Pike & musket':'Line & grenadiers'));
    text('possible','/ '+plan.armed.length);
    $('rows').innerHTML=Array.from({length:plan.ranks},(_,i)=>'<div class="count-row"><span>Rank '+(i+1)+'</span>'+
      '<div class="band"><i></i><i></i></div><b></b></div>').join('');
    const compared=Drill.modes.filter(m=>m!=='manual'||mode==='manual');
    $('compare').innerHTML=compared.map(m=>{
      const result=Drill.plan(year,pace,m,trigger);
      const waiting=m==='manual'&&trigger===null;
      return '<button class="compare'+(mode===m?' active':'')+'" data-order="'+m+'" title="Switch to this order"><span>'+
        Drill.names[m]+'</span><span class="band"><i style="width:'+result.total/plan.armed.length*100+'%"></i></span><b>'+
        (waiting?'–':result.total)+'</b></button>';
    }).join('');
    $('give').hidden=!custom();
    const line={
      threat:plan.order==='volley'?['A volley against the rush','The rear ranks would run out of time. Wait for late arrivals, then signal every ready musket together.']:
        ['Time for rank fire','The riders are slower. The officer chooses successive releases so each group can take its turn.'],
      front:['Only the first rank','The front rank fires once. Watch the rear ranks hold their weapons even when fully loaded.'],
      ranks:plan.early?['Rear pair first','The back pair steps into gaps and fires. The front pair waits for a later signal. A rush can cut it short.']:
        ['One rank at a time','The first rank kneels. Each rank receives its own signal. A rush can reach the line before the third signal.'],
      volley:['One fixed signal','Everyone who is loaded and in place fires together. Late arrivals miss the opening.'],
      manual:['Your signal','Start the riders. Wait for the ready count to climb, then give fire before the line braces.']
    }[mode];
    text('decision',line[0]);text('explain',line[1]);
    time=preview?Math.min(plan.contact,plan.signal+.02):Math.min(time,plan.end);
  }
  function tip(hit){
    tooltip.hidden=!hit;if(!hit)return;
    tooltip.firstElementChild.textContent=hit.title;
    tooltip.lastElementChild.textContent=hit.note;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    tooltip.style.left=Math.max(4,Math.min(w-tooltip.offsetWidth-5,hit.x/stage.W*w+12))+'px';
    const y=hit.y/stage.H*h;
    tooltip.style.top=Math.max(3,Math.min(h-tooltip.offsetHeight-3,y>78?y-25-tooltip.offsetHeight:y+16))+'px';
  }
  function paint(){
    const snapshot=Drill.frame(plan,time),{ready,fired,phase}=snapshot;
    tip(stage.render(plan,time,focus));
    text('phase',(preview?'Preview · ':'')+phase);
    text('shots',fired);
    text('ready',time>=plan.cutoff||fired&&!ready?(plan.armed.length-fired)+' unfired':ready+' ready');
    text('play',playing?'Ⅱ Pause':time>=plan.end?'↻ Replay':'▶ Play');
    $('clock').value=Math.round(time/plan.end*1000);
    $('clock').setAttribute('aria-valuetext',phase+' · '+fired+' fired');
    for(const [i,r] of snapshot.rows.entries()){
      const bar=$('rows').children[i],parts=bar.querySelectorAll('i');
      parts[0].style.width=r.fired/r.count*100+'%';
      parts[1].style.width=r.ready/r.count*100+'%';
      bar.lastElementChild.textContent=r.fired+' / '+r.count;
      bar.title='Original rank '+(i+1)+' · '+r.fired+' fired · '+r.ready+' ready';
    }
    if(custom()){
      const closed=time>=plan.cutoff,early=time<plan.entry;
      $('give').disabled=trigger!==null||early||closed;
      text('give',trigger!==null?'Signal given':closed?'Window closed':early?'Wait for range':'Give fire · '+ready);
      if(trigger!==null)text('explain',time<trigger?'Replaying your order. The men will fire at the chosen point.':
        plan.total+' of '+plan.armed.length+' fired on your signal. Reset to try a different moment.');
      else if(closed)text('explain','The riders closed before your signal. Reset to give the men another chance.');
      else text('explain',early?'Start the riders. Wait for the ready count to climb, then give fire before the line braces.':
        'You can fire now. Wait for stragglers if you think there is time.');
    }
  }
  function pause(){
    playing=false;
    if(request!==null)cancelAnimationFrame(request);
    request=null;
  }
  function tick(now){
    if(!playing)return;
    if(now-last>=1000/30){
      time=Math.min(plan.end,time+Math.min(100,now-last)/msec);last=now;
      if(time>=plan.end)pause();
      paint();
    }
    if(playing)request=requestAnimationFrame(tick);
  }
  function reset(){
    pause();time=0;preview=false;focus=null;
    if(trigger!==null){trigger=null;build();}
    paint();
  }
  function play(){
    if(playing){pause();paint();return;}
    if(preview||time>=plan.end)reset();
    playing=true;last=performance.now();focus=null;paint();request=requestAnimationFrame(tick);
  }
  function choose(key,value){
    const old=options[key];
    if(old===value)return;
    pause();focus=null;trigger=null;
    options[key]=value;
    if(custom()){preview=false;time=0;}
    else if(old==='manual')preview=true;
    build();paint();
  }
  function seek(t){
    pause();preview=false;time=Math.min(plan.end,Drill.clamp(t));focus=null;paint();
  }
  for(const key of Object.keys(options)){
    for(const b of buttons(key))b.onclick=()=>choose(key,key==='year'?Number(b.dataset[key]):b.dataset[key]);
  }
  $('compare').onclick=e=>{
    const target=e.target.closest('[data-order]');
    if(target)choose('mode',target.dataset.order);
  };
  $('clock').oninput=e=>seek(Number(e.target.value)/1000*plan.end);
  $('reset').onclick=reset;$('play').onclick=play;
  $('give').onclick=()=>{
    if(!custom()||trigger!==null||time<plan.entry||time>=plan.cutoff)return;
    trigger=time;build();paint();
    text('feedback',plan.total+' fired.');
  };
  for(const button of buttons('stop'))button.onclick=()=>{
    seek({form:0,range:plan.entry,fire:(plan.signal??(plan.entry+.062))+.02,contact:plan.end}[button.dataset.stop]);
  };
  canvas.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')point(e);});
  canvas.addEventListener('pointerdown',point);
  function point(e){
    const b=canvas.getBoundingClientRect(),x=(e.clientX-b.left)*stage.W/b.width,y=(e.clientY-b.top)*stage.H/b.height;
    const hit=stage.inspect(x,y);
    if(focus!==(hit?.key||null)){focus=hit?.key||null;paint();}
  }
  canvas.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&focus){focus=null;paint();}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();paint();}});
  function resize(){stage.resize();paint();}
  build();
  resize();
  new ResizeObserver(resize).observe(canvas);
})();
