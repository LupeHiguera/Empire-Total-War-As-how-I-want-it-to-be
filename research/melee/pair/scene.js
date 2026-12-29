'use strict';
const $=id=>document.getElementById(id);
const canvas=$('figures'),hud=$('labels'),scene=$('scene'),g=$('ground').getContext('2d'),ctx=hud.getContext('2d');
const gl=canvas.getContext('webgl',{antialias:true,depth:true,alpha:true,preserveDrawingBuffer:true});
const {pose,sets}=MusketStudy;
let yaw=22,pitch=9,focus=[0,.98,0],width=1,height=1,zoom=1,dpr=1;
let mode=sets[0],time=mode.preview,running=false,dirty=true,current=null;
/*RENDERER*/
const coatRed=0x9a3130,ivory=0xe5d9c0;
const orbitButtons=[...document.querySelectorAll('[data-angle]')];
function soldier({side,p}){
  const right=norm(sub(p.shoulderB,p.shoulderA)),up=norm(sub(p.neck,p.hips)),front=norm(cross(right,up));
  const jacket=side===1?0x1e4f86:coatRed,trim=side===1?gold:ivory;
  const wool=side===1?buff:0xb9aa8c;
  const waist=mix(p.hips,p.torso,.17),hem=add(mix(mix(p.kneeA,p.kneeB,.5),p.hips,.38),[0,-.044,-.096*side]);
  const to=(v,n,d)=>move(v,n,d);
  for(const name of ['A','B']){
    const knee=p['knee'+name],ankle=p['foot'+name],thigh=p['thigh'+name];
    const heel=to(ankle,Y,-.03);
    const fwd=norm([name==='A'?-.09*side:.41*side,0,side]);
    const end=to(heel,fwd,.199);
    tube(thigh,knee,.107,.081,wool,8);
    body(knee,.083,.083,.081,wool,7);
    tube(knee,ankle,.075,.049,dark,8);
    band(knee,ankle,.03,.135,.087,leather,8);
    band(knee,ankle,.147,.025,.09,brass,8);
    tube(to(heel,fwd,-.05),end,.062,.043,0x29241f,8,.8);
    tube(add(to(heel,fwd,-.04),[0,-.029,0]),to(end,Y,-.022),.063,.054,navy,8,.2);
    tube(heel,ankle,.063,.051,dark,8);
  }
  tube(hem,waist,.226,.166,jacket,10,.73,right);
  tube(waist,p.torso,.177,.234,jacket,12,.67,right);
  tube(p.torso,p.neck,.218,.097,jacket,10,.67,right);
  function chest(t,y,x=0){return to(to(mix(waist,p.torso,t),front,y),right,x);}
  tube(chest(.0,.109),chest(1,.145),.037,.044,trim,6,.6);
  for(let i=0;i<5;i++)body(chest(.14+i*.16,.147+i*.009),.01,.01,.01,brass,4);
  for(const k of [-1,1]){
    tube(to(to(hem,front,.135),right,k*.076),chest(-.13,.12,k*.026),.025,.012,trim,5);
  }
  tube(to(waist,up,-.032),to(waist,up,.018),.19,.189,0x523927,10,.78,right);
  const beltTop=chest(1.03,.12,-.127),beltMid=chest(.59,.167,-.021),beltLow=chest(-.25,.107,.18);
  tube(beltTop,beltMid,.027,.026,linen,6);
  tube(beltMid,beltLow,.026,.026,linen,6);
  const pouch=to(to(p.hips,right,.169),front,-.049);
  tube(to(pouch,Y,-.095),to(pouch,Y,.039),.106,.107,leather,6,.67,right);
  tube(to(pouch,Y,.03),to(pouch,Y,.046),.111,.111,0x795334,6,.76,right);
  for(const n of ['A','B']){
    const shoulder=p['shoulder'+n],elbow=p['elbow'+n],hand=p['hand'+n];
    body(shoulder,.087,.087,.085,jacket,7);
    tube(shoulder,elbow,.087,.072,jacket,8);
    body(elbow,.072,.069,.071,jacket,7);
    tube(elbow,hand,.07,.042,jacket,8);
    band(elbow,hand,.61,.245,.065,trim,8);
    band(elbow,hand,.61,.034,.068,brass,8);
    body(hand,.052,.048,.047,0xba8d58,8);
  }
  // Plain, shaded wooden mannequins. No facial features.
  tube(to(p.neck,Y,-.052),to(p.neck,Y,.046),.073,.071,trim,9);
  tube(to(p.neck,Y,.026),to(p.neck,Y,.057),.08,.079,linen,9);
  body(p.head,.094,.127,.102,0xad7d52,11);
  const hair=add(p.head,[0,.004,-.048*side]);
  body(hair,.101,.118,.074,0x48352b,10);
  tube(to(hair,Y,-.066),add(p.neck,[0,-.068,-.106*side]),.035,.013,0x352b26,7);
  const hat=to(p.head,Y,.067);
  tube(hat,to(hat,Y,.121),.117,.091,navy,12);
  const corner=[[0,.056,.209],[-.186,.084,-.15],[.186,.084,-.15]].map(([x,y,z])=>add(hat,[x*side,y,z*side]));
  const foot=to(hat,Y,-.018);
  for(let i=0;i<3;i++){
    const a=corner[i],b=corner[(i+1)%3],c=mix(a,b,.5);
    tri(foot,a,b,navy,Y);
    const lower=add(mix(hat,c,.65),[0,-.052,0]);
    tri(a,b,lower,navy,sub(c,hat));tube(a,b,.008,.008,trim,6);
  }
  body(mix(corner[2],corner[0],.35),.026,.032,.024,trim,6);
  const line=norm(sub(p.tip,p.butt)),rise=norm(cross(line,[side,0,0]));
  const gun=t=>move(p.butt,line,t);
  tube(p.butt,gun(.34),.055,.032,0x59301c,8);
  tube(p.butt,gun(.025),.056,.055,brass,8);
  tube(gun(.28),p.muzzle,.032,.019,0x774221,8);
  tube(move(gun(.3),rise,.017),move(p.muzzle,rise,.017),.016,.015,0x536569,8);
  for(const t of [.54,.88,1.34])tube(gun(t),gun(t+.022),.031,.029,brass,7);
  tube(gun(1.43),gun(1.52),.026,.019,dark,7);
  tube(gun(1.52),p.tip,.022,.002,0xecf0e5,4);
}
function projectLine(ctx,a,b){
  ctx.beginPath();ctx.moveTo(...project(a));ctx.lineTo(...project(b));ctx.stroke();
}
function setting(){
  const horizon=height*(.47-.65*Math.sin(pitch*rad));
  const sky=g.createLinearGradient(0,0,0,Math.max(height*.3,horizon));
  sky.addColorStop(0,'#aabcb9');sky.addColorStop(.73,'#d7d3ba');sky.addColorStop(1,'#f3ddb2');
  g.fillStyle=sky;g.fillRect(0,0,width,height);
  const rand=i=>Math.abs(Math.sin(i*91.39)*375.19%1);
  for(let l=0;l<3&&horizon>0;l++){
    const w=width/(l===2?90:35);
    g.fillStyle=['#b7bfac','#a7b29d','#97a592'][l];g.beginPath();g.moveTo(0,horizon);
    for(let i=-3;i<width/w+5;i++){
      const x=w*i,angle=.006*x/dpr+yaw/35+l;
      const y=horizon-height*(.17-l*.052+.044*Math.sin(angle)+.019*Math.sin(3*angle));
      g.lineTo(x,y-height*.021*rand(i*1.7));
      g.lineTo(x+w*.47,y-w*rand(i+l)*.91);
    }
    g.lineTo(width,horizon+10);g.closePath();g.fill();
  }
  const earth=g.createLinearGradient(0,horizon,0,height);
  earth.addColorStop(0,'#b2b99d');earth.addColorStop(.4,'#b9bca0');earth.addColorStop(1,'#8d997c');
  g.fillStyle=earth;g.fillRect(0,horizon,width,height-horizon);
  g.save();g.beginPath();g.rect(0,horizon,width,height-horizon);g.clip();
  g.strokeStyle='rgba(46,66,56,.095)';g.lineWidth=.8*dpr;
  for(let j=-11;j<=11;j++){
    const v=j*.5;
    if(pitch<2&&j%3)continue;
    projectLine(g,[-5,0,v],[5,0,v]);projectLine(g,[v,0,-5],[v,0,5]);
  }
  g.restore();
}
function shadow(p){
  for(const [key,r,alpha] of [['hips',.7,.27],['footA',.24,.48],['footB',.24,.48]]){
    const v=p[key],[x,y]=project([v[0],0,v[2]]),size=zoom*r;
    g.save();g.translate(x,y);g.scale(1,Math.max(.07,Math.sin(pitch*rad))*.88);
    const shade=g.createRadialGradient(0,0,0,0,0,size);
    shade.addColorStop(0,'rgba(18,26,18,'+alpha+')');shade.addColorStop(1,'rgba(18,26,18,0)');
    g.fillStyle=shade;g.fillRect(-size,-size,size*2,size*2);g.restore();
  }
}
function feet(actor){
  const {side,p}=actor,handed=side===1?'#1c4562':'#903524';
  const points=[p.footA,p.footB].map(a=>[a[0],.002,a[2]]);
  g.strokeStyle=handed;g.lineWidth=dpr*1.35;
  g.setLineDash([3*dpr,4*dpr]);projectLine(g,...points);g.setLineDash([]);
  points.forEach((a,i)=>{
    const planted=p[i===0?'footA':'footB'][1]<.07;
    g.globalAlpha=planted?.92:.32;
    const [x,y]=project(move(a,Z,.058*side));
    g.beginPath();g.ellipse(x,y,zoom*.215,zoom*Math.max(.025,.145*Math.sin(pitch*rad)),0,0,TAU);
    g.stroke();g.globalAlpha=1;
  });
}
function drawMarker(p){
  const xy=project(mix(p.pair.a,p.pair.b,.5));
  const contact=p.contact,r=10*dpr;
  if(!contact)return;
  ctx.strokeStyle='#fff8da';ctx.lineWidth=dpr*2;
  ctx.beginPath();ctx.arc(xy[0],xy[1],r,0,TAU);ctx.stroke();
  ctx.fillStyle='#ffcf78';ctx.beginPath();ctx.arc(xy[0],xy[1],dpr*3.5,0,TAU);ctx.fill();
  const x=xy[0],y=xy[1]-Math.min(zoom*.63,height*.22);
  ctx.beginPath();ctx.moveTo(x,xy[1]-r);ctx.lineTo(x,y);ctx.stroke();
  ctx.fillStyle='#183130';ctx.beginPath();ctx.roundRect(x-dpr*43,y-dpr*20,dpr*86,dpr*23,5*dpr);ctx.fill();
  ctx.fillStyle='#ffdeb2';ctx.font='600 '+11*dpr+'px system-ui';ctx.textAlign='center';
  ctx.fillText('Shaft contact',x,y-dpr*5);
}

