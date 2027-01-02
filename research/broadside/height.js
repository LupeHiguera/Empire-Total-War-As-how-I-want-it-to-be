'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const data=JSON.parse($('study').textContent),{rig,hulls,heels,bearings,level}=data;
  const name={empire:'Empire hull',navy:'DarthMod hull',current:'Nordstjernan',refit:'Private refit',fittings:'Raised fittings'};
  const deck=['Top','Light','Upper','Lower'],heights=['Hull study','Fire tag','Muzzle'];
  const grade=['Clear','Wide only','Rim touches','Line crosses'];
  const fmt=x=>x.toFixed(4),num=x=>x.toLocaleString('en-US');
  const deg=x=>(x>0?'+':x<0?'−':'')+Math.abs(x)+'°';
  const heading=k=>deg(heels[Math.floor(k/bearings.length)])+' heel · '+deg(bearings[k%bearings.length])+' aim';
  const side=p=>p.side===1?'Starboard':'Port';
  const label=p=>'No. '+p.id+' · '+side(p)+' · '+deck[p.deck];
  const find=key=>hulls.find(h=>h.key===key);
  const isSwedish=h=>['current','refit','fittings'].includes(h.key);
  const at=(h,b)=>heels.indexOf(h)*bearings.length+bearings.indexOf(b);
  const order=['current','refit','fittings','empire','navy'].map(find).filter(Boolean);
  const el=(tag,cls,s)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(s!=null)n.textContent=s;
    return n;
  };
  const txt=(id,s)=>{$(id).textContent=s;};
  const active=(n,on)=>n.setAttribute('aria-pressed',String(on));
  const title=(node,s)=>{node.title=s;node.setAttribute('aria-label',s);};
  const icon=()=>{
    const t=el('i','icon');t.setAttribute('aria-hidden','true');return t;
  };
  function indicator(n){
    const key=el('span','state'),chip=el('i','square s'+n);
    chip.append(icon());key.append(chip,grade[n]);return key;
  }
  function jump(){
    $('hull').focus({preventScroll:true});
    $('inspection').scrollIntoView({block:'start'});
  }
  const main=find('current')||find('empire'),w=bearings.length;
  let hull=main,port,angle=level,mode=3,pick=1;
  function selectHull(h,preserve=true){
    const match=preserve&&isSwedish(hull)===isSwedish(h);
    hull=h;
    const next=match&&port?h.positions.find(p=>p.id===port.id):null;
    const id=isSwedish(h)?8:15;
    port=next||h.positions.find(p=>p.id===id)||h.positions[0];
    if(!next)angle=isSwedish(h)?at(2,2):level;
    $('hull').value=h.key;
    $('port').replaceChildren(...h.positions.map(p=>new Option(label(p),p.id)));
    $('mirror').hidden=!isSwedish(h);
    paint();
  }
  function setAngle(k){
    angle=k;paint();
  }
  for(const h of order)$('hull').add(new Option(name[h.key],h.key));
  $('hull').onchange=e=>selectHull(find(e.target.value));
  $('port').onchange=e=>{port=hull.positions.find(p=>p.id===Number(e.target.value));paint();};
  $('mirror').onclick=()=>{
    const own=hull.positions.filter(p=>p.side===port.side&&p.deck===port.deck);
    const other=hull.positions.filter(p=>p.side!==port.side&&p.deck===port.deck);
    port=other[own.indexOf(port)];paint();
  };
  $('level').onclick=()=>setAngle(level);
  $('two').onclick=()=>setAngle(at(2,2));
  $('four').onclick=()=>setAngle(at(4,2));
  for(const b of $('levels').querySelectorAll('button')){
    b.onclick=()=>{mode=Number(b.dataset.mode);table();};
  }
  const cells=[],options=[];
  const axis=(v,c='')=>$('grid').append(el('span','axis '+c,v));
  axis('°');for(const b of bearings)axis(deg(b));
  for(const [r,h] of heels.entries()){
    axis(deg(h),'heel');
    for(const [c] of bearings.entries()){
      const k=r*w+c,button=el('button');
      button.append(icon());
      button.dataset.index=k;
      button.onclick=()=>setAngle(k);
      button.onkeydown=e=>{
        const dest={ArrowUp:k-w,ArrowDown:k+w,ArrowLeft:c?k-1:k,ArrowRight:c<w-1?k+1:k,
          Home:k-c,End:k+w-1-c};
        if(!Object.hasOwn(dest,e.key))return;
        e.preventDefault();
        const next=dest[e.key];
        if(!cells[next])return;
        setAngle(next);cells[next].focus();
      };
      cells.push(button);$('grid').append(button);
    }
  }
  for(const [i,s] of heights.entries()){
    const button=el('button');
    button.onclick=()=>{pick=i;paint();};
    button.dataset.height=i;
    options.push(button);$('choice').append(button);
  }
  for(const i of [0,1,2,3])$('legend').append(indicator(i));
  function ruler(ys,score){
    const strip=$('strip');
    strip.replaceChildren();
    const pct=x=>100*(x-data.low)/(data.high-data.low);
    const limits=port.windows[angle],bands=[];
    for(let j=0;j<limits.length;j+=2){
      const lo=limits[j]/100000,hi=limits[j+1]/100000;
      const mark=el('i','stop');
      mark.style.left=pct(lo)+'%';mark.style.width=(pct(hi)-pct(lo))+'%';
      strip.append(mark);bands.push(fmt(lo)+'–'+fmt(hi));
    }
    for(const [i,y] of ys.entries()){
      const pin=el('i','pin'+(i===pick?' active':''));
      pin.style.left=pct(y)+'%';strip.append(pin);
      const b=options[i];
      active(b,i===pick);
      b.replaceChildren(el('b','',heights[i]),el('span','value',fmt(y)),indicator(score[i]));
    }
    txt('blocked',bands.length?'The centre line meets the hull at '+bands.join(' and ')+
      ' within the scale shown.':'The centre line stays clear across the displayed heights.');
    const rim=rig.profiles[port.weight].radius;
    txt('radii','The gold mark shows the selected height. The rim radius is '+fmt(rim)+
      ' and the wide radius is '+data.wide[port.deck].toFixed(2)+'.');
  }
  function drawGrid(){
    const grid=port.grids[pick];
    let touched=0;
    for(const [k,b] of cells.entries()){
      const n=Number(grid[k]);
      if(n===3)touched++;
      b.className='cell s'+n;
      b.tabIndex=k===angle?0:-1;active(b,k===angle);
      title(b,heading(k)+' · '+grade[n]);
    }
    txt('count',heights[pick]+' · Centre touches in '+touched+' of '+grid.length+' views');
  }
  function verdict(score){
    const state=score[pick];
    txt('outcome',grade[state]);
    const descriptor=[
      'Both envelopes clear the tested surfaces.',
      'Only the wider envelope reaches a surface. The narrower rim estimate clears it.',
      'Both envelopes touch a surface while the centre line stays clear.',
      'The centre line itself reaches a surface. This angle is worth checking in a battle.'
    ][state];
    const hits=score.reduce((n,v)=>n+Number(v===3),0);
    txt('reason',descriptor+' '+(hits&&hits<3?'The centre result changes with height.':
      hits===3?'All three heights give the same centre warning.':
      new Set(score).size>1?'Changing the starting height changes the margin.':''));
  }
  function racks(){
    const root=$('racks'),states=[0,0,0,0];
    root.replaceChildren();
    for(const s of [1,-1]){
      const banner=el('div','side');
      banner.append(el('span','',s===1?'Starboard':'Port'),el('span','small','Stern → Bow'));
      root.append(banner);
      for(const [i,d] of deck.entries()){
        const rows=hull.positions.filter(p=>p.side===s&&p.deck===i);
        if(!rows.length)continue;
        const lane=el('div','rack');
        lane.append(el('span','',d));
        for(const p of rows){
          const n=Number(p.grids[pick][angle]),b=el('button','s'+n,p.id);
          active(b,p===port);title(b,label(p)+' · '+grade[n]);b.dataset.id=p.id;
          b.onclick=()=>{port=p;paint();jump();};
          b.tabIndex=p===port?0:-1;
          b.onkeydown=e=>{
            const j=hull.positions.indexOf(p);
            const move={ArrowRight:j+1,ArrowLeft:j-1,Home:0,End:hull.positions.length-1};
            if(!Object.hasOwn(move,e.key))return;
            e.preventDefault();
            const dest=hull.positions[move[e.key]];
            if(dest){
              port=dest;paint();
              root.querySelector('[aria-pressed=true]').focus();
            }
          };
          lane.append(b);states[n]++;
        }
        root.append(lane);
      }
    }
    txt('allAngle',name[hull.key]+' · '+heights[pick]+' · '+heading(angle));
    txt('allStates',states[0]+' clear, '+states[1]+' touch only the wide envelope, '+states[2]+
      ' touch the rim estimate and '+states[3]+' have a centre contact.');
  }
  function table(){
    const body=$('comparison').tBodies[0];
    body.replaceChildren();
    for(const h of order){
      const tr=el('tr',h===hull?'chosen':''),key=el('td'),button=el('button','',name[h.key]);
      button.onclick=()=>{selectHull(h);jump();};button.dataset.key=h.key;
      key.append(button);tr.append(key);
      for(const [i,tally] of h.all.entries()){
        const value=tally.slice(mode).reduce((a,b)=>a+b,0);
        tr.append(el('td',i===pick&&h===hull?'active':'',num(value)));
      }
      body.append(tr);
    }
    for(const b of $('levels').querySelectorAll('button'))active(b,Number(b.dataset.mode)===mode);
    txt('scoring',[
      '', 'The wide envelope includes every contact. Radii range from 0.14 to 0.18 by deck.',
      'The rounded rim envelope uses a radius measured near each model’s muzzle. This count includes centre contacts.',
      'These lines have no thickness. A zero here can still hide a narrow gap. Select Rim estimate to check.'
    ][mode]);
    txt('identity',name[hull.key]+' · '+(isSwedish(hull)?'pack ':'model ')+hull.stamp);
  }
  function uncertainty(){
    const {clear,open,seen,cells}=hull.span;
    const changes=[];
    for(const p of hull.positions){
      for(const [i,flag] of [...p.band].entries()){
        if(flag==='1')changes.push({p,i});
      }
    }
    const ids=seen.length<=4?seen.join(' and '):null;
    const example=!seen.length?'':ids?' A centre line intersects a surface at '+(seen.length===1?'station ':'stations ')+ids+'.':
      ' At least one centre line meets a surface at each of '+seen.length+' stations.';
    txt('interval',clear+' of 70 stations clear every centre line in this range');
    txt('intervalNote','Checked '+num(cells)+' angle cells, including the spaces between grid points.'+example+
      (open.length?' Unresolved stations · '+open.join(', ')+'.':'')+
      (changes.length?' In '+num(changes.length)+' samples, changing height alone changes whether the centre line touches.':''));
    const next=$('next');
    next.hidden=!changes.length;
    if(!changes.length){next.onclick=null;return;}
    const cursor=changes.findIndex(c=>c.p===port&&c.i===angle);
    next.textContent=cursor<0?'Find a changing angle →':(cursor+1)+' / '+changes.length+' · Next change →';
    next.onclick=()=>{
      const c=changes[(cursor+1)%changes.length];
      port=c.p;angle=c.i;
      const hit=[1,2,0].find(j=>port.grids[j][angle]==='3');
      if(hit!==undefined)pick=hit;
      paint();
      const view=document.querySelector('.dark');
      if(view.getBoundingClientRect().top<0)view.scrollIntoView({block:'start'});
    };
  }
  function profiles(){
    const body=$('profiles').tBodies[0];body.replaceChildren();
    for(const [k,profile] of Object.entries(rig.profiles)){
      const tr=el('tr',port.weight===+k?'chosen':'');
      for(const v of [k+' lb',fmt(profile.height),fmt(profile.forward),fmt(profile.radius)])tr.append(el('td','',v));
      body.append(tr);
    }
  }
  function referenceNotes(){
    const control=find('empire'),ids=control.positions.filter(p=>p.grids[1][level]==='3').map(p=>p.id);
    const caveat=ids.length?'Even the installed British hull shows centre contacts at level aim with the fire tag height'+
      (ids.length<=3?' at stations '+ids.join(' and '):'')+'.':'This comparison uses the installed British hull as a reference.';
    txt('caution',caveat+' We have yet to verify where Empire places the gun. Use these results to choose camera angles for a battle.');
    txt('field',find('current')?.stamp==='0e64e7714e2a'?
      'For the next attended run, keep Nordstjernan alone. Start with the last light gun near the stern on each side, stations 8 and 16. Compare level fire and a slight roll with the aim just toward the bow. Record the muzzle, flash and return separately. Leave both refits out.':
      'For a future comparison, follow one visible gun from the side through the flash and return. Compare it with a neighbouring gun. A flash alone cannot establish where the gun model sits.');
    txt('lip','We checked '+rig.lods+' detail models. The high-detail muzzle gives the centre height and forward reach. The rim estimate uses the largest sampled radius within 0.10 of the front across all four detail levels.');
    txt('alias','The 6 lb entry shares the '+rig.models[6]+' lb model and the 42 lb entry uses the '+rig.models[42]+
      ' lb model. The 3 lb mesh has no match among the '+rig.links+' ordinary naval gun entries inspected here.');
    txt('root','At rest, the barrel pivot sits at '+fmt(rig.pivot)+'. The firing tag sits '+fmt(rig.tag.height)+
      ' up and '+fmt(rig.tag.forward)+' forward. The base moves back '+rig.travel.toFixed(2)+' unit in the fire clip.');
    const bars=[
      ['Fire',rig.fire,rig.halfOut,'The base first reaches half travel at '+rig.halfOut.toFixed(2)+' s.'],
      ['Return',rig.back,rig.halfBack,'The base first recovers 0.01 at '+rig.startsBack.toFixed(2)+
        ' s. It reaches halfway at '+rig.halfBack.toFixed(2)+' s.']
    ];
    for(const [key,seconds,half,description] of bars){
      const card=el('div','film'),top=el('div','line');
      top.append(el('strong','',key),el('span','small',seconds.toFixed(2)+' s · '+rig.hz+' Hz'));
      const track=el('div','duration'),span=el('span','elapsed'),mark=el('i','mark');
      span.style.width=(seconds/rig.back*100)+'%';mark.style.left=(half/rig.back*100)+'%';
      track.setAttribute('aria-hidden','true');
      track.append(span,mark);card.append(top,track,el('div','small',description));$('time').append(card);
    }
    txt('blend','Empire and DarthMod reference the same fire and return clips. Only the four step and turn actions differ in the two configuration files. Their blend setting changes from '+rig.blend.stock+' to '+rig.blend.mod+'.');
  }
  function paint(){
    $('port').value=String(port.id);
    const profile=rig.profiles[port.weight],ys=[data.author,rig.tag.height,profile.height];
    const score=port.grids.map(g=>Number(g[angle]));
    txt('deck',name[hull.key]+' · '+deck[port.deck]+' deck · '+port.weight+' lb');
    txt('title','Station '+port.id+' · '+side(port));
    txt('angle',heading(angle));
    drawGrid();ruler(ys,score);verdict(score);uncertainty();racks();table();profiles();
  }
  referenceNotes();selectHull(main,false);
})();
