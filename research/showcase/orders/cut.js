'use strict';
function initPlate({$,put,choices,node,photos}){
  if(!photos)return;
  const box=$('lengths');
  const labels={
    full:'A and B use the same head and stance. Compare the two cuts at full length.',
    dress:'Compare the short gold tabs with B’s yellow breast panels.',
    collar:'B paints the appearance of a fold over the same collar shape.',
    hem:'The lower edges within each pair stay the same. The opening differs between 1 and 2.'
  };
  const panels=[];
  for(const coat of [1,2])for(const look of ['a','b']){
    const fig=node('figure'),wrap=node('div',undefined,'outfit');
    const caption=node('figcaption');
    caption.append(node('b',look.toUpperCase()),(look==='a'?'Kit':'Study')+' · Coat '+coat);
    fig.append(wrap,caption);
    box.append(fig);
    panels.push({wrap,coat,look});
  }
  function show(key){
    box.dataset.look=key;
    const view=key==='hem'?'full':key;
    for(const {wrap,coat,look} of panels){
      const src='../../showcase/grenadiers/coat'+coat+'-'+view+'-'+look+'.webp';
      if(wrap.firstElementChild?.getAttribute('src')===src)continue;
      const img=node('img');
      img.alt=(coat===1?'Straight':'Turned')+' skirt, '+(look==='a'?'dark collar and short tabs':'yellow collar and chest facings');
      img.addEventListener('error',()=>{
        if(img.parentElement!==wrap)return;
        wrap.replaceChildren(node('p','Private portrait unavailable'));
      },{once:true});
      img.src=src;wrap.replaceChildren(img);
    }
    put('plateNote',labels[key]);
  }
  for(const a of document.querySelectorAll('.toPlate'))a.hidden=false;
  choices('scale',[['full','Full length'],['dress','Chest'],['collar','Collar'],['hem','Skirts']],'full',show);
  return ()=>{if(!box.dataset.look)show('full');};
}
function initCut({$,put,choices,mark,facts,node,measurements,photos}){
  const {precision,results,records,validation}=measurements;
  const plot=$('skirts'),slider=$('sweep');
  const paint={b:'#426d9e',w:'#e6ad53',n:'#a1a4a5'};
  const index=()=>Number(slider.value);
  const angle=i=>360*(i+.5)/precision-180;
  const percent=v=>v.toFixed(1)+'%';
  const degrees=v=>(v<0?'−':'')+Math.abs(v).toFixed(2)+'°';
  let level=1;
  const rows=()=>records.filter(r=>r.level===level);
  function diagramOnly(){
    $('treatments').hidden=true;
    $('fittings').hidden=true;
    put('hemLook','Installed measurements');
    put('lookTitle','Two cuts, two front lengths');
    put('hemCaption','The private portraits are unavailable. Use the two measured diagrams to compare the straight and turned fronts.');
  }
  if(!photos)diagramOnly();
  else{
    $('fittings').hidden=false;
    $('treatments').hidden=false;
    function portraits(look){
      for(const [j,id] of ['long','short'].entries()){
        const image=node('img');
        image.alt=j?'Coat 2 with a yellow inset and turned skirt':'Coat 1 with straight fronts and square pockets';
        image.addEventListener('error',diagramOnly,{once:true});
        image.src='../../showcase/grenadiers/coat'+(j+1)+'-full-'+look+'.webp';
        $(id).replaceChildren(image);
      }
      put('hemLook',look==='a'?'A · Current battle colours':'B · Proposed facings and collar');
    }
    choices('treatments',[['a','Battle A'],['b','Study B']],'a',portraits);
    portraits('a');
    const zoom=node('button','See the skirts');
    zoom.type='button';zoom.setAttribute('aria-pressed','false');
    zoom.onclick=()=>{
      const active=$('fittings').classList.toggle('close');
      zoom.setAttribute('aria-pressed',String(active));
      zoom.textContent=active?'See the full coats':'See the skirts';
    };
    $('treatments').append(zoom);
    put('hemCaption','The portraits show a posed soldier. The measurements use the reference stance. A and B differ on the chest and collar. Each keeps the same two shapes and original head.');
  }
  const tbody=$('hemTable').querySelector('tbody');
  for(const [field,label] of [['front','Front'],['side','Side'],['back','Rear']]){
    const line=node('tr'),tag=node('th',label);
    tag.scope='row';line.append(tag);
    for(const r of results)line.append(node('td',r[field].map(v=>v.toFixed(1)).join('–')+'%'));
    tbody.append(line);
  }
  put('hemAudit','Two calculations agree across '+validation.edges.toLocaleString('en-US')+
    ' directions and '+validation.pixels.toLocaleString('en-US')+' surface samples. A straight view from the front gives almost the same ranges.');
  function frame(){
    const w=plot.clientWidth,h=plot.clientHeight,size=Math.max(11,Math.min(17,w/39));
    const left=size*3.2,right=w-size*1.55,top=size*1.75,bottom=h-size*.5,gap=size*2.1;
    return {w,h,size,left,right,top,block:(bottom-top-gap)/2,gap};
  }
  function draw(){
    if($('cut').hidden)return;
    const {w,h,size,left,right,top,block,gap}=frame();
    if(w<80||h<90)return;
    const q=Math.min(3,window.devicePixelRatio||1);
    plot.width=Math.round(w*q);plot.height=Math.round(h*q);
    const g=plot.getContext('2d'),width=right-left;
    g.scale(q,q);
    const x=i=>left+width*(i+.5)/precision;
    const line=(x0,y0,x1,y1,colour,dashed=false)=>{
      g.beginPath();g.moveTo(x0,y0);g.lineTo(x1,y1);
      g.setLineDash(dashed?[5,4]:[]);
      g.strokeStyle=colour;g.lineWidth=dashed?1.25:1;g.stroke();
    };
    g.font='600 '+size+'px Segoe UI, sans-serif';g.textAlign='center';g.fillStyle='#eadcc0';
    for(const [j,word] of ['Back','Side','Front','Side','Back'].entries())g.fillText(word,left+width*j/4,size);
    for(const [j,r] of rows().entries()){
      const y0=top+j*(block+gap),y=percent=>y0+percent/100*block;
      for(const [i,column] of r.columns.entries()){
        const a=left+width*i/r.columns.length,b=left+width*(i+1)/r.columns.length;
        for(let c=0;c<column.length;c++){
          const fill=paint[column[c]];
          if(!fill)continue;
          g.fillStyle=fill;g.fillRect(a,y(c*2.5),b-a+.35,block/40+.35);
        }
      }
      g.textAlign='right';g.fillStyle='#ffffff';
      g.fillText('№ '+r.coat,left-7,y(13));
      g.fillStyle='#cfddd9';g.fillText('½',left-7,y(50)+size*.33);
      g.fillText('Knee',left-7,y(100));
      line(left,y(0),right,y(0),'#9fb1bb');
      line(left,y(100),right,y(100),'#627c8c');
      line(left,y(50),right,y(50),'#c4fff3',true);
      g.beginPath();g.setLineDash([]);
      for(const [i,value] of r.angles.entries()){
        if(i)g.lineTo(x(i),y(value));else g.moveTo(x(i),y(value));
      }
      g.strokeStyle='#fff8e4';g.lineWidth=1.65;g.stroke();
      const v=index(),px=x(v),py=y(r.angles[v]);
      line(px,y(0)-4,px,y(100)+3,'#ffecb5');
      g.beginPath();g.arc(px,py,4.8,0,2*Math.PI);g.fillStyle='#102f43';g.fill();
      g.strokeStyle='#fff8e4';g.lineWidth=2;g.stroke();
    }
  }
  const presets=[[410,'Front'],[539,'Side'],[669,'Rear'],[360,'Split']];
  function show(){
    const i=index(),a=angle(i),[first,second]=rows().map(r=>r.angles[i]);
    mark('where',i);
    put('bearing',degrees(a));
    slider.setAttribute('aria-valuetext',degrees(a)+' from front');
    facts('hemFacts',[[percent(first),'Coat 1'],[percent(second),'Coat 2']]);
    const diff=Math.abs(first-second);
    const note=Math.abs(a)<12?
      'This is near the centre opening. A ray can reach a high inside edge here, which says little about the skirt length.':
      diff<.5?'The two edges are nearly level here. The front panels show a larger difference.':
      'At this angle, coat '+(first>second?'1':'2')+' hangs lower by '+diff.toFixed(1)+'% of the hip to knee distance.';
    put('hemNote',note);
    plot.setAttribute('aria-label','Lower edges at '+degrees(a)+' from front. Coat 1 reaches '+percent(first)+
      ' of the hip to knee distance. Coat 2 reaches '+percent(second)+'.');
    draw();
  }
  choices('levels',[1,2,3,4].map(n=>[n,n===1?'1 · Near':n===4?'4 · Far':'Detail '+n]),1,n=>{level=n;show();});
  choices('where',presets,index(),i=>{slider.value=i;show();});
  slider.addEventListener('input',show);
  function point(e){
    const {left,right}=frame(),p=e.clientX-plot.getBoundingClientRect().left;
    slider.value=Math.max(0,Math.min(precision-1,Math.floor((p-left)*precision/(right-left))));
    show();
  }
  plot.addEventListener('pointerdown',point);
  plot.addEventListener('pointermove',e=>{if(e.buttons===1)point(e);});
  window.addEventListener('resize',draw);
  if(typeof ResizeObserver==='function')new ResizeObserver(draw).observe(plot);
  show();
  return draw;
}
