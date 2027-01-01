'use strict';
(()=>{
  const $=id=>document.getElementById(id),api=battleReview;
  const model=JSON.parse($('data').textContent),{projects,inventory,choices}=model;
  const element=(tag,text)=>{const item=document.createElement(tag);item.textContent=text;return item;};
  const fmt=n=>n.toLocaleString('en-US');
  function say(id,msg,good=false){
    const el=$(id);el.textContent=msg;el.classList.toggle('good',good);el.hidden=!msg;
  }
  function links(id,...keys){
    const links=keys.map(k=>model.links[k]).filter(Boolean).map(({href,text})=>{
      const a=element('a',text+' ↗');a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a;
    });
    $(id).replaceChildren(...links);
  }
  function input(id,button,handler){
    const pick=$(id);
    $(button).onclick=()=>pick.click();
    pick.onchange=()=>{
      const files=Array.from(pick.files);
      pick.value='';
      if(files.length)handler(files);
    };
  }
  async function json(file,limit){
    if(!file||!file.size||file.size>limit)throw Error('File size');
    return JSON.parse(await file.text());
  }
  $('when').textContent=new Intl.DateTimeFormat('en-US',{timeZone:'America/Phoenix',dateStyle:'medium',timeStyle:'short'}).format(new Date(model.at))+' · Phoenix';
  const pairs=inventory.groups.reduce((n,g)=>n+g.pairs.length,0);
  say('paired',inventory.available?fmt(pairs)+' compatible '+(pairs===1?'pair':'pairs'):'Inventory unavailable');
  say('scan',inventory.available?fmt(inventory.parsed)+' replays read · '+fmt(inventory.unsupported+inventory.deferred)+' skipped':'Run the offline checks to refresh');
  const entries=projects.map(p=>({id:p.id,revision:p.revision,checked:p.checks.map(()=>false),note:''}));
  const dirty=new Set();
  let selected=0;
  const buttons=projects.map((p,i)=>{
    const button=element('button','');
    button.append(element('span',String(i+1).padStart(2,'0')),document.createTextNode(p.title),element('span',''));
    button.onclick=()=>{selected=i;open();};
    return button;
  });
  $('projects').replaceChildren(...buttons);
  function counts(){
    let n=0;
    for(const [i,{checked}] of entries.entries()){
      const done=checked.filter(Boolean).length;
      buttons[i].lastChild.textContent=done+'/'+checked.length;
      buttons[i].setAttribute('aria-pressed',String(selected===i));
      n+=checked.length-done;
    }
    say('tally',projects.length+' requests · '+n+' observations left');
  }
  function edit(){
    dirty.add(entries[selected].id);say('feedback','');counts();
  }
  function open(){
    counts();
    const p=projects[selected],e=entries[selected];
    if(!p){
      $('book').querySelector('.book').hidden=true;
      $('save').disabled=$('restore').disabled=true;
      say('persistence','No open requests in this checkout. The rank comparison below works independently.');
      return;
    }
    say('requestTitle',p.title);say('request',p.note);
    const state=p.receipt?.state;
    const label=!p.receipt?'No linked kit receipt':state==='same'?'Kit matches receipt · staging only':
      state==='fresh'?'No matching receipt':['pack','both','list','setups'].includes(state)?'Build changed since staging':'Check kit history';
    say('receipt',label);$('receipt').classList.toggle('same',state==='same');
    const checks=p.checks.map((text,i)=>{
      const label=element('label',''),input=element('input','');
      input.type='checkbox';input.autocomplete='off';input.checked=e.checked[i];
      input.onchange=()=>{e.checked[i]=input.checked;edit();};
      label.append(input,document.createTextNode(text));return label;
    });
    $('items').replaceChildren(element('legend','What have you checked?'),...checks);
    $('note').value=e.note;
    $('note').oninput=()=>{e.note=$('note').value;edit();};
    $('coat').hidden=p.id!=='models';
    if(p.id==='models'&&model.links.plate&&!$('plate')){
      const a=$('plate-template').content.firstChild.cloneNode(true);
      a.href=model.links.plate.href;a.firstChild.src=a.href;
      $('coat').prepend(a);
    }
    const extra={naval:['decks'],models:['sources'],animation:['illustrated']};
    links('references',p.id,...(extra[p.id]||[]));
    if(p.id==='firing'){
      const a=element('a','Review opening fire ↓');a.href='#fire';$('references').append(a);
    }
  }
  open();
  $('save').onclick=()=>{
    const doc={kind:'svea-field-notes',version:1,entries};
    const url=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)+'\n'],{type:'application/json'}));
    const a=element('a','');a.href=url;a.download='Svea-checklist-'+Date.now()+'.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
    say('feedback','Requested a local copy of the checklist and notes. Timing reviews stay separate.');
  };
  let loadId=0;
  input('load','restore',async([file])=>{
    const id=++loadId;
    try{
      const doc=await json(file,128*1024);
      const valid=api.restore(doc,projects);
      if(id!==loadId)return;
      let loaded=0;
      for(const item of valid){
        if(dirty.has(item.id))continue;
        entries[entries.findIndex(e=>e.id===item.id)]=item;loaded++;
      }
      open();
      say('feedback',loaded+' of '+doc.entries.length+' projects loaded. Changed requests, revised kits and edits in this tab are left alone.');
    }catch{if(id===loadId)say('feedback','Choose a saved Svea checklist. No notes changed.');}
  });

  let index=0,files=null,observation=null,selectionId=0,clipId=0;
  const checks=['runs','first','conditions'];
  const resetChecks=()=>checks.forEach(k=>{$(k).checked=false;});
  const group=()=>inventory.groups[index];
  function compare(){
    const confirmed=Object.fromEntries(checks.map(k=>[k,$(k).checked]));
    const selected=api.choose(group(),files);
    $('confirm').disabled=!(selected&&observation&&!observation.reason&&observation.rows.some(r=>r.delta!==null));
    const t=api.timing(group(),files,observation,confirmed);
    $('observations').replaceChildren();
    $('outcome').hidden=!!t.reason;
    say('heading',t.reason?'Timing withheld':'Opening cycle · visible ranks');
    say('reason',t.reason);
    if(t.reason)return;
    say('range',t.start+' → '+t.stop+' · '+fmt(t.duration)+' ms in common'+(t.shortened?' · Longer take trimmed':''));
    const signed=n=>(n>0?'+':'')+fmt(n);
    for(const row of t.rows){
      const tr=element('tr','');tr.append(element('td',row.name));
      if(row.delta===null){
        const td=element('td',row.reason);td.colSpan=3;tr.append(td);
      }else{
        for(const [i,[from,at]] of row.intervals.entries()){
          const td=element('td',fmt(at));td.append(element('span',fmt(from)+' – '+fmt(at)));
          td.title=row.counts[i]+' reviewed flashes in the common window';tr.append(td);
        }
        const diff=element('td',signed(row.delta));
        diff.append(element('span',row.bounds.map(signed).join(' to ')));tr.append(diff);
      }
      $('observations').append(tr);
    }
  }
  checks.forEach(k=>{$(k).onchange=compare;});
  function displaySelection(msg){
    const selected=api.choose(group(),files);
    const note=!selected?'':selected.orders==='different'?'Order or speed-control counts differ. Check both approaches carefully.':
      selected.orders==='similar'?'Saved order counts agree. Confirm the actual approach and playback speed.':
      'Order comparison unavailable. Check commands and playback speed in both recordings.';
    say('verdict',msg,!!selected);
    say('orders',note);resetChecks();compare();
  }
  const buttonsAB=choices.map((choice,i)=>{
    const g=inventory.groups[i],el=element('button','');
    el.append(element('span','Set '+choice.id+' · '+g.a.length+' A / '+g.b.length+' B'),document.createTextNode(choice.label));
    el.onclick=()=>{if(index!==i)select(i);};
    return el;
  });
  $('sets').replaceChildren(...buttonsAB);
  links('rosterLinks','inventory','firing','prior');links('clipLink','ranks');
  function drawActions(cards=[]){
    $('dutiesRead').hidden=!cards.length;
    dutyView.draw($('actionCards'),cards);
  }
  function select(i){
    drawActions();
    index=i;selectionId++;clipId++;files=null;observation=null;
    buttonsAB.forEach((el,j)=>el.setAttribute('aria-pressed',String(i===j)));
    const {names,strength}=choices[i],g=group();
    say('armies','300 Swedes vs '+strength+(strength===300?' infantry':' riders'));
    $('cards').replaceChildren(...names.map((name,j)=>{
      const el=element('div',''),count=g[j?'b':'a'].length;
      el.append(element('code',name),element('span',inventory.available?count+' saved':'Unknown'));return el;
    }));
    const excluded=g.rejected?' '+g.rejected+' excluded for strength, drill or flag.':'';
    const missing=!g.a.length&&!g.b.length?'A and B':g.a.length?'B':'A';
    $('choose').disabled=!g.pairs.length;
    say('quality','No clip review loaded. Choose the timing JSON, up to 6 MiB.');
    if(!inventory.available)return displaySelection('Replay inventory unavailable. Refresh the offline checks before matching files.');
    if(!g.a.length||!g.b.length)return displaySelection('Still need '+missing+' in the supported inventory.'+excluded);
    if(!g.pairs.length)return displaySelection('The saved cards have other setup differences. Recheck both lineups.'+excluded);
    if(g.a.length===1&&g.b.length===1&&!inventory.deferred&&!inventory.unsupported&&!g.rejected){
      files=[g.a[0],g.b[0]];
      return displaySelection('One compatible pair found. Confirm these are the two battles you filmed.');
    }
    displaySelection('Select your A and B replays together to identify the right pair.'+excluded);
  }
  $('reset').onclick=()=>select(index);
  input('files','choose',async picked=>{
    const id=++selectionId;
    files=null;
    if(picked.length!==2||picked.some(f=>!f.size||f.size>16*1024*1024))
      return displaySelection('Choose two replays, each up to 16 MiB.');
    displaySelection('Matching both local files…');
    try{
      const hashes=[];
      for(const file of picked){
        const data=await file.arrayBuffer();
        const h=await crypto.subtle.digest('SHA-256',data);
        if(id!==selectionId)return;
        hashes.push(Array.from(new Uint8Array(h),b=>b.toString(16).padStart(2,'0')).join(''));
      }
      if(hashes[0]===hashes[1])return displaySelection('These files are copies. Choose separate A and B battles.');
      if(!api.choose(group(),hashes))return displaySelection('No compatible pair for these files. Check the matchup and refresh the offline checks.');
      files=hashes;displaySelection('The selected replays match the saved A and B setups.');
    }catch{if(id===selectionId)displaySelection('Could not match both files locally. Check that both are readable.');}
  });
  input('clips','import',async([file])=>{
    const id=++clipId;
    observation=null;drawActions();resetChecks();compare();
    say('quality','Checking both marked windows…');
    try{
      const data=await json(file,6*1024*1024);
      if(id!==clipId)return;
      drawActions(api.actions(data));
      observation=api.inspect(data,group().id);
      const n=observation.rows.filter(r=>r.delta!==null).length;
      const open=observation.rows.filter(r=>r.reason).map(r=>r.name+' · '+r.reason+'.');
      say('quality',observation.reason||[n+' of 3 ranks have a reviewed first flash in both windows.',...open].join(' '),n===3);
    }catch{
      if(id===clipId){
        observation=null;drawActions();
        say('quality','Choose a timing JSON up to 6 MiB. The earlier timing review was cleared.');
      }
    }
    if(id===clipId){resetChecks();compare();}
  });
  select(0);
})();
