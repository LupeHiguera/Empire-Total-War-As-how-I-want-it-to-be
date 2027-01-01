function overlay(id,cam){
  if(!$('mark').checked||!$('show').checked)return;
  const point=source[id].markers[state.ms/5];
  if(!point)return;
  const [x,y]=cam.screen(point),ratio=canvas.width/canvas.clientWidth;
  const r=ratio*(state.focus==='hip'?16:10);
  for(const [line,color] of [[4,'#13262b99'],[2,'#ffc47f']]){
    rings.lineWidth=line*ratio;rings.strokeStyle=color;
    rings.beginPath();rings.arc(x,y,r,0,2*Math.PI);rings.stroke();
  }
}
function describe(){
  const contact=!comparing()&&Boolean(source.a.markers[state.ms/5]);
  $('labelA').classList.toggle('contact',contact);
  $('statusA').textContent=comparing()?'In both packs':contact?'Coat contact':'Coat clear';
  $('statusD').textContent=comparing()?'Viewer only':'Coat clear';
}
function update(){
  const {ms}=state;
  $('clock').textContent=stamp(ms);
  $('kind').textContent=ms%50?'Interpolated':'Stored pose';
  $('timeline').value=String(ms);
  $('timeline').setAttribute('aria-valuetext',stamp(ms));
  describe();
  $('prev').disabled=ms===0;$('next').disabled=ms===2000;
  for(const e of all('[data-t]'))e.classList.toggle('here',+e.dataset.t===ms);
  draw();
}
function layout(){
  for(const key of ['mode','focus','dress'])for(const b of all('[data-'+key+']')){
    b.setAttribute('aria-pressed',String(b.dataset[key]===state[key]));
  }
  const pair=comparing();
  $('locked').hidden=!pair;$('modes').hidden=pair;
  $('intro').textContent=pair?'Both use the wider guard. Choose Coat to compare the facings.':
    'Watch the stock pass the right hip as the grenadier draws back.';
  $('labelA').firstElementChild.textContent=pair?'1':'A';
  $('labelD').firstElementChild.textContent=pair?'2':'D';
  $('nameA').textContent=pair?'Exhibition':'First take';
  $('nameD').textContent=pair?'1770 study':'Wider guard';
  $('labelA').hidden=mode()==='d';$('labelD').hidden=mode()==='a';
  $('stage').className='stage '+(mode()==='both'?'split':'single');
  describe();
  resize();
}
function stop(){cancelAnimationFrame(request);request=0;$('play').textContent='Play';}
function seek(t){stop();state.ms=cap(Math.round(t/5)*5,0,2000);update();}
function play(){
  if(request){stop();return;}
  const speed=+$('speed').value,start=performance.now(),origin=state.ms===2000?0:state.ms;
  $('play').textContent='Pause';
  let previous=-Infinity;
  function advance(t){
    const next=Math.min(2000,origin+5*Math.round(Math.max(0,t-start)*speed/5));
    if(t-previous>=32||next===2000){state.ms=next;update();previous=t;}
    if(next===2000)stop();else request=requestAnimationFrame(advance);
  }
  request=requestAnimationFrame(advance);
}
function controls(){
  for(const b of all('[data-dress]'))b.onclick=()=>{state.dress=b.dataset.dress;layout();};
  for(const b of all('[data-focus]'))b.onclick=()=>{focus(b.dataset.focus);layout();};
  for(const b of all('[data-mode]'))b.onclick=()=>{state.mode=b.dataset.mode;layout();};
  for(const b of all('[data-t]'))b.onclick=()=>seek(+b.dataset.t);
  $('timeline').oninput=()=>seek(+$('timeline').value);
  $('timeline').onpointerdown=stop;
  $('play').onclick=play;
  $('speed').onchange=()=>{if(request){stop();play();}};
  $('prev').onclick=()=>seek(state.ms-50);$('next').onclick=()=>seek(state.ms+50);
  $('reset').onclick=()=>{focus('full');layout();};
  $('show').onchange=$('mark').onchange=draw;
  orbit();
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.target.matches('a,button,select,input,summary'))return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();seek(state.ms+(e.key==='ArrowLeft'?-50:50));
    }
    if(e.code==='Space'){e.preventDefault();play();}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  window.addEventListener('pagehide',stop);
  canvas.addEventListener('webglcontextlost',()=>{
    stop();ready=false;$('loading').hidden=false;$('loading').textContent='The 3D context was lost. Reload the page to resume.';
  });
  new ResizeObserver(resize).observe(canvas);
}
async function init(){
  await loadStage();
  const query=new URLSearchParams(location.search);
  const pick=(k,options,fallback)=>options.includes(query.get(k))?query.get(k):fallback;
  focus(pick('view',Object.keys(shots),'full'));
  state.mode=pick('take',['a','d'],'both');
  state.dress=query.get('dress')==='compare'?'compare':query.get('dress')==='study'?'B':'A';
  const t=Number(query.get('ms'));
  state.ms=Number.isFinite(t)?cap(Math.round(t/5)*5,0,2000):0;
  $('revision').textContent='Uppland '+source.revision+' · Exhibition dress in both packs';
  controls();ready=true;layout();update();$('loading').hidden=true;
}
init().catch(e=>{$('loading').textContent=e.message;console.error(e);});
