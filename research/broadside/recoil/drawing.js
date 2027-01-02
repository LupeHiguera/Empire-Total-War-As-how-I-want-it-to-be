'use strict';
// Draft the two measured sections without applying a perspective camera.
// All symbols and wheel details are drawn here. No texture or mesh viewer.
const Drawing=(()=>{
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const ink='#173940',wood='#7d512a',green='#17645e',hot='#a53a1b';
  function pen(canvas){
    const w=canvas.clientWidth,h=canvas.clientHeight,scale=clamp(devicePixelRatio||1,1,2);
    const W=Math.round(w*scale),H=Math.round(h*scale);
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
    const c=canvas.getContext('2d');
    c.setTransform(W/w,0,0,H/h,0,0);
    c.clearRect(0,0,w,h);
    c.lineJoin='round';c.lineCap='round';
    const font=clamp(w/69,11,17);
    function label(x,y,text,color=ink,align='left',size=font,weight=600){
      c.font=weight+' '+size+'px "Segoe UI",sans-serif';
      c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;c.fillText(text,x,y);
    }
    function line(x,y,u,v,color,width=1,dash=[]){
      c.beginPath();c.setLineDash(dash);c.lineWidth=width;c.strokeStyle=color;
      c.moveTo(x,y);c.lineTo(u,v);c.stroke();c.setLineDash([]);
    }
    function ring(x,y,r,fill,stroke,width=1){
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);
      if(fill){c.fillStyle=fill;c.fill();}
      if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
    }
    return {c,w,h,font,line,ring,label};
  }
  function section(canvas,r,v){
    const {c,w,h,font,line,ring,label}=pen(canvas);
    const {frame:i,plan,level,tick,scene,point,ghost,reference,parts,model:m}=v;
    const offset=tick/r.tickCount,s=m.samples[i],tipX=s[0]+offset;
    const u=w/5.24,mid=h*.48,small=w<495;
    const X=x=>(x+2.49)*u,Y=(y,z)=>mid+u*(plan?z:m.height-y);
    const X0=X(0),top=mid-.92*u,bottom=mid+.92*u;
    const points=v.cut?.points||(plan?scene.plan:scene.side);
    const thick=clamp(u/60,1.85,4.6);
    const f=clamp(font,10.5,16);
    // Scale and section lines. The gun and the cut share one scale.
    for(let i=-9;i<=10;i++){
      const x=X(i/4);
      line(x,top,x,bottom,i%4===0?'#c7c6af':'#e4dfce',i%4===0?1:.7);
    }
    for(let i=-3;i<=3;i++)line(X(-2.45),mid+i*u/4,X(2.65),mid+i*u/4,'#e3dece',.8);
    line(X(-2.43),mid,X(2.65),mid,'#899992',1,[4,6]);
    const tickY=h-f*.8;
    for(let j=-2;j<=2;j++){
      const x=X(j);
      line(x,tickY-f*1.17,x,tickY-f*.8,ink,1);
      label(x,tickY,j===0?'0':j>0?'+'+j:'−'+(-j),'#486268','center',f);
    }
    line(X0,top,X0,bottom,'#52787c',1,[3,4]);
    function cut(width,color,segments=points){
      c.beginPath();
      for(let k=0;k<segments.length;k+=4){
        c.moveTo(X(segments[k]/1e4),mid+(plan?1:-1)*u*segments[k+1]/1e4);
        c.lineTo(X(segments[k+2]/1e4),mid+(plan?1:-1)*u*segments[k+3]/1e4);
      }
      c.lineWidth=width;c.strokeStyle=color;c.stroke();
    }
    if(v.cut?.original){
      c.setLineDash([4,4]);cut(thick*.78,'#a84b27bb',v.cut.original);c.setLineDash([]);
    }
    cut(thick*2.45,'#d6b7838a');cut(thick,wood);
    if(reference){
      line(X0,mid,X(r.length),mid,'#246d76',1.8,[8,5]);
      line(X(r.length),mid-u*.035,X(r.length),mid+u*.035,'#246d76',2);
    }
    // Coarse spans of the actual metal or chassis at 29 axial cuts.
    function trace(q,x){
      const n=(q.length-2)/4,lo=q[0]/1e5+x,hi=q[1]/1e5+x;
      const path=new Path2D();
      for(let edge=0;edge<2;edge++)for(let j=0;j<n;j++){
        const k=edge?n-1-j:j,idx=2+4*k+edge;
        const a=X(lo+(hi-lo)*k/(n-1)),b=Y(q[idx]/1e5,q[idx+2]/1e5);
        if(edge===0&&j===0)path.moveTo(a,b);else path.lineTo(a,b);
      }
      path.closePath();
      return {path,lo:X(lo),hi:X(hi)};
    }
    function silhouette(t,colors,y1,y2,bands){
      const g=c.createLinearGradient(0,y1,0,y2);
      colors.forEach((color,j)=>g.addColorStop(j/(colors.length-1),color));
      c.fillStyle=g;c.fill(t.path);
      c.save();c.clip(t.path);
      if(bands)for(const k of [.102,.14,.39,.55,.78,.915,.952]){
        const x=t.lo+(t.hi-t.lo)*k;
        line(x,0,x,h,'#082c39a1',Math.max(1.5,u*.022));
        line(x+u*.015,0,x+u*.015,h,'#f9e2a4a1',Math.max(1,u*.008));
      }
      else for(let j=0;j<10;j++){
        const y=mid+u*(plan?-.34+j*.079:.075+j*.06);
        line(t.lo,y,t.hi,y,'#5638164d',1);
      }
      c.restore();
      c.strokeStyle=bands?'#0c303a':wood;c.lineWidth=1.25;c.stroke(t.path);
    }
    const car=r.carriage.view,a=car.centres[i],truck=trace(car.body[level][car.at[i]],a[0]+offset);
    if(ghost&&i!==0){
      const initial=trace(m.contours[level][r.groupByFrame[0]],m.samples[0][3]+offset);
      c.setLineDash([6,4]);c.fillStyle='#6e969b25';c.strokeStyle='#60848c';c.lineWidth=1.5;
      c.fill(initial.path);c.stroke(initial.path);c.setLineDash([]);
    }
    if(v.truck){
      silhouette(truck,['#dfba76','#c48441','#77442d'],mid-u*(plan ? .37:.1),mid+u*(plan ? .37:.65),false);
      if(parts[0]){c.strokeStyle=hot;c.lineWidth=thick;c.stroke(truck.path);}
      for(const [j,k] of [1,4].entries()){
        const [rad,width]=car.radii[level][j];
        const x=X(a[k]+offset),y=Y(a[k+1],0),d=rad*u;
        const edge=parts[j+1]?hot:wood;
        if(plan){
          line(x,mid-width*u,x,mid+width*u,edge,thick);
          for(const sign of [-1,1]){
            const z=mid+sign*(width-.07)*u;
            c.fillStyle='#ba7c40';c.strokeStyle=edge;c.lineWidth=1.2;
            c.fillRect(x-d,z-.06*u,2*d,.12*u);c.strokeRect(x-d,z-.06*u,2*d,.12*u);
          }
        }else{
          ring(x,y,d,'#c18c51',edge,parts[j+1]?thick:1.6);
          ring(x,y,d*.82,'#d6ab6a','#704528');
          for(let n=0;n<3;n++){
            const theta=n*Math.PI/3+a[k+2];
            const dx=Math.sin(theta)*d*.78,dy=Math.cos(theta)*d*.78;
            line(x-dx,y+dy,x+dx,y-dy,'#9d6333',1.1);
          }
          ring(x,y,d*.3,ink,'#f3cd87',1.1);
        }
      }
    }
    const metal=trace(m.contours[level][r.groupByFrame[i]],s[3]+offset);
    silhouette(metal,['#143941','#60929a','#27515a','#123440'],mid-u*.17,mid+u*.17,true);
    if(!plan)ring(X(s[3]+offset),Y(s[4],0),Math.max(1.6,u*.052),'#28434a','#bc9b62',1.5);
    const x=X(tipX),y=Y(s[1],s[2]);
    if(reference&&scene.first!==null){
      const d=X(scene.first);
      ring(d,mid,4,'#fff3c0','#a03f25',1.6);
      line(d,mid-5,d,mid-u*.27,hot,1);
      label(d,mid-u*.27-f*.85,small?'Line':('Line '+scene.first.toFixed(3)),hot,'center',f);
    }
    ring(x,y,small?2.8:4.2,'#fcffed',green,2);
    const lx=clamp(x+u*.17,w*.2,w*.81),ly=mid+u*(plan ? .64:.53);
    line(x,y+6,lx,ly-9,green,1.1);
    label(lx,ly,small?'Tip':'Tip '+signed(tipX),green,'center',f,700);
    if(point){
      const px=X(point[0]),py=Y(point[1],point[2]),tag=point[0]-s[3]-offset<0?'Breech':'Forward';
      const ax=clamp(px+(px<w*.5?u*.4:-u*.4),w*.2,w*.8),ay=mid-u*.65;
      line(px,py,ax,ay+f*.55,hot,1.6);
      ring(px,py,small?7:10,'#ffcd515e',hot,1.7);
      ring(px,py,small?3:4,'#ffbf43',hot,1.7);
      const txt=small?tag:tag+' '+signed(point[0]);
      c.font='700 '+f+'px "Segoe UI",sans-serif';
      const tw=c.measureText(txt).width+f;
      c.fillStyle=hot;c.fillRect(ax-tw/2,ay-f*.85,tw,f*1.7);
      label(ax,ay,txt,'#fffbee','center',f,700);
    }
    label(11,f*1.22,'← INBOARD','#655232','left',f*.93,700);
    label(w-11,f*1.22,'OUTBOARD →','#655232','right',f*.93,700);
  }
  function signed(x){return (x<-.0005?'−':x>.0005?'+':'')+Math.abs(x).toFixed(3);}
  function axes(w,h){
    const x=w<500?42:56,top=31,bottom=h-32;
    const available=w-x-25;
    const l=available*(w<500 ? .31:.26);
    return {top,bottom,panels:[{x,w:l,n:21,base:0},{x:x+l+16,w:available-l,n:107,base:21}]};
  }
  function plot(canvas,v){
    const {c,w,h,font,line,ring,label}=pen(canvas);
    const {top,bottom,panels}=axes(w,h),y=t=>bottom-(bottom-top)*t/1000;
    const px=y(v.tick);
    for(const [i,p] of panels.entries()){
      const {x,w:span,n,base}=p,dx=span/n;
      const end=i===0?'1.00 s':'5.30 s';
      label(x,14,i===0?'FIRE':'RETURN',ink,'left',font*.93,700);
      if(span>135)label(x+span,14,n+' poses','#547272','right',font*.91);
      c.fillStyle='#e5ede5';c.fillRect(x,top,span,bottom-top);
      for(let j=0;j<n;j++){
        const ranges=v.rows[j+base];
        for(let k=0;k<ranges.length;k+=2){
          const a=y(ranges[k+1]),b=y(ranges[k]);
          c.fillStyle='#b24e28';c.fillRect(x+j*dx,a,dx+.22,Math.max(.7,b-a));
        }
      }
      for(const t of [0,250,500,750,1000]){
        const yy=y(t);
        if(!i&&t%500===0)label(x-7,yy,t?'+'+(t/1000).toFixed(1):'0','#465c58','right',font);
        line(x,yy,x+span,yy,'#194b4c43',1,[2,4]);
      }
      if(span>105)label(x,h-14,'0 s','#465c58','left',font);
      label(x+span,h-14,end,'#465c58','right',font);
      line(x,px,x+span,px,ink,1.5);
      if(v.frame>=base&&v.frame<base+n){
        const marker=x+(v.frame-base+.5)*dx;
        line(marker,top-3,marker,bottom+3,ink,1.25);
        ring(marker,px,5,v.point?'#ffc45f':'#fcf9da',ink,2);
      }
    }
  }
  function select(canvas,event){
    const box=canvas.getBoundingClientRect(),px=event.clientX-box.left,py=event.clientY-box.top;
    const {top,bottom,panels}=axes(canvas.clientWidth,canvas.clientHeight);
    if(py<top-7||py>bottom+7)return null;
    for(const {x,w,n,base} of panels)if(px>=x&&px<=x+w){
      const frame=base+clamp(Math.floor((px-x)*n/w),0,n-1);
      return {frame,tick:clamp(Math.round(1000*(bottom-py)/(bottom-top)),0,1000)};
    }
    return null;
  }
  function axle(canvas,view){
    const {c,w,h,font,line,label}=pen(canvas);
    const {planks,pair}=view,u=w/1.2;
    const X=x=>w/2+x*u,Y=y=>h*.66-y*u;
    const deck=new Path2D();
    deck.moveTo(X(planks[0][0]),h);
    for(const [x,y] of planks)deck.lineTo(X(x),Y(y));
    deck.lineTo(X(planks.at(-1)[0]),h);deck.closePath();
    for(let i=-5;i<=5;i++)line(X(i/10),0,X(i/10),h,i?'#e6e0cf':'#c7caba',1,i?[]:[4,3]);
    for(let i=-1;i<=3;i++)line(X(-.56),Y(i/10),X(.56),Y(i/10),i?'#e6e0cf':'#9daea4',1,i?[]:[4,3]);
    c.fillStyle='#d7b27a';c.fill(deck);c.save();c.clip(deck);
    for(let t=-h;t<w;t+=10)line(t,h,t+h,0,'#be934d',.82);
    c.restore();
    const wheels=pair.map(({profile,gap})=>{
      const path=new Path2D(),x=[],y=[];
      for(const [a,b] of profile){
        if(!x.length)path.moveTo(X(a),Y(b));else path.lineTo(X(a),Y(b));
        x.push(X(a));y.push(Y(b));
      }
      path.closePath();
      const left=Math.min(...x),right=Math.max(...x);
      return {path,gap,left,right,cx:(left+right)/2,cy:(Math.min(...y)+Math.max(...y))/2};
    });
    const [a,b]=wheels;
    // The axle is a guide between projected centres. Only the rims and
    // the plank edge carry measured heights.
    line(a.cx,a.cy,b.cx,b.cy,'#16333c',u*.044);
    line(a.cx,a.cy-u*.007,b.cx,b.cy-u*.007,'#537a7c',u*.018);
    for(const {path,left,right,gap} of wheels){
      const g=c.createLinearGradient(left,0,right,0);
      const below=gap< -1e-7;
      g.addColorStop(0,'#875032');g.addColorStop(.5,'#ddaa65');g.addColorStop(1,'#895435');
      c.fillStyle=g;c.fill(path);
      if(below){
        c.save();c.clip(deck);c.fillStyle='#d9491b';c.fill(path);c.restore();
      }
      c.strokeStyle=below?hot:wood;c.lineWidth=below?2:1.35;c.stroke(path);
    }
    for(let j=1;j<planks.length;j++){
      const [x,y]=planks[j-1],[p,q]=planks[j];
      line(X(x),Y(y),X(p),Y(q),wood,2.2);
    }
    const low=pair.filter(p=>p.gap< -1e-7).length;
    const high=pair.filter(p=>p.gap>.001).length;
    const state=low?(low===2?'Both below':'One below'):
      high===2?'Both above':high===1?'One above 0.001':'Within 0.001';
    label(w/2,h*.135,state,low?hot:high?ink:green,'center',clamp(w*.036,11,18),650);
    label(w*.055,h*.095,'STERN',wood,'left',font*.9,700);
    label(w*.945,h*.095,'BOW',wood,'right',font*.9,700);
  }
  return {section,plot,select,signed,axle};
})();
