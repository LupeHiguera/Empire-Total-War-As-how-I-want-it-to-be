// All drawings and traces follow the two local authored motions.
// Motion keys are in 50 ms steps. Preserve the three off-grid cue times.
shots.boots=[-76,6,.97,1.88];
shots.full=[-68,5,2.58,3.39];
const gold='#ffcf79',ice='#93e6e7',paper='#fff5de',muted='#b4c7ce';
const times=report.times,fmt=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:1});
const query=new URLSearchParams(location.search);
const defaults=['title','lead','qualifier','topic'].map(id=>$(id).textContent);
let limit=6,current='feet',canFit=false,starting=true;
const near=t=>times.reduce((a,b)=>Math.abs(b-t)<Math.abs(a-t)?b:a);
const point=(k,i)=>report.poses[k][i].map(([x,y,z])=>[-x/10000,y/10000,z/10000]);
const drawings=report.poses.map((v,k)=>times.map((_,i)=>point(k,i)));
const ankles=drawings.map(list=>list.map(p=>[5,6].map(j=>1000*(p[j][1]-list[0][j][1]))));
const row=id=>id===firstTake?0:1;
const frame=()=>times.indexOf(state.ms);
const when=t=>fmt(t)+' ms';
const stroke=(g,points,color,width)=>{
  g.beginPath();
  points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
  g.strokeStyle=color;g.lineWidth=width;g.stroke();
};
function circle(g,x,y,r,color){
  g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=color;g.fill();
}
function poly(g,points,fill){
  g.beginPath();
  points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
  g.closePath();g.fillStyle=fill;g.fill();
}
function overlay(id,cam){
  if(!$('mark').checked)return;
  const g=rings,i=frame(),all=drawings[row(id)],dp=canvas.width/canvas.clientWidth;
  g.save();g.lineCap='round';g.lineJoin='round';
  for(const [j,c] of [[6,ice],[5,gold]]){
    const path=all.map(p=>cam.screen(p[j]));
    const [x,y]=path[i],base=all[0][j][1],z=all[i][j];
    const stand=cam.screen([z[0],base,z[2]]);
    const r=dp*(state.focus==='boots'?5:3.5);
    g.globalAlpha=.54;
    g.setLineDash([2*dp,4*dp]);
    stroke(g,path,c,1.2*dp);
    g.setLineDash([]);
    g.globalAlpha=.84;
    stroke(g,path.slice(Math.max(0,i-47),i+1),c,1.7*dp);
    g.globalAlpha=1;
    if(y<stand[1]-dp*4){
      stroke(g,[[x,y],stand],c,1.5*dp);
      stroke(g,[[stand[0]-r,stand[1]],[stand[0]+r,stand[1]]],c,1.5*dp);
    }
    circle(g,x,y,r+2*dp,'#16202a');
    circle(g,x,y,r,c);
    circle(g,x,y,r*.46,'#172f3b');
  }
  g.restore();
}

