'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const say=(id,text)=>{$(id).textContent=text;};
  const {summary,focus,issues,missing,pair,motionPacks,reel}=JSON.parse($('data').textContent);
  const sec=ms=>(ms/1000).toFixed(ms%10?3:2)+' s';
  const delta=ms=>ms===null?'Unreached':(ms>0?'+':'')+ms+' ms';
  const plain=s=>s.replaceAll('_',' ').toLowerCase().replace(/^./,a=>a.toUpperCase());
  const motion={
    COMBAT_READY_TO_RELOAD_1:'Standing preparation 1', COMBAT_READY_TO_RELOAD_2:'Standing preparation 2',
    COMBAT_READY_KNEEL_TO_KNEEL_RELOAD:'Kneeling preparation', FIRE:'Standing shot',KNEEL_FIRE:'Kneeling shot',
    RELOAD_1:'Ramrod 1',RELOAD_2:'Ramrod 2',RELOAD_TO_COMBAT_READY:'Return to ready',
    KNEEL_RELOAD_TO_COMBAT_READY_KNEEL:'Kneeling return',
    DEATH_STAND_3:'Standing fold',DEATH_STAND_4:'High hit',DEATH_STAND_TRAINED_4:'Chest check',
    DEATH_MARCH_5:'March',DEATH_RUN_TRAINED_4:'Run',DEATH_CHARGE_1:'Charge',DEATH_RELOAD_2:'Reload',
    DEATH_KNEEL_5:'Kneel',DEATH_KNEEL_POISED_1:'Kneeling aim'
  };
  const name=r=>r.slots[0]==='KNEEL_RELOAD'?'Kneeling ramrod · '+sec(r.duration):motion[r.slots[0]]||plain(r.slots[0]);
  const link=(id,label,url)=>{
    const a=document.createElement('a');a.textContent=label;a.href=url;$(id).appendChild(a);
  };
  const cell=(tr,s,kind,sub)=>{
    const td=tr.insertCell();td.textContent=s;
    if(kind)td.className=kind;
    if(sub){const small=document.createElement('small');small.textContent=sub;td.appendChild(small);}
  };
  const buttons=name=>[...document.querySelectorAll('button[data-'+name+']')];
  const mark=(key,value)=>buttons(key).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset[key]===String(value))));
  function highlight(row,j){
    const selected=row.details[j];
    if(!selected){say('current','No linked sound marker in the inspected records.');return;}
    mark('event',j);
    const d=selected.time-row.duration;
    const when=d===0?'at the last frame':Math.abs(d)+' ms '+(d>0?'after':'before')+' the last frame';
    say('current',plain(selected.name)+' at '+sec(selected.time)+' · '+when);
    for(const [k,tr] of [...$('markerRows').rows].entries())tr.classList.toggle('chosen',k===j);
  }
  function show(){
    const item=focus[Number($('slot').value)],slot=item.slots[0];
    say('name',name(item));say('duration',sec(item.duration));say('total',item.details.length);say('late',item.late.length);
    say('origin',item.origin==='none'?'No cue file':item.origin==='base'?'Base triggers':'Patch triggers');
    const end=Math.max(item.duration,...item.details.map(t=>t.time));
    const scale=Math.ceil((end+Math.max(100,end*.055))/100)*100;
    $('time').style.width=100*item.duration/scale+'%';
    // The header already gives the duration. Don't crowd a nearby final tick.
    $('end').hidden=item.duration/scale>.60;
    $('end').style.left=100*item.duration/scale+'%';
    say('end','Clip ends at '+sec(item.duration));say('extent',sec(scale));
    document.querySelectorAll('.dot').forEach(b=>b.remove());
    $('markerRows').replaceChildren();
    $('markers').hidden=!item.details.length;$('empty').hidden=item.details.length>0;
    for(const [i,t] of item.details.entries()){
      const tr=$('markerRows').insertRow(),over=t.time>item.duration;
      cell(tr,plain(t.name));cell(tr,sec(t.time));cell(tr,delta(t.time-item.duration),over?'over':'');
      const b=document.createElement('button');
      b.type='button';b.className='dot'+(over?' over':'');
      b.title=plain(t.name)+' at '+sec(t.time);b.setAttribute('aria-label',b.title);
      b.style.left=100*t.time/scale+'%';b.dataset.event=i;
      b.addEventListener('click',()=>highlight(item,i));
      $('lane').appendChild(b);
    }
    highlight(item,Math.max(0,item.details.findIndex(t=>t.time>item.duration)));
    mark('go',slot);
    const note={
      COMBAT_READY_TO_RELOAD_1:'The cartridge tear, powder pour and last clothing sound have timestamps past the 4.90 s clip. Check whether they occur later in the drill, overlap a different motion or are absent.',
      COMBAT_READY_TO_RELOAD_2:'The other standing preparation is longer, with no matching sound file in this lookup. Use the visible order of movements to tell the variants apart.',
      COMBAT_READY_KNEEL_TO_KNEEL_RELOAD:'Kneeling preparation has a powder cue at 2.507 s. Listen separately for the equipment and ground sounds as the soldier changes grip.',
      KNEEL_RELOAD:'DarthMod lists two motions for the same kneeling command. Only the longer one has a matching trigger file. Which motion plays and whether the ramrod repeats remain open.',
      RELOAD_TO_COMBAT_READY:'The hand cue is 10 ms beyond the recorded end. This is less than one 50 ms sample. Check the next pose before judging a mismatch.'
    };
    const firing=['FIRE','KNEEL_FIRE'].includes(slot);
    say('interpret',firing?'The only attached cue is equipment rattle. The clip includes a muzzle position but no fire time tag. A flash or discharge needs separate evidence.':
      note[slot]||'Listen for repeated handling sounds. A motion may loop or lead directly into another order. The nominal length alone cannot identify reload speed.');
    const val=x=>x===null?'unspecified':x.toFixed(2);
    say('mix',item.blend===null?'No explicit blend value on this command.':
      'DarthMod blend '+val(item.blend)+'. '+(item.stockBlend===null?'No matching stock value for this reference.':'Stock blend '+val(item.stockBlend)+'.')+
      ' A blend describes a pose transition. It cannot tell us how soon the next shot is allowed.');
    say('what','Command '+slot.replaceAll('_',' ')+' · '+item.hz+' samples per second.');
  }
  for(const [i,r] of focus.entries())$('slot').add(new Option(name(r),String(i)));
  $('slot').addEventListener('change',show);
  for(const b of buttons('go'))b.addEventListener('click',()=>{
    $('slot').value=String(focus.findIndex(r=>r.slots[0]===b.dataset.go));show();
  });
  say('packs',motionPacks?'All '+motionPacks+' private motion builds verified here. Use just one per session. ':'Local motion alternatives have not been checked here. ');
  link('packs','See the motion controls','../../research/animation/TRANSITIONS.md');
  $('slot').value=String(focus.findIndex(r=>r.slots[0]==='COMBAT_READY_TO_RELOAD_1'));show();
  if(pair){
    $('paired').hidden=false;
    const draw=level=>{
      mark('level',level);
      const s=pair.stats[level];
      const gap=x=>x===null?'unavailable':x+' ms';
      say('sensitivity','Median absolute gap · '+gap(s.stock)+' in Control, '+gap(s.trial)+' in Trial.');
      say('heights','Hips at or below '+s.hips+' and upper spine at or below '+s.spine+' clip units. '+
        s.closer+' of '+s.n+' comparable motions were closer to the cue in Trial.');
      $('contactRows').replaceChildren();
      for(const j of pair.jobs){
        const tr=$('contactRows').insertRow(),a=j.stock.land[level],b=j.trial.land[level];
        cell(tr,motion[j.slot]);cell(tr,sec(j.landing));cell(tr,delta(a));
        cell(tr,delta(b),a===null||b===null||Math.abs(a)===Math.abs(b)?'':Math.abs(b)<Math.abs(a)?'good':'bad');
      }
    };
    say('sweep','The result depends on what counts as settled. The three thresholds favour the new motion in '+
      pair.stats.map(s=>s.closer+' of '+s.n).join(', ')+', respectively. Use this to choose shots for review.');
    say('audio',pair.slots+' slots map to '+pair.paths+' original paths. The nine replacements retain their first pose and all '+
      pair.eventCount+' patch triggers. '+pair.changed+' event numbers differ between the base and patch sources.');
    if(reel)link('reel','Open the original motion review','../animation/casualties/Review.html');
    for(const b of buttons('level'))b.addEventListener('click',()=>draw(Number(b.dataset.level)));
    draw(1);
    for(const row of pair.jobs)$('case').add(new Option(motion[row.slot],row.slot));
    $('case').value='DEATH_CHARGE_1';
    let speed=0;
    function closePass(){
      const j=pair.jobs.find(n=>n.slot===$('case').value);
      mark('speed',speed);
      $('nearRows').replaceChildren();
      for(const mode of ['stock','trial'])for(const row of j[mode].spacing.filter(r=>r.speed===speed)){
        const tr=$('nearRows').insertRow();
        cell(tr,mode==='stock'?'Control':'Trial');cell(tr,row.pitch.toFixed(2));
        for(const k of ['body','musket']){
          const v=row[k];
          cell(tr,v.min.toFixed(3),null,v.station+' · '+sec(v.ms));
        }
      }
    }
    for(const b of buttons('speed'))b.addEventListener('click',()=>{speed=Number(b.dataset.speed);closePass();});
    $('case').addEventListener('change',closePass);closePass();
    showSettling({pair,motion,$,buttons,mark,say,sec});
  }
  say('summary',summary.slots+' references · '+summary.paths+' clips · '+summary.events.toLocaleString('en-US')+' timed events');
  say('coverage',summary.eventPaths+' paths have matching cue files. '+summary.silent+' have neither text markers nor cue files. Of the '+
    summary.dual+' paths with both base and patch triggers, all timestamps match. '+summary.changed+' event numbers differ. No sound samples were inspected.');
  say('omitted','Two paths have marker text but no matching binary triggers. '+
    missing.map(r=>plain(r.slots[0])+' has '+r.named+' named markers out of '+r.markers).join('. ')+'. Their playback is unknown.');
  for(const r of issues.slice().sort((a,b)=>b.late.at(-1).time-b.duration-(a.late.at(-1).time-a.duration))){
    const tr=$('issues').insertRow();
    cell(tr,name(r));cell(tr,sec(r.duration));cell(tr,r.late.length);cell(tr,delta(Math.max(...r.late.map(e=>e.time))-r.duration));
  }
})();
