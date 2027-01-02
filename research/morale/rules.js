'use strict';
// Shared by the offline notebook and the tests. No time or game inputs.
const moraleRules=(()=>{
  const training=['mob','rabble','poorly_trained','trained','well_trained','elite'];
  const states=['Impetuous','Eager','Confident','Steady','Shaken','Wavering','Broken'];
  function requireValue(ok){if(!ok)throw new RangeError('Outside the comparison domain');}
  function integer(n,min,max){requireValue(Number.isInteger(n)&&n>=min&&n<=max);}
  function oneStep(table,previous,score,{holding=false,impetuous=false,canBreak=true}={}){
    integer(score,-10000,10000);
    const i=table.states.findIndex(r=>r.name===previous);
    requireValue(i>=0&&[holding,impetuous,canBreak].every(b=>typeof b==='boolean'));
    const {lower,upper}=table.states[i];
    const stay=reason=>({next:previous,reason});
    if(holding&&['Wavering','Broken'].includes(previous))return stay('counter');
    if(upper!==null&&score>upper){
      if(table.land&&previous==='Eager'&&!impetuous)return stay('eligibility');
      return {next:table.states[i-1].name,reason:'above'};
    }
    if(score<lower){
      if(table.land&&previous==='Wavering'&&!canBreak)return stay('breakCheck');
      return {next:table.states[i+1]?.name??null,reason:'below'};
    }
    return stay(upper===score||lower===score?'equal':'inside');
  }
  function timers(table,experience){
    integer(experience,0,9);
    return {waver:table.waver+5*experience,broken:Math.max(0,table.broken-20*experience)};
  }
  function rally(size,alive,episode){
    integer(size,1,10000);integer(alive,0,10000);integer(episode,1,3);
    if(episode===3)return {floor:null,possible:false};
    const floor=Math.trunc(size/(episode===1?4:2));
    return {floor,possible:alive>=floor};
  }
  function command(table,loss,disciplined){
    requireValue(['none','recent','dead','fled'].includes(loss)&&typeof disciplined==='boolean');
    if(loss==='none')return 0;
    const key=table.land&&loss==='recent'&&disciplined?'dead':loss;
    return table.leader[key];
  }
  // In a local right/forward frame, project the contact point against the
  // two diagonals. Aspect ratio is illustrative. A square takes the early exit.
  function sector(x,y,width,depth,square){
    requireValue([x,y,width,depth].every(n=>Number.isFinite(n)&&Math.abs(n)<1e6));
    requireValue(width>0&&depth>0&&typeof square==='boolean');
    if(square||x*x+y*y<4)return 'front';
    const u=width*y+depth*x,v=width*y-depth*x;
    return u>=0&&v>=0?'front':u<=0&&v<=0?'rear':'flank';
  }
  // One foot unit and one contact only. Aggregate flank/rear terms can
  // accompany the separate per-new-contact term. Other morale terms omitted.
  function contact(table,{grade,mounted,square,side,fresh,double}){
    const id=training.indexOf(grade);
    requireValue(table.land&&['front','flank','rear'].includes(side)&&id>=0);
    requireValue([mounted,square,fresh,double].every(b=>typeof b==='boolean'));
    const direction=square?'front':side;
    const base=table.direction[direction];
    const arrival=fresh?(double?2:1)*base:0;
    const ongoing=direction==='front'?0:base;
    // Square does not suppress the separate low-training arrival term.
    const impact=mounted&&fresh?[-4,-4,-2,0,0,0][id]:0;
    const inMelee=mounted&&!fresh&&!square;
    const horse=inMelee&&id<4?Math.trunc(table.horse/[1,1,2,4][id])||0:0;
    return {direction,arrival,ongoing,impact,horse,total:arrival+ongoing+impact+horse};
  }
  function gunnery(table,working,nominal){
    requireValue(!table.land);
    integer(nominal,1,1000);integer(working,0,nominal);
    // At exactly 60% the x87 quotient may be rounded differently from
    // the stored binary64 constant. Keep both possibilities on display.
    if(working*4<=nominal)return [table.guns[1]];
    const side=working*5-nominal*3;
    return side<0?[table.guns[0]]:side>0?[0]:[table.guns[0],0];
  }
  // Baseline follows the .NET Framework observer's TimeSpan.TotalSeconds.
  // At exactly six seconds, subtracting two rounded clock values can land
  // just below six. The proposed window compares the elapsed ticks instead.
  const frameworkSeconds=ms=>ms*10000*1e-7;
  function gateTrace(readings,windowMs=null){
    if(windowMs!==null)integer(windowMs,1,6000);
    let pending=null,last=null,count=0,accepted=null,previous=-1,observed=null;
    const result=[];
    for(const {ms,name,kind='read'} of readings){
      integer(ms,0,86400000);
      requireValue(ms>=previous&&['read','skip','outside','reset'].includes(kind));
      requireValue(name===null||kind==='read'&&states.includes(name));
      previous=ms;
      let reason,age=null;
      if(kind==='reset'){
        pending=last=observed=accepted=null;count=0;
        reason='reset';
      }else if(kind==='skip')reason='skip';
      else if(name===null){
        pending=null;count=0;
        reason=kind==='outside'?'outside':'unclear';
      }else if(windowMs!==null&&observed===ms)reason='duplicate';
      else{
        if(pending===name)age=ms-observed;
        const expired=windowMs!==null&&age!==null&&age>windowMs;
        observed=ms;
        count=age===null||expired?1:count+1;
        pending=name;
        if(expired)reason='stale';
        else if(count<2)reason='first';
        else if(name===last)reason='repeat';
        else if(accepted!==null&&ms-accepted<6000)reason='cooldown';
        else if(windowMs===null&&accepted!==null&&frameworkSeconds(ms)-frameworkSeconds(accepted)<6)
          reason='rounded';
        else{reason='call';last=name;accepted=ms;}
      }
      result.push({ms,name,kind,reason,age,count,pending,last,accepted});
    }
    return result;
  }
  function gates(readings){
    return gateTrace(readings).filter(r=>r.reason==='call').map(({ms,name})=>({ms,name}));
  }
  return {training,states,oneStep,timers,rally,command,sector,contact,gunnery,gates,gateTrace};
})();
if(typeof module!=='undefined')module.exports=moraleRules;