function draw(){
  const rect=scene.getBoundingClientRect();dpr=Math.min(1.65,window.devicePixelRatio||1);
  const w=Math.round(dpr*rect.width),h=Math.round(dpr*rect.height);
  if(w!==width||h!==height){
    width=w;height=h;for(const b of [g.canvas,canvas,hud]){b.width=width;b.height=height;}
    dirty=true;
  }
  basis=cameraBasis();
  focus=[0,mode.id==='evade'?1.07:.98,0];
  zoom=Math.min(width/(mode.id==='evade'?4.26:3.77),height/((mode.id==='evade'?2.88:2.62)+.4*Math.sin(rad*pitch)));
  current=pose(mode.id,time);
  setting();
  for(const a of [current.blue,current.red]){
    shadow(a.p);if($('trace').getAttribute('aria-pressed')==='true')feet(a);
  }
  if(dirty){mesh=[];soldier(current.blue);soldier(current.red);dirty=false;}
  render(mesh);ctx.clearRect(0,0,width,height);drawMarker(current);
  $('seek').value=time;$('time').innerHTML=time.toFixed(2)+'<em> / '+mode.duration.toFixed(2)+'</em> s';
  $('current').textContent=mode.cues[current.tag][1];
  $('distance').textContent=current.contact?'In contact':Math.max(0,(current.pair.gap-.04)*100).toFixed(1)+' cm apart';
  for(const c of ['blue','red']){
    const p=current[c].p;
    $(c+'Feet').textContent=p.footA[1]>.07?'Lead foot raised':p.footB[1]>.07?'Rear foot raised':'Both planted';
    $(c+'Role').textContent=(c==='blue'?'Blue':'Red')+' · '+({attack:'thrust',block:'parry',evade:'retreat'})[current[c].role];
  }
  document.querySelectorAll('[data-step]').forEach(b=>b.setAttribute('aria-current',Number(b.dataset.step)===current.tag));
  orbitButtons.forEach(b=>b.setAttribute('aria-pressed',b.dataset.angle===[yaw,pitch].join(',')));
}
let raf=0,last=0;
function stop(){running=false;cancelAnimationFrame(raf);$('play').textContent='Play';}
function jump(t){stop();time=Math.max(0,Math.min(mode.duration,t));dirty=true;draw();}
function tick(now){
  if(!running)return;
  if(now-last>=30){
    time=Math.min(mode.duration,time+(now-last)*.001*Number($('speed').value));last=now;
    dirty=true;draw();
    if(time===mode.duration){stop();return;}
  }
  raf=requestAnimationFrame(tick);
}
function play(){
  if(running){stop();return;}
  if(time===mode.preview||time===mode.duration)time=0;
  last=performance.now();running=true;$('play').textContent='Pause';raf=requestAnimationFrame(tick);
}
function select(i){
  stop();
  mode=sets[i];$('number').textContent='Exchange 0'+(i+1)+' / 03';
  $('heading').textContent=mode.name;$('summary').textContent=mode.summary;
  $('seek').max=mode.duration;
  $('beats').replaceChildren();
  document.querySelectorAll('.mark').forEach(x=>x.remove());
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode.id));
  mode.cues.forEach(([t,name],j)=>{
    const b=document.createElement('button');b.className='step';b.dataset.step=j;
    b.innerHTML='<span>'+name+'</span><time>'+t.toFixed(2)+' s</time>';b.onclick=()=>jump(t);$('beats').appendChild(b);
    const x=document.createElement('i');x.className='mark';x.style.left='calc(8px + '+(100*t/mode.duration)+'% - '+(16*t/mode.duration)+'px)';
    $('track').appendChild(x);
  });
  jump(mode.preview);
}
sets.forEach((m,i)=>{
  const b=document.createElement('button');b.dataset.mode=m.id;
  b.innerHTML='<i>0'+(i+1)+'</i>'+m.name;b.onclick=()=>select(i);$('modes').appendChild(b);
});
$('play').onclick=play;
$('seek').oninput=e=>jump(+e.target.value);
$('trace').onclick=()=>{$('trace').setAttribute('aria-pressed',$('trace').getAttribute('aria-pressed')!=='true');draw();};
for(const b of orbitButtons)b.onclick=()=>{[yaw,pitch]=b.dataset.angle.split(',').map(Number);draw();};
let drag=null;
scene.onpointerdown=e=>{
  if(e.target.closest('button'))return;
  drag=[e.clientX,e.clientY,yaw,pitch];scene.setPointerCapture(e.pointerId);
};
scene.onpointermove=e=>{
  if(!drag)return;
  yaw=drag[2]+(e.clientX-drag[0])*.39;pitch=Math.max(1,Math.min(75,drag[3]+(e.clientY-drag[1])*.33));draw();
};
scene.onlostpointercapture=()=>drag=null;
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
document.addEventListener('keydown',e=>{
  if(e.target.tagName==='SELECT')return;
  if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();jump(time+(e.key==='ArrowLeft'?-.05:.05));}
  if(e.code==='Space'&&e.target===document.body){e.preventDefault();play();}
});
select(0);new ResizeObserver(draw).observe(scene);