// A faceless diagram, independent of the optional exhibition dressing.
function figure(id,cam){
  const g=floor,world=drawings[row(id)][frame()],p=world.map(cam.screen);
  const px=cam.scale,ink='#112131',cuff='#daad61',cloth='#365c79',edge='#9ab8c1';
  const mix=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k];
  const line=(a,b,w,c)=>stroke(g,[a,b],c,px*w);
  const limb=(a,b,w,c)=>{line(a,b,w+.009,ink);line(a,b,w,c);};
  function cast(a,r){
    const pos=cam.screen([a[0],0,a[2]]);
    g.beginPath();g.ellipse(...pos,r*px,.021*px,0,0,Math.PI*2);
    g.fillStyle='#0a202982';g.fill();
  }
  g.save();g.lineCap='round';g.lineJoin='round';
  cast(world[5],.19);cast(world[6],.19);
  for(const k of [1,0]){
    const a=p[1+k],b=p[3+k],foot=p[5+k],toe=p[7+k];
    limb(a,b,.139,k?'#937e58':'#d4ae69');
    limb(b,foot,.092,k?'#938f78':'#c2c4ac');
    limb(b,mix(b,foot,.15),.101,'#50483b');
    const base=p[22+k*2],front=p[23+k*2];
    const back=[base[0],base[1]-.068*px],tip=[front[0],front[1]-.036*px];
    const strap=mix(foot,toe,.55);
    const boot=[base,back,[foot[0],foot[1]-.021*px],[strap[0],strap[1]-.016*px],tip,front];
    poly(g,boot,'#26262b');stroke(g,[...boot,base],ink,.008*px);
    line(base,front,.012,'#171820');
    line([strap[0],strap[1]-.012*px],[strap[0],strap[1]+.009*px],.023,cuff);
    circle(g,...b,.018*px,k?ice:gold);
  }
  const center=p[0],neck=p[10],belt=mix(center,neck,.14);
  const back=mix(center,neck,-.35),mid=mix(center,neck,.62);
  limb(back,mid,.224,'#244665');
  limb(center,mid,.259,cloth);
  limb(mid,mix(mid,neck,.7),.205,cloth);
  line(p[12],p[13],.121,cloth);
  limb(p[12],belt,.049,'#ab9776');
  line(mix(p[9],center,.35),belt,.12,cloth);
  line(mix(p[12],p[13],.1),mix(belt,p[13],.1),.034,'#d0c1a2');
  const stripe=v=>[belt[0]+v*px,belt[1]+v*.09*px];
  line(stripe(-.113),stripe(.113),.052,'#e1d1ae');
  line(stripe(-.008),stripe(.015),.047,'#977341');
  const head=p[11],top=mix(neck,head,1.5);
  limb(neck,head,.095,'#ad936e');
  limb(head,top,.145,'#baac8c');
  const high=mix(neck,head,2.29);
  const brim=mix(neck,head,1.53);
  const offset=(v,x,y)=>[v[0]+x*px,v[1]+y*px];
  poly(g,[offset(brim,-.105,.015),offset(high,-.08,-.08),offset(high,.044,-.124),
    offset(high,.089,-.087),offset(brim,.083,.01)],ink);
  line(offset(brim,-.088,0),offset(brim,.075,0),.032,'#856242');
  line(offset(brim,.045,-.019),offset(high,.042,-.085),.043,cuff);
  const arm=k=>{
    const a=p[12+k],b=p[14+k],h=p[16+k];
    limb(a,b,.099,k?'#294862':'#416c8e');
    limb(b,h,.082,k?'#294862':'#416c8e');
    line(mix(b,h,.61),mix(b,h,.84),.092,cuff);
    circle(g,...b,.018*px,edge);
    circle(g,...h,.038*px,'#d2b594');
  };
  arm(1);
  if($('show').checked){
    limb(p[19],p[20],.037,'#9c6b40');
    limb(p[19],mix(p[19],p[20],.23),.066,'#8a5d3f');
    line(mix(p[19],p[20],.34),p[20],.014,'#bbcdd0');
    line(p[20],p[21],.013,'#f4ebc6');
    line(mix(p[19],p[20],.77),mix(p[19],p[20],.789),.045,cuff);
  }
  arm(0);
  g.restore();
}
function diagram(cam){
  for(const [id,x,y,w,h] of panels()){
    for(const g of [floor,rings]){
      g.save();g.translate(x,y);g.beginPath();g.rect(0,0,w,h);g.clip();
    }
    figure(id,cam);overlay(id,cam);
    for(const g of [floor,rings])g.restore();
  }
}

