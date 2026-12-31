'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const {cases,inputs,policies,states,analyze,edit,limit,ages}=companyCalls;
  const evidence=JSON.parse($('data').textContent);
  const {result,lengths,measurement,conflicts}=evidence||{result:companyCalls.intervals()};
  const fmt=ms=>(ms/1000).toFixed(3)+' s';
  const count=n=>n.toLocaleString('en-US');
  const say=(id,s)=>{$(id).textContent=s;};
  const letter=i=>'ABCD'[i];
  const code=n=>'sw_1_'+(states.indexOf(n)+1);
  function add(parent,tag,label,cls){
    const el=document.createElement(tag);
    if(label!==undefined)el.textContent=label;
    if(cls)el.className=cls;
    parent.append(el);
    return el;
  }
  let key,steps,selected,assessment;
  const rows=$('sequence').tBodies[0];
  const age=()=>Number($('window').value);
  const original=()=>age()===limit&&JSON.stringify(steps)===JSON.stringify(cases[key].steps);
  const captions={
    gap:'A and B accept Steady after two missed checks. C and D start a new pair and accept Broken on the next two readings.',
    jitter:'The two Confident readings are 1.120 s apart. Try a 1.040 s limit. Only an 80 ms difference in reading time pushes the pair outside that window.',
    mixed:'The original detector recognizes Steady and overlooks Routing. The separate label veto leaves room for the later Wavering call.',
    decline:'The first call is accepted at 0.520 s. The next change qualifies at 6.760 s, the first matching reading after the quiet period.',
    boundary:'Both labels have two readings. At 8.040 s the original clock falls just short of six seconds. The tick comparison accepts Shaken one reading sooner.',
    focus:'Returning to Empire breaks the pair but remembers Steady. Stopping and rearming clears that memory, so Steady can trigger again.',
    both:'Timing alone still accepts Shaken beside Routing. The veto alone accepts the old Steady pair. Together they leave the first call for Wavering.'
  };
  const phrases={
    call:['Accepted','Call'],skip:['No read','Skip'],outside:['Focus lost','Away'],reset:['Rearmed','Reset'],
    first:['First read','First'],unclear:['No label','None'],veto:['Vetoed','Veto'],repeat:['Same call','Same'],
    stale:['Pair expired','Old'],cooldown:['Wait','Wait'],rounded:['Rounded','Edge'],duplicate:['Duplicate','Copy']
  };
  function verdict(j,i){
    const row=assessment.variants[j].rows[i],event=assessment.events[i];
    return j%2&&event.raw&&!event.filtered?'veto':row.reason;
  }
  function explanation(j,i){
    const row=assessment.variants[j].rows[i],name=row.name;
    switch(verdict(j,i)){
      case 'call':return name+' qualifies at '+fmt(row.ms)+'.';
      case 'skip':return row.pending?'No sample reached the rule. '+row.pending+' is still pending.':'No sample reached the rule.';
      case 'outside':return 'Focus changed. Forget the pair but keep the previous call.';
      case 'reset':return 'The observer starts fresh with no prior call or pending reading.';
      case 'first':return name+' needs another matching read.';
      case 'unclear':return 'No single regular state was recognized. Break the pair.';
      case 'veto':return 'Routing appears beside '+assessment.events[i].raw+'. Reject this reading.';
      case 'repeat':return name+' was the last accepted state. A different one must qualify first.';
      case 'stale':return 'The previous match is '+fmt(row.age)+' old. Begin a new pair with '+name+'.';
      case 'cooldown':return name+' matches, but only '+fmt(row.ms-row.accepted)+' has passed since '+row.last+'.';
      case 'rounded':return 'Subtracting clock readings gives just under 6 s. Wait for another reading.';
      case 'duplicate':return 'The timestamp was already checked.';
    }
  }
  function focusReading(i,focus=false){
    selected=i;
    [...rows.rows].forEach((row,k)=>{
      row.setAttribute('aria-current',i===k?'step':'false');
      const b=row.querySelector('button');b.tabIndex=i===k?0:-1;
      if(focus&&i===k)b.focus();
    });
    const [ms,choice]=steps[i];
    $('error').hidden=true;
    say('step','Reading '+(i+1)+' of '+steps.length);
    say('raw',fmt(ms)+' · '+inputs[choice].title);
    $('back').disabled=i===0;$('next').disabled=i===steps.length-1;
    $('add').disabled=steps.length===24;$('remove').disabled=steps.length===1;
    $('event').value=choice;
    say('delta',i?'Gap in ms':'Start in ms');
    $('wait').min=i?1:0;
    $('wait').value=ms-(steps[i-1]?.[0]??0);
    const box=$('reasons');box.replaceChildren();
    const explanations=new Map();
    policies.forEach((_,j)=>{
      const s=explanation(j,i);
      if(!explanations.has(s))explanations.set(s,[]);
      explanations.get(s).push(letter(j));
    });
    for(const [s,group] of explanations){
      const p=add(box,'p');
      add(p,'b',group.length===4?'All':group.join(' · '));add(p,'span',s);
    }
    const event=assessment.events[i];
    const hearing=assessment.variants.some(p=>p.rows[i].reason==='call');
    if(hearing){
      const index=states.indexOf(event.raw);
      const detail=lengths?' · '+(lengths[index]/44100).toFixed(3)+' s in the local bank':' · local recording length unavailable';
      say('cue','Swedish line cue '+code(event.raw)+detail+'. No playback.');
    }else say('cue','No call accepted at this reading.');
  }
  const sizes={clear:'16 px',medium:'12 px',small:'10 px',retry:'Retry'};
  function labelScores(){
    if(!measurement)return;
    $('labelsBlock').hidden=false;
    const kind=$('labelsMode').value,alone=kind==='hits';
    const byName=Object.fromEntries(measurement.groups.map(g=>[g.name,g]));
    const cells=$('labels').tBodies[0];cells.replaceChildren();
    for(const [i,state] of states.entries()){
      const row=add(cells,'tr');
      add(row,'th',state).scope='row';
      for(const [name,size] of Object.entries(sizes)){
        const value=byName[name+(alone?'':'Mixed')].labels[i][kind];
        const td=add(row,'td',value+'/2',value===(alone?2:0)?'pass':'loss');
        td.title=state+' · '+size+' · '+value+(alone?' correct':' incorrect')+' of two pairs';
      }
    }
    const notes=alone?
      'Correct matches before timing. Both readings must identify the intended label. Aim for 2/2, one with a prefix on dark and one without on light.':
      'False matches after the label veto, before timing. Both readings returned the same state despite a separate Routing label. Aim for 0/2.';
    say('labelsNote',notes);
    const countPairs=name=>byName[name+(alone?'':'Mixed')].labels.reduce((n,r)=>n+r[kind],0);
    say('retryNote','Retry enlarges a 10 px sample again only after a negative read. '+(alone?
      'Correct pairs went from '+countPairs('small')+' to '+countPairs('retry')+' out of 14.':
      'False matches went from '+countPairs('small')+' to '+countPairs('retry')+' out of 14.')+
      ' This extra pass is experimental.');
  }
  function contextStudy(){
    if(!conflicts)return;
    $('conflicts').hidden=false;
    $('readerJump').hidden=false;
    $('readerJump').onclick=()=>{
      $('conflicts').open=true;
      $('conflicts').querySelector('summary').focus({preventScroll:true});
      $('conflicts').scrollIntoView({block:'start'});
    };
    const notes=[];
    for(const {scale,median,high,groups:[single,context,other,two]} of conflicts.results){
      const panel=add($('compares'),'section');
      const heading=scale+'× enlargement';
      add(panel,'h3',heading);
      const table=add(panel,'table');
      add(table,'caption',heading+' · single-read accuracy and conflicts');
      const head=add(table.createTHead(),'tr');
      for(const name of ['Check','Alone','Context','False'])add(head,'th',name).scope='col';
      const body=table.createTBody();
      for(const [k,title] of ['Current','Exact veto','Spelling veto','One line'].entries()){
        const row=add(body,'tr');add(row,'th',title).scope='row';
        for(const g of [single,context]){
          const cell=add(row,'td',g.correct[k]+'/'+g.n,g.correct[k]===g.n?'pass':'');
          cell.title=g.wrong[k]+' wrong labels';
        }
        const errors=other.wrong[k]+two.wrong[k];
        const cell=add(row,'td',errors+'/'+(other.n+two.n),errors?'loss':'pass');
        cell.title=other.wrong[k]+' with unsupported text and '+two.wrong[k]+' with two regular states';
      }
      add(panel,'p','Median '+median+' ms · 95th percentile '+high+' ms for enlargement and recognition.');
      notes.push('At '+scale+'×, the spelling veto left '+other.wrong[2]+' of '+other.n+
        ' conflicts with unsupported text and '+two.wrong[2]+' of '+two.n+' with two regular states.');
    }
    say('spellingNote',notes.join(' '));
    const {alone,context,conflicts:wrong,mislabeled}=conflicts.agreement;
    say('agreement','Requiring both enlargements to agree after the spelling veto kept '+alone+'/168 correct readings alone and '+
      context+'/168 with context. It allowed '+wrong+'/168 readings on conflicting images and mislabeled '+mislabeled+
      ' of the 336 nonconflicting images. Both enlargements use the same image. They cannot replace a fresh sample.');
  }
  function bench(){
    if(!measurement)return;
    const {samples,ordinary,retry,groups}=measurement;
    $('measured').hidden=false;
    say('bench',samples+' warm reads of synthetic text included drawing, enlargement and recognition in memory. '+
      'The '+ordinary.samples+' ordinary reads took a median of '+ordinary.medianMs+' ms with a 95th percentile of '+
      ordinary.highMs+' ms. For the '+retry.samples+' reads allowing a retry at 10 px, the corresponding times were '+
      retry.medianMs+' and '+retry.highMs+' ms. No screen was read.');
    const failures=groups.flatMap(g=>g.labels.flatMap(({leaks},i)=>
      leaks?[states[i]+' at '+(g.name==='retryMixed'?'10 px with retry':sizes[g.name.replace(/Mixed$/,'')])]:[]));
    say('benchBreakdown',failures.length?
      'The veto missed a conflict on both reads for '+failures.join(', ')+'. A second matching read can repeat a recognition error.':
      'The veto prevented every repeated match on mixed images in this sample. Other images may behave differently.');
    const skip=Number($('skipped').value),j=ages.indexOf(age());
    const cells=$('accepted').tBodies[0];
    cells.replaceChildren();
    const errors=[0,0,0,0];
    let busy=0;
    for(const g of groups){
      const row=add(cells,'tr');
      const h=add(row,'th',sizes[g.name.replace(/Mixed$/,'')]+(g.name.endsWith('Mixed')?' + Routing':''));
      h.scope='row';
      const r=g.results[j][skip];
      busy+=14-r.available;
      for(const [k,calls] of r.calls.entries()){
        const wrong=r.wrong[k];
        const td=add(row,'td',calls+'/'+r.available,wrong?'loss':'');
        td.title=policies[k]+' · '+calls+' calls, '+wrong+' incorrect';
        td.setAttribute('aria-label',td.title+' out of '+r.available+' available pairs');
        errors[k]+=wrong;
      }
    }
    say('pairNote','Calls per available pair with a '+fmt(age())+' limit for C and D. Each row starts with 14 fresh pairs. '+
      (busy?busy+' pairs excluded because the first read was still busy. ':'')+
      'A separate Routing label should block the call. Incorrect calls across all rows total '+
      errors.map((n,k)=>letter(k)+' '+n).join(', ')+'.');
  }
  function timing(){
    const cells=$('latency').tBodies[0],j=ages.indexOf(age());
    cells.replaceChildren();
    for(const [n,group] of result.latency.entries()){
      const row=add(cells,'tr');
      const title=add(row,'th',n?'20–500 ms':'20–260 ms');title.scope='row';
      for(const [k,v] of group[j].entries())add(row,'td',v,(k<2?v===49:v===0)?'pass':'loss');
    }
    say('latencyFinding',[
      'A single 520 ms interval can expire even without a missed sample.',
      'At the two-tick limit, a slower second read can break a valid pair.',
      'The proposed limit separates one missed tick from two throughout the narrower range. With larger delays it misses six pairs and accepts six old ones.',
      'This limit admits many readings after two skipped ticks.',
      'Both ranges accept every pair, including all those missing two ticks.'
    ][j]+' These delays are synthetic.');
  }
  function render(){
    assessment=analyze(steps,age());timing();bench();
    const {variants}=assessment;
    const unchanged=original();
    for(const b of $('examples').children)b.setAttribute('aria-pressed',String(b.dataset.case===key));
    for(const b of $('ages').children)b.setAttribute('aria-pressed',String(Number(b.dataset.age)===age()));
    say('scene',cases[key].label+(unchanged?'':' · edited'));
    const summary=$('calls');summary.replaceChildren();
    variants.forEach((v,j)=>{
      const col=add(summary,'div',undefined,'policy');
      const head=add(col,'h3',undefined,'name');add(head,'b',letter(j));head.append(policies[j]);
      const box=add(col,'div',undefined,'jumps');
      if(!v.calls.length)add(box,'div','No call','quiet');
      for(const {ms,name} of v.calls){
        const jump=add(box,'button',name);
        add(jump,'span',fmt(ms));
        jump.setAttribute('aria-label',policies[j]+' · '+name+' at '+fmt(ms));
        jump.onclick=()=>focusReading(steps.findIndex(([at])=>ms===at),true);
      }
    });
    const differences=steps.filter((_,i)=>{
      const accepted=variants.map(v=>v.rows[i].reason==='call');
      return accepted.some(a=>a!==accepted[0]);
    }).length;
    const note=differences?'The four rules disagree on '+differences+(differences===1?' reading.':' readings.')+
      ' Select a row to see which rule changed the call.':
      'All four accept the same calls in this edit. They can still hold back a reading for different reasons.';
    say('finding',unchanged?captions[key]:note);
    rows.replaceChildren();
    steps.forEach(([time,input],i)=>{
      const tr=add(rows,'tr'),th=add(tr,'th');th.scope='row';
      const b=add(th,'button');add(b,'time',fmt(time));add(b,'span',inputs[input].title);
      b.setAttribute('aria-label','Reading '+(i+1)+' · '+fmt(time)+' · '+inputs[input].title);
      b.onclick=()=>focusReading(i);
      b.onkeydown=e=>{
        const pos={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:steps.length-1};
        if(!Object.hasOwn(pos,e.key))return;
        e.preventDefault();focusReading(Math.min(steps.length-1,Math.max(0,pos[e.key])),true);
      };
      variants.forEach((_,j)=>{
        const state=verdict(j,i);
        const cell=add(tr,'td');
        const [long,short]=phrases[state];
        if(state==='call')cell.className='call';
        if(['cooldown','veto','stale','rounded'].includes(state))cell.className='warn';
        cell.title=explanation(j,i);cell.setAttribute('aria-label',cell.title);
        add(cell,'span',long);add(cell,'em',short);
      });
    });
    focusReading(selected);
  }
  function load(name){
    key=Object.hasOwn(cases,name)?name:'gap';
    steps=cases[key].steps.map(r=>r.slice());selected=cases[key].pick;
    $('window').value=String(limit);
    render();
  }
  function change(action){
    const el=$('wait');
    if(action==='set'&&(!el.checkValidity()||!Number.isInteger(el.valueAsNumber))){
      focusReading(selected);
      say('error','Choose whole milliseconds from '+el.min+' to 12,000. The reading is unchanged.');
      $('error').hidden=false;return;
    }
    steps=edit(steps,selected,action,$('event').value,el.valueAsNumber);
    if(action==='add')selected++;
    selected=Math.min(selected,steps.length-1);
    render();
  }
  for(const [k,v] of Object.entries(cases)){
    const b=add($('examples'),'button',v.label);b.dataset.case=k;
    b.onclick=()=>{if(location.hash==='#'+k)load(k);else location.hash=k;};
  }
  for(const [k,v] of Object.entries(inputs))add($('event'),'option',v.title).value=k;
  for(const [i,ms] of ages.entries()){
    const accepted=result.accepted[i];
    const btn=add($('ages'),'button');btn.dataset.age=ms;
    add(btn,'span',fmt(ms));add(btn,'b',accepted+' / 42');
    add(btn,'i').style.setProperty('--full',accepted/42*100+'%');
    add(btn,'small',ms===limit?'Proposed':ms/520+' timer tick'+(ms===520?'':'s'));
    btn.onclick=()=>{$('window').value=String(ms);render();};
  }
  $('window').onchange=render;
  $('skipped').onchange=bench;
  $('labelsMode').onchange=labelScores;
  labelScores();contextStudy();
  $('back').onclick=()=>focusReading(selected-1);
  $('next').onclick=()=>focusReading(selected+1);
  $('event').onchange=()=>change('set');
  $('wait').onchange=()=>change('set');
  $('wait').onkeydown=e=>{if(e.key==='Enter')$('wait').blur();};
  $('add').onclick=()=>change('add');
  $('remove').onclick=()=>change('remove');
  $('reset').onclick=()=>load(key);
  if(evidence){
    say('evidence',(result.source?'The pinned companion methods and both candidates matched the model on ':
      'The portable model checked ')+count(result.rows)+' fixture rows across '+count(result.traces)+' sequences, including resets. '+
      (result.source?'Only the label and timing code ran.':'This build has no comparison with the private companion source.'));
    say('boundaryNote','At exactly six seconds, clock rounding deferred '+count(result.held)+' of '+count(result.phases)+
      ' tested changes. The proposed timer accepted all of them at six seconds. These tests deliberately target the boundary and cannot estimate how often it occurs in battle.');
  }else{
    say('evidenceTitle','How does this preview work?');
    say('evidence','The seven examples and timing tables run in this tab. This source preview has no installed voice library, Windows recognition data or results from the C# comparison.');
    say('boundaryNote','Try Exactly six seconds. The original rule can round the interval just below six seconds. C and D compare elapsed time in ticks.');
  }
  function visit(){
    if(location.hash==='#conflicts'&&conflicts){
      if(!key)load('gap');
      $('readerJump').click();
    }else load(location.hash.slice(1));
  }
  window.addEventListener('hashchange',visit);
  $('start').hidden=true;
  document.querySelector('main').hidden=false;
  visit();
})();
