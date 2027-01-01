const $=id=>document.getElementById(id),all=selector=>[...document.querySelectorAll(selector)];
const canvas=$('view'),floor=$('ground').getContext('2d'),rings=$('rings').getContext('2d');
const gl=canvas.getContext('webgl2',{antialias:true,alpha:true,premultipliedAlpha:false,
  powerPreference:'low-power',preserveDrawingBuffer:true});
const rad=Math.PI/180,cap=(v,a,b)=>Math.max(a,Math.min(v,b));
const add=(a,b,k=1)=>a.map((x,i)=>x+k*b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
function axes(yaw,pitch){
  const c=Math.cos(yaw*rad),s=Math.sin(yaw*rad),a=Math.cos(pitch*rad),b=Math.sin(pitch*rad);
  return [[c,0,-s],[-s*b,a,-c*b],[s*a,b,c*a]];
}
const state={ms:0,mode:'both',dress:'A',focus:'full',zoom:1,x:0,y:0};
const shots={
  full:[-52,5,2.54,3.15],hip:[-70,18,.92,.96],elbow:[-126,10,1.25,1.34],
  coat:[-12,2,1.15,1.16],cap:[-18,3,.78,.76]
};
const models={},pointers=new Map();
let program,depth,shade,ready=false,request=0;
const comparing=()=>state.dress==='compare';
const mode=()=>comparing()?'both':state.mode;
const stamp=ms=>(ms/1000).toFixed(3)+' s';
const joint=(m,i)=>Array.from(m.subarray(i*16+12,i*16+15));
const rig=k=>source[k].rig.subarray(state.ms/5*656,(state.ms/5+1)*656);
function focus(id){
  const [yaw,pitch]=shots[id];
  Object.assign(state,{focus:id,yaw,pitch,zoom:1,x:0,y:0});
}
function panels(){
  const w=canvas.width,h=canvas.height;
  if(mode()!=='both')return [[state.mode,0,0,w,h]];
  if(matchMedia('(max-width:760px)').matches){
    const z=Math.floor(h/2);
    return [['a',0,0,w,z],['d',0,h-z,w,z]];
  }
  const z=Math.floor(w/2);
  return [['a',0,0,z,h],['d',w-z,0,z,h]];
}
// Use exactly the same camera for both takes, even in single view.
function camera(){
  const [,,,w,h]=panels()[0];
  const [right,up,eye]=axes(state.yaw,state.pitch);
  const actor=rig('d'),hip=joint(actor,0);
  const anchors={
    full:[-.07,1.04,.38],
    hip:add(hip,[-.214,0,-.052]),
    elbow:add(joint(actor,21),[-.09,-.20,0]),
    coat:add(joint(actor,13),[0,.113,0]),
    cap:add(joint(actor,19),[0,.11,0])
  };
  const [,,height,width]=shots[state.focus];
  const scale=Math.min(h/height,w/width)*state.zoom;
  const look=add(add(anchors[state.focus],right,state.x),up,state.y);
  const screen=v=>{
    const k=add(v,look,-1);
    return [w/2+dot(k,right)*scale,h/2-dot(k,up)*scale];
  };
  return {look,right,up,eye,scale,screen};
}
function under(p,cam){
  if(state.focus!=='full'||state.pitch<0)return;
  const spot=(pos,rx,ry,opacity)=>{
    const [x,y]=cam.screen(pos);
    floor.save();floor.translate(x,y);floor.scale(rx*cam.scale,ry*cam.scale);
    const sh=floor.createRadialGradient(0,0,0,0,0,1);
    sh.addColorStop(0,'rgba(2,14,18,'+opacity+')');sh.addColorStop(1,'rgba(2,14,18,0)');
    floor.fillStyle=sh;floor.fillRect(-1,-1,2,2);floor.restore();
  };
  const [x,,z]=joint(p,0);
  spot([x,0,z],.87,.11,.5);
  for(const i of [11,12]){
    const a=joint(p,i),b=joint(p,i===11?15:18);
    spot([(a[0]+b[0])/2,0,(a[2]+b[2])/2],.21,.05,cap(.92-(a[1]-.065)*6,.08,.92));
  }
  const r=cam.scale*.78;
  floor.beginPath();floor.strokeStyle='#fff4d046';floor.lineWidth=1;
  floor.ellipse(...cam.screen([x,0,z]),r,Math.max(1,r*Math.sin(state.pitch*rad)),0,0,Math.PI*2);
  floor.stroke();
}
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
function renderActor(box,cam){
  const [slot,x,y,w,h]=box,id=comparing()?'d':slot;
  const study=comparing()?slot==='d':state.dress==='B';
  const p=rig(id),[side,high,sun]=axes(state.yaw-31,38);
  for(const ctx of [floor,rings]){
    ctx.save();ctx.translate(x,y);ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
  }
  under(p,cam);overlay(id,cam);
  for(const ctx of [floor,rings])ctx.restore();
  const bind=(slot,map)=>{gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(gl.TEXTURE_2D,map);};
  for(const shadow of [true,false]){
    const {p:shader,u}=program[shadow?'depth':'lit'];
    gl.useProgram(shader);gl.bindFramebuffer(gl.FRAMEBUFFER,shadow?shade:null);
    if(shadow){
      gl.viewport(0,0,1024,1024);
      gl.clear(gl.DEPTH_BUFFER_BIT);
    }else gl.viewport(x,canvas.height-y-h,w,h);
    gl.uniform1i(u.shadow,shadow);gl.uniform1i(u.highlight,0);
    gl.uniform1i(u.diffuseMap,0);gl.uniform1i(u.materialMap,1);gl.uniform1i(u.sunMap,2);
    bind(2,shadow?null:depth);
    gl.uniform3fv(u.light,sun);gl.uniform3fv(u.sunSide,side);gl.uniform3fv(u.sunUp,high);
    gl.uniform3fv(u.rightVec,cam.right);gl.uniform3fv(u.upVec,cam.up);gl.uniform3fv(u.eye,cam.eye);
    gl.uniform3fv(u.look,cam.look);
    gl.uniform2f(u.scale,2*cam.scale/w,2*cam.scale/h);
    gl.uniformMatrix4fv(u['bones[0]'],false,p);gl.uniform3f(u.shift,0,0,0);
    for(const key of ['actor','musket']){
      if(key==='musket'&&!$('show').checked)continue;
      const maps=key==='actor'?(study?models.study:models.cloth):models.kit,part=models[key];
      bind(0,maps[0]);bind(1,maps[1]);gl.bindVertexArray(part.vao);
      gl.drawElements(gl.TRIANGLES,part.base,gl.UNSIGNED_SHORT,0);
    }
  }
}
function draw(){
  if(!ready)return;
  const w=canvas.width,h=canvas.height;
  for(const ctx of [floor,rings])ctx.clearRect(0,0,w,h);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const cam=camera();
  for(const box of panels())renderActor(box,cam);
  if(gl.getError()!==gl.NO_ERROR)throw Error('The 3D comparison could not be drawn.');
}
function resize(){
  const size=canvas.getBoundingClientRect();
  if(!size.width||!size.height)return;
  const ratio=Math.min(devicePixelRatio||1,2,2300/size.width,1500/size.height);
  for(const c of [canvas,floor.canvas,rings.canvas]){
    const w=Math.round(size.width*ratio),h=Math.round(size.height*ratio);
    if(c.width!==w)c.width=w;
    if(c.height!==h)c.height=h;
  }
  draw();
}
async function secondDress(){
  // The pair can compare one motion in two outfits. Keep the texture
  // sets resident to avoid rewriting or rebuilding maps during playback.
  models.study=await materials(source.cloth);
  gl.activeTexture(gl.TEXTURE0);
  for(const [i,region] of source.coats.entries()){
    gl.bindTexture(gl.TEXTURE_2D,models.study[i]);
    gl.texSubImage2D(gl.TEXTURE_2D,0,region.x,region.y,region.width,region.height,gl.RGBA,gl.UNSIGNED_BYTE,region.B);
    gl.generateMipmap(gl.TEXTURE_2D);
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
  const zoom=k=>{state.zoom=cap(state.zoom*k,.45,4);draw();};
  $('plus').onclick=()=>zoom(1.22);$('minus').onclick=()=>zoom(1/1.22);
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0013));},{passive:false});
  canvas.oncontextmenu=e=>e.preventDefault();
  const width=()=>Math.hypot(...add(...pointers.values(),-1));
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,[e.clientX,e.clientY]);
  };
  canvas.onpointermove=e=>{
    const prior=pointers.get(e.pointerId);
    if(!prior)return;
    const now=[e.clientX,e.clientY],span=pointers.size===2?width():0;
    pointers.set(e.pointerId,now);
    if(span>1){zoom(width()/span);return;}
    const [dx,dy]=add(now,prior,-1);
    if(e.shiftKey||e.buttons===2){
      const unit=canvas.width/canvas.clientWidth/camera().scale;
      state.x=cap(state.x-dx*unit,-2,2);state.y=cap(state.y+dy*unit,-2,2);
    }else{
      state.yaw=(state.yaw-dx*.5+540)%360-180;
      state.pitch=cap(state.pitch+dy*.4,-30,76);
    }
    draw();
  };
  canvas.onpointercancel=canvas.onlostpointercapture=canvas.onpointerup=e=>pointers.delete(e.pointerId);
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
  if(!gl||!window.DecompressionStream)throw Error('This comparison requires WebGL 2 and DecompressionStream. The measured poses remain available above.');
  program={lit:compile(lit),depth:compile(unlit)};
  makeShadow();gl.enable(gl.DEPTH_TEST);
  for(const key of ['actor','musket'])models[key]=await upload(source[key]);
  for(const key of ['cloth','kit'])models[key]=await materials(source[key]);
  for(const r of source.coats)for(const k of ['A','B']){
    r[k]=await array(r[k],Uint8Array);
    if(r[k].length!==r.width*r.height*4)throw Error('Incomplete uniform study.');
  }
  for(const k of ['a','d']){
    source[k].rig=await array(source[k].poses,Float32Array);
    if(source[k].rig.length!==401*656)throw Error('Incomplete motion.');
  }
  const query=new URLSearchParams(location.search);
  const pick=(k,options,fallback)=>options.includes(query.get(k))?query.get(k):fallback;
  focus(pick('view',Object.keys(shots),'full'));
  state.mode=pick('take',['a','d'],'both');
  await secondDress();
  state.dress=query.get('dress')==='compare'?'compare':query.get('dress')==='study'?'B':'A';
  const t=Number(query.get('ms'));
  state.ms=Number.isFinite(t)?cap(Math.round(t/5)*5,0,2000):0;
  $('revision').textContent='Uppland '+source.revision+' · Exhibition dress in both packs';
  controls();ready=true;layout();update();$('loading').hidden=true;
}
init().catch(e=>{$('loading').textContent=e.message;console.error(e);});
