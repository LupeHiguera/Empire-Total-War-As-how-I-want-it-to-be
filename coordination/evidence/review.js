'use strict';
// Shared by the generated desk and its offline tests. Imported summaries,
// precomputed deltas, filenames and footage are never used as observations.
const battleReview=(api=>{
  const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
  const object=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
  const requireValid=ok=>{if(!ok)throw Error('Invalid observation');};
  const {limit}=api;
  const duties=typeof module==='undefined'?reviewDuties:require('../../research/contact/duties.js');
  const withheld=reason=>({reason,rows:[]});
  function recording(d,manualOnly=false){
    const {result:r,marks,reviews,zones}=d;
    requireValid(d.source==='video'&&d.example===undefined&&d.mode==='ranks');
    requireValid(object(marks)&&Object.keys(marks).length<=api.markNames.ranks.length);
    api.manual('ranks',marks);
    const slot={mode:'ranks',source:'video',result:r,marks,reviews,duties:d.duties};
    if(manualOnly&&r===null){
      requireValid(Array.isArray(reviews)&&!reviews.length);
      duties.validate(slot);
      return slot;
    }
    requireValid(object(r)&&r.mode==='ranks');
    requireValid(object(r.view)&&typeof r.view.focus==='boolean'&&['warm','both'].includes(r.light));
    const v=r.view,focus=v.focus;
    const box=api.layout(v.sourceWidth,v.sourceHeight,zones,focus);
    requireValid(['x','y','w','h','width','height'].every(k=>v[k]===box[k])&&
      r.width===box.width&&r.height===box.height);
    const regions=api.bounds(box.width,box.height,box.zones);
    const {start,end,range,events,gaps,frames,peakGap}=r;
    requireValid(object(range)&&integer(range.start,0,86400000)&&
      integer(range.end,range.start+1,Math.min(86400000,range.start+limit.duration))&&
      integer(start,range.start,range.end-1)&&integer(end,start+1,range.end)&&
      integer(frames,3,Math.min(limit.frames,end-start+1))&&
      integer(peakGap,Math.ceil((end-start)/(frames-1)),end-start));
    requireValid(Array.isArray(gaps)&&gaps.length<=frames+1&&
      Array.isArray(events)&&events.length<=3*frames&&Array.isArray(reviews)&&reviews.length===events.length);
    let previous=range.start,maxGap=0;
    for(const g of gaps){
      requireValid(object(g)&&integer(g.from,previous,range.end-1)&&integer(g.to,g.from+1,range.end)&&
        ['samples','motion','boundary'].includes(g.reason)&&integer(g.missed,0,100000));
      if(g.reason==='boundary'){
        requireValid(g.from===range.start&&g.to===start||g.from===end&&g.to===range.end);
      }else{
        requireValid(g.from>=start&&g.to<=end);
        maxGap=Math.max(maxGap,g.to-g.from);
      }
      previous=g.to;
    }
    requireValid(maxGap<=peakGap&&(peakGap<=limit.maxGap||maxGap===peakGap));
    const last=[-Infinity,-Infinity,-Infinity];
    previous=start;
    for(const e of events){
      requireValid(object(e)&&integer(e.area,0,2)&&integer(e.from,start+1,end-1)&&
        integer(e.at,Math.max(previous,e.from+1),Math.min(end-1,e.from+limit.maxGap))&&
        integer(e.until,e.at+1,Math.min(end,e.at+limit.fade))&&e.at-last[e.area]>=limit.group);
      const b=regions[e.area];
      requireValid(integer(e.x,b.left,b.right-1)&&integer(e.y,b.top,b.bottom-1));
      previous=e.at;last[e.area]=e.at;
    }
    slot.focus=focus;
    duties.validate(slot);
    return slot;
  }
  // A single recording can document a pass or an obscured rank. It cannot
  // establish a comparison. Never import precomputed action cards or gaps.
  function actions(doc){
    try{
      if(doc?.schema!==1||doc.units!=='media milliseconds')return [];
      const cards=[];
      for(const id of ['a','b']){
        if(doc[id]===null)continue;
        const d=recording(doc[id],true);
        if(duties.active(d.duties))cards.push({id,mode:d.mode,sample:false,info:duties.summarize(d)});
      }
      return cards;
    }catch{return [];}
  }
  function inspect(doc,id){
    try{
      if(doc?.schema!==1||doc.units!=='media milliseconds')return withheld('Choose the JSON export from Volley review.');
      const both=[doc.a,doc.b];
      if(both.some(d=>!d))return withheld('Export A and B together after scanning both recordings.');
      if(both.some(d=>d.source!=='video'||d.example!==undefined||d.mode!=='ranks'))
        return withheld('Use real rank recordings in both slots. Practice examples and gun decks stay separate.');
      if(doc.mediaPair!=='different')return withheld('The recordings could be copies. Use two distinct clips and export again in the current viewer.');
      if(both.some(d=>!d.result))return withheld('Scan both recordings. Manual marks alone cannot identify a rank.');
      const [a,b]=both.map(recording);
      const full=[api.cycle(a),api.cycle(b)];
      if(full.some(r=>r.state==='interrupted'))
        return withheld('A full marked window has a gap, camera move or missing edge. Rescan both complete windows.');
      const pair=duties.pair(a,b);
      if(pair.state==='settings')return withheld('Match the light filter and detail setting in both scans.');
      if(pair.state!=='ready')return withheld('Mark matching starts and stops in order for both clips. Use In range or Fire order, then Contact or End cycle.');
      const problem=pair.mismatch||duties.openingProblem(a.duties,id)||duties.openingProblem(b.duties,id);
      if(problem)return withheld(problem);
      const rows=pair.rows.map((r,i)=>{
        const sides=[pair.a.rows[i],pair.b.rows[i]];
        const reason=r.reason||sides.flatMap((s,j)=>{
          const label=j?'B':'A';
          if(s.blocked)return ['Earlier candidate unresolved in '+label];
          if(s.interval===null)return ['No clear flash in '+label];
          return [];
        }).join(' / ');
        return {name:r.name,reason,counts:sides.map(s=>s.flashes.length),delta:r.delta,bounds:r.bounds,
          intervals:sides.map(s=>s.interval)};
      });
      return {reason:'',rows,setting:a.duties?.setting,start:pair.start,stop:pair.stop,duration:pair.duration,
        shortened:pair.a.shortened||pair.b.shortened};
    }catch{return withheld('These notes have invalid scan data. Export again from Volley review.');}
  }
  function choose(group,files){
    if(!group||!files||files.length!==2||files[0]===files[1])return null;
    return group.pairs.find(p=>files.includes(p.a)&&files.includes(p.b))||null;
  }
  function timing(group,files,observation,confirmed){
    if(!choose(group,files))return withheld('Match two separate saved setups before comparing rank timing.');
    if(!observation||observation.reason)return withheld(observation?.reason||'Add reviewed clips of the opening cycle.');
    const problem=duties.targetProblem(observation.setting,group.id);
    if(problem)return withheld(problem);
    if(!observation.rows.some(r=>r.delta!==null))return withheld('No rank has a clear first flash in both windows. Leave timing open.');
    if(confirmed?.runs!==true||confirmed.first!==true||confirmed.conditions!==true)
      return withheld('Check the link between the recordings, battles and opening cycles below.');
    return observation;
  }
  // Checklists describe what a person looked at, never a gameplay verdict.
  // A changed request, checklist or kit invalidates that project's old ticks.
  function restore(doc,projects){
    requireValid(doc?.kind==='svea-field-notes'&&doc.version===1&&
      Array.isArray(doc.entries)&&doc.entries.length<=32);
    const seen=new Set(),accepted=[];
    for(const item of doc.entries){
      requireValid(object(item)&&typeof item.id==='string'&&!seen.has(item.id));
      seen.add(item.id);
      const p=projects.find(t=>t.id===item.id);
      if(!p||p.revision!==item.revision)continue;
      requireValid(Array.isArray(item.checked)&&item.checked.length===p.checks.length&&
        item.checked.every(x=>typeof x==='boolean')&&typeof item.note==='string'&&item.note.length<=900);
      accepted.push({id:p.id,revision:p.revision,checked:item.checked,note:item.note});
    }
    return accepted;
  }
  return {inspect,actions,choose,timing,restore};
})(typeof module==='undefined'?reviewSignals:require('../../research/contact/signal.js'));
if(typeof module!=='undefined')module.exports=battleReview;
