'use strict';
// Project one broadside into the same sample grid as Volley review.
// Each five-pixel square is a diagnostic light, never a simulated shot.
// The exercise uses only locally decoded mount positions and ranges.
const deckSight=((signals,study)=>{
  const W=768,H=432,radius=2;
  const modes=['fixed','single','pair'];
  const plans=['all','grape','top'];
  const presets={
    level:{heel:0,bank:0,down:0},heel:{heel:12,bank:0,down:0},
    drop:{heel:0,bank:0,down:24},tilt:{heel:0,bank:3,down:0},
    combined:{heel:10,bank:2,down:9}
  };
  const names=signals.areas.decks;
  const need=x=>{if(!x)throw RangeError('Invalid broadside camera study');};
  const whole=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
  const rad=v=>v*Math.PI/180;
  const mid=values=>(Math.max(...values)+Math.min(...values))/2;
  const spot=p=>({x:Math.round(p.x),y:Math.round(p.y)});
  function models(data){
    const tag=data.height.rig.tag;
    need(tag.height===.74&&tag.forward===1);
    const rows=[['galleon','Galleon']];
    if(data.ship)rows.unshift(['gnw_nordstjernan','Nordstjernan']);
    return rows.map(([key,name])=>{
      const row=study.calculate(data,key,'stock','grape',160);
      need(row.unresolved===0);
      const guns=row.ports.map(({id,x,y,z,weight,deck,range})=>({id,x,y,z,weight,deck,range}));
      return {key,name,tag:{height:tag.height,forward:tag.forward},guns};
    });
  }
  // The camera looks at the positive X side, Z toward the bow and Y up.
  // Place the tag rigidly on the hull. Positive heel lowers the near side.
  // A picture bank raises the bow. Positive drift moves every pixel down.
  function project(board,g,pose){
    const {tag,scale,z0,y0}=board;
    const h=rad(pose.heel),a=rad(pose.bank);
    const u=g.z-z0;
    const v=(g.y+tag.height)*Math.cos(h)-(g.x+tag.forward)*Math.sin(h)-y0;
    return {x:W/2+scale*(u*Math.cos(a)-v*Math.sin(a)),
      y:H/2+pose.down-scale*(u*Math.sin(a)+v*Math.cos(a))};
  }
  function prepare(model){
    const {guns,tag,key}=model;
    need(['gnw_nordstjernan','galleon'].includes(key)&&tag?.height===.74&&tag.forward===1);
    need(Array.isArray(guns)&&guns.length<=80&&new Set(guns.map(g=>g.id)).size===guns.length);
    need(guns.every(g=>whole(g.id,0,65535)&&[g.x,g.y,g.z].every(v=>Number.isFinite(v)&&Math.abs(v)<=100)&&
      g.x>0&&whole(g.deck,1,3)&&whole(g.weight,1,100)&&whole(g.range,1,999)));
    const z=guns.map(g=>g.z),ys=guns.map(g=>g.y+tag.height);
    const span=Math.max(...z)-Math.min(...z);
    need(span>=10);
    const board={...model,scale:(W-96)/span,z0:mid(z),y0:mid(ys)};
    const start=guns.map(g=>project(board,g,presets.level));
    const rows=names.map((name,i)=>{
      const ids=guns.map((g,j)=>j).filter(j=>guns[j].deck===i+1)
        .sort((a,b)=>start[a].x-start[b].x);
      const y=ids.map(j=>spot(start[j]).y);
      need(ids.length>=2);
      return {name,ids,low:Math.min(...y),high:Math.max(...y)};
    });
    // Two blank sample rows between bands. The half-open cuts are fixed
    // once from the extrema at rest, even for an inactive middle battery.
    const cuts=[0,1].map(i=>Math.floor((rows[i].high+rows[i+1].low+1)/2));
    const zones=rows.map((r,i)=>{
      const a=i?cuts[i-1]+1:r.low-14;
      const b=i<2?cuts[i]-1:r.high+15;
      need(r.low-radius>=a&&r.high+radius<b);
      return {x:16/W,y:a/H,w:(W-32)/W,h:(b-a)/H};
    });
    const boxes=signals.bounds(W,H,zones);
    const ids=rows[1].ids,ends=[ids[0],ids[ids.length-1]];
    const centre=ids.reduce((a,b)=>Math.abs(start[a].x-W/2)<Math.abs(start[b].x-W/2)?a:b);
    need(start[ends[1]].x-start[ends[0]].x>W/2);
    return {...board,rows,start,zones,boxes,ends,centre};
  }
  // Ideal landmarks belong to the projected geometry. No image recognition
  // is assumed here. The two-point fit removes translation and rotation only.
  function align(board,moved,mode,errors){
    if(mode==='fixed')return moved;
    const {start,ends,centre}=board;
    if(mode==='single'){
      const dx=start[centre].x-moved[centre].x,dy=start[centre].y-moved[centre].y;
      return moved.map(p=>({x:p.x+dx,y:p.y+dy}));
    }
    const line=(points,delta)=>{
      const [a,b]=ends.map((j,k)=>({x:points[j].x,y:points[j].y+delta[k]}));
      return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,angle:Math.atan2(b.y-a.y,b.x-a.x)};
    };
    const a=line(start,[0,0]),b=line(moved,errors);
    const s=Math.sin(a.angle-b.angle),c=Math.cos(a.angle-b.angle);
    return moved.map(p=>({x:a.x+c*(p.x-b.x)-s*(p.y-b.y),y:a.y+s*(p.x-b.x)+c*(p.y-b.y)}));
  }
  // A rectangular fragment of at least four pixels has three neighbouring
  // pixels. The bounded 5 by 5 pulse is far below the scanner's size cap.
  function hit(p,b){
    const span=(u,left,right)=>Math.max(0,Math.min(right,u+radius+1)-Math.max(left,u-radius));
    return span(p.x,b.left,b.right)*span(p.y,b.top,b.bottom)>=4;
  }
  function score(board,pose,plan='grape',mode='fixed',errors=[0,0]){
    need(Array.isArray(errors)&&errors.length===2&&Array.from(errors).every(v=>whole(v,-6,6)));
    need(mode==='pair'||errors.every(v=>v===0));
    need(whole(pose.heel,-16,16)&&whole(pose.bank,-4,4)&&whole(pose.down,-32,32));
    need(plans.includes(plan)&&modes.includes(mode));
    const moved=board.guns.map(g=>project(board,g,pose));
    const points=align(board,moved,mode,errors);
    const counts={total:0,right:0,wrong:0,split:0,miss:0,falseMiddle:0};
    let room=Infinity;
    const items=board.guns.map((g,j)=>{
      const p=spot(points[j]),i=g.deck-1;
      const active=plan==='all'||(plan==='top'?i===0:g.range>=160);
      const hits=[];
      if(active)board.boxes.forEach((b,n)=>{if(hit(p,b))hits.push(n);});
      const kind=!active?'idle':hits.length===0?'miss':hits.length>1?'split':hits[0]===i?'right':'wrong';
      const b=board.boxes[i];
      const clearance=Math.min(p.y-b.top,b.bottom-1-p.y)-radius;
      if(active){
        room=Math.min(room,clearance);counts.total++;counts[kind]++;
        if(i!==1&&hits.includes(1))counts.falseMiddle++;
      }
      return {g,index:j,active,hits,kind,clearance,p,initial:spot(board.start[j])};
    });
    return {items,counts,room};
  }
  // Confirm the shortcut above by sending a single isolated pulse or a
  // simultaneous group through the production detector. Full scan size,
  // warm light, two dark frames, one bright frame, then darkness again.
  let buffers;
  function detect(board,items){
    const scanner=signals.scan({width:W,height:H,zones:board.zones,mode:'decks'});
    // Reuse the two test frames as a slider moves. Every call creates a
    // fresh detector so candidate grouping cannot cross between examples.
    buffers??=[new Uint8ClampedArray(4*W*H),new Uint8ClampedArray(4*W*H)];
    const [dark,light]=buffers;
    light.fill(0);
    for(const {active,p} of items){
      if(!active)continue;
      for(let y=p.y-radius;y<=p.y+radius;y++)for(let x=p.x-radius;x<=p.x+radius;x++){
        if(x>=0&&x<W&&y>=0&&y<H){
          const k=4*(y*W+x);
          light[k]=255;light[k+1]=187;light[k+2]=43;light[k+3]=255;
        }
      }
    }
    scanner.push(0,dark);scanner.push(50,dark);scanner.push(100,light);scanner.push(150,dark);
    const result=scanner.finish();
    need(!result.gaps.length);
    return result.events.map(e=>e.area);
  }
  // Valid at the chosen heel and bank. A mark first touching a boundary
  // can still produce an event. This is the stricter full-square test.
  function allowance(board,pose,plan){
    const {items}=score(board,{...pose,down:0},plan,'fixed');
    let low=-Infinity,high=Infinity;
    for(const {active,g,p} of items){
      if(!active)continue;
      const b=board.boxes[g.deck-1];
      low=Math.max(low,b.top+radius-p.y);
      high=Math.min(high,b.bottom-1-radius-p.y);
    }
    return low<=high?[low,high]:null;
  }
  // Check every possible source, including the suppressed row. A proposal
  // for fixed boxes must keep the same labels through the whole sampled move.
  // No assumption about smoothness or unseen frames between these samples.
  function trace(board,pose,mode='fixed',errors=[0,0]){
    score(board,pose,'all',mode,errors);
    const tracks=names.map(()=>({top:H,bottom:0}));
    let lost=null;
    const gap=i=>tracks[i+1].top-tracks[i].bottom;
    for(let j=0;j<=20;j++){
      const step={heel:pose.heel*j/20,bank:pose.bank*j/20,down:pose.down*j/20};
      const points=align(board,board.guns.map(g=>project(board,g,step)),mode,errors.map(x=>x*j/20));
      points.forEach(({x,y},k)=>{
        const t=tracks[board.guns[k].deck-1],v=Math.round(y);
        need(x-radius>=16&&x+radius<W-16);
        t.top=Math.min(t.top,v-radius);t.bottom=Math.max(t.bottom,v+radius+1);
      });
      if(lost===null&&Math.min(gap(0),gap(1))<2)lost=j;
    }
    return {tracks,gaps:[gap(0),gap(1)],lost};
  }
  // Start positions are known. Perturb only the two vertical readings at
  // the end of the move. Every integer combination is a stress case, not a
  // probability. Find the smallest maximum error that changes a label.
  function sensitivity(board,pose,plan){
    const cells=[];
    let clear=0,right=0,nearest=null;
    for(let fore=-6;fore<=6;fore++)for(let aft=-6;aft<=6;aft++){
      const {counts,room}=score(board,pose,plan,'pair',[aft,fore]);
      const correct=counts.right===counts.total;
      const cell={aft,fore,kind:room>=0?'clear':correct?'partial':'lost',
        errors:counts.total-counts.right,peak:Math.max(Math.abs(aft),Math.abs(fore)),
        cost:Math.abs(aft)+Math.abs(fore)};
      if(correct)right++;
      if(room>=0)clear++;
      if(!correct&&(!nearest||cell.peak<nearest.peak||
        (cell.peak===nearest.peak&&cell.cost<nearest.cost)))nearest=cell;
      cells.push(cell);
    }
    return {cells,clear,right,nearest};
  }
  return {W,H,radius,modes,plans,presets,names,models,prepare,score,detect,allowance,trace,sensitivity};
})(typeof module==='undefined'?reviewSignals:require('../contact/signal.js'),
  typeof module==='undefined'?Study:require('./study.js'));
if(typeof module!=='undefined')module.exports=deckSight;
