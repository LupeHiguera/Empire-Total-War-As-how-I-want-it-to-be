'use strict';
// The viewer and the evidence page share this read-only rendering. This
// file never opens media, orders a scan or attaches listeners to the page.
const dutyView=(()=>{
  const api=reviewDuties;
  const $=id=>document.getElementById(id);
  const sec=t=>(t/1000).toFixed(3)+' s';
  function el(tag,text,cls){
    const node=document.createElement(tag);
    if(text!==undefined)node.textContent=text;
    if(cls)node.className=cls;
    return node;
  }
  function draw(container,items,seek){
    const nodes=items.map(({id,mode,sample,info})=>{
      const card=el('div',undefined,'duty-card');
      const head=el('div',undefined,'duty-head');
      head.append(el('b',id.toUpperCase()),el('strong',info.label));
      const w=info.window;
      const when=w.state==='ready'?sec(w.from)+' – '+sec(w.to):'Cycle boundaries missing or reversed';
      card.append(head,el('p',(sample?'Practice':'Recording')+' · '+when,'duty-period'));
      for(const r of info.rows){
        const row=el('div',undefined,'duty-line');
        const heading=el('div',undefined,'duty-strip');
        const tag=el('span',api.ratings[r.sight],'duty-sight '+r.sight);
        const count=r.flashes.length;
        const flash=count===0?(r.scanned?'No clear flash':'Unscored'):count+(count===1?' flash':' flashes');
        heading.append(el('b',r.name),tag,el('strong',flash));
        const actions=el('div',undefined,'duty-points');
        const points=[
          ...r.flashes.map(f=>({at:f.at,text:'Flash',idx:f.index})),
          ...r.events.map(e=>({at:e.at,text:api.action(mode,e)}))
        ].sort((a,b)=>a.at-b.at);
        for(const e of points){
          const item=el(seek?'button':'span',e.text+' · '+sec(e.at),
            e.idx===undefined?'duty-point':'duty-point detected');
          if(seek)item.onclick=()=>seek(id,e.at,e.idx);
          actions.append(item);
        }
        if(!points.length)actions.append(el('span','No confirmed event in this window','duty-none'));
        row.append(heading,actions);
        const flags=[];
        if(r.pending)flags.push(r.pending+' to review');
        if(r.edges)flags.push(r.edges+' crossing a boundary');
        if(r.caution&&r.caution!=='No reviewed flash'&&r.sight==='clear')flags.push(r.caution);
        if(r.motionNote)flags.push(r.motionNote);
        if(r.gap)flags.push('Flash to '+(mode==='decks'?'recoil':'reload motion')+' · '+r.gap[0]+' to under '+r.gap[1]+' ms');
        if(flags.length)row.append(el('p',flags.join(' · '),'duty-detail'));
        card.append(row);
      }
      if(info.outside){
        const more=el('details',undefined,'duty-excluded');
        more.append(el('summary',info.outside+' outside the marked interval'));
        const tags=el('div',undefined,'duty-points');
        for(const e of info.excluded){
          const text=info.rows[e.area].name+' · '+api.action(mode,e)+' · '+sec(e.at);
          const cue=el(seek?'button':'span',text,'duty-point');
          if(seek)cue.onclick=()=>seek(id,e.at);
          tags.append(cue);
        }
        more.append(tags);card.append(more);
      }
      if(info.interrupted)card.append(el('p','Coverage interrupted. Check the scan.','duty-detail'));
      return card;
    });
    container.replaceChildren(...nodes);
  }

  // Only the video viewer mounts the editing controls.
  function editor({get,slots,changed,go,locked}){
    const names=mode=>reviewSignals.areas[mode];
    const source=()=>get().source;
    const inputLocked=()=>locked()||source()==='empty';
    const cueLocked=()=>inputLocked()||get().media?.seeking||!!get().media?.error;
    const getBook=()=>get().duties??=api.blank(get().duration);
    const setting=$('dutySetting'),phase=$('dutyPhase'),area=$('dutyArea');
    const ratings=$('sightRatings'),points=$('dutyEvents');
    const message=s=>{$('dutyStatus').textContent=s;};
    const fill=(select,values)=>select.replaceChildren(...Object.entries(values).map(([k,label])=>new Option(label,k)));
    const selectors=[];
    let mode=null,slot=null,windowReady=false;
    function switchMode(type){
      mode=type;
      fill(setting,api.settings[mode]);fill(phase,api.phases);fill(area,names(mode));
      ratings.replaceChildren();selectors.length=0;
      names(mode).forEach((label,i)=>{
        const field=el('label',label),select=el('select');
        fill(select,api.ratings);
        select.id='sight'+i;
        select.onchange=()=>{
          if(!inputLocked()&&windowReady){
            api.rate(get(),i,select.value);changed();
          }
        };
        field.append(select);selectors.push(select);ratings.append(field);
      });
    }
    function add(kind,to){
      if(cueLocked())return;
      const d=get(),i=Number(area.value);
      const cue={at:d.at,area:i,kind};
      if(to!==undefined)cue.to=to;
      const result=api.add(d,cue);
      message(result==='duplicate'?'Already marked at this time.':result==='full'?
        'Limit reached. Save these notes before recording another cycle.':
        names(mode)[i]+' · '+api.action(mode,cue)+' at '+sec(d.at)+'.');
      changed();
    }
    function buttons(){
      const holder=$('dutyButtons');
      holder.replaceChildren();
      const append=(kind,text,to)=>{
        const button=el('button',text);
        button.dataset.action=kind;
        if(to!==undefined)button.dataset.to=to;
        button.onclick=()=>add(kind,to);
        holder.append(button);
      };
      for(const [kind,text] of Object.entries(api.types[mode])){
        if(kind==='pass'){
          names(mode).forEach((name,i)=>{
            if(Math.abs(i-Number(area.value))===1)append(kind,'Pass to '+name,i);
          });
        }else append(kind,text);
      }
      cursor();
    }
    function cursor(){
      const d=get();
      $('dutyTime').textContent=sec(d.at);
      for(const b of $('dutyButtons').children)b.disabled=!!cueLocked();
    }
    function enable(){
      const disabled=inputLocked();
      for(const entry of [phase,area,setting])entry.disabled=disabled;
      for(const select of selectors)select.disabled=disabled||!windowReady;
      for(const b of points.querySelectorAll('button'))b.disabled=disabled;
      for(const b of $('dutyCards').querySelectorAll('button'))b.disabled=locked();
      cursor();
    }
    setting.onchange=()=>{if(!inputLocked()){getBook().setting=setting.value;changed();}};
    phase.onchange=()=>{if(!inputLocked()){getBook().phase=phase.value;changed();}};
    area.onchange=()=>{get().dutyArea=Number(area.value);buttons();};
    function events(d,w){
      points.replaceChildren();
      for(const e of d.duties?.events??[]){
        const detail=names(mode)[e.area]+' · '+api.action(mode,e)+' · '+sec(e.at);
        const line=el('div',undefined,'duty-note');
        const jump=el('button',detail),undo=el('button','Remove');
        undo.setAttribute('aria-label','Remove '+detail);
        jump.onclick=()=>{if(!inputLocked())go(slot,e.at);};
        undo.onclick=()=>{
          if(inputLocked())return;
          d.duties.events=d.duties.events.filter(x=>x!==e);
          message('Removed '+detail+'.');changed();
        };
        line.append(jump);
        if(!api.inWindow(w,e.at))line.append(el('span','Outside'));
        line.append(undo);points.append(line);
      }
    }
    function paint(id){
      const d=get(),b=d.duties;
      if(!b)message('');
      if(slot!==id||mode!==d.mode||last!==d){
        slot=id;last=d;message('');
        if(mode!==d.mode)switchMode(d.mode);
        area.value=String(d.dutyArea??0);buttons();
      }
      const w=reviewSignals.windowFor(mode,d.marks);
      windowReady=w.state==='ready';
      if(api.rescope(d))message('Cycle changed. Check visibility again. Timed actions are retained.');
      setting.value=b?.setting??'unknown';phase.value=b?.phase??'unknown';
      selectors.forEach((s,i)=>s.value=b?.sight?.views[i]??'unknown');
      $('dutyLabel').textContent=(mode==='ranks'?'Rank actions':'Gun deck actions')+' and visibility'+
        (b?.events.length?' · '+b.events.length+' marked':'');
      $('sightWindow').textContent=windowReady?'Visibility from '+sec(w.from)+' to '+sec(w.to)+
        '. Rate each area independently.':'Mark the start and end of a cycle to rate visibility.';
      events(d,w);
      const reports=Object.entries(slots).filter(([,s])=>api.active(s.duties)).map(([id,s])=>({
        id,mode:s.mode,sample:s.source==='sample',info:api.summarize(s)
      }));
      const host=$('dutyReport');
      const demo=Object.values(slots).every(s=>s.source==='sample'&&s.example==='duties');
      const live=Object.values(slots).some(s=>s.source==='video');
      host.hidden=reports.length===0;
      const target=demo?document.querySelector('#setup .toolbar'):$('oneCycle');
      if(host.nextElementSibling!==target)target.before(host);
      $('dutyBadge').textContent=demo?'Practice · identical light pulses':
        !live?'Synthetic practice':reports.some(r=>r.sample)?'Practice and recording · separate observations':'Local observations';
      $('dutyHeading').textContent=demo?'One flash, two possible explanations':'Inside each full cycle';
      $('dutyIntro').textContent=demo?
        'A and B have the same front flash. The practice clips show lights only. All movement notes are invented. Select a time to inspect a clip.':
        'Gold marks reviewed flashes. Other tags are manual observations at approximate clip times. Select a tag to return to that frame.';
      $('dutyMessage').textContent=demo?
        'The original notes show a hidden rank in A and a transfer in B. Neither tells us how many men fired. Open Rank actions and visibility under the picture to edit the practice notes.':
        'To compare flashes, match the setting and cycle and confirm a clear view in both slots. A blank area leaves firing unresolved. The gap to a marked motion covers a viewing area. It cannot time an individual weapon.';
      draw($('dutyCards'),reports,go);
      enable();
    }
    let last;
    return {paint,enable,cursor,open:()=>{$('dutyBox').open=true;}};
  }
  return {draw,editor};
})();
