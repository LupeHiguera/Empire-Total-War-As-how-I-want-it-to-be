'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const text=(id,s)=>{$(id).textContent=s;};
  function add(parent,tag,content,cls){
    const el=document.createElement(tag);
    if(content!==undefined)el.textContent=content;
    if(cls)el.className=cls;
    parent.append(el);
    return el;
  }
  const labels=['Already formed','Wait for all','Ready ranks','Clear the file'];
  const letters=['A','B','C','D'],ranks=['I','II','III'];
  const t=n=>n===null?'—':(n/10).toFixed(1)+' s';
  const name=id=>'Rank '+ranks[Math.floor(id/12)]+' · file '+(id%12+1);
  function table(id,headers,rows){
    const box=$(id);box.replaceChildren();
    const table=add(box,'table'),head=add(add(table,'thead'),'tr'),body=add(table,'tbody');
    for(const h of headers)add(head,'th',h).scope='col';
    for(const cells of rows){
      const row=add(body,'tr');
      for(const value of cells){
        const cell=add(row,'td');
        if(Array.isArray(value))for(const s of value)add(cell,'span',s);
        else cell.textContent=value;
      }
    }
  }
  const keys=['target','travel','order','files','rank','loading','crew','risk'];
  const scenes=[...document.querySelectorAll('[data-scene]')];
  const values=()=>Object.fromEntries(keys.map(k=>[k,
    k==='risk'?$(k).checked:['travel','loading','rank'].includes(k)?Number($(k).value):$(k).value]));
  let plan,at,who,config;
  const line=()=>plan.rows[at];
  const cards=labels.map((label,j)=>{
    const card=add($('boards'),'article',undefined,'board');
    const heading=add(card,'h3');add(heading,'span',letters[j],'mark');heading.append(label);
    const numbers=add(card,'div',undefined,'total');
    const left=add(numbers,'span'),count=add(left,'b');left.append(' / 36 fired');
    const right=add(numbers,'span'),first=add(right,'strong');right.append('First flash');
    const buttons=[],times=[];
    for(const rank of ranks){
      const row=add(card,'div',undefined,'row');
      add(row,'span',rank,'rank');
      const files=add(row,'div',undefined,'files');
      for(let i=0;i<12;i++){
        const id=buttons.length;
        const btn=add(files,'button',undefined,'soldier');
        add(btn,'i');
        btn.onclick=()=>select(id);
        btn.onkeydown=e=>{
          const k=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].indexOf(e.key);
          if(k<0)return;
          e.preventDefault();
          const next=id+[-1,1,-12,12][k];
          if(next<0||next>=buttons.length||k<2&&Math.floor(next/12)!==Math.floor(id/12))return;
          select(next);buttons[next].focus();
        };
        buttons.push(btn);
      }
      times.push(add(row,'span',undefined,'at'));
    }
    return {count,first,buttons,times};
  });
  function select(id){
    who=id;
    text('who',name(id));
    $('man').replaceChildren();
    line().forEach((s,j)=>{
      cards[j].buttons.forEach((b,n)=>{
        b.classList.toggle('selected',n===id);b.tabIndex=n===id?0:-1;
        b.setAttribute('aria-pressed',String(n===id));
      });
      const article=add($('man'),'article');
      add(article,'b',letters[j]+' · '+labels[j]);
      const values=add(article,'dl');
      for(const [label,a] of [['In position',s.arrival],['Loaded',s.load],['Aim ready',s.aim],
         ['Discharged',s.fired],['Kneeling',s.low]]){
        add(values,'dt',label);add(values,'dd',t(a[id]));
      }
    });
    $('follow').disabled=id===plan.id;
  }
  function updateBoards(){
    line().forEach((s,j)=>{
      const c=cards[j];c.count.textContent=s.count;c.first.textContent=t(s.first);
      c.times.forEach((el,k)=>{el.textContent=t(s.bursts[k][0]?.at??null);});
      c.buttons.forEach((btn,id)=>{
        const late=id===plan.id,shot=s.fired[id];
        btn.firstChild.classList.toggle('shot',shot!==null);
        btn.firstChild.classList.toggle('late',late);
        btn.title=letters[j]+' · '+name(id)+(late?' · arrival test':'')+
          (shot===null?' · no shot':' · fired at '+t(shot));
        btn.setAttribute('aria-label',btn.title);
      });
    });
    select(who);
    table('times',['Moment',...letters],[
      ['Last arrival','lastArrival'],['Last load','lastLoad'],['First aim ready','firstAim'],
      ['First kneel','kneel']
    ].map(([title,key])=>[title,...line().map(r=>t(r[key]))]).concat(
      ranks.map((rank,i)=>['Shots · '+rank,...line().map(r=>
        r.bursts[i].length?r.bursts[i].map(b=>b.count+' at '+t(b.at)):'—')]),
      [['Shots before arrival',...line().map(r=>r.before)]],
      plan.impact===null?[]:[['Shots if 0.5 s early',...line().map(r=>r.early)]]
    ));
  }
  function explain(){
    const [a,b,c,d]=line();
    const say=(headline,meaning)=>{text('headline',headline);text('meaning',meaning);};
    if(config.order==='hold')return say('All four lines hold.','A player ceasefire takes priority over every timing rule.');
    if(!at)return say('All four lines start in position.','Move the slider to delay one soldier. His load and lane stay fixed.');
    if(d.early!==null&&d.early<c.early)
      return say('D risks a rank for '+(d.count-c.count)+' extra on-time shot'+(d.count-c.count===1?'':'s')+'.',
        'The late man fires at '+t(d.selected)+'. Clear the checkbox to protect the second release.');
    if(d.held){
      const diff=d.count-c.count;
      return say('D gives rank II '+t(d.held)+' more to aim.',
        'C and D open at '+t(c.first)+'. '+(diff>0?'D gains '+diff+' shots':diff<0?'D loses '+(-diff)+' shots':'The totals match')+
        ' after the pause at '+t(d.pause)+'.');
    }
    if(a.count===0&&b.count===0&&c.count===0)
      return say('Even the formed line cannot fire in time.','The arrival alone cannot explain the missed opening.');
    if(!b.count&&c.count&&plan.impact!==null&&at>=plan.cut)
      return say('B waits into the brace period.','C and D each fire '+c.count+' before the cutoff at '+t(plan.cut)+'. A fires '+a.count+'.');
    if(b.count>c.count)
      return say('Waiting adds '+(b.count-c.count)+' shots here.',
        'B opens at '+t(b.first)+' and C at '+t(c.first)+'. '+
        (config.loading?'Set Still loading to 0 to separate the reloads.':'Check which lane the late man clears.'));
    if(b.count<c.count)
      return say('C and D gain '+(c.count-b.count)+' shots over B.',
        'The formed control fires '+a.count+'. A shorter wait need not recover every musket.');
    if(b.first>c.first)
      return say('The same count can conceal a delay.','B opens '+t(b.first-c.first)+' later than C. Both fire '+c.count+'.');
    if(d.selected!==null&&d.selected>d.first&&config.rank===1)
      return say('The late front man fires at '+t(d.selected)+'.','Check rank I for a second release. A first flash alone misses it.');
    if(a.count>c.count)
      return say('All three moving lines lose '+(a.count-c.count)+' shots.','An open lane and a finished aim still matter after arrival.');
    say('B, C and D match on count and first flash.','Select the tested man to see whether he fired. A matching total can hide a different sequence.');
  }
  const dots=[],segments=[];
  function distribution(){
    const bands=$('bands'),box=$('segments');
    bands.replaceChildren();box.replaceChildren();dots.length=0;segments.length=0;
    for(let j=0;j<4;j++){
      add(bands,'b',letters[j]);
      const band=add(bands,'div',undefined,'band');
      dots.push(plan.rows.map((line,i)=>{
        const dot=add(band,'i');
        dot.style.setProperty('--density',.06+.94*line[j].count/36);
        dot.title=letters[j]+' at '+t(i)+' · '+line[j].count+' fired';
        return dot;
      }));
    }
    const header=add(box,'div',undefined,'segment mini');
    for(const h of ['Arrival',...letters])add(header,'span',h);
    plan.breaks.forEach((start,i)=>{
      const end=(plan.breaks[i+1]??plan.rows.length)-1;
      const btn=add(box,'button',undefined,'segment');
      const range=start===end?t(start):(start/10).toFixed(1)+'–'+t(end);
      add(btn,'span',range);
      const labels=plan.rows[start].map((s,j)=>{add(btn,'span',s.count);return letters[j]+' '+s.count;});
      btn.setAttribute('aria-label',range+' · muskets fired · '+labels.join(', '));
      btn.onclick=()=>show(start);
      segments.push({start,end,btn});
    });
    text('gains','Across these 81 choices, D fires more than C in '+plan.gains+', fewer in '+plan.losses+
      ' and the same number in '+(81-plan.gains-plan.losses)+'. Darker strips mean more shots. Gold marks the selected time.');
  }
  function show(n){
    at=n;$('arrival').value=at;
    text('time',t(at));$('arrival').setAttribute('aria-valuetext',t(at));
    $('less').disabled=at===0;$('more').disabled=at===80;
    for(const button of scenes){
      const setup=Alignment.scenes[button.dataset.scene];
      button.setAttribute('aria-pressed',String(at===setup.at&&keys.every(k=>setup[k]===config[k])));
    }
    for(const strip of dots)strip.forEach((el,i)=>el.classList.toggle('now',at===i));
    for(const {start,end,btn} of segments)btn.setAttribute('aria-pressed',String(start<=at&&at<=end));
    const [, ,c,d]=line();
    const mounted=['horse','turn'].includes(config.target);
    $('exposure').hidden=!mounted;
    $('exposure').classList.toggle('warning',mounted&&d.early!==null&&d.early<c.early);
    if(mounted)text('stress',plan.impact===null?'Stationary riders can start moving without warning.':
      'Same plans with contact 0.5 s early · C fires '+c.early+', D fires '+d.early+
      '. Shots must precede '+t(plan.cut-5)+'.');
    explain();updateBoards();
  }
  function rebuild(preset){
    if(preset)for(const k of keys){
      if(k==='risk')$(k).checked=preset[k];else $(k).value=preset[k];
    }
    const previous=plan?.id;
    config=values();
    plan=Alignment.sweep(config);
    if(preset||previous!==plan.id)who=plan.id;
    const moving=plan.impact!==null;
    $('travel').disabled=!moving;
    text('limit',moving?'Brace at '+t(plan.cut):'No closing threat');
    text('deadline',moving?'Contact at '+t(plan.impact):'Watch through '+t(plan.end));
    distribution();show(preset?preset.at:at);
  }
  for(let i=1;i<=12;i++)add($('travel'),'option',i+' s').value=i;
  for(let i=0;i<=8;i++)add($('loading'),'option',i+' of 36').value=i;
  for(const k of keys)$(k).onchange=()=>{
    if(k==='target')$('risk').checked=false;
    rebuild();
  };
  $('less').onclick=()=>show(at-1);$('more').onclick=()=>show(at+1);
  $('arrival').oninput=e=>show(Number(e.target.value));
  $('follow').onclick=()=>select(plan.id);

  // A fixed link reopens an experiment. Never put local choices or files in
  // the URL. All imported timestamps are discarded on navigation away.
  const scene=()=>Object.hasOwn(Alignment.scenes,location.hash.slice(1))?location.hash.slice(1):null;
  function open(){
    const key=scene();
    if(key||!plan||!location.hash)rebuild(Alignment.scenes[key||'file']);
    if(location.hash==='#recordings')$('recordings').scrollIntoView();
    else if(key)scrollTo(0,0);
  }
  for(const btn of scenes)btn.onclick=()=>{
    const key=btn.dataset.scene;
    if(key===scene())rebuild(Alignment.scenes[key]);else location.hash=key;
  };
  window.addEventListener('hashchange',open);

  const checks=Array.from($('checks').querySelectorAll('input'));
  let notes=null,version=0;
  const empty='Waiting for marks from two openings. The model above supplies no battle evidence.';
  function reset(message=empty){
    version++;notes=null;
    $('notes').value='';
    for(const check of checks)check.checked=false;
    $('checks').disabled=true;$('result').replaceChildren();
    text('status',message);
  }
  function display(){
    const box=$('result');box.replaceChildren();
    if(!notes)return;
    const outcome=Alignment.compare(notes,Number($('error').value),checks.map(c=>c.checked));
    if(!outcome)return text('status','Two sets of manual marks loaded. Confirm all three conditions to compare.');
    const {left,right,clean,delay,flash,aim,movement,settled}=outcome;
    const signed=n=>n<0?'−'+(-n):n>0?'+'+n:'0';
    const range=v=>v?signed(v.value)+' ms ('+signed(v.lo)+' to '+signed(v.hi)+')':'—';
    if(!clean){
      text('status','A first flash overlaps an order or end mark within the chosen uncertainty. Timing withheld.');
      return;
    }
    text('status',flash.sign<0?'The marked flash in B precedes the last visible arrival.':
      flash.sign>0?'The marked flash in B follows the last visible arrival. The cause is unresolved.':
      'The order of the flash and last visible arrival is uncertain.');
    add(box,'h3',delay.sign>0?'The moving line opens later.':delay.sign<0?'The moving line opens earlier.':
      'The difference between openings is unresolved.');
    add(box,'p','B minus A from the fire order to the first flash measures '+range(delay)+'.');
    add(box,'div').id='marked';
    table('marked',['Manual interval','A · formed','B · move'],[
      ['Fire order → first aim',range(left.aim),range(right.aim)],
      ['First aim → first flash',range(left.raised),range(right.raised)],
      ['Fire order → first flash',range(left.flash),range(right.flash)],
      ['First flash → reload end',range(left.reload),range(right.reload)],
      ['Halt → line formed','—',range(movement)],
      ['Fire order → line formed','—',range(settled)],
      ['Line formed → first aim','—',range(aim)],
      ['Line formed → first flash','—',range(flash)]
    ]);
    const tip=settled.sign<0?'B was visibly formed before the order. Repeat with an earlier order to study alignment.':
      settled.sign===0?'The order and formation marks overlap within the tolerance.':
      'The order in B precedes the last visible arrival.';
    add(box,'p',tip+' Negative intervals put the second event first. Bounds in parentheses are in milliseconds. A dash leaves an interval open.');
  }
  $('notes').onchange=async e=>{
    const file=e.target.files[0];
    reset();
    if(!file)return;
    const current=version;
    if(!file.size||file.size>8*1024*1024)return reset('Choose timing notes between 1 byte and 8 MiB.');
    text('status','Checking the marked intervals…');
    try{
      const data=await file.text();
      if(version!==current)return;
      const parsed=Alignment.read(JSON.parse(data));
      if(parsed.reason)return reset(parsed.reason);
      notes=parsed;$('checks').disabled=false;display();
    }catch{
      if(version===current)reset('Could not read the timing notes. Choose an unmodified JSON export.');
    }
  };
  $('error').onchange=display;
  for(const c of checks)c.onchange=display;
  $('clear').onclick=()=>reset();
  window.addEventListener('pagehide',()=>reset());
  reset();
  document.querySelector('main').hidden=false;$('start').hidden=true;
  open();
})();
