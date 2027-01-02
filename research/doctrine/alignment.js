'use strict';
// One repeatable change to one soldier. The model and the recording reader
// share no clocks, observations, parameters or inferred engine state.
const Alignment=(()=>{
  const profile={crew:'trained',risk:false};
  const scenes={
    file:{...profile,target:'foot',travel:4,order:'auto',files:'kneel',loading:0,rank:2,at:25},
    charge:{...profile,target:'charge',travel:4,order:'auto',files:'offset',loading:0,rank:1,at:34},
    lane:{...profile,target:'charge',travel:4,order:'auto',files:'kneel',loading:0,rank:1,at:10},
    reload:{...profile,target:'foot',travel:4,order:'auto',files:'kneel',loading:8,rank:1,at:59},
    surprise:{crew:'veteran',risk:true,target:'turn',travel:1,order:'auto',files:'kneel',loading:0,rank:2,at:21}
  };
  const steps=81;
  const integer=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
  function parameters({target,travel,order,files,loading,rank,crew,risk}){
    if(!['trained','veteran'].includes(crew)||typeof risk!=='boolean')throw Error('Invalid command');
    if(!integer(rank,1,3)||!integer(loading,0,8)||!['offset','kneel','straight'].includes(files))
      throw Error('Invalid placement');
    const id=(rank-1)*Drill.FILES+5;
    const s=Drill.settings({target,travel,order,forming:1,training:crew,morale:crew==='trained'?80:100,
      loading,stagger:files==='offset',kneel:files==='kneel'});
    return {id,s,rule:risk?'fileRisk':'file'};
  }
  const until=(r)=>r.impact===null?r.end+1:r.impact-Drill.BRACE;
  function opening(r,id){
    // Only show events before bracing or through the final stationary tick.
    // An appointment after that point is not an observed kneel or arrival.
    const cut=until(r);
    const time=t=>t<cut?t:null;
    const low=r.crouch.map(time);
    const pause=r.frames.findIndex(f=>f.phase==='file');
    const aim=r.men.map(m=>time(m.aim));
    const load=r.men.map(m=>time(m.loaded));
    const arrival=r.men.map(m=>time(m.formed));
    const bursts=Drill.bursts(r).map(rank=>rank.map(e=>({at:e.at,count:e.ids.length})));
    return {count:r.count,early:Drill.margin(r,5)?.count??null,first:r.volleys[0]?.at??null,fired:r.fired,arrival,aim,low,load,bursts,
      lastArrival:time(Math.max(...r.men.map(m=>m.formed))),
      lastLoad:time(Math.max(...r.men.map(m=>m.loaded))),
      firstAim:time(Math.min(...r.men.map(m=>m.aim))),
      kneel:time(Math.min(...r.crouch)),selected:r.fired[id],
      before:r.fired.filter(t=>t!==null&&t<r.men[id].formed).length,
      pause:pause<0?null:pause,held:r.frames.filter(f=>f.phase==='file').length};
  }
  function sweep(input){
    const {s,id,rule}=parameters(input);
    const reference=Drill.simulate({...s,forming:0});
    const control=opening(reference,id);
    const rows=Array.from({length:steps},(_,at)=>{
      const run=rule=>opening(Drill.simulate(s,rule,{id,at}),id);
      return [control,run('formed'),run('responsive'),run(rule)];
    });
    const changes=rows.map((line,i)=>i===0||line.some((r,j)=>r.count!==rows[i-1][j].count));
    return {id,rows,cut:until(reference),impact:reference.impact,end:reference.end,
      breaks:changes.flatMap((change,i)=>change?[i]:[]),
      gains:rows.filter(line=>line[3].count>line[2].count).length,
      losses:rows.filter(line=>line[3].count<line[2].count).length};
  }

  // Read only independent, visible timing marks from Volley review. No
  // derived summaries, scans, contact counts or practice examples are used.
  const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  function read(doc){
    const reject=reason=>({reason});
    if(!record(doc)||doc.schema!==1||doc.units!=='media milliseconds')
      return reject('Choose the JSON export from Volley review.');
    const slots=[doc.a,doc.b];
    if(slots.some(s=>!record(s)||s.mode!=='ranks'||s.source!=='video'||s.example!==undefined))
      return reject('Use two rank recordings. Leave out practice examples and gun decks.');
    if(doc.mediaPair!=='different')return reject('Use two distinguishable clips and export them together.');
    const marks=[];
    for(const [i,s] of slots.entries()){
      const m=s.marks,label=i?'B':'A';
      if(!record(m)||Object.keys(m).length>reviewSignals.markNames.ranks.length)
        return reject('Invalid marks in '+label+'.');
      try{reviewSignals.manual('ranks',m);}catch{return reject('Invalid marks in '+label+'.');}
      const missing=['In range','Fire order','First flash',...(i?['Halt','Line formed']:[])].filter(k=>!Object.hasOwn(m,k));
      if(missing.length)return reject('Mark '+missing.join(' and ')+' in '+label+'.');
      const fire=m['Fire order'],flash=m['First flash'],form=m['Line formed'],aim=m['First aim'],load=m['Reload end'];
      const end=Math.min(m.Contact??Infinity,m['End cycle']??Infinity);
      if(!Number.isFinite(end))return reject('Mark Contact or End cycle in '+label+'.');
      if(m['In range']>fire||m.Halt>fire)return reject('Order fire in '+label+' once in range and halted.');
      if(!i&&form>fire)return reject('A must already be formed at the order.');
      if(form<m.Halt||form>=end||flash>=end||flash<fire||aim>flash||load<flash||
         (load!==undefined&&m.Contact!==undefined&&load>=m.Contact))
        return reject('Recheck the order of the marks in '+label+' and keep one opening cycle.');
      marks.push({fire,flash,form,aim,load,halt:m.Halt,end});
    }
    return {reason:'',marks};
  }
  function compare(notes,error,checks){
    if(!integer(error,1,250))throw Error('Invalid mark tolerance');
    if(!notes||notes.reason||!Array.isArray(checks)||checks.length!==3||!checks.every(v=>v===true))return null;
    const [a,b]=notes.marks;
    // Two independent marks permit twice the per-mark error. A difference
    // of two such intervals permits four times that error, without assuming
    // that bias cancels across cameras or battles.
    function span(start,end,n=2){
      if(start===undefined||end===undefined)return null;
      const value=end-start,lo=value-error*n,hi=value+error*n;
      return {value,lo,hi,sign:hi<0?-1:lo>0?1:0};
    }
    const own=m=>({
      aim:span(m.fire,m.aim),flash:span(m.fire,m.flash),raised:span(m.aim,m.flash),
      reload:span(m.flash,m.load),end:span(m.flash,m.end)
    });
    const left=own(a),right=own(b);
    const clean=[left,right].every(m=>m.flash.sign>0&&m.end.sign>0);
    return {left,right,clean,delay:clean?span(left.flash.value,right.flash.value,4):null,
      movement:span(b.halt,b.form),settled:span(b.fire,b.form),aim:span(b.form,b.aim),
      flash:clean?span(b.form,b.flash):null};
  }
  return {scenes,steps,parameters,sweep,opening,read,compare};
})();
