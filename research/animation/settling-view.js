'use strict';
function showSettling({pair,motion,$,buttons,mark,say,sec}){
  const {rest,jobs,reel}=pair;
  const sides=['stock','trial'],sideNames=['Control','Trial'],colours=['ctrl','try'];
  const parts=['Pelvis','Upper spine','Left shoulder','Right shoulder','All four'];
  const signed=n=>n<0?'−'+(-n):n?'+'+n:'0';
  const judge={stock:'Control',trial:'Trial',overlap:'Overlap',unknown:'Unknown'};
  const node=(tag,cls,txt)=>{
    const el=document.createElement(tag);el.className=cls;
    if(txt!==undefined)el.textContent=txt;
    return el;
  };
  const item=(row,role,cls,txt)=>{
    const span=node('span',cls,txt);span.setAttribute('role',role);row.append(span);return span;
  };
  const watch={
    DEATH_CHARGE_1:'Watch the shoulders drop, then follow the belt. Does the body glide forward as one piece?',
    DEATH_RUN_TRAINED_4:'Track the shoulders against the belt. Do they keep turning as the soldier moves forward?',
    DEATH_MARCH_5:'Compare the last step with the movement that follows the landing.',
    DEATH_RELOAD_2:'Watch the right shoulder, then check whether the musket clears the body.',
    DEATH_KNEEL_5:'Check the pelvis after the upper body drops over the raised knee.',
    DEATH_KNEEL_POISED_1:'Watch the right shoulder open as the man rolls back.',
    DEATH_STAND_3:'Follow the fold from the knees to the chest. Does the left shoulder keep moving?',
    DEATH_STAND_4:'Compare how long the two shoulders take to reach their final height.',
    DEATH_STAND_TRAINED_4:'Watch for a second roll after the first low pose.'
  };
  const peak=Math.max(.01,...jobs.flatMap(j=>sides.flatMap(s=>
    j[s].rest.follow.filter(Boolean).flatMap(x=>[x.hip,x.shift]))));
  const scale=Math.ceil(10*peak)/10;
  say('travelScale','Same scale for every motion · 0 to '+scale.toFixed(1)+' clip units');
  let axis='height',radius=1,edge=1;
  function chart(job){
    const bySide=sides.map(s=>job[s].rest[axis][radius]);
    const bands=bySide.map(r=>[...r.joints,r.all]);
    // Keep the cue line fixed while changing measurement or tolerance.
    const times=sides.flatMap(s=>['height','space'].flatMap(key=>
      job[s].rest[key].flatMap(r=>[...r.joints,r.all]))).filter(b=>b&&b.from!==null);
    const lo=100*Math.floor(Math.min(-100,...times.map(b=>b.from))/100);
    const hi=100*Math.ceil(Math.max(100,...times.map(b=>b.to))/100);
    const at=t=>100*(t-lo)/(hi-lo)+'%';
    $('jointChart').style.setProperty('--cue',at(0));
    say('plotLabel',signed(lo)+' to '+signed(hi)+' ms');
    $('jointRows').replaceChildren();
    for(const [i,label] of parts.entries()){
      const row=node('div','jointRow');row.setAttribute('role','row');
      item(row,'rowheader','',label);
      const lane=item(row,'cell','jointLane');
      lane.setAttribute('aria-label','Times in milliseconds');
      for(const [s,series] of bands.entries()){
        const b=series[i],valid=b&&b.from!==null;
        const value=valid?signed(b.from)+' … '+signed(b.to):b?'From start':'Short tail';
        const cell=item(row,'cell','bandValue '+colours[s],value);
        if(!valid)continue;
        const bar=node('i',colours[s]);
        bar.style.left=at(b.from);bar.style.width=100*(b.to-b.from)/(hi-lo)+'%';
        bar.title=cell.title=sideNames[s]+' · '+label+' · '+value+' ms';
        lane.append(bar);
      }
      $('jointRows').append(row);
    }
    const comparison=rest.counts[axis][radius];
    const winner=comparison.scores[jobs.indexOf(job)];
    const call=winner==='overlap'?'The samples cannot distinguish which pose was closer to the cue.':
      winner==='unknown'?'There is too little evidence to compare timing.':
        'The sustained pose in '+judge[winner]+' is closer to the cue.';
    say('restFinding',motion[job.slot]+' · '+call);
    const returns=bySide.flatMap((r,i)=>r.all?.reentry?
      [sideNames[i]+' briefly met the limit '+r.all.reentry+' ms before staying inside.']:[]);
    say('returnNote',returns.join(' '));$('returnNote').hidden=!returns.length;
  }
  function travel(job){
    const clips=sides.map(s=>job[s].rest.follow);
    const same=job.landing%rest.step===0;
    const current=same?1:edge;
    for(const [i,b] of buttons('edge').entries()){
      b.disabled=same&&i===0;
      b.textContent=same?'Cue frame':i===0?'Earlier frame':'Later frame';
      b.hidden=same&&i===0;
    }
    mark('edge',current);
    const data=clips.map(c=>c[current]);
    $('followRows').replaceChildren();
    say('fallCue','Heavy body marker at '+sec(job.landing)+'. '+(same?'It falls on a sample.':
      'Try both surrounding frames as the start.'));
    if(data.some(d=>!d)){
      say('followTimes','The clip ends before this interval is complete.');
      say('followNote','');return;
    }
    say('followTimes',sec(data[0].from)+' to '+sec(data[0].to)+' · '+signed(data[0].from-job.landing)+' ms start offset');
    for(const [key,label] of [['hip','Pelvis travel'],['shift','Torso shift']]){
      const block=node('div','travelBlock');
      block.append(node('strong','',label));
      for(const [i,v] of data.entries()){
        const row=node('div','travelRow '+colours[i]);
        const background=node('span','travelRail'),bar=node('i','');
        bar.style.width=100*v[key]/scale+'%';background.append(bar);
        row.append(node('span','',sideNames[i]),background,node('b','',v[key].toFixed(3)));
        block.append(row);
      }
      $('followRows').append(block);
    }
    const gap=data[1].hip-data[0].hip;
    say('followNote',Math.abs(gap)<.0011?'The two horizontal distances are within 0.001 clip units.':
      'The pelvis travels '+Math.abs(gap).toFixed(3)+' clip units farther in '+sideNames[Number(gap>0)]+'.');
  }
  function render(){
    const value=$('case').value,job=jobs.find(j=>j.slot===value);
    $('restCase').value=value;
    mark('fall',value);mark('axis',axis);mark('radius',radius);
    say('watchNote',watch[value]);
    chart(job);travel(job);
    for(const b of buttons('inspect'))b.setAttribute('aria-pressed',String(b.dataset.inspect===value));
    if(reel){
      const source=node('a','','View Trial at the cue · '+motion[value]+' ↗');
      source.id='watchFall';source.target='_blank';source.rel='noopener noreferrer';
      source.href='../animation/under-fire/Under-fire.html?shot='+encodeURIComponent(reel.shots[value])+'&cue=ground';
      $('reelLink').replaceChildren(source);$('reelLink').hidden=false;
    }
  }
  function choose(slot){
    $('case').value=slot;
    $('case').dispatchEvent(new Event('change'));
  }
  const rows=$('allRows');
  for(const [i,job] of jobs.entries()){
    $('restCase').add(new Option(motion[job.slot],job.slot));
    const row=rows.insertRow();
    const button=node('button','',motion[job.slot]);
    button.dataset.inspect=job.slot;
    button.onclick=()=>{
      choose(job.slot);
      $('restCase').focus({preventScroll:true});$('settling').scrollIntoView();
    };
    row.insertCell().append(button);
    for(const view of ['height','space'])for(const r of rest.counts[view]){
      const key=r.scores[i],cell=row.insertCell();
      cell.textContent=judge[key];cell.className=key;
      cell.dataset.label=(view==='height'?'Height ':'3D ')+r.radius.toFixed(2);
      cell.setAttribute('aria-label',cell.dataset.label+' · '+judge[key]);
    }
  }
  const list=rest.trial.map(slot=>motion[slot].toLowerCase());
  say('stableResults',list.length+' of '+jobs.length+' motions have a smaller gap to the cue in Trial at every setting'+
    (list.length?' ('+list.join(', ')+')':'')+'. Control has a smaller gap at every setting in '+rest.stock.length+'.');
  say('filmProof',reel?'The silent illustration matches the Trial identifier and the two cue times for every clip. We checked '+
    reel.count.toLocaleString('en-US')+' coordinate values for the four measured landmarks against the packed clips. The equipment is illustrative.':
    'No matching illustrated preview was verified for the current Trial.');
  $('case').addEventListener('change',render);
  $('restCase').onchange=()=>choose($('restCase').value);
  for(const b of buttons('fall'))b.onclick=()=>choose(b.dataset.fall);
  for(const b of buttons('axis'))b.onclick=()=>{axis=b.dataset.axis;render();};
  for(const b of buttons('radius'))b.onclick=()=>{radius=Number(b.dataset.radius);render();};
  for(const b of buttons('edge'))b.onclick=()=>{edge=Number(b.dataset.edge);render();};
  $('toSettling').hidden=false;
  render();
  if(location.hash==='#settling')$('settling').scrollIntoView();
}
