const $=id=>document.getElementById(id);
const canvas=$('view'),gl=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'low-power'});
const rad=Math.PI/180,bound=(v,a,b)=>Math.min(b,Math.max(a,v));
const {seats,dims}=source;
const state={camera:'wing',row:-1,file:7,coat:'A',hat:1,zoom:1,yaw:-35,pitch:22};
let program,depth,shade,ready=false,scheduled=0;
const scene={};
const bat=()=>seats.filter(s=>state.row<0||s.r===state.row);
const centre=()=>seats[Math.max(0,state.row)*dims.columns+state.file];
const dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2];
function axes(yaw,pitch){
  const c=Math.cos(rad*yaw),s=Math.sin(rad*yaw),a=Math.cos(rad*pitch),b=Math.sin(rad*pitch);
  return [[c,0,-s],[-s*b,a,-c*b],[s*a,b,c*a]];
}
function camera(){
  const [right,up,eye]=axes(state.yaw,state.pitch);
  const w=canvas.width,h=canvas.height,s=centre();
  const detail=state.camera==='coat',line=state.camera==='line';
  let look=[0,1.43,state.row<0?0:s.z],scale=1,perspective=0;
  if(detail||line){
    look=[s.x,detail?1.56:1.43,s.z+.065];
    perspective=detail ? .28 : .16;
    scale=detail?Math.min(h/1.31,w/1.18):Math.min(h/3.5,w/3.7);
  }else{
    perspective=state.camera==='wing' ? .029 : 0;
    // Keep all the poses in frame while orbiting the complete formation.
    const zMax=state.row<0?dims.dz+.45:.45;
    let ex=0,ey=0;
    for(const x of [8*dims.dx,-8*dims.dx])for(const y of [-1.48,1.59])for(const z of [-zMax,zMax]){
      const v=[x,y,z],k=1-perspective*dot(v,eye);
      ex=Math.max(ex,Math.abs(dot(v,right)/k));
      ey=Math.max(ey,Math.abs(dot(v,up)/k));
    }
    scale=Math.min(w*.476/ex,h*.433/ey);
  }
  return {look,right,up,eye,scale:scale*state.zoom,perspective};
}
// Project each fragment onto the horizontal parade ground. The same sun
// depth map supplies cast shadows for the ground and all forty-eight models.
const groundVS=`#version 300 es
out vec2 ndc;
void main(){
 vec2 a=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 ndc=a*2.0-1.0;gl_Position=vec4(ndc,0.0,1.0);
}`;
const groundFS=`#version 300 es
precision highp float;
in vec2 ndc;out vec4 pixel;
uniform sampler2D sunMap;
uniform vec3 look,rightVec,upVec,eye,sunSide,sunUp,light;
uniform vec2 scale,pitch;
uniform float perspective,rankOnly;
float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1173,.0973));q+=dot(q,q.yzx+19.19);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 f=fract(p);p=floor(p);f=f*f*(3.0-2.0*f);
 return mix(mix(hash(p),hash(p+vec2(1,0)),f.x),mix(hash(p+vec2(0,1)),hash(p+1.),f.x),f.y);}
void main(){
 vec2 q=ndc/scale;
 vec3 ray=rightVec*q.x+upVec*q.y;
 vec3 v=eye-perspective*ray;
 float z=(look.y+ray.y)/max(.0001,v.y);
 vec3 p=look+ray-v*z;
 vec3 sp=p-vec3(0,1.22,0);
 vec3 sc=vec3(dot(sp,sunSide)/8.8,dot(sp,sunUp)/8.8,-dot(sp,light)/18.0);
 float visibility=1.;
 if(all(lessThan(abs(sc),vec3(.996)))){
   vec3 mid=.5+.5*sc;visibility=0.;
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
     float occ=texture(sunMap,mid.xy+vec2(float(i),float(j))/1024.).r;
     visibility+=step(mid.z-.0006,occ)/9.;
   }
 }
 float front=rankOnly<-.5?0.:(1.-rankOnly)*pitch.y;
 vec2 xz=p.xz;
 vec2 tile=vec2(round(xz.x/pitch.x-.5)+.5,round(xz.y/pitch.y));
 tile=clamp(tile,vec2(-7.5,-1.),vec2(7.5,1.));
 vec2 spot=tile*pitch;
 if(rankOnly>=0.)spot.y=front;
 vec2 t=xz-spot;
 float contact=exp(-dot(t,t)*7.0)*.37+exp(-dot(t,t)*35.0)*.34;
 float grain=noise(xz*.42)*.17+noise(xz*2.3)*.05+noise(xz*13.2)*.027+hash(gl_FragCoord.xy)*.027;
 float radius=length(xz*vec2(.112,.211));
 float rim=1.0-smoothstep(.7,2.9,radius);
 vec3 ground=(mix(vec3(.13,.22,.237),vec3(.304,.37,.36),rim)+vec3(grain))*(1.0-contact);
 float grid=0.0;
 if(abs(xz.x)<6.81&&abs(xz.y)<3.01){
    vec2 cell=xz/pitch+vec2(0,.5);
    vec2 d=abs(fract(cell+.5)-.5)/max(fwidth(cell),vec2(.0001));
    grid=1.0-min(1.,min(d.x,d.y));
 }
 ground+=grid*.072;
 ground*=mix(vec3(.48,.57,.68),vec3(1),visibility);
 vec3 sky=mix(vec3(.61,.684,.665),vec3(.23,.35,.417),smoothstep(-.19,.94,ndc.y));
 float haze=smoothstep(5.0,28.0,z);
 if(v.y<=.0001)haze=1.;
 vec3 tone=mix(ground,sky,haze);
 tone*=1.-.22*dot(ndc,ndc)*.5;
 pixel=vec4(tone,1.);
}`;
function groundProgram(){
  const p=gl.createProgram();
  for(const [type,code] of [[gl.VERTEX_SHADER,groundVS],[gl.FRAGMENT_SHADER,groundFS]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,code);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(p,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const u=Object.fromEntries('look eye upVec rightVec sunSide sunUp light scale perspective pitch rankOnly sunMap'.split(' ').map(k=>[k,gl.getUniformLocation(p,k)]));
  return {p,u};
}
function frame(){
  scheduled=0;if(!ready)return;
  const cam=camera(),[side,high,sun]=axes(-49,44),people=bat();
  function aim(u){
    gl.uniform3fv(u.look,cam.look);gl.uniform3fv(u.eye,cam.eye);
    gl.uniform3fv(u.rightVec,cam.right);gl.uniform3fv(u.upVec,cam.up);
    gl.uniform3fv(u.sunSide,side);gl.uniform3fv(u.sunUp,high);gl.uniform3fv(u.light,sun);
    gl.uniform2f(u.scale,2*cam.scale/canvas.width,2*cam.scale/canvas.height);
    gl.uniform1f(u.perspective,cam.perspective);gl.uniform1i(u.sunMap,2);
  }
  const bind=(i,t)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t)};
  const draw=src=>{gl.bindVertexArray(src.vao);gl.drawElements(gl.TRIANGLES,src.base,gl.UNSIGNED_SHORT,0)};
  for(const shadow of [true,false]){
    gl.bindFramebuffer(gl.FRAMEBUFFER,shadow?shade:null);
    gl.viewport(0,0,shadow?1024:canvas.width,shadow?1024:canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    bind(2,shadow?null:depth);
    if(!shadow){
      const {p,u}=program.ground;
      gl.disable(gl.DEPTH_TEST);gl.useProgram(p);aim(u);
      gl.uniform2f(u.pitch,dims.dx,dims.dz);gl.uniform1f(u.rankOnly,state.row);
      gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);
    }
    const {p,u}=program[shadow?'depth':'lit'];
    gl.useProgram(p);aim(u);
    gl.uniform1i(u.shadow,shadow);gl.uniform1i(u.diffuseMap,0);
    gl.uniform1i(u.materialMap,1);gl.uniform1i(u.highlight,0);
    for(const gear of [false,true]){
      const textures=gear?scene.kit:scene.cloth;
      bind(0,textures[0]);bind(1,textures[1]);
      for(const s of people){
        gl.uniform3f(u.shift,s.x,0,s.z);
        gl.uniformMatrix4fv(u['bones[0]'],false,scene.rigs[s.frame]);
        if(gear)draw(scene.gun);
        else {draw(scene.coats[s.coat]);draw(scene.heads[s.head]);draw(scene.hats[state.hat])}
      }
    }
  }
  if(gl.getError()!==gl.NO_ERROR)throw Error('Incomplete formation render');
  canvas.dataset.rendered=String(people.length);canvas.dataset.revision=source.revision;
}
function repaint(){
  if(ready&&!scheduled)scheduled=requestAnimationFrame(frame);
}
function changeCoat(id){
  if(id===state.coat)return;
  gl.activeTexture(gl.TEXTURE0);
  for(const [i,r] of source.changes.entries()){
    gl.bindTexture(gl.TEXTURE_2D,scene.cloth[i]);
    gl.texSubImage2D(gl.TEXTURE_2D,0,r.x,r.y,r.width,r.height,gl.RGBA,gl.UNSIGNED_BYTE,r[id]);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  state.coat=id;
}
function reset(id){
  state.camera=id;state.zoom=1;
  const portrait=canvas.clientWidth<canvas.clientHeight;
  [state.yaw,state.pitch]=({wing:portrait?[-64,29]:[-22,19],top:portrait?[90,89]:[0,89],line:[-52,11],coat:[-12,4]})[id];
}
function refresh(){
  for(const btn of document.querySelectorAll('button[data-camera],button[data-hat],button[data-coat],button[data-row],button[data-file]')){
    const key=Object.keys(btn.dataset)[0];
    const selected=btn.dataset[key]===String(state[key]);
    btn.setAttribute('aria-pressed',String(selected&&(key!=='file'||['coat','line'].includes(state.camera))));
  }
  const n=bat().length,person=centre();
  const close=['coat','line'].includes(state.camera);
  $('count').textContent=close?'File '+(state.file+1)+' · Rank '+(person.r+1):state.row<0?'All three ranks':'Rank '+(state.row+1);
  $('treatment').textContent=state.coat==='A'?'A    /    BATTLE COAT':'B    /    STUDY ONLY';
  $('scale').textContent=n+' models   ·   Cap 0'+state.hat;
  $('person').textContent=close?'Original head 0'+person.head+' · Coat pattern 0'+person.coat+' · Cap 0'+state.hat:
    n+' positions · 4 original heads · 2 coat patterns';
  repaint();
}
function zoom(f){state.zoom=bound(state.zoom*f,.56,3.3);repaint()}
function fit(){
  const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio||1,Math.sqrt(3400000/(w*h)));
  if(!Number.isFinite(d)||!w||!h)return;
  canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);repaint();
}
function wire(){
  for(let i=0;i<dims.columns;i++){
    const b=document.createElement('button');b.textContent=i+1;b.dataset.file=i;
    b.setAttribute('aria-label','Inspect file '+(i+1));$('chooser').append(b);
  }
  for(const b of document.querySelectorAll('button'))b.onclick=()=>{
    const d=b.dataset;
    if(d.camera)reset(d.camera);
    if(d.row!==undefined)state.row=Number(d.row);
    if(d.file!==undefined){
      state.file=Number(d.file);
      if(!['line','coat'].includes(state.camera))reset('coat');
    }
    if(d.hat)state.hat=Number(d.hat);
    if(d.coat)changeCoat(d.coat);
    if(b.id==='in')zoom(1.28);
    if(b.id==='out')zoom(1/1.28);
    if(b.id==='zoomreset')reset(state.camera);
    refresh();
  };
  const points=new Map();
  canvas.onpointerdown=e=>{points.set(e.pointerId,[e.clientX,e.clientY]);canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{
    if(!points.has(e.pointerId))return;
    const [x,y]=points.get(e.pointerId);
    if(points.size===1){
      state.yaw-=(e.clientX-x)*.31;
      state.pitch=bound(state.pitch+(e.clientY-y)*.21,2,89);
    }else{
      const [a,b]=[...points.entries()].find(([id])=>id!==e.pointerId)[1];
      zoom(Math.hypot(e.clientX-a,e.clientY-b)/Math.max(1,Math.hypot(x-a,y-b)));
    }
    points.set(e.pointerId,[e.clientX,e.clientY]);repaint();
  };
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>points.delete(e.pointerId);
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0017))},{passive:false});
  document.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return;
    if(/^[ab]$/i.test(e.key))changeCoat(e.key.toUpperCase());
    else if(e.target!==canvas)return;
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight')state.yaw+=e.key==='ArrowLeft'?-8:8;
    else if(e.key==='ArrowUp'||e.key==='ArrowDown')state.pitch=bound(state.pitch+(e.key==='ArrowUp'?5:-5),2,89);
    else if(e.key==='+'||e.key==='=')zoom(1.25);
    else if(e.key==='-')zoom(.8);
    else if(e.key==='Home')reset(state.camera);else return;
    e.preventDefault();refresh();
  });
  canvas.addEventListener('webglcontextlost',()=>{
    ready=false;$('wait').hidden=false;$('wait').textContent='3D context lost. Reload to resume.';
  });
  new ResizeObserver(fit).observe(canvas);
}
async function init(){
  if(!gl||!window.DecompressionStream)throw Error('This view needs WebGL 2 and DecompressionStream. Open the coat comparison for static views.');
  program={depth:compile(unlit),lit:compile(lit),ground:groundProgram()};
  makeShadow();gl.enable(gl.DEPTH_TEST);
  scene.rigs=source.poses.map(a=>new Float32Array(a));
  for(const key of ['coats','heads','hats']){
    scene[key]={};
    for(const [n,obj] of Object.entries(source[key]))scene[key][n]=await upload(obj);
  }
  scene.gun=await upload(source.gun);
  for(const k of ['kit','cloth'])scene[k]=await materials(source[k]);
  for(const r of source.changes)for(const v of ['A','B']){
    r[v]=await array(r[v],Uint8Array);
    if(r[v].length!==4*r.width*r.height)throw Error('Incomplete coat material');
  }
  const {columns,rows,dx,dz}=dims;
  $('dimensions').textContent='File spacing '+dx.toFixed(2)+' and rank spacing '+dz.toFixed(2)+' give a span of '+
    ((columns-1)*dx).toFixed(2)+' × '+((rows-1)*dz).toFixed(2)+' game units between the outermost centres.';
  $('revision').textContent='Uppland · '+source.revision;
  wire();fit();reset('wing');ready=true;refresh();$('wait').hidden=true;
}
init().catch(e=>{$('wait').hidden=false;$('wait').textContent=e.message;console.error(e)});
