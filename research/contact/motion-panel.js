'use strict';
// Advisory comparison of exact samples. The evidence remains the original
// signal and the player's own review. Manual pins live only in this tab.
const motionPanel=(()=>{
  const $=id=>document.getElementById(id),api=deckMotion;
  const label=reviewSignals.areas.decks;
  const colors=['#ffd284','#6de5cd','#b4d1ff'];
  const fmt=n=>(n/1000).toFixed(3)+' s';
  function shift(dx,dy){
    const moved=[];
    if(dx)moved.push(Math.abs(dx)+' px '+(dx>0?'right':'left'));
    if(dy)moved.push(Math.abs(dy)+' px '+(dy>0?'down':'up'));
    return moved.join(', ')||'no shift at scan scale';
  }
  const reason={
    interrupted:'The scan was interrupted before this signal.',
    edge:'Too little detail fits the search window near this edge.',
    flat:'There is too little contrast beside the signal.',
    limit:'The best match reached the edge of the search.',
    weak:'A patch beside the signal changed too much.',
    repeat:'Another location looks much the same.',
    disagree:'The two sides of the signal suggest different shifts.'
  };
  function init(select){
    const host=$('motionPanel'),frames=[$('motionStart'),$('motionNow')];
    const put=(id,s)=>{$(id).textContent=s;};
    let record=null,guides=true;
    function defaults(i){
      const {pair:{spot},auto}=record;
      if(i||auto.state!=='ok')return {...spot};
      return {x:spot.x-auto.dx,y:spot.y-auto.dy};
    }
    function render(view,i,pin,target){
      const frame=i?view.signal:view.first,c=frames[i];
      // Integer magnification keeps the observed pixels separate from the
      // indicator strokes and makes the two crops comparable at any width.
      const k=4,w=frame.width,h=frame.height;
      c.width=w*k;c.height=h*k;
      const ctx=c.getContext('2d'),thumb=document.createElement('canvas');
      thumb.width=w;thumb.height=h;
      thumb.getContext('2d').putImageData(new ImageData(frame.data,w,h),0,0);
      ctx.imageSmoothingEnabled=false;ctx.drawImage(thumb,0,0,c.width,c.height);
      if(!guides)return;
      ctx.scale(k,k);
      for(const [j,b] of view.boxes.entries()){
        ctx.strokeStyle=colors[j];ctx.lineWidth=.55;
        ctx.strokeRect(b.left,b.top,b.right-b.left,b.bottom-b.top);
        if(b.bottom>0&&b.top<h&&b.right>0&&b.left<w){
          const x=Math.max(b.left,0),y=Math.max(0,b.top);
          ctx.fillStyle='#0d2028db';ctx.fillRect(x,y,21,7);
          ctx.fillStyle=colors[j];ctx.font='bold 5px Segoe UI, sans-serif';
          ctx.fillText(label[j],x+2,y+5.2);
        }
      }
      if(target){
        const x=target.x+.5,y=target.y+.5;
        ctx.beginPath();ctx.arc(x,y,5.25,0,2*Math.PI);
        ctx.lineWidth=1.65;ctx.strokeStyle='#17242b';ctx.stroke();
        ctx.lineWidth=.8;ctx.strokeStyle='#ffe18e';ctx.stroke();
      }
      if(pin){
        const x=pin.x+.5,y=pin.y+.5;
        ctx.beginPath();ctx.moveTo(x-5,y);ctx.lineTo(x+5,y);ctx.moveTo(x,y-5);ctx.lineTo(x,y+5);
        ctx.lineWidth=1.8;ctx.strokeStyle='#0b2331';ctx.stroke();
        ctx.lineWidth=.8;ctx.strokeStyle='#80fff7';ctx.stroke();
      }
    }
    function paint(){
      $('motionGuides').setAttribute('aria-pressed',String(guides));
      const {pair,auto,pins,sourceRatio}=record;
      const n=pins.filter(Boolean).length;
      $('motionReset').disabled=!n;
      let verdict,detail='',why='',target=null,warn=true;
      if(n===1){
        verdict='Choose the same fitting in the other image';
        const mark=pins[0]||pins[1];
        detail=(pins[0]?'Start':'Signal')+' · '+mark.x+', '+mark.y+' in this crop';
        why='The shift stays open until both markers are placed.';
      }else if(n===0&&auto.state!=='ok'){
        verdict='No reliable local match';
        detail=reason[auto.state];
        why='Check a fixed part of the hull in both images. A missing match cannot establish a steady camera.';
      }else{
        const dx=n?pins[1].x-pins[0].x:auto.dx,dy=n?pins[1].y-pins[0].y:auto.dy;
        const check=api.locate(pair,dx,dy);
        const from=label[pair.area],to=label[check.index];
        target=check.state==='outside'?null:check;
        detail=(n?'Your markers':'Two matching patches')+' · '+shift(dx,dy);
        if(Math.abs(sourceRatio-1)>.01&&dy)detail+=' · about '+Math.round(Math.abs(dy)*sourceRatio)+' vertical pixels in the source';
        if(check.state==='different'){
          verdict=from+' box · check '+to;
          why='Undoing this shift places the lit pixel in '+to+'. Inspect the muzzle before assigning a deck. Use Unsure if you cannot identify it.';
        }else if(check.state==='same'){
          warn=false;verdict='Still inside '+from;
          why='The sampled point stays in the same box under this shift. Check which muzzle lit up before confirming.';
        }else{
          verdict=check.state==='gap'?'Between boxes':check.state==='outside'?'Outside the crop':'Near a box edge';
          why='A deck assignment is uncertain. Check both images or use a steadier interval.';
        }
      }
      $('motionReading').classList.toggle('warn',warn);
      put('motionStatus',verdict);put('motionDistance',detail);put('motionReason',why);
      render(pair,0,pins[0],target);render(pair,1,pins[1],pair.spot);
    }
    for(const [i,c] of frames.entries()){
      const mark=(x,y)=>{
        if(!record||host.inert)return;
        const {width:w,height:h}=record.pair.signal;
        guides=true;
        record.pins[i]={x:Math.max(0,Math.min(w-1,x)),y:Math.max(0,Math.min(h-1,y))};
        paint();
      };
      c.onclick=event=>{
        if(!record)return;
        const box=c.getBoundingClientRect(),im=record.pair.signal;
        mark(Math.floor((event.clientX-box.left)*im.width/box.width),
          Math.floor((event.clientY-box.top)*im.height/box.height));
      };
      c.onkeydown=e=>{
        if(!record)return;
        const step={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowRight:[1,0],ArrowLeft:[-1,0],Enter:[0,0]};
        if(!Object.hasOwn(step,e.key))return;
        e.preventDefault();
        const p=record.pins[i]||defaults(i),[x,y]=step[e.key];
        mark(p.x+x,p.y+y);
      };
    }
    $('motionGuides').onclick=()=>{if(record){guides=!guides;paint();}};
    $('motionReset').onclick=()=>{if(record){record.pins=[null,null];paint();}};
    $('motionEarly').onclick=()=>select(0);
    $('motionLate').onclick=()=>select(1);
    function show(d,e,item){
      const sample=d.source==='sample',demo=sample&&d.example==='drift';
      const before=demo?document.querySelector('#setup .toolbar'):$('quality');
      if(host.nextElementSibling!==before)before.before(host);
      if(record!==item?.motion)guides=true;
      record=item?.motion??null;
      host.hidden=!record;
      if(!record){
        for(const c of frames)c.width=c.height=1;
        return;
      }
      record.auto??=d.result.gaps.some(g=>g.to>d.result.start&&g.from<e.at)?
        {state:'interrupted'}:api.estimate(record.pair);
      record.sourceRatio=d.result.view?d.result.view.h/d.result.height:1;
      put('motionBadge',demo?'Practice · one opening, two flashes':(sample?'Synthetic sample':'Local recording')+' · Deck alignment');
      put('motionHeading',demo?'Which deck fired twice?':'Did the ship move?');
      $('motionSteps').hidden=!(demo&&d.result.events.length===2);$('motionLink').hidden=!demo;
      for(const [i,b] of ['motionEarly','motionLate'].entries())
        $(b).setAttribute('aria-pressed',String(d.selected===i));
      put('motionIntro',demo?'Both pulses come from the highest rail. A stays level. In B the target slides down 30 pixels before the second flash. The boxes stay fixed.':
        'These cuts show the same screen area at the start of the scan and at the selected signal. Compare the rails and ports across the box edges.');
      put('motionTimeA','Scan start · '+fmt(d.result.start));put('motionTimeB',label[e.area]+' signal · '+fmt(e.at));
      put('motionFoot','Gold rings mark the signal and its estimated earlier position when available. Turn Guides off for the original pixels. A two-pixel margin flags edges. Local motion can vary across the hull. Pictures and markers stay in this tab. Your review decisions stay unchanged.');
      paint();
    }
    return {show,lock:v=>{host.inert=v;}};
  }
  return {init};
})();
