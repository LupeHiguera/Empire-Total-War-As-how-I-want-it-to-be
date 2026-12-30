'use strict';
(()=>{
const by=id=>document.getElementById(id);
const data=JSON.parse(by('data').textContent),{preparations:motions,kit}=data;
const [short,long]=motions;
const title=['Short','Long'],colours=['#82e1cc','#ffc579'];
const seconds=(ms,digits=2)=>(ms/1000).toFixed(digits);
const percent=n=>(n*100).toFixed(1)+'%';
const clock=by('clock'),frame=by('frame');
const angle=s=>Math.asin(Math.min(1,Math.max(-1,s.rise)))*180/Math.PI;
const value=(n,places=3)=>n===null?'—':n.toFixed(places);
const formatBand=b=>percent(b[0])+' to '+percent(b[2]);
// Fixed strings and generated numbers only. All recording inputs stay out of HTML.
function table(labels,rows){
  return '<table><thead><tr>'+labels.map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
}
by('instruments').innerHTML=motions.map((m,i)=>
  '<div class="inset '+(i?'long':'short')+'"><svg class="dial" viewBox="0 0 150 115" aria-hidden="true">'+
  '<path d="M 21 10 A 94 94 0 0 1 115 104" stroke="currentColor" fill="none" opacity=".4" stroke-width="2"/>'+
  '<path d="M 21 6 V 104 H 128" stroke="#65828c" fill="none"/>'+
  Array.from({length:10},(_,j)=>'<path transform="rotate('+(-10*j)+' 21 104)" d="M '+(j%3?109:103)+' 104 H 115" stroke="currentColor" stroke-width="1.7"/>').join('')+
  '<g id="needle'+i+'"><path d="M 21 104 H 118" stroke="currentColor" stroke-linecap="round" stroke-width="5"/>'+
  '<circle cx="118" cy="104" r="5" fill="currentColor"/></g><circle cx="21" cy="104" r="7" fill="#0d2531" stroke="currentColor" stroke-width="3"/></svg>'+
  '<div><small>'+title[i]+' · '+seconds(m.duration)+' s</small><span class="degrees" id="angle'+i+'"></span><p id="pose'+i+'"></p></div></div>'
).join('');
const last=long.duration,now=()=>Number(frame.value);
frame.max=last;
const at=(i,ms)=>motions[i].samples[Math.round(ms/50)];
const chart=by('trace');
let tx,ty;
function draw(){
  const w=chart.clientWidth,h=chart.clientHeight;
  if(!w||!h)return;
  tx=ms=>30+(w-56)*ms/last;
  ty=v=>h-29-v*(h-45)/90;
  const axis=(x,y,label,anchor='middle')=>'<text x="'+x+'" y="'+y+'" fill="#bdcfd7" font-size="12" text-anchor="'+anchor+'">'+label+'</text>';
  const ticks=w<410?[0,2000,4000,6500]:[0,1000,2000,3000,4000,5000,6000,6500];
  chart.setAttribute('viewBox','0 0 '+w+' '+h);
  chart.innerHTML=[0,45,90].map(v=>axis(0,ty(v)+4,v+'°','start')+
    '<path d="M 30 '+ty(v)+' H '+tx(last)+'" stroke="#365160"/>').join('')+
    ticks.map(ms=>axis(tx(ms),h-7,ms/1000+'s')).join('')+
    motions.map(({samples,marks},i)=>{
      const u=marks.up;
      return '<rect x="'+tx(u[0])+'" y="6" width="'+(tx(u[2])-tx(u[0]))+'" height="'+(h-35)+'" fill="'+colours[i]+'" opacity=".12"/>'+
        '<polyline fill="none" stroke="'+colours[i]+'" stroke-width="2.6" '+(i?'stroke-dasharray="6 3" ':'')+'points="'+
        samples.map(s=>tx(s.ms).toFixed(2)+','+ty(angle(s)).toFixed(2)).join(' ')+'"/>';
    }).join('')+'<g id="cursor"></g>';
  cursor();
}
function cursor(){
  if(!by('cursor'))return;
  const x=tx(now());
  by('cursor').innerHTML='<path d="M '+x+' 4 V '+ty(0)+'" stroke="#fff" opacity=".77" stroke-width="1.5"/>'+
    motions.map((m,i)=>{
      const s=at(i,now());
      if(!s)return '';
      const y=ty(angle(s));
      return i?'<rect x="'+(x-5)+'" y="'+(y-5)+'" width="10" height="10" fill="'+colours[i]+'" stroke="#0d2531"/>':
        '<circle cx="'+x+'" cy="'+y+'" r="5.6" fill="'+colours[i]+'" stroke="#0d2531"/>';
    }).join('');
}
function scrub(ms){
  frame.value=ms;
  clock.textContent=seconds(now())+' s';
  frame.setAttribute('aria-valuetext',clock.textContent);
  by('back').disabled=now()===0;by('next').disabled=now()===last;
  motions.forEach((m,i)=>{
    const s=at(i,now());
    by('needle'+i).style.opacity=s?1:0;
    by('needle'+i).setAttribute('transform','rotate('+(-(s?angle(s):0))+' 21 104)');
    by('angle'+i).textContent=s?value(angle(s),1)+'°':'Ended';
    by('pose'+i).textContent=s?'Hand to head · '+value(s.head,2)+' units':'First ramrod timing unknown';
  });
  const gap=at(0,now())?angle(at(1,now()))-angle(at(0,now())):null;
  by('contrast').textContent=gap===null?'Only the long preparation still has samples. Later ramrod or ready poses are excluded.':
    Math.abs(gap)<2?'Both barrel angles are within 2° here. Try the split at 3.50 seconds.':
    'The '+(gap>0?'long':'short')+' motion holds the barrel '+value(Math.abs(gap),1)+'° higher at this instant.';
  cursor();
}
const steps=[['Hand near face',short.marks.head[1]],['Long rises',long.marks.up[1]],['Compare at 3.50 s',3500],
  ['Short rises',short.marks.up[1]],['Short ends',short.duration],['Long ends',long.duration]];
by('steps').innerHTML=steps.map(([text,t])=>'<button data-ms="'+t+'">'+text+'</button>').join('');
for(const button of by('steps').children)button.onclick=()=>scrub(button.dataset.ms);
by('back').onclick=()=>scrub(now()-50);by('next').onclick=()=>scrub(now()+50);
frame.oninput=()=>scrub(frame.value);
chart.onclick=e=>{
  const x=e.clientX-chart.getBoundingClientRect().left;
  scrub(Math.round((x-tx(0))/(tx(last)-tx(0))*last/50)*50);
};
scrub(now());draw();new ResizeObserver(draw).observe(chart);
by('ratios').innerHTML=motions.map(({marks:{head,up,rod,fraction:f}},i)=>
  '<div><div class="line"><strong>'+title[i]+'</strong><b>'+percent(f[1])+'</b></div>'+
  '<div class="strip"><span style="left:'+percent(f[0])+';width:'+percent(f[2]-f[0])+'"></span><i style="left:'+percent(f[1])+'"></i></div>'+
  '<div class="line tiny"><span>Hand at '+seconds(head[1])+' s</span><span>Rise at '+seconds(up[1])+' s</span><span>Join at '+seconds(rod[1])+' s</span></div>'+
  '<p class="tiny">Reference band · '+formatBand(f)+'</p></div>').join('');
const grid=data.projection;
for(const e of grid.errors)by('lensError').add(new Option('±'+e+' ms',String(e)));
by('lensError').value='75';
function lens(){
  const index=grid.errors.indexOf(+by('lensError').value),k=+by('lensRule').value;
  let right=0,wrong=0,total=0;
  const rows=grid.pitch.map((tilt,i)=>{
    const cells=grid.yaw.map((yaw,j)=>{
      const entry=grid.cells[i*grid.yaw.length+j];
      let n=0,ok=0,miss=0;
      for(const g of entry.groups){n+=g.n;ok+=g.counts[index][k];miss+=g.counts[index][k+1];}
      right+=ok;wrong+=miss;total+=n;
      const style=miss?'warn':ok===n?'full':ok*2>=n?'good':'low';
      const text=tilt+'° high, '+yaw+'° from the side · '+ok+' correct, '+miss+' wrong, '+(n-ok-miss)+' unresolved';
      return '<td class="'+style+'" title="'+text+'" aria-label="'+text+'">'+Math.round(100*ok/n)+'<span class="pc">%</span>'+(miss?'!':'')+'</td>';
    });
    return '<tr><th scope="row">'+tilt+'°</th>'+cells.join('')+'</tr>';
  });
  by('lens').innerHTML='<table><thead><tr><th>↑ / →</th>'+grid.yaw.map(v=>'<th scope="col">'+v+'°</th>').join('')+
    '</tr></thead><tbody>'+rows.join('')+'</tbody></table>';
  by('lensText').textContent=right+' correct, '+wrong+' wrong and '+(total-right-wrong)+' unresolved across '+total+' projections.';
}
by('lensError').onchange=lens;by('lensRule').onchange=lens;lens();
const cards=['Original Swedish line. Check its stance and appearance first.',
  'Private copy. Look for the same drill and equipment as the source.',
  'Both commands point to the 4.90 s motion. Watch for a late rise.',
  'Both point to the 6.50 s motion. Look for the earlier rise and longer hold.'];
by('list').innerHTML=kit.cards.map((c,i)=>'<div class="sheet card"><div class="line"><span class="kicker">'+c.code+
  '</span><small>'+c.price.join(' / ')+'</small></div><h3>'+c.title+'</h3><p>'+cards[i]+'</p><span class="mono">'+c.name+'</span></div>').join('');
by('preview').textContent=kit.presets?kit.preview+' lines up Control, Short and Long against three Bavarian lines. Use that battle for the view. Take timing measurements from fresh individual setups.':
  'No matching settings header was available. Select cards manually. The listed setup names are reference labels only.';
by('kitNote').textContent='Each card has 300 men at the test scale. The two costs help identify it if the title or picture is missing. The kit is local and awaits an attended test.';
by('revision').textContent=kit.presets+' setups · '+kit.revision;
function lastRun(record){
  const states={missing:'No session recorded for this comparison.',
    unverified:'The run could not be tied to this kit revision.',
    interrupted:'The previous session did not close cleanly. Check recovery before testing again.',
    'no-recording':'No usable new replay in the last session.',
    unreadable:'The local record could not be checked.'};
  const state=record?.state||'missing';
  if(record?.at)by('when').textContent=new Date(record.at).toLocaleString();
  if(state!=='observed'){by('last').textContent=states[state]||states.unreadable;return;}
  const list=record.seen.map(id=>kit.cards[id].code);
  const preview=record.previews.length?(record.previews[0].expected?' Group roster as expected.':' Check the group roster.'):'';
  const warnings=record.warnings.length?' Recheck '+record.warnings.map(i=>kit.cards[i].code).join(', ')+'.':'';
  by('last').textContent=(list.length?'Individual replays for '+list.join(', ')+'.':'No individual replays.')+warnings+preview;
  if(record.groups.length)by('results').innerHTML=table(['Cards','Setup','Orders','Time controls'],record.groups.map(r=>{
    const pair=kit.pairs.find(p=>p.key===r.key);
    return [kit.cards[pair.a].code+' / '+kit.cards[pair.b].code,r.match?'Match':'Check',r.orders,r.clock];
  }));
}
lastRun(kit.last);
by('joinTable').innerHTML=table(['End of motion','Ramrod 1','Ramrod 2','Other prep'],
  [...motions,data.unused].map((m,i)=>[i===2?'Unused fast':title[i],...m.toRod.map(g=>value(g.body,5)),m.toOther?value(m.toOther.body,5):'—']));
by('return').textContent='The ramrod motions last '+data.rods.map(r=>seconds(r.duration)+' s').join(' and ')+
  '. Return to ready lasts '+seconds(data.back.duration)+' s. Repetitions, interruptions and playback speed can all affect the time to fire again.';
const schedules=['source','uniform','gesture'],names=['Installed','Uniform','Gesture'];
const labels=['Prepare','Grip 1','Grip 2','Tear','Pour','Clothing'];
const timing=short.timing;
by('cueTable').innerHTML=table(['Cue',...names],labels.map((l,i)=>['<button class="cell" data-cue="'+i+'">'+l+'</button>',
  ...schedules.map(k=>'<span class="'+(timing[k][i].sample===null?'late':'')+'">'+seconds(timing[k][i].ms,3)+'</span>')]));
function cue(i){
  for(const b of by('cueTable').querySelectorAll('button')){
    const on=+b.dataset.cue===i;b.setAttribute('aria-pressed',on);b.closest('tr').classList.toggle('active',on);
  }
  const source=timing.source[i];
  by('cueName').textContent=labels[i]+' · '+seconds(source.ms,3)+' s';
  by('cueNote').textContent=source.sample===null?'The installed time falls '+(source.ms-short.duration)+' ms past the last pose.':
    'The closest pose sample is at '+seconds(source.sample)+' s in the short preparation.';
  by('gaps').innerHTML=table(['Right hand','Head','Root','Muzzle'],schedules.map((k,index)=>{
    const c=timing[k][i];
    return [names[index],value(c.head),value(c.root),value(c.tip)];
  }));
  by('cueGap').textContent='Distances use clip units at the nearest 50 ms sample. '+
    (i===3?'The gesture version puts the hand closer to the head.':i===4?'Both models place the hand near the root. Uniform comes slightly closer.':
      'Outside the sampled motion there is no pose to compare.');
}
for(const b of by('cueTable').querySelectorAll('button'))b.onclick=()=>cue(+b.dataset.cue);
cue(3);
const scope=data.scope;
by('scope').textContent='The short path appears in '+scope.fragments.length+' fragments across the '+data.packs+' archives checked. '+
  scope.candidates.length+' animation table names can reach it, including musicians and officers. Of '+scope.land+' land rows, '+
  scope.anyRows+' link through at least one observed definition and '+scope.allRows+' through every definition of their table. '+
  scope.musketRows+' use the ordinary musket table. These counts describe references. They cannot tell us which soldiers play the action.';
by('kneelTable').innerHTML=table(['Kneeling','Cue','Root','Muzzle'],data.kneeling.flatMap(r=>r.markers.map(m=>[
  seconds(r.duration)+' s',(m.name.endsWith('tear')?'Tear':'Pour')+' · '+seconds(m.ms,3)+' s',value(m.root),value(m.tip)])));

// Local-only measurements. The report contains no filename, video or audio.
const film=by('film'),picker=by('file'),steady=by('steady'),error=by('error'),unit=by('unit');
const fields=['head','up','rod','tear','pour','first','nextShot'];
const prompts=['Hand near face','Barrel nearly upright','First ramrod stroke','Cartridge tear','Powder pour','Previous flash','Next flash'];
for(const c of kit.cards)unit.add(new Option(c.code+' · '+c.title,c.code));
unit.add(new Option('Group preview','R04'));
by('marks').innerHTML=fields.map((key,i)=>
  (i===3?'<p class="tiny">Optional sound marks</p>':i===5?'<p class="tiny">Optional shot interval · R02 and R03</p>':'')+
  '<div class="mark"><label for="'+key+'">'+prompts[i]+'</label><input type="number" min="0" max="86400" step="0.001" inputmode="decimal" id="'+key+
  '" placeholder="s" aria-label="'+prompts[i]+' in seconds"><button disabled data-mark="'+key+'" aria-label="Set '+prompts[i]+' from video">Mark</button></div>').join('');
const buttons=[...by('marks').querySelectorAll('button')];
let objectURL=null,sample=false,ready=false,review=null,kept=null;
let recording=null,scanning=false,sound=null,windowMs=null;
const scanNote=by('scanStatus'),prompt=scanNote.textContent;
function clearSound(){
  sound=null;windowMs=null;recording=null;by('scan').disabled=true;by('wave').hidden=true;
  by('peaks').replaceChildren();by('envelope').replaceChildren();scanNote.textContent=prompt;
}
function scanAvailable(){
  const possible=ready&&recording&&recording.size<=SoundChanges.bytes&&film.duration<=SoundChanges.limit;
  by('scan').disabled=!possible||scanning||!!sound;
  if(ready&&!possible)scanNote.textContent='For sound scanning, choose a clip up to 60 seconds and 64 MiB. The three visual marks still work.';
}
function waveCursor(){
  if(!windowMs||!by('soundClock'))return;
  const [start,end]=windowMs;
  const x=(film.currentTime*1000-start)/(end-start)*800;
  by('soundClock').setAttribute('d',x>=0&&x<=800?'M '+x+' 0 v 80':'');
}
function wave(){
  if(!sound||!ready)return;
  const [h,r]=['head','rod'].map(k=>by(k).valueAsNumber*1000);
  const length=Math.min(film.duration*1000,sound.step*sound.levels.length);
  const trim=h>=0&&r>h&&r<=film.duration*1000;
  const start=trim?Math.max(0,h-400):0,end=trim?Math.min(length,r+400):length;
  windowMs=[start,end];
  const peaks=SoundChanges.visible(sound,start,end);
  const level=[];
  const x=ms=>(ms-start)/(end-start)*800;
  for(let i=Math.floor(start/sound.step);i<Math.ceil(end/sound.step);i++){
    const y=74+(sound.levels[i]/56)*66;
    level.push('M '+x(i*sound.step).toFixed(1)+' 78 v -'+y.toFixed(1));
  }
  const svg=by('envelope');
  svg.setAttribute('viewBox','0 0 800 80');svg.setAttribute('preserveAspectRatio','none');
  svg.innerHTML='<path stroke="#66baa9" stroke-width="'+Math.max(1,800*sound.step/(end-start))+'" d="'+level.join(' ')+'"/>'+
    peaks.map(p=>'<path stroke="#ffc579" stroke-width="3" d="M '+x(p.ms)+' 4 v 74"/>').join('')+
    '<path id="soundClock" stroke="#fff" stroke-width="2"/>';
  by('peaks').replaceChildren();
  for(const p of peaks){
    const b=document.createElement('button');b.textContent=seconds(p.ms,3)+' s';
    b.title='Jump of about '+p.rise+' dB above the recent level';
    b.onclick=()=>{if(!ready)return;film.pause();film.currentTime=p.ms/1000;updateClock();};
    by('peaks').append(b);
  }
  scanNote.textContent=(peaks.length?'Showing '+peaks.length+' of up to 12 strong changes':'No clear change')+
    ' from '+seconds(start)+' to '+seconds(end)+' s. '+(trim?'Window follows the two outer marks.':'Add hand and ramrod times to narrow the scan.');
  by('wave').hidden=false;waveCursor();
}
by('scan').onclick=async()=>{
  if(by('scan').disabled||!recording)return;
  const url=objectURL;
  scanning=true;scanAvailable();scanNote.textContent='Checking the local mix in 10 ms steps…';
  try{
    const binary=await recording.arrayBuffer();
    if(url!==objectURL)return;
    const context=new OfflineAudioContext(1,1,SoundChanges.rate);
    const decoded=await context.decodeAudioData(binary);
    if(url!==objectURL||!ready)return;
    if(!SoundChanges.aligned(film.duration,decoded.duration)){
      scanNote.textContent='Sound and video lengths differ by over 80 ms. Use manual times for this recording.';
      return;
    }
    sound=SoundChanges.scan(decoded);wave();
  }catch{
    if(url===objectURL)scanNote.textContent='No supported audio track found. The visual comparison is still available.';
  }finally{scanning=false;scanAvailable();}
};
const reasons={
  missing:'Add the three visual marks',invalid:'Check the time values',cut:'Verify a continuous view first',
  pose:'Recheck the barrel at the midpoint',
  order:'The marks are out of order',overlap:'Uncertainty overlaps the next mark',
  neither:'Neither reference fits',both:'Both motions remain possible',edge:'Only part of a band fits'
};
function compareTakes(current){
  const c=current.result.cycle,canHold=c.reason==='measured';
  const describe=t=>(t.source==='illustration'?'Example · ':'')+t.unit+' · '+seconds(t.total[1],3)+' s between flashes, ±'+2*t.error+' ms.';
  const explanation={unconfirmed:'Choose a matching R02 or R03 take with a clear timing band.',
    different:'Recheck the chosen card and motion.',bracket:'The flash times must clearly bracket the hand and ramrod marks.',
    missing:'Both flash times are optional.'};
  by('cycle').textContent=canHold?describe(c):explanation[c.reason];
  by('pin').disabled=!canHold||!!kept;by('forget').disabled=!kept;
  by('held').textContent=kept?'Kept in this tab · '+describe(kept):'No take kept. Only the times and selection are held in this tab.';
  const box=by('conditions');
  const preliminary=ReloadTiming.pair(kept,c,false);
  box.disabled=preliminary.reason!=='conditions';if(box.disabled)box.checked=false;
  const result=ReloadTiming.pair(kept,c,box.checked);
  const note={empty:'',pending:'Add the other card and its flash times.',repeat:'Compare one Short take with one Long take.',
    mixed:'Examples and observations cannot be compared.',conditions:'Verify the conditions to see the difference.',
    short:'Short has the earlier next shot in this pair.',long:'Long has the earlier next shot in this pair.',
    unresolved:'The shot intervals overlap. There is no clear timing advantage.'};
  by('wait').textContent=(result.rows&&sample?'Example · ':'')+note[result.reason];
  by('comparison').replaceChildren();
  if(result.rows){
    const label={before:'Flash to hand',load:'Hand to rod',after:'Rod to flash',total:'Full interval'};
    const signed=n=>(n>0?'+':'')+seconds(n,3);
    by('comparison').innerHTML=table(['Seconds','Short','Long','Long minus short'],result.rows.map(r=>[
      label[r.key],seconds(r.short[1],3),seconds(r.long[1],3),
      signed(r.difference[1])+' ('+signed(r.difference[0])+' to '+signed(r.difference[2])+')'
    ]));
    current.comparison={kept,conditionsConfirmed:true,...result};
  }
}
function changed(){
  by('exportStatus').textContent='';
  const inputs=fields.map(by),times=inputs.map(el=>el.value===''?null:Math.round(el.valueAsNumber*1000));
  const uncertain=+error.value;
  const valid=inputs.every(el=>el.validity.valid)&&(!objectURL||ready&&times.every(t=>t===null||t<=Math.round(film.duration*1000)));
  const middle=valid&&times[0]!==null&&times[2]>times[0]?(times[0]+times[2])/2:null;
  by('middleNote').textContent=middle===null?'Add hand and rod marks to find their midpoint.':
    'Check around '+seconds(middle,3)+' s, ±'+uncertain+' ms.';
  by('jump').disabled=middle===null||!ready;
  by('barrel').disabled=middle===null;
  const pose=by('barrel').value;
  const r=valid?ReloadTiming.review(motions,times.slice(0,3),uncertain,steady.checked,times.slice(3,5),pose):
    {reason:'invalid',range:null,matches:[],events:[]};
  const inside=r.reason==='inside',i=r.matches[0],preview=unit.value==='R04';
  const differs=inside&&['R02','R03'].includes(unit.value)&&unit.value!==kit.cards[i+2].code;
  const before=sample?'Example · ':preview?'Preview · ':'';
  by('result').textContent=before+(inside?title[i]+' reference fits':reasons[r.reason]);
  by('review').className='sheet '+(inside&&!differs&&!preview?'good':r.reason==='missing'?'':'caution');
  const status=r.range?'Rise at '+percent(r.range[1])+' of the interval. With your uncertainty, '+formatBand(r.range)+'. ':
    r.reason==='invalid'?'Use nonnegative times within the recording and up to three decimal places. ':
    'Mark hand, barrel and ramrod in that order. Check speed and visibility before comparing. ';
  by('reading').textContent=status+(preview?'Group previews are for orientation only. Repeat in a single-unit setup.':
    differs?'The card requests a different motion. Recheck the unit and the join before drawing a conclusion.':
    r.reason==='pose'?'The middle pose is unclear or inconsistent with the timing. Leave this take unscored.':
    inside?(pose==='unknown'?'This is a timing match only. Check the midpoint for another clue.':'The midpoint agrees with the timing. Verify the card and motion separately.'):
    'Leave this take unscored if you cannot resolve the landmarks.');
  by('heard').innerHTML='';
  if(!preview&&r.events.length){
    const display=m=>{
      if(m.at===null)return 'Outside';
      const gap=m.delta===null?'':(m.delta>=0?' +':' ')+Math.round(m.delta)+' ms'+(m.near?' · near':'');
      return seconds(m.at,3)+' s'+gap;
    };
    by('heard').innerHTML=table(['Expected',...names],r.events.map((e,j)=>[labels[3+j],...e.models.map(display)]))+
      '<p class="tiny">Predictions use your recording clock. A positive difference means the sound came later. Only marks within the hand-to-ramrod interval, allowing your uncertainty, get a comparison.</p>';
  }else if(!preview&&inside){
    by('heard').innerHTML='<p class="accent">The long motion has no matching cue file in this lookup. Any audio marks are retained without a score.</p>';
  }
  review={version:1,source:sample?'illustration':objectURL?'local clip':'manual times',availableKit:kit.revision,midpointPose:pose,
    unit:unit.value||null,preview,continuous:steady.checked,uncertaintyMs:uncertain,
    marksMs:Object.fromEntries(fields.map((k,j)=>[k==='nextShot'?'next':k,times[j]])),
    result:{reason:preview?'preview':r.reason,range:r.range,candidate:inside&&!preview?title[i]:null,
      recheckCard:!preview&&differs,events:preview?[]:r.events}};
  review.result.cycle=ReloadTiming.cycle(review.marksMs,uncertain,r,unit.value,review.source);
  compareTakes(review);
  by('save').disabled=!valid||times.slice(0,3).includes(null)||!steady.checked||!r.range;
  wave();
}
function enabled(on){
  ready=on;
  scanAvailable();
  for(const b of [...buttons,by('earlier'),by('later')])b.disabled=!on;
}
function mark(key){
  if(!ready||film.seeking)return;
  film.pause();by(key).value=film.currentTime.toFixed(3);
  if(key==='head'||key==='rod')by('barrel').value='unknown';
  by('conditions').checked=false;changed();
}
for(const b of buttons)b.onclick=()=>mark(b.dataset.mark);
function erase(){
  fields.forEach(k=>{by(k).value='';});
  steady.checked=false;unit.value='';by('barrel').value='unknown';by('conditions').checked=false;changed();
}
function clearVideo(){
  clearSound();
  film.pause();
  film.onloadedmetadata=null;film.onerror=null;film.ondurationchange=null;
  if(objectURL){URL.revokeObjectURL(objectURL);objectURL=null;}
  film.removeAttribute('src');film.load();film.hidden=true;film.muted=true;
  by('empty').hidden=false;by('now').textContent='—';enabled(false);
}
function reset(){
  clearVideo();picker.value='';sample=false;by('source').textContent='Manual times';error.value='75';
  by('videoStatus').textContent='Opening a video clears the old marks. Play starts only when you choose it.';
  erase();
}
function example(i){
  reset();sample=true;by('source').textContent='Illustration';
  const m=motions[i].marks;
  ['head','up','rod'].forEach(k=>{by(k).value=seconds(m[k][1]+500,3);});
  if(!i){by('tear').value='1.850';by('pour').value='2.400';}
  by('barrel').value=i?'upright':'low';
  by('first').value='0.250';by('nextShot').value='9.250';
  steady.checked=true;unit.value=i?'R03':'R02';changed();
  by('videoStatus').textContent='Calculated example with a 0.50 s lead-in. Reset to enter your own observation.';
}
by('exampleA').onclick=()=>example(0);by('exampleB').onclick=()=>example(1);
by('clear').onclick=reset;by('erase').onclick=erase;
by('pin').onclick=()=>{
  changed();if(by('pin').disabled)return;
  kept=review.result.cycle;reset();
};
by('forget').onclick=()=>{kept=null;changed();};
by('conditions').oninput=changed;
by('jump').onclick=()=>{
  if(!ready||by('jump').disabled)return;
  film.pause();film.currentTime=(by('head').valueAsNumber+by('rod').valueAsNumber)/2;updateClock();
};
for(const el of [...fields.map(by),unit,steady,error,by('barrel')])el.addEventListener('input',()=>{
  if(['head','rod','error'].includes(el.id))by('barrel').value='unknown';
  by('conditions').checked=false;changed();
});
function updateClock(){
  if(!ready)return;
  by('now').textContent=film.currentTime.toFixed(3)+' / '+film.duration.toFixed(3)+' s';
  for(const b of buttons)b.disabled=film.seeking;
  waveCursor();
}
function seek(direction){
  if(!ready)return;
  film.pause();
  film.currentTime=Math.max(0,Math.min(film.duration,film.currentTime+direction*.05));updateClock();
}
by('earlier').onclick=()=>seek(-1);by('later').onclick=()=>seek(1);
for(const ev of ['timeupdate','seeked','seeking','pause'])film.addEventListener(ev,updateClock);
picker.onchange=()=>{
  const file=picker.files[0];if(!file)return;
  reset();
  const status=by('videoStatus');
  if(!/\.(webm|mp4|mov)$/i.test(file.name)||!file.size){
    status.textContent='Choose a nonempty local video or enter times by hand.';return;
  }
  by('source').textContent='Local video';status.textContent='Reading local video metadata…';
  recording=file;
  const url=objectURL=URL.createObjectURL(file);
  const current=()=>objectURL===url&&film.currentSrc===url;
  const failed=()=>{
    if(objectURL!==url)return;
    clearVideo();by('source').textContent='Manual times';
    status.textContent='Unavailable video or duration. Use another browser-compatible clip or enter times by hand.';
    erase();
  };
  film.onerror=failed;
  function readyNow(){
    if(!current()||film.readyState<1||!Number.isFinite(film.duration))return;
    if(!film.videoWidth||!film.videoHeight||film.duration<=0||film.duration>86400){failed();return;}
    if(!ready){film.currentTime=0;film.hidden=false;by('empty').hidden=true;enabled(true);}
    status.textContent='Local playback starts muted. Use the video controls to listen. Step in 50 ms increments or enter exact times.';
    changed();updateClock();
  }
  film.onloadedmetadata=()=>{
    if(!current())return;
    if(film.duration===Infinity){
      // Some browser recordings have no final duration in the header.
      film.currentTime=86401;
      setTimeout(()=>{if(current()&&!ready)failed();},5000);
    }else readyNow();
  };
  film.ondurationchange=readyNow;
  film.src=url;
  setTimeout(()=>{if(objectURL===url&&!ready)failed();},15000);
};
by('save').onclick=()=>{
  changed();if(by('save').disabled)return;
  const link=document.createElement('a'),blob=new Blob([JSON.stringify(review,null,2)+'\n'],{type:'application/json'});
  link.href=URL.createObjectURL(blob);
  link.download='reload-'+(sample?'example':unit.value||'unconfirmed')+'.json';
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  by('exportStatus').textContent='Requested a download with times and comparison only.';
};
window.addEventListener('pagehide',()=>{if(objectURL)reset();});
changed();
})();