function surface(id){
  const c=$(id),w=c.clientWidth,h=c.clientHeight,ratio=Math.min(devicePixelRatio||1,2);
  c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);
  const g=c.getContext('2d');g.scale(ratio,ratio);g.lineCap='round';g.lineJoin='round';
  return {g,w,h};
}
function ticker(){
  const {g,w}=surface('chart'),x=t=>63+(w-85)*t/2000;
  const spot=x(state.ms);
  g.font='12px Consolas, monospace';
  for(const tick of [0,500,1000,1500,2000]){
    const m=x(tick);
    stroke(g,[[m,10],[m,79]],'#324c5a',1);
    g.fillStyle=muted;g.textAlign='center';
    if(w>=380||tick%1000===0)g.fillText((tick/1000).toFixed(1)+'s',m,96);
  }
  for(const [i,t] of report.events.keys.entries()){
    const pos=x(t),c=i===1?ice:paper;
    stroke(g,[[pos,11],[pos,78]],i===1?'#93e6e780':'#fff2c34d',1.1);
    poly(g,[[pos,1],[pos+4,5],[pos,9],[pos-4,5]],c);
  }
  for(let k=0;k<2;k++){
    const baseline=39+38*k;
    g.fillStyle=k?ice:gold;g.font='18px Georgia';g.textAlign='center';
    g.fillText(k?'E':'D',27,baseline-7);
    stroke(g,[[x(0),baseline],[x(2000),baseline]],'#69839180',1);
    for(const j of [0,1]){
      const c=j?ice:gold;
      const values=ankles[k].map((r,i)=>[x(times[i]),baseline-.34*r[j]]);
      poly(g,[[x(0),baseline],...values,[x(2000),baseline]],c+'19');
      g.setLineDash(j?[5,3]:[]);
      stroke(g,values,c,1.65);g.setLineDash([]);
      if(ankles[k][frame()][j]>1)circle(g,...values[frame()],3.6,c);
    }
  }
  stroke(g,[[spot,4],[spot,80]],'#fbf6e8',1.7);
  circle(g,spot,5,4.8,'#0d1f27');circle(g,spot,5,3.3,paper);
}

