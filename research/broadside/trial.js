'use strict';
function seaTrial({data,$,text,board,redraw,heading,names,tier}){
  const fits={stock:'Current hull',range:'Range trial',mass:'Mass trial',baltic:'Baltic baseline'};
  const interval=([lo,hi])=>lo===hi?String(lo):lo+'–'+hi;
  const band=t=>interval([t.from,t.to]);
  const batteries=data.fleet.map(v=>Study.calculate(data,v.key,'stock','grape',160));
  const hull=data.ship?.active.key;
  const control=hull&&Study.calculate(data,hull,'stock','grape',160);
  const range=hull&&Study.calculate(data,hull,'range','grape',160);
  const settings={error:'uncertainty',radius:'radius',bearing:'offBeam'};
  let conditions='',fleet,choice='',download=null;
  function assumptions(){
    return Object.fromEntries(Object.entries(settings).map(([key,id])=>[key,$(id).valueAsNumber]));
  }
  function setInputs(opts){
    for(const [key,id] of Object.entries(settings))$(id).value=opts[key];
  }
  function go(d){
    $('distance').value=d;redraw();
  }
  function reset(){
    setInputs(Reach.defaults);choice='';
  }
  for(const id of Object.values(settings))$(id).addEventListener('input',redraw);
  $('watch').addEventListener('change',redraw);
  $('trialDistance').addEventListener('input',()=>go($('trialDistance').value));
  $('square').onclick=()=>{setInputs({error:0,radius:0,bearing:0});redraw();};
  $('restorePlan').onclick=()=>{reset();go(Reach.defaults.distance);};
  $('savePlan').onclick=()=>{
    const blob=new Blob([JSON.stringify(download,null,2)+'\n'],{type:'application/json'});
    const link=document.createElement('a');
    link.download='Broadside-plan-'+download.settings.distance+'-'+Date.now()+'.json';
    link.href=URL.createObjectURL(blob);link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  };
  function jump(id,value,distance){
    const btn=$(id);
    btn.querySelector('b').textContent=value??'—';
    btn.disabled=value==null;
    btn.setAttribute('aria-pressed',String(value===distance));
    btn.onclick=value==null?null:()=>go(value);
  }
  function area(custom){
    const guide=$('deckGuide');
    guide.textContent=custom?
      'In the clip viewer, put Upper on the light guns, Middle on the upper battery and Lower on the lower battery. ':
      'Choose three visible bands on the same side. Check deck positions before interpreting any flash. ';
    const link=document.createElement('a');
    link.href='../../research/contact/index.html#decks';link.target='_blank';link.rel='noopener';
    link.textContent='Review a gun deck clip ↗';guide.append(link);
  }
  function across(opts){
    const signature=[opts.error,opts.radius,opts.bearing].join('/');
    if(signature!==conditions){
      fleet=Reach.shared(batteries,opts);conditions=signature;
    }
    text('common',fleet.common?'Shared test band · '+band(fleet.common):'No shared test band');
    const count=fleet.at(opts.distance);
    text('fleetBand',fleet.mixed+' installed records mix 150 and 170 ranges. At '+opts.distance+', '+
      count+' of '+fleet.mixed+' separate the two batteries under all four rules. '+
      (fleet.common?'Try '+band(fleet.common)+' for agreement across all of them.':
        fleet.available+' still have an individual test band.')+' This uses the current error, angle and radius.');
  }
  function predictions(study,custom,key){
    const {decks,predictions:rows,unresolved}=study;
    const watch=$('watch');
    const name=t=>tier(t.deck,custom)+' · '+t.weight+' lb';
    const variant=key+'|'+decks.map(d=>d.deck+'-'+d.weight).join('.');
    if(variant!==choice){
      const previous=choice.split('|')[0]===key?watch.value:null;
      watch.replaceChildren(...decks.map(d=>new Option(name(d),String(d.deck))));
      if(decks.some(t=>String(t.deck)===previous))watch.value=previous;
      choice=variant;
    }
    watch.hidden=!decks.length;
    const slot=watch.selectedIndex;
    const deck=decks[slot];
    text('focusN',deck?'Of '+deck.count:'Battery');
    $('modelRows').replaceChildren();
    for(const q of rows){
      const row=$('modelRows').insertRow();
      row.insertCell().textContent=q.name;
      row.insertCell().textContent=deck?interval(q.total):'—';
      row.insertCell().textContent=deck?interval(q.decks[slot]):'—';
      if(deck)row.className=q.decks[slot][1]?'possible':'absent';
    }
    const allowed=rows.filter(q=>deck&&q.decks[slot][1]>0);
    const clue=!deck?'No reliable ammunition link. This battery cannot be scored.':
      !allowed.length?'A clear flash from this battery would be outside all four predictions. Recheck the distance, loadout and model.':
      allowed.length===4?'All four rules allow a flash from this battery somewhere in the selected limits.':
      'A clear flash from this battery fits only '+allowed.map(q=>q.name).join(' or ')+'.';
    text('sighting',clue);
    text('trialFoot',(unresolved?unresolved+' unresolved mounts excluded. ':'')+
      (deck?'Side counts include all resolved guns. Each interval uses one bearing at a time. ':'')+
      'Silence alone cannot establish the distance rule.');
    return deck?.deck??null;
  }
  function goal(study,pair,d){
    const t=study.targets;
    const test=pair||t;
    jump('through',test?.through,d);
    jump('contrast',t?.contrast?.distance,d);
    jump('split',test?.split?.distance,d);
    jump('out',test?.out,d);
    const gap=test?.split;
    const primary=!t?'Whole-side suggestions need a known shot for every gun.':
      gap&&pair?'At '+band(gap)+', expect '+gap.control+' guns in reach with Control and '+gap.trial+' with the Range trial.':
      gap?'At '+band(gap)+', only the longer-range guns qualify. That leaves '+gap.inside+' on this side.':
      t.mixed||pair?'No distance separates these batteries under every assumption at the selected tolerances.':
      'This side uses one listed range. There are no shorter and longer batteries to separate.';
    text('testGoal',primary);
    const c=t?.contrast;
    const secondary=c?'At '+c.distance+', the '+c.shortest+'-range guns cannot reach the centre from the origin. '+
      'At least '+c.guaranteed+' can reach it from their own carriages. ':
      t?'No whole distance guarantees a difference between the two starting points here. ':'';
    text('testNote',secondary+'The target circle and error limits are examples. '+
      (pair?'Use separate battles for the Swedish Control and Range builds.':'These are range estimates only.'));
  }
  function render({v,key,fit,ammo,custom,distance}){
    const opts={distance,...assumptions()};
    const study=Reach.plan(v.ports,opts);
    const pair=custom&&ammo==='grape'&&['stock','range'].includes(fit)?
      Reach.paired(Reach.plan(control.ports,opts),Reach.plan(range.ports,opts)):null;
    $('trialDistance').value=distance;
    text('trialOut',distance+' units');
    text('uncertaintyOut','±'+opts.error);
    text('offBeamOut','±'+opts.bearing+'°');
    text('radiusOut',opts.radius+' units');
    text('planShip',heading(key)+' · '+names[ammo]+(key===hull?' · '+fits[fit]:'')+' · +X');
    const counts=['inside','varies','beyond','unknown'].map(s=>study.stations.filter(p=>p.status===s).length);
    const readout=counts[0]+' always in · '+counts[1]+(counts[1]===1?' depends':' depend')+' on position or rule · '+counts[2]+' always out'+
      (counts[3]?' · '+counts[3]+' unclear':'');
    text('positions',readout);
    const deck=predictions(study,custom,key+'/'+ammo);
    board('spread',study.stations,deck);
    $('spread').setAttribute('aria-label',readout);
    goal(study,pair,distance);area(custom);across(opts);
    download={version:1,purpose:'Offline predictions only. No observed shots or launch are implied.',
      key,model:v.model,sourceHull:custom?data.ship.digest:null,fit,ammo,side:'+X',watchDeck:deck,
      settings:opts,units:'Horizontal game units and degrees to either side of the beam',
      unresolved:study.unresolved,decks:study.decks,counts:study.predictions,
      targets:study.targets,swedishPair:pair,
      stations:study.stations.map(({id,deck,status,through,out})=>({id,deck,status,through,out}))};
  }
  return {reset,render};
}
