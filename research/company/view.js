'use strict';
const $=id=>document.getElementById(id),data=JSON.parse($('data').textContent);
const txt=(id,s)=>{$(id).textContent=s;};
function make(parent,tag,s,cls){
  const element=document.createElement(tag);
  if(s!=null)element.textContent=s;
  if(cls)element.className=cls;
  parent.append(element);
  return element;
}
function line(id,values){
  const tr=$(id).insertRow();
  for(const value of values)tr.insertCell().textContent=value;
  return tr;
}
const metric=n=>n==null?'—':n===0?'0':n<.001?n.toFixed(5):n.toFixed(3);
const label=(p,late)=>String(late?p.late:p.early);
function trace(route,match){
  const frame=make($('traces'),'div',null,'trace');
  const title=make(frame,'div',null,'row');
  make(title,'span',route.mode,'trail');
  make(title,'span',match?'Matched poses':'Mixed poses','key');
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 510 99');
  svg.setAttribute('preserveAspectRatio','none');
  svg.setAttribute('aria-hidden','true');
  const segment=(x,y,u,v,color,width,dash)=>{
    const el=document.createElementNS(svg.namespaceURI,'line');
    for(const [k,n] of Object.entries({x1:x,y1:y,x2:u,y2:v,stroke:color,'stroke-width':width}))el.setAttribute(k,n);
    el.setAttribute('stroke-linecap','round');
    if(dash)el.setAttribute('stroke-dasharray',dash);
    svg.append(el);
  };
  const height=value=>14+(0.52-value)*398;
  for(const y of [.35,.52])segment(6,height(y),504,height(y),'#5d807a',1,'2 6');
  route.clips.forEach(({enter,leave},i)=>{
    const x=9+170*i,y=height(enter),end=height(leave);
    const color=match?'#a2e3c1':'#ffe5ac';
    segment(x,y,x+150,end,color,3);
    segment(x,y,x,y,color,10);segment(x+150,end,x+150,end,color,10);
    if(i<2){
      const to=height(route.clips[i+1].enter);
      if(Math.abs(to-end)>4)segment(x+160,end,x+160,to,'#ff9779',4,'5 6');
      else segment(x+150,end,x+170,to,color,2);
    }
  });
  frame.append(svg);
  const legend=make(frame,'div',null,'legend');
  for(const [i,n] of ['Prepare','Ram','Return'].entries())make(legend,'span',n+' · '+route.clips[i].seconds.toFixed(1)+' s');
}
function reload(fast){
  const [a,b]=data.paths.slice(fast?2:0);
  $('short').setAttribute('aria-pressed',String(fast));$('long').setAttribute('aria-pressed',String(!fast));
  $('traces').replaceChildren();trace(a,false);trace(b,true);
  const peak=(x,k)=>Math.max(...x.edges.map(e=>e[k]));
  txt('delta',metric(peak(a,'body'))+' → '+metric(peak(b,'body')));
  txt('action',fast?'The gap falls after the ramrod stroke. MatchedShort uses the fast return while keeping the preparation and ramrod.':
    'The gap falls before the ramrod stroke. MatchedLong uses the longer preparation while keeping the ramrod and return.');
  $('metrics').replaceChildren();
  for(const [k,name] of Object.entries({hips:'Hip height',hands:'Hands',feet:'Feet',weapon:'Weapon root'})){
    const row=line('metrics',[name,metric(peak(a,k)),metric(peak(b,k))]);
    row.cells[1].className='bad';row.cells[2].className='good';
  }
  txt('durationNote','One pass through these clips totals '+a.seconds.toFixed(1)+' s in '+a.mode+' and '+b.seconds.toFixed(1)+
    ' s in '+b.mode+'. '+(fast?'Check for missing sound and a rushed return.':'Check for a long pause before ramming.')+
    ' The combat reload timer is separate.');
  $('lengths').replaceChildren();
  for(const p of data.paths)line('lengths',[p.mode,...p.clips.map(c=>c.seconds.toFixed(1)+' s'),p.seconds.toFixed(1)+' s']);
  const list=profile=>profile.clips.map(c=>c.cues??'—').join(' / ');
  txt('cues','Matched trigger counts in the selected control and trial are '+list(a)+' and '+list(b)+
    '. A dash means no corresponding event file was found. Playback remains unverified.');
}
$('short').onclick=()=>reload(true);$('long').onclick=()=>reload(false);reload(true);
const words=name=>name.replace(/^personality_/,'').replace(/^uplmx_/,'Uppland ').replace(/^man_/,'').replaceAll('_',' ');
const roleLabels=['Ready to aim → aim','Aim → shot','Kneel to aim → aim','Kneeling aim → shot','Preparation → ram','Ram → return','Return → kneeling ready'];
for(const role of data.roles)$('role').add(new Option(words(role.name),role.name));
function showRole(){
  const r=data.roles.find(q=>q.name===$('role').value);
  txt('roleNote',r.layouts+' distinct table '+(r.layouts===1?'definition':'definitions')+' · '+r.walls.join(' or ')+' explicit pike wall actions. '+
    (r.layouts>1?'The installation includes more than one definition. Priority is unverified.':''));
  $('roleTable').replaceChildren();
  r.edges.forEach((e,i)=>{
    const row=line('roleTable',[roleLabels[i],e.pairs,metric(e.hips?.[1]),metric(e.body?.[1]),metric(e.feet?.[1])]);
    if(e.hips?.[1]>.1)row.cells[2].className='bad';
  });
}
$('role').onchange=showRole;showRole();
const {command}=data;
if(command){
  $('party').hidden=false;
  if(data.proof){
    $('proof').src=data.proof;
    $('credit').href='../company/'+command.hash.slice(0,16)+'/CREDITS.md';
    $('art').hidden=false;
  }
  let chosen=698;
  const originals=['Compare the line against 692. The wall ability and equipment also change.',
    'Use this card as the wall reference. Compare the two officers and bearer with the drummer group in 696.',
    'This also changes the melee profile. Keep it out of the command comparisons.',
    'A pike lieutenant replaces the second officer. Check that the weapon clears the flag.',
    'The captain carries a spontoon. Compare him with the sword officer on 692.',
    'All three roles use the original Swedish line assignments. Compare first with 692.'];
  const late=()=>$('era').value==='late';
  const price=n=>Number(n)-(late()?40:0);
  const update=s=>s.replace(/\b(?:69[1-9]|70[1-3])\b/g,k=>price(k));
  function select(card){
    chosen=card.early;
    for(const b of $('cards').children)b.setAttribute('aria-pressed',String(Number(b.value)===chosen));
    txt('cardName',label(card,late())+' · '+card.title.split(' - ')[1]);
    txt('plan',update(card.note||originals[chosen-691]));
    $('partyDetails').replaceChildren();
    card.inputs.forEach((id,i)=>{
      const el=make($('partyDetails'),'div',null,'actor');
      make(el,'span',['First slot','Second slot','Colour party'][i]+(card.edited.includes(i+4)?' · changed':''),'eyebrow');
      const specs=command.candidates[id];
      make(el,'b',words(specs[0][3]));
      for(const [model,route] of specs){
        const detail=make(el,'small',words(model)+' · '+words(route)+' ');
        const b=make(detail,'a','Inspect');
        b.href='#role';
        b.onclick=()=>{$('role').value=route;showRole();};
      }
    });
  }
  function render(){
    $('cards').replaceChildren();
    for(const c of command.cards){
      const b=make($('cards'),'button');
      b.value=c.early;
      make(b,'b',label(c,late()));make(b,'small',c.title.split(' - ')[1]);
      b.onclick=()=>select(c);
    }
    select(command.cards.find(c=>c.early===chosen));
    suggest();
  }
  function suggest(){
    const text={both:'Compare 692 and 696 first. Use only the six original Plates cards for this baseline.',
      leader:'Compare 692 and 697. In a second comparison use 702 and 703 to isolate explicit wall motions for the first officer.',
      music:'Compare 692 and 698. Watch the second slot during a turn, then a reload. Hold the other two command roles constant.',
      banner:'Compare 692 and 699. The ensign alone changes. Check the flag position on level ground before and after turning.',
      wall:'Compare 692 and 701 for the lieutenant, then 702 and 703 for the captain. These pairs differ by the presence of 27 wall commands in one slot.',
      line:'Keep all Uppland variants out. In separate sessions compare Österbottens KneelShort with MatchedShort. Score only a visible kneeling reload.'};
    txt('suggest',update(text[$('issue').value]));
  }
  $('era').onchange=render;$('issue').onchange=suggest;render();
  $('candidate').hidden=false;
  txt('candidate','The separate Plates and Command names files would add '+command.labels.map(t=>t.rows-t.oldRows).join(' and ')+
    ' titles respectively. Both reconstructions preserve every earlier row. Only a future isolated English installation can test the actual result. Keep the original UPC file untouched.');
}
for(const [key,stats] of Object.entries(data.catalogues))line('catalogues',[key,stats.rows.toLocaleString('en-US'),stats.matched,stats.multiple]);
for(const k of data.catalogues.DME_UPC_v6_3.missing)make($('missing'),'li',k);
