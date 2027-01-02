'use strict';
(async()=>{
  const $=id=>document.getElementById(id);
  const put=(id,text)=>{$(id).textContent=text;};
  const data=$('study'),L=Recoil,D=Drawing;
  const bytes=Uint8Array.from(atob(data.textContent),c=>c.charCodeAt(0));
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  const hash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
  if(data.dataset.digest!==hash)throw Error('The compressed measurements changed.');
  const raw=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if(raw.byteLength!==Number(data.dataset.bytes))throw Error('Incomplete study.');
  const r=JSON.parse(new TextDecoder().decode(raw));
  data.remove();
  if(r.version!==1||r.tickCount!==1000||r.hz!==20)throw Error('Unsupported study version.');
  const swedish=!!r.change,lookup=key=>r.hulls.find(h=>h.key===key);
  const british=h=>['empire','navy'].includes(h.key);
  const signed=x=>(x>0?'+':x<0?'−':'')+Math.abs(x);
  const degree=x=>signed(x)+'°';
  const time=i=>(L.frameTime(i)/1000).toFixed(2)+' s';
  const format=x=>D.signed(x/r.tickCount);
  const flag=(id,on)=>$(id).setAttribute('aria-pressed',String(on));
  const options=(id,pairs)=>$(id).replaceChildren(...pairs.map(([value,label])=>new Option(label,String(value))));
  const rank=s=>L.decks[s.deck]+' · '+s.weight+' lb';
  const stationName=s=>'No. '+s.id+' · '+rank(s)+' · '+(s.side>0?'+X':'−X');
  const labels=['Clear','At rest','During fire','Return only'];
  const clips=['Fire','Return'];
  const examples=[
    ...swedish?[
      ['The screen','current',57,0,0,0,13,'room'],
      ['The stair','current',7,-6,-8,0,12,'room'],
      ['Muzzle rise','current',30,6,6,370,2,'deck'],
      ['Light gun','current',8,2,2,600,0,lookup('refit')?'refit':'deck'],
      ...(lookup('refit')?[['Outer fittings','refit',57,6,2,1000,92,'fittings']]:[])
    ]:[],
    ['Long sight line','empire',15,0,0,0,0,'navy'],
    ...swedish?[]:[
      ['Direction marker','empire',15,0,0,371,0,'navy'],
      ['Across the deck','navy',43,0,0,370,0,'empire'],
      ['Forward limit','empire',60,-6,-8,1000,2,'navy']
    ]
  ];
  let hull,station,heel,bearing,tick,frame,level,pair,active,plan=false;
  let view,playing=false,timer;
  const slots=[],grid=[],bands=new Map();
  const furniture=swedish?L.furnitureBand(r):null;
  function makeButton(label,fn){
    const b=document.createElement('button');
    b.type='button';b.textContent=label;b.addEventListener('click',fn);return b;
  }
  function selectExample(i){
    const [,key,id,h,b,t,f,peer]=examples[i];
    active=i;tick=t;frame=f;level=0;heel=h;bearing=b;plan=false;
    pair=[key,peer];
    choose(key,id);
  }
  function choose(key,id){
    hull=lookup(key);
    station=hull.stations.find(s=>s.id===id)||hull.stations[0];
    if(!pair?.includes(key)||!lookup(pair.find(k=>k!==key)).stations.some(s=>s.id===station.id)){
      const peer=({current:'room',room:'current',deck:'current',refit:'current',fittings:'refit',empire:'navy',navy:'empire'})[key];
      pair=[key,peer];
    }
    $('hull').value=key;
    const order=[...hull.stations].sort((a,b)=>a.id-b.id);
    options('gun',order.map(s=>[s.id,stationName(s)]));
    $('gun').value=String(station.id);
    $('other').title='Go to No. '+L.other(hull,station).id;
    buildMap();
    update();
  }
  function buildMap(){
    slots.length=0;
    const layout=$('layout');
    layout.replaceChildren();
    const n=hull.stations.length;
    put('mapTitle',L.names[hull.key]+' · '+n+' stations');
    put('fleetIntro','Select a station to inspect the same aim, heel and playback position. Orange marks any barrel contact across the 63 directions at this detail and placement.');
    put('mapNote','Rows follow deck order from the stern to the bow. The upper row in each pair is +X. Number spacing is schematic.'+
      (n===70?' All 70 mounts are included.':' Only the sampled aft positions are shown.'));
    for(const deck of [1,2,3]){
      const list=hull.stations.filter(s=>s.deck===deck);
      if(!list.length)continue;
      const row=document.createElement('div'),title=document.createElement('strong'),units=document.createElement('small');
      row.className='deck';title.textContent=L.decks[deck];
      units.textContent=list[0].weight+' lb · '+list.length+' guns';
      title.append(units);row.append(title);
      const group=document.createElement('div');
      group.className='mounts';
      group.style.setProperty('--n',list.length/2);
      group.style.setProperty('--cols',list.length>14?Math.ceil(list.length/4):list.length/2);
      for(const sign of [1,-1]){
        const bank=document.createElement('div');
        bank.className='bank';
        const sorted=list.filter(s=>s.side===sign).sort((a,b)=>a.z-b.z);
        for(const s of sorted){
          const btn=makeButton(String(s.id),()=>{active=-1;choose(hull.key,s.id);});
          const arrow=document.createElement('span');
          arrow.textContent=s.side>0?'+':'−';arrow.setAttribute('aria-hidden','true');
          btn.prepend(arrow);
          btn.dataset.id=s.id;
          bank.append(btn);slots.push([btn,s]);
        }
        group.append(bank);
      }
      row.append(group);layout.append(row);
    }
  }
  function buildAngles(){
    const box=$('angles');
    function caption(t){
      const s=document.createElement('span');
      s.textContent=t;box.append(s);
    }
    caption('°');
    for(const b of r.bearings)caption(signed(b));
    for(const h of [...r.heels].reverse()){
      caption(signed(h));
      for(const b of r.bearings){
        const button=makeButton('',()=>{heel=h;bearing=b;active=-1;update();});
        button.dataset.heel=h;button.dataset.aim=b;
        const idx=r.heels.indexOf(h)*r.bearings.length+r.bearings.indexOf(b);
        grid.push([button,h,b,idx]);box.append(button);
      }
    }
  }
  function contactCount(s){
    return s.angles.reduce((n,a)=>n+Number(L.classify(r.pool[a.tracks[level]],tick)>0),0);
  }
  function colorMap(){
    let affected=0,count=0;
    for(const [b,s] of slots){
      const n=contactCount(s);
      if(n)affected++;
      count+=n;
      b.className=n?'s1':'s0';
      b.setAttribute('aria-pressed',String(station===s));
      b.title=stationName(s)+' · '+n+' / 63 directions touch';
      b.setAttribute('aria-label',b.title);
    }
    put('mapCount',affected+' stations · '+count+' / '+slots.length*63+' directions touch');
    for(const [button,h,b,i] of grid){
      const path=r.pool[station.angles[i].tracks[level]];
      const result=L.classify(path,tick),first=L.where(path,tick).first;
      button.className='s'+result;
      button.setAttribute('aria-pressed',String(h===heel&&b===bearing));
      button.title='Heel '+degree(h)+' · Aim '+degree(b)+' · '+labels[result]+
        (first===null?'':' · '+L.phase(first)+' '+time(first));
      button.setAttribute('aria-label',button.title);
    }
    put('angleText','Rows show heel. Columns show aim. Each cell gives the first barrel contact across both clips.');
  }
  function ranges(a,b,name){
    const parts=[];
    for(let i=a;i<=b;i++){
      if(!L.contains(view.rows[i],tick))continue;
      const first=i;
      while(i<b&&L.contains(view.rows[i+1],tick))i++;
      parts.push(first===i?time(i):time(first).slice(0,-2)+'–'+time(i));
    }
    return name+' · '+(parts.length?parts.join(', '):'clear');
  }
  function summary(){
    const partner=pair.find(k=>k!==hull.key);
    $('swap').textContent='Compare with '+L.names[partner]+' →';
    const nodes=pair.map(key=>{
      const el=document.createElement('span'),n=document.createElement('b');
      const p=lookup(key).stations.find(s=>s.id===station.id);
      el.textContent=L.short[key];n.textContent=contactCount(p)+'/63';
      el.title='Directions with at least one barrel contact at this station';
      el.append(n);return el;
    });
    $('comparison').replaceChildren(...nodes);
    if(!bands.has(hull.key))bands.set(hull.key,L.clearBands(r,hull.stations));
    const positions=bands.get(hull.key).map(([a,b])=>format(a)+' to '+format(b));
    put('band',positions.join(', ')||'No shared position');
    put('bandDetail','Every barrel pose, all four detail levels and all 63 directions at the '+hull.stations.length+' stations shown. Tested at 0.001 increments.');
    let extra='';
    if(hull.key==='current'){
      extra='The carriage needs at least '+format(furniture[0][0])+' to clear the studied fixtures everywhere. A single outward shift cannot satisfy both tests.';
    }else if(hull.key==='room'){
      extra='Across this entire slider, the carriage clears the modified screens and stairs. See the separate wheel test for the deck.';
    }
    if(hull.key==='deck'){
      extra='This changes the height at each station, keeping the original interior. The wheel test below shows why lowering alone can put one side through the planks.';
    }
    put('woodDetail',extra);
    $('woodDetail').hidden=!extra;
    put('methodTitle',swedish?'The Swedish comparison':'The two British controls');
    put('methodText',swedish?
      'The clearance trial moves the screens 0.38 units nearer the keel. Both stairs move inward by 0.06 and have 12% more run. Four lower posts reach the deck. Mounts and motions stay fixed. The Lower mounts test moves only the station heights to the original planks.'+
        (lookup('refit')?' The refit and fittings stay separate.':' The optional refit is unavailable here.'):
      'Both controls use the four British stern stations. The source files have different fingerprints. The sampled barrel contacts agree. The optional Swedish hull is unavailable in this checkout.');
    put('receipt','Hull fingerprint '+hull.stamp+' · '+view.model.triangles[level]+' metal triangles at this detail.');
  }
  function describe(){
    const {point,scene,path,model,parts}=view;
    const first=L.where(path,tick).first;
    let message='The metal clears',text;
    const ref=scene.first!==null?'The sight line reaches a surface at '+D.signed(scene.first)+'.':
      scene.full===0?'The long sight line and both test radii are clear.':
      'The centre line clears. The '+(scene.full===1?'wide':'rim')+' envelope reaches the hull.';
    const zero=tick===0,now=hull.key==='current',trial=hull.key==='room';
    const lower=[57,70].includes(station.id),light=[7,15].includes(station.id);
    if(point){
      const rear=point[0]<model.samples[frame][3]+tick/1000;
      message=rear?'The breech touches':'The front touches';
      if(zero&&now&&lower)message='The breech meets the screen';
      if(zero&&now&&light)message='The breech meets a stair';
      text='A contact lies '+Math.abs(point[0]).toFixed(3)+' units '+(point[0]<0?'inboard':'outboard')+
        ' of the station. '+ref;
    }else if(hull.key==='deck'&&first===null){
      message='Test at deck height';
      text='Lowering this station by '+r.heights.drop[station.id].toFixed(4)+' units puts its origin on the measured planks. The barrel clears these 128 samples.';
    }else if(zero&&trial&&(lower||light)){
      message=lower?'Room behind the gun':'Clear of the stair';
      text=(lower?'The screen sits 0.38 units nearer the keel.':'The longer stair sits 0.06 units farther inboard.')+
        ' The metal clears all 128 sampled poses at this placement.';
    }else if(first!==null){
      message='Clear at this pose';
      text='The first contact occurs in '+L.phase(first)+' at '+time(first)+'. '+ref;
    }else if(scene.first!==null&&zero){
      message='The line runs past the tip';
      text=ref+' The muzzle starts at '+D.signed(model.forward)+'. The barrel clears both clips.';
    }else{
      text=ref+' All 128 poses clear the selected hull at this placement.';
    }
    put('finding',message);put('explain',text);
    put('condition',point?'Metal contact':'Metal clear');
    $('condition').classList.toggle('hot',!!point);
    put('poseLabel',L.phase(frame)+' · '+time(frame)+' · Heel '+degree(heel)+' · Aim '+degree(bearing));
    const touching=['Body','Rear wheels','Front wheels'].filter((_,i)=>parts[i]);
    let note='Carriage shown for orientation. Only the barrel is tested on this hull.';
    if(hull.key==='deck')note='Only the barrel is tested at these angles. The separate wheel view keeps aim level.';
    if(now||trial)note='Carriage at the screens and stairs · '+(touching.length?touching.join(' and ').toLowerCase()+' in contact':'clear at this pose')+'.';
    put('carriageNote',note);$('carriageNote').classList.toggle('touched',touching.length>0);
    $('section').setAttribute('aria-label',stationName(station)+'. '+L.phase(frame)+' '+time(frame)+'. '+message+'. '+text+' '+note);
  }
  function paint(){
    const {model:m,scene,wood,index}=view;
    const cut=L.section(r,hull.key,station.id,index,level,frame,plan,tick);
    view.cut=$('follow').checked?cut:null;
    $('plane').hidden=british(hull);
    $('follow').disabled=!cut;
    if(cut){
      const direction=plan?(cut.offset<0?'below':'above'):(cut.offset<0?'left of':'right of');
      put('slice',view.cut?(Math.abs(cut.offset).toFixed(3)+' '+direction+' centre'+
        (cut.original?' · Dashed outline shows the current hull':'')):'Central slice · The point may lie off this plane');
    }
    const p=m.samples[frame],shift=tick/r.tickCount;
    if(!cut&&!british(hull)){
      let msg='Central slice';
      if(['current','room','deck'].includes(hull.key)){
        msg+=hull.key==='deck'?' · Station lowered by ':' · Station above planks by ';
        msg+=r.heights.drop[station.id].toFixed(4);
      }
      put('slice',msg);
    }
    const back=frame>=21,start=back?21:0,end=back?127:20;
    Object.assign(view,{frame,plan,reference:$('line').checked,ghost:$('ghost').checked,truck:$('truck').checked,
      point:L.witness(r,station,scene,level,frame,tick),parts:wood.map(path=>L.contains(path[frame],tick))});
    describe();
    put('tip',D.signed(p[0]+shift));
    put('rise',D.signed(p[1]-m.height));
    put('pitch',D.signed(p[5])+'°');
    put('first',scene.first===null?'Clear':D.signed(scene.first));
    flag('fire',!back);flag('back',back);flag('side',!plan);flag('plan',plan);
    put('seconds',time(frame));
    $('pose').max=String(end-start);$('pose').value=String(frame-start);
    $('pose').setAttribute('aria-valuetext',L.phase(frame)+' '+time(frame));
    $('prev').disabled=frame===start;$('next').disabled=frame===end;
    put('frameEnd',time(end));
    D.section($('section'),r,view);D.plot($('plot'),view);
    paintWheels();paintPair();
  }
  function update(){
    stop();
    const index=r.heels.indexOf(heel)*r.bearings.length+r.bearings.indexOf(bearing);
    const scene=station.angles[index],path=r.pool[scene.tracks[level]],rows=L.expand(path,128);
    const wood=channels(hull.key,station.id,index);
    view={station,scene,index,level,tick,path,rows,wood,model:r.models[station.weight]};
    put('fleetName',british(hull)?'British third rate · Reference hull':'Sweden · Nordstjernan · 70 guns');
    put('intro',british(hull)?
      'The long sight line crosses the hull at the two aftermost lower guns. Watch how far the barrel itself travels at the nominal mounting point.':
      hull.key==='deck'?'Place each station on the nearest planks. A small drop can change what happens when the muzzle rises. The actual mounting height in the game is unknown.':
      'At zero offset, the barrel catches the original interior at four stations as the guns roll back. Compare the same shot after moving the screens and two stairways.');
    put('plateTitle','No. '+station.id+' · '+rank(station));
    put('marker','Marker '+format(station.step));
    put('offset',format(tick));
    flag('zero',tick===0);flag('travel',tick===r.tickCount);flag('marker',tick===station.step);
    $('detail').value=String(level);$('shift').value=String(tick);
    $('shift').setAttribute('aria-valuetext',format(tick)+' model units');
    for(const [i,b] of [...$('examples').children].entries())b.setAttribute('aria-pressed',String(i===active));
    $('jump').disabled=L.where(path,tick).first===null;
    put('fireResult',ranges(0,20,clips[0]));put('backResult',ranges(21,127,clips[1]));
    summary();colorMap();paint();
  }
  function stop(){
    playing=false;
    clearTimeout(timer);
    put('play','▶ Play');put('duetPlay','▶ Play');put('wheelPlay','▶ Play');
  }
  function go(i){
    stop();frame=i;paint();
  }
  function play(){
    if(playing){stop();return;}
    const start=frame<=20?0:21,end=start===0?20:127;
    if(frame===end)frame=start;
    playing=true;put('play','Ⅱ Pause');
    function step(){
      paint();
      if(frame===end){stop();return;}
      timer=setTimeout(()=>{frame++;step();},1000/(r.hz*Number($('speed').value)));
    }
    step();
  }
  function position(value){
    active=-1;tick=value;update();
  }
  function on(id,fn){$(id).addEventListener('click',fn);}
  let axle=1;
  const wheelModes=['table','centre','slope'];
  const rimPairs=new Map();
  for(const mode of wheelModes){
    const pair=['Stern','Bow'].map(name=>{
      const item=document.createElement('span'),value=document.createElement('b');
      item.textContent=name+' ';item.append(value);$(mode+'Gaps').append(item);
      return value;
    });
    rimPairs.set(mode,pair);
  }
  function paintWheels(){
    const enabled=['current','room','deck'].includes(hull.key);
    $('wheelStudy').hidden=$('toWheels').hidden=!enabled;
    if(!enabled)return;
    const {wheels}=r.heights,mount=wheels.mounts[station.id];
    const back=frame>=21,start=back?21:0,end=back?127:20;
    const detail='Detail '+(level+1),name=(axle?'Front':'Rear')+' axle';
    put('wheelLabel','No. '+station.id+' · '+name+' · '+detail);
    put('centreDrop','Lower by '+r.heights.drop[station.id].toFixed(4));
    const angle=mount.roll*180/Math.PI;
    put('slopeDrop','Tilt '+(angle<0?'−':'')+Math.abs(angle).toFixed(2)+'° and lower by '+mount.drop.toFixed(4));
    flag('fore',!!axle);flag('aft',!axle);
    flag('wheelFire',!back);flag('wheelReturn',back);
    put('wheelPlay',playing?'Ⅱ Pause':'▶ Play');
    $('wheelPrev').disabled=frame===start;$('wheelNext').disabled=frame===end;
    put('wheelTime',time(frame));
    $('wheelFrame').max=String(end-start);$('wheelFrame').value=String(frame-start);
    $('wheelFrame').setAttribute('aria-valuetext',L.phase(frame)+' '+time(frame));
    for(const mode of wheelModes){
      const drawing=L.axle(r,station,frame,level,axle,mode),canvas=$(mode+'Rim');
      D.axle(canvas,drawing);
      const gaps=rimPairs.get(mode);
      for(const [k,{gap}] of drawing.pair.entries()){
        const n=Math.round(gap*1e7),sign=n<0?'−':n>0?'+':'';
        gaps[k].textContent=sign+Math.abs(n/1e7).toFixed(n&&Math.abs(n)<50?7:5);
        gaps[k].classList.toggle('low',n< -1);
      }
      canvas.setAttribute('aria-label',name+' at '+L.phase(frame)+' '+time(frame)+'. Stern '+gaps[0].textContent+', bow '+gaps[1].textContent+'.');
    }
    const {centre,totals}=wheels.summary;
    put('wheelNote','At rest, lowering the centre puts '+centre[level].below+' of 280 wheels through the deck at this detail. '+
      'Tilting corrects this initial overlap. Holding that tilt through both clips leaves '+
      totals[level].below.toLocaleString('en-US')+' of 35,840 wheel samples below the planks. Empire’s mounting rules are unknown.');
  }
  on('toWheels',()=>{$('wheelStudy').scrollIntoView();$('fore').focus({preventScroll:true});});
  on('toSection',()=>{$('stationControls').scrollIntoView();$('gun').focus({preventScroll:true});});
  on('fore',()=>{axle=1;paintWheels();});on('aft',()=>{axle=0;paintWheels();});
  on('wheelFire',()=>go(0));on('wheelReturn',()=>go(21));
  on('wheelPlay',play);
  on('wheelPrev',()=>go(frame-1));on('wheelNext',()=>go(frame+1));
  $('wheelFrame').addEventListener('input',()=>go((frame>=21?21:0)+Number($('wheelFrame').value)));
  // The paired player has one clip clock. Both sides keep the same
  // placement, aiming direction, station and detail when stepping.
  const duet=$('duet');
  let twins=[];
  function channels(key,id,index){
    if(!['current','room'].includes(key))return [];
    const ids=key==='current'?r.carriage.signals[id]?.[index][level]:null;
    return [0,1,2].map(j=>L.expand(ids?r.carriage.paths[ids[j]]:[],128));
  }
  function preparePair(){
    stop();
    twins=pair.map((key,order)=>{
      const side=order===0?'left':'right';
      const s=lookup(key).stations.find(t=>t.id===station.id);
      const index=view.index,scene=s.angles[index],path=r.pool[scene.tracks[level]];
      const rows=L.expand(path,128),wood=channels(key,s.id,index);
      const bands=$(side+'Bands');
      bands.replaceChildren();
      put(side+'Name',L.names[key]);
      const strips=[rows,...wood].map((values,i)=>{
        const strip=document.createElement('div'),name=document.createElement('span');
        const tape=document.createElement('div'),state=document.createElement('strong');
        name.textContent=['Barrel','Carriage','Rear wheels','Front wheels'][i];
        strip.className='strip';tape.className='tape';
        strip.append(name,tape,state);bands.append(strip);
        return {tape,state,values,cursor:document.createElement('b'),start:-1};
      });
      return {key,side,s,scene,rows,wood,strips};
    });
    put('duetTitle','No. '+station.id+' · '+rank(station));
    put('duetRead','Heel '+degree(heel)+'   /   Aim '+degree(bearing)+'   /   Offset '+format(tick)+'   /   Detail '+(level+1));
    duet.showModal();
    paintPair();
  }
  function paintPair(){
    if(!duet.open)return;
    const back=frame>=21,start=back?21:0,n=back?107:21;
    const matched=twins.every(t=>t.wood.length);
    for(const {key,side,s,scene,wood,strips} of twins){
      const point=L.witness(r,s,scene,level,frame,tick);
      const cut=$('follow').checked?L.section(r,key,s.id,view.index,level,frame,plan,tick):null;
      const parts=wood.map(rows=>L.contains(rows[frame],tick));
      const canvas=$(side+'Gun'),status=$(side+'State');
      status.textContent=point?'Metal contact':'Metal clear';
      status.classList.toggle('hot',!!point);
      canvas.setAttribute('aria-label',L.names[key]+' · '+L.phase(frame)+' '+time(frame)+' · '+status.textContent);
      D.section(canvas,r,{...view,scene,plan,frame,model:r.models[s.weight],point,parts,cut,truck:true});
      for(const row of strips){
        const {tape,state,values,cursor}=row;
        if(row.start!==start){
          const cells=values.slice(start,start+n).map(v=>{
            const cell=document.createElement('i');
            if(L.contains(v,tick))cell.className='hot';
            return cell;
          });
          tape.replaceChildren(...cells,cursor);
          row.start=start;
        }
        cursor.style.left=100*(frame-start+.5)/n+'%';
        const hot=L.contains(values[frame],tick);
        state.textContent=hot?'Touches':'Clear';
        state.classList.toggle('hot',hot);
      }
    }
    const hasWood=twins.some(t=>t.wood.length);
    put('pairCaption',L.phase(frame)+' · '+n+' recorded poses at 20 Hz. '+
      (matched?'Carriage and wheels cover the screens and stairs only.':
        hasWood?'Carriage measurements are available only for the original interior.':'The bars track barrel contacts only.'));
    flag('duetFire',!back);flag('duetReturn',back);
    put('duetPlay',playing?'Ⅱ Pause':'▶ Play');
    put('duetTime',time(frame));
    put('duetView',plan?'Side':'Above');
    $('duetFrame').max=String(n-1);$('duetFrame').value=String(frame-start);
    $('duetFrame').setAttribute('aria-valuetext',L.phase(frame)+' '+time(frame));
    $('duetPrev').disabled=frame===start;$('duetNext').disabled=frame===start+n-1;
  }
  on('both',preparePair);
  on('closePair',()=>duet.close());
  duet.addEventListener('close',()=>{stop();paint();});
  on('duetPlay',play);
  on('duetPrev',()=>go(frame-1));on('duetNext',()=>go(frame+1));
  on('duetFire',()=>go(0));on('duetReturn',()=>go(21));
  on('duetView',()=>{plan=!plan;paint();});
  $('duetFrame').addEventListener('input',()=>go((frame>=21?21:0)+Number($('duetFrame').value)));
  options('hull',r.hulls.map(h=>[h.key,L.names[h.key]]));
  $('hull').addEventListener('change',()=>{
    const key=$('hull').value,id=british(lookup(key))===british(hull)?station.id:null;
    active=-1;pair=null;choose(key,id);
  });
  $('gun').addEventListener('change',()=>{active=-1;choose(hull.key,Number($('gun').value));});
  $('detail').addEventListener('change',()=>{level=Number($('detail').value);active=-1;update();});
  $('shift').addEventListener('input',()=>position(Number($('shift').value)));
  $('pose').addEventListener('input',()=>go((frame>=21?21:0)+Number($('pose').value)));
  for(const id of ['line','ghost','truck','follow'])$(id).addEventListener('change',paint);
  on('about',()=>{$('method').open=true;});
  on('other',()=>{active=-1;choose(hull.key,L.other(hull,station).id);});
  on('swap',()=>choose(pair.find(k=>k!==hull.key),station.id));
  on('side',()=>{plan=false;paint();});on('plan',()=>{plan=true;paint();});
  on('level',()=>{active=-1;heel=0;bearing=0;update();});
  on('zero',()=>position(0));on('marker',()=>position(station.step));on('travel',()=>position(r.tickCount));
  on('fire',()=>go(0));on('back',()=>go(21));on('play',play);
  on('prev',()=>go(frame-1));on('next',()=>go(frame+1));
  on('jump',()=>{const first=L.where(view.path,tick).first;if(first!==null)go(first);});
  on('plot',event=>{
    const p=D.select($('plot'),event);
    if(p){frame=p.frame;position(p.tick);}
  });
  window.addEventListener('resize',()=>{if(view)paint();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  for(const [i,e] of examples.entries()){
    const btn=makeButton(e[0],()=>selectExample(i)),n=document.createElement('span');
    n.textContent=String(i+1).padStart(2,'0');btn.prepend(n);
    $('examples').append(btn);
  }
  buildAngles();
  $('waiting').hidden=true;
  $('content').hidden=false;
  put('stamp','Study '+hash.slice(0,12)+' · 20 Hz');
  const preset=location.hash.slice(1);
  const names=['screen','stair','rise','light',...(lookup('refit')?['fittings']:[]),'sight'];
  const initial=swedish?names.indexOf(preset):-1;
  selectExample(initial<0?0:initial);
  if(initial>=0||preset==='compare'||preset==='sight')preparePair();
  if(swedish&&preset==='wheels'){go(0);$('wheelStudy').scrollIntoView();}
  document.documentElement.dataset.ready='true';
})().catch(error=>{
  document.getElementById('content').hidden=true;
  const box=document.getElementById('waiting');
  box.hidden=false;
  box.textContent='Unable to check the study. Open the complete local file in a recent browser. '+error.message;
  console.error(error);
});
