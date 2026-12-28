'use strict';
(()=>{
  const data=JSON.parse(document.getElementById('data').textContent);
  const {training,states,sector,command,oneStep,timers,rally,contact,gunnery,gates}=moraleRules;
  const $=id=>document.getElementById(id);
  const put=(id,v)=>{$(id).textContent=v;};
  const val=id=>$(id).value;
  const tick=id=>$(id).checked;
  const set=(id,v)=>{$(id).value=String(v);};
  const show=(id,on)=>{$(id).hidden=!on;};
  const label=s=>s[0].toUpperCase()+s.slice(1).replaceAll('_',' ');
  const nation=key=>({united_states:'United States',poland_lithuania:'Poland–Lithuania',
    ottomans:'Ottoman Empire',maratha:'Maratha Confederacy'})[key]||label(key);
  const signed=v=>v===0?'0':v<0?'−'+Math.abs(v):'+'+v;
  const text=(tag,s,cls='')=>{
    const node=document.createElement(tag);node.textContent=s;node.className=cls;return node;
  };
  function row(id,values,cls=''){
    const tr=document.createElement('tr');tr.className=cls;
    values.forEach((v,i)=>{
      const tag=i?'td':'th',cell=text(tag,v instanceof Node?'':v);
      if(!i)cell.scope='row';
      if(v instanceof Node)cell.append(v);
      tr.append(cell);
    });
    $(id).tBodies[0].append(tr);
  }
  function options(id,pairs,selected){
    $(id).replaceChildren(...pairs.map(([v,s])=>new Option(s,v)));
    if(selected!==undefined)set(id,selected);
  }
  function metric(id,suffix=''){
    const n=Number(val(id));put(id+'Val',n+suffix);return n;
  }
  function shape(svg,tag,options,t=''){
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(options))node.setAttribute(k,v);
    node.textContent=t;
    svg.append(node);
  }
  const gold='#f4c871',pale='#dbeae3',rust='#a2462b',green='#176453';
  let theatre='land';
  const unit=()=>data.roster.find(u=>u.key===val('unit'));
  const display=u=>u.faction==='sweden'?'Österbottens':nation(u.faction);
  const side=()=>data.tables[theatre];
  const examples={
    land:[
      ['flank','Flank attack',{score:-3,angle:90,contact:'new',previous:'Steady'},
        'A new sideways contact can contribute its direction twice. Switch to Already listed to remove the arrival term. The Facing comparison changes only the direction values.'],
      ['horses','Horse against square',{unit:'euro_line_infantry_russia',score:2,shape:'square',previous:'Steady'},
        'The Russian line starts in square here. Switch to Line to see the continuing cavalry penalty. Try a new entry as well. The first training penalty can still apply in square.'],
      ['leadership','General lost',{score:4,loss:'recent',opponent:'none',previous:'Steady'},
        'Compare the same Swedish regiment with Disciplined on and off. The two death penalties are alternatives. Officer and NCO losses are outside this example.'],
      ['rally','Rally attempt',{previous:'Broken',score:0,hold:true,opponent:'none',episode:2,xp:3},
        'A counter of zero can still block the ordinary check. Untick the counter to see that check alone. The headcount test below can independently prevent recovery.']
    ],
    sea:[
      ['quarter','Quarter strength',{count:25,capacity:100,score:9},'Raise the gun count from 25 to 26. Both tables switch to the intermediate penalty.'],
      ['edge','At 60 percent',{count:42,capacity:70,score:5},'Compare 41, 42 and 43 operational guns. At exactly 42 this study leaves the rounding question open.'],
      ['admiral','Admiral lost',{count:70,capacity:70,score:3,loss:'dead'},'Compare the death effect with all guns still available. Then switch to Recently killed.']
    ]
  };
  function setUnit(){
    const u=unit();
    set('training',u.grade);
    $('discipline').checked=u.disciplined;$('eligible').checked=u.impetuous;
    $('alive').max=u.men;set('alive',Math.round(u.men*.4));
    put('unitNote',u.key+' · '+u.men+' men · '+label(u.grade)+' · '+(u.disciplined?'Disciplined':'Discipline flag off'));
  }
  function reset(mode,example=''){
    theatre=mode;
    const land=mode==='land';
    $('land').setAttribute('aria-pressed',String(land));$('sea').setAttribute('aria-pressed',String(!land));
    for(const k of ['landInputs','headcounts'])show(k,land);
    for(const k of ['seaInputs','shipRecovery'])show(k,!land);
    show('voices',land&&!!data.voices);show('soundLink',land&&!!data.voices);
    put('focus',land?'One opposing regiment':'One ship under pressure');
    put('commander',land?'General':'Admiral');
    put('lede',land?'What happens when horse reaches the flank? Compare the immediate shock with the pressure of staying in contact. Then change the regiment’s training or form square.':
      'A damaged ship can have enough guns in range yet lack the crew to work them. Compare how a declining battery can affect morale.');
    options('previous',side().DME.states.map(s=>[s.name,s.name]),land?'Shaken':'Steady');
    for(const [k,v] of Object.entries({unit:'Osterbottens',angle:0,aspect:5,shape:'line',opponent:'mounted',contact:'seen',
      score:land?4:5,xp:3,loss:'none',episode:1,table:'DME',capacity:70,count:40}))set(k,v);
    $('count').max=70;set('count',40);
    for(const id of ['hold','rear','mast','fire','double'])$(id).checked=false;
    $('break').checked=true;
    const saved=examples[mode].find(([id])=>id===example);
    $('examples').replaceChildren();
    for(const [id,title] of examples[mode]){
      const b=text('button',title);
      b.id='example-'+id;
      b.setAttribute('aria-pressed',String(id===example));
      b.onclick=()=>{reset(mode,id);$('example-'+id).focus({preventScroll:true});};
      $('examples').append(b);
    }
    put('story',saved?saved[3]:land?'Both tables start at the same final score of 3. The previous Shaken state holds in DarthMod. Move the opponent to a flank to change the comparison.':
      'Try an example or adjust the number of working guns directly.');
    if(saved){
      const params=saved[2];
      if(params.capacity)$('count').max=params.capacity;
      for(const [id,v] of Object.entries(params)){
        if(typeof v==='boolean')$(id).checked=v;
        else set(id,v);
      }
    }
    setUnit();
    redraw();
  }
  function map(){
    const svg=$('map');
    svg.replaceChildren();
    const square=val('shape')!=='line';
    const ratio=metric('aspect', ' ∶ 1'),a=metric('angle','°')*Math.PI/180,x=Math.sin(a),y=Math.cos(a);
    const opponent=val('opponent'),fresh=val('contact')==='new';
    const side=sector(x*40,y*40,ratio,1,square);
    put('direction',opponent==='none'?'No contact':label(side)+(square?' by rule':''));
    $('contact').disabled=opponent==='none';$('angle').disabled=opponent==='none';
    $('aspect').disabled=square;
    put('aspectVal',square?'Square':ratio+' ∶ 1');
    show('doubleLabel',fresh&&opponent!=='none'&&!square);
    const cx=194,cy=116,r=95;
    for(const radius of [57,95])shape(svg,'circle',{cx,cy,r:radius,fill:'none',stroke:'#538078','stroke-dasharray':'3 4'});
    shape(svg,'text',{x:10,y:21,fill:pale,'font-size':12},'FRONT ↑');
    shape(svg,'text',{x:10,y:221,fill:pale,'font-size':12},'REAR ↓');
    if(!square){
      const rx=r*ratio/Math.hypot(ratio,1),ry=r/Math.hypot(ratio,1);
      for(const s of [-1,1])shape(svg,'line',{x1:cx-rx,y1:cy+s*ry,x2:cx+rx,y2:cy-s*ry,stroke:'#759e8d'});
    }
    const w=square?66:118,h=square?66:w/ratio;
    shape(svg,'rect',{x:cx-w/2-4,y:cy-h/2-4,width:w+8,height:h+8,fill:'#0f352e',stroke:'#82aa9c',rx:3});
    const cols=square?12:23,rows=square?12:3;
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      if(square&&i>1&&i<cols-2&&j>1&&j<rows-2)continue;
      shape(svg,'circle',{cx:cx-w/2+w*i/(cols-1),cy:cy-h/2+h*j/(rows-1),r:1.8,fill:j===0?gold:pale});
    }
    if(opponent!=='none'){
      const group=document.createElementNS('http://www.w3.org/2000/svg','g');
      group.setAttribute('transform','translate(194 116) rotate('+val('angle')+')');
      svg.append(group);
      const n=opponent==='mounted'?7:11;
      for(let j=0;j<n;j++){
        const pos=56*(j/(n-1)-.5);
        shape(group,'rect',{x:pos-2,y:-105,width:4,height:n===7?13:7,rx:1.5,fill:gold});
      }
      shape(group,'path',{d:'M0 -89V-74 M-5 -79L0 -73L5 -79',stroke:gold,fill:'none','stroke-width':2.5});
    }
    const u=unit();
    const edits=[];
    if(u.grade!==val('training'))edits.push('training');
    if(u.disciplined!==tick('discipline'))edits.push('discipline');
    if(u.impetuous!==tick('eligible'))edits.push('promotion');
    put('gradeNote',edits.length?'Hypothetical change to '+edits.join(' and ')+'. Select a regiment to restore its recorded values.':
      'These are the regiment’s recorded training and discipline settings. Change one to isolate its effect.');
    return {mounted:opponent==='mounted',grade:val('training'),side,square,fresh,double:tick('double')&&fresh&&!square};
  }
  function battery(){
    const svg=$('battery');svg.replaceChildren();
    const capacity=Number(val('capacity'));
    $('count').max=capacity;
    const working=metric('count');
    put('fraction',working+' of '+capacity+'  ·  '+Number((working/capacity*100).toFixed(1))+'%');
    const columns=capacity===24?12:capacity===70?14:20;
    const nrows=capacity/columns;
    for(let n=0;n<capacity;n++)shape(svg,'circle',{cx:24+(n%columns)*340/(columns-1),cy:34+Math.floor(n/columns)*111/(nrows-1),
      r:6,fill:n<working?gold:'none',stroke:n<working?gold:'#82aa9c','stroke-width':1.5});
    const mixed=gunnery(side().DME,working,capacity).length>1;
    put('sensitivity',mixed?'Exactly 60%. Rounding can affect this comparison. Both possible results are shown.':
      working*4<=capacity?'A quarter or less of the reference guns are working. The larger penalty applies.':
      working*5<capacity*3?'Between 25% and 60% of the guns are working. The intermediate penalty applies.':
      'More than 60% are working. This comparison contributes no penalty.');
  }
  function calculate(t,scenario){
    const land=t.land;
    const officer=command(t,val('loss'),land&&tick('discipline'));
    const terms=[[land?'General':'Admiral',officer]];
    let alternatives=[0];
    if(land){
      if(val('opponent')!=='none'){
        const c=contact(t,scenario);
        terms.push(['New direction',c.arrival],['Flank or rear',c.ongoing],['First mounted contact',c.impact],['Fighting cavalry',c.horse]);
      }
    }else{
      alternatives=gunnery(t,+val('count'),+val('capacity'));
      terms.push(['Rear attack',tick('rear')?t.stern:0],['Fire',tick('fire')?t.fire:0],['Dismasted',tick('mast')?t.mast:0]);
    }
    const sum=terms.reduce((n,[,v])=>n+v,+val('score'));
    const scores=alternatives.map(v=>sum+v);
    const moves=scores.map(score=>oneStep(t,val('previous'),score,{holding:tick('hold'),
      impetuous:tick('eligible'),canBreak:tick('break')}));
    if(!land)terms.unshift(['Operational guns',alternatives.map(signed).join(' or ')]);
    return {terms,scores,moves};
  }
  const explain={counter:'A nonnegative counter blocks this ordinary comparison.',
    eligibility:'A separate flag blocks promotion to Impetuous.',
    breakCheck:'A separate check blocks the move to Broken.',equal:'Exactly at the limit. The state holds.',
    inside:'Within the current band.',above:'Above the upper limit.',below:'Below the lower limit.'};
  const unique=values=>[...new Set(values)];
  function next(r){return unique(r.moves.map(o=>o.next||'Outside table')).join(' or ');}
  function drawOutcome(scenario){
    const isLand=theatre==='land',p=val('previous');
    show('counterLabel',['Broken','Wavering'].includes(p));show('eligibleLabel',isLand&&p==='Eager');
    show('breakLabel',isLand&&p==='Wavering');
    const score=metric('score');
    const results=Object.values(side()).map(t=>calculate(t,scenario));
    const panel=$('prediction');
    panel.replaceChildren();
    for(const [i,r] of results.entries()){
      const box=text('div','',i?'sheet':'sheet hit');
      box.append(text('small',(i?'Patch 2':'DarthMod')+'  ·  '+r.scores.join(' or '),'eyebrow'),
        text('strong',next(r),'hero'),text('p',unique(r.moves.map(x=>explain[x.reason])).join(' ')));
      panel.append(box);
    }
    const descriptions={Broken:'An early route check can override this case. A score below the lower limit may leave the named table even if the counter still holds.',
      Wavering:'Use the counter value at the comparison. An earlier stage can also clamp a low score during Wavering.',
      Eager:isLand?'A separate eligibility flag controls promotion to Impetuous.':'Eager is the top ordinary naval state.'};
    put('reason',descriptions[p]||'One visit moves at most one ordinary level. The previous state matters wherever the bands overlap.');
    $('compare').tBodies[0].replaceChildren();
    row('compare',['Before effects',score,score]);
    for(const [i,[label]] of results[0].terms.entries())row('compare',[label,...results.map(r=>{
      const v=r.terms[i][1];return typeof v==='number'?signed(v):v;
    })]);
    row('compare',['After effects',...results.map(r=>r.scores.join(' or '))]);
    if(isLand){
      const trial=calculate({...side().DME,direction:side().patch2.direction},scenario);
      put('testNote','Facing Both keeps DarthMod’s training and horse effects and restores the two Patch 2 direction values. Here it gives '+trial.scores[0]+' → '+next(trial)+'.');
    }else put('testNote','A 70-gun example crosses the first threshold between 17 and 18 working guns. Compare 41, 42 and 43 for the second threshold.');
    const selected=val('table');
    $('limits').tBodies[0].replaceChildren();
    const pct=v=>100*(v+90)/130;
    for(const {name,lower,upper} of side()[selected].states){
      const track=text('div','','ruler'),band=text('i','');
      band.style.left=pct(lower)+'%';band.style.width=(pct(upper??40)-pct(lower))+'%';track.append(band);
      for(const s of results[selected==='DME'?0:1].scores){
        const mark=text('b','');mark.style.left=pct(s)+'%';track.append(mark);
      }
      row('limits',[name,track,lower,upper??'—'],name===p?'active':'');
    }
  }
  function recovery(){
    const xp=metric('xp'),d=side().DME;
    const tables=[d,side().patch2,{...d,broken:180}];
    const counters=tables.map(t=>timers(t,xp));
    $('times').tBodies[0].replaceChildren();
    row('times',['Wavering',...counters.map(c=>c.waver)]);
    row('times',['Broken',...counters.map(c=>c.broken)]);
    put('waiting','DarthMod reaches zero at experience '+Math.ceil(d.broken/20)+'. A counter at zero still needs one eligible decrement to go negative. The 180 trial separates all ten levels. Whether recovery follows depends on other checks.');
    const plot=$('counterPlot');plot.replaceChildren();
    const x=i=>38+i*43,y=n=>178-n*.22;
    const print=(x,y,v,fill,anchor='middle')=>shape(plot,'text',{x,y,fill,'font-size':12,'text-anchor':anchor},v);
    for(const n of [0,180,300,600]){
      shape(plot,'line',{x1:38,x2:425,y1:y(n),y2:y(n),stroke:'#c8d6cc'});
      print(30,y(n)+4,n,'#435e58','end');
    }
    shape(plot,'line',{x1:x(xp),x2:x(xp),y1:35,y2:183,stroke:'#6d837d','stroke-dasharray':'4 4'});
    const colors=[green,'#687875',rust];
    for(const [n,t] of tables.entries()){
      const points=Array.from({length:10},(_,i)=>[x(i),y(timers(t,i).broken)]);
      shape(plot,'polyline',{points:points.map(p=>p.join(',')).join(' '),stroke:colors[n],'stroke-width':2.8,fill:'none'});
      const at=n*142+37;
      shape(plot,'circle',{cx:at,cy:16,r:4,fill:colors[n]});
      print(at+10,20,['DarthMod','Patch 2','Trial'][n],colors[n],'start');
      shape(plot,'circle',{cx:x(xp),cy:points[xp][1],r:n===2?3.5:5,fill:colors[n]});
    }
    for(let n=0;n<=9;n++)print(x(n),198,n,'#435e58');
    print(228,219,'Experience','#435e58');
    if(theatre==='sea')return;
    const n=metric('alive'),u=unit();
    const r=rally(u.men,n,+val('episode'));
    put('strength',display(u)+' · '+n+' of '+u.men);
    put('floor',r.floor===null?'This path rejects a third or later entry into routing.':
      'Minimum in this example is '+r.floor+' living men. '+(r.possible?'The headcount check passes.':'The headcount check fails.'));
    put('neighbour','In a separate nearby-unit check, the current multiplier is '+(tick('discipline')?'one half for a disciplined unit.':'one third without discipline.')+' It applies to a computed value. It is not a headcount ratio.');
  }
  function sound(){
    const v=data.voices;
    if(!v)return;
    const bank=v.armies[+val('army')][1];
    const selected=+val('role');
    if($('role').dataset.bank!==bank){
      options('role',v.roles.flatMap((name,index)=>bank==='uk'&&index===0?[]:[[index,name]]),
        bank==='uk'&&!selected?1:selected);
      $('role').dataset.bank=bank;
    }
    const role=+val('role');
    const polls=+val('polls');
    put('pollsVal',(polls*.52).toFixed(2)+' s');
    const calls=gates(states.flatMap((name,i)=>Array.from({length:polls},(_,j)=>({ms:(i*polls+j)*520,name}))));
    $('sequence').replaceChildren();$('cueTable').tBodies[0].replaceChildren();
    for(const [i,name] of states.entries()){
      const event=calls.find(c=>c.name===name),block=text('div','',event?'tick yes':'tick');
      block.append(text('b',name),text('span',event?(event.ms/1000).toFixed(2)+' s':'Skipped'));
      $('sequence').append(block);
      const cue=bank+'_'+role+'_'+(i+1);
      row('cueTable',[name,text('span',cue,'code'),(v.frames[cue]/44100).toFixed(2)+' s',
        v.events?.[bank+'_'+(i+1)]||'Unavailable']);
    }
    put('calls',calls.length+' of 7 calls accepted. '+(calls.length<7?'A level can pass too quickly to be heard.':'All seven levels last long enough for this sequence.'));
    const share=v.armies.filter(([,b])=>b===bank).length;
    put('bankNote','Bank '+bank+' serves '+share+(share===1?' army.':' armies.')+' Longest recording across all '+Object.keys(v.frames).length+
      ' choices is '+v.longest.toFixed(2)+' s. The minimum gap is measured between accepted readings.');
  }
  function redraw(){
    if(theatre==='land')drawOutcome(map());
    else{battery();drawOutcome(null);}
    recovery();
  }
  options('training',training.map(k=>[k,label(k)]));
  options('unit',data.roster.map(u=>[u.key,u.faction==='sweden'?'Sweden · Österbottens':nation(u.faction)]));
  for(const r of data.grades)row('roster',[label(r.grade),r.rows,r.discipline,r.impetuous]);
  put('totals',data.flags[0]+' of '+data.rows+' rows carry the discipline flag. '+data.flags[1]+
    ' have the separate Impetuous flag. The two counts overlap. There are '+data.distinct+' distinct keys.');
  put('invalid','One row, Highland Infantry, reads “'+data.invalid[0].grade+'”. The spelling trial substitutes “well_trained”. It leaves every other field intact.');
  $('manifest').href='../morale/'+data.version+'/manifest.json';
  put('checks',data.steps.toLocaleString('en-US')+' comparisons · '+data.roster.length+' national representatives · six training levels');
  if(data.voices){
    const v=data.voices;
    options('army',v.armies.map(([s],i)=>[i,s]),v.armies.findIndex(([s])=>s==='Sweden'));
    options('role',v.roles.map((s,i)=>[i,s]),1);set('polls',6);
    if(v.ocr){
      show('reading',true);
      const title={mixed:'Mixed pairs',pairs:'Two regular labels',retry10:'10 px with larger retry'};
      for(const r of v.ocr)row('recognition',[title[r.group]||r.group.slice(4)+' px single',r.before+'/'+r.count,r.after+'/'+r.count]);
    }
    sound();
  }
  $('land').onclick=()=>reset('land');
  $('sea').onclick=()=>reset('sea');
  $('reset').onclick=()=>reset(theatre);
  document.addEventListener('input',ev=>{
    if(ev.target.closest('#voices')){sound();return;}
    if(ev.target.closest('#orders')){
      for(const b of $('examples').children)b.setAttribute('aria-pressed','false');
      put('story','Custom example. The comparison uses the current settings below.');
    }
    if(ev.target.id==='unit')setUnit();
    if(ev.target.id==='capacity')$('count').max=val('capacity');
    redraw();
  });
  reset(theatre);
})();
