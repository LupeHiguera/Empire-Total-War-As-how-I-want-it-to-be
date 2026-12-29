const $=id=>document.getElementById(id),all=selector=>Array.from(document.querySelectorAll(selector));
const canvas=$('view'),deck=$('deck'),g=deck.getContext('2d');
const gl=canvas.getContext('webgl2',{antialias:true,alpha:true,premultipliedAlpha:false});
const rad=Math.PI/180,cap=(v,a,b)=>Math.max(a,Math.min(v,b));
const add=(v,w,k=1)=>v.map((x,i)=>x+w[i]*k),dot=(v,w)=>v.reduce((n,x,i)=>n+x*w[i],0);
function axes(yaw,pitch){
  const c=Math.cos(rad*yaw),s=Math.sin(rad*yaw),a=Math.cos(rad*pitch),b=Math.sin(rad*pitch);
  return [[c,0,-s],[-s*b,a,-c*b],[s*a,b,c*a]];
}
const defaults={yaw:-36,pitch:6,focus:'full',zoom:1,dx:0,dy:0};
const state={...defaults,id:'anim',frame:43,coat:'A'};
const tracks=source.tracks,models={};
const track=()=>tracks[state.id],timing=()=>track().timing;
const pose=()=>track().rig.subarray(state.frame*656,(state.frame+1)*656);
const joint=(p,k)=>Array.from(p.subarray(16*k+12,16*k+15));
const shown=()=>state.id==='anim'&&state.frame>=timing().on&&state.frame<timing().off;
let program,depth,shade,ready=false,request=0,tick=0,since=0;
function camera(p){
  const [right,up,eye]=axes(state.yaw,state.pitch);
  const w=canvas.width,h=canvas.height,hip=joint(p,0),head=joint(p,19),hand=joint(p,30);
  const anchors={full:[[hip[0],1.19,hip[2]],2.88,2.08],coat:[add(joint(p,13),[0,.025,0]),.97,.88],
    hand:[hand,.67,.72],head:[add(head,[0,.093,0]),.72,.72]};
  const [anchor,height,width]=anchors[state.focus];
  const scale=Math.min(w/width,h/height)*state.zoom;
  const look=add(add(anchor,right,state.dx),up,state.dy);
  const screen=point=>[w/2+scale*dot(add(point,look,-1),right),h/2-scale*dot(add(point,look,-1),up)];
  return {eye,right,up,look,scale,screen};
}
function floor(p,cam){
  g.clearRect(0,0,deck.width,deck.height);
  if(state.pitch<1||state.focus!=='full')return;
  const [x,,z]=joint(p,0),center=[x,0,z];
  function shade(point,w,h,a){
    const [x,y]=cam.screen(point);
    g.save();g.translate(x,y);g.scale(w*cam.scale,h*cam.scale);
    const shadow=g.createRadialGradient(0,0,0,0,0,1);
    shadow.addColorStop(0,'rgba(5,14,19,'+a+')');shadow.addColorStop(1,'rgba(5,14,19,0)');
    g.fillStyle=shadow;g.fillRect(-1,-1,2,2);g.restore();
  }
  shade(center,.83,.10,.42);
  const [a,b]=cam.screen(center);
  g.strokeStyle='#fff0c967';g.lineWidth=1;g.beginPath();
  g.ellipse(a,b,cam.scale*.74,cam.scale*.74*Math.sin(state.pitch*rad),0,0,Math.PI*2);g.stroke();
  for(const i of [11,12]){
    const ankle=joint(p,i),toe=joint(p,i===11?15:18);
    const sole=ankle.map((v,k)=>k===1?0:(v+toe[k])/2);
    shade(sole,.21,.045,cap(.88-(ankle[1]-.068)*4,.07,.85));
  }
}
function marker(p,cam){
  const ring=$('locator'),pt=joint(p,3),[x,y]=cam.screen(pt);
  // Do not follow the frozen attachment after its explicit OFF marker.
  ring.hidden=!$('mark').checked||(state.id==='anim'&&!shown());
  const d=canvas.clientWidth/canvas.width;
  const size=Math.max(19,cam.scale*d*(shown() ? .19 : .12));
  const overlap=state.focus==='coat'&&x<canvas.width*.5&&y*d+size/2>canvas.clientHeight-86;
  $('caption').classList.toggle('right',overlap);
  if(ring.hidden)return;
  Object.assign(ring.style,{left:x*d+'px',top:y*d+'px',width:size+'px',height:size+'px'});
}
function draw(){
  if(!ready)return;
  const rig=pose(),cam=camera(rig),[side,high,sun]=axes(state.yaw-32,39);
  floor(rig,cam);marker(rig,cam);
  const bind=(slot,t)=>{gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(gl.TEXTURE_2D,t)};
  for(const shadow of [true,false]){
    const {p,u}=program[shadow?'depth':'lit'];
    gl.useProgram(p);gl.bindFramebuffer(gl.FRAMEBUFFER,shadow?shade:null);
    gl.viewport(0,0,shadow?1024:canvas.width,shadow?1024:canvas.height);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(u.shadow,shadow);gl.uniform1i(u.diffuseMap,0);gl.uniform1i(u.materialMap,1);gl.uniform1i(u.sunMap,2);
    bind(2,shadow?null:depth);
    gl.uniform3fv(u.light,sun);gl.uniform3fv(u.sunSide,side);gl.uniform3fv(u.sunUp,high);
    gl.uniform3fv(u.rightVec,cam.right);gl.uniform3fv(u.upVec,cam.up);gl.uniform3fv(u.eye,cam.eye);
    gl.uniform3fv(u.look,cam.look);
    gl.uniform2f(u.scale,2*cam.scale/canvas.width,2*cam.scale/canvas.height);
    gl.uniformMatrix4fv(u['bones[0]'],false,rig);gl.uniform3f(u.shift,0,0,0);
    gl.uniform1i(u.highlight,0);
    for(const part of ['actor','musket','grenade']){
      if((part==='musket'&&!$('gun').checked)||(part==='grenade'&&!shown()))continue;
      const maps=part==='actor'?models.cloth:models.kit,src=models[part];
      bind(0,maps[0]);bind(1,maps[1]);gl.bindVertexArray(src.vao);
      gl.drawElements(gl.TRIANGLES,src.base,gl.UNSIGNED_SHORT,0);
    }
  }
  if(gl.getError()!==gl.NO_ERROR)throw Error('Rendering failed');
}
function coat(id){
  if(id===state.coat)return;
  gl.activeTexture(gl.TEXTURE0);
  for(const [i,r] of source.coats.entries()){
    gl.bindTexture(gl.TEXTURE_2D,models.cloth[i]);
    gl.texSubImage2D(gl.TEXTURE_2D,0,r.x,r.y,r.width,r.height,gl.RGBA,gl.UNSIGNED_BYTE,r[id]);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  state.coat=id;
  update();
}
function select(id,frame=0){
  stop();state.id=id;state.frame=frame;
  const {frames,hz,start,after,off,seconds,cue,peak}=timing();
  const original=id==='anim';
  const steps=original?[
    ['Start',0],['Grenade appears',start],['Hold',43],['Wind-up',59],['Last visible',off-1],['Grenade hidden',off],
    ['After cue',after],['Last pose',frames-1]
  ]:[
    ['Start',0],['Close grip',start],['Hold',43],['Wind-up',61],['Hand highest',peak],
    ['Before cue',after-1],['Fire cue',after],['Last pose',frames-1]
  ];
  $('moments').replaceChildren();
  for(const [title,n] of steps){
    const btn=document.createElement('button'),t=document.createElement('time');
    btn.textContent=title;btn.dataset.frame=n;btn.onclick=()=>step(n);
    t.textContent=(n/hz).toFixed(2)+' s';btn.append(t);$('moments').append(btn);
  }
  $('timeline').max=frames-1;
  $('cue').style.left=100*cue/seconds+'%';
  $('held').hidden=!original;
  if(original)Object.assign($('held').style,{left:100*start/(frames-1)+'%',width:100*(off-start)/(frames-1)+'%'});
  $('note').innerHTML=original?
    'The <em>green span</em> marks when the grenade is visible. The clip hides it at 3.10 s. The <b>fire cue at 3.12 s</b> falls just before the hand reaches its highest point at 3.15 s.':
    'The hand peaks at 3.30 s, before the <b>fire cue at 3.50 s</b>. This clip has no grenade visibility tags. Only the attachment point is marked.';
  update();
}
function update(){
  if(!ready)return;
  const {hz,seconds,frames,off,start,after,peak}=timing(),f=state.frame;
  $('archive').textContent=state.coat==='B'?'B  /  Gallery only':state.id==='anim'?'Uppland  /  1775':'Patch  /  1775';
  $('timeline').value=f;
  $('count').textContent='Frame '+f+' / '+(frames-1);
  $('time').textContent=(f/hz).toFixed(2)+' / '+seconds.toFixed(2)+' s';
  $('distance').textContent='Wrist · '+track().offsets[f]+' mm';
  $('instant').textContent=f===frames-1?'Last pose':f===0?'Start':f<start?'Reaching':
    f===off?'Grenade hidden':f===after?(state.id==='anim'?'After the cue':'Fire cue'):
    f===peak?'Hand highest':f>after?'Recovery':f>peak?'Follow-through':f>=peak-9?'Wind-up':
    state.id==='anim'?'Grenade in hand':'Wrist detail';
  for(const [key,value] of [['track',state.id],['coat',state.coat],['angle',state.yaw],['focus',state.focus],['frame',f]]){
    for(const button of all('[data-'+key+']'))button.setAttribute('aria-pressed',button.dataset[key]===String(value));
  }
  draw();
}
function stop(){cancelAnimationFrame(request);request=0;$('play').textContent='Play'}
function step(n){stop();state.frame=cap(n,0,timing().frames-1);update()}
function advance(now){
  const {frames,hz}=timing();
  tick+=Math.min(200,now-since)*Number($('speed').value);since=now;
  const f=Math.floor(tick*hz/1000);
  if(f>=frames&&!$('repeat').checked)return step(frames-1);
  if(state.frame!==f%frames){state.frame=f%frames;update()}
  request=requestAnimationFrame(advance);
}
function play(){
  if(request)return stop();
  if(state.frame>=timing().frames-1)state.frame=0;
  tick=state.frame*1000/timing().hz;since=performance.now();$('play').textContent='Pause';update();
  request=requestAnimationFrame(advance);
}
function resize(){
  const ratio=Math.min(1.5,window.devicePixelRatio||1),box=canvas.getBoundingClientRect();
  const w=Math.max(1,Math.round(box.width*ratio)),h=Math.max(1,Math.round(box.height*ratio));
  if(w!==canvas.width||h!==canvas.height){canvas.width=deck.width=w;canvas.height=deck.height=h;draw()}
}
function controls(){
  for(const b of all('[data-track]'))b.onclick=()=>select(b.dataset.track);
  for(const b of all('[data-coat]'))b.onclick=()=>coat(b.dataset.coat);
  for(const b of all('[data-focus]'))b.onclick=()=>{state.focus=b.dataset.focus;state.dx=state.dy=0;state.zoom=1;update()};
  for(const b of all('[data-angle]'))b.onclick=()=>{state.yaw=Number(b.dataset.angle);state.pitch=6;state.dx=state.dy=0;update()};
  $('timeline').oninput=()=>step(+$('timeline').value);
  $('play').onclick=play;$('prev').onclick=()=>step(state.frame-1);$('next').onclick=()=>step(state.frame+1);
  $('mark').onchange=$('gun').onchange=draw;
  function zoom(k){state.zoom=cap(state.zoom*k,.45,5);draw()}
  $('plus').onclick=()=>zoom(1.22);$('minus').onclick=()=>zoom(1/1.22);
  $('reset').onclick=()=>{Object.assign(state,defaults);update()};
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0012))},{passive:false});
  const pointers=new Map(),span=()=>Math.hypot(...add(...Array.from(pointers.values()),-1));
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY])};
  canvas.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return;
    const prev=pointers.get(e.pointerId),point=[e.clientX,e.clientY],before=pointers.size===2?span():null;
    pointers.set(e.pointerId,point);
    if(before&&before>1)return zoom(span()/before);
    const dx=point[0]-prev[0],dy=point[1]-prev[1];
    if(e.shiftKey||e.buttons===2){
      const scale=canvas.width/canvas.clientWidth/camera(pose()).scale;
      state.dx=cap(state.dx-dx*scale,-2,2);state.dy=cap(state.dy+dy*scale,-2,2);
    }else{
      state.yaw=(state.yaw-dx*.46+540)%360-180;state.pitch=cap(state.pitch+dy*.36,-23,73);
    }
    update();
  };
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>pointers.delete(e.pointerId);
  document.addEventListener('keydown',e=>{
    if(e.target.tagName==='SELECT')return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(state.frame+(e.key==='ArrowLeft'?-1:1))}
    if(e.code==='Space'&&(e.target===document.body||e.target===canvas)){e.preventDefault();play()}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  canvas.addEventListener('webglcontextlost',()=>{stop();$('loading').hidden=false;$('loading').textContent='The 3D context was lost. Reload to resume.'});
  new ResizeObserver(resize).observe(canvas);
}
async function init(){
  if(!gl||!window.DecompressionStream)throw Error('This study needs WebGL 2 and DecompressionStream.');
  program={lit:compile(lit),depth:compile(unlit)};makeShadow();gl.enable(gl.DEPTH_TEST);
  for(const key of ['actor','musket','grenade'])models[key]=await upload(source[key]);
  for(const key of ['cloth','kit'])models[key]=await materials(source[key]);
  for(const r of source.coats)for(const k of ['A','B']){
    r[k]=await array(r[k],Uint8Array);
    if(r[k].length!==4*r.width*r.height)throw Error('Incomplete facing study');
  }
  for(const entry of Object.values(tracks)){
    entry.rig=await array(entry.poses,Float32Array);
    if(entry.rig.length!==entry.timing.frames*656)throw Error('Incomplete sample data');
  }
  $('revision').textContent='Build '+source.revision;
  controls();resize();ready=true;select('anim',43);$('loading').hidden=true;
}
init().catch(e=>{$('loading').textContent=e.message;console.error(e)});
