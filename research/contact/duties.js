'use strict';
// A reviewed light, a manually timed action and a judgment of visibility
// are different observations. Never turn an action into a flash.
const reviewDuties=(api=>{
  const maxEvents=96;
  const settings={
    ranks:{unknown:'Unspecified',foot:'Open ground · infantry',halted:'Open ground · halted horse',
      charge:'Open ground · closing horse',works:'Behind works',obstacle:'Other cover'},
    decks:{unknown:'Unspecified',port:'Port battery',starboard:'Starboard battery'}
  };
  const phases={unknown:'Unspecified',first:'Opening cycle',later:'Later cycle'};
  const ratings={unknown:'Unchecked',clear:'Clear throughout',partial:'Partly hidden'};
  const types={
    ranks:{aim:'Aim',kneel:'Kneel',stand:'Stand',reload:'Reload motion',pass:'Musket passed',light:'Other light'},
    decks:{recoil:'Recoil',runout:'Run out',reload:'Reload motion',light:'Other light'}
  };
  const must=v=>{if(!v)throw Error('Invalid action or sightline');};
  const oneOf=(s,keys)=>typeof s==='string'&&Object.hasOwn(keys,s);
  const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
  const exact=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&
    Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
  const stamp=(a,b)=>a.from===b.from&&a.to===b.to&&a.start===b.start&&a.stop===b.stop;
  function blank(duration){
    return {version:1,duration,setting:'unknown',phase:'unknown',sight:null,events:[]};
  }
  function active(book){
    return !!book&&(book.setting!=='unknown'||book.phase!=='unknown'||!!book.sight||book.events.length>0);
  }
  // Look only at the controlling marks. A new aim mark need not invalidate
  // an unchanged window. Replacing the start or stop always does.
  function rescope(slot){
    const book=slot.duties;
    if(!book?.sight)return false;
    const w=api.windowFor(slot.mode,slot.marks);
    if(w.state==='ready'&&stamp(book.sight,w))return false;
    book.sight=null;
    return true;
  }
  function rate(slot,area,value){
    const w=api.windowFor(slot.mode,slot.marks);
    must(w.state==='ready'&&integer(area,0,2)&&oneOf(value,ratings));
    rescope(slot);
    const b=slot.duties??=blank(slot.duration);
    const {start,stop,from,to}=w;
    const views=b.sight?.views.slice()??['unknown','unknown','unknown'];
    views[area]=value;
    b.sight=views.every(x=>x==='unknown')?null:{start,stop,from,to,views};
  }
  function key(e){return [e.at,e.area,e.kind,e.to].join('/');}
  function validEvent(mode,e,duration){
    must(exact(e,e?.kind==='pass'?['at','area','kind','to']:['at','area','kind']));
    must(integer(e.area,0,2)&&integer(e.at,0,duration)&&oneOf(e.kind,types[mode]));
    if(e.kind==='pass')must(integer(e.to,0,2)&&Math.abs(e.to-e.area)===1);
  }
  function add(slot,event){
    must(oneOf(slot.mode,types)&&integer(slot.duration,1,86400000));
    validEvent(slot.mode,event,slot.duration);
    const b=slot.duties??=blank(slot.duration);
    if(b.events.some(e=>key(e)===key(event)))return 'duplicate';
    if(b.events.length>=maxEvents)return 'full';
    b.events.push({...event});
    b.events.sort((a,b)=>a.at-b.at||a.area-b.area);
    return 'added';
  }
  // Read the small typed record, never an exported verdict or calculation.
  function validate(slot){
    const {mode,duties:b}=slot;
    must(oneOf(mode,settings));
    if(b===undefined)return;
    must(exact(b,['version','duration','setting','phase','sight','events']));
    must(b.version===1&&integer(b.duration,1,86400000)&&oneOf(b.setting,settings[mode])&&oneOf(b.phase,phases));
    if(slot.duration!==undefined)must(b.duration===slot.duration);
    const w=api.windowFor(mode,slot.marks);
    must(Object.values(slot.marks??{}).every(t=>t<=b.duration));
    if(slot.result)must(slot.result.end<=b.duration&&(!slot.result.range||slot.result.range.end<=b.duration));
    if(b.sight!==null){
      const s=b.sight;
      must(exact(s,['from','to','start','stop','views'])&&w.state==='ready'&&stamp(w,s));
      must(Array.isArray(s.views)&&s.views.length===3&&Array.from(s.views).every(v=>oneOf(v,ratings)));
    }
    must(Array.isArray(b.events)&&b.events.length<=maxEvents);
    const seen=new Set();
    let at=0;
    for(const e of b.events){
      validEvent(mode,e,b.duration);
      must(e.at>=at&&!seen.has(key(e)));
      seen.add(key(e));at=e.at;
    }
  }
  function action(mode,e){
    const names=api.areas[mode];
    return e.kind==='pass'?'Pass to '+names[e.to]:types[mode][e.kind];
  }
  function title(mode,b){
    return settings[mode][b?.setting??'unknown']+' · '+phases[b?.phase??'unknown'];
  }
  function inWindow(w,t){return w.state==='ready'&&t>=w.from&&t<w.to;}
  // A marked reload or recoil belongs to a viewing area. The interval never
  // measures one particular weapon. Leave an ambiguous association open.
  function summarize(slot,cap=null){
    validate(slot);
    const {mode,result,duties:b}=slot;
    const full=api.windowFor(mode,slot.marks);
    const cycle=api.cycle(slot,cap);
    const w=full.state==='ready'&&cycle.rows?{...full,to:cycle.to}:full;
    const raw=b?.events??[],inside=raw.filter(e=>inWindow(w,e.at));
    const excluded=raw.filter(e=>!inWindow(w,e.at));
    const outside=excluded.length;
    const rows=api.areas[mode].map((name,i)=>{
      const r=cycle.rows?.[i],events=inside.filter(e=>e.area===i);
      const sight=b?.sight?.views[i]??'unknown';
      const first=r?.flashes[0];
      const manual=events.filter(e=>e.kind==='light');
      const earlier=!!first&&manual.some(m=>m.at<=first.at);
      let caution='';
      if(sight==='partial')caution='Partly hidden';
      else if(sight!=='clear')caution='Sightline unchecked';
      else if(cycle.state==='interrupted')caution='Scan interrupted';
      else if(!r)caution='Scan and mark a complete cycle';
      else if(!first)caution='No reviewed flash';
      else if(r.blocked||earlier)caution='Check earlier light';
      const kind=mode==='ranks'?'reload':'recoil';
      const response=events.find(e=>e.kind===kind);
      let gap=null,motionNote='';
      if(!caution&&response){
        // Use the first cue, including one before the shot. Never silently
        // skip an earlier motion to find a more appealing positive delay.
        const at=response.at;
        const blocked=result.events.some((e,j)=>e.area===i&&j>first.index&&
          slot.reviews?.[j]!=='exclude'&&e.from<at);
        if(first.at>=at)motionNote='The first motion is at or before the bright sample.';
        else if(blocked||manual.some(e=>e.at>first.at&&e.at<=at)){
          motionNote='Another light may precede the motion.';
        }else gap=[at-first.at,at-(w.from+first.interval[0])];
      }
      return {name,sight,events,earlier,caution,kind,gap,motionNote,flashes:r?.flashes??[],pending:r?.pending??0,
        edges:r?.edges??0,scanned:!!r};
    });
    return {window:w,rows,outside,excluded,label:title(mode,b),active:active(b),setting:b?.setting??'unknown',
      phase:b?.phase??'unknown',interrupted:cycle.state==='interrupted'};
  }
  function involved(a,b){return active(a.duties)||active(b.duties);}
  function context(a,b){
    if(!involved(a,b))return '';
    const x=a.duties,y=b.duties;
    if(!x||!y||[x.setting,y.setting].includes('unknown'))return 'Choose a setting for both clips.';
    if(x.setting!==y.setting)return 'Use the same setting on both sides.';
    if([x.phase,y.phase].includes('unknown'))return 'Choose a cycle for both clips.';
    if(x.phase!==y.phase)return 'Use the same cycle on both sides.';
    return '';
  }
  // The cycle must be rated on both sides before comparing it. Older
  // exports with no action record still compare reviewed samples as before.
  function pair(a,b){
    const scan=api.cyclePair(a,b);
    if(!scan.rows||!involved(a,b))return scan;
    const sides=[a,b].map(d=>summarize(d,scan.duration));
    const mismatch=context(a,b)||([a,b].some(d=>api.cycle(d).state==='interrupted')?
      'Rescan both complete windows. A full cycle has missing coverage.':'');
    const rows=scan.rows.map((row,i)=>{
      const reason=mismatch||sides.map((s,j)=>s.rows[i].caution?
        (j?'B':'A')+' · '+s.rows[i].caution:'').filter(Boolean).join(' / ');
      return reason?{...row,delta:null,bounds:null,reason}:row;
    });
    return {...scan,rows,mismatch};
  }
  // Do not apply a visibility check made inside a cycle to arbitrary
  // earlier or later events in the whole recording.
  function whole(a,b,anchor){
    const rows=api.compare(a,b,anchor);
    return involved(a,b)?rows.map(r=>({...r,delta:null,bounds:null})):rows;
  }
  function openingProblem(book,id){
    if(!active(book))return '';
    if(book.phase==='later')return 'Later cycles stay separate from the opening.';
    const setting=book.setting;
    if(['works','obstacle'].includes(setting))return 'Cover and fieldworks stay separate from open ground.';
    return targetProblem(setting,id);
  }
  function targetProblem(setting,id){
    return id&&setting&&setting!=='unknown'&&(id===1)!==(setting==='foot')?
      'The marked target differs from the chosen matchup.':'';
  }
  return {maxEvents,settings,phases,ratings,types,blank,active,involved,context,rescope,rate,
    add,validate,action,title,inWindow,summarize,pair,whole,openingProblem,targetProblem};
})(typeof module==='undefined'?reviewSignals:require('./signal.js'));
if(typeof module!=='undefined')module.exports=reviewDuties;
