'use strict';
const $=id=>document.getElementById(id),canvas=$('model'),hud=$('overlay'),scene=$('scene'),frame=$('frame'),button=$('play');
const ctx=hud.getContext('2d'),gl=canvas.getContext('webgl',{antialias:true,alpha:true,depth:true,preserveDrawingBuffer:true});
const dots=[...document.querySelectorAll('[data-sample]')],camera=[...document.querySelectorAll('[data-view]')];
const descriptions=[
  'The musket is held in both hands. The left foot leads.',
  'The right leg takes the load as the point lowers.',
  'The left boot travels forward while the rear foot stays planted.',
  'The trigger hand drives the stock through the supporting palm.',
  'The point comes back before the forward foot moves.',
  'The lead foot returns to its original position and the shoulders settle.'
];
const rad=Math.PI/180,TAU=Math.PI*2,X=[1,0,0],Y=[0,1,0],Z=[0,0,1];
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),s=(a,k)=>a.map(v=>v*k);
const dot=(a,b)=>a.reduce((t,v,i)=>t+v*b[i],0),cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const norm=a=>s(a,1/(Math.hypot(...a)||1)),mix=(a,b,k)=>add(a,s(sub(b,a),k)),move=(a,n,d)=>add(a,s(n,d));
const gold=0xe2b740,blue=0x20497d,deep=0x123253,navy=0x112031,brass=0xd4a350,sky=0x5784ac;
const skin=0xd39871,leather=0x673f2d,dark=0x2b2826,linen=0xf2e8cf,buff=0xc69957,steel=0x859599;
const light=norm([.62,1,.48]);
const rgb=(color,gain)=>[16,8,0].map(i=>Math.min(1,((color>>i)&255)*gain/255));
let mesh=[];
function tri(a,b,c,color,n){
  const face=norm(cross(sub(b,a),sub(c,a)));
  const normal=dot(face,n)<0?s(face,-1):face;
  const gain=.76+.36*dot(normal,light)+.08*normal[1];
  mesh.push([a,b,c,rgb(color,gain)]);
}
function ring(center,x,z,ra,rb,n){
  return Array.from({length:n},(_,i)=>move(move(center,x,Math.cos(TAU*i/n)*ra),z,Math.sin(TAU*i/n)*rb));
}
function tube(a,b,ra,rb,color,n=10,aspect=1,side=null){
  const up=norm(sub(b,a)),guide=side||(Math.abs(dot(up,X))>.9?Y:X);
  const z=norm(cross(guide,up)),x=norm(cross(up,z));
  const bottom=ring(a,x,z,ra,ra*aspect,n),top=ring(b,x,z,rb,rb*aspect,n);
  for(let i=0;i<n;i++){
    const j=(i+1)%n,v=sub(bottom[i],a);
    tri(bottom[i],bottom[j],top[i],color,v);tri(top[i],bottom[j],top[j],color,v);
    tri(a,bottom[i],bottom[j],color,s(up,-1));tri(b,top[j],top[i],color,up);
  }
}
function body(p,r,h,d,c,n=10){
  const low=move(p,Y,-h*.55),high=move(p,Y,h*.55);
  tube(move(p,Y,-h),low,r*.28,r*.87,c,n,d/r);
  tube(low,high,r*.87,r,c,n,d/r);
  tube(high,move(p,Y,h),r,r*.23,c,n,d/r);
}
function band(a,b,t,w,r,c,n=10){tube(mix(a,b,t),mix(a,b,t+w),r,r,c,n);}
function figure(p){
  mesh=[];
  const side=norm(sub(p[21],p[20])),up=norm(sub(p[16],p[0])),front=norm(cross(side,up));
  const shoulders=mix(p[20],p[21],.5),hip=p[0],waist=mix(hip,shoulders,.19);
  const coatHem=add(mix(mix(p[8],p[9],.5),hip,.39),[0,-.06,-.07]);
  for(const [thigh,knee,ankle,toe] of [[4,8,11,15],[5,9,12,18]]){
    const boot=move(p[ankle],Y,-.022);
    const forward=norm([p[toe][0]-p[ankle][0],0,p[toe][2]-p[ankle][2]]);
    const end=move(move(p[toe],Y,.028),forward,.072);
    tube(p[thigh],p[knee],.112,.082,buff);
    tube(p[knee],p[ankle],.076,.053,dark);
    band(p[knee],p[ankle],.03,.16,.086,leather);
    band(p[knee],p[ankle],.16,.025,.086,brass);
    tube(move(boot,forward,-.05),end,.061,.045,dark,10,.83);
    tube(move(boot,Y,.015),p[ankle],.06,.056,dark);
  }
  tube(coatHem,waist,.241,.178,blue,12,.68,side);
  tube(waist,shoulders,.18,.234,blue,12,.68,side);
  tube(shoulders,p[16],.226,.097,blue,12,.68,side);
  const facing=(t,advance,lateral=0)=>move(move(mix(waist,shoulders,t),front,advance),side,lateral);
  tube(facing(-.02,.125),facing(.99,.158),.033,.047,deep,7);
  for(let i=0;i<6;i++){
    const t=.09+i*.15;
    body(facing(t,.159+.034*t),.009,.009,.009,brass,6);
  }
  tube(move(coatHem,front,.16),move(waist,front,.13),.021,.015,gold,6);
  tube(move(waist,up,-.035),move(waist,up,.013),.194,.191,leather,12,.73,side);
  tube(facing(.94,.126,-.117),facing(-.22,.124,.142),.024,.024,linen,8);
  tube(facing(.96,.12,.131),facing(-.21,.12,-.137),.022,.022,buff,8);
  const bag=move(move(hip,side,.163),front,-.088);
  tube(move(bag,Y,-.08),move(bag,Y,.047),.102,.105,leather,6,.72);
  tube(move(bag,Y,.022),move(bag,Y,.042),.108,.108,brass,6,.72);
  for(const [a,b,c,d] of [[20,25,29,23],[21,26,30,24]]){
    tube(p[a],p[b],.088,.074,blue);
    body(p[a],.088,.09,.088,blue);body(p[b],.074,.076,.076,blue);
    tube(p[b],p[c],.071,.047,blue);
    band(p[b],p[c],.6,.29,.067,gold);band(p[b],p[c],.6,.045,.069,brass);
    tube(p[c],p[d],.044,.048,skin);body(p[d],.05,.043,.048,skin);
  }
  const chin=move(p[19],Y,.014),head=move(p[19],Y,.103);
  tube(p[16],chin,.075,.073,skin);
  tube(move(p[16],Y,-.025),move(p[16],Y,.035),.105,.098,gold);
  tube(move(p[16],Y,.035),move(p[16],Y,.062),.091,.084,linen);
  body(head,.091,.124,.099,skin,12);
  body(add(head,[0,.014,-.044]),.104,.112,.084,leather,12);
  body(add(head,[0,-.009,.095]),.022,.027,.026,skin,8);
  for(const k of [-1,1]){
    body(add(head,[k*.037,.019,.089]),.010,.006,.006,dark,6);
    body(add(head,[k*.093,-.018,-.012]),.019,.036,.023,skin,7);
    body(add(head,[k*.075,-.064,-.069]),.034,.047,.041,leather,8);
  }
  const hat=move(head,Y,.086);
  tube(hat,move(hat,Y,.105),.129,.1,navy,12);
  const corners=[[0,.055,.197],[-.175,.068,-.132],[.175,.068,-.132]].map(v=>add(hat,v));
  for(let i=0;i<3;i++){
    const a=corners[i],b=corners[(i+1)%3],h=move(hat,Y,-.009);
    tri(h,a,b,navy,Y);tube(a,b,.009,.009,gold,6);
  }
  const axis=norm(sub(p[3],p[2])),gun=t=>move(p[1],axis,t);
  const lift=norm(cross(axis,X));
  tube(p[2],gun(-.04),.051,.035,leather,9);
  tube(p[2],gun(-.355),.054,.054,brass,9);
  tube(gun(-.05),gun(1.04),.034,.021,leather,9);
  tube(move(gun(-.04),lift,.025),move(p[22],lift,.025),.018,.014,steel,9);
  for(const v of [.13,.58,.99])tube(gun(v),gun(v+.023),.034,.031,brass,8);
  body(add(p[1],[.032,.017,.02]),.023,.03,.056,brass);
  tube(gun(1.09),gun(1.16),.023,.024,dark,6);
  tube(gun(1.16),p[3],.023,.002,0xd7e2e2,5);
  return mesh;
}

