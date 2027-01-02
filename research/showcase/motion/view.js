// No requests or remote dependencies. The local file contains a private,
// reduced rendering cache for the selected actors only.
'use strict';
const $=id=>document.getElementById(id),all=q=>Array.from(document.querySelectorAll(q));
const canvas=$('view'),deck=$('deck'),g=deck.getContext('2d');
const gl=canvas.getContext('webgl2',{antialias:true,alpha:true,premultipliedAlpha:false});
const rad=Math.PI/180,cap=(v,min,max)=>Math.max(min,Math.min(max,v));
const add=(v,w,k=1)=>v.map((x,i)=>x+w[i]*k),dot=(v,w)=>v.reduce((n,x,i)=>n+x*w[i],0);
const axes=(yaw,elevation)=>{
  const y=yaw*rad,p=elevation*rad,c=Math.cos(y),s=Math.sin(y),a=Math.cos(p),b=Math.sin(p);
  return [[c,0,-s],[-s*b,a,-c*b],[s*a,b,c*a]];
};
const motions=[
 ['Idle','Standing','Holding the staff','At the halt','Compare the straps under the collars. Hide the belt to see the original coat surface in the same pose.'],
 ['March','Walking','Marching','On the move','Look from the back as the shoulders turn. Follow the raised edge of the strap across the coat.'],
 ['Charge','Charging','Charging','At the double','Both clips last half a second. Play at quarter speed or step through the footfalls to inspect the cuffs.'],
 ['Guard','Sabre guard','Guard cut','On guard','The captain keeps his guard as the ensign cuts. Check the coat where the raised arm meets the chest.'],
 ['Thrust','Thrust','Lunge','At full reach','Watch how the belts follow the forward lean. A side view helps separate cloth and steel.'],
 ['Low','Low turn','Crouching','Down low','Turn to the back to check the lower edge of the belt as the torso folds over the knees.']
];
const state={role:'both',clip:2,frame:4,yaw:0,pitch:6,focus:'full',zoom:1,dx:0,dy:0};
const roles=['captain','ensign'],actors={},weapons={};
let ready=false,program,depth,shade,request=0,since=0,tick=0;
const lit=`#version 300 es
precision highp float;
in vec2 uv;
in vec3 normal;
in vec3 tanDir;
in vec3 bitDir;
in vec3 shadowCoord;
uniform sampler2D diffuseMap;
uniform sampler2D materialMap;
uniform sampler2D sunMap;
uniform vec3 eye;
uniform vec3 rightVec;
uniform vec3 light;
uniform bool highlight;
out vec4 pixel;
void main(){
  vec4 albedo=texture(diffuseMap,uv);
  if(albedo.a<0.47)discard;
  vec4 detail=texture(materialMap,uv);
  vec2 perturb=detail.rg*2.0-1.0;
  vec3 N=normalize(normal+.46*(perturb.x*tanDir+perturb.y*bitDir));
  float key=max(0.0,dot(N,light));
  float show=1.0;
  if(all(lessThan(abs(shadowCoord.xy),vec2(.997)))){
    vec3 mid=shadowCoord*.5+.5;
    float z=mid.z-.00055-.00080*(1.0-key);
    show=0.0;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      float occ=texture(sunMap,mid.xy+vec2(float(i),float(j))/1024.0).r;
      show+=step(z,occ)/9.0;
    }
  }
  float facing=max(0.0,dot(N,eye));
  float glow=pow(max(0.0,dot(N,normalize(-eye+rightVec+vec3(0,.7,0)))),2.0);
  float fill=max(0.0,dot(N,normalize(rightVec+eye*.4+vec3(0,.5,0))));
  float spec=pow(max(0.0,dot(N,normalize(eye+light))),10.0+detail.b*24.0);
  vec3 tone=albedo.rgb*(.60+.11*facing+.23*fill+.12*glow+key*show*vec3(.63,.58,.52));
  tone+=spec*show*(.034+.47*detail.a)+glow*vec3(.067,.102,.137);
  if(highlight)tone=mix(tone,vec3(1.0,.75,.24),.69)+.05;
  pixel=vec4(min(vec3(1.0),tone),1.0);
}`;
const unlit=`#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D diffuseMap;
out vec4 pixel;
void main(){if(texture(diffuseMap,uv).a<.47)discard;pixel=vec4(1);}`;
const vertex=`#version 300 es
precision highp float;
layout(location=0)in vec4 localA;
layout(location=1)in vec4 normalA;
layout(location=2)in vec4 localB;
layout(location=3)in vec3 normalB;
layout(location=4)in vec2 coords;
layout(location=5)in vec3 tangent;
layout(location=6)in vec3 bitangent;
uniform mat4 bones[41];
uniform vec3 shift;
uniform vec3 look;
uniform vec3 eye;
uniform vec3 rightVec;
uniform vec3 upVec;
uniform vec3 light;
uniform vec3 sunSide;
uniform vec3 sunUp;
uniform vec2 scale;
uniform bool shadow;
out vec2 uv;out vec3 normal;out vec3 tanDir;out vec3 bitDir;out vec3 shadowCoord;
void main(){
  mat4 a=bones[int(localA.w)],b=bones[int(localB.w)];
  vec3 p=mix((b*vec4(localB.xyz,1)).xyz,(a*vec4(localA.xyz,1)).xyz,normalA.w)+shift;
  normal=mix(mat3(b)*normalB,mat3(a)*normalA.xyz,normalA.w);
  tanDir=mat3(a)*tangent;
  bitDir=mat3(a)*bitangent;
  uv=coords;
  vec3 sp=p-vec3(0,1.22,0);
  shadowCoord=vec3(dot(sp,sunSide)/2.6,dot(sp,sunUp)/2.6,-dot(sp,light)/6.0);
  vec3 d=p-look;
  gl_Position=shadow?vec4(shadowCoord,1):vec4(dot(d,rightVec)*scale.x,dot(d,upVec)*scale.y,-dot(d,eye)/8.0,1);
}`;
function compile(fragment){
  const p=gl.createProgram();
  for(const [kind,text] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(kind);gl.shaderSource(shader,text);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(p,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const uniforms=Object.fromEntries(['bones[0]','shift','look','eye','rightVec','upVec','light','sunSide','sunUp','scale','shadow','diffuseMap','materialMap','sunMap','highlight'].map(k=>[k,gl.getUniformLocation(p,k)]));
  return {p,u:uniforms};
}
async function array(data,Type){
  const raw=Uint8Array.from(atob(data),x=>x.charCodeAt(0));
  const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Type(await new Response(stream).arrayBuffer());
}
async function upload(mesh){
  const points=await array(mesh.points,Float32Array),indices=await array(mesh.triangles,Uint16Array);
  if(points.length!==mesh.vertices*23||indices.length!==mesh.base+mesh.trim)throw Error('Incomplete mesh');
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  for(const [type,bytes] of [[gl.ARRAY_BUFFER,points],[gl.ELEMENT_ARRAY_BUFFER,indices]]){
    const buffer=gl.createBuffer();gl.bindBuffer(type,buffer);gl.bufferData(type,bytes,gl.STATIC_DRAW);
  }
  let offset=0;
  for(const [index,n] of [4,4,4,3,2,3,3].entries()){
    gl.vertexAttribPointer(index,n,gl.FLOAT,false,92,offset);gl.enableVertexAttribArray(index);offset+=n*4;
  }
  return {vao,base:mesh.base,trim:mesh.trim};
}
async function materials(src){
  const output=[];
  for(const key of ['base','surface']){
    const pixels=await array(src[key],Uint8Array),t=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,src.w,src.h,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    output.push(t);
  }
  return output;
}
function makeShadow(){
  depth=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,depth);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,1024,1024,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.NEAREST);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  shade=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,shade);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0);
  gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Depth pass unavailable');
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
}
function visible(){return state.role==='both'?roles:[state.role]}
const track=role=>actors[role].clips[state.clip];
const end=()=>Math.max(...visible().map(r=>track(r).count-1));
const rig=(r,i)=>track(r).poses.subarray(i*656,(i+1)*656);
const joint=(p,k)=>Array.from(p.subarray(k*16+12,k*16+15));
function scaleFactor(){
  const h={full:2.46,chest:1.30,head:.65}[state.focus];
  const w=state.role==='both' ? {full:3.2,chest:2.44,head:1.56}[state.focus] : (state.focus==='head' ? .83 : 1.25);
  return Math.min(canvas.height/h,canvas.width/w)*state.zoom;
}
const splitView=()=>state.role==='both'&&(state.focus!=='full'||state.zoom>1.05);
function arrange(){
  return visible().map((r,i)=>{
    const f=Math.min(state.frame,track(r).count-1);
    const separation=splitView()?canvas.width/(4*scaleFactor()):.87;
    const x=state.role==='both' ? (i ? separation : -separation) : 0;
    const p=rig(r,f),axis=axes(state.yaw,0)[0];
    // Keep the selected landmarks side-by-side in an oblique view too.
    const pivot=state.focus==='full' ? [0,0,0] : joint(p,state.focus==='head'?19:10);
    const shift=axis.map((v,j)=>v*x-(j===1?0:pivot[j]));
    return {r,f,p,shift,at:k=>add(joint(p,k),shift)};
  });
}
function camera(list){
  const [right,up,eye]=axes(state.yaw,state.pitch);
  const w=canvas.width,h=canvas.height;
  const mag=scaleFactor()/2;
  const aim=list.map(d=>state.focus==='full'?[0,1.05,0]:add(d.at(state.focus==='head'?19:10),[0,.095,0]));
  const avg=aim[0].map((v,k)=>aim.reduce((a,p)=>a+p[k],0)/aim.length);
  const look=add(add(avg,right,state.dx),up,state.dy);
  const scale=[4*mag/w,4*mag/h];
  const screen=p=>[w*.5+2*mag*dot(add(p,look,-1),right),h*.5-2*mag*dot(add(p,look,-1),up)];
  return {right,up,eye,look,scale,screen,unit:2*mag};
}
function floor(list,cam){
  g.clearRect(0,0,deck.width,deck.height);
  if(state.pitch<1||state.focus!=='full')return;
  function halo(p,sx,sy,a){
    const [x,y]=cam.screen(p);
    g.save();g.translate(x,y);g.scale(cam.unit*sx,cam.unit*sy);
    const shadow=g.createRadialGradient(0,0,0,0,0,1);
    shadow.addColorStop(0,'rgba(5,14,19,'+a+')');shadow.addColorStop(1,'rgba(5,14,19,0)');
    g.fillStyle=shadow;g.fillRect(-1,-1,2,2);g.restore();
  }
  for(const item of list){
    const center=item.shift;
    halo(center,.62,.098,.34);
    g.strokeStyle='#fff0c94d';g.lineWidth=1.15;
    g.beginPath();
    const [x,y]=cam.screen(center);
    g.ellipse(x,y,cam.unit*.595,cam.unit*.595*Math.sin(state.pitch*rad),0,0,Math.PI*2);g.stroke();
    for(const j of [11,12]){
      const ankle=item.at(j),toe=item.at(j===11?15:18);
      const p=ankle.map((v,k)=>k===1?0:(v+toe[k])/2);
      halo(p,.17,.039,cap(.86-(ankle[1]-.068)*4,.06,.85));
    }
  }
}
function draw(){
  if(!ready)return;
  const list=arrange(),cam=camera(list),[side,high,sun]=axes(state.yaw-32,39);
  $('stage').classList.toggle('split-view',splitView());
  floor(list,cam);
  const bind=(slot,t)=>{gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(gl.TEXTURE_2D,t)};
  for(const shadow of [true,false]){
    const {p,u}=program[shadow?'depth':'lit'];
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER,shadow?shade:null);
    gl.viewport(0,0,shadow?1024:canvas.width,shadow?1024:canvas.height);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(u.shadow,shadow);gl.uniform1i(u.diffuseMap,0);gl.uniform1i(u.materialMap,1);gl.uniform1i(u.sunMap,2);
    bind(2,shadow?null:depth);
    gl.uniform3fv(u.light,sun);gl.uniform3fv(u.sunSide,side);gl.uniform3fv(u.sunUp,high);
    gl.uniform3fv(u.rightVec,cam.right);gl.uniform3fv(u.upVec,cam.up);gl.uniform3fv(u.eye,cam.eye);
    gl.uniform3fv(u.look,cam.look);gl.uniform2fv(u.scale,cam.scale);
    function paint(src,maps){
      bind(0,maps[0]);bind(1,maps[1]);gl.bindVertexArray(src.vao);gl.uniform1i(u.highlight,0);
      gl.drawElements(gl.TRIANGLES,src.base,gl.UNSIGNED_SHORT,0);
      if(src.trim&&$('strap').checked){
        gl.uniform1i(u.highlight,$('highlight').checked);
        gl.drawElements(gl.TRIANGLES,src.trim,gl.UNSIGNED_SHORT,src.base*2);
      }
    }
    for(const d of list){
      if(!shadow&&splitView()){
        const half=Math.floor(canvas.width/2);
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(d.r==='captain'?0:half,0,d.r==='captain'?half:canvas.width-half,canvas.height);
      }
      gl.uniformMatrix4fv(u['bones[0]'],false,d.p);gl.uniform3fv(u.shift,d.shift);
      paint(actors[d.r],actors[d.r].maps);
      if($('props').checked){
        if(d.r==='ensign')paint(weapons.staff,weapons.maps);
        if(d.r==='captain'||[2,3,4].includes(state.clip))paint(weapons.sword,weapons.maps);
      }
    }
    gl.disable(gl.SCISSOR_TEST);
  }
  if(gl.getError()!==gl.NO_ERROR)throw Error('Rendering failed');
}
function update(){
  if(!ready)return;
  const n=end();state.frame=cap(state.frame,0,n);
  $('timeline').max=n;$('timeline').value=state.frame;
  $('time').textContent=(state.frame/20).toFixed(2)+' / '+(n/20).toFixed(2)+' s';
  $('count').textContent='Frame '+state.frame+' / '+n;
  const row=motions[state.clip];$('beat').textContent=row[3];$('guide').textContent=row[4];
  for(const [i,r] of roles.entries()){
    const label=$(r+'Info');label.hidden=!visible().includes(r);
    label.lastChild.textContent=state.frame>=track(r).count?'Last pose':row[1+i];
  }
  for(const [key,v] of [['who',state.role],['target',state.focus],['yaw',state.yaw],['move',state.clip]]){
    all('[data-'+key+']').forEach(b=>b.setAttribute('aria-pressed',b.dataset[key]===String(v)));
  }
  draw();
}
function stop(){cancelAnimationFrame(request);request=0;$('play').textContent='Play'}
function step(n){stop();state.frame=n;update()}
function advance(now){
  tick+=Math.min(200,now-since)*Number($('speed').value);since=now;
  const n=end(),t=Math.floor(tick/50);
  if(t>n&&!$('repeat').checked){step(n);return}
  const next=t%(n+1);
  if(state.frame!==next){state.frame=next;update()}
  request=requestAnimationFrame(advance);
}
function play(){
  if(!ready)return;
  if(request)return stop();
  if(state.frame>=end())state.frame=0;
  $('play').textContent='Pause';tick=state.frame*50;since=performance.now();update();
  request=requestAnimationFrame(advance);
}
function reset(){Object.assign(state,{pitch:6,yaw:0,zoom:1,dx:0,dy:0,focus:'full'});update()}
function resize(){
  const ratio=Math.min(1.5,window.devicePixelRatio||1),box=canvas.getBoundingClientRect();
  const w=Math.max(1,Math.round(box.width*ratio)),h=Math.max(1,Math.round(box.height*ratio));
  if(w!==canvas.width||h!==canvas.height){canvas.width=deck.width=w;canvas.height=deck.height=h;draw()}
}
function controls(){
  for(const [i,m] of motions.entries()){
    const btn=document.createElement('button');btn.dataset.move=i;btn.textContent=m[0];
    btn.onclick=()=>{state.clip=i;state.frame=0;tick=0;update()};$('clips').append(btn);
  }
  for(const b of all('[data-who]'))b.onclick=()=>{state.role=b.dataset.who;state.dx=state.dy=0;update();tick=state.frame*50};
  for(const b of all('[data-target]'))b.onclick=()=>{state.focus=b.dataset.target;state.zoom=1;state.dx=state.dy=0;update()};
  for(const b of all('[data-yaw]'))b.onclick=()=>{state.yaw=Number(b.dataset.yaw);state.pitch=6;state.dx=state.dy=0;update()};
  $('play').onclick=play;$('prev').onclick=()=>step(state.frame-1);$('next').onclick=()=>step(state.frame+1);
  $('timeline').oninput=()=>step(+$('timeline').value);
  $('strap').onchange=()=>{$('highlight').disabled=!$('strap').checked;draw()};
  $('props').onchange=$('highlight').onchange=draw;
  function zoom(k){state.zoom=cap(state.zoom*k,.39,5);draw()}
  $('plus').onclick=()=>zoom(1.22);$('minus').onclick=()=>zoom(1/1.22);$('reset').onclick=reset;
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0012))},{passive:false});
  const pointers=new Map(),span=()=>Math.hypot(...add(...Array.from(pointers.values()),-1));
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY])};
  canvas.onpointermove=e=>{
    if(!pointers.has(e.pointerId)||!ready)return;
    const prev=pointers.get(e.pointerId),point=[e.clientX,e.clientY],before=pointers.size===2?span():null;
    pointers.set(e.pointerId,point);
    if(before&&before>1)return zoom(span()/before);
    const dx=point[0]-prev[0],dy=point[1]-prev[1];
    if(e.shiftKey||e.buttons===2){
      const scale=canvas.width/canvas.clientWidth/camera(arrange()).unit;
      state.dx=cap(state.dx-dx*scale,-2,2);state.dy=cap(state.dy+dy*scale,-2,2);
    }else{
      state.yaw=(state.yaw-dx*.46+360)%360;state.pitch=cap(state.pitch+dy*.36,-23,73);
    }
    update();
  };
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>pointers.delete(e.pointerId);
  document.addEventListener('keydown',e=>{
    if(!ready||e.target.tagName==='SELECT')return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(state.frame+(e.key==='ArrowLeft'?-1:1))}
    if(e.code==='Space'&&(e.target===document.body||e.target===canvas)){e.preventDefault();play()}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  canvas.addEventListener('webglcontextlost',()=>{stop();$('loading').hidden=false;$('loading').textContent='The 3D context was lost. Reload to resume.'});
  new ResizeObserver(resize).observe(canvas);
}
async function init(){
  if(!gl||!window.DecompressionStream)throw Error('This local study requires WebGL 2 and a browser with DecompressionStream.');
  program={lit:compile(lit),depth:compile(unlit)};makeShadow();
  gl.enable(gl.DEPTH_TEST);
  for(const role of roles){
    const input=source.roles[role],mesh=await upload(input);
    mesh.maps=await materials(input.maps);mesh.clips=[];
    for(const {id,count,data} of input.clips){
      const poses=await array(data,Float32Array);
      if(poses.length!==count*656)throw Error('Incomplete poses');
      mesh.clips.push({id,count,poses});
    }
    actors[role]=mesh;
  }
  weapons.maps=await materials(source.equipment.maps);
  for(const id of ['sword','staff'])weapons[id]=await upload(source.equipment[id]);
  $('revision').textContent='Build '+source.revision;
  controls();resize();ready=true;update();$('loading').hidden=true;
}
init().catch(e=>{$('loading').textContent=e.message;console.error(e)});
