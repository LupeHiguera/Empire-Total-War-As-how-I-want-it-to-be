const $=id=>document.getElementById(id),all=s=>[...document.querySelectorAll(s)];
const payload=JSON.parse($('source').textContent);
const {report,tracks,cache}=payload;
const canvas=$('view'),overlay=$('overlay'),ctx=overlay.getContext('2d');
const gl=canvas.getContext('webgl2',{antialias:true,alpha:true,premultipliedAlpha:false,
  powerPreference:'low-power',preserveDrawingBuffer:true});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const add=(v,w,t=1)=>v.map((x,i)=>x+t*w[i]);
const dot=(v,w)=>v.reduce((s,x,i)=>s+x*w[i],0);
const assets={models:[],rigs:{}},pointers=new Map();
const shots={front:[-11,5,1.34,.04,.005],rear:[174,2,1.25,0,-.014],side:[-76,3,1.12,0,0],full:[-26,6,1,0,0]};
const params=new URLSearchParams(location.search);
function initial(key,choices,fallback){
  const s=params.get(key);
  return choices.includes(s)?s:fallback;
}
const state={mode:initial('mode',['fit','dress'],'fit'),view:initial('view',Object.keys(shots),'front'),
  body:initial('body',['1','2'],'2'),lod:initial('lod',['1','2','3','4'],'1'),
  clip:initial('clip',Object.keys(report.series),'E'),frame:0,
  yaw:0,pitch:0,zoom:1,x:0,y:0};
const full=()=>state.view==='full',dress=()=>state.mode==='dress';
const rows=()=>report.series[state.clip][2*(state.lod-1)+Number(state.body)-1];
const end=()=>rows().length-1;
const active=()=>rows()[state.frame];
const drill=()=>Object.hasOwn(report.guard.clips,state.clip);
const mark=()=>drill()?Math.floor(end()/2):({anim:63,patch:66}[state.clip]??15);
const toss=()=>state.clip==='anim'||state.clip==='patch';
const number=n=>n.toLocaleString('en-US');
let ready=false,program,depth,shade,running=false,request=0,start=0,from=0;
const startFrame=Number(params.get('frame'));
if(Number.isInteger(startFrame))state.frame=clamp(startFrame,0,end());
$('clip').value=state.clip;
for(const key of ['bare','gear','light','point'])$(key).checked=params.get(key)==='1';
if(!params.has('point'))$('point').checked=true;

