'use strict';
const $=id=>document.getElementById(id),db=JSON.parse($('data').textContent);
const create=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node};
const toggle=(node,yes)=>node.setAttribute('aria-pressed',String(yes));
const pad=n=>String(n).padStart(2,'0');
function buttons(id,key,fn){
  for(const node of $(id).querySelectorAll('button[data-'+key+']'))node.addEventListener('click',()=>fn(node.dataset[key]));
}
function active(id,key,value){
  for(const node of $(id).querySelectorAll('button[data-'+key+']'))toggle(node,node.dataset[key]===String(value));
}
function symbol(node,icon){$(node).querySelector('use').setAttribute('href','#'+icon)}
$('full').onclick=()=>$('plateView').showModal();
$('close').onclick=()=>$('plateView').close();
$('plateView').onclick=e=>{if(e.target===$('plateView'))$('plateView').close()};
$('credits').href=db.credits;
$('orderCredits').href=db.orderCredits;
$('rev').textContent='Build '+db.revision;
const navLinks=Array.from(document.querySelectorAll('nav a'));
function highlight(){
  let focus;
  for(const a of navLinks)if(document.querySelector(a.hash).getBoundingClientRect().top<=100)focus=a;
  navLinks.forEach(a=>a===focus?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'));
}
window.addEventListener('scroll',highlight,{passive:true});highlight();

const descriptions={
 rank:['Musketeer','Line infantry  ·  Both periods','In 1712 he fires from either wing. In 1775 the musketeers occupy the whole centre, 168 files wide in each battalion.','The leather crossbelt, yellow turnbacks and dark blue coat. Turn him around to follow the seam down each sleeve.','The line retains the original musket controller. The experimental skirmish flag stays out of this showcase.'],
 corporal:['Corporal','File leader  ·  Visual study','The pale braid distinguishes a corporal in the same coat as his men. A nominal company of 150 includes six corporal posts.','Use the portrait view to inspect the raised cord on the upper edge of the tricorn. Compare it with the plain hat of the musketeer.','One of five native tricorns has braid at close range. Empire picks the hat. The braid cannot guarantee 48 corporals or give them separate orders.'],
 pike:['Pikeman','Centre  ·  1712','A block of pikes separates the musket wings. Two hundred pikemen stand in each centre, fifty files across and four ranks deep.','The pikeman wears the same blue coat as his neighbours. Switch to Full kit to see the height of his weapon.','The 1712 centre has pike equipment, a pike controller and pike abilities. Order each centre separately.'],
 gren:['Grenadier','Wing  ·  1775','Forty-eight grenadiers anchor each flank. They form sixteen files of three men beside the much wider line.','The tall cap and four pairs of gold tabs come from the installed outfit. Uppland’s m/1765 coat had yellow breast facings. Its grenadier badge remains unverified.','The two small wings in each battalion use the grenadier template. In the menu, look for 48 men per wing. The flaming grenade on each wing card identifies its role. The paintings show a musketeer or drummer.'],
 captain:['Captain','Command  ·  Centre','The centre officer commands the pikes in the early formation and the line in the late formation. Each battalion has one.','The blue crown on his gilt gorget and the gold-edged belt around his waist. Both are new fittings on the original officer’s coat.','The captain occupies the normal officer slot. This formation keeps the musician, avoiding the earlier second-officer placement.'],
 lieutenant:['Lieutenant','Command  ·  Wings','One lieutenant leads each wing. The two battalions between them put four wing officers on the field.','The open yellow front, sash and edged tricorn distinguish his coat from the captain’s dark breast.','Officers appear with their own card. Moving a wing does not automatically pull its centre along.'],
 ensign:['Ensign','Colours  ·  All six cards','The colour bearer gives each independent body a visible rallying point. Look for an ensign beside each command party.','The red, cream-edged strap wraps around the silver-laced coat. Full kit adds a Swedish standard drawn for this exhibition.','The game uses its own flag. The setup assigns a bearer to all six cards without adding a separate rally mechanic.'],
 fife:['Fifer','Music  ·  Left wings','Each left wing carries a fifer. His raised hands and sideways instrument separate him from the drummers in the centre and on the right.','Follow the blue cuffs and waistcoat against the yellow coat. Turn him to see both hands around the fife.','Both periods assign two fifers across the regiment. The instrument is fitted to a frame of the original playing action.'],
 drum:['Drummer','Music  ·  Centre and right','In each battalion, one drummer stays with the centre and another moves with the right wing. The left wing has a fifer.','The striped sleeves, stitched chest and two separate sticks. Turn to see where the drum sits against the coat.','Four drummers represent the regiment’s rhythm section. The new audio focuses on Swedish orders and weapons.']
};
let current,view='spin',index=0,drag;
function spin(n){
  index=(Math.round(n)%db.steps+db.steps)%db.steps;
  const id=current.id,rot=view==='spin';
  const path=id+'-'+(rot?'spin-'+pad(index):view)+'.webp';
  $('stage').parentElement.className='stand '+view;
  $('body').src='studio/'+path;
  $('body').alt=descriptions[id][0]+', '+(rot?index*15+' degrees':view==='kit'?'full equipment':'portrait');
  $('turnbar').hidden=!rot;$('angle').value=index;
  $('deg').textContent=rot?index*15+'°':view==='kit'?'Full kit':'Portrait';
  $('angle').setAttribute('aria-valuetext',index*15+' degrees');
  active('views','view',view);
}
function inspect(id,reset=false){
  current=db.roles.find(r=>r.id===id);
  if(reset)view='spin';
  const pos=db.roles.indexOf(current);
  $('plateNo').textContent='Plate '+pad(pos+1)+' / '+pad(db.roles.length);
  ['name','position','task','tells','limits'].forEach((key,i)=>$(key).textContent=descriptions[id][i]);
  $('headLink').hidden=id==='gren';
  $('coatLink').hidden=id!=='gren';
  active('picker','id',id);spin(current.start);
}
for(const {id} of db.roles){
  const b=create('button'),img=create('img');b.dataset.id=id;
  img.src='studio/'+id+'-detail.webp';img.alt='';img.width=480;img.setAttribute('draggable','false');
  b.append(img,create('span',descriptions[id][0]));$('picker').append(b);
}
buttons('picker','id',id=>inspect(id));
buttons('views','view',v=>{view=v;spin(index)});
$('angle').oninput=e=>spin(+e.target.value);
$('left').onclick=()=>spin(index-1);$('right').onclick=()=>spin(index+1);
$('stage').onpointerdown=e=>{
  if(view!=='spin'||!e.isPrimary||e.button!==0)return;
  drag={x:e.clientX,index};$('stage').setPointerCapture(e.pointerId);
};
$('stage').onpointermove=e=>{
  if(drag&&e.isPrimary)spin(drag.index+(e.clientX-drag.x)/Math.max(11,$('stage').clientWidth/27));
};
$('stage').onlostpointercapture=$('stage').onpointercancel=$('stage').onpointerup=()=>{drag=null};
inspect('corporal');

let formation,selected=1;
function card(n){
  selected=n;const c=formation.cards[n];
  active('cards','n',n);
  for(const [i,s] of Array.from($('files').querySelectorAll('span')).entries())s.classList.toggle('here',i===n);
  $('cardRank').textContent='Battalion '+c.battalion+'  ·  '+c.position+'  ·  Card '+(n+1);
  $('cardName').textContent=c.role;
  $('strength').textContent=c.men+' men in '+c.files+' files of '+c.ranks+'.';
  $('command').textContent='One '+c.officer+', an ensign and a '+(c.music==='fife'?'fifer':'drummer')+'. '+(c.position==='Centre'?'Hold the middle while the wings move.':'This wing can move on its own orders.');
  $('toMember').onclick=()=>inspect(({Muskets:'rank',Pikes:'pike',Grenadiers:'gren'})[c.role],true);
}
function period(year){
  formation=db.formations.find(f=>f.year===Number(year));
  const {cards,ranks}=formation,early=Number(year)===1712;
  active('years','year',year);
  const groups=[create('div'),create('div')];$('files').replaceChildren(...groups);$('cards').replaceChildren();
  for(const [n,c] of cards.entries()){
    const b=create('button');b.dataset.n=n;
    const img=create('img');img.src=db.plates[c.id].path;img.alt='';img.loading='lazy';
    b.setAttribute('aria-label','Battalion '+c.battalion+' '+c.position+' '+c.role+', '+c.men+' soldiers');
    b.append(img,create('b',c.role),create('span',c.battalion+' · '+c.men));b.onclick=()=>card(n);
    $('cards').append(b);
    const s=create('span');s.style.flex=String(c.files);s.style.setProperty('--step',100/ranks+'%');
    if(c.role!=='Muskets')s.className='special';
    s.title=c.files+' files of '+c.role.toLowerCase();
    groups[n<3?0:1].append(s);
  }
  $('placement').textContent='Svea_'+year+'  ·  '+formation.period+'  ·  '+(early?'Four ranks. Each battalion has three equal blocks, 50 files wide.':'Three ranks. The centre spans 168 files with 16 grenadier files on each side.')+' Bar widths show frontage.';
  $('tactics').href='../../research/showcase/tactics.html?year='+year;
  $('drill').href='../../research/showcase/drill/index.html?year='+year+'&mode=ranks&pace=steady';
  card(selected);
}
buttons('years','year',period);period(1712);

// The reel uses the exact forty-one fitted samples, at twenty intervals per second.
let frame=15,camera='broad',raf=null,elapsed=0,last=0,untouched=true;
const reel={};
const still=(cam,n)=>'../melee/fitted/'+cam+'-'+pad(n)+'.png';
function loadReel(){
  if(!reel[camera])reel[camera]=Array.from({length:41},(_,n)=>{const img=new Image();img.src=still(camera,n);return img});
}
function draw(n){
  frame=Math.max(0,Math.min(40,n));$('seek').value=frame;
  $('pose').src=still(camera,frame);$('pose').alt='Bayonet 01, '+camera+' view, frame '+frame;
  $('time').textContent=(frame*.05).toFixed(2)+' s';active('beats','frame',frame);
}
function stop(){
  if(raf!==null)cancelAnimationFrame(raf);
  raf=null;symbol('animate','play');$('animate').setAttribute('aria-label','Play thrust');
}
function seek(n){stop();untouched=false;draw(+n)}
function tick(now){
  elapsed+=Math.max(0,now-last)*Number($('speed').value);
  last=now;
  const next=Math.min(40,Math.floor(elapsed/50));
  if(next!==frame)draw(next);
  if(frame===40)stop();else raf=requestAnimationFrame(tick);
}
function play(){
  if(raf!==null)return stop();
  loadReel();
  if(untouched||frame===40)draw(0);
  untouched=false;last=performance.now();elapsed=frame*50;
  symbol('animate','pause');$('animate').setAttribute('aria-label','Pause thrust');raf=requestAnimationFrame(tick);
}
buttons('camera','camera',cam=>{camera=cam;loadReel();active('camera','camera',cam);draw(frame)});
buttons('beats','frame',seek);$('seek').oninput=e=>seek(e.target.value);
$('animate').onclick=$('filmToggle').onclick=play;
draw(15);

const audio=$('audio');
let family='Orders',set,take,fromHero=false;
audio.volume=Number($('volume').value)/100;
function sync(){
  const playing=!audio.paused&&!audio.ended;
  symbol('listen',playing?'pause':'play');symbol('call',fromHero&&playing?'pause':'play');
  $('call').lastElementChild.textContent=fromHero&&playing?'Pause order':'Hear the order';
  $('listen').setAttribute('aria-label',playing?'Pause selected sound':'Play selected sound');
  $('aStatus').textContent=playing?'Playing take '+pad(take+1):audio.ended?'Finished':audio.currentTime?'Paused':'Press play to listen';
}
function progress(){
  const total=Number.isFinite(audio.duration)?audio.duration:0;
  $('scrub').value=total?audio.currentTime/total*1000:0;
  $('duration').textContent=(audio.paused&&!audio.currentTime?total:audio.currentTime).toFixed(1)+' s';
}
function selectTake(n){
  audio.pause();take=n;active('takes','take',n);
  const {src,keys}=set.clips[n];
  $('paths').replaceChildren(...keys.map(k=>create('div',k)));
  $('soundCount').textContent=set.section+'  ·  Take '+pad(n+1)+' / '+pad(set.clips.length);
  audio.src=src;sync();progress();
}
function choose(group,n=0){
  set=group;
  active('tracks','track',group.label);
  $('soundName').textContent=group.label;$('takes').replaceChildren();
  group.clips.forEach((_,i)=>{
    const b=create('button',pad(i+1));b.dataset.take=i;
    b.setAttribute('aria-label','Take '+(i+1));
    b.onclick=()=>{fromHero=false;selectTake(i);playAudio()};$('takes').append(b);
  });
  selectTake(n);
}
function familyOf(f,defaultSet){
  family=f;active('families','family',f);
  $('tracks').replaceChildren();
  const options=db.sound.filter(t=>t.section===f);
  options.forEach(group=>{
    const b=create('button',group.label);b.dataset.track=group.label;
    b.append(create('span',pad(group.clips.length)));b.onclick=()=>{fromHero=false;choose(group)};
    $('tracks').append(b);
  });
  choose(defaultSet||options[0]);
}
function playAudio(){
  if(audio.ended)audio.currentTime=0;
  audio.play().catch(e=>{if(e.name!=='AbortError')$('aStatus').textContent='Playback unavailable in this viewer'});
}
$('call').onclick=()=>{
  if(fromHero&&!audio.paused){audio.pause();return}
  if(fromHero&&audio.currentTime&&!audio.ended){playAudio();return}
  fromHero=true;familyOf('Orders',db.sound.find(t=>t.label==='Advance'));playAudio();
};
buttons('families','family',f=>{fromHero=false;familyOf(f)});
$('listen').onclick=()=>{fromHero=false;if(audio.paused)playAudio();else audio.pause()};
$('volume').oninput=e=>{audio.volume=e.target.value/100};
$('scrub').oninput=e=>{if(Number.isFinite(audio.duration)){audio.currentTime=e.target.value*audio.duration/1000;progress()}};
for(const e of ['loadedmetadata','durationchange','timeupdate'])audio.addEventListener(e,progress);
for(const e of ['pause','play','ended'])audio.addEventListener(e,sync);
audio.addEventListener('error',()=>{$('aStatus').textContent='Clip unavailable in this viewer'});
familyOf(family);
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();audio.pause()}});
