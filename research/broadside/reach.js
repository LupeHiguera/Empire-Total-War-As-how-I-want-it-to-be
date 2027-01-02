'use strict';
// Four possible places to start and end a horizontal distance measurement.
// This is a test planner. No geometry here determines Empire's actual choice.
const Reach=(()=>{
  const methods=[
    {id:'origin',name:'Origin → centre',gun:false,edge:false},
    {id:'mount',name:'Gun → centre',gun:true,edge:false},
    {id:'edge',name:'Origin → edge',gun:false,edge:true},
    {id:'both',name:'Gun → edge',gun:true,edge:true}
  ];
  const defaults={distance:160,error:1,bearing:2,radius:6};
  const rad=Math.PI/180,eps=1e-9;
  const firstPast=n=>Math.floor(n+eps)+1;
  const lastInside=n=>Math.floor(n+eps);
  // At centre distance d and bearing b, a carriage p reaches the target
  // when |d (cos b, sin b) - p| <= range + offset. The origin is inside
  // every range circle. The positive root increases with the projection q.
  function limit(p,q,offset){
    return q+Math.sqrt((p.range+offset)**2-p.norm**2+q*q);
  }
  function envelope(p,a,r,error,d){
    const norm=Math.hypot(p.x,p.z);
    if(!Number.isFinite(norm)||p.x<=0)throw Error('Expected a +X carriage');
    if(p.status==='unknown')return {...p,status:'unknown'};
    if(!Number.isFinite(p.range)||p.range<=norm)throw Error('Unsupported station or range');
    const f={...p,norm,angle:Math.atan2(p.z,p.x)};
    const minProj=p.x*Math.cos(a)-Math.abs(p.z)*Math.sin(a);
    const maxProj=Math.abs(f.angle)<=a?norm:p.x*Math.cos(a)+Math.abs(p.z)*Math.sin(a);
    const low=Math.min(p.range,limit(f,minProj,0));
    const high=Math.max(p.range+r,limit(f,maxProj,r));
    const through=lastInside(low-error),out=firstPast(high+error);
    return {...f,through,out,status:d<=through?'inside':d>=out?'beyond':'varies'};
  }
  // Count at a single common bearing. A station's allowable bearings form
  // a closed interval around its direction here (+X side, at most 16°).
  // Count both endpoints before removing ends, including tangencies.
  function sweep(ports,d,a,offset){
    if(!d)return [ports.length,ports.length];
    const events=[];
    let all=0;
    for(const p of ports){
      const range=p.range+offset;
      if(!a){all+=Number(Math.hypot(d-p.x,p.z)<=range+eps);continue;}
      const c=(d*d+p.norm**2-range*range)/(2*d*p.norm);
      if(c<=-1){all++;continue;}
      if(c>1+1e-13)continue;
      const spread=Math.acos(Math.min(1,c));
      const start=Math.max(-a,p.angle-spread),end=Math.min(a,p.angle+spread);
      if(start>end+1e-12)continue;
      events.push([start,1],[end,-1]);
    }
    if(!events.length)return [all,all];
    events.sort((l,r)=>l[0]-r[0]);
    let n=all,lo=ports.length,hi=all,last=-a;
    for(let i=0;i<events.length;){
      const at=events[i][0];
      if(at>last+1e-12)lo=Math.min(lo,n);
      let ends=0;
      while(i<events.length&&events[i][0]<=at+1e-12){
        if(events[i++][1]===1)n++;else ends++;
      }
      lo=Math.min(lo,n);hi=Math.max(hi,n);n-=ends;last=at;
    }
    if(last<a-1e-12)lo=Math.min(lo,n);
    return [lo,hi];
  }
  function counts(ports,m,a,r,near,far){
    const offset=m.edge?r:0;
    if(!m.gun){
      const count=d=>ports.filter(p=>d<=p.range+offset+eps).length;
      return [count(far),count(near)];
    }
    const upper=sweep(ports,near,a,offset);
    return near===far?upper:[sweep(ports,far,a,offset)[0],upper[1]];
  }
  function plan(ports,options=defaults){
    const {distance:d,error,bearing,radius}=options;
    for(const [v,max] of [[d,650],[error,5],[bearing,16],[radius,12]]){
      if(!Number.isInteger(v)||v<0||v>max)throw Error('Outside trial controls');
    }
    if(!Array.isArray(ports)||!ports.length||ports.length>200)throw Error('Invalid broadside');
    const a=bearing*rad,near=Math.max(0,d-error),far=d+error;
    const stations=ports.map(p=>envelope(p,a,radius,error,d));
    const known=stations.filter(p=>p.status!=='unknown');
    const unresolved=ports.length-known.length;
    const decks=[...new Set(known.map(p=>p.deck))].map(deck=>{
      const group=known.filter(p=>p.deck===deck);
      if(!group.every(p=>p.range===group[0].range))throw Error('Mixed range within one slot');
      return {deck,count:group.length,range:group[0].range,weight:group[0].weight,
        through:Math.min(...group.map(p=>p.through)),out:Math.max(...group.map(p=>p.out))};
    }).sort((l,r)=>l.range-r.range||l.deck-r.deck);
    const predictions=methods.map(m=>({
      id:m.id,name:m.name,total:counts(known,m,a,radius,near,far),
      decks:decks.map(t=>counts(known.filter(p=>p.deck===t.deck),m,a,radius,near,far))
    }));
    const result={stations,decks,predictions,unresolved,near,far,error,bearing,radius,targets:null};
    // Never advertise a ship-wide cutoff with uncertain shot assignments.
    if(unresolved)return result;
    const through=Math.min(...decks.map(t=>t.through)),out=Math.max(...decks.map(t=>t.out));
    const shortest=decks[0].range;
    const short=known.filter(p=>p.range===shortest),long=known.filter(p=>p.range>shortest);
    // First whole unit where the centre rule excludes the short battery.
    // Offer this contrast only if a gun is still in reach for every allowed
    // distance and bearing under the carriage-to-centre rule.
    const d1=firstPast(shortest+error);
    const guaranteed=sweep(short,d1+error,a,0)[0];
    const contrast=guaranteed&&d1<=650?{distance:d1,guaranteed,shortest}:null;
    let split=null;
    if(long.length){
      const from=Math.max(...short.map(p=>p.out)),to=Math.min(...long.map(p=>p.through),650);
      if(from<=to)split={from,to,inside:long.length,distance:Math.floor((from+to)/2)};
    }
    result.targets={through:through>=0?Math.min(through,650):null,out:out<=650?out:null,
      contrast,split,mixed:!!long.length};
    return result;
  }
  function shared(batteries,options=defaults){
    // Repeated flagships can share a model. Count records, never nations.
    const rows=batteries.map(v=>plan(v.ports,options).targets);
    const mixed=rows.filter(r=>r?.mixed);
    const bands=mixed.map(r=>r.split).filter(Boolean);
    let common=null;
    if(bands.length&&bands.length===mixed.length){
      const from=Math.max(...bands.map(t=>t.from)),to=Math.min(...bands.map(t=>t.to));
      if(from<=to)common={from,to};
    }
    return {mixed:mixed.length,missing:rows.filter(r=>!r).length,available:bands.length,common,
      at:n=>bands.filter(t=>t.from<=n&&n<=t.to).length};
  }
  function paired(stock,trial){
    const a=stock.targets,b=trial.targets;
    if(!a?.mixed||!b||b.mixed||stock.stations.length!==trial.stations.length||
       ['error','bearing','radius'].some(k=>stock[k]!==trial[k])||
       new Set(stock.stations.map(p=>p.range)).size!==2||
       stock.stations.some((p,i)=>{
         const t=trial.stations[i];
         return p.id!==t.id||p.deck!==t.deck||p.x!==t.x||p.z!==t.z||p.y!==t.y||
           p.gun!==t.gun||p.weight!==t.weight||p.range>t.range;
       })||!stock.stations.some((p,i)=>p.range===trial.stations[i].range))
      throw Error('Expected matching stations and one longer range');
    const through=a.through==null||b.through==null?null:Math.min(a.through,b.through);
    const out=a.out==null||b.out==null?null:Math.max(a.out,b.out);
    let split=null;
    if(a.split&&b.through!=null){
      const from=a.split.from,to=Math.min(a.split.to,b.through);
      if(from<=to)split={from,to,distance:Math.floor((from+to)/2),
        control:a.split.inside,trial:stock.stations.length};
    }
    return {through,out,split};
  }
  return {plan,defaults,shared,paired};
})();
if(typeof module!=='undefined')module.exports=Reach;