function chooseView(id){
  const [yaw,pitch,zoom,x,y]=shots[id];
  Object.assign(state,{view:id,yaw,pitch,zoom,x,y});
}
chooseView(state.view);
const turn=(basis,yaw,pitch)=>{
  const y=yaw*Math.PI/180,p=pitch*Math.PI/180;
  const [x,u,v]=basis;
  const right=x.map((a,i)=>a*Math.cos(y)-v[i]*Math.sin(y));
  const f=v.map((a,i)=>a*Math.cos(y)+x[i]*Math.sin(y));
  const up=u.map((a,i)=>a*Math.cos(p)-f[i]*Math.sin(p));
  const eye=f.map((a,i)=>a*Math.cos(p)+u[i]*Math.sin(p));
  return [right,up,eye];
};
function panels(){
  const w=canvas.width,h=canvas.height;
  if(matchMedia('(max-width:488px)').matches){
    const split=Math.floor(h/2);
    return [[0,0,w,split],[0,split,w,h-split]];
  }
  const split=Math.floor(w/2);
  return [[0,0,split,h],[split,0,w-split,h]];
}
function rig(){
  const p=state.frame*656;
  return assets.rigs[state.clip].subarray(p,p+656);
}
function camera(m,box){
  const take=(id,column=3)=>Array.from(m.subarray(id*16+4*column,id*16+4*column+3));
  const axes=full()?[[1,0,0],[0,1,0],[0,0,1]]:[take(13,1),take(13,0),take(13,2)];
  const [right,up,eye]=turn(axes,state.yaw,state.pitch);
  const base=take(0);
  // Follow the height change into a kneel without chasing each step.
  const crouch=clamp((.90-base[1])/.38,0,1);
  const pivot=full()?[base[0],.99-.33*crouch,base[2]]:add(add(take(13),axes[1],.104),axes[2],.035);
  const look=add(add(pivot,right,state.x),up,state.y);
  const [x,y,w,h]=box;
  const unit=state.zoom*Math.min(w/(full()?1.35:.65),h/(full()?2.45-.76*crouch:.98));
  const shift=[-base[0],0,-base[2]];
  const screen=p=>{
    const d=add(p,look,-1);
    return [x+w/2+dot(d,right)*unit,y+h/2-dot(d,up)*unit];
  };
  return {right,up,eye,look:add(look,shift),shift,unit,screen};
}
function panel(i,box,m){
  const [x,y,w,h]=box;
  const cam=camera(m,box),model=assets.models[state.lod-1],which=state.body-1;
  const outfit=model.sets[dress()?1:i];
  const study=dress()&&i===1;
  const [side,high,sun]=turn([cam.right,cam.up,cam.eye],-32,39);
  const bind=(slot,map)=>{gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(gl.TEXTURE_2D,map);};
  for(const shadow of [true,false]){
    const {p,u}=program[shadow?'depth':'lit'];
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER,shadow?shade:null);
    if(shadow){
      gl.viewport(0,0,1024,1024);
      gl.clear(gl.DEPTH_BUFFER_BIT);
    }else gl.viewport(x,canvas.height-y-h,w,h);
    gl.uniform1i(u.shadow,shadow);
    gl.uniform1i(u.diffuseMap,0);gl.uniform1i(u.materialMap,1);gl.uniform1i(u.sunMap,2);
    bind(2,shadow?null:depth);
    gl.uniform3fv(u.light,sun);gl.uniform3fv(u.sunSide,side);gl.uniform3fv(u.sunUp,high);
    gl.uniform3fv(u.rightVec,cam.right);gl.uniform3fv(u.upVec,cam.up);gl.uniform3fv(u.eye,cam.eye);
    gl.uniform3fv(u.look,cam.look);gl.uniform3fv(u.shift,cam.shift);
    gl.uniform2f(u.scale,2*cam.unit/w,2*cam.unit/h);
    gl.uniformMatrix4fv(u['bones[0]'],false,m);
    function piece(g,maps,lit=false){
      gl.uniform1i(u.highlight,lit);
      gl.bindVertexArray(g.vao);
      bind(0,maps[0]);bind(1,maps[1]);
      gl.drawElements(gl.TRIANGLES,g.base,gl.UNSIGNED_SHORT,0);
    }
    piece(outfit.bodies[which],study?assets.study:assets.cloth);
    piece(outfit.belt,assets.cloth,$('light').checked);
    if(!$('bare').checked){
      piece(model.props[which],assets.cloth);
      if($('gear').checked)piece(assets.musket,assets.kit);
      if(state.clip==='anim'&&state.frame>=26&&state.frame<62)piece(assets.grenade,assets.kit);
    }
  }
  ctx.save();
  ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  if(full()&&!$('bare').checked){
    const [a,b]=cam.screen([m[12],0,m[14]]);
    const u=cam.unit;
    ctx.globalCompositeOperation='destination-over';
    const gradient=ctx.createRadialGradient(a,b,0,a,b,u*.65);
    gradient.addColorStop(0,'#071f2c7a');gradient.addColorStop(1,'#071f2c00');
    ctx.translate(a,b);ctx.scale(1,.1);ctx.translate(-a,-b);ctx.fillStyle=gradient;
    ctx.fillRect(a-u,b-u,u*2,u*2);
    ctx.restore();ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  }
  const show=!dress()&&$('point').checked;
  const hidden=show&&active().lines[2*i+Number(state.view==='rear')];
  if(hidden){
    const s=canvas.width/canvas.clientWidth;
    const point=k=>cam.screen(hidden.slice(k,k+3).map(x=>x/1e6));
    ctx.lineCap='round';ctx.beginPath();
    for(let j=0;j<hidden.length;j+=6){
      ctx.moveTo(...point(j));ctx.lineTo(...point(j+3));
    }
    ctx.strokeStyle='#201b19';ctx.lineWidth=7*s;ctx.stroke();
    ctx.strokeStyle='#ff9656';ctx.lineWidth=4*s;ctx.stroke();
  }else if(show&&i===0&&active().mark){
    const [a,b]=cam.screen(active().mark),s=canvas.width/canvas.clientWidth;
    ctx.strokeStyle='#471f13';ctx.lineWidth=5*s;
    ctx.beginPath();ctx.arc(a,b,11*s,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle='#ffe093';ctx.lineWidth=2.5*s;ctx.stroke();
    ctx.fillStyle='#ffedb6';ctx.beginPath();ctx.arc(a,b,2*s,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
}
function draw(){
  if(!ready)return;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const m=rig();
  panels().forEach((box,i)=>panel(i,box,m));
  if(gl.getError()!==gl.NO_ERROR)throw Error('The WebGL comparison could not be drawn.');
}
function resize(){
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  const s=Math.min(devicePixelRatio||1,2,2650/rect.width,1720/rect.height);
  for(const c of [canvas,overlay]){
    const w=2*Math.round(rect.width*s/2),h=2*Math.round(rect.height*s/2);
    if(c.width!==w)c.width=w;
    if(c.height!==h)c.height=h;
  }
  draw();
}
async function loadStage(){
  if(!gl||!window.DecompressionStream)throw Error('This view requires WebGL 2 and DecompressionStream. The measurements and controls remain available.');
  program={lit:compile(lit),depth:compile(unlit)};
  makeShadow();gl.enable(gl.DEPTH_TEST);
  for(const k of ['cloth','study','kit'])assets[k]=await materials(cache[k]);
  for(const k of ['musket','grenade'])assets[k]=await upload(cache[k]);
  for(const {sets,props} of cache.models){
    const model={sets:[],props:[]};
    for(const {belt,bodies} of sets){
      const pair={belt:await upload(belt),bodies:[]};
      for(const part of bodies)pair.bodies.push(await upload(part));
      model.sets.push(pair);
    }
    for(const part of props)model.props.push(await upload(part));
    assets.models.push(model);
  }
  for(const [k,data] of Object.entries(tracks)){
    const p=await array(data,Float32Array);
    if(p.length!==report.series[k][0].length*656)throw Error('The pose count changed.');
    assets.rigs[k]=p;
  }
  ready=true;resize();
  $('loading').hidden=true;
  document.body.dataset.status='ready';
}
function readout(){
  const f=state.frame,row=active(),rear=state.view==='rear';
  const mm=n=>n===0?'0':n<.1?'<0.1':n.toFixed(1);
  $('time').max=end();$('time').value=f;
  $('time').setAttribute('aria-valuetext',50*f+' milliseconds');
  $('ms').textContent=50*f+' ms';
  $('poseLabel').textContent='Pose '+(f+1)+' / '+(end()+1)+' · '+(toss()||drill()?'Installed clip':'Authored motion');
  $('coverLabel').textContent='Belt behind the coat · '+(rear?'back':'chest');
  for(const [i,k] of ['before','after'].entries()){
    const amount=document.createTextNode(mm(row.coverage[i][+rear])+' ');
    const unit=document.createElement('small');unit.textContent='mm';
    $(k).replaceChildren(amount,unit);
  }
  function surfaces(mask){
    return mask&1?mask&6?'the coat and the other strap':'the coat':mask&6?'the other strap':'';
  }
  const note=surfaces(row.old),trial=surfaces(row.fit);
  $('readings').classList.toggle('warning',!!(trial||row.coverage[1][+rear]));
  $('detail').textContent=trial?'The refitted strap meets '+trial+'. The length above counts only what the coat covers.':
    note?'The original strap meets '+note+'. The refit clears the coat and the other strap here.':
    'The lighter strap clears the coat and the other strap on both figures at this pose.';
  for(const [k,v] of [['open',0],['cue',mark()],['end',end()]])$(k).classList.toggle('current',f===v);
  const issues=[];
  if(row.fit&8)issues.push('a sleeve');
  if(row.fit&16)issues.push('a cuff');
  if(row.fit&32)issues.push('a hand');
  if(row.fit&64)issues.push('another clothing or head part');
  if(row.fit&128)issues.push('equipment');
  const other=row.fit&1024?'equipment':row.fit&512?'another part of the uniform':row.fit&256?'the coat':'';
  const message=issues.length?'The lighter strap touches '+issues.join(' and ')+'.':
    other?'The other strap touches '+other+'.':'Both figures use the same original head and face.';
  $('notice').classList.toggle('warning',row.added);
  const head='Detail '+state.lod+' · '+(state.lod==='4'?'Head 01':'Head 03')+'. ';
  $('notice').textContent=head+(row.added?'Added contact between '+row.reason+'.':message);
}
function sync(){
  for(const box of all('[data-choice]')){
    for(const btn of box.querySelectorAll('button'))btn.setAttribute('aria-pressed',String(btn.dataset.key===state[box.dataset.choice]));
  }
  $('cue').textContent=toss()?'Arm raised':drill()?'Midpoint':'Thrust';
  $('end').textContent=drill()?'Last pose':'Return';
  $('fitInfo').hidden=dress();$('dressInfo').hidden=!dress();
  $('right').textContent=dress()?'1770 study':'Refitted';
  $('point').disabled=dress();
  $('gear').disabled=$('bare').checked;
  $('lead').textContent=dress()?'Compare the collar and breast facings on the same figure. The cap and shoulder trim remain open questions.':
    state.view==='rear'?'Follow the lighter strap from shoulder to waist. Look where the straps cross on the back.':
    drill()?'Watch the straps as the shoulders turn. The refit can still cut through the coat or touch a musket in these recordings.':
    state.view!=='front'||toss()||!rows()[0].coverage[0][0]?'Follow the lighter strap around the torso. Both figures use the same recording. Turn on Highlight belt to trace its path.':
    'Follow the lighter strap from the shoulder on the left to the waist on the right. The blue coat hides part of it in the opening pose.';
  for(const [i,row] of all('#levels tr').entries())row.classList.toggle('active',i===state.lod-1);
  readout();draw();
}
function inspectMotion(key){
  play(false);
  const clip=report.series[key];
  let best;
  for(const [pair,poses] of clip.entries())for(const [frame,reading] of poses.entries()){
    const [first,last]=reading.coverage;
    const score=(reading.added?1e6:0)+(reading.fit&7?1e4:0)+Math.max(...(reading.fit&7?last:first));
    if(!best||score>best.score)best={score,pair,frame,reading};
  }
  const {pair,frame,reading}=best;
  const body=String(1+pair%2),lod=String(1+Math.floor(pair/2));
  Object.assign(state,{mode:'fit',clip:key,body,lod,frame});
  $('clip').value=key;
  const lengths=reading.coverage[Number(!!(reading.fit&7))];
  chooseView(lengths[1]>lengths[0]?'rear':'front');
  $('bare').checked=false;
  $('gear').checked=!!(reading.added&&reading.fit&(128|1024));
  $('point').checked=!reading.added;
  $('light').checked=!!reading.added;
  sync();
  focusViewer();
}
function focusViewer(){
  $('play').focus({preventScroll:true});
  document.querySelector('.workspace').scrollIntoView({block:'start'});
}
function ledger(){
  for(const option of $('clip').options){
    const key=option.value,s=report.clips[key]||report.guard.clips[key];
    const tr=document.createElement('tr'),first=document.createElement('td');
    const btn=document.createElement('button');
    btn.textContent=option.textContent;btn.onclick=()=>inspectMotion(key);
    first.append(btn);tr.append(first);
    for(const [j,n] of [s.samples,...s.main,s.newContacts].entries()){
      const td=document.createElement('td');
      td.textContent=number(n);
      if(n&&j===3)td.className='warning';
      tr.append(td);
    }
    $('actions').append(tr);
  }
}
function evidence(){
  ledger();
  const s=report.total,stats=s.flags;
  const g=report.guard.total;
  $('summary').textContent='In the bayonet attacks and throws, the lighter strap hits the coat or crossing strap in '+number(s.main[0])+' of '+number(s.samples)+' combinations of pose, body and detail. The refit clears both in every stored pose of these six motions.';
  $('stress').textContent='In 17 more motions, the lighter strap meets the coat or crossing strap in '+number(g.main[0])+' of '+number(g.samples)+' combinations before fitting and '+number(g.main[1])+' after.';
  $('trade').textContent='The refit adds at least one contact in '+number(g.newContacts)+' of these combinations. The checks include the other strap, sleeves, cuffs, equipment and the rest of the figure.';
  $('limits').textContent='In the six attack and throw clips, the closest measured gap is '+s.nearestMM.toFixed(2)+' mm. The lighter strap still touches sleeves in '+number(stats.sleeve[1])+' cases. The front of the other strap still intersects clothing on the torso in '+number(stats.frontCloth[1])+' cases.';
  for(const [i,level] of report.levels.entries()){
    const row=document.createElement('tr');
    for(const item of [i+1,level.samples,...level.main,level.nearestMM.toFixed(2)+' mm']){
      const td=document.createElement('td');td.textContent=item;row.append(td);
    }
    $('levels').append(row);
  }
}
function play(value){
  running=value;
  cancelAnimationFrame(request);
  $('symbol').setAttribute('d',value?'M4 2H8V16H4ZM11 2H15V16H11Z':'M4 2L16 9 4 16Z');
  $('play').setAttribute('aria-label',value?'Pause motion':'Play motion');
  if(!value)return;
  if(state.frame>=end())state.frame=0;
  start=performance.now();from=state.frame;
  readout();draw();
  request=requestAnimationFrame(tick);
}
function tick(t){
  if(!running)return;
  const frame=clamp(from+Math.floor((t-start)*Number($('rate').value)/50),0,end());
  if(frame!==state.frame){state.frame=frame;readout();draw();}
  if(frame===end())play(false);
  else request=requestAnimationFrame(tick);
}
function seek(f){
  play(false);
  state.frame=clamp(f,0,end());readout();draw();
}
for(const box of all('[data-choice]')){
  box.onclick=e=>{
    const key=e.target.closest('button')?.dataset.key;
    if(!key)return;
    if(box.dataset.choice==='view')chooseView(key);
    else state[box.dataset.choice]=key;
    sync();
  };
}
$('clip').onchange=e=>{play(false);state.clip=e.target.value;state.frame=0;sync();};
for(const btn of all('[data-shot]')){
  btn.onclick=()=>{
    play(false);
    const clip=btn.dataset.shot;
    Object.assign(state,{clip,mode:'fit',body:'2',lod:'1',frame:0});
    $('clip').value=clip;
    $('gear').checked=clip!=='E';
    for(const key of ['bare','point','light'])$(key).checked=false;
    chooseView(clip==='kreload'?'full':'front');
    $('point').checked=clip==='E';
    if(clip==='kreload')state.frame=mark();
    sync();
    focusViewer();
  };
}
$('time').oninput=e=>seek(+e.target.value);
$('rate').onchange=()=>{if(running)play(true);};
$('play').onclick=()=>play(!running);
$('prev').onclick=()=>seek(state.frame-1);$('next').onclick=()=>seek(state.frame+1);
$('open').onclick=()=>seek(0);$('end').onclick=()=>seek(end());$('cue').onclick=()=>seek(mark());
for(const key of ['bare','light','gear','point'])$(key).onchange=sync;
document.addEventListener('keydown',e=>{
  if(/^(INPUT|SELECT|BUTTON|SUMMARY|A)$/.test(e.target.tagName)&&e.target!==document.body)return;
  if(e.altKey||e.metaKey||e.ctrlKey)return;
  if(e.key==='ArrowLeft')seek(state.frame-1);
  else if(e.key==='ArrowRight')seek(state.frame+1);
  else if(e.code==='Space')play(!running);
  else return;
  e.preventDefault();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)play(false);});
window.addEventListener('blur',()=>play(false));
function zoom(f){state.zoom=clamp(state.zoom*f,.45,4);draw();}
$('in').onclick=()=>zoom(1.2);$('out').onclick=()=>zoom(1/1.2);
$('reset').onclick=()=>{chooseView(state.view);draw();};
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-.0012*e.deltaY));},{passive:false});
canvas.oncontextmenu=e=>e.preventDefault();
const span=()=>Math.hypot(...add(...pointers.values(),-1));
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);};
canvas.onpointermove=e=>{
  const old=pointers.get(e.pointerId);
  if(!ready||!old)return;
  const w=pointers.size===2?span():0,next=[e.clientX,e.clientY];
  pointers.set(e.pointerId,next);
  if(w>1){zoom(span()/w);return;}
  const [x,y]=add(next,old,-1);
  if(e.shiftKey||e.buttons===2){
    const s=canvas.width/canvas.clientWidth/camera(rig(),panels()[0]).unit;
    state.x=clamp(state.x-x*s,-2,2);state.y=clamp(state.y+y*s,-2,2);
  }else{
    state.yaw=(state.yaw-x*.43+540)%360-180;state.pitch=clamp(state.pitch+y*.4,-75,75);
  }
  draw();
};
canvas.onpointercancel=canvas.onpointerup=canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
function fallback(error){
  ready=false;play(false);$('loading').hidden=false;
  $('loading').textContent=error.message;
  document.body.dataset.status='measurements';
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback(Error('3D paused. Reload the local page to restore the viewer.'));});
evidence();sync();
new ResizeObserver(resize).observe($('stage'));
loadStage().catch(fallback);
