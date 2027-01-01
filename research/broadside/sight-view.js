'use strict';
(()=>{
  const api=deckSight,$=id=>document.getElementById(id),put=(id,s)=>{$(id).textContent=s;};
  const boards=JSON.parse($('models').textContent).map(api.prepare);
  const ids=['heel','bank','down'];
  const labels={level:'Level',heel:'Heel',drop:'Drift',tilt:'Tilt',combined:'Combined'};
  const methods={fixed:'Fixed image',single:'Follow one fitting',pair:'Follow both ends'};
  const order=['right','wrong','split','miss'];
  const signed=n=>n===0?'0':(n>0?'+':'−')+Math.abs(n);
  function el(tag,s){
    const node=document.createElement(tag);
    if(s!==undefined)node.textContent=s;
    return node;
  }
  function svg(tag,attrs,text){
    const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
    if(text!==undefined)n.textContent=text;
    return n;
  }
  const active=(button,v)=>button.setAttribute('aria-pressed',String(v));
  const names=hits=>hits.length?hits.map(i=>api.names[i]).join(' + '):'no box';
  const pose=()=>Object.fromEntries(ids.map(id=>[id,+$(id).value]));
  let board,method='fixed',selected,orderIds,score;
  const options=new Map(),buttons=new Map();
  boards.forEach((b,i)=>$('hull').append(new Option(b.name,i)));
  $('hull').value='0';$('plan').value='grape';
  for(const [key,name] of Object.entries(labels)){
    const b=el('button',name);
    b.onclick=()=>choose(key);$('presets').append(b);options.set(key,b);
  }
  for(const [key,name] of Object.entries(methods)){
    const b=el('button');
    b.append(el('b',name),el('em'),el('span'));
    b.onclick=()=>{method=key;paint();};
    $('methods').append(b);buttons.set(key,b);
  }
  function choose(key){
    for(const id of ids)$(id).value=api.presets[key][id];
    paint(true);
  }
  function selectHull(){
    setErrors(0,0);
    board=boards[+$('hull').value];
    orderIds=board.rows.flatMap(r=>r.ids);
    $('station').replaceChildren(...orderIds.map(i=>{
      const g=board.guns[i];
      return new Option('No. '+g.id+' · '+api.names[g.deck-1]+' · '+g.weight+' lb',i);
    }));
    const [a,b]=board.ends.map(i=>board.guns[i].id);
    buttons.get('fixed').lastElementChild.textContent='Keep the original boxes in place.';
    buttons.get('single').lastElementChild.textContent='Move the picture to hold No. '+board.guns[board.centre].id+' still.';
    buttons.get('pair').lastElementChild.textContent='Use Nos. '+a+' and '+b+' to correct position and tilt.';
    put('mapping',board.key==='gnw_nordstjernan'?
      'Upper covers eight light guns. Middle covers the 14 upper battery guns. Lower covers the 13 heavy guns. The labels describe screen regions.':
      'This galleon has six, ten and eleven positions from top to bottom. These screen labels apply to this hull only.');
    paint(true);
  }
  $('hull').onchange=selectHull;
  $('plan').onchange=()=>paint(true);
  for(const id of ids)$(id).oninput=()=>paint();
  $('station').onchange=()=>inspect(+$('station').value);
  $('next').onclick=()=>{
    const k=orderIds.indexOf(selected);
    const shifted=orderIds.slice(k+1).concat(orderIds.slice(0,k+1));
    inspect(shifted.find(i=>mismatch(score.items[i])));
  };
  $('reset').onclick=()=>{setErrors(0,0);method='fixed';$('plan').value='grape';choose('heel');};
  const mismatch=q=>q.active&&q.kind!=='right';
  function inspect(i){
    if(i===undefined)return;
    selected=i;$('station').value=String(i);
    const item=score.items[i],{g,p,initial,active:lit}=item;
    const observed=api.detect(board,[item]);
    const read=lit?'The detector found '+names(observed)+'.':'This position has no test light.';
    put('pointDetail','No. '+g.id+' · '+api.names[g.deck-1]+' at level · row '+initial.y+' → '+p.y+'. '+read);
    $('map').querySelectorAll('[data-station]').forEach(n=>{
      n.querySelector('.halo').setAttribute('opacity',+n.dataset.station===i?'1':'0');
    });
    if(!matchMedia('(max-width:650px)').matches)return;
    const scroller=$('map').parentElement,target=$('map').querySelector('[data-station="'+i+'"]');
    const pos=target.getBoundingClientRect(),area=scroller.getBoundingClientRect();
    if(pos.left<area.left+5||pos.right>area.right-5)scroller.scrollLeft+=pos.left-area.left-area.width/2+pos.width/2;
  }
  function chart(){
    const map=$('map'),items=score.items;
    const top=Math.min(151,...items.map(o=>o.p.y-13));
    const bottom=Math.max(280,...items.map(o=>o.p.y+13));
    map.setAttribute('viewBox',[-66,top-20,856,bottom-top+34].join(' '));
    map.replaceChildren();
    for(let i=0;i<3;i++){
      const b=board.boxes[i];
      map.append(svg('rect',{x:b.left,y:b.top,width:b.right-b.left,height:b.bottom-b.top,
        fill:i===1?'#244954':'#1a3b47',stroke:'#446671','stroke-width':.7}));
      map.append(svg('text',{x:-56,y:(b.top+b.bottom)/2+5,'font-size':14,'font-weight':600},api.names[i]));
    }
    const heading=(x,anchor,s)=>map.append(svg('text',{x,y:top-6,'text-anchor':anchor,
      'font-size':12,'letter-spacing':1.2},s));
    heading(16,'start','STERN');heading(752,'end','BOW →');
    for(const x of [48,216,384,552,720]){
      map.append(svg('line',{x1:x,x2:x,y1:top,y2:bottom,stroke:'#4e6b70','stroke-width':.7,'stroke-dasharray':'3 5'}));
    }
    for(const {p,initial:a} of items){
      map.append(svg('line',{x1:a.x,y1:a.y,x2:p.x,y2:p.y,stroke:'#99b4b2','stroke-width':1.25,opacity:.72}),
        svg('circle',{cx:a.x,cy:a.y,r:3.2,fill:'none',stroke:'#99b4b2','stroke-width':1,opacity:.72}));
    }
    const anchors=method==='fixed'?[]:method==='single'?[board.centre]:board.ends;
    for(const {g,index,p,kind,hits} of items){
      const q=svg('g',{'data-station':index,'data-kind':kind,transform:'translate('+p.x+' '+p.y+')'});
      q.append(svg('title',{},'No. '+g.id+' · '+api.names[g.deck-1]+(kind==='idle'?' · no pulse':' → '+names(hits))),
        svg('circle',{r:11,fill:'transparent'}),
        svg('circle',{r:9.9,class:'halo',fill:'none',stroke:'#ffebad','stroke-width':1.8,opacity:0}));
      if(anchors.includes(index))q.append(svg('path',{d:'M-7 -9 L0 -14 L7 -9',fill:'none',stroke:'#fff8c5','stroke-width':1.7}));
      if(kind==='right')q.append(svg('circle',{r:5.2,fill:'#96e2c7',stroke:'#102f39','stroke-width':1.3}));
      if(kind==='idle')q.append(svg('circle',{r:4.3,fill:'#17363f',stroke:'#bacacd','stroke-width':1.6}));
      if(kind==='wrong')q.append(svg('path',{d:'M0 -7 L7 0 L0 7 L-7 0 Z',fill:'#ff917c',stroke:'#391e1b','stroke-width':1}));
      if(kind==='miss')q.append(svg('path',{d:'M-4 -4 L4 4 M-4 4 L4 -4',stroke:'#ffc86b','stroke-width':3,'stroke-linecap':'round'}));
      if(kind==='split')q.append(svg('path',{d:'M0 -8 L2 -2 L8 0 L2 2 L0 8 L-2 2 L-8 0 L-2 -2 Z',fill:'#d4b9ff'}));
      q.onclick=()=>inspect(index);
      map.append(q);
    }
  }
  function interval(span){
    if(!span)return 'No single vertical shift keeps every active square fully inside its box at this angle.';
    const [a,b]=span;
    const range=a===b?signed(a):signed(a)+' to '+signed(b);
    return 'At this angle, the whole pulse fits in its original box at every active position with a vertical shift of '+
      range+' px in the fixed view. Positive is down.';
  }
  function coverage(v){
    const trace=api.trace(board,v,method,method==='pair'?readings():[0,0]);
    const {tracks,gaps,lost}=trace;
    const min=Math.min(...tracks.map(t=>t.top)),max=Math.max(...tracks.map(t=>t.bottom));
    const lines=tracks.map(({top,bottom},i)=>{
      const line=el('div');line.className='track';
      const bar=el('i'),span=el('span');
      span.style.left=(top-min)*100/(max-min)+'%';
      span.style.width=(bottom-top)*100/(max-min)+'%';
      bar.append(span);
      line.append(el('b',api.names[i]),bar,el('strong',top+' – '+(bottom-1)));
      return line;
    });
    $('tracks').replaceChildren(...lines);
    const bad=gaps.some(n=>n<0);
    $('separation').classList.toggle('red',lost!==null);
    put('separation',lost===null?'The three sampled paths can fit in separate horizontal bands. Check the alignment of the actual boxes.':
      (bad?'The paths overlap. Three separate full-width boxes cannot contain the whole move.':'The sampled paths leave too little space for the two-row buffer.')+
      ' The gap first falls below two rows at '+(lost*5)+'% of the move.');
    const gap=n=>Math.abs(n)+' px '+(n<0?'overlap':'clear');
    put('gaps','Upper to Middle · '+gap(gaps[0])+'. Middle to Lower · '+gap(gaps[1])+'.');
  }
  const readings=()=>[+$('aft').value,+$('fore').value];
  function setErrors(aft,fore){
    $('aft').value=aft;$('fore').value=fore;
  }
  function apply(aft,fore){
    setErrors(aft,fore);method='pair';paint(true);
  }
  for(const id of ['aft','fore'])$(id).oninput=()=>apply(...readings());
  $('perfect').onclick=()=>apply(0,0);
  function accuracy(v,plan){
    const {cells,clear,right,nearest}=api.sensitivity(board,v,plan);
    const errors=readings();
    for(const [i,id] of ['aft','fore'].entries())put(id+'Out',signed(errors[i])+' px');
    put('quickResult',right+' / '+cells.length+' keep all labels');
    put('stressResult','We tried every combination of vertical errors from −6 to +6 px at both ends. '+
      clear+' kept each pulse entirely in its box. Another '+(right-clear)+' kept every label despite a clipped square. '+
      (cells.length-right)+' changed or lost at least one label.');
    put('nearest',nearest?'The closest change needs at least '+nearest.peak+' px of error at one end. These trials have no assigned probabilities.':
      'All labels survived these offsets. A larger error or a different angle could still change them.');
    $('missAim').disabled=!nearest;
    $('missAim').onclick=nearest?()=>apply(nearest.aft,nearest.fore):null;
    const map=$('stressMap');
    if(!map.childElementCount){
      const label=(x,y,s)=>map.append(svg('text',{x,y,fill:'#203f40','text-anchor':'middle','font-size':11},s));
      label(134,12,'Stern reading · px');label(15,91,'Bow');label(15,105,'px');
      for(const n of [-6,0,6]){
        label(134+n*12,29,signed(n));label(42,119+n*12,signed(n));
      }
      cells.forEach(({aft,fore},i)=>{
        const rect=svg('rect',{x:128+12*aft,y:109+12*fore,width:11,height:11,'data-i':i});
        rect.append(svg('title',{}));
        rect.onclick=()=>apply(aft,fore);map.append(rect);
      });
      map.append(svg('circle',{r:4,stroke:'#0a292f','stroke-width':1.5,fill:'white','pointer-events':'none'}));
    }
    const palette={clear:'#237066',partial:'#daaa50',lost:'#ad452f'};
    map.querySelectorAll('rect').forEach((rect,i)=>{
      const {aft,fore,kind,errors:loss}=cells[i];
      rect.setAttribute('fill',palette[kind]);
      rect.firstChild.textContent='Stern '+signed(aft)+' · Bow '+signed(fore)+' · '+loss+' affected';
    });
    map.lastChild.setAttribute('cx',133.5+errors[0]*12);
    map.lastChild.setAttribute('cy',114.5+errors[1]*12);
  }
  function paint(pick=false){
    const v=pose(),plan=$('plan').value;
    for(const [key,b] of options)active(b,ids.every(id=>api.presets[key][id]===v[id]));
    for(const id of ids)put(id+'Out',signed(v[id])+(id==='down'?' px':'°'));
    for(const [key,b] of buttons){
      active(b,key===method);
      const e=key==='pair'?readings():[0,0];
      const s=api.score(board,v,plan,key,e);
      if(key==='pair')b.querySelector('b').textContent=e.some(Boolean)?'Both ends · offset':'Follow both ends';
      b.querySelector('em').textContent=s.counts.right+' / '+s.counts.total+' in own box';
      if(key===method)score=s;
    }
    const {items,counts:c}=score;
    const bands=board.rows.map(row=>row.ids.map(i=>items[i]).filter(q=>q.active));
    const lit=bands[1].length;
    const blank=board.rows[1].ids.length-lit;
    const note=plan==='grape'?'At one common distance of 160, the ordinary grape table '+
      (blank?'leaves '+blank+' Middle positions dark.':'allows every position on this hull.'):
      plan==='all'?'This exercise places one light at every gun position.':'Only the highest row emits test lights.';
    put('intro',note+' Move the ship or camera and watch which lights change boxes.');
    put('boardTitle',board.name+' · Starboard');
    const offset=method==='pair'&&readings().some(Boolean);
    put('scope',c.total+' lights · '+(offset?'Offset marks '+readings().map(signed).join(' / '):methods[method])+' · 768 × 432');
    put('answer',c.falseMiddle?
      c.falseMiddle+(c.falseMiddle===1?' light reaches':' lights reach')+' Middle from other rows.':
      c.right===c.total?'Every test light stays in its own box.':'No stray light reaches Middle. Check the other boxes.');
    put('allowance',interval(api.allowance(board,v,plan)));
    put('counts','Rows show the original box for each source. '+lit+' of '+board.rows[1].ids.length+
      ' Middle positions emit in this exercise.');
    $('table').replaceChildren(...bands.map((row,i)=>{
      const tr=el('tr'),th=el('th',api.names[i]);th.scope='row';
      tr.append(th,el('td',row.length));
      for(const key of order){
        const n=row.filter(q=>q.kind===key).length;
        const cell=el('td',n);if(n&&key!=='right')cell.className='red';
        tr.append(cell);
      }
      return tr;
    }));
    const combined=api.detect(board,items);
    put('together','If all test lights appear in one frame, Volley review flags '+names(combined)+'.');
    const errors=orderIds.filter(i=>mismatch(items[i]));
    $('next').disabled=!errors.length;
    if(pick||selected===undefined){
      selected=errors.find(i=>items[i].kind==='wrong')??errors[0]??orderIds.find(i=>items[i].active);
    }
    chart();inspect(selected);coverage(v);accuracy(v,plan);
  }
  selectHull();
})();