let yaw=-18,pitch=7,width=1,height=1,zoom=1,focus=[.055,1,.71],selected=15;
const meshes=new Map();
function cameraBasis(){
  const a=yaw*rad,t=pitch*rad;
  return [[Math.sin(a),0,Math.cos(a)],[-Math.cos(a)*Math.sin(t),Math.cos(t),Math.sin(a)*Math.sin(t)],
    [Math.cos(a)*Math.cos(t),Math.sin(t),-Math.sin(a)*Math.cos(t)]];
}
let basis=cameraBasis();
function project(v){
  const d=sub(v,focus);
  return [width*.5+zoom*dot(basis[0],d),height*.5-zoom*dot(basis[1],d),dot(basis[2],d)];
}
function makeRenderer(){
  if(!gl){
    const back=canvas.getContext('2d');
    return faces=>{
      back.clearRect(0,0,width,height);
      const list=faces.map(([a,b,c,color])=>[project(a),project(b),project(c),color]);
      const depth=a=>a[0][2]+a[1][2]+a[2][2];
      list.sort((a,b)=>depth(a)-depth(b));
      for(const [a,b,c,color] of list){
        back.fillStyle=back.strokeStyle='rgb('+color.map(x=>Math.round(x*255)).join(',')+')';
        back.lineWidth=.7;
        back.beginPath();back.moveTo(a[0],a[1]);back.lineTo(b[0],b[1]);back.lineTo(c[0],c[1]);back.closePath();back.fill();back.stroke();
      }
    };
  }
  const program=gl.createProgram();
  for(const [type,source] of [
    [gl.VERTEX_SHADER,'attribute vec3 xyz, tint; uniform vec3 right,up,forward,focus; varying vec3 rgb; void main(){vec3 p=xyz-focus;gl_Position=vec4(dot(p,right),dot(p,up),dot(p,forward),1.);rgb=tint;}'],
    [gl.FRAGMENT_SHADER,'precision mediump float; varying vec3 rgb; void main(){gl_FragColor=vec4(rgb,1.);}']
  ]){
    const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
  }
  gl.linkProgram(program);gl.useProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  for(const [k,id] of ['xyz','tint'].entries()){
    const loc=gl.getAttribLocation(program,id);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,24,k*12);
  }
  const set=(n,v)=>gl.uniform3fv(gl.getUniformLocation(program,n),v);
  gl.enable(gl.DEPTH_TEST);
  return faces=>{
    gl.viewport(0,0,width,height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    set('focus',focus);set('right',s(basis[0],2*zoom/width));set('up',s(basis[1],2*zoom/height));set('forward',s(basis[2],-.24));
    if(!faces.vertices){
      const v=new Float32Array(faces.length*18);
      let at=0;
      for(const [a,b,c,color] of faces)for(const pos of [a,b,c]){v.set(pos,at);v.set(color,at+3);at+=6;}
      faces.vertices=v;
    }
    gl.bufferData(gl.ARRAY_BUFFER,faces.vertices,gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES,0,faces.length*3);
  };
}
const render=makeRenderer();
function draw(i){
  selected=i;frame.value=i;
  const r=scene.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);
  const w=Math.round(r.width*dpr),h=Math.round(r.height*dpr);
  if(w!==width||h!==height){
    canvas.width=hud.width=width=w;canvas.height=hud.height=height=h;
  }
  basis=cameraBasis();zoom=Math.min(width/3.57,height/2.57);
  if(!meshes.has(i)){
    if(meshes.size>=6)meshes.delete(meshes.keys().next().value);
    meshes.set(i,figure(data.poses[i]));
  }
  // Ambient shadow and flat metre grid below the rendered mesh.
  const p=data.poses[i],floor=$('floor'),g=floor.getContext('2d');
  if(floor.width!==width||floor.height!==height){floor.width=width;floor.height=height;}
  g.clearRect(0,0,width,height);
  g.lineWidth=dpr*.8;g.strokeStyle='rgba(41,74,73,.14)';
  for(let j=-10;j<=10;j++){
    for(const [a,b] of [[[-4,0,j/2],[4,0,j/2]],[[j/2,0,-4],[j/2,0,6]]]){
      if(pitch<2&&j)continue;
      g.beginPath();g.moveTo(...project(a));g.lineTo(...project(b));g.stroke();
    }
  }
  for(const [j,radius] of [[0,.66],[11,.19],[12,.19]]){
    const [x,y]=project([p[j][0],0,p[j][2]]);
    g.save();g.translate(x,y);g.scale(1,Math.max(.08,Math.sin(pitch*rad))*(j?1:.6));
    const grd=g.createRadialGradient(0,0,0,0,0,radius*zoom);
    grd.addColorStop(0,'rgba(14,23,22,.38)');grd.addColorStop(1,'rgba(14,23,22,0)');
    g.fillStyle=grd;g.fillRect(-zoom,-zoom,2*zoom,2*zoom);g.restore();
  }
  render(meshes.get(i));
  ctx.clearRect(0,0,width,height);
  if($('trace').checked){
    ctx.lineWidth=1.35*dpr;ctx.strokeStyle='rgba(141,66,28,.67)';ctx.beginPath();
    data.poses.forEach((pose,j)=>ctx[j?'lineTo':'moveTo'](...project(pose[3])));ctx.stroke();
    const [a,b]=project(data.ref),m=9*dpr;ctx.strokeStyle='#89380a';ctx.beginPath();
    ctx.moveTo(a-m,b);ctx.lineTo(a+m,b);ctx.moveTo(a,b-m);ctx.lineTo(a,b+m);ctx.stroke();
    const [u,v]=project(p[3]);ctx.fillStyle='#863a19';ctx.beginPath();ctx.arc(u,v,3*dpr,0,TAU);ctx.fill();
  }
  const k=dots.findLastIndex(b=>Number(b.dataset.sample)<=i);
  dots.forEach((b,n)=>b.setAttribute('aria-pressed',n===k));
  camera.forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===[yaw,pitch].join(',')));
  $('clock').textContent=(i/20).toFixed(2)+' s  ·  '+String(i).padStart(2,'0')+'/40';
  $('phase').textContent=dots[k].firstChild.nodeValue.trim();
  $('description').textContent=descriptions[k];
}
let running=false,timer;
function stop(){clearTimeout(timer);running=false;button.textContent='Play';}
function choose(i){stop();draw(Math.max(0,Math.min(40,i)));}
function play(){
  if(running){stop();return;}
  if(selected>=40||selected===15)draw(0);
  running=true;button.textContent='Pause';
  function advance(){
    draw((selected+1)%41);
    if(running)timer=setTimeout(advance,50/Number($('speed').value));
  }
  timer=setTimeout(advance,50/Number($('speed').value));
}
button.onclick=play;frame.oninput=()=>choose(+frame.value);
dots.forEach(b=>b.onclick=()=>choose(+b.dataset.sample));
camera.forEach(b=>b.onclick=()=>{[yaw,pitch]=b.dataset.view.split(',').map(Number);draw(selected);});
$('trace').onchange=()=>draw(selected);
let drag=null;
scene.onpointerdown=e=>{scene.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch];};
scene.onpointermove=e=>{
  if(!drag)return;
  yaw=drag[2]+(e.clientX-drag[0])*.45;
  pitch=Math.max(0,Math.min(70,drag[3]+(e.clientY-drag[1])*.35));
  draw(selected);
};
scene.onlostpointercapture=()=>drag=null;
window.addEventListener('keydown',e=>{
  if(e.target.tagName==='SELECT'||e.target===frame)return;
  if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();choose(selected+(e.key==='ArrowRight'?1:-1));}
  if(e.code==='Space'&&e.target===document.body){e.preventDefault();play();}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
$('miss').textContent=(data.metrics.estimatedTipError*100).toFixed(1)+' cm';
new ResizeObserver(()=>draw(selected)).observe(scene);
draw(15);
