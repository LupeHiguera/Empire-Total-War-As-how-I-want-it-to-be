'use strict';
(()=>{
  const data=JSON.parse(document.getElementById('data').textContent);
  const {time,signed,score,read,grid}=Release;
  const $=id=>document.getElementById(id);
  const write=(id,txt)=>$(id).textContent=txt;
  const seconds=t=>time(t)+' s';
  const rank=['I','II','III'];
  const exercises={
    surprise:['Sudden turn','Veterans at full morale. The horses turn at 3.0 s and reach the line at 4.0 s. Try moving the deadline by just a tenth.'],
    cancel:['Order revoked','Same turn at 3.0 s. Morale falls from 100 to 80 before this exercise. The later signal can leave the last man aiming when the horses move.'],
    file:['Clear a lane','Trained ranks facing foot soldiers. Everyone has loaded. Watch the sixth file as the second rank kneels and the rear musket gets a clear lane.'],
    charge:['Closing cavalry','Riders close from the start. The line has 3.4 s before bracing. Offset files give rear ranks a lane without kneeling.'],
    lane:['Straight files','Riders close from the start. Straight files mean the rear ranks must wait for men in front to kneel. No special permission is available.'],
    reload:['Eight reloading','Eight other men are still loading against foot soldiers. Acting early can leave several men behind. Check how many muskets fire in one cycle.']
  };
  const names=['Wait for all','Ready ranks','Pause rank II','One late shot'];
  const labels=['A','B','C','D'];
  const node=(tag,txt,cls)=>{
    const el=document.createElement(tag);
    if(txt!==undefined)el.textContent=txt;
    if(cls)el.className=cls;
    return el;
  };
  let key,scene,field,view,max,clock,focusCell,timer;
  const cards=names.map((name,index)=>{
    const panel=node('article'),heading=node('h3');
    heading.append(node('span',labels[index]),name);
    const count=node('b'),late=node('em'),counter=node('div',undefined,'counter');
    counter.append(count,' / 36 in time',late);
    const rows=node('div',undefined,'ranks'),cells=[],totals=[];
    for(const [r,title] of rank.entries()){
      const line=node('div',undefined,'rank'),sum=node('b');
      line.append(node('span',title));
      for(let col=0;col<12;col++){
        const dot=node('i');
        line.append(dot);cells.push(dot);
      }
      line.append(sum);totals.push(sum);
      rows.append(line);
    }
    const waves=node('div',undefined,'waves');
    panel.append(heading,counter,rows,waves);$('panels').append(panel);
    return {count,late,cells,totals,waves,rows};
  });
  function frame(t){
    clock=t;
    $('tick').value=t;
    write('now',seconds(t));
    $('tick').setAttribute('aria-valuetext',seconds(t));
    view.panels.forEach((p,j)=>{
      const {count,late,cells,totals,waves,rows}=cards[j];
      const scored=score(p.fired,Math.min(t+1,view.cut),scene.id);
      count.textContent=scored.total;
      const expired=p.fired.filter(x=>x!==null&&x>=view.cut&&x<=t).length;
      late.textContent=expired?expired+' late':'';
      totals.forEach((n,i)=>n.textContent=scored.byRank[i]);
      rows.setAttribute('aria-label','Shots by rank '+scored.byRank.join(', '));
      waves.replaceChildren(...scored.waves.map(([at,n])=>node('span',n+' at '+seconds(at))));
      if(!scored.waves.length)waves.append('No shots before this point');
      cells.forEach((cell,i)=>{
        const shot=p.fired[i],low=view.line.low[j][i];
        const sel=i===scene.id;
        let cls='',title='Unfired';
        if(shot!==null&&shot<=t){
          title='Fired at '+seconds(shot);
          if(shot>=view.cut){cls='late';title+=' outside the deadline';}
          else if(t===shot)cls='flash';
          else if(low!==null&&low<=t){cls='hit down';title+=', knelt at '+seconds(low);}
          else cls='hit';
        }else if(sel&&t<view.at){cls='walk';title='Moving into position';}
        else if(t<scene.loads[i]){cls='loading';title='Loading';}
        cell.className=(sel?'picked ':'')+cls;
        cell.title='Rank '+rank[Math.floor(i/12)]+', file '+(i%12+1)+' · '+title;
      });
    });
  }
  function stop(){
    clearInterval(timer);
    timer=null;
    write('play','Play');
  }
  function play(){
    if(timer){stop();return;}
    if(clock===max)frame(0);
    write('play','Pause');
    timer=setInterval(()=>{
      frame(Math.min(max,clock+1));
      if(clock===max)stop();
    },100);
  }
  function explain(){
    const {at,panels:[a,b,c,d],line,cut}=view;
    const heading=node('b');
    let why;
    if(line.cancel!==null){
      heading.textContent='Permission revoked. ';
      why='Rank II gets the signal at '+seconds(line.permit)+'. The horses move at '+seconds(line.cancel)+
        '. D cancels the extra shot, even if aim finishes on that tick.';
    }else if(line.shot!==null){
      const missed=line.shot>=cut;
      heading.textContent=missed?'The straggler misses the deadline. ':'The last man finishes aiming. ';
      const n=d.fired.slice(12,24).filter(t=>t===line.permit).length;
      why='D sends '+n+' men in rank II at '+seconds(line.permit)+' and one at '+seconds(line.shot)+
        '. C makes the whole rank wait until '+seconds(c.picked)+'.';
      if(missed)why+=' Only discharges before '+seconds(cut)+' count.';
      else if(d.byRank[2]>b.byRank[2])why+=' His kneel clears one more rear musket than B.';
    }else if(key==='reload'&&a.total>b.total){
      heading.textContent='Waiting pays here. ';
      why='Holding until '+seconds(at)+' gives the loaders time. A fires '+(a.total-b.total)+
        ' more shots than B. The special rank II permission cannot solve a first rank reload.';
    }else if(scene.id<12){
      heading.textContent='The late man is in rank I. ';
      why='The individual release only applies in rank II. A waits for every arrival. B, C and D can start as soon as their orders and lanes allow.';
    }else{
      heading.textContent='No individual permission. ';
      why='A man must have reached his file, loaded and nearly finished aiming when rank II fires. He must also be blocking a ready rear man.';
    }
    $('explain').replaceChildren(heading,why);
    const difference=d.total-c.total;
    write('summary','Full cycle · D '+(difference===0?'matches C':'fires '+Math.abs(difference)+(difference>0?' more':' fewer')+
      (Math.abs(difference)===1?' shot':' shots')+' than C')+' · '+d.total+' of 36 in time');
  }
  function paint(){
    const ref=Number($('reference').value);
    const tiles=[];
    for(const [e,row] of field.entries())for(const [at,v] of row.entries()){
      const n=v[ref],tile=node('span',undefined,n<0?'loss':n?'gain':'even');
      tile.title='Arrival '+seconds(at)+(scene.impact===null?'':', '+seconds(e)+' lost')+' · '+signed(n)+' shots';
      tile.dataset.at=at;tile.dataset.early=e;
      tiles.push(tile);
    }
    $('field').replaceChildren(...tiles);
    $('field').classList.toggle('single',field.length===1);
    $('yaxis').replaceChildren(...(field.length===1?['All']:['0 s','0.5 s','1.0 s']).map(s=>node('span',s)));
    const cells=field.flat().map(row=>row[ref]);
    const gain=cells.filter(n=>n>0).length,loss=cells.filter(n=>n<0).length;
    write('mapNote','D gains over '+labels[ref]+' in '+gain+' of '+cells.length+' settings, loses in '+loss+
      ' and ties in '+(cells.length-loss-gain)+'. '+(field.length>1?'Read down for less time before bracing.':'This target stays put.'));
    mark();
  }
  function mark(){
    if(focusCell)focusCell.classList.remove('mark');
    focusCell=$('field').children[view.early*81+view.at];
    focusCell.classList.add('mark');
    const ref=Number($('reference').value),delta=field[view.early][view.at][ref];
    write('delta','D versus '+labels[ref]+' at '+seconds(view.at)+' · '+signed(delta)+(Math.abs(delta)===1?' shot':' shots'));
  }
  let previous=0;
  const shifts=Array.from({length:11},(_,e)=>{
    const button=node('button');
    button.onclick=()=>{
      if(scene.impact===null)bench(e);
      else{$('early').value=e;update();}
    };
    $('shifts').append(button);
    return button;
  });
  function bench(early=previous){
    previous=early;
    const row=data[$('sample').value].turn;
    const {one,pause}=row.cuts[early];
    write('matrix','Across '+row.n.toLocaleString('en-US')+' modeled approaches with '+seconds(early)+
      ' less time, D grants '+row.permit+' permissions. '+row.single+' men finish the extra shot in the original plan. '+
      row.cancel+' permissions are canceled when the horses move.');
    const holder=$('benchRows');holder.replaceChildren();
    for(const [label,n] of [['C · Rank pause',pause],['D · One man',one]]){
      const track=node('div',undefined,'track');
      for(const [cls,value] of [['gain',n.better],['loss',n.worse]]){
        const bar=node('span',undefined,cls);
        bar.style.width=value/row.n*100+'%';track.append(bar);
      }
      holder.append(node('b',label),track,node('small',n.better+' better · '+n.worse+' worse'),node('strong',signed(n.net)+' shots'));
    }
    shifts.forEach((button,i)=>{
      const n=row.cuts[i].direct.net;
      button.replaceChildren(node('small',seconds(i)),node('b',signed(n),n<0?'minus':''));
      button.setAttribute('aria-pressed',String(i===early));
      button.setAttribute('aria-label',seconds(i)+' less, '+signed(n)+' shots against the rank pause');
    });
    const {better,worse,won,lost,most,least}=row.cuts[early].direct;
    write('direct','D beats C in '+better+' plans, loses in '+worse+' and ties in '+
      (row.n-better-worse).toLocaleString('en-US')+'. D gains '+won+' shots and gives up '+lost+
      '. Differences in a single plan range from '+signed(least)+' to '+signed(most)+' shots.');
    write('trade','Both rows compare with B. A rank pause can recover more shots if the deadline holds. '+
      'A single late shot leaves the ready men on schedule in these tests. These counts describe chosen examples only.');
  }
  function update(rebuild=false){
    stop();
    view=read(scene,Number($('arrival').value),Number($('early').value));
    write('file','Rank '+rank[Math.floor(scene.id/12)]+' · File 6 arrives');
    const mounted=scene.impact!==null;
    write('at',seconds(view.at));write('shift',mounted?seconds(view.early):'Fixed');
    $('arrival').setAttribute('aria-valuetext',seconds(view.at));
    $('early').setAttribute('aria-valuetext',seconds(view.early));
    $('early').disabled=!mounted;
    write('deadline',mounted?'Count shots before '+seconds(view.cut):'No approach · complete cycle');
    write('limit',mounted?'1.0 s':'');
    max=scene.impact??scene.cut-1;
    $('tick').max=max;
    frame(max);explain();bench(view.early);
    if(rebuild)paint();else mark();
  }
  function exercise(name){
    key=Release.keys.includes(name)?name:'surprise';
    scene=data.scenes[key];
    field=grid(scene);
    write('description',exercises[key][1]);
    for(const button of $('exercises').children)
      button.setAttribute('aria-pressed',String(button.dataset.exercise===key));
    $('arrival').value=scene.start;
    $('early').value=scene.early;
    $('reference').value=['file','cancel'].includes(key)?1:['charge','lane','reload'].includes(key)?0:2;
    $('sample').value='bank';
    update(true);
  }
  for(const name of Release.keys){
    const b=node('button',exercises[name][0]);
    b.dataset.exercise=name;
    b.onclick=()=>{
      if(location.hash==='#'+name)exercise(name);
      else location.hash=name;
    };
    $('exercises').append(b);
  }
  $('reset').onclick=()=>exercise(key);
  $('arrival').oninput=$('early').oninput=()=>update();
  $('reference').onchange=paint;
  $('sample').onchange=()=>bench();
  $('field').onclick=e=>{
    const {at,early}=e.target.dataset;
    if(at===undefined)return;
    $('arrival').value=at;$('early').value=early;update();
  };
  $('tick').oninput=()=>{stop();frame(Number($('tick').value));};
  $('play').onclick=play;
  $('next').onclick=()=>{stop();frame(Math.min(clock+1,max));};
  $('back').onclick=()=>{stop();frame(Math.max(clock-1,0));};
  $('end').onclick=()=>{stop();frame(max);};
  addEventListener('pagehide',stop);
  addEventListener('hashchange',()=>exercise(location.hash.slice(1)));
  exercise(location.hash.slice(1));
})();