function words(ms){
  if(ms===716)return ['The first step','Both motions bring the left ankle down at 700 ms. The first footstep marker follows 16 ms later.','See approach',500];
  if(ms===730)return ['Impact marker','The two upper bodies and weapons match. The 730 ms mark belongs to the motion. There is no sound trigger at this instant.','Next cue',770];
  if(ms===770)return ['Equipment rattle','The weapon pivot has drawn back about 5 mm from its forward limit. The trigger changed from 31 to 29 in the patch.','See impact',730];
  if(ms===1519)return ['The second step','At 1,500 ms D brings the left foot home. E plants the right heel with the left foot still forward. The marker follows 19 ms later.','See heel lift',900];
  if(ms===1913)return ['The third step','The left ankle in E settled 13 ms ago. In D both feet have been in place for over 400 ms. No separate return fits this marker.','See the lift',1700];
  if(ms<350)return ['In guard','Both versions start from the wider guard. The stock clears the hip in the fitted checks. Follow the gold left ankle.','First step',716];
  if(ms<700)return ['The lunge','The left foot comes forward in both attacks. In E the right heel starts to rise before the front foot comes down.','First step',716];
  if(ms<1100)return ['The rear heel','In E the right heel rises while the front of the shoe stays close to the ground. D keeps the rear foot down.','See second step',1519];
  if(ms<1500)return ['Taking weight','D is already bringing the left foot back. E shifts the hips toward the right leg while the right heel lowers.','See second step',1519];
  if(ms<1900)return ['Watch the front foot','D has finished stepping. E brings the left foot back under the body, giving the last footstep a visible movement.','See third step',1913];
  return ['Back in guard','The last step in E ends 400 ms later than in D. Both motions return to the same final pose.','Compare heels',900];
}
function update(){
  const t=state.ms;
  $('clock').textContent=stamp(t);
  $('kind').textContent=t%50?'Interpolated':'Stored pose';
  $('timeline').value=String(t);
  $('timeline').setAttribute('aria-valuetext',when(t));
  $('prev').disabled=t===0;$('next').disabled=t===2000;
  for(const b of all('[data-t]')){
    const on=+b.dataset.t===t;
    b.classList.toggle('on',on);
    b.setAttribute('aria-current',String(on));
  }
  for(const [i,key] of ['D','E'].entries()){
    const [left,right]=ankles[comparing()?1:i][frame()].map(r=>Math.max(0,Math.round(r)));
    $('lift'+key).textContent='L '+left+'  ·  R '+right+' mm';
  }
  const [title,body,label,jump]=words(t);
  $('headline').textContent=title;
  $('context').textContent=body;
  if(comparing()){
    $('headline').textContent='One motion, two coats';
    $('context').textContent='Both figures use E. The chart below the figures still compares D and E. Choose Exhibition to return to the movement comparison.';
  }
  $('moment').textContent=label;
  $('moment').dataset.jump=jump;
  ticker();draw();
}
function active(name,value){
  for(const el of all('[data-'+name+']'))el.setAttribute('aria-pressed',String(el.dataset[name]===String(value)));
}
function layout(){
  const fitted=canFit&&!$('flat').checked;
  $('collar').hidden=$('wardrobe').hidden=!fitted;
  if(!fitted&&state.focus==='coat')focus('full');
  state.dress=fitted?$('dress').value:'A';
  const pair=comparing(),white=fitted&&$('wool').checked;
  const change=pair!==document.body.classList.contains('clothes');
  document.body.classList.toggle('clothes',pair);
  shots.full=pair?[-38,4,2.43,3.12]:[-68,5,2.58,3.39];
  if(change&&state.focus==='full')focus('full');
  const titles=pair?['Uppland’s grenadiers',
    'The exhibition has the blue coat and yellow cuffs. The study adds the yellow collar and breast facings described for Uppland in 1770.',
    'Uniform study · Viewer only','Dress and equipment']:defaults;
  ['title','lead','qualifier','topic'].forEach((id,i)=>$(id).textContent=titles[i]);
  $('locked').hidden=!pair;$('modes').hidden=pair;
  $('tagD').firstElementChild.textContent=pair?'1':'D';
  $('tagE').firstElementChild.textContent=pair?'2':'E';
  $('tagD').querySelector('b').textContent=pair?'Exhibition':'Early return';
  $('tagE').querySelector('b').textContent=pair?'Uniform study':'Heel first';
  $('coatNote').hidden=!fitted||state.focus!=='coat'&&state.dress==='A'&&!white;
  const dress='The yellow collar and breast facings follow Uppland’s 1770 description. The exact 1775 cut, cap badge and shoulder trim remain uncertain.';
  const wool='White wool follows a general infantry pattern. Its use by Uppland grenadiers in 1775 remains uncertain.';
  const unresolved='The exact 1775 cut, cap badge and shoulder trim remain unverified.';
  $('outfit').textContent=pair?
    (white?'White stockings follow a general pattern. Their issue to these men is uncertain. ':'')+unresolved:
    white?wool+(state.dress==='A'?'':' '+dress):dress;
  active('mode',state.mode);active('focus',state.focus);
  $('tagD').hidden=mode()==='e';$('tagE').hidden=mode()==='d';
  state.diagram=$('flat').checked?diagram:null;
  $('stage').className='stage '+(mode()==='both'?'split':'single')+(state.diagram?' diagram':'');
  $('description').textContent=state.diagram?
    'Illustration from the two motions. The dots and values track the ankles relative to guard.':
    state.dress!=='A'||white?'Dress studies are viewer options. The test packs keep the exhibition outfit.':
    'Fitted grenadier with the exhibition coat. Ankle heights are relative to guard.';
  resize();update();
}
function stop(){cancelAnimationFrame(request);request=0;$('play').textContent='Play';}
function seek(t){
  stop();starting=false;
  state.ms=near(cap(t,0,2000));update();
}
function step(direction){
  const v=state.ms/50;
  seek(50*(direction<0?Math.ceil(v)-1:Math.floor(v)+1));
}
function play(){
  if(request){stop();return;}
  const start=performance.now(),origin=starting||state.ms===2000?0:state.ms;
  const speed=+$('speed').value;
  starting=false;$('play').textContent='Pause';
  let last=-Infinity;
  function advance(t){
    const ms=near(cap(origin+Math.max(0,t-start)*speed,0,2000));
    if(t-last>=32||ms===2000){last=t;state.ms=ms;update();}
    if(ms===2000)stop();else request=requestAnimationFrame(advance);
  }
  request=requestAnimationFrame(advance);
}
function element(tag,txt,cls){
  const e=document.createElement(tag);e.textContent=txt;
  if(cls)e.className=cls;
  return e;
}
function inspect(ms,key){
  if(key){
    state.mode=key;if(comparing())$('dress').value='A';
    if(state.focus==='coat')focus('boots');
  }
  seek(ms);layout();
  $('comparison').scrollIntoView({block:'start'});
  $('timeline').focus({preventScroll:true});
}
function returns(){
  const k=[3,6,10].indexOf(limit);
  active('limit',limit);
  const host=$('matches');host.replaceChildren();
  const titles=['Original','A · First','D · Early','E · Heel'];
  for(const [i,motion] of report.info.entries()){
    const r=element('tr','',i===3?'feature':'');
    const cell=element('td','');
    cell.append(element('strong',titles[i]));
    r.append(cell);
    for(const cue of motion.readings[k].cues){
      const box=element('td','',cue.side?'':'gap');
      if(!cue.side){
        box.append(element('span','No match'));
      }else{
        const text=cue.side+' '+fmt(cue.t);
        const button=element(i>1?'button':'span',text);
        if(i>1){
          button.onclick=()=>inspect(cue.t,i===2?'d':'e');
          button.setAttribute('aria-label','See '+(i===2?'D':'E')+' at '+when(cue.t));
        }
        box.append(button,element('small',(cue.offset>=0?'+':'−')+when(Math.abs(cue.offset))));
      }
      r.append(box);
    }
    host.append(r);
  }
  const f=report.feet;
  $('counts').textContent=f.tally[k].map(r=>r.n).join('  /  ');
  $('countText').textContent='Fittings out of 24 that agree on the first, second and third steps at '+limit+' mm. The four most distant line models are sensitive to the limit.';
  $('heelRange').textContent=f.rightHeel.map(v=>Math.round(v)).join('–')+' mm';
}
function triggers(){
  const {keys,high,transitions}=report.events;
  const list=$('triggerRows');
  for(const [i,t] of keys.entries()){
    const r=element('tr','',i===1?'feature':'');
    const box=element('td','');
    const link=element('button',when(t));
    link.onclick=()=>inspect(t,'both');
    box.append(link);
    r.append(box,element('td',i===1?'Equipment rattle':'Walking step'));
    for(const source of high)r.append(element('td',source.ids[i]));
    list.append(r);
  }
  const titles={footstep_walk:'Walking step',equipment_rattle:'Rattle',bodyfall_heavy:'Heavy fall',sword_sheath:'Sword sheath'};
  for(const [pair,n] of Object.entries(transitions)){
    const [ids,name]=pair.split(' ');
    const r=element('tr','',name==='equipment_rattle'?'feature':'');
    for(const text of [titles[name],...ids.split('>'),fmt(n)])r.append(element('td',text));
    $('pairs').append(r);
  }
}

