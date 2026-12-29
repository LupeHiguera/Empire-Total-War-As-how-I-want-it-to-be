'use strict';
(()=>{
  const $=k=>document.getElementById(k),put=(id,t)=>{$(id).textContent=t;};
  const {status,report,cards,pairs,groups}=JSON.parse($('data').textContent);
  const modes={
    private:['01 · Check the private card','Same motion commands',
      'The original is still available. The second card uses a private reference to the same movement list. Use a clean DarthMod battle as the first baseline.',
      'Compare officers, muskets, flag, drummer, march, turn, ranks and two volleys. Stop on missing equipment or a broken posture. A visual match cannot prove that a private table loaded.'],
    steady:['02 · Steadier hands','One high guard variation changes',
      'M02 replaces high guard 3 with high guard 1. Both cards keep a vertical option and three distinct choices. The ready loops stay 2.70 seconds long.',
      'Watch the left hand as the musket comes up and the right boot as the soldier takes aim. Repeat with a 90° turn. Look from the soldier’s side.'],
    high:['03 · High guard and turns','High guard replaces vertical guard',
      'M03 keeps the two other poses from M02. The largest calculated hand gap falls further at several joins. This also removes the upright option.',
      'Check the first step into a 45° or 90° turn. Watch the angle of the stock as the men start moving. The musket can rotate farther here, even when aiming looks better.'],
    charge:['04 · Charge transition','Charge blend setting 0.25 → 0.50',
      'All five charge commands change the blend setting. Both cards use the same animations, speed, charge distance and damage values.',
      'Give each line the same explicit charge from the same distance. Mark the first run, change of posture, first contact and first strike. Check for sliding or an abrupt change of pace.'],
    march:['05 · Trained march','Two walk choices → five',
      'Each of the first three trained walking slots gets three more installed movements. The two jog slots stay the same.',
      'Compare adjacent men on level ground, then halt and turn the line 90°. Watch the stride, repeated poses, feet and time to resume movement. Running may select different slots.'],
    shot:['06 · Shot transition','Firing blend setting 0.50 → 0',
      'The standing and kneeling shot settings change together. The firing rule and timing fields are unchanged.',
      'Look at the shoulder and muzzle where aim becomes recoil. Compare the same posture, drill, target and two cycles. An abrupt snap is a regression even if the first flash seems earlier.'],
    load:['07 · Standing reload','Preparation blend setting 0.65 → 0.25',
      'Both standing reload preparations change together. Their nominal clip lengths and ammunition stay fixed.',
      'Compare the same standing posture. Watch how the stock comes off the shoulder after the shot. Mark the first ramrod stroke and next flash. If the line kneels, use the kneeling comparisons.'],
    short:['08 · Short kneeling stroke','Only the return clip changes',
      'Both use 5.50 s preparation and a 0.40 s stroke. The return drops from 3.20 s to 1.50 s. The measured body gap after the stroke drops from 0.35275 to 0.00013 clip units.',
      'Use a line that actually kneels. Follow the hands, ramrod and feet just after the stroke. Count repeats. Record the next discharge separately.'],
    long:['09 · Long kneeling stroke','Only the preparation clip changes',
      'Both use a 1.10 s stroke and 3.20 s return. The preparation changes from 5.50 s to 14.50 s. The body gap before the stroke drops from 0.35272 to 0.00001 clip units.',
      'Watch for a pause before the ramrod, foot movement and mismatched equipment sounds. A closer join can come with a longer wait. Only score a kneeling reload.'],
    stroke:['10 · Compare ramrods','Short stroke → long stroke',
      'Only the single allowed kneeling stroke changes, from 0.40 s to 1.10 s. Both use the same 5.50 s preparation and 3.20 s return.',
      'Check a kneeling cycle, the ramrod in the hand, repeated strokes and nearby sounds. A short stroke can repeat. Neither time sets the combat reload countdown.']
  };
  const state={mode:'center',slot:'COMBAT_READY_TO_AIM',metric:1,phase:0};
  function node(parent,type,label,cls=''){
    const item=document.createElement(type);
    item.className=cls;item.textContent=label;parent.appendChild(item);return item;
  }
  const choose=(key,t)=>document.querySelectorAll('[data-'+key+']').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset[key]===t)));
  const pairFor=key=>pairs.find(p=>p.key===key)||pairs[1];
  const current=()=>pairFor($('pair').value);
  const format=n=>n.toLocaleString('en-US');
  const lineupTips=[
    ['Halt, aim and turn','Keep the original on the left. Follow the left hand as all four lines raise their muskets. Turn them 90° and watch the stocks and first steps on the right.','steady'],
    ['March into a charge','March in parallel on flat ground. Compare the gait on the two outer cards, then use the same charge order for the first two. Mark the first switch to a run.','charge'],
    ['Fire twice from a halt','Look for a snap at the shoulder on M06. On M07 follow the hands immediately after the flash. Score standing reloads separately from any kneeling ones.','shot'],
    ['Watch two ramrod returns','Watch the two short strokes on the left first. On the right, compare the time before the ramrod comes up. If no one kneels, switch to G3.','short']
  ];
  function pickLayout(name){
    $('group').hidden=name!=='group';$('single').hidden=name!=='single';
    choose('show',name);
  }
  let selected=0;
  function showGroup(index){
    selected=index;
    pickLayout('group');choose('look',String(index));
    const g=groups[index],n=g.ids.length,rows=g.ids.map(i=>cards[i]);
    const [command,what,pair]=lineupTips[index];
    try{history.replaceState(null,'','#g'+(index+1));}catch{/* Local history may be disabled. */}
    put('loadGroup',status.presets?g.name:'Manual · '+g.title);
    put('men',format(n*300)+' vs '+format(n*300)+' men');
    put('bavaria','Bavarian line infantry · '+n+' units facing Sweden');
    $('formation').replaceChildren();
    for(const [i,c] of rows.entries()){
      const item=node($('formation'),'div','');
      node(item,'strong',c.code+' '+c.title);
      node(item,'span','Position '+(i+1)+' · '+c.price[0]);
    }
    put('funds','Sweden from left to right · '+format(10000-rows.reduce((v,c)=>v+c.price[0],0))+' of 10,000 left at the first prices');
    put('command',command);put('watchGroup',what);
    const seen=status.last?.previews?.find(v=>v.id===index);
    put('groupEvidence',seen?seen.expected?'Group replay identified. Strength, drill and flag fields match.':'Check the saved group strengths, drills and flags.':'No verified recording of this preview yet.');
    const p=pairFor(pair);
    put('follow','Isolate '+cards[p.a].code+' vs '+cards[p.b].code+' →');
    $('follow').onclick=()=>switchPair(pair,true);
    document.querySelectorAll('#cards button').forEach((btn,i)=>btn.classList.toggle('chosen',g.ids.includes(i)));
  }
  function switchPair(k,go=false,keepLink=false){
    pickLayout('single');
    const p=pairFor(k);
    $('pair').value=p.key;
    if(!keepLink&&location.hash!=='#'+p.key){
      try{history.replaceState(null,'','#'+p.key);}catch{/* Some local viewers disable history. */}
    }
    choose('pick',p.key);$('loads').replaceChildren();
    for(const [i,card] of [cards[p.a],cards[p.b]].entries()){
      const box=node($('loads'),'div','','load'),ribbon=node(box,'div','','ribbon');
      node(ribbon,'small',i?'B · Next battle':'A · First battle');
      node(ribbon,'span','300 men  /  3 ranks');
      node(box,'b',status.presets?card.name:card.code+' · '+card.title);
      node(box,'p','Price '+card.price[0]+' · '+format(10000-card.price[0])+' left of 10,000');
    }
    const [_,change,expected,check]=modes[p.key];
    put('change',change);put('expected',expected);put('check',check);
    $('instead').hidden=!['short','long','stroke'].includes(p.key);
    $('measure').href='../../research/movement/track/index.html#'+p.key;
    document.querySelectorAll('#cards button').forEach((btn,i)=>btn.classList.toggle('chosen',i===p.a||i===p.b));
    const r=status.last?.groups?.find(g=>g.key===p.key);
    put('replayState',r?r.match?'Measured setup fields match. Check actual poses.':'Setup differences need review.':
      'No matched session evidence for this pair.');
    if(['high','steady'].includes(p.key)){
      $('metric').value=p.key==='high'?'4':'1';
      $('action').value=p.key==='high'?'COMBAT_READY_TURN_LEFT_90':'COMBAT_READY_TO_AIM';
      render();
    }
    if(go)$('trial').scrollIntoView({block:'start'});
  }
  const labNames=['M01 Control','M02 Steady','M03 High'],colors=['#f9cd77','#9ee2dc','#f6a994'];
  const labels=['Body','Hands','Feet','Weapon','Rotation'];
  const poses=['High guard','High guard 1','High guard 2','High guard 3','High guard 4','Vertical guard'];
  const number=(v,i)=>i===4?v.toFixed(2)+'°':v.toFixed(5);
  function graph(action,rows){
    const svg=$('plot'),m=state.metric;
    svg.replaceChildren();
    const paint=(tag,attributes,txt='')=>{
      const item=document.createElementNS('http://www.w3.org/2000/svg',tag);
      for(const [k,v] of Object.entries(attributes))item.setAttribute(k,v);
      item.textContent=txt;svg.appendChild(item);return item;
    };
    const scale=Math.max(.001,...rows.map(r=>r.worst[m]))*1.16;
    const small={fill:'#c2d2db','font-size':14,'font-family':'Segoe UI, Arial, sans-serif'};
    if(action.into){
      for(const [i,row] of rows.entries()){
        const y=40+i*72,w=382*row.worst[m]/scale;
        paint('text',{x:1,y:y+5,...small,'font-size':18},labNames[i]);
        paint('rect',{x:145,y:y-11,width:382,height:22,rx:4,fill:'#284762'});
        paint('rect',{x:145,y:y-11,width:w,height:22,rx:4,fill:colors[i]});
        paint('text',{x:642,y:y+6,...small,'font-size':19,'text-anchor':'end',fill:colors[i]},number(row.worst[m],m));
      }
    }else{
      const X=i=>77+555*i/(report.frames-1),Y=v=>201-179*v/scale;
      for(let k=0;k<=4;k++){
        const v=k*scale/4,y=Y(v);
        paint('line',{x1:73,x2:637,y1:y,y2:y,stroke:'#436078'});
        paint('text',{x:63,y:y+5,'text-anchor':'end',...small},m===4?v.toFixed(1)+'°':v.toFixed(3));
      }
      for(const i of [0,10,20,30,40,50,54])paint('text',{x:X(i),y:225,...small,'text-anchor':'middle'},(i/20).toFixed(1));
      const phase=state.phase;
      paint('path',{d:'M'+X(phase)+' 12V204',stroke:'#9db4c9','stroke-width':1.2,'stroke-dasharray':'3,4'});
      for(const [i,row] of rows.entries()){
        const curve=row.byFrame.map((r,index)=>X(index)+','+Y(r[m])).join(' ');
        paint('polyline',{points:curve,fill:'none',stroke:colors[i],'stroke-width':[4,3,2.5][i],
          'stroke-dasharray':['none','10 4','3 4'][i],'stroke-linejoin':'round'});
        paint('circle',{cx:X(phase),cy:Y(row.byFrame[phase][m]),r:6-i,fill:colors[i],stroke:'#12324e'});
      }
    }
    const desc=rows.map((r,i)=>labNames[i]+' '+number(r.worst[m],m)).join(', ');
    svg.setAttribute('aria-label',labels[m]+' maximum gaps. '+desc);
    $('legend').replaceChildren();
    if(!action.into)for(const [i,r] of rows.entries()){
      const text=node($('legend'),'span',''),dot=node(text,'i','');
      dot.style.background=colors[i];
      node(text,'span',labNames[i]+'  '+number(r.byFrame[state.phase][m],m));
    }
    $('legend').hidden=action.into;$('scrub').hidden=action.into;
    put('time',(state.phase/report.hz).toFixed(2)+' s');
    put('readout',action.into?'The preceding movement ends where the ready pose begins. Each bar is the largest of three possible gaps.':
      'Each line shows the largest gap across three possible poses if the soldier leaves ready at that instant. Equal curves overlap. The times describe the ready loop.');
  }
  function render(){
    state.metric=Number($('metric').value);state.slot=$('action').value;state.phase=Number($('phase').value);
    choose('mode',state.mode);choose('slot',state.slot);
    const a=report.data.find(r=>r.id===state.slot),rows=a[state.mode],m=state.metric;
    put('plotHeading',a.into?a.name+' → ready':'Ready → '+a.name.toLowerCase());
    put('units',m===4?'Musket rotation in degrees':'Gap in clip units');
    put('kind',[
      'The root mean square distance across 22 body joints. The musket is measured separately.',
      'The larger of the two distances between corresponding hand positions.',
      'The larger of the two foot distances at the join. Check for visible sliding in a clip.',
      'The distance between the two weapon attachment positions. The tip can travel farther.',
      'The shortest change in orientation of the weapon attachment, including roll.'
    ][m]);
    const v=report.results[state.mode].changes[0][m];
    put('recommend','M01 → M02 · '+v.smaller+' smaller, '+v.same+' equal, '+v.larger+' larger');
    put('risk',[
      'Body averages can hide a larger hand or boot movement. Inspect each separately.',
      'M02 keeps the vertical guard. M03 replaces it. Inspect the feet and turns before choosing.',
      'The largest increase on M02 is '+v.increase.toFixed(5)+' units. With hips aligned all 22 maxima increase. Using stored positions only five increase.',
      'Changing the hand position alone may leave the weapon attachment gap unchanged.',
      'M03 adds up to 9.05° on four turns and one advance. Try the 90° left turn.'
    ][m]);
    graph(a,rows);
    const table=$('numbers');table.replaceChildren();
    for(const [i,values] of [['Card',...labels],...rows.map((r,i)=>[labNames[i],...r.worst])].entries()){
      const line=node(table,'div','','numbers');
      for(const [j,value] of values.entries()){
        const cell=node(line,'span','',j===m+1?'selected':'');
        if(i&&j)node(cell,'b',labels[j-1]);
        cell.append(i&&j?number(value,j-1):String(value));
      }
    }
    put('peakHeading',['Body','Hand','Foot','Musket position','Musket rotation'][m]+' · which pose to watch');
    put('peakHint',a.into?'Each entrance uses the first ready frame.':'Select a time to inspect it on the graph.');
    const positions=$('peaks');positions.replaceChildren();
    for(const [i,row] of rows.entries()){
      const {guard,frame,side,horizontal,vertical}=row.peaks[m];
      const item=node(positions,'div','');
      node(item,'strong',labNames[i]+' · '+poses[guard]);
      if(side)node(item,'p',side+(m===1?' hand':' foot')+' · Horizontal '+horizontal.toFixed(5)+' · Vertical '+vertical.toFixed(5));
      if(!a.into){
        const b=node(item,'button','Peak at '+(frame/report.hz).toFixed(2)+' s ↑');
        b.setAttribute('aria-label',labNames[i]+' peak at '+(frame/report.hz).toFixed(2)+' seconds');
        b.onclick=()=>{
          $('phase').value=frame;state.phase=frame;graph(a,rows);
          $('plot').scrollIntoView({block:'center'});$('phase').focus({preventScroll:true});
        };
      }
    }
    put('method',(state.mode==='center'?'Horizontal hip movement is subtracted from each pose. Height and facing stay intact.':
      'All positions use the coordinates in each clip. Changes in root placement can dominate a turn.')+
      ' Values include all candidate poses and sampled times at this join, before blending. No engine timing is inferred.');
  }
  for(const p of pairs)$('pair').add(new Option(modes[p.key][0],p.key));
  $('pair').onchange=()=>switchPair($('pair').value);
  $('instead').onclick=()=>switchPair('load',true);
  for(const btn of document.querySelectorAll('[data-pick]'))btn.onclick=()=>switchPair(btn.dataset.pick);
  for(const btn of document.querySelectorAll('[data-show]'))btn.onclick=()=>btn.dataset.show==='group'?showGroup(selected):switchPair(current().key);
  for(const btn of document.querySelectorAll('[data-look]'))btn.onclick=()=>showGroup(+btn.dataset.look);
  for(const btn of document.querySelectorAll('[data-mode]'))btn.onclick=()=>{state.mode=btn.dataset.mode;render();};
  for(const btn of document.querySelectorAll('[data-slot]'))btn.onclick=()=>{$('action').value=btn.dataset.slot;render();};
  for(const [i,a] of report.data.entries()){
    a.id=a.slot+(a.slot==='COMBAT_READY_ADVANCE'?i:'');
    $('action').add(new Option(a.into?a.name+' → ready':'Ready → '+a.name.toLowerCase(),a.id));
  }
  $('action').value=state.slot;
  for(const id of ['action','metric'])$(id).onchange=render;
  $('phase').oninput=render;
  for(const [i,choice] of report.choices.entries()){
    const list=node($('pool'),'div','');node(list,'strong',labNames[i]);
    for(const k of choice)node(list,'p',poses[k]);
  }
  for(const c of cards){
    const b=node($('cards'),'button','');
    node(b,'b',c.code+' · '+c.title);
    node(b,'small','Price '+c.price.join(' / '));
    node(b,'small',status.presets?c.name:'Select by price and title');
    const p=pairs.find(p=>p.b===c.id)||pairs.find(p=>p.a===c.id);
    b.onclick=()=>switchPair(p.key,true);
  }
  put('how','After a clean DarthMod baseline, try M00 and M01 in separate fresh battles first. Late · Grassy Flatlands I · Dry · 300 per unit · three ranks · equal experience. '+
    (status.presets?'Load one setup per battle.':'Select each lineup manually.')+' Keep the same route and camera. No need to run every pair.');
  put('identity','The first price follows the observed 10,000-fund setup. The second is the alternate database cost. Confirm the unit in the lobby. M00 is the original Österbottens. The private pack adds eleven cards. Never combine it with separate motion, firing, equipment or casualty trials.');
  const last=status.last;
  put('kit','Kit '+status.revision);
  put('last',last?({
    observed:'New recordings identified for '+[...(last.seen||[]).map(i=>cards[i].code),...(last.previews||[]).map(p=>'G'+(p.id+1))].join(', ')+'.',
    interrupted:'The last attempt did not close cleanly. Check recovery before continuing.',
    unverified:'The session has no verified matching receipt for this version.',
    'no-recording':'No unambiguous new lineup recordings were associated with the session.',
    unreadable:'History could not be checked. Earlier results are withheld.'
  })[last.state]:'No movement session is associated with this build yet.');
  for(const id of last?.warnings||[])node($('seen'),'div',cards[id].code+' · Check strength, drill and flag fields.');
  for(const g of last?.previews||[])node($('seen'),'div',groups[g.id].name+' · Group preview only · '+(g.expected?'Expected strengths, drills and flags':'Check setup'));
  for(const g of last?.groups||[]){
    const p=pairFor(g.key);
    node($('seen'),'div',cards[p.a].code+' / '+cards[p.b].code+' · '+(g.match?'Setup matches':'Check setup')+
      ' · Orders '+g.orders+' · Time controls '+g.clock);
  }
  const initial=location.hash.slice(1);
  const section=['guard','recordings','roster','trial'].includes(initial);
  const group=/^g[1-4]$/.test(initial);
  switchPair(initial,false,section||group);render();
  if(group)showGroup(+initial[1]-1);
  if(section)$(initial).scrollIntoView();
})();
