'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const data=JSON.parse($('source').textContent);
  const {summary,ship}=data;
  const displayKey=s=>s.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase()).replace(/\b([0-9]+)(St|Nd|Rd|Th)\b/g,(_,n,end)=>n+end.toLowerCase());
  const heading=key=>ship?.active.key===key?'Nordstjernan':displayKey(key);
  const names={grape:'Grape',improved:'Improved grape',round:'Round shot',chain:'Chain shot',rifled:'Rifled shot'};
  const shipKey=ship?.active.key||'3rd_rate';
  const text=(id,s)=>{$(id).textContent=s;};
  const one=(n,word)=>n+' '+word+(n===1?'':'s');
  const group=(key)=>Array.from(document.querySelectorAll('button[data-'+key+']'));
  const press=(key,value)=>group(key).forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset[key]===String(value))));
  const opt=(value,label)=>$('ship').add(new Option(label,value));
  if(ship)opt(ship.active.key,'Nordstjernan · Swedish trial');
  for(const s of data.fleet.slice().sort((a,b)=>heading(a.key).localeCompare(heading(b.key),'en'))){
    opt(s.key,heading(s.key)+' · '+s.ports.length);
  }
  const board=(id,ports,highlight=null)=>{
    const decks=[...new Set(ports.map(p=>p.deck))].sort((a,b)=>a-b);
    const stern=Math.min(...ports.map(p=>p.z)),bow=Math.max(...ports.map(p=>p.z));
    const Y=d=>decks.length===1?120:69+decks.indexOf(d)*104/(decks.length-1);
    const X=z=>stern===bow?370:85+(z-stern)/(bow-stern)*564;
    const svg=$(id);
    const ns='http://www.w3.org/2000/svg';
    svg.replaceChildren();
    const create=(tag,attrs={},label='',root=svg)=>{
      const el=document.createElementNS(ns,tag);
      for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
      if(label)el.textContent=label;
      root.appendChild(el);return el;
    };
    const path=(d,stroke,sw=1,fill='none')=>create('path',{d,stroke,fill,'stroke-width':sw,'stroke-linejoin':'round'});
    const annotation=(x,y,word,align='start')=>create('text',{x,y,'text-anchor':align,
      fill:'#aac7cf','font-size':14,'font-family':'Segoe UI, sans-serif','letter-spacing':'1.8'},word);
    path('M25 28 H174 L203 41 H320 L331 50 H536 L548 40 H666 L707 24 Q699 104 658 170 L593 203 H130 Q57 181 46 123 Z','#70909a',1.6,'#1a4050');
    path('M31 37 H170 L199 50 H297 M553 48 H666 L697 37 M693 47 L728 12','#a1bdc1',1.55);
    path('M16 191 H714 M30 200 H81 M670 200 H722 M28 210 H44 M620 210 H652','#5f8996',1.1);
    path('M82 186 Q165 213 285 210 L538 209 Q588 209 640 186','#668a94',1.1);
    annotation(25,18,'STERN');
    annotation(658,20,'BOW','end');
    for(const d of decks){
      const y=Y(d);
      if(d===highlight){
        const h=decks.length>3?14:18;
        create('rect',{x:60,y:y-h,width:616,height:2*h,rx:6,fill:'#325967',
          stroke:'#98b9bd','stroke-width':1.4,'stroke-dasharray':'5 4','data-deck':d});
      }
      path('M74 '+y+' H666','#658c98');
      path('M75 '+(y+13)+' H648','#2b5363',2);
    }
    const r=decks.length>3?6.5:8.4;
    for(const p of ports){
      const x=X(p.z),y=Y(p.deck);
      const g=create('g',{transform:'translate('+x+' '+y+')','data-state':p.status});
      const label=({inside:id==='contact'?'clear':'in range',beyond:'outside range',unknown:'uncertain link',
        varies:'depends on position or rule',rim:'outer edge touches',axis:'axis touches'})[p.status];
      const limits=id==='spread'&&p.status!=='unknown'?' · In through '+p.through+' · Out from '+p.out:'';
      create('title',{},'Mount '+p.id+' · '+(id==='contact'?'':p.weight+' lb · ')+label+limits,g);
      if(p.status==='varies'){
        create('rect',{x:-r,y:-r,width:r*2,height:r*2,fill:'#102f41',stroke:'#fbac75','stroke-width':2,transform:'rotate(45)'},'',g);
        create('path',{d:'M'+(-r)+' '+(-r)+' V'+r+' H0 V'+(-r)+' Z',fill:'#fbac75',transform:'rotate(45)'},'',g);
      }else if(p.status==='unknown'||p.status==='rim'||p.status==='axis'){
        create('rect',{x:-r,y:-r,width:2*r,height:2*r,fill:p.status==='axis'?'#ff9c83':'#a64642',
          stroke:'#ffb099','stroke-width':2,rx:1.5,transform:p.status==='axis'?'rotate(45)':''},'',g);
        create('path',{d:'M-3.5 -3.5 L3.5 3.5 M-3.5 3.5 L3.5 -3.5',stroke:p.status==='axis'?'#102f41':'#fffdf6','stroke-width':1.6},'',g);
      }else{
        const hot=p.status==='inside';
        create('circle',{cx:0,cy:0,r:r+1.5,fill:'#102f41'},'',g);
        create('circle',{cx:0,cy:0,r:r-.65,fill:hot?'#ffd486':'#102f41',
          stroke:hot?'#ffd486':'#b9ced5','stroke-width':2},'',g);
      }
    }
  };
  const cell=(tr,s,sub)=>{
    const td=tr.insertCell();td.textContent=s;
    if(sub){const label=document.createElement('small');label.textContent=sub;td.appendChild(label);}
  };
  const sleeve=(c)=>c.includes('carronade')?'Carronade':c.endsWith('_lr')?'Long range':'';
  const tier=(d,isTrial)=>isTrial?({1:'Light',2:'Upper',3:'Lower'})[d]:'Slot '+d;
  const state={fit:'stock',ammo:'grape',side:1};
  const trial=seaTrial({data,$,text,board,redraw,heading,names,tier});
  const hull=hullStudy({$,text,ship,group,press,drawHull});
  function redraw(){
    const key=$('ship').value,distance=Number($('distance').value),{fit,ammo}=state;
    const active=key===ship?.active.key,custom=active&&fit!=='baltic';
    const v=Study.calculate(data,key,fit,ammo,distance);
    press('fit',fit);press('ammo',ammo);press('range',distance);
    text('rangeOut',distance+' units');
    text('vessel',heading(key));
    text('mode',names[ammo]);
    text('caption',one(v.total,'gun')+' · One side · '+distance+' units');
    text('score',v.inside+' ');
    const total=document.createElement('span');total.textContent='/ '+v.total;$('score').appendChild(total);
    const short=v.rows.filter(r=>r.status==='beyond'&&r.short).reduce((a,b)=>a+b.count,0);
    const note=v.unresolved?one(v.unresolved,'mount')+' excluded because the shot link is missing, ambiguous or has a different calibre.':
      short&&distance<=170?one(short,'gun')+' with a range of 150 '+(short===1?'falls':'fall')+' short at this distance.':
      v.beyond===0?'All listed guns reach this distance with '+names[ammo].toLowerCase()+'.':
      v.inside===0?'No listed gun reaches this distance with '+names[ammo].toLowerCase()+'.':
      one(v.beyond,'gun')+' outside the listed range.';
    text('breakdown',note);
    board('face',v.ports);
    $('face').setAttribute('aria-label',v.inside+' of '+v.total+' guns in range. '+note);
    $('rows').replaceChildren();
    for(const row of v.rows){
      const tr=$('rows').insertRow();
      tr.className=row.status;
      cell(tr,row.weight+' lb',[tier(row.deck,custom),sleeve(row.gun)].filter(Boolean).join(' · '));
      cell(tr,row.count);cell(tr,row.range??'—');cell(tr,row.reload??'—');
      cell(tr,row.status==='unknown'?'Unknown':row.status==='inside'?row.count:0);
    }
    text('deckNote',v.unresolved?'No result is counted for an uncertain ammunition link. Open the link comparison below for details.':
      'Raw distance and reload fields. The game decides when each crew fires.');
    $('privateFits').hidden=!active;
    $('standardFits').hidden=active;
    $('hull').hidden=!custom;
    $('portLink').hidden=!custom;
    $('trials').hidden=!active;
    if(active){
      $('fits').querySelector('[data-fit="baltic"]').hidden=!ship.comparison;
      text('fitNote',({
        stock:'The current hull and the private Control share the same table ranges. Check the Control in play before drawing conclusions.',
        range:'Only the private 12-pounder’s ordinary grape range changes from 150 to 170 relative to Control. The shot, gun model and crew values otherwise match.',
        mass:'Nine-pounders replace the upper 12-pounders. This tests total round-shot weight. Reload and ammunition also change.',
        baltic:'The six-ship comparison uses the generic third rate with a different deck layout. Keep it separate from the custom hull.'
      })[fit]);
    }else text('identity','Record '+key+' uses model '+v.model+'. Only ordinary side positions with a gun assignment are included.');
    const kg=v.weight*.45359237;
    text('mass',v.weight+' lb · '+kg.toFixed(2)+' kg');
    const reference=active&&ship.comparison?.reference;
    let s='Full round-shot broadside using the game labels. ';
    if(reference){
      const diff=(kg/reference-1)*100;
      s+=Math.abs(diff).toFixed(2)+'% '+(diff>=0?'above':'below')+' the project’s '+reference.toFixed(2)+' kg reference. ';
    }
    text('massNote',s+'This scale does not predict damage.');
    trial.render({v,key,fit,ammo,custom,distance});
    if(custom)drawHull();
  }
  function drawHull(){
    const h=Number($('heel').value),b=Number($('bearing').value);
    const signed=n=>(n>0?'+':'')+n+'°';
    const row=hull.render(h,b,state.side);
    press('side',state.side);
    text('heelOut',signed(h));text('bearingOut',signed(b));
    text('sizes',row.states[0]+' / '+row.ports.length+' clear');
    const list=row.ids.slice(0,8);
    const more=row.ids.length-list.length;
    text('marker',row.ids.length?'Inspect '+(list.length===1?'mount ':'mounts ')+list.join(', ')+(more?' and '+more+' more.':'.')+
      ' '+one(row.states[1],'outer-edge contact')+' and '+one(row.states[2],'centre-line contact')+'.':
      'All sampled paths clear the display mesh at this angle.');
    board('contact',row.ports);
    $('contact').setAttribute('aria-label',$('sizes').textContent+'. '+$('marker').textContent);
  }
  function reset(){
    $('ship').value=shipKey;$('distance').value=160;$('heel').value=2;$('bearing').value=0;
    trial.reset();hull.reset();
    state.fit='stock';state.ammo='grape';state.side=1;redraw();
  }
  text('overlap',summary.overlap+' of '+summary.records+' naval records');
  text('scope','The two 12-pounder gun types share a shorter range for ordinary grape. They account for '+summary.ports+' gun positions when one broadside is counted for every record. '+summary.armed+' records have assigned side guns.');
  text('which','Across '+summary.ambiguous+' records, one or more mounts lack a single same-calibre rifled shot. The table shows cross-calibre links. Record counts can overlap.');
  for(const change of summary.changes){
    const tr=$('linkRows').insertRow();
    const label=s=>s.match(/[0-9]+/)[0]+' lb';
    cell(tr,label(change.gun)+(change.gun.includes('carronade')?' carronade':''));
    cell(tr,label(change.name));cell(tr,change.records);
  }
  if(ship){
    const g=ship.geometry;
    text('version','Current hull '+ship.digest.slice(0,12)+'. '+
      (ship.candidateMatches===null?'No candidate compared.':ship.candidateMatches?'The candidate is byte-identical.':'The candidate is a different build.')+
      (ship.local.built?' Verified local folder '+ship.local.version+'.':' Variants checked in memory only.'));
    if(ship.local.built){
      const a=document.createElement('a');
      a.href='../broadside/'+ship.local.version+'/manifest.json';a.textContent='Inspect checksums';$('files').appendChild(a);
    }
    text('portLabels','The angle test uses the current custom mesh with '+g.faces.toLocaleString('en-US')+
      ' triangles, independent of ammunition. Contact indicates possible visual clipping. The engine may still fire.');
    text('assume','The clearance test sweeps a rounded envelope '+g.length+' units long from 0.60 above each carriage. Light, upper and lower deck radii are '+
      g.radii.slice(1).join(', ')+'. Status depends on the assumed geometry. The test omits animated gun models, crew, rigging, waves and game hit boxes.');
  }
  for(const key of ['ammo','fit','side','range'])for(const btn of group(key)){
    btn.addEventListener('click',()=>{
      if(key==='range')$('distance').value=btn.dataset.range;
      else state[key]=key==='side'?Number(btn.dataset.side):btn.dataset[key];
      if(key==='side')drawHull();else redraw();
    });
  }
  $('ship').addEventListener('change',()=>{state.fit='stock';redraw()});
  $('distance').addEventListener('input',redraw);
  for(const id of ['heel','bearing'])$(id).addEventListener('input',drawHull);
  $('level').addEventListener('click',()=>{$('heel').value=0;$('bearing').value=0;drawHull();});
  document.querySelector('a[href="#trials"]').addEventListener('click',()=>{$('trials').open=true;});
  $('reset').addEventListener('click',reset);
  reset();
})();