const catalogue=report.sound;
const datasets=[...catalogue.walk,...catalogue.moving,...catalogue.contact];
function soundPlot(){
  if(current!=='samples')return;
  const {g,w}=surface('soundPlot');
  const index=+$('poolChoice').value;
  const area=datasets[index],floor=$('level').value;
  const mass=area.audio;
  $('choiceName').textContent=area.title;
  $('poolCount').textContent=area.paths+' matching paths';
  const inKit=area.inPack===null?'Exhibition check unavailable.':area.inPack?
    'All '+area.inPack+' paths are in the exhibition.':'No replacement from this group is in the exhibition.';
  $('pool').textContent='Catalogue row '+area.i+'. These filenames appear in '+area.mentions+
    (area.mentions===1?' row. ':' rows. ')+inKit;
  $('level').disabled=!mass;
  $('soundPlot').hidden=!mass;
  if(!mass){
    $('reading').textContent='Catalogue paths only. The optional project module is absent, so no delay is reported.';
    return;
  }
  if(!w){requestAnimationFrame(()=>soundPlot());return;}
  const end=Math.max(100,Math.ceil(mass.tail[2]/100)*100,Math.ceil(mass.peak[2]/100)*100);
  const width=w-111;
  const x=t=>91+t/end*width;
  g.font='12px Consolas, monospace';g.textAlign='center';
  for(let j=0;j<=4;j++){
    const n=end*j/4;
    stroke(g,[[x(n),11],[x(n),136]],'#304956',1);
    g.fillStyle=muted;
    if(w>380||j%2===0)g.fillText(n+(j===4?' ms':''),x(n)-(j===4?4:0),156);
  }
  for(const [i,[title,key,color]] of [['First block',floor,gold],['Peak','peak',ice],['95% energy','tail',paper]].entries()){
    const [a,b,c]=mass[key],y=27+i*45;
    g.font='13px Segoe UI, sans-serif';g.fillStyle=muted;g.textAlign='left';
    g.fillText(title,0,y+4);
    stroke(g,[[x(a),y],[x(c),y]],color,2);
    for(const t of [a,c])stroke(g,[[x(t),y-5],[x(t),y+5]],color,2);
    circle(g,x(b),y,6,'#0b1923');circle(g,x(b),y,4,color);
    g.font='13px Consolas, monospace';g.textAlign='center';g.fillStyle=color;
    g.fillText(fmt(b),x(b),y-10);
  }
  const [lo,med,hi]=mass[floor];
  $('reading').textContent='First qualifying block at '+fmt(lo)+'–'+when(hi)+', with a median of '+when(med)+
    '. Median peak at '+when(mass.peak[1])+'. Median 95% energy time at '+when(mass.tail[1])+'.';
}
function recordings(){
  const {modules,pools,analysed,changed}=catalogue;
  const haveKit=changed===7;
  for(const [i,item] of datasets.entries()){
    const prefix=i<11?'Walk · ':i<15?'Gear · ':'';
    $('poolChoice').add(new Option(prefix+item.title,String(i)));
  }
  $('poolChoice').value='3';
  $('poolChoice').onchange=$('level').onchange=soundPlot;
  const verified=haveKit?
    'The exhibition includes 28 bayonet replacements and leaves the walking and gear samples alone. ':
    'The compiled catalogue has separate paths for footsteps, movement and blade sounds. ';
  $('coverage').textContent=verified+(analysed?'We measured '+analysed+' project recordings offline. ':
    'No local audio modules were available. ')+'A filename match cannot prove which one plays.';
  const cards=$('soundFacts');
  for(const [i,r] of pools.entries())if(r){
    const a=element('article','');
    const title=['Walking · late tails','Moving equipment','Blade contact'][i];
    const detail=[
      'These boot recordings take more than 87 ms to reach 95% of their energy. A step at the last cue could continue past the end of the motion.',
      'Median first block at −20 dB across '+r.n+' movement paths. The marker itself gives no weight class.',
      'Median first block at −20 dB across '+r.n+' bayonet paths. No blade strike appears among the four animation triggers.'
    ][i];
    a.append(element('span',title,'over'),element('strong',i===0?fmt(r.past87)+' of '+r.n:when(r.soft[1])),element('p',detail));
    cards.append(a);
  }
  cards.hidden=!modules.length;
}

