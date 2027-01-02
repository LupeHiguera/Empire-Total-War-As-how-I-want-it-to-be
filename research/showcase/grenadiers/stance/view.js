'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const input=$('test');
 const {report:{poses,angles,items},images}=JSON.parse(input.textContent);
 input.remove();
 const cards=new Map(items.map((r,i)=>[[r.name,r.frame,r.level,r.coat,r.angle].join('/'),i]));
 const cells=60000;
 const colors=['#0b2333','#4e86b7','#edbd67','#fc5f55'];
 const pixels=colors.map(v=>[1,3,5].map(k=>parseInt(v.slice(k,k+2),16)));
 const mark=(el,k)=>el.setAttribute('aria-pressed',String(k));
 const cm=value=>value?String(value):'0';
 const area=value=>cm(value)+' cm²';
 const angleText=angle=>({0:'Front',180:'Back'})[angle]||((angle>0?'+':'−')+Math.abs(angle)+'°');
 const move=$('move'),frame=$('frame');
 const button=(el,text,go)=>{
  const b=document.createElement('button');b.type='button';b.textContent=text;
  b.onclick=go;el.append(b);return b;
 };
 let level=1,angle=-90;
 const levels=[1,2,3,4].map(n=>button($('levels'),n===1?'1 · Near':n===4?'4 · Far':String(n),()=>{level=n;show();}));
 const views=angles.map(a=>button($('angle'),angleText(a),()=>{angle=a;show();}));
 const rows=angles.map(a=>{
  const row=button($('rows'),'',()=>{angle=a;show();});
  const label=document.createElement('strong');label.textContent=angleText(a);row.append(label);
  const parts=[1,2].map(()=>{
   const outer=document.createElement('i'),bar=document.createElement('b'),figure=document.createElement('span');
   outer.className='bar';outer.append(bar);row.append(outer,figure);
   return {bar,figure};
  });
  return {row,parts};
 });
 function draw(canvas,idx){
  const bytes=atob(images[idx]);
  const g=canvas.getContext('2d');
  const layer=new ImageData(300,200);
  let pos=0,red=0;
  for(let j=0;j<bytes.length;j++){
   const b=bytes.charCodeAt(j),size=(b&63)+1,key=b>>6;
   if(key===3)red+=size;
   const [r,v,t]=pixels[key];
   for(let i=0;i<size;i++){
    layer.data[pos++]=r;layer.data[pos++]=v;layer.data[pos++]=t;layer.data[pos++]=255;
   }
  }
  if(pos!==4*cells||red!==items[idx].red*4)throw Error('Unexpected diagram values');
  const small=document.createElement('canvas');small.width=300;small.height=200;
  small.getContext('2d').putImageData(layer,0,0);
  g.imageSmoothingEnabled=false;g.drawImage(small,0,0,600,400);
  g.strokeStyle='#dceaf7';g.lineWidth=2;
  g.beginPath();g.moveTo(24,372);g.lineTo(64,372);
  for(const x of [24,64]){g.moveTo(x,367);g.lineTo(x,377);}
  g.stroke();g.font='600 15px Segoe UI, sans-serif';g.fillStyle='#edf5fd';g.fillText('10 cm',19,358);
  const t=items[idx];
  canvas.setAttribute('aria-label','Cut '+t.coat+' at '+angleText(angle)+'. Marked area '+area(t.red)+'.');
 }
 function show(){
  const lookup=(a,n)=>cards.get([move.value,frame.value,level,n,a].join('/'));
  const totals=[0,0];
  const high=Math.max(1,...angles.flatMap(a=>[1,2].map(n=>items[lookup(a,n)].red)));
  for(const [j,a] of angles.entries()){
   mark(views[j],a===angle);
   const {row,parts}=rows[j];mark(row,a===angle);
   for(const [i,{bar,figure}] of parts.entries()){
    const v=items[lookup(a,i+1)].red;
    bar.style.width=v/high*100+'%';
    figure.textContent=cm(v);
    totals[i]+=v;
   }
   row.setAttribute('aria-label',angleText(a)+', cut 1 '+area(items[lookup(a,1)].red)+', cut 2 '+area(items[lookup(a,2)].red));
  }
  for(const [i,b] of levels.entries())mark(b,i+1===level);
  for(const [i,[id,value,note]] of [['first','one','a'],['second','two','b']].entries()){
   const idx=lookup(angle,i+1),r=items[idx];
   draw($(id),idx);
   $(value).textContent=area(r.red);
   $(note).textContent='Gap check · '+(r.far===r.thin?area(r.far):cm(r.far)+'–'+area(r.thin))+
    (r.fine===null?'':' · Finer grid '+area(r.fine));
  }
  $('reading').textContent='Detail '+level+' · '+(Number(frame.value)*.05).toFixed(2)+' s · '+angleText(angle);
  const means=totals.map(v=>v/angles.length);
  $('numbers').textContent='Mean across eight views at this pose · 1 reaches '+means[0].toFixed(1)+' cm² and 2 reaches '+
    means[1].toFixed(1)+' cm². The values depend on the camera. They do not measure the actual area of cloth.';
  document.documentElement.dataset.view=[move.value,frame.value,level,angle].join('/');
 }
 function load(){
  const {times}=poses.find(r=>r.name===move.value);
  frame.replaceChildren();
  for(const [j,f] of times.entries()){
   const word=['First','Quarter','Middle','Three quarters','Last'][j];
   frame.add(new Option(word+' · '+(f*.05).toFixed(2)+' s',String(f)));
  }
  frame.selectedIndex=2;
  show();
 }
 for(const p of poses)move.add(new Option(p.title,p.name));
 move.value='kneel_fire_mid';
 move.onchange=load;frame.onchange=show;
 load();
 document.documentElement.dataset.ready='yes';
})();
