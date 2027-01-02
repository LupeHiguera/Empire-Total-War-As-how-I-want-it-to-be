'use strict';
// Local, streaming review aid. Candidate times mean "look here". A missed
// flash, a gap, a persistent glow or a cold smoke plume never proves no fire.
const reviewSignals=(()=>{
  const limit=Object.freeze({width:768,height:432,frames:2000,duration:30000,maxGap:125,fade:205,group:275});
  const areas=Object.freeze({
    ranks:['Front','Second','Third'],
    decks:['Upper','Middle','Lower']
  });
  const markNames=Object.freeze({
    ranks:['Halt','Line formed','First aim','Contact','Reload end','In range','Fire order','First flash','End cycle'],
    decks:['Order','In range','First impact','Turn','Out of range','First flash','End cycle']
  });
  const ok=(condition,message)=>{if(!condition)throw new RangeError(message);};
  const integer=(v,lo,hi)=>Number.isSafeInteger(v)&&lo<=v&&v<=hi;
  function presets(mode){
    ok(Object.hasOwn(areas,mode),'Unknown comparison');
    return [0,1,2].map(n=>mode==='ranks'?{x:.1+.28*n,y:.25,w:.24,h:.5}:{x:.15,y:.15+n*.25,w:.7,h:.2});
  }
  function bounds(w,h,zones){
    ok(Array.isArray(zones)&&zones.length===3,'Select three areas');
    return partialBounds(w,h,zones);
  }
  function partialBounds(w,h,zones){
    ok(integer(w,96,limit.width)&&integer(h,64,limit.height),'Unsupported sample dimensions');
    ok(Array.isArray(zones)&&zones.length>=1&&zones.length<=3,'Select one to three areas');
    const boxes=[];
    let area=0;
    for(const z of zones){
      ok(z&&[z.x,z.y,z.w,z.h].every(Number.isFinite)&&z.x>=0&&z.y>=0&&
        z.x+z.w<=1.0000001&&z.y+z.h<=1.0000001,'Area must be inside the frame');
      const [left,top,right,bottom]=[z.x*w,z.y*h,(z.x+z.w)*w,(z.y+z.h)*h].map(Math.round);
      ok(right-left>=6&&bottom-top>=6,'Draw a larger area');
      ok(!boxes.some(b=>left<b.right&&right>b.left&&top<b.bottom&&bottom>b.top),'Keep the three areas separate');
      const size=(right-left)*(bottom-top);
      area+=size;boxes.push({left,top,right,bottom,size});
    }
    ok(area<w*h*.8,'Leave some room for the background');
    return boxes;
  }
  function dimensions(w,h){
    ok(integer(w,96,8192)&&integer(h,64,8192)&&w*h<=34000000,'Unsupported video dimensions');
    const scale=Math.min(limit.width/w,limit.height/h,1);
    const adapted=[Math.round(w*scale),Math.round(h*scale)];
    ok(adapted[0]>=96&&adapted[1]>=64,'Unsuitable aspect ratio');
    return adapted;
  }
  // Select a common field of view around all three areas before scaling.
  // The complete source is never copied into a full-resolution JS buffer.
  function layout(w,h,zones,focus=false){
    const [width,height]=dimensions(w,h);
    bounds(width,height,zones);
    const full={sourceWidth:w,sourceHeight:h,x:0,y:0,w,h,width,height,zones,focus};
    if(!focus||width===w&&height===h)return full;
    const x0=Math.min(...zones.map(z=>z.x)),x1=Math.max(...zones.map(z=>z.x+z.w));
    const y0=Math.min(...zones.map(z=>z.y)),y1=Math.max(...zones.map(z=>z.y+z.h));
    // Leave room to detect large changes in the surrounding background.
    const size=Math.max((x1-x0)*1.4,(y1-y0)*1.4,Math.min(limit.width/w,limit.height/h));
    if(size>=.96)return full;
    const sw=Math.ceil(w*size),sh=Math.ceil(h*size);
    const x=Math.max(0,Math.min(w-sw,Math.round((x0+x1)*w/2-sw/2)));
    const y=Math.max(0,Math.min(h-sh,Math.round((y0+y1)*h/2-sh/2)));
    const [dw,dh]=dimensions(sw,sh);
    const adjusted=zones.map(z=>({x:Math.max(0,(z.x*w-x)/sw),y:Math.max(0,(z.y*h-y)/sh),
      w:z.w*w/sw,h:z.h*h/sh}));
    // Independent rounding of back-to-back edges can merge boxes that
    // touched by less than one preview pixel. Keep the full view if so.
    try{bounds(dw,dh,adjusted);}catch{return full;}
    return {...full,x,y,w:sw,h:sh,width:dw,height:dh,zones:adjusted};
  }
  function inTime(t){return integer(t,0,86400000);}
  function scan({width:w,height:h,zones,mode,light='warm'}){
    ok(Object.hasOwn(areas,mode),'Unknown comparison');
    ok(light==='warm'||light==='both','Unknown light filter');
    const boxes=bounds(w,h,zones);
    const events=[],gaps=[],pending=[null,null,null],last=[-Infinity,-Infinity,-Infinity];
    const rejects={persistent:0,interrupted:0,edge:0,wide:0,grouped:0,drift:0};
    const length=w*h,old=new Uint8ClampedArray(length*4);
    const active=new Uint8Array(length);
    let start=null,end=null,frames=0,peakGap=0,closed=false,stable=0;
    function bright(bytes,i){
      const p=i*4;
      if(light==='both'&&bytes[p]>=228&&bytes[p+1]>=220&&bytes[p+2]>=202)return true;
      return bytes[p]>=195&&bytes[p+1]>=94&&bytes[p+2]<=190&&bytes[p]-bytes[p+2]>=60&&bytes[p]>=bytes[p+1];
    }
    function changed(bytes,i){
      const p=i*4;
      return Math.abs((bytes[p]-old[p])+2*(bytes[p+1]-old[p+1])+(bytes[p+2]-old[p+2]))>4*28;
    }
    function discard(key){
      for(let i=0;i<3;i++)if(pending[i]){rejects[key]++;pending[i]=null;}
    }
    function push(ms,bytes,missed=0){
      const edges={rising:[],faded:[]};
      ok(!closed&&frames<limit.frames,'Scan has finished or exceeded its frame limit');
      ok(inTime(ms)&&(end===null||ms>end)&&(start===null||ms-start<=limit.duration),
        'Frame timestamps must increase within a 30-second range');
      ok(bytes instanceof Uint8ClampedArray&&bytes.length===length*4,'Invalid image data');
      ok(integer(missed,0,100000),'Invalid frame count');
      if(start===null){start=end=ms;old.set(bytes);frames++;return edges;}
      frames++;
      peakGap=Math.max(peakGap,ms-end);
      let changes=0,points=0;
      for(let y=1;y<h;y+=5)for(let x=1;x<w;x+=5){
        if(changed(bytes,y*w+x))changes++;
        points++;
      }
      const issue=ms-end>limit.maxGap||missed?'samples':changes>points*.18?'motion':null;
      if(issue){
        discard('interrupted');
        gaps.push({from:end,to:ms,reason:issue,missed});
        stable=0;
        old.set(bytes);end=ms;
        return edges;
      }
      stable++;
      for(const [zone,{left,right,top,bottom,size}] of boxes.entries()){
        const prior=pending[zone];
        if(prior){
          const remaining=prior.pixels.reduce((n,p)=>n+Number(bright(bytes,p)),0);
          if(ms-prior.at>limit.fade){rejects.persistent++;pending[zone]=null;}
          else if(remaining<=prior.pixels.length*.2){
            if(prior.at-last[zone]>=limit.group){
              events.push({area:zone,from:prior.from,at:prior.at,until:ms,x:prior.x,y:prior.y});
              edges.faded.push({zone,at:prior.at,x:prior.x,y:prior.y});
              last[zone]=prior.at;
            }else rejects.grouped++;
            pending[zone]=null;
          }
        }
        if(pending[zone]||stable<2)continue;
        let count=0,neighbours=0,sx=0,sy=0,localChanges=0,brightGain=0;
        const pixels=[];
        for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
          const pos=y*w+x,idx=pos*4;
          active[pos]=0;
          if(changed(bytes,pos))localChanges++;
          const before=bright(old,pos),now=bright(bytes,pos);
          brightGain+=Number(now)-Number(before);
          if(!now||before||bytes[idx]-old[idx]<48||
            bytes[idx+1]-old[idx+1]<22||bytes[idx]-old[idx]+2*(bytes[idx+1]-old[idx+1])<148)continue;
          if((x>left&&active[pos-1])||(y>top&&active[pos-w]))neighbours++;
          active[pos]=1;
          count++;sx+=x;sy+=y;
          // Bounded even on a frame full of yellow.
          if(pixels.length<1024)pixels.push(pos);
        }
        if(count<4||neighbours<3)continue;
        if(count>size*.32||localChanges>size*.62||count>1024){rejects.wide++;continue;}
        if(brightGain<Math.max(3,count*.55)){rejects.drift++;continue;}
        // Two separated clusters can put the centroid on empty background.
        // Anchor a review crop to a changed pixel with a neighbour instead.
        let best=Infinity,centre;
        for(const pos of pixels){
          const x=pos%w,y=Math.floor(pos/w);
          if(!(x>left&&active[pos-1]||x+1<right&&active[pos+1]||
               y>top&&active[pos-w]||y+1<bottom&&active[pos+w]))continue;
          const dist=(x-sx/count)**2+(y-sy/count)**2;
          if(dist<best){best=dist;centre={x,y};}
        }
        pending[zone]={from:end,at:ms,...centre,pixels};
        edges.rising.push(zone);
      }
      end=ms;old.set(bytes);return edges;
    }
    function finish(range=null){
      ok(!closed&&frames>=3,'At least three distinct frames are required');
      if(range){
        ok(inTime(range.start)&&inTime(range.end)&&range.start<=start&&range.end>=end&&
          range.end-range.start<=limit.duration,'Invalid requested range');
        if(start-range.start>limit.maxGap)gaps.unshift({from:range.start,to:start,reason:'boundary',missed:0});
        if(range.end-end>limit.maxGap)gaps.push({from:end,to:range.end,reason:'boundary',missed:0});
      }
      closed=true;
      discard('edge');
      events.sort((a,b)=>a.at-b.at||a.area-b.area);
      return {mode,light,width:w,height:h,start,end,range,frames,peakGap,events,gaps,rejects};
    }
    return {push,finish};
  }
  // Manual timing stays available even during camera movement, or when a
  // flash is obscured. Never turn a mark into an accepted rank observation.
  function manual(mode,marks){
    ok(Object.hasOwn(markNames,mode),'Unknown observation');
    for(const [k,v] of Object.entries(marks))ok(markNames[mode].includes(k)&&inTime(v),'Invalid timing mark');
    const waits={};
    for(const [a,b] of mode==='ranks'?[['Halt','Line formed'],['Halt','First aim'],['Line formed','First aim'],
        ['In range','First aim'],['Fire order','First aim'],['First aim','Contact'],['First aim','First flash'],
        ['First flash','Contact'],['First flash','Reload end']]:
        [['Order','First flash'],['First flash','First impact'],['Order','First impact'],['In range','Out of range']]){
      if(marks[a]!=null&&marks[b]!=null)waits[a+' → '+b]=marks[b]-marks[a];
    }
    return waits;
  }
  function manualPair(a,b){
    ok(a.mode===b.mode&&a.source===b.source&&a.example===b.example,'Match the two studies and sources');
    const first=manual(a.mode,a.marks),second=manual(b.mode,b.marks);
    return Object.keys(first).filter(key=>Object.hasOwn(second,key)).map(name=>
      ({name,a:first[name],b:second[name],delta:second[name]-first[name]}));
  }
  function summarize(result,marks={},reviews=[]){
    ok(result&&Object.hasOwn(areas,result.mode)&&Array.isArray(result.events),'Missing scan');
    const waits=manual(result.mode,marks);
    ok(Array.isArray(reviews)&&reviews.length<=result.events.length&&
      reviews.every(x=>['uncertain','visible','exclude'].includes(x)),'Invalid review');
    const contact=result.mode==='ranks'?marks.Contact:marks['Out of range'];
    const selected=result.events.map((e,i)=>{
      const review=reviews[i]||'uncertain';
      const relation=contact==null?'unknown':e.at<contact?'before':e.from>=contact?'after':'overlap';
      return {...e,review,relation};
    });
    const rows=areas[result.mode].map((name,i)=>{
      const events=selected.filter(e=>e.area===i&&e.review!=='exclude');
      const first=events[0]?.at??null;
      const accepted=events.find(e=>e.review==='visible');
      const visible=accepted?.at??null,previous=accepted?.from??null;
      return {name,first,visible,previous,count:events.length,
        before:contact==null?null:events.some(e=>e.review==='visible'&&e.relation==='before')};
    });
    const at=rows.map(r=>r.visible);
    const spread=at.every(Number.isFinite)?Math.max(...at)-Math.min(...at):null;
    // With all onset times in (previous, visible], these are the smallest
    // and largest possible separations before rounding, including ties.
    const previous=rows.map(r=>r.previous);
    const bounds=spread===null?null:[Math.max(0,Math.max(...previous)-Math.min(...at)),
      Math.max(...at.map((t,i)=>t-Math.min(...previous.filter((_,j)=>i!==j))))];
    return {rows,spread,bounds,waits,events:selected};
  }
  // Compare clips from a deliberately aligned event. An offset is a
  // difference between marked pictures in the clips, never a game timer.
  function compare(a,b,anchor){
    ok(a.result.mode===b.result.mode&&a.example===b.example&&markNames[a.result.mode].includes(anchor),'Choose the same type of comparison');
    ok(a.result.light===b.result.light,'Use the same light filter');
    const summaries=[a,b].map(d=>summarize(d.result,d.marks,d.reviews));
    return areas[a.result.mode].map((label,i)=>{
      const offsets=[a,b].map((d,j)=>{
        const at=summaries[j].rows[i].visible,from=d.marks[anchor];
        if(at===null||from==null)return null;
        return at-from;
      });
      const delta=offsets.some(t=>t===null)?null:offsets[1]-offsets[0];
      const spans=summaries.map(s=>s.rows[i].visible-s.rows[i].previous);
      return {label,offsets,delta,bounds:delta===null?null:[delta-spans[1],delta+spans[0]]};
    });
  }
  // Observers can mark a cycle even when no scan has been made.
  function windowFor(mode,m={}){
    manual(mode,m);
    const land=mode==='ranks';
    const present=key=>m[key]!=null;
    const start=['In range',land?'Fire order':'Order'].filter(present).sort((a,b)=>m[b]-m[a])[0];
    const stop=(land?['Contact','End cycle']:['Turn','Out of range','End cycle'])
      .filter(present).sort((a,b)=>m[a]-m[b])[0];
    if(!start||!stop)return {state:'marks'};
    if(m[stop]<=m[start])return {state:'reversed',start,stop};
    return {state:'ready',start,stop,from:m[start],to:m[stop]};
  }
  // Keep the whole scan intact. A second view only counts reviewed onsets
  // wholly inside the marked approach or broadside. Each onset is (from, at].
  function cycle(slot,cap=null){
    const {mode,result:r,marks:m={},reviews=[]}=slot;
    if(!r)return {state:'unscanned'};
    ok(r.mode===mode&&Array.isArray(r.gaps)&&inTime(r.start)&&inTime(r.end)&&r.start<r.end,'Invalid cycle scan');
    ok(cap===null||integer(cap,1,86400000),'Invalid cycle duration');
    const events=summarize(r,m,reviews).events.map((event,index)=>({...event,index}));
    const {from,start,stop,state}=windowFor(mode,m);
    if(state!=='ready')return state==='marks'?{state}:{state,start,stop};
    const to=cap===null?m[stop]:Math.min(m[stop],from+cap);
    const partial=from<r.start||to>r.end;
    const gaps=r.gaps.filter(g=>g.from<to&&g.to>from).length;
    const rows=areas[mode].map((name,i)=>{
      const relevant=events.filter(e=>e.area===i&&e.review!=='exclude'&&e.at>=from&&e.from<to);
      const visible=relevant.filter(e=>e.review==='visible');
      const clear=visible.filter(e=>e.from>=from&&e.at<to);
      const first=clear[0];
      // A review near either edge may fall on the wrong side of the mark.
      // Earlier unresolved candidates make an earliest-time delta unreliable.
      const blocked=!!first&&relevant.some(e=>e.at<first.at&&(e.review!=='visible'||e.from<from));
      // Preserve every confirmed onset in the common interval. The first
      // one alone can hide a return from an earlier rank or gun deck.
      const flashes=clear.map(e=>({index:e.index,at:e.at,offset:e.at-from,interval:[e.from-from,e.at-from]}));
      return {name,flashes,at:first?.at??null,offset:first?first.at-from:null,
        interval:first?[first.from-from,first.at-from]:null,blocked,
        edges:visible.length-clear.length,pending:relevant.length-visible.length};
    });
    return {state:partial||gaps?'interrupted':'ready',start,stop,from,to,duration:to-from,
      shortened:to<m[stop],partial,gaps,rows};
  }
  function cyclePair(a,b){
    if(!a.result||!b.result)return {state:'unscanned'};
    if(a.mode!==b.mode||a.source!==b.source||a.example!==b.example||!['sample','video'].includes(a.source)||
       a.result.light!==b.result.light||a.focus!==b.focus)return {state:'settings'};
    const ca=cycle(a),cb=cycle(b);
    if(!ca.duration||!cb.duration||ca.start!==cb.start||ca.stop!==cb.stop)return {state:'marks'};
    const duration=Math.min(ca.duration,cb.duration);
    const left=cycle(a,duration),right=cycle(b,duration);
    const ready=left.state==='ready'&&right.state==='ready';
    const rows=left.rows.map((first,i)=>{
      const second=right.rows[i];
      const match=ready&&first.interval&&second.interval&&!first.blocked&&!second.blocked;
      return {name:first.name,offsets:[first.offset,second.offset],
        delta:match?second.offset-first.offset:null,
        bounds:match?[second.interval[0]-first.interval[1],second.interval[1]-first.interval[0]]:null};
    });
    return {state:ready?'ready':'interrupted',source:a.source,start:ca.start,stop:ca.stop,
      duration,a:left,b:right,rows};
  }
  return {limit,areas,markNames,presets,bounds,partialBounds,dimensions,layout,scan,manual,manualPair,summarize,compare,windowFor,cycle,cyclePair};
})();
if(typeof module!=='undefined')module.exports=reviewSignals;
