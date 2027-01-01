'use strict';
(()=>{
  const $=id=>document.getElementById(id),all=s=>[...document.querySelectorAll(s)];
  const data=JSON.parse($('trial').textContent),{a,b,points,reference}=data;
  const text=(id,t)=>{$(id).textContent=t;};
  const labels=['Marker','Plug','Ring','Socket'];
  const honey='#f5b46d',ice='#81e1d4',line='#3c5b65',muted='#b0c8c8',white='#f7f1dd';
  const two=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  const ms=x=>(x/1000).toFixed(Number.isInteger(x)?3:4)+' s';
  const dist=v=>v.toFixed(1)+' mm';
  const tint=(hex,f)=>hex+Math.round(255*f).toString(16).padStart(2,'0');
  let time=975,fit=false,blade=1,take='both',plane='side',handle=0;
  let coat=false,stock='both',duration=2000;
  let guard=false,cut='both';
  const early=data.coat.series.slice(0,201);
  const canvas={};
  function size(id){
    const node=$(id),r=node.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);
    node.width=Math.round(d*r.width);node.height=Math.round(d*r.height);
    const c=node.getContext('2d');
    const zoom=Math.min(1.65,Math.max(1,innerWidth/1680));
    c.setTransform(d*zoom,0,0,d*zoom,0,0);
    canvas[id]={c,w:r.width/zoom,h:r.height/zoom,cssW:r.width,cssH:r.height};
  }
  function lineTo(c,points,stroke,width=1,dash=[]){
    c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    c.lineWidth=width;c.strokeStyle=stroke;c.setLineDash(dash);c.stroke();c.setLineDash([]);
  }
  function shape(c,pts,fill,stroke,width=.6){
    c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    c.closePath();c.fillStyle=fill;c.fill();
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
  }
  function disc(c,[x,y],r,fill,edge,width=1){
    c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=fill;c.fill();
    if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
  }
  function label(c,str,x,y,color=muted,align='left',font=11){
    c.font='600 '+font+'px "Segoe UI",sans-serif';c.fillStyle=color;c.textAlign=align;c.fillText(str,x,y);
  }
  function cross(c,[x,y],sz,color,lw=1.4){
    lineTo(c,[[x-sz,y],[x+sz,y]],color,lw);
    lineTo(c,[[x,y-sz],[x,y+sz]],color,lw);
  }
  function shifted(p,x,y){return [p[0]+x,p[1]+y];}
  function along(c,u,v,fn){
    c.save();c.translate(...u);c.rotate(Math.atan2(v[1]-u[1],v[0]-u[0]));
    fn(Math.hypot(v[1]-u[1],v[0]-u[0]));c.restore();
  }
  function limb(c,u,v,r,s,body,trim){
    const edge='#071f2a';
    lineTo(c,[u,v],edge,2*Math.min(r,s)+1);
    disc(c,u,r,body,edge,.75);disc(c,v,s,body,edge,.75);
    along(c,u,v,L=>{
      shape(c,[[0,-r],[L,-s],[L,s],[0,r]],body);
      lineTo(c,[[0,-r],[L,-s]],trim,.85);
      lineTo(c,[[0,r],[L,s]],edge,.7);
    });
  }

  // An original, faceless figure drawn around projected positions. The
  // ornaments, clothing and stock outline are explanatory artwork.
  function soldier(c,pose,which,show){
    const p=pose,coat='#356397',deep='#224666',blue='#4679ad',gold='#dba95a';
    const linen='#dadac9',skin='#b69b7c',boot='#18242b',ink='#081b27';
    const edge='#80a7bc',leather='#855638';
    function leg(near){
      const [hip,knee,foot,toe]=(near?[2,4,6,8]:[1,3,5,7]).map(i=>p[i]);
      const dye=near?'#c69b52':'#9a7c50',sock=near?'#d3c6a2':'#9a9783';
      limb(c,hip,knee,9.8,6.5,dye,near?'#edca87':'#baa171');
      limb(c,knee,two(knee,foot,.4),5.9,6.2,sock,'#dbcba6');
      limb(c,two(knee,foot,.38),foot,6.1,3.4,sock,near?'#f6ebcc':'#aaa999');
      const strap=two(knee,foot,.25);
      along(c,knee,foot,L=>lineTo(c,[[.22*L,-6.1],[.22*L,6.1]],boot,2.4));
      disc(c,strap,1.35,gold,ink,.5);
      const heel=foot[1]+a.body[0][near?6:5][1]/100;
      const sole=toe[1]+a.body[0][near?8:7][1]/100;
      const x=foot[0],end=Math.max(toe[0]+4,x+11);
      shape(c,[[x-4,foot[1]-1],[x+3,foot[1]-1],[x+6,sole-4],[end,sole-3.5],
        [end+2,sole-1],[end+1,sole],[x-4,heel]],boot,ink);
      lineTo(c,[[x-4,heel-.3],[end+1,sole-.3]],'#998772',.85);
      lineTo(c,[[x+4,sole-5],[x+4,sole-2.9]],gold,1.5);
    }
    function sleeve(near){
      const [u,v,w,k]=(near?[13,15,17,20]:[12,14,16,19]).map(i=>p[i]);
      const primary=near?coat:deep,light=near?edge:'#52778c';
      limb(c,u,v,7.7,5.9,primary,light);
      limb(c,v,w,5.8,4,near?blue:deep,light);
      const cuff=two(v,w,.69);
      along(c,cuff,w,L=>{
        shape(c,[[0,-6],[L,-4.8],[L,4.8],[0,6]],gold,ink);
        lineTo(c,[[1,-5.6],[1,5.6]],'#ffe19b',1.1);
        disc(c,[3,-1],.8,ink);
      });
      limb(c,w,k,3.4,3.7,skin,'#dec7a5');
    }
    function body(){
      const hip=p[0],collar=p[10];
      along(c,hip,collar,L=>{
        shape(c,[[-2,-11],[-35,-22],[-32,-9],[0,4]],deep,ink);
        shape(c,[[-32,-18],[-4,-10],[-23,-9]],'#d4b36e');
        shape(c,[[-8,-11],[8,-12],[L-9,-14],[L,-6],[L,4],[L-9,12],[4,10],[-6,12],
          [-1,2],[-13,-2]],coat,ink,1);
        shape(c,[[2,6],[L-3,2],[L-6,10],[8,10]],gold);
        lineTo(c,[[L-7,-10],[5,8]],linen,4.5);
        lineTo(c,[[L-8,6],[6,-9]],'#b8b7a6',3.9);
        lineTo(c,[[6,-11],[5,10]],'#e1d7b8',4);
        for(let i=11;i<L-6;i+=4.7)disc(c,[i,6.2],.88,'#fcdb85',ink,.3);
        shape(c,[[L-4,-6],[L,-7],[L+1,6],[L-4,8]],gold,ink);
        shape(c,[[1,-14],[10,-14],[9,-4],[-1,-5]],boot,ink);
        lineTo(c,[[8,-13],[7,-5]],'#806741',1);
      });
      const head=p[11],eye=p[18];
      limb(c,collar,head,4,5,skin,skin);
      c.save();c.translate(...two(head,eye,.42));
      c.rotate(Math.atan2(eye[1]-head[1],eye[0]-head[0])+1.08);
      lineTo(c,[[-5,0],[-10,6],[-13,15]],'#382f2a',4);
      lineTo(c,[[-12,7],[-8,9]],linen,2);
      shape(c,[[-8,-5],[-4,-11],[4,-10],[8,-5],[8,0],[10,2],[8,2],[7,8],[2,9],[-5,5]],'#ba9c79',ink);
      shape(c,[[-8,-10],[4,-8],[1,-3],[-3,1],[-5,6],[-10,4]],'#44352d');
      shape(c,[[-14,-9],[-7,-8],[-5,-14],[3,-15],[7,-10],[15,-13],[10,-5],[-6,-4]],boot,ink);
      lineTo(c,[[-14,-9],[-5,-7],[6,-8],[15,-13]],'#e0c58a',1);
      disc(c,[-3,-7],1.6,gold);c.restore();
    }
    function musket(){
      const [butt,muzzle,tip]=[p[21],p[22],p[23+which]];
      along(c,butt,muzzle,L=>{
        shape(c,[[0,-1.2],[L-.8,-1.2],[L,1.5],[40,2.7],[28,3],[0,7.4]],leather,ink,1);
        lineTo(c,[[34,-1.6],[L,-1.6]],'#151f24',3.4);
        lineTo(c,[[34,-2.25],[L,-2.25]],'#adb7b4',1.12);
        for(const mark of [.49,.72,.93])lineTo(c,[[L*mark,-2.1],[L*mark,1.3]],'#d4af78',2);
        lineTo(c,[[0,-1.3],[0,7.3]],'#d6b583',2);
        shape(c,[[33,1],[36,-5],[33,-7],[39,-6],[40,-2],[51,1]],'#879196',ink);
        lineTo(c,[[45,2],[41,5],[35,5],[33,2]],'#c7a165',1);
      });
      along(c,muzzle,tip,L=>{
        shape(c,[[-.5,-2.2],[4,-1.4],[L,0],[5,1.3],[0,.7]],'#d9e2df','#6e8885',.5);
        lineTo(c,[[2,0],[L,0]],'#faf9e7',.6);
      });
    }
    leg(false);leg(true);sleeve(false);
    limb(c,p[12],p[13],7.2,7.8,deep,'#567690');
    body();musket();sleeve(true);
    if(show){
      lineTo(c,[p[13],p[15],p[17]],'#142e38',2.1);
      lineTo(c,[p[13],p[15],p[17]],show,1.3);
      disc(c,p[15],2.7,show,ink,.8);
    }
  }

  function body(j){
    const {c,w,h}=canvas.figure;
    c.clearRect(0,0,w,h);
    const u=Math.min((w-16)/315,(h-10)/238);
    if(!(u>0))return;
    const ox=w*.5-85*u,oy=h*.5+104*u,toCanvas=([x,y])=>[ox+x*u,oy+y*u];
    const project=p=>[p[2]/100,-p[1]/100];
    const first=a.body[j].map(project),selected=guard?cut:take;
    const pose=guard&&cut!=='a'?data.guard.body[j].map(project):first.slice();
    const old=[first[13],first[15],first[17]];
    const tone=fit?null:selected==='a'?honey:ice;
    if(!guard&&take!=='a'&&!fit)[15,17,20].forEach((i,k)=>pose[i]=project(b.elbow[j][k]));
    const target=[reference[2]/10,-reference[1]/10];
    c.save();c.lineJoin=c.lineCap='round';
    for(let k=-5;k<=8;k++){
      const x=ox+u*k*50;
      lineTo(c,[[x,0],[x,oy]],'#9cc5d00d');
    }
    for(let k=0;k<=4;k++){
      const y=oy-k*50*u;
      lineTo(c,[[0,y],[w,y]],k?'#9cc5d01a':'#a4c3c454',1,k?[3,5]:[]);
      if(w>410)label(c,k?((k*.5).toFixed(1)+' m'):'0',14,y-4,'#85a5b2','left',10);
    }
    c.translate(ox,oy);c.scale(u,u);
    for(const [f,g] of [[5,7],[6,8]]){
      const opacity=Math.max(.035,.55+pose[g][1]*.035);
      c.beginPath();c.ellipse(pose[f][0]+5,0,24,1.65,0,0,2*Math.PI);
      c.fillStyle=tint('#050f16',opacity);c.fill();
    }
    if(fit){
      const trail=Array.from({length:201},(_,i)=>project(a.body[4*i][23+blade]));
      lineTo(c,trail,'#96e0cc72',1,[2,2]);
    }
    soldier(c,pose,fit?blade:1,tone);
    if(guard){
      lineTo(c,[pose[1],pose[3],pose[5]],'#142e38',2.1);
      lineTo(c,[pose[1],pose[3],pose[5]],tone,1.3);
      disc(c,pose[3],2.7,tone,'#142e38',.8);
      if(cut==='both'){
        lineTo(c,[first[1],first[3],first[5]],honey,1.2,[2.7,2.4]);
        disc(c,first[3],3,'#0e2226',honey,.95);
        disc(c,pose[3],1.7,ice);
      }
    }
    if(!fit&&selected==='both'){
      lineTo(c,old,honey,1.2,[2.7,2.4]);
      disc(c,old[1],3,'#0e2226',honey,.95);
      disc(c,pose[15],1.7,ice);
    }
    c.restore();
    const at=toCanvas(target),steel=toCanvas(pose[23+(fit?blade:1)]);
    lineTo(c,[at,[at[0],oy]],'#f7ecce52',1,[3,5]);
    cross(c,at,7,white);
    label(c,'CUE',at[0]-12,Math.max(14,at[1]-6),white,'right',10);
    if(fit){
      disc(c,steel,4,ice,'#0c2c32',1.2);
      lineTo(c,[at,steel],honey,1.4,[2,4]);
    }
    $('figure').setAttribute('aria-label','Side view at '+ms(time)+'. '+(fit?
      labels[blade]+' tip, '+dist(points[blade].distances[j])+' from the cue.':
      guard?'Elbow and knee of the first and wide guards. Display set to '+(cut==='both'?'overlay':cut.toUpperCase())+'.':
      'First take in amber and eased take in green. View selected in the figure controls.'));
  }
  function scope(j){
    const {c,w,h}=canvas.scope;
    c.clearRect(0,0,w,h);
    const top=plane==='top',dim=top?0:1,sign=top?1:-1;
    const center=[w*.5,h*.5];
    const u=Math.min((w-24)/770,(h-20)/(top?283:271));
    if(!(u>0))return;
    c.save();c.lineJoin=c.lineCap='round';c.beginPath();c.rect(10,0,w-20,h);c.clip();
    if(!fit){
      const xy=v=>[center[0]+u*(v[2]/10-110),center[1]+u*sign*(v[dim]/10-(top?416:1275))];
      const x=a.body[j][15],y=b.elbow[j][0];
      const separate=Math.hypot(...x.map((v,k)=>(v-y[k])/10));
      const qa=xy(x),qb=xy(y);
      for(let i=-4;i<=4;i++){
        const xx=center[0]+i*100*u,yy=center[1]+i*100*u;
        lineTo(c,[[xx,0],[xx,h]],'#ffffff11');
        lineTo(c,[[0,yy],[w,yy]],'#ffffff11');
      }
      for(let k=0;k<2;k++){
        const path=i=>xy(k?b.elbow[i][0]:a.body[i][15]),col=k?ice:honey;
        const trace=[];
        for(let i=0;i<=800;i+=4)trace.push(path(i));
        lineTo(c,trace,tint(col,.62),1.75,k?[]:[4,4]);
        const tail=[];
        for(let i=Math.max(0,j-70);i<=j;i++)tail.push(path(i));
        if(tail.length>1)lineTo(c,tail,col,2.55,k?[]:[4,4]);
      }
      lineTo(c,[qa,qb],white,1);
      disc(c,qa,6.7,'#173038',honey,2);
      disc(c,qb,4.6,ice,'#0d282c',1.4);
      label(c,'100 mm grid',14,h-8,'#a1b9b9','left',10);
      label(c,dist(separate)+' apart in 3D',w-14,h-8,white,'right',11);
      $('scope').setAttribute('aria-label','Elbow paths from '+(top?'above':'the side')+'. '+dist(separate)+' apart in 3D.');
    }else{
      const v=a.body[j][23+blade],proxy=a.body[j][23];
      const rel=(v,d)=>v[d]/10-reference[d];
      const span=Math.max(...[v,proxy].flatMap(p=>[Math.abs(rel(p,dim)),Math.abs(rel(p,2))]));
      const meter=Math.max(130,Math.ceil(span/50)*50+25),s=(h-48)/(2*meter);
      const xy=p=>[center[0]+s*rel(p,2),center[1]+s*sign*rel(p,dim)];
      const pitch=meter<=225?50:meter<600?100:500;
      for(let i=-8;i<=8;i++){
        const x=center[0]+i*pitch*s,y=center[1]+i*pitch*s;
        lineTo(c,[[x,0],[x,h]],i?'#ffffff12':line);
        lineTo(c,[[0,y],[w,y]],i?'#ffffff12':line);
      }
      const point=xy(v),nominal=xy(proxy);
      const trail=[];
      for(let i=0;i<=800;i+=2)trail.push(xy(a.body[i][23+blade]));
      lineTo(c,trail,tint(ice,.33),1.6);
      lineTo(c,[center,point],white,1.35,[2,3]);
      lineTo(c,[nominal,point],honey,1.2);
      disc(c,nominal,4.6,'#142c31',honey,1.7);
      disc(c,point,5,ice,'#123337',1.5);
      cross(c,center,8,white);
      label(c,'+ Cue',15,19,white);
      label(c,'○ Marker',15,36,honey);
      label(c,'● '+labels[blade],15,53,ice);
      label(c,pitch+' mm grid',w-14,h-8,muted,'right',10);
      $('scope').setAttribute('aria-label',labels[blade]+' tip and proxy from '+(top?'above':'the side')+' at '+ms(time));
    }
    c.restore();
  }
  // Overhead sketch. The marker positions come from the action rather
  // than a surface silhouette. Distances come from the triangle tests.
  function overhead(j,row){
    const {c,w,h}=canvas.figure;
    c.clearRect(0,0,w,h);
    const u=Math.min((w-30)/149,(h-42)/111);
    if(!(u>0))return;
    const project=p=>[p[2]/100,p[0]/100];
    const pose=a.body[j].map(project);
    [15,17,20].forEach((id,k)=>pose[id]=project(b.elbow[j][k]));
    const revised=pose.slice();
    [14,15,16,17,19,20].forEach((id,k)=>revised[id]=project(row.pose[k]));
    for(const k of [21,22])revised[k]=shifted(pose[k],0,row.shift/10);
    const p=stock==='b'?pose:revised;
    const ox=w*.5-u*16,oy=h*.5-u*12;
    c.save();c.translate(ox,oy);c.scale(u,u);c.lineCap=c.lineJoin='round';
    for(let x=-120;x<=175;x+=10)lineTo(c,[[x,-85],[x,85]],'#a7cccc12',.2);
    for(let y=-90;y<=90;y+=10)lineTo(c,[[-150,y],[175,y]],'#a7cccc12',.2);
    const anchor=two(p[12],p[13],.5);
    along(c,p[12],p[13],L=>{
      shape(c,[[-5,-3],[2,-10],[L-3,-11],[L+5,-5],[L+5,6],[L-2,10],[2,10],[-5,7]],'#385d84','#0d222a');
      lineTo(c,[[0,2],[L,-6]],'#dbd0ae',3);
      lineTo(c,[[0,-4],[L,5]],'#b9b6a0',2.5);
    });
    function arm(near){
      const ids=near?[13,15,17,20]:[12,14,16,19];
      const [a,b,d,e]=ids.map(k=>p[k]);
      limb(c,a,b,7,5.5,'#346393','#6290b4');
      limb(c,b,d,5.3,3.9,'#4277a6','#79a5be');
      limb(c,two(b,d,.75),d,5,4.4,'#dfaa4e','#f7ca71');
      limb(c,d,e,3.3,3.6,'#c1a083','#edd3ae');
    }
    arm(false);arm(true);
    const hat=two(anchor,p[11],.7);
    c.save();c.translate(...hat);c.rotate(-.06);
    shape(c,[[-12,-15],[15,0],[-12,15],[-9,0]],'#101e25','#e6b969',.65);
    c.beginPath();c.ellipse(-1,0,9,7.4,0,0,2*Math.PI);c.fillStyle='#202d34';c.fill();
    c.strokeStyle='#4c5659';c.lineWidth=.6;c.stroke();c.restore();
    function pathOf(q,color,ghost){
      along(c,q[21],q[22],L=>{
        if(!ghost){
          shape(c,[[0,-2.25],[24,-2],[51,-2.4],[52,-1.4],[L,-.8],[L,.8],[40,1.7],[0,2.25]],'#7c553e','#b99262',.45);
          lineTo(c,[[41,0],[L,0]],'#323b40',1.8);
          for(const k of [31,43,80])lineTo(c,[[k,-1.6],[k,1.6]],'#d6b680',.8);
        }
        lineTo(c,[[0,0],[L,0]],color,ghost ? .55 : .45,ghost?[2,1]:[]);
        lineTo(c,[[0,-2.4],[0,2.4]],color,.75);
      });
      disc(c,q[20],1.2,color,'#142932',.3);
    }
    pathOf(p,stock==='b'?honey:ice,false);
    if(stock==='both')pathOf(pose,honey,true);
    c.restore();
    const bx=ox+pose[21][0]*u,by=oy+pose[21][1]*u;
    const nx=ox+revised[21][0]*u,ny=oy+revised[21][1]*u;
    const offset=row.shift,tx=Math.max(12,Math.min(bx,w-154));
    lineTo(c,[[bx-4,by],[nx-4,ny],[tx+10,h-37],[tx,h-37]],'#d4d4bb',1);
    label(c,dist(offset)+' shift',tx,h-17,white,'left',12);
    label(c,'FORWARD  →',w-15,22,muted,'right',10);
    label(c,'10 cm grid',14,22,muted,'left',10);
    $('figure').setAttribute('aria-label','Overhead drawing. C moves the stock '+dist(offset)+' outward at '+ms(time)+'.');
  }

  function grid(row){
    const {c,w,h}=canvas.scope;
    c.clearRect(0,0,w,h);
    const rows=guard?4:8;
    const left=54,space=14,unit=(w-left-16-space)/26,height=(h-38)/rows;
    c.save();
    const r=Math.min(unit*.32,height*.28,5.6);
    for(let m=0;m<2;m++){
      const x=left+m*(13*unit+space),masks=m?row.fixedMasks:row.masks;
      const names=guard?['A · First','D · Wide']:['B · Eased','C · Clear'];
      label(c,names[m],x+6.5*unit,16,m?ice:honey,'center',11);
      for(let k=0;k<rows;k++){
        const y=24+height*(k+.5);
        const name=guard?'LOD '+(k+1):(k%2?'DME ':'Base ')+(1+(k>>1));
        if(!m)label(c,name,left-6,y+3,muted,'right',10);
        if(guard||k%2===0)lineTo(c,[[x,y-height*.5],[x+13*unit,y-height*.5]],'#3e555a',.9);
        for(let i=0;i<12;i++){
          const pos=x+(i+.5+(i<6?0:1))*unit;
          const hit=masks[2*k+(i<6?0:1)]&(1<<(i%6));
          if(hit)disc(c,[pos,y],r,honey);
          else disc(c,[pos,y],r*.87,'#12282e',m?ice:'#719498',1.1);
        }
      }
    }
    c.restore();
    $('scope').setAttribute('aria-label',guard?
      row.n+' of 48 combinations touching in A. None touching in D.':
      row.n+' of 96 combinations touching in B. None touching in C.');
  }

  function chart(){
    const {c,w,h}=canvas.chart;
    c.clearRect(0,0,w,h);
    const now=w*time/duration,target=w*(coat?250:730)/duration;
    c.save();c.lineJoin='round';
    const lines=guard?[data.guard.series.map(r=>r.n),data.guard.series.map(()=>0)]:
      coat?[early.map(r=>r.b),early.map(r=>r.c)]:
      fit?[points[0].distances,points[blade].distances]:[a.grip,b.grip];
    const max=guard?48:coat?15:fit?Math.max(...lines[0],...lines[1]):12;
    for(let i=0;i<=8;i++){
      const x=w*i/8;
      lineTo(c,[[x,5],[x,h-12]],'#dfe5df');
    }
    lines.forEach((v,k)=>{
      const path=v.map((d,i)=>[i*w/(v.length-1),h-12-d/max*(h-20)]);
      const color=k?'#087a70':'#aa5728';
      lineTo(c,path,color,k?1.8:1.6,k?[]:[3,2]);
      disc(c,path[time/2.5],3,color);
    });
    lineTo(c,[[target,5],[target,h-10]],'#788e90',1.2,[3,2]);
    lineTo(c,[[now,4],[now,h-6]],'#17383c',1.4);
    c.restore();
  }

  function frame(t){
    time=Math.min(duration,Math.max(0,Math.round(t/2.5)*2.5));
    const j=time/2.5;
    $('scrub').value=String(time);
    $('scrub').setAttribute('aria-valuetext',ms(time));
    text('time',ms(time));
    $('prev').disabled=time===0;$('next').disabled=time===duration;
    for(const btn of all('[data-t]'))btn.classList.toggle('here',+btn.dataset.t===time);
    for(const btn of all('[data-moment]'))btn.classList.toggle('here',+btn.dataset.moment===time);
    if(guard){
      const row=data.guard.series[j];
      body(j);grid(row);chart();
      text('touchA',String(row.n));
      text('guardHint','C touches '+row.c+' of 48. In D the smallest gap is '+(row.d>=15?'at least 15':row.d.toFixed(2))+' mm.');
      return;
    }
    if(coat){
      const row=early[j];
      overhead(j,row);grid(row);chart();
      for(const [key,d] of [['coatB',row.b],['coatC',row.c]])text(key,d>=15?'≥15':d.toFixed(2));
      text('coatHint','In B, '+row.n+' of 96 pairs touch. In C, all 96 are clear. Filled dots show contact.');
      return;
    }
    const item=points[blade];
    if(!fit){
      text('gripA',a.grip[j].toFixed(2));text('gripB',b.grip[j].toFixed(2));
      text('hint',time%50===0?'Stored pose. Both hands meet the same targets on the stock.':
        time===730?'Both takes use the same two poses around the impact cue.':
        Math.abs(a.grip[j]-b.grip[j])<.01?'The right palm follows nearly identical paths here.':
        'Between poses, '+(b.grip[j]<a.grip[j]?'B':'A')+' keeps the palm closer to the stock by '+dist(Math.abs(a.grip[j]-b.grip[j]))+'.');
    }else{
      text('distance',item.distances[j].toFixed(1));
      text('bladeNote',labels[blade]+' is '+dist(item.error)+' from the cue at 0.730 s. Closest sample at '+ms(item.closest.ms)+' ('+dist(item.closest.value)+').');
    }
    body(j);scope(j);chart();
  }
  function resize(){
    ['figure','scope','chart'].forEach(size);
    frame(time);
  }
  function display(){
    for(const id of ['armRead','armDetail','view'])$(id).hidden=fit||coat||guard;
    for(const id of ['coatRead','coatDetail','coatView','coatJumps'])$(id).hidden=!coat;
    for(const id of ['guardRead','guardDetail','guardView','guardJumps'])$(id).hidden=!guard;
    for(const id of ['plane','motionJumps'])$(id).hidden=coat||guard;
    $('matrixLabel').hidden=!coat&&!guard;
    text('matrixLabel',guard?'48 pairs per take':'96 pairs per take');
    for(const id of ['fitRead','fitDetail','types'])$(id).hidden=!fit;
    const flag=(el,test)=>el.setAttribute('aria-pressed',String(test));
    flag($('armTab'),!fit&&!coat&&!guard);flag($('fitTab'),fit);
    flag($('coatTab'),coat);flag($('guardTab'),guard);
    duration=coat?500:2000;
    $('scrub').max=duration;
    const axis=coat?['0 ms','125','250','375','500 ms']:['0 s','0.5','1.0','1.5','2.0 s'];
    all('.axis span').forEach((node,i)=>node.textContent=axis[i]);
    for(const btn of all('[data-stock]'))flag(btn,btn.dataset.stock===stock);
    for(const btn of all('[data-guard]'))flag(btn,btn.dataset.guard===cut);
    for(const btn of all('[data-take]'))flag(btn,btn.dataset.take===take);
    for(const btn of all('[data-plane]'))flag(btn,btn.dataset.plane===plane);
    for(const btn of all('[data-blade]'))flag(btn,+btn.dataset.blade===blade);
    text('sceneTitle','Right side · '+(fit?labels[blade]:take==='a'?'First take':take==='b'?'Eased take':'Overlay'));
    text('focusTitle',fit?'Point and cue':'Elbow path');
    text('sceneFoot',fit?'Path of the '+labels[blade].toLowerCase()+' bayonet':'20 poses per second');
    text('intro',fit?'Three fittings share one thrust. Compare the point with the stored impact position.':
      'Watch the right elbow on the way back. The blade follows the same path in both takes.');
    $('legend').dataset.label=fit?'Point to cue':'Palm drift';
    $('legend').firstElementChild.textContent=fit?'Marker':'A · First';
    $('legend').lastElementChild.textContent=fit?labels[blade]:'B · Eased';
    $('chart').setAttribute('aria-label',fit?'3D distance to the cue over two seconds':'Estimated right palm drift over two seconds');
    if(coat){
      text('sceneTitle','From above');
      text('focusTitle','Coat contact');
      text('sceneFoot','First half second');
      text('intro','In the model the stock clips the coat on the way back. C moves it outward before the thrust.');
      $('legend').dataset.label='Coat gap';
      $('legend').firstElementChild.textContent='B · Eased';
      $('legend').lastElementChild.textContent='C · Clear';
      $('chart').setAttribute('aria-label','Smallest coat gap during the first 500 milliseconds, capped at 15 mm');
    }
    if(guard){
      text('sceneTitle','Right side');
      text('focusTitle','Grenadier coat');
      text('sceneFoot','Right elbow and left knee');
      text('intro','The grenadier coat needs more room at the hip. Watch the elbow and knee as D settles into guard.');
      $('legend').dataset.label='Pairs touching';
      $('legend').firstElementChild.textContent='A · First';
      $('legend').lastElementChild.textContent='D · Wide';
      $('chart').setAttribute('aria-label','Number of grenadier coat and musket pairs touching over two seconds. None in D.');
    }
    text('closest','Nearest pose');
    resize();
  }
  function stop(){
    cancelAnimationFrame(handle);handle=0;
    text('play','Play');
  }
  function toggle(){
    if(handle){stop();return;}
    const start=performance.now(),origin=time===duration?0:time,speed=+$('speed').value;
    text('play','Pause');
    function tick(now){
      const t=origin+Math.max(0,now-start)*speed;
      frame(t);
      if(t>=duration)stop();else handle=requestAnimationFrame(tick);
    }
    handle=requestAnimationFrame(tick);
  }
  function seek(t){stop();frame(t);}
  function study(){
    stop();fit=location.hash==='#fit';coat=location.hash==='#coat';guard=location.hash==='#guard';
    time=guard?0:coat?250:fit?730:975;
    display();
  }
  for(const id of ['arm','fit','coat','guard']){
    const hash='#'+id;
    $(id+'Tab').onclick=()=>{if(location.hash===hash)study();else location.hash=id;};
  }
  window.addEventListener('hashchange',()=>{if(['#fit','#arm','#coat','#guard',''].includes(location.hash))study();});
  $('play').onclick=toggle;
  $('prev').onclick=()=>seek(time-50);
  $('next').onclick=()=>seek(time+50);
  $('closest').onclick=()=>seek(points[blade].closest.ms);
  $('scrub').oninput=()=>seek(+$('scrub').value);
  $('scrub').onpointerdown=stop;
  $('chart').onclick=ev=>seek(ev.offsetX/canvas.chart.cssW*duration);
  $('speed').onchange=()=>{if(handle){stop();toggle();}};
  $('about').onclick=()=>{$('method').open=true;stop();};
  all('[data-t]').forEach(el=>el.onclick=()=>seek(+el.dataset.t));
  all('[data-moment]').forEach(el=>el.onclick=()=>seek(+el.dataset.moment));
  all('[data-guard]').forEach(el=>el.onclick=()=>{cut=el.dataset.guard;display();});
  all('[data-take]').forEach(el=>el.onclick=()=>{take=el.dataset.take;display();});
  all('[data-stock]').forEach(el=>el.onclick=()=>{stock=el.dataset.stock;display();});
  all('[data-blade]').forEach(el=>el.onclick=()=>{blade=+el.dataset.blade;display();});
  all('[data-plane]').forEach(el=>el.onclick=()=>{plane=el.dataset.plane;display();});
  document.addEventListener('keydown',e=>{
    if(e.target.matches('input,button,summary,select,a')||e.altKey||e.metaKey||e.ctrlKey)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();seek(time+(e.key==='ArrowLeft'?-50:50));
    }else if(e.key===' '){e.preventDefault();toggle();}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  window.addEventListener('pagehide',stop);
  function results(){
    if(data.studio){
      for(const [id,title,path] of [['stageLink','Watch in 3D','guard.html'],
        ['dressLink','Compare the two coats in 3D','guard.html?view=coat&dress=compare']]){
        const link=document.createElement('a');
        link.textContent=title;link.href=path;
        $(id).hidden=false;$(id).append(link);
        if(id==='dressLink')$(id).append('.');
      }
    }
    text('minCoat',Math.min(...data.coat.series.map(r=>r.c)).toFixed(2)+' mm');
    for(const [id,v] of [['A',a],['B',b]]){
      text('angle'+id,v.summary.rotation.value.toFixed(1)+'°');
      text('slip'+id,v.summary.grip.value.toFixed(2)+' mm');
    }
    const e=data.gear;
    text('equipment','The Swedish line row names plug_bayonet. '+e.sameTag+' of '+e.land+
      ' land rows share its four controller and equipment fields. Three research effects enable plug, ring and socket. The musket fragment has a single rifle_bayonet command. The DME item table declares '+
      e.counts[2].declared+' entries and contains '+e.counts[2].strings+' strings. The two stock files each declare '+
      e.counts[0].declared+' and contain '+e.counts[0].strings+'. These records cannot identify the blade displayed in a particular battle.');
    text('exhibit',data.showcase?'Local Uppland exhibition checked. Six musket cards and four grenadier cards share those four fields. Two pike cards differ. The exhibition uses the A motion at a shared path that can also serve pitchforks. The four line test packs cover only the regular Swedish row. A separate offline build can route the ten Uppland cards to a private attack in A or D. It keeps the original outfits and both pike centres.':
      'This checkout has no exhibition manifest. The comparison covers the installed Swedish line and grenadier source rows.');
    $('files').append('Private files · Choose only one for a separately scheduled comparison. ');
    for(const f of data.receipts){
      const code=document.createElement('code');
      code.textContent=f.name+' · '+f.sha256.slice(0,12);
      $('files').append(document.createElement('br'),code);
    }
  }
  function fits(){
    const row=data.fits.find(v=>v.key===$('aim').value);
    const bars=$('bars');bars.replaceChildren();
    row.residuals.forEach((v,i)=>{
      const name=document.createElement('span'),bar=document.createElement('div');
      name.textContent=labels[1+i];bar.className='bar';
      const mark=document.createElement('i'),fill=document.createElement('span'),num=document.createElement('b');
      fill.style.width=(v/1.5)+'%';mark.style.left=(points[1+i].error/1.5)+'%';
      num.textContent=dist(v);
      bar.append(fill,mark);bars.append(name,bar,num);
    });
    const msg={
      current:['The drawing used a marker','At the cue the marker is '+dist(points[0].error)+' away. The plug tip sits '+dist(points[1].proxy)+' from that marker on the stock. Each fitting has its own offset in three dimensions.'],
      relative:['A small improvement for all three','This move reduces the largest fraction of error remaining. Plug and ring set the limit. Each gets about 3% closer to the cue. Socket improves by about 7%.'],
      absolute:['A trade between plug and socket','A single translation can limit the worst distance to '+dist(row.residuals[0])+'. That brings socket closer but pushes the plug away. These are the two extremes of the same rigid assembly.'],
      plug:['Only the plug lands on the cue','Solving the arms for the shorter blade leaves the socket '+dist(row.residuals[2])+' away. There is no verified way to switch attacks automatically by fitting.'],
      ring:['Turning the shaft for the ring','A straight shift brought the shaft within '+dist(row.pure)+' of the torso axis. Turning by a quarter degree lets the arms meet the original clearance requirement.'],
      socket:['Making room for the socket','A straight shift left '+dist(row.pure)+' to the torso axis. With a quarter-degree turn, the socket reaches the cue while the plug is '+dist(row.residuals[0])+' away.']
    };
    text('choice',msg[row.key][0]);text('cost',msg[row.key][1]);
    text('shaftRoom','Closest shaft to torso axis in this fit is '+dist(row.room)+'. The solver requires over 150 mm. This is a geometric check.');
  }
  $('aim').onchange=fits;
  results();fits();study();
  window.addEventListener('resize',resize);
  if(typeof ResizeObserver!=='undefined'){
    const observer=new ResizeObserver(entries=>{
      if(entries.some(e=>Math.abs(canvas[e.target.id].cssW-e.contentRect.width)>.1||
        Math.abs(canvas[e.target.id].cssH-e.contentRect.height)>.1))resize();
    });
    for(const id of Object.keys(canvas))observer.observe($(id));
  }
})();
