'use strict';
// Pure English fixtures. No recognition, frame capture or audio in this page.
const companyCalls=(()=>{
  const {states,gateTrace}=typeof module==='undefined'?moraleRules:require('./rules.js');
  const other=['Routing','Shattered','Surrendered','Running amok'];
  const tick=520,limit=1300,ages=[520,1040,1300,1560,2080];
  const policies=['Current','Label veto','Timing','Both'];
  const cases={
    gap:{label:'Lost readings',pick:3,steps:[
      [0,'Steady'],[520,'skip'],[1040,'skip'],[1560,'Steady'],[2080,'Broken'],[2600,'Broken']]},
    jitter:{label:'Uneven timing',pick:2,steps:[
      [20,'Confident'],[520,'skip'],[1140,'Confident'],[1660,'Shaken'],[2180,'Shaken']]},
    mixed:{label:'Two labels',pick:1,steps:[
      [0,'mixed'],[520,'mixed'],[1040,'Wavering'],[1560,'Wavering'],[2080,'conflict'],[2600,'unsupported']]},
    decline:{label:'Changing morale',pick:13,steps:[
      [0,'Steady'],[520,'Steady'],[1040,'Shaken'],[1560,'Shaken'],[2080,'blank'],[2600,'conflict'],
      [3120,'Confident'],[3640,'Confident'],[4160,'Wavering'],[4680,'Wavering'],[5200,'Wavering'],
      [5720,'Wavering'],[6240,'Wavering'],[6760,'Wavering']]},
    boundary:{label:'Exactly six seconds',pick:3,steps:[
      [1520,'Confident'],[2040,'Confident'],[7520,'Shaken'],[8040,'Shaken'],[8560,'Shaken']]},
    focus:{label:'Return to the game',pick:4,steps:[
      [0,'Steady'],[520,'Steady'],[1040,'outside'],[6700,'Steady'],[7220,'Steady'],
      [7740,'reset'],[8260,'Steady'],[8780,'Steady']]},
    both:{label:'Combined problems',pick:7,steps:[
      [0,'Steady'],[520,'skip'],[1040,'skip'],[1560,'Steady'],[2080,'noise'],[2600,'noise'],
      [3120,'Wavering'],[3640,'Wavering']]}
  };
  const inputs=Object.fromEntries(states.map(s=>[s,{title:s,text:s}]));
  Object.assign(inputs,{
    mixed:{title:'Steady + Routing',text:'Steady\nRouting'},
    noise:{title:'Shaken + Routing',text:'Shaken\nRouting'},
    conflict:{title:'Steady + Shaken',text:'Steady\nShaken'},
    unsupported:{title:'Routing only',text:'Routing'},
    blank:{title:'No label found',text:''},
    skip:{title:'No reading taken',kind:'skip'},
    outside:{title:'Out of focus',kind:'outside'},
    reset:{title:'Stop and rearm',kind:'reset'}
  });

  // The fixture vocabulary is bounded to known English lines. Unknown
  // content cannot supply a state. The independent veto can only remove one.
  function read(text){
    if(typeof text!=='string'||text.length>512)throw Error('Invalid fixture');
    const found=new Set();
    let veto=false;
    for(const line of text.split('\n')){
      const clean=line.toLowerCase().trim().replace(/^(?:unit\s+)?morale\s*[:\-–]?\s*/,'')
        .replace(/[.!]$/,'').trim().replace(/\s+/g,' ');
      const regular=states.find(n=>clean===n.toLowerCase());
      if(regular)found.add(regular);
      if(other.some(n=>clean===n.toLowerCase()))veto=true;
    }
    const raw=found.size===1?[...found][0]:null;
    return {raw,filtered:veto?null:raw};
  }
  function decode(ms,kind,text){
    const labels=kind==='read'?read(text):{raw:null,filtered:null};
    return {ms,kind,...labels};
  }
  function plans(events,age=limit){
    return policies.map((_,index)=>{
      const values=events.map(e=>({ms:e.ms,kind:e.kind,name:index%2?e.filtered:e.raw}));
      const rows=gateTrace(values,index<2?null:age);
      const calls=rows.filter(r=>r.reason==='call').map(({ms,name})=>({ms,name}));
      return {rows,calls};
    });
  }
  function validate(steps){
    if(!Array.isArray(steps)||steps.length<1||steps.length>24)throw Error('Choose 1 to 24 readings');
    let previous=0;
    for(const [i,row] of steps.entries()){
      if(!Array.isArray(row)||row.length!==2||typeof row[1]!=='string'||!Object.hasOwn(inputs,row[1]))
        throw Error('Choose a known reading');
      const time=row[0];
      if(!Number.isInteger(time)||time-previous<(i?1:0)||time-previous>12000)
        throw Error('Use whole milliseconds up to 12,000 between readings');
      previous=time;
    }
    return steps;
  }
  function analyze(steps,age=limit){
    if(!ages.includes(age))throw Error('Invalid pair limit');
    const events=validate(steps).map(([ms,key])=>{
      const {kind='read',text}=inputs[key];
      return decode(ms,kind,text);
    });
    return {events,variants:plans(events,age)};
  }
  function edit(steps,index,action,key,delay){
    validate(steps);
    if(!Number.isInteger(index)||index<0||index>=steps.length)throw Error('Choose a reading');
    const copy=steps.map(([ms,key],i)=>[ms-(steps[i-1]?.[0]??0),key]);
    if(action==='set')copy[index]=[delay,key];
    else if(action==='add')copy.splice(index+1,0,[tick,steps[index][1]]);
    else if(action==='remove')copy.splice(index,1);
    else throw Error('Unknown change');
    let clock=0;
    return validate(copy.map(([wait,name])=>[clock+=wait,name]));
  }
  // Plain HTML preview without a local build. Compute the comparison
  // from the requested times, independent of the full decision fixtures.
  function intervals(){
    const accepted=ages.map(age=>states.length*Math.min(6,Math.floor(age/tick)));
    const latency=[40,80].map(step=>ages.map(age=>[1,2,3].map(n=>{
      let count=0;
      for(let i=0;i<7;i++)for(let j=0;j<7;j++)
        if(n*tick+(j-i)*step<=age)count++;
      return count;
    })));
    return {accepted,latency};
  }
  return {cases,inputs,states,other,policies,tick,limit,ages,read,decode,plans,analyze,edit,intervals};
})();
if(typeof module!=='undefined')module.exports=companyCalls;