function section(name,link=false){
  const options=['feet','events','samples'];
  current=options.includes(name)?name:'feet';
  active('section',current);
  for(const s of options)$(s).hidden=s!==current;
  if(link)history.replaceState(null,'','#'+current);
  if(current==='samples')soundPlot();
}
function controls(){
  for(const b of all('[data-t]'))b.onclick=()=>seek(+b.dataset.t);
  for(const b of all('[data-focus]'))b.onclick=()=>{focus(b.dataset.focus);layout();};
  for(const b of all('[data-mode]'))b.onclick=()=>{state.mode=b.dataset.mode;layout();};
  for(const b of all('[data-section]'))b.onclick=()=>{stop();section(b.dataset.section,true);};
  for(const b of all('[data-limit]'))b.onclick=()=>{limit=+b.dataset.limit;returns();};
  $('flat').onchange=$('dress').onchange=$('wool').onchange=layout;
  $('standing').onclick=()=>{seek(0);focus(state.focus==='boots'?'full':state.focus);layout();};
  $('show').onchange=$('mark').onchange=draw;
  $('moment').onclick=()=>seek(+$('moment').dataset.jump);
  $('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
  $('play').onclick=play;
  $('speed').onchange=()=>{if(request){stop();play();}};
  $('reset').onclick=()=>{focus('full');state.mode='both';$('dress').value='A';$('wool').checked=false;layout();};
  $('timeline').oninput=()=>seek(+$('timeline').value);
  $('timeline').onpointerdown=stop;
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.target.matches('a,button,select,summary,input:not(#timeline)'))return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1);}
    if(e.code==='Space'){e.preventDefault();play();}
  });
  orbit();
  const resizer=new ResizeObserver(()=>{
    resize();ticker();
    if(current==='samples')soundPlot();
  });
  for(const id of ['stage','sweep'])resizer.observe($(id));
  window.addEventListener('hashchange',()=>section(location.hash.slice(1)));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  window.addEventListener('pagehide',stop);
  canvas.addEventListener('webglcontextlost',()=>{
    stop();canFit=false;$('flat').checked=true;$('flat').disabled=true;layout();
  });
}
async function stockings(){
  const weights=await array(source.hose.height,Float32Array);
  if(weights.length!==source.actor.vertices||!weights.every(Number.isFinite)||
    weights.filter(t=>t!==-4).length!==456)throw Error('Review the leg selection.');
  const band=gl.getUniformLocation(program.lit.p,'wool');
  if(!band)throw Error('The optional wool shader is missing.');
  gl.bindVertexArray(models.actor.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,weights,gl.STATIC_DRAW);
  gl.vertexAttribPointer(7,1,gl.FLOAT,false,4,0);
  gl.enableVertexAttribArray(7);gl.bindVertexArray(null);
  state.material=(key,slot)=>{
    const enabled=key==='actor'&&$('wool').checked&&(!comparing()||slot===lastTake);
    gl.uniform1i(band,Number(enabled));
  };
}
async function boot(){
  $('prior').hidden=!report.previous;
  $('buildID').textContent='D '+report.receipts[1].motion.slice(0,8)+' · E '+report.receipts[2].motion.slice(0,8);
  focus(['boots','coat'].includes(query.get('view'))?query.get('view'):'full');
  $('dress').value=query.get('dress')==='compare'?'compare':query.get('dress')==='study'?'B':'A';
  $('wool').checked=query.get('wool')==='1';
  if(['d','e'].includes(query.get('take')))state.mode=query.get('take');
  const t=query.get('ms');
  if(t!==null&&t!==''&&Number.isFinite(+t)){
    state.ms=near(cap(+t,0,2000));starting=false;
  }else state.ms=1700;
  if(model&&gl&&window.DecompressionStream){
    try{await loadStage();await stockings();canFit=true;}
    catch(e){$('loading').textContent='Opening the motion diagram.';console.warn(e);}
  }
  $('flat').checked=!canFit||query.get('diagram')==='1';
  $('flat').disabled=!canFit;
  returns();triggers();recordings();section(location.hash.slice(1));
  controls();ready=true;layout();$('loading').hidden=true;
}
boot().catch(e=>{$('loading').textContent='This study could not be read. Rebuild the local comparison.';console.error(e);});
