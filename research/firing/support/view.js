'use strict';
(()=>{
  const C=window.Approaches,P=window.Support,T=window.SupportTrace;
  const $=id=>document.getElementById(id);
  const data=JSON.parse($('data').textContent);
  const names={U:'Earliest',S:'Fixed wait',R:'Responsive'};
  const labels={withheld:'waiting for 86 m',outside:'out of range',behind:'too close or behind',angle:'outside sector',moving:'forming up',screen:'other line in way',ready:'ready'};
  const colours=['#2c5c8d','#956221'];
  const time=t=>t==null?'—':(C.seconds(t)>0?'+':'')+C.seconds(t)+' s';
  const unit=i=>i===0?'A':'B';
  const interval=n=>(n/2)+' s';
  const pressure={arc:'at the sector edge',depth:'too close to the line'};
  let plan,options,watch,runs,active='R',clock=null,jump=null,frame=7,gridKey='',fieldBounds;
  const selected=()=>runs.find(r=>r.mode===active);
  const held=g=>g.tick===null;
  const returned=g=>g.status==='returned';
  const preset=()=>C.presets.find(q=>q.key===$('preset').value);
  const num=name=>Number($(name).value);
  const round=x=>Math.round(x*10)/10;

  function shape(){
    const pts=plan.samples.flatMap(q=>[q.rider,...q.lines].map(p=>C.local(p)));
    const left=Math.min(-32,...pts.map(p=>p.depth-20));
    const right=Math.max(115,...pts.map(p=>p.depth+13));
    const bottom=Math.min(-28,...pts.map(p=>p.side-23));
    const top=Math.max(64,...pts.map(p=>p.side+23));
    const s=Math.min(690/(right-left),364/(top-bottom));
    fieldBounds={s,ox:370-s*(right+left)/2,oy:210+s*(top+bottom)/2};
  }
  function draw(){
    const run=selected(),q=plan.samples[frame-1],state=run.states[frame-1];
    const {s,ox,oy}=fieldBounds;
    const coords=p=>{
      const {depth,side}=C.local(p);
      return [round(ox+s*depth),round(oy-s*side)];
    };
    const [x,y]=coords(q.rider);
    const pos=q.lines.map(coords);
    const ordered=i=>!!state.rows[i].open;
    const span=options.tangent;
    const support=state.lead?.index===1?0:1;
    const estimate=state.rows[support].estimate;
    const shown=active==='R'&&state.gate&&estimate&&(!ordered(support)||state.rows[support].signal);
    const parts=['<defs><pattern id="paper" width="'+(20*s)+'" height="'+(20*s)+'" x="'+ox+'" y="'+oy+'" patternUnits="userSpaceOnUse">'+
      '<path d="M0 '+(20*s)+'V0H'+(20*s)+'" stroke="#806a42" stroke-opacity=".25" stroke-width="1" fill="none"/></pattern>'+
      '<pattern id="weave" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 6L6 0" stroke="#fff" opacity=".27"/></pattern>'+
      '<clipPath id="inside"><rect x="0" y="0" width="740" height="402"/></clipPath></defs>'+
      '<rect width="740" height="440" fill="url(#paper)"/><g clip-path="url(#inside)">'];
    const line=(a,b,style)=>'<path d="M'+a.join(' ')+'L'+b.join(' ')+'" '+style+' fill="none"/>';
    for(const [i,[u,v]] of pos.entries()){
      const start=15.05*s,extent=820;
      parts.push('<path d="M'+(u+extent)+' '+(v-extent*span)+' L'+(u+start)+' '+(v-start*span)+' V'+(v+start*span)+' L'+(u+extent)+' '+(v+extent*span)+'" fill="'+colours[i]+'" fill-opacity=".095" stroke="'+colours[i]+'" stroke-width="1.8" stroke-opacity=".75"/>');
      parts.push(line([u,v],[805,v],'stroke="'+colours[i]+'" stroke-dasharray="3 8" stroke-width="1.2" opacity=".5"'));
      if(q.lines[i].inside)parts.push(line([u,v],[x,y],'stroke="'+colours[i]+'" stroke-width="2" stroke-dasharray="4 4" opacity=".66"'));
    }
    const trail=plan.samples.slice(0,frame).map(f=>coords(f.rider).join(',')).join(' ');
    parts.push('<polyline points="'+trail+'" stroke="#903d2f" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>');
    for(const [i,[u,v]] of pos.entries()){
      const length=29.58*s,w=6*s;
      parts.push('<g transform="translate('+u+' '+v+')">');
      if(ordered(i))parts.push('<rect fill="none" stroke="#125448" stroke-width="3" x="'+(-w/2-5)+'" y="'+(-length/2-5)+'" width="'+(w+10)+'" height="'+(length+10)+'" rx="3"/>');
      parts.push('<rect fill="'+colours[i]+'" stroke="#fff8e1" stroke-width="2" x="'+(-w/2)+'" y="'+(-length/2)+'" width="'+w+'" height="'+length+'" rx="1"/>'+
        '<rect fill="url(#weave)" x="'+(-w/2)+'" y="'+(-length/2)+'" width="'+w+'" height="'+length+'"/>'+
        '<path d="M'+(w/2+2)+' -7l8 7-8 7z" fill="'+colours[i]+'"/>'+
        '<circle cx="-34" cy="0" r="17" fill="'+colours[i]+'"/><text x="-34" y="7" font-family="Georgia" font-size="21" font-weight="bold" text-anchor="middle" fill="#fff">'+unit(i)+'</text></g>');
    }
    if(shown){
      const [a,b]=coords(estimate);
      const tone=state.rows[support].risk?'#983825':'#126454';
      parts.push(line([x,y],[a,b],'stroke="'+tone+'" stroke-width="3" stroke-dasharray="8 6"'));
      parts.push('<circle cx="'+a+'" cy="'+b+'" r="10" fill="#fff7db" stroke="'+tone+'" stroke-width="3"/>'+
        line([a-5,b-5],[a+5,b+5],'stroke="'+tone+'" stroke-width="2"')+
        line([a+5,b-5],[a-5,b+5],'stroke="'+tone+'" stroke-width="2"'));
    }
    const [px,py]=coords(plan.samples[Math.max(0,frame-2)].rider);
    const angle=px===x&&py===y?180:Math.atan2(y-py,x-px)*180/Math.PI;
    parts.push('<g transform="translate('+x+' '+y+') rotate('+angle+')" fill="#983729" stroke="#fff8e4" stroke-width="1.15">');
    for(let rank=0;rank<2;rank++)for(let file=0;file<8;file++){
      parts.push('<path d="M'+(8-12*rank)+' '+((file-3.5)*7)+' l-12 -4 3 4 -3 4z"/>');
    }
    parts.push('</g></g><path d="M0 402H740" stroke="#b3a88e"/>'+
      '<g font-family="Segoe UI, sans-serif" fill="#43483d" font-size="18" font-weight="600">'+
      '<rect x="20" y="415" width="19" height="12" fill="#983729"/><text x="47" y="428">Riders</text>'+
      '<rect x="151" y="413" width="13" height="17" fill="none" stroke="#125448" stroke-width="3"/><text x="176" y="428">Permission</text>'+
      '<path d="M327 421h38" stroke="#884635" stroke-width="3" stroke-dasharray="7 4"/><text x="377" y="428">Projection</text>'+
      '<path d="M'+(715-20*s)+' 414v10H715v-10" fill="none" stroke="#45493e" stroke-width="2"/>'+
      '<text x="'+(702-20*s)+'" y="428" text-anchor="end">20 m</text></g>');
    $('field').setAttribute('viewBox','0 0 740 440');
    $('field').innerHTML=parts.join('');
    for(const [i,r] of state.rows.entries()){
      const msg=Math.round(r.gap)+' m · '+labels[r.state]+' · '+(r.open?(r.open.reason==='fallback'?'returned':'order on'):'held');
      $('now'+unit(i)).textContent=msg;
    }
    const lead=state.lead;
    const r=state.rows[support];
    let note='The line symbols show whole units. Their outlines appear when fire at will is enabled.';
    if(shown)note='For '+unit(support)+', the '+interval(estimate.span)+' track projects the riders '+interval(options.prepare+2)+' ahead. '+
      (r.risk?'They would be '+pressure[r.risk]+'.':'They would still be inside the sector.');
    else if(lead&&ordered(0)&&ordered(1))note='Both units have fire at will. Later movement can break a clear window. The orders stay on.';
    else if(!state.gate&&q.lines.some(u=>u.inside))note='The common hold is active. Normal orders wait for a depth of 86 m, an urgent approach or the six-second limit.';
    else if(!lead)note='Waiting for a unit in range, settled and facing a clear approach. The plan uses the last march direction.';
    $('forecast').textContent=note;
    $('field').setAttribute('aria-label',time(frame)+'. A '+$('nowA').textContent+'. B '+$('nowB').textContent+'. '+note);
  }
  function move(t){
    frame=Math.min(plan.samples.length,Math.max(1,t));
    $('tick').value=frame;
    $('tick').setAttribute('aria-valuetext',time(frame));
    $('moment').textContent=time(frame);
    $('previous').disabled=frame===1;
    $('next').disabled=frame===plan.samples.length;
    for(const n of document.querySelectorAll('.needle'))n.style.left=percent(frame);
    draw();
  }
  const percent=t=>100*(t-1)/(plan.samples.length-1)+'%';
  function band(r,i){
    const g=r.grants[i];
    const length=plan.samples.length;
    const segment=(start,end,style)=>'<i class="segment '+style+'" style="left:'+percent(start)+';width:'+percent(1+Math.min(length,end)-start)+'"></i>';
    let content='<i class="zero" style="left:'+percent(C.zero)+'"></i>';
    let start=null;
    for(let t=1;t<=length+1;t++){
      if(r.states[t-1]?.rows[i].state==='ready')start??=t;
      else if(start!==null){
        content+=segment(start-0.01,Math.min(length,t-0.5),'');
        start=null;
      }
    }
    if(!held(g)){
      const style=g.status==='clear'?'ok':g.status==='cut'?'cut':'weak';
      content+=segment(g.tick,g.until??g.tick+0.6,'window '+style);
      if(g.lost)content+='<i class="lost" style="left:'+percent(g.lost)+'"></i>';
    }
    const when=held(g)?'Held':returned(g)?'Back '+time(g.tick):time(g.tick);
    return '<span class="band"><strong>'+unit(i)+'</strong><span class="track" aria-hidden="true">'+content+'<i class="needle"></i></span><em>'+when+'</em></span>';
  }
  function outcome(run){
    if(run.both)return run.spacing?interval(run.spacing)+' apart':'Together';
    if(run.grants.some(g=>g.status==='cut'))return 'Interrupted';
    if(run.grants.some(returned))return 'Safety return';
    if(run.grants.some(held))return 'Still held';
    return 'Record ends';
  }
  function reason(){
    const r=selected(),gs=r.grants,lead=r.states.at(-1).lead;
    const i=lead?.index===1?0:1,g=gs[i],bad=gs.findIndex(q=>q.status!=='clear');
    let msg='';
    if(!lead)msg='Neither unit received an order under the normal checks.';
    else if(g.reason==='arc')msg=unit(i)+' gets permission early because the projected riders would leave its sector.';
    else if(g.reason==='depth')msg=unit(i)+' gets permission early because the projected riders would get too close.';
    else if(g.reason==='interval')msg=unit(lead.index)+' goes first. '+unit(i)+' waits for the interval and a clear approach.';
    else if(g.reason==='free')msg='Each unit takes its first clear opportunity.';
    else msg=unit(lead.index)+' is the first unit ready.';
    if(bad<0)msg+=' Both pass every check for '+interval(watch)+' from their own order.';
    else{
      const m=gs[bad],which=unit(bad);
      if(returned(m))msg+=' At '+time(m.tick)+', '+which+' returns to fire at will under the safety rule.';
      else if(held(m))msg+=' '+which+' never receives permission in this record.';
      else if(m.status==='unknown')msg+=' The record ends before '+which+' can be checked through '+time(m.until)+'.';
      else msg+=' At '+time(m.lost)+', '+which+' is '+labels[m.why]+'. Its window needs to last through '+time(m.until)+'.';
    }
    $('finding').textContent=names[active]+' · '+outcome(r);
    $('reason').textContent=msg;
    const gate=r.states.at(-1).gate;
    const why={risk:'on a danger warning',depth:'at the depth limit',near:'at close range',deadline:'after six seconds'};
    const when=gate&&gate.cause!=='free'?'The hold ends '+why[gate.cause]+' ('+time(gate.tick)+'). ':!gate?'The hold stays in force. ':'';
    const [s,b]=[runs[1].grants[1],runs[2].grants[1]];
    const aFirst=r.states.at(-1).lead?.index===0;
    const compare=!aFirst||held(s)||held(b)||returned(s)||returned(b)?'Green requires a full '+interval(watch)+' after the order.':
      s.tick===b.tick?'Fixed and responsive give B the same order time.':
      'B gets permission '+interval(s.tick-b.tick)+' sooner with the responsive plan.';
    $('change').textContent=when+compare;
    jump=g.tick??lead?.tick??gs.find(v=>v.tick)?.tick;
    $('jump').hidden=!jump;
    if(jump)$('jump').textContent='Go to '+time(jump)+' →';
  }
  function choose(m,jumpTo){
    active=m;
    for(const b of $('plans').children)b.setAttribute('aria-pressed',b.dataset.mode===m);
    reason();
    move(jumpTo&&jump?jump:frame);
  }
  function renderPlans(){
    $('plans').innerHTML=runs.map(r=>'<button class="plan" data-mode="'+r.mode+'" aria-pressed="'+(r.mode===active)+'">'+
      '<span class="title">'+names[r.mode]+'<small>'+outcome(r)+'</small></span>'+band(r,0)+band(r,1)+'</button>').join('');
  }
  const legend={both:'Both plans',adaptive:'Responsive only',fixed:'Fixed only',neither:'Neither clears both'};
  function matrix(){
    const k=[plan.key,plan.spacing,options.tangent,options.prepare,watch,plan.hold,plan.protect].join('/');
    if(k!==gridKey){
      gridKey=k;
      const {rows,totals}=C.grid(plan.key,plan.spacing,options,watch,plan.hold,plan.protect);
      const nodes=['<span class="label">m</span>'];
      for(const {distance} of rows[0])nodes.push('<span class="label">'+distance+'</span>');
      for(const row of rows){
        nodes.push('<span class="label speed">'+row[0].speed+'</span>');
        for(const {distance:d,speed:v,result:r} of row){
          const name=d+' m, '+v+' m/s · '+legend[r];
          nodes.push('<button title="'+name+'" aria-label="'+name+'" data-d="'+d+'" data-v="'+v+'" class="'+r+'" aria-pressed="false">'+({both:'=',adaptive:'R',fixed:'F',neither:'·'}[r])+'</button>');
        }
      }
      $('grid').innerHTML=nodes.join('');
      $('counts').innerHTML=Object.entries(legend).map(([type,title])=>'<span><i class="'+type+'"></i>'+totals[type]+' '+title+'</span>').join('');
      $('pattern').textContent='Across 91 variations of this approach, responsive timing clears both windows in '+(totals.both+totals.adaptive)+
        ' and the fixed wait in '+(totals.both+totals.fixed)+'. Columns give depth in metres. Rows give speed in m/s.';
    }
    const cells=Array.from($('grid').querySelectorAll('button'));
    for(const b of cells){
      b.setAttribute('aria-pressed',Number(b.dataset.d)===plan.distance&&Number(b.dataset.v)===plan.speed);
      b.tabIndex=-1;
    }
    (cells.find(b=>b.getAttribute('aria-pressed')==='true')||cells[0]).tabIndex=0;
  }
  const inputs=['distance','speed','spacing','angle','prepare','window'];
  function pause(){
    clearInterval(clock);clock=null;
    $('play').textContent='Play';
  }
  function calculate(jumpTo=false){
    pause();
    const q=preset(),v=Object.fromEntries(inputs.map(n=>[n,num(n)]));
    for(const n of inputs)$('v'+n[0].toUpperCase()+n.slice(1)).textContent=
      n==='prepare'||n==='window'?interval(v[n]):v[n]+(n==='speed'?' m/s':n==='angle'?'°':' m');
    $('protect').disabled=!$('hold').checked;
    if($('protect').disabled)$('protect').checked=false;
    plan=C.make(q.key,{...v,hold:$('hold').checked,protect:$('protect').checked});
    watch=v.window;
    options={prepare:v.prepare,tangent:Math.tan(v.angle*Math.PI/180)};
    runs=C.compare(plan,options,watch);
    $('tick').max=plan.samples.length;
    $('about').textContent=q.key==='approach'?
      'The riders start '+v.distance+' m ahead at the first possible range check. Compare the same path with and without the 86 m hold.':q.about;
    $('assumption').textContent=(q.key==='screen'?'For the obstruction example, B starts 26 m behind A at half the spacing less 1.5 m. ':
      q.key==='side'?'Speed is sideways. ':['feint','break'].includes(q.key)?'Speed sets the initial approach. The turn has a separate sideways speed. ':
      'Depth is measured along the planned march direction. ')+
      'Preparation affects the responsive order. Changing the window only changes the score. The local scripts keep their original settings.';
    renderPlans();shape();choose(active,jumpTo);matrix();
  }
  function restore(key){
    $('preset').value=key;
    const q=preset();
    for(const [k,v] of Object.entries({distance:q.distance,speed:q.speed,spacing:key==='fast'?40:38,angle:35,prepare:4,window:4}))$(k).value=v;
    $('hold').checked=['approach','fast','break'].includes(key);
    $('protect').checked=false;
    active='R';frame=5;
    calculate(true);
  }
  $('preset').innerHTML=C.presets.map(p=>'<option value="'+p.key+'">'+p.title+'</option>').join('');
  $('preset').onchange=()=>restore(preset().key);
  $('hold').onchange=$('protect').onchange=()=>calculate(true);
  for(const k of inputs)$(k).oninput=()=>calculate();
  $('plans').onclick=e=>{
    const b=e.target.closest('button');
    if(b){pause();choose(b.dataset.mode,true);}
  };
  $('grid').onclick=e=>{
    const b=e.target.closest('button');
    if(b){$('distance').value=b.dataset.d;$('speed').value=b.dataset.v;calculate(true);}
  };
  $('grid').onkeydown=e=>{
    const cells=Array.from($('grid').querySelectorAll('button'));
    const i=cells.indexOf(e.target);
    const delta={ArrowRight:1,ArrowLeft:-1,ArrowDown:13,ArrowUp:-13,Home:-i,End:cells.length-1-i}[e.key];
    if(i<0||!Number.isInteger(delta))return;
    e.preventDefault();
    const next=cells[i+delta];
    if(next){
      for(const b of cells)b.tabIndex=b===next?0:-1;
      next.focus();
    }
  };
  $('play').onclick=()=>{
    if(clock!==null){pause();return;}
    if(frame===plan.samples.length)move(1);
    $('play').textContent='Pause';
    clock=setInterval(()=>{move(frame+1);if(frame>=plan.samples.length)pause();},500);
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  $('tick').oninput=()=>{pause();move(num('tick'));};
  $('previous').onclick=()=>{pause();move(frame-1);};
  $('next').onclick=()=>{pause();move(frame+1);};
  $('resetTime').onclick=()=>{pause();move(1);};
  $('jump').onclick=()=>{pause();move(jump);};
  $('reset').onclick=()=>restore(preset().key);
  for(const [button,key] of [['front','front'],['turn','feint'],['fast','fast'],['swerve','break']]){
    $(button).onclick=()=>{
      restore(key);
      $('preset').scrollIntoView({block:'start'});
      $('preset').focus({preventScroll:true});
    };
  }
  function reference(){
    const a=data.grid[0].metrics[2],n=data.grid.find(r=>r.key==='feint').totals.fixed;
    $('cost').textContent='Without the hold on straight paths, responsive and earliest both clear '+a.clear+' pairs. Responsive keeps the orders separate in '+
      a.separate+' of those. When the riders turn back, fixed succeeds where responsive fails in '+n+'. A forecast can be wrong.';
    $('sensitivity').innerHTML=data.sensitivity.map(r=>'<tr><td>'+interval(r.watch)+'</td><td>'+r.values.join('</td><td>')+'</td></tr>').join('');
    const {counts,changed,improved}=data.long;
    $('hazard').textContent='Without a hold all three plans pass every straight case in this set. With the 86 m hold, a warning moves the first order earlier on '+
      changed+' paths. It recovers '+improved+' pairs for the responsive plan. Both versions keep the orders separate on '+counts['3'].apart+' successful paths.';
    $('openings').innerHTML=['No hold','86 m hold','With warning'].map((label,j)=>
      '<tr><td>'+label+'</td>'+P.modes.map(m=>'<td>'+counts[P.variant(m,j>0,j===2)].clear+'</td>').join('')+'</tr>').join('');
    const u=data.turns;
    $('uneven').textContent='On '+u.n.toLocaleString('en-US')+' irregular paths, '+u.eligible+
      ' had scorable orders for both lines under both responsive plans. Early warning gained '+u.gained+' pairs and lost '+
      u.lost+'. Missing orders, safety returns and incomplete windows are excluded.';
    const parent=$('earlier');
    const note=s=>{const p=document.createElement('p');p.textContent=s;parent.append(p);};
    if(!data.earlier.length){
      note('No compatible earlier single-line samples were available to this local build.');
      note('The long approach is synthetic. Try it with the hold off. Does the responsive order still differ from the fixed wait?');
    }
    for(const row of data.earlier){
      let text=row.era+' · '+row.samples+' samples. ';
      if(row.second==null)text+='No range flag appeared.';
      else{
        text+='First range flag at '+row.second+' s and '+row.distance+' m, about '+row.angle+'° from the estimated march direction.';
        if(row.target)text+=' The infantry received an attack order then.';
        if(row.motion!=null)text+=' The line centre moved '+row.motion+' m by the first recorded drop in numbers.';
      }
      note(text);
      if(row.target&&row.track?.length>=5){
        const t=row.track[4];
        note('After 2 s the centre had moved '+t.moved+' m. '+(t.stable===false?
          'It fails the 0.75 m test at that sample. This is one reason to try leaving the infantry on guard.':''));
        const chart=document.createElement('div');
        chart.className='motion';
        chart.setAttribute('role','img');
        chart.setAttribute('aria-label','Movement since first range flag. '+row.track.map(v=>v.second+' s, '+v.moved+' m').join('. '));
        const max=Math.max(1,...row.track.map(v=>v.moved));
        for(const v of row.track){
          const bar=document.createElement('div'),b=document.createElement('i'),label=document.createElement('span');
          bar.title='After '+v.second+' s the line centre moved '+v.moved+' m';
          b.style.height=Math.max(3,100*v.moved/max)+'%';
          b.className=v.stable===null?'missing':v.stable?'still':'moving';
          label.textContent=Number.isInteger(v.second)?v.second+' s':'';
          bar.append(b,label);chart.append(bar);
        }
        parent.append(chart);
        note('Bars show movement since the first range flag. Rust marks a failed check against the preceding two seconds. The log cannot establish what caused the movement.');
      }
    }
    if(data.earlier.length)note('Each earlier run had one active line. A headcount change cannot identify a shot. The times assume a half second per sample.');
    $('identity').textContent='Series '+data.id+' · '+data.inputs+' local pack indexes checked · one script in each alternative.';
  }
  let version=0;
  function report(title,body,warn){
    const a=document.createElement('strong'),p=document.createElement('p');
    a.textContent=title;p.textContent=body;
    $('record').className=warn?'warn':'';
    $('record').replaceChildren(a,p);
  }
  $('clear').onclick=()=>{version++;$('log').value='';$('record').replaceChildren();};
  $('log').onchange=async()=>{
    const i=++version,f=$('log').files[0];
    $('record').replaceChildren();
    if(!f)return;
    try{
      if(f.size>T.cap)throw Error('File exceeds 512 KiB.');
      const text=await f.text();
      if(i!==version)return;
      const r=T.inspect(text,data.id);
      const rows=r.result.grants.map((g,j)=>unit(j)+' '+(held(g)?'held':interval(g.tick)+' · '+g.reason+' · '+g.status));
      const later=r.end?'End marker '+r.end.reason+' with '+r.end.failed+' failed cleanup calls.':'No end marker.';
      report(names[r.result.mode]+(r.mode===r.result.mode?'':P.codes.indexOf(r.mode)>=6?' with warning':' with hold')+' · '+r.samples.length+' matching samples'+(r.settled?'':' · incomplete'),
        rows.join(' / ')+'. Times count from deployment at a nominal half second per callback. '+later+' No shot evidence.',!r.settled);
    }catch(err){
      if(i===version)report('Could not verify this record',err.message,true);
    }
  };
  reference();restore('approach');
})();
