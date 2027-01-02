'use strict';
(()=>{
const el=id=>document.getElementById(id),button=(text,handler)=>{
  const b=document.createElement('button');b.textContent=text;b.type='button';b.onclick=handler;return b;
};
const subjects=[
 ['Bavarian line','Sweden against Bavarian line infantry','Keep the same facing for two cycles. Watch for kneeling, fire in sequence and any retreat.','300 foot vs 300 foot'],
  ['Russian horse','Sweden against the Regiment of Horse','Keep the line still. Watch from the flank and count only shots before contact. Note any uncommanded retreat.','300 foot vs 120 horse'],
  ['Command the riders','Russia against the Swedish AI','Use the same approach for both cards. Halt inside range or charge from outside it in a fresh battle. Keep the two approaches in separate sessions.','120 horse vs 300 foot']
];
const flags=['Unknown','Fired','Did not fire'],ranks=['Front','Middle','Rear'];
const choices=[
 ['Opening pattern','Unclear','One rank','In sequence','Together by eye','Mixed','No shot before contact'],
 ['Reload posture','Unclear','Standing','Kneeling','Mixed','No time to reload'],
 ['Swedish movement','Unclear','Held position','Turned or reformed','Withdrew','Ordered movement'],
 ['Skirmish button','Unverified','Not visible','Visible and off','Visible and on'],
 ['Second cycle','Unclear','In sequence','Together by eye','Mixed','One rank','No time before contact'],
 ['Approach','Unverified','Halted inside range','Charged from outside','Other or unclear'],
 ['First aim','Unclear','Already in line','Before the last man','As the line formed','After the last man']
];
const shown=(s,k)=>!(s===0&&k===5||s===1&&k===6||s===2&&k===3);
const blank=()=>({fire:[[0,0,0],[0,0,0]],fields:choices.map(()=>0)});
const fresh=()=>subjects.map(()=>[blank(),blank()]);
const key='svea.oster.v1.'+KIT.revision;
let selected=0,observations=fresh(),resetPending=false;
// A timeline change is a reminder only. Never attribute a manual mark to a
// launch, replay, run, observer or receipt based on the time the page opened.
const marker=KIT.last?.at||'no-report';
const marked=pair=>pair.some(card=>card.fire.flat().some(Boolean)||card.fields.some(Boolean));
const reviewed=subjects.map(()=>marker);
function retained(){
  return marked(observations[selected])&&reviewed[selected]!==marker;
}
function inRange(x,n){return Number.isInteger(x)&&x>=0&&x<n;}
function list(a,n,cb){return Array.isArray(a)&&a.length===n&&a.every(cb);}
function valid(a){
  return list(a,3,pair=>list(pair,2,card=>card&&list(card.fire,2,f=>list(f,3,v=>inRange(v,3)))&&
    list(card.fields,choices.length,(v,k)=>inRange(v,choices[k].length-1))));
}
function storageError(){el('persistence').textContent='Notes are in memory only. Export before closing.';}
try{
  const old=JSON.parse(localStorage.getItem(key));
  if(old&&valid(old.observations)&&inRange(old.selected,3)){
    observations=old.observations;selected=old.selected;
    observations.forEach((pair,i)=>{
      if(marked(pair)&&old.reviewed?.[i]!==marker)reviewed[i]=null;
    });
    el('persistence').textContent='Your last local notes are shown. Reset this pair before a new run.';
  }else el('persistence').textContent='Marks stay in this browser. Export a copy to keep them.';
}catch{storageError();}
function persist(){
  try{localStorage.setItem(key,JSON.stringify({observations,selected,reviewed}));el('persistence').textContent='Saved in this browser. Export a copy before resetting.';}
  catch{storageError();}
}
const cycleNames=['Opening','Next cycle'];
function status(){
  const [a,b]=observations[selected],out=el('verdict');
  const say=(text,warn=false)=>{out.textContent=text;out.classList.toggle('warn',warn);};
  const older=retained();
  el('older').hidden=!older;
  el('cards').inert=older;
  if(older){
    el('warning').textContent='The saved setup report changed or these marks have no report date. Export them before resetting for a fresh pair. Keep them if you are continuing the same notes.';
    return say('Review the retained marks above. No replay has been assigned to these notes.',true);
  }
  if([a,b].some(x=>x.fields[2]===3))return say('Withdrawal marked. Check skirmish orders and morale before using this as a stationary comparison.',true);
  if([a,b].some(x=>x.fields[2]>1||x.fields[3]===3))return say('Movement or an active skirmish order may affect firing. Keep this observation separate.',true);
  if(selected!==0&&a.fields[5]&&b.fields[5]&&a.fields[5]!==b.fields[5])return say('The two approaches differ. Compare halt to halt or charge to charge.',true);
  const count=t=>t.filter(n=>n===1).length;
  for(const x of [a,b]){
    for(const i of [0,1]){
      const choice=x.fields[i?4:0],row=x.fire[i],n=count(row);
      const single=i?4:1,sequence=i?[1,2]:[2,3];
      if((choice===5&&n)||(choice===single&&(n>1||(!row.includes(0)&&n!==1)))||
         (sequence.includes(choice)&&row.filter(k=>k!==2).length<2))
        return say('Check the '+cycleNames[i].toLowerCase()+' marks. The rank count and selected pattern disagree.',true);
    }
  }
  if(observations[selected].every(x=>x.fire.flat().every(k=>!k)&&x.fields[6]===0))
    return say('Click each rank to mark Fired, Did not fire or Unknown. Use a shortcut only when you could see all three ranks.');
  const parts=a.fire.map((row,i)=>{
    if(i&&[a,b].some(x=>x.fields[4]===5))return 'Next cycle cut short. No comparison.';
    if(row.includes(0)||b.fire[i].includes(0))return cycleNames[i]+' incomplete.';
    return cycleNames[i]+' ranks firing · A '+count(row)+' / B '+count(b.fire[i])+'.';
  });
  if([a,b].some(x=>x.fields[2]===0))parts.push('Movement unconfirmed.');
  if(selected!==2&&b.fields[3]===1)parts.push('B’s button was out of view. Skirmish order unknown.');
  if(selected!==2&&b.fields[3]===2&&b.fields[2]===1&&b.fire[0].slice(1).includes(1))
    parts.push('B held position with skirmishing off and fired from behind the front rank.');
  if(selected!==0&&[a,b].some(x=>![1,2].includes(x.fields[5])))parts.push('Confirm both approaches.');
  if([a,b].some(x=>x.fields[6]===2))parts.push('Aim began before the line finished forming.');
  say(parts.join(' '));
}
function resetButton(){resetPending=false;el('clear').textContent='Reset this pair';}
function changed(){resetButton();persist();status();}
function card(spec,notes){
  const box=el('sheet').content.cloneNode(true),q=name=>box.querySelector('.'+name);
  q('seal').textContent=spec.letter;
  q('eyebrow').textContent=spec.letter==='A'?'Original · flag off':'Trial · flag on';
  q('identity').querySelector('h3').textContent=KIT.dry?spec.name:(spec.letter==='A'?'Österbottens':'Österbottens B');
  q('cost').querySelector('b').textContent=spec.price;
  for(const [i,row] of notes.fire.entries()){
    const cycle=el('cycle').content.cloneNode(true),heading=cycleNames[i];
    cycle.querySelector('h4').textContent=heading;
    const group=cycle.querySelector('.ranks'),buttons=cycle.querySelector('.shortcuts');
    function draw(j){
      const flag=row[j],b=group.children[j];
      b.dataset.flag=flag;
      b.querySelector('small').textContent=flags[flag];
      b.setAttribute('aria-label',[spec.letter,heading,ranks[j],flags[flag]].join(', '));
    }
    for(const [j,name] of ranks.entries()){
      const b=button('',()=>{row[j]=(row[j]+1)%3;draw(j);changed();});
      b.className='rank';b.title='Click to cycle through Fired, Did not fire and Unknown';
      b.innerHTML='<span class="dots" aria-hidden="true">'+'<i></i>'.repeat(6)+'</span><b></b><small></small>';
      b.querySelector('b').textContent=name;group.append(b);draw(j);
    }
    for(const [label,pattern] of [['Front only',[1,2,2]],['All three',[1,1,1]],['Clear',[0,0,0]]]){
      const b=button(label,()=>{pattern.forEach((n,k)=>{row[k]=n;draw(k);});changed();});
      b.setAttribute('aria-label',[spec.letter,heading,label].join(', '));buttons.append(b);
    }
    q('cycles').append(cycle);
  }
  for(const [k,[label,...options]] of choices.entries()){
    if(!shown(selected,k))continue;
    const tag=document.createElement('label'),s=document.createElement('select');
    tag.textContent=label;
    options.forEach((v,i)=>s.add(new Option(v,String(i))));
    s.value=String(notes.fields[k]);
    s.setAttribute('aria-label',spec.letter+' '+label);
    s.onchange=()=>{notes.fields[k]=Number(s.value);changed();};
    tag.append(s);q('fields').append(tag);
  }
  el('cards').append(box);
}

function draw(){
  const [,title,task,tag]=subjects[selected];
  el('title').textContent=title;el('task').textContent=task;
  if(selected===2)el('task').textContent+=' The prices identify the opposing Swedish cards. Your funds are Russian.';
  else{
    const funds=KIT.lineups.filter(p=>p.id===selected+1).map(p=>p.letter+' '+(10000-p.price).toLocaleString('en-US'));
    el('task').textContent+=' From 10,000 Swedish funds, look for '+funds.join(' and ')+' remaining.';
  }
  el('conditions').textContent=tag;
  [...el('tabs').children].forEach((b,k)=>b.setAttribute('aria-pressed',k===selected));
  el('cards').replaceChildren();
  KIT.lineups.filter(p=>p.id===selected+1).forEach((spec,k)=>card(spec,observations[selected][k]));
  const last=el('last');last.replaceChildren();
  const label=document.createElement('b');
  label.textContent='Saved setups · ';last.append(label);
  if(KIT.last){
    const item=KIT.last.pairs.find(g=>g.id===selected+1);
    const text=item?item.status:KIT.last.pairs.length?'This matchup was not present.':KIT.last.status;
    last.append(new Date(KIT.last.at).toLocaleString()+' · '+text+'. Manual marks are separate.');
    if(item?.orderReview?.length){
      const box=document.createElement('div');box.className='requests';
      const strong=document.createElement('b');strong.textContent='Recorded requests';box.append(strong);
      for(const line of item.orderReview){
        const p=document.createElement('p');p.textContent=line;box.append(p);
      }
      box.append('The markers are end-of-phase commands. Counts do not identify the shooter, prove movement or confirm skirmish mode.');
      last.append(box);
    }
  }else last.append('No paired launch recorded here. '+(KIT.dry?'Six presets built offline.':'Set up these armies manually.')+' Save A and B separately, then refresh after exit.');
  status();resetButton();
}
subjects.forEach(([name],k)=>{
  const tab=button(name,()=>{selected=k;draw();});
  const n=document.createElement('span');n.textContent='0'+(k+1);tab.prepend(n);el('tabs').append(tab);
});
el('revision').textContent=KIT.revision.slice(0,8);
el('how').onclick=()=>{
  const g=el('guide');g.hidden=!g.hidden;
  el('how').setAttribute('aria-expanded',String(!g.hidden));
  el('how').querySelector('span').textContent=g.hidden?'+':'−';
};
el('copy').onclick=async()=>{
  const code=document.querySelector('code');
  try{await navigator.clipboard.writeText(code.textContent);el('copy').textContent='Copied';}
  catch{const selection=getSelection();selection.selectAllChildren(code);el('copy').textContent='Press Ctrl+C';}
};
el('clear').onclick=()=>{
  if(!resetPending){resetPending=true;el('clear').textContent='Confirm reset';return;}
  observations[selected]=[blank(),blank()];reviewed[selected]=marker;draw();changed();
};
el('retain').onclick=()=>{if(retained()){reviewed[selected]=marker;changed()}};
el('save').onclick=()=>{
  const pairs=observations.map((p,i)=>({matchup:subjects[i][1],cards:p.map((x,j)=>({
    card:KIT.lineups[2*i+j].letter,
    ranks:x.fire.map(row=>Object.fromEntries(row.map((v,k)=>[ranks[k],flags[v]]))),
    notes:Object.fromEntries(choices.flatMap(([label,...options],k)=>shown(i,k)?[[label,options[x.fields[k]]]]:[]))
  }))}));
  const needsReview=observations.map((p,i)=>marked(p)&&reviewed[i]!==marker);
  const data={version:1,source:'Manual observations only',revision:KIT.revision,exported:new Date().toISOString(),pairs,needsReview};
  const a=document.createElement('a');a.download='Svea-firing-'+Date.now()+'.json';
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
};
draw();
})();
