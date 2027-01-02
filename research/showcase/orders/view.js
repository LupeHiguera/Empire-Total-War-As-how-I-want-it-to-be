'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const data=JSON.parse($('study').textContent),patterns=JSON.parse($('prints').textContent);
  const {totals,rows,motion,trial,gallery,revision,takes}=data;
  const time=ms=>(ms/1000).toFixed(3)+' s';
  const fmt=x=>x.toLocaleString('en-US');
  const name=k=>k.replaceAll('_',' ').replace(/^./,s=>s.toUpperCase());
  const takeById=new Map(takes.map(t=>[t.id,t]));
  const extra=new Map((data.replies?.replies||[]).map(r=>[r.id,r]));
  for(const [id,r] of extra)takeById.set(id,r);
  const baseline=patterns.filter(p=>!extra.has(p.id));
  const row=i=>rows.find(r=>r.i===i);
  const put=(id,s)=>{$(id).textContent=s;};
  function quote(el,id){
    const words=takeById.get(id)?.line;
    $(el).hidden=!words;put(el,words?'“'+words+'”':'');
  }
  function node(tag,s,cls){
    const e=document.createElement(tag);
    if(s!==undefined)e.textContent=s;
    if(cls)e.className=cls;
    return e;
  }
  function button(s,go){
    const b=node('button',s);b.type='button';
    b.addEventListener('click',go);return b;
  }
  function choices(id,items,initial,change){
    const box=$(id);
    for(const [value,s] of items){
      const b=button(s,()=>{mark(id,value);change(value);});
      b.dataset.value=value;box.append(b);
    }
    mark(id,initial);
  }
  function mark(id,active){
    for(const b of $(id).querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.value===String(active)));
  }
  function facts(id,values){
    $(id).replaceChildren(...values.map(([n,title])=>{
      const d=node('div',undefined,'stat');d.append(node('b',String(n)),title);
      return d;
    }));
  }
  function title(id){
    const item=takeById.get(id);
    if(!item)return {stock:'Original game path',missing:'No Swedish path',available:'Available Swedish path'}[id];
    const m=item.name.match(/^staff_sw_(\d+)_select$/);
    if(m)return 'Selection '+m[1];
    return name(item.name.replace(/^sw_/,'').replace('staff_sw','Staff').replace('m_pulse_sw','Call').replace('m_sw','Morale'));
  }
  function short(id){
    const label=title(id);
    if(label.startsWith('Selection '))return label.replace('Selection ','S');
    return {stock:'Stock',available:'Found',missing:'Open'}[id]||'Edit';
  }
  function performance(id){
    const t=takeById.get(id);
    if(t)return title(id)+' · '+t.paths+' project '+(t.paths===1?'path':'paths')+' · '+t.rows.length+
      ' possible '+(t.rows.length===1?'event':'events');
    return id==='stock'?'The exhibition leaves this Swedish path unchanged.':
      id==='missing'?'No Swedish file was found at this path. The game may use a fallback.':
      'A Swedish counterpart is present. The private exhibition is unavailable for comparison.';
  }

  function lead(){
    put('source',revision?'Exhibition · Silent review':'Installed files · Silent review');
    put('edition',revision?'Exhibition '+revision:'Installed comparison only');
    for(const k of ['wing','motion','dress'])$(k).hidden=!gallery[k];
    put('intro',revision?
      'The four wings in Svea_1775 have 48 men each. They share four edited replies with line infantry, but their selection event keeps the lower setting. All four also have the grenade flag off.':
      'This view compares the installed Patch 5 and DarthMod records with the Patch 2 sound catalogue. The signed exhibition is unavailable. Its changes cannot be verified here.');
    put('voiceTitle',revision?'The same voice, two levels':'Two infantry selection rows');
    put('voiceLead',revision?
      'Select a slot to see where it recurs. Each S number identifies an edited performance. Stock marks an unchanged file. The values beside the rows are gain settings.':
      'Every slot below has a Swedish file. Select one to inspect the compiled order. The original selection rows both have a gain field of 0.1.');
    put('flagNote',revision?
      'Can Throw Grenades is off on all four cards. It is on for their Patch 5 parent and off for the DarthMod version. A visible button and a working order still need separate checks.':
      'Can Throw Grenades is on for 12 of 432 Patch 5 rows, including the parent grenadiers. It is off in all 794 DarthMod core rows. A class name alone cannot enable a throw.');
    const order=[3135,3138];
    const positions=[];
    for(const k of order){
      const r=row(k),head=node('div',undefined,'head'),line=node('div',undefined,'slotbar');
      head.append(node('b',k===3135?'Grenadiers':'Line infantry'),node('span','Row '+k+' · Gain '+r.gain.toFixed(1)));
      r.slots.forEach((id,i)=>{
        const b=button(short(id),()=>pick(b,id,k,i));
        b.className=id;
        b.setAttribute('aria-label',name(r.name)+', slot '+(i+1)+', '+title(id));
        positions.push({b,id,k,i});line.append(b);
      });
      $('paths').append(head,line);
    }
    function pick(el,id,k,i){
      for(const t of positions){
        t.b.setAttribute('aria-pressed',String(t.b===el));
        t.b.classList.toggle('related',t.b!==el&&t.i===i&&i>=2);
      }
      let note;
      if(i>=2)note=revision?performance(id)+'. Both rows point to this take. Hearing it alone cannot identify the event.':
        'Slot '+(i+1)+' points to the same Swedish path in both rows.';
      else note=performance(id)+(k===3135?' The line selection uses a different path here.':'. This slot is separate from the grenadier selection.');
      if(!revision&&i<2)note='The two events use different paths in this slot.';
      quote('quote',id);
      if(i<2&&k===3135&&extra.size)note+=' In Tests, choose Two replies to inspect the separate voice comparison.';
      put('slotNote',note);
      chosen=k;pathIndex=i;
    }
    positions[2].b.click();
    if(!trial)$('quickClip').hidden=true;
    for(const look of ['A','B']){
      const wrap=$('coat'+look);
      const cloth=()=>{wrap.replaceChildren(node('div',undefined,'cloth'));};
      if(!gallery.portraits){cloth();continue;}
      const pic=node('img');pic.alt='';pic.addEventListener('error',cloth,{once:true});
      pic.src='../../showcase/grenadiers/coat1-dress-'+look.toLowerCase()+'.webp';
      wrap.append(pic);
    }
    if(!gallery.portraits){
      const note=node('p','Colour diagrams only. The private gallery images are unavailable.','small');
      document.querySelector('.caption').append(note);
    }
  }
  let chosen=3135,pathIndex=2;
  function routeInit(){
    put('routeIntro',revision?
      'The exhibition puts 25 performances in 47 Swedish file slots. Those paths occur in 123 voice events. Seven events have the louder setting and the other 116 retain 0.1.':
      'The voice catalogue has 763 rows. This view checks the names of their possible Swedish files and focuses on 93 infantry selection rows.');
    const options=[[3135,'Grenadiers'],[3138,'Line'],[3145,'Pikes'],[3139,'Melee'],[2939,'Group'],[3128,'Use grenades']];
    choices('presets',options,chosen,k=>route(k,0));
    for(const r of rows){
      const option=node('option',r.i+' · '+name(r.name));option.value=r.i;$('event').append(option);
    }
    $('event').addEventListener('change',e=>route(Number(e.target.value),0));
    const t=totals;
    facts('inventory',revision?[[t.full,'All found paths edited'],[t.partial,'Some edited'],[t.none,'None edited']]:
      [[t.selection,'Events'],[t.total,'References'],[t.available,'Found']]);
    put('sheet',(revision?'Only the line row has an edited file for every listed slot. ':'')+
      'Of '+t.total+' references, '+t.available+' lead to Swedish files across '+t.uniqueAvailable+' distinct paths. The source list and compiled bank disagree on the Swedish alternatives for '+t.csvAvailableDifferent+' rows.');
  }
  function route(k,i){
    chosen=k;pathIndex=i;
    const r=row(k);
    $('event').value=k;mark('presets',k);
    put('routeName',name(r.name));
    put('routeInfo','Gain '+r.gain.toFixed(1)+' · '+r.available+' Swedish paths found in '+r.refs+' slots'+
      (revision?' · '+r.edited+' edited':''));
    const list=$('orderPaths');
    const focus=list.contains(document.activeElement);
    list.replaceChildren();
    r.slots.forEach((v,j)=>{
      const b=button('',()=>route(k,j));
      b.append(node('span',(j+1)+' · '+title(v)),node('span',takeById.has(v)?'Edited':v==='stock'?'Unchanged':v==='available'?'Found':'Open'));
      b.setAttribute('aria-pressed',String(i===j));list.append(b);
    });
    if(focus)list.children[i].focus({preventScroll:true});
    put('catalogueNote',(r.mismatch?'The compiled row lists different Swedish alternatives from the source sheet. ':'')+
      ([3139,3145].includes(k)?'The pike uses both melee and pikemen labels in different fields. Check both possible orders.':
      'A name match suggests a possible order. Live routing, distance and competing sounds can change the result.'));
    const id=r.slots[i],sample=takeById.get(id);
    put('chosenName',title(id));quote('chosenLine',id);
    put('chosenInfo',performance(id)+(sample?'. Other catalogue rows for this recording appear below.':''));
    if(k===3135&&i<2&&extra.size)put('chosenInfo',performance(id)+
      ' The separate voice test uses selection '+short(data.replies.replies[i].id)+' here. The gain stays at 0.1.');
    const box=$('siblings');box.replaceChildren();
    if(sample)for(const other of sample.rows){
      if(other===k)continue;
      const v=row(other),b=button('',()=>{route(other,v.slots.indexOf(id));$('event').focus();});
      b.append(node('span',other+' · '+name(v.name)),node('span',v.gain.toFixed(1)));box.append(b);
    }
    if(sample&&sample.rows.length===1)put('chosenInfo','This recording occurs on a single voice row in the inspected catalogue. The engine can also choose a different response.');
    box.scrollTop=0;
  }
  let sequence=0,busy=false;
  const clips=[null,null];
  const names=['A','B'];
  function renderMatches(demo=false){
    const markerTest=demo==='trial';
    const groups=demo?[{result:markerTest?data.replies.demo:trial.demo}]:clips;
    const box=$('matches'),panel=$('pairResults');
    const links=$('clipRoute');
    box.replaceChildren();links.replaceChildren();panel.replaceChildren();panel.hidden=true;
    const rows=groups.flatMap(g=>g?.result.matches||[]);
    const n=rows.length,dual=!!(groups[0]&&groups[1]);
    put('matchSource',demo?'Measured test mix · No game capture':dual?'Local comparison · A and B':'Local recording · '+(groups[0]?'A':'B'));
    let heading=n===0?'No confident match':n===1?'One candidate':n+' candidates';
    if(!dual)heading+=' in '+(groups.find(Boolean).result.ms/1000).toFixed(2)+' s';
    put('matchTitle',heading);
    let pair=null;
    for(const [index,item] of groups.entries()){
      if(!item)continue;
      const {result}=item;
      if(dual){
        box.append(node('div',names[index]+' · '+time(result.ms),'position'));
        if(!result.matches.length)box.append(node('p','No confidently matched replies.'));
      }
      for(const [j,m] of result.matches.entries()){
        const block=node('div',undefined,'match'),line=node('div');
        const level=m.gain===null?'Level open':m.gain.toFixed(1)+' dB';
        line.append(node('span',time(m.ms)),node('span',title(m.id)),node('span',level));
        const meta=node('p','Shape '+m.score.toFixed(2)+' · Timing '+m.phase.toFixed(2)+' · '+m.strong+' of 24 strong windows');
        block.append(line);
        const words=takeById.get(m.id).line;
        if(words){
          const label=node('p','“'+words+'”'+(extra.has(m.id)?' · Trial only':''));label.lang='sv';block.append(label);
        }
        block.append(meta);box.append(block);
        if(!pair&&m.gain!==null){
          const prior=result.matches.slice(0,j).find(r=>r.id===m.id&&r.gain!==null);
          if(prior)pair=[prior,m];
        }
      }
    }
    if(dual){
      const comparison=OrderFiles.compare(...clips);
      const reasons={
        duplicate:'Both clips have identical measured audio. Choose a different recording for the second observation.',
        unknown:'This browser could not check for duplicate audio. The two levels remain separate.',
        format:'Use the same container and channel layout for both clips. For WAV, match the sample rate too. A change in recording format can shift the measured level.',
        separate:'No complete edited performance was identified in both recordings. A missed match leaves the comparison open.',
        shared:'Only compare the same performance under the same conditions. The checker cannot confirm the camera, the sound settings or that these are different battles.'
      };
      put('delta',reasons[comparison.state]);
      if(comparison.state==='shared'){
        panel.hidden=false;panel.append(node('div','Same reply in A and B','position'));
        for(const {id,delta,reason,first,second} of comparison.rows){
          const shift=reason==='variation'?'Within-clip levels differ by more than 3 dB.':
            reason==='absent'?'One recording lacks a stable level.':
            delta===0?'No measured level difference.':
            'B measures '+Math.abs(delta).toFixed(1)+' dB '+(delta>0?'higher':'lower')+' than A.';
          const note=node('p',title(id)+' · '+shift,'notice');
          if(reason==='measured'){
            const measure=r=>r.median.toFixed(1)+' dB ('+r.usable+'/'+r.count+')';
            note.append(node('span','Median A '+measure(first)+' · B '+measure(second)+' · usable / matched','summary'));
          }
          panel.append(note);
        }
      }
    }else if(markerTest){
      put('delta','The two trial recordings are followed by a response shared with the line. Two musket effects cover each trial reply. The checker can identify a take even when its level stays open.');
    }else if(pair){
      const [a,b]=pair,diff=b.gain-a.gain;
      const note=demo?'One edited reply was mixed at 0.3, then 0.1, then 0.3 with a musket effect. ':'';
      put('delta',note+'At '+time(b.ms)+' the same take measures '+(diff===0?'about the same as':Math.abs(diff).toFixed(1)+' dB '+(diff>0?'higher':'lower')+' than')+
        ' at '+time(a.ms)+'. '+(demo?'The expected reduction is 9.54 dB in this demonstration.':'Camera, mixing and the recording can affect this difference.'));
    }else put('delta',n?'Choose a second recording with the same reply to compare levels. Scores show similarity to a known performance.':
      'The checker could not identify any complete edited reply. Unlisted or masked speech, speed changes and partial recordings can all give an empty result.');
    const marker=rows.some(m=>extra.has(m.id));
    $('trialMatch').hidden=!marker;
    put('trialMatch',marker?'This recording matches a trial reply. In the separate two-reply build, only row 3135 names its path. Confirm the selected wing, the active build and the absence of other sound packs before attributing it.':'');
    for(const id of new Set(rows.map(m=>m.id))){
      if(extra.has(id)){
        const link=node('a',title(id)+' · Voice test');
        link.href='#trials';link.addEventListener('click',()=>{
          mark('modes','replies');trialView('replies');
        });
        links.append(link);continue;
      }
      const sample=takeById.get(id),link=node('a',title(id)+' · '+sample.rows.length+' possible '+(sample.rows.length===1?'event':'events'));
      link.href='#calls';link.addEventListener('click',()=>{
        chosen=sample.rows.includes(3135)?3135:sample.rows[0];pathIndex=row(chosen).slots.indexOf(id);
      });
      links.append(link);
    }
  }
  function clearClip(status){
    sequence++;clips.fill(null);
    $('file').value='';
    put('clipStatus',status);put('matchSource','Local measurement');put('matchTitle','No recording selected');
    $('matches').replaceChildren();$('clipRoute').replaceChildren();put('delta','');
    $('trialMatch').hidden=true;put('trialMatch','');
    $('pairResults').replaceChildren();$('pairResults').hidden=true;
  }
  function demo(){
    clearClip('The test mix uses one Swedish selection reply three times. No file is playing.');
    renderMatches(true);
  }
  function clipInit(){
    if(!trial){
      for(const k of ['choose','chooseB','example','forget','stress'])$(k).hidden=true;
      const s='The local speech references are unavailable. Run the checks with the verified exhibition and the reviewed decoder.';
      clearClip(s);put('matchTitle','Speech comparison unavailable');return;
    }
    const include=$('include');
    include.checked=false;
    $('extra').hidden=!extra.size;
    include.addEventListener('change',()=>clearClip(include.checked?
      'Cleared. Checking 25 exhibition replies and two trial replies.':'Cleared. Checking 25 exhibition replies.'));
    const coverage=$('coverage');
    for(const [i,label] of ['Clean speech','AAC','Light effects','Heavy effects'].entries()){
      const count=trial.tests[i].positives;
      const b=node('div',undefined,'bar');b.dataset.name=label;
      b.setAttribute('aria-label',label+' '+count+' of 25');
      const track=node('span'),fill=node('i');fill.style.width=(count*4)+'%';track.append(fill);
      b.append(track,node('b',count+' / 25'));coverage.append(b);
    }
    const v=trial.validation;
    put('validation','With echoes, '+v.found+' of 50 matched. '+v.masked+' of the matches lacked a usable level. No wrong take was reported in these checks. Silence, isolated shots and missing references also produced no match.');
    let slot=0;
    const selectors=[$('choose'),$('chooseB')];
    for(const [i,b] of selectors.entries())b.onclick=()=>{slot=i;$('file').click();};
    $('forget').onclick=()=>clearClip('Cleared. No recording is selected.');
    $('example').onclick=demo;
    $('replyExample').hidden=!extra.size;
    $('replyExample').onclick=()=>{
      clearClip('Controlled trial mix only. This example does not change which references are used for your files.');
      renderMatches('trial');
    };
    $('file').addEventListener('change',async event=>{
      const file=event.target.files[0];
      if(!file||busy)return;
      const target=slot;
      event.target.value='';
      busy=true;selectors.forEach(b=>{b.disabled=true;});
      clips[target]=null;
      if(!clips.some(Boolean))clearClip('Measuring a private clip in this tab…');
      else{renderMatches();put('clipStatus','Measuring a private clip in this tab…');}
      const id=++sequence;
      try{
        const {mono,hz,format}=await OrderFiles.decode(file);
        if(id!==sequence)return;
        const x=SpeechCheck.convert(mono,hz);
        const signature=await OrderFiles.fingerprint(x);
        if(id!==sequence)return;
        clips[target]={format,signature,result:SpeechCheck.scan(include.checked?patterns:baseline,x)};
        renderMatches();
        put('clipStatus','Measured '+names[target]+'. Times are relative to each recording. No audio played.');
      }catch(e){
        if(id===sequence){
          const valid=e instanceof Error&&/^(Choose|Cannot|Decoding|Audio|Use |Incomplete|Invalid|Truncated|No supported|WAV|Unsupported|Several)/.test(e.message);
          put('clipStatus',valid?e.message:'Unable to measure this clip. Try 16-bit PCM WAV.');
        }
      }finally{busy=false;selectors.forEach(b=>{b.disabled=false;});}
    });
    demo();
  }
  let metric='feet',track=0;
  const motions=motion.motions;
  const eventNames={hand_grab:'Grip',footstep_walk:'Walk',footstep_turn:'Turn',equipment_rattle:'Rattle'};
  const scales={feet:4600,wrist:2300,shift:1550};
  const labels={feet:'Foot travel left',wrist:'Wrist height',shift:'Hip offset'};
  const signalAt=()=>Number($('clock').value);
  const timers=()=>motion.cues[track];
  function sequenceOf(r){
    if(metric!=='feet')return r[metric];
    return r.left.map((x,i)=>x+r.right[i]);
  }
  function sample(r,t){
    if(t>r.end)return null;
    const steps=sequenceOf(r),i=Math.floor(t/50),f=t/50-i;
    if(metric==='feet'){
      const matches=r.windows.filter(Boolean).flatMap(w=>w.values).find(p=>p.time===t);
      if(matches)return matches.both;
    }
    return Math.round(steps[i]*(1-f)+(steps[i+1]??steps[i])*f);
  }
  function draw(){
    if($('steps').hidden)return;
    const canvas=$('plot'),w=canvas.clientWidth,h=canvas.clientHeight;
    if(w<50||h<50)return;
    const dpr=Math.min(window.devicePixelRatio||1,3);
    canvas.width=Math.round(dpr*w);canvas.height=Math.round(dpr*h);
    const g=canvas.getContext('2d');g.scale(dpr,dpr);
    const text=Math.max(11,Math.min(18,w/38)),left=text*2.7,right=w-14,up=2.65*text,bottom=h-2.6*text;
    const end=motions[1].end,max=scales[metric];
    const x=t=>left+(right-left)*t/end,y=v=>bottom-(bottom-up)*v/max;
    function line(x1,y1,x2,y2,color,width=1){
      g.beginPath();g.strokeStyle=color;g.lineWidth=width;g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke();
    }
    g.fillStyle='#e6ede9';g.font=text+'px Segoe UI, sans-serif';
    const unit=metric==='feet'?1000:500;
    for(let v=0;v<=max;v+=unit){
      line(left,y(v),right,y(v),'#42606a');
      g.textAlign='right';g.fillText((v/1000).toFixed(1),left-6,y(v)+4);
    }
    for(let i=0;i<=6;i+=w<390?2:1){
      g.textAlign='center';g.fillText(i+'s',x(1000*i),bottom+text*1.65);
    }
    g.fillText('m',left/2,text*1.3);
    for(const c of timers()){
      line(x(c.time),up,x(c.time),bottom,'#637888');
      g.fillStyle=c.name.startsWith('footstep')?'#fff5e4':'#ec9895';
      g.beginPath();g.arc(x(c.time),up-5,3.3,0,Math.PI*2);g.fill();
    }
    for(const [i,r] of motions.entries()){
      const color=i?'#7adbc6':'#f7bd56';
      g.lineWidth=2.5;g.strokeStyle=color;g.beginPath();
      for(const [j,v] of sequenceOf(r).entries()){
        if(j)g.lineTo(x(j*50),y(v));else g.moveTo(x(0),y(v));
      }
      g.stroke();g.fillStyle=color;g.textAlign='left';
      const from=left+i*Math.min((right-left)/2,10*text);
      line(from,text,from+15,text,color,3);
      g.fillText(i?'Patch':'Original',from+21,text*1.31);
    }
    const t=signalAt();line(x(t),up-8,x(t),bottom+3,'#fef8e8',1.7);
    for(const [i,r] of motions.entries()){
      const v=sample(r,t);if(v===null)continue;
      g.beginPath();g.arc(x(t),y(v),5.3,0,Math.PI*2);
      g.fillStyle=i?'#7adbc6':'#f7bd56';g.fill();
      g.lineWidth=1.8;g.strokeStyle='#0f2939';g.stroke();
    }
  }
  function show(t){
    $('clock').value=t;
    put('readout',time(t));$('clock').setAttribute('aria-valuetext',time(t));
    const reading=r=>{
      const n=sample(r,t);
      return n===null?'Ended':(n/1000).toFixed(3)+' m';
    };
    facts('points',[[reading(motions[0]),'Original · '+labels[metric]],[reading(motions[1]),'Patch · '+labels[metric]]]);
    put('plotNote',metric==='feet'?
      'Sum of the two horizontal paths still to come, using the midpoint between each ankle and toe joint. Recorded travel can differ from movement on the battlefield.':
      metric==='shift'?'Horizontal distance from the starting hip position. The original ends 0.924 m away. The patch returns to its starting point.':
      'The height of the right hand joint in the recorded coordinates. This graph cannot establish when the grenade leaves the palm.');
    mark('cues',t);draw();
  }
  function cueList(j){
    track=j;
    const box=$('cues');box.replaceChildren();
    put('triggerNote',j?
      'The separate _02 list has eight cues. No corresponding _02 motion or explicit reference was found. This overlay is hypothetical.':
      'The matching path has seven cues. Dots mark steps in white and equipment in pink. The numbers on the right compare original and patch sound IDs.');
    for(const c of timers()){
      const b=button('',()=>show(c.time));
      b.dataset.value=c.time;
      const ids=c.ids[0]===c.ids[1]?String(c.ids[0]):c.ids.join(' → ');
      b.append(node('span',time(c.time)),node('span',eventNames[c.name]),node('span','ID '+ids));
      box.append(b);
    }
    const last=timers().filter(c=>c.name.startsWith('footstep_')).at(-1).time;
    put('clockInfo',j?
      'The last walking cue at 5.794 s is beyond the shorter motion. It leaves 0.060 m of measured foot travel in the patch. This cannot establish that the game uses this list.':
      'Move the last cue by up to 100 ms on either clock. Even the smallest patch remainder, 0.839 m, exceeds the largest original remainder, 0.397 m.');
    $('lastStep').onclick=()=>show(last);
    show(last);
  }
  function stepsInit(){
    choices('metric',[['feet','Foot travel'],['wrist','Wrist'],['shift','Hips']],metric,key=>{metric=key;show(signalAt());});
    choices('timeline',[[0,'Matching path'],[1,'Alternate _02']],0,cueList);
    const seek=$('seek');
    for(const [s,n] of [['−50 ms',-50],['+50 ms',50],['Original fire',3120],['Patch fire',3500]])
      seek.append(button(s,()=>show(Math.min(6600,Math.max(0,Math.abs(n)===50?signalAt()+n:n)))));
    const last=button('Last step',()=>{});last.id='lastStep';seek.append(last);
    $('clock').addEventListener('input',()=>show(signalAt()));
    const e=data.effects;
    put('effects',(e.inKit===null?'The private exhibition was unavailable.':'The exhibition replaces none of the 41 distinct grenade effect files identified here.')+
      (e.distinct?' The separate Battery module replaces eight fuse and six burst files.':' The separate Battery recordings are unavailable.'));
    put('onsets',e.measures?
      'In those project files, first strong blocks range from 0 to 175 ms for fuses and 25 to 30 ms for bursts. The animation names list grip, steps and gear sounds. They give no fuse or impact time.':
      'The matching sound list contains grip, walk and equipment cues. Those markers cannot establish the time of a burst or its exact sound.');
    cueList(0);
    window.addEventListener('resize',draw);
    if(typeof ResizeObserver==='function')new ResizeObserver(draw).observe($('plot'));
  }
  function trialView(which){
    const call=which==='call',wing=which==='wing',box=$('formations');
    const proof=data.alternatives.find(p=>p.kind===which);
    const replies=which==='replies'?data.replies:null;
    $('two').hidden=!replies;
    if(!revision){
      put('formations','Only the installed parent records are available. The exhibition and private comparisons need the signed local build.');
      put('testName','The parent row');put('testNote','Can Throw Grenades is on in Patch 5 and off in the DarthMod core. Ten other fields also differ between those versions.');
      put('testState','A test must keep the other changes. Restoring the complete stock row would also change size and spacing.');
      put('fileTitle','Installed controls only');put('fileDetails','No alternative archive was measured.');return;
    }
    box.replaceChildren();
    for(const j of [0,1]){
      const formation=node('div',undefined,'battalion');
      box.append(node('div','Battalion '+(j?'II':'I'),'position'),formation);
      const cards=data.cards.filter(c=>c.year===1775).slice(3*j,3*(j+1));
      for(const [i,c] of cards.entries()){
        const on=wing&&c.slot===4;
        const cls=on?'lit':i===1?'centre':'';
        const tile=node('div',undefined,'card '+cls);
        tile.append(node('b',c.slot+' · '+c.men),c.role,node('span',on?'Flag ON':'Flag off'));
        formation.append(tile);
      }
    }
    facts('testFacts',[[call?'0.3':'0.1','Grenadier selection'],['0.3','Line selection'],[wing?'1 / 4':'0 / 4','Wings with flag']]);
    put('testState',call?'The shared selection event changes for every faction using it. All six sound paths and all four wing flags stay as before.':
      wing?'Only card 4, the left wing of II, has the throw flag on. Card 1 is the matching control. Both have a lieutenant, fifer and ensign.':
      'All four wings use the same grenadier equipment. Cards 1 and 4 have identical land fields except for their names. Compare these two first.');
    put('testName',call?'Click one wing at a time':wing?'Check the order first':'Establish a clean baseline');
    put('testNote',call?
      'Compare the selection replies from the same wing in separate sessions at a fixed camera position. Match the same edited performance in both recordings before comparing levels.':
      wing?'Look for a usable grenade order on cards 1 and 4. If it appears, check the right hand, visible item, release, foot recovery and return to muskets. A button alone leaves the throw unverified.':
      'After a clean DarthMod session, compare both wings in the unchanged exhibition. Keep camera, speed, terrain and unit experience the same. Finish and verify cleanup before trying an alternative.');
    put('testLimit',call?'A fallback order, a different speaker or the two original paths can make this comparison inconclusive.':
      'The stock parent differs in 11 land fields, including an unnamed flag. One changed byte can test the named flag. Success is still an open question.');
    put('fileTitle',proof?'253 of 254 entries unchanged':'Original exhibition');
    put('fileDetails',proof?'One byte changed at offset '+fmt(proof.position)+' in the complete archive. Restoring it recovered the original digest. The compared file has '+fmt(proof.size)+' bytes.':
      'All comparisons use the same reviewed archive. Their effects are separate. Keep each apart from all other experiments.');
    put('sha',proof?proof.sha:data.alternatives[0].source);
    if(which==='coat'){
      const {coat}=data;
      put('testState','Study B changes the collar and breast facings on the four grenadier wings. Both cuts remain. The two centres, command parties and 1712 roster keep their outfits.');
      put('testName','Check both collar and coat');
      put('testNote','Compare one grenadier wing at a time with the unchanged exhibition. Look at the collar and breast, then check both skirts. Confirm that the musketeers and command figures keep their dress.');
      put('testLimit','Two texture changes cannot alter the long skirt, the physical collar shape or which outfit Empire selects. Look closely at the original head, crossbelts and shoulder at different distances.');
      put('fileTitle',coat.kept+' of 254 entries unchanged');
      put('fileDetails','Only the grenadier colour and gloss maps differ. Restoring those two files reproduces the exhibition exactly. No changes to the voice bank or throw flag.');
      put('sha',coat.sha);
      return;
    }
    if(!replies)return;
    put('testState','The two original Swedish slots on row 3135 get distinctive project replies. The other four stay shared with line infantry. All six are now project recordings.');
    put('testName','Which selection did we hear?');
    put('testNote','Select one wing and wait. Repeat with one line unit. These two Swedish recordings each have just one possible event in this build.');
    put('firstLine','1 · “'+replies.replies[0].line+'”');
    put('secondLine','2 · “'+replies.replies[1].line+'”');
    put('testLimit','The project lists Sweden, Denmark and Scandinavian rebels on this voice bank. Hearing a shared reply or missing both trial replies leaves the event open.');
    put('fileTitle','254 entries kept · 2 added');
    put('fileDetails','The full archive is '+fmt(replies.size)+' bytes. Removing the two additions restores the original exactly. The compiled events and their gain settings are unchanged.');
    put('sha',replies.sha);
  }
  const showPlate=gallery.portraits&&gallery.coats&&gallery.details;
  const drawPlate=initPlate({$,put,choices,node,photos:showPlate});
  const drawCut=initCut({$,put,choices,mark,facts,node,measurements:data.hem,photos:gallery.coats});
  function navigate(){
    const routes=['wings','cut','calls','clip','steps','trials'];
    if(showPlate)routes.push('plate');
    const page=routes.includes(location.hash.slice(1))?location.hash.slice(1):'wings';
    for(const id of routes)$(id).hidden=id!==page;
    for(const a of document.querySelectorAll('nav a')){
      if(a.hash==='#'+(page==='plate'?'cut':page))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    }
    if(page==='calls')route(chosen,pathIndex);
    if(page==='steps')draw();
    if(page==='cut')drawCut();
    if(page==='plate')drawPlate();
    document.title=$(page).querySelector('h1').textContent+' · Svea';
    window.scrollTo(0,0);
  }
  lead();routeInit();clipInit();stepsInit();
  if(revision){
    const options=[['control','Exhibition'],['coat','Coat B'],['call','Gain only'],['wing','Flag only']];
    if(extra.size)options.push(['replies','Two replies']);
    choices('modes',options,'control',trialView);
  }
  trialView('control');navigate();
  window.addEventListener('hashchange',navigate);
  document.documentElement.dataset.ready='yes';
})();
