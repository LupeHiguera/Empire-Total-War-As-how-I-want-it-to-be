'use strict';
// Conditional calculations, never a live game adapter. Every count belongs
// to a hypothetical formation list, which may differ from the unit card.
function integer(value,low,high){
  if(!Number.isSafeInteger(value)||value<low||value>high)throw new RangeError('Count outside model');
  return value;
}
function branch(total,width,counts,atEnd=true){
  integer(total,1,10000);integer(width,1,total);
  if(!Array.isArray(counts)||counts.length!==3||typeof atEnd!=='boolean')throw new TypeError('Expected three group counts');
  const sum=Array.from(counts).reduce((n,c)=>n+integer(c,0,total),0);
  if(sum>total)throw new RangeError('Group count exceeds the formation');
  const half=Math.floor(width/2);
  const considered=atEnd&&total>width&&counts[1]>0&&counts[2]>0;
  return {half,considered,terminal:considered&&counts.some(c=>c<half)};
}
function volleyMinimum(total){
  integer(total,1,10000);
  // The issue path rounds a single-precision value using the live x87 mode.
  // Show both integer bounds when that mode could change the minimum.
  const threshold=Math.fround(total*Math.fround(.025));
  return [Math.max(1,Math.floor(threshold)),Math.max(1,Math.ceil(threshold))];
}
function capacity(total,frontage,extent,pitch){
  integer(total,1,10000);
  for(const n of [frontage,extent,pitch])if(!Number.isFinite(n)||n<=0||n>10000)throw new RangeError('Invalid spacing input');
  if(frontage<extent||pitch<.01)throw new RangeError('Outside rectangular example');
  const f=Math.fround;
  const net=f(f(f(frontage)+f(.001))-f(extent));
  return Math.min(total,1+Math.trunc(f(net/f(pitch))));
}
function balanced(total){
  integer(total,1,10000);
  const low=Math.ceil(total/3);
  let high=Math.floor((total-1)/2);
  while(high>=low&&total-2*high<Math.floor(high/2))high--;
  return high>=low?[low,high]:null;
}
function line({total,width,current=1,blocked=0,skirmish=false}){
  integer(total,1,10000);integer(width,1,total);
  const depth=Math.ceil(total/width);
  const counts=[0,1,2].map(row=>Math.min(width,Math.max(0,total-row*width)));
  integer(current,1,Math.min(depth,3));integer(blocked,0,Math.min(depth,3));
  if(typeof skirmish!=='boolean')throw new TypeError('Expected a boolean flag');
  const window=skirmish?total:width;
  return {total,width,depth,counts,current,blocked,skirmish,window,
    beyond:Math.max(0,total-3*width),turnWait:blocked!==0,groupWait:current===blocked,
    candidates:window-Number(blocked!==0&&(skirmish||blocked===1)),
    minimum:volleyMinimum(total),balanced:balanced(total),...branch(total,width,counts)};
}
if(typeof module==='object'&&module.exports)module.exports={line,branch,volleyMinimum,balanced,capacity};

if(typeof document!=='undefined'){
  const byId=id=>document.getElementById(id);
  const text=(id,value)=>{byId(id).textContent=value;};
  const strength=byId('strength'),width=byId('width'),current=byId('current'),blocked=byId('blocked'),flag=byId('skirmish');
  const canvas=byId('line'),ctx=canvas.getContext('2d');
  function draw(state){
    const w=canvas.clientWidth,h=canvas.clientHeight,scale=Math.min(3,window.devicePixelRatio||1);
    canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
    ctx.scale(scale,scale);ctx.textBaseline='middle';
    const left=26,right=w-40,span=right-left;
    for(let i=0;i<3;i++){
      const y=27+46*i,count=state.counts[i],selected=state.current===i+1;
      ctx.font='bold 13px system-ui';
      ctx.fillStyle=selected?'#ffdd8d':'#c1d1d3';
      ctx.fillText(['I','II','III'][i],0,y);
      ctx.textAlign='right';ctx.fillText(count||'—',w-1,y);ctx.textAlign='left';
      ctx.fillStyle='#284458';ctx.fillRect(left,y-12,span,24);
      const eligible=state.skirmish||i===0;
      ctx.fillStyle=eligible?'#96d7c0':'#7597ad';
      const cell=span/state.width;
      if(cell<2)ctx.fillRect(left,y-11,count*cell,22);
      else for(let j=0;j<count;j++)ctx.fillRect(left+j*cell,y-11,cell-Math.min(1.8,cell*.25),22);
      if(selected){
        ctx.fillStyle='#ffdd8d';
        ctx.fillRect(left,y+14,span,2);
      }
      if(state.blocked===i+1){
        ctx.fillStyle='#ff8861';
        ctx.beginPath();ctx.arc(left+Math.max(5,(count-.5)*cell),y,5,0,Math.PI*2);ctx.fill();
      }
    }
    if(state.considered){
      const center=left+(state.half/state.width)*span;
      ctx.strokeStyle='#f6e1aa';ctx.beginPath();ctx.moveTo(center,4);ctx.lineTo(center,141);ctx.stroke();
    }
    canvas.setAttribute('aria-label','Rows '+state.counts.join(', ')+'. Volley considers up to '+state.window+
      '. Selected firing group '+state.current+'. '+(state.blocked?'Example blocker in group '+state.blocked+'.':'No blocker.'));
  }
  let last,spacingExample=null;
  function render(){
    const total=Number(strength.value);
    width.min=Math.ceil(total/3);width.max=total;
    const w=Number(width.value),depth=Math.ceil(total/w);
    for(const select of [current,blocked]){
      for(const option of select.options)option.disabled=Number(option.value)>depth;
      if(Number(select.value)>depth)select.value=select===blocked?'0':'1';
    }
    const s=line({total,width:w,current:Number(current.value),blocked:Number(blocked.value),skirmish:flag.checked});
    last=s;
    text('widthLabel',w);text('strengthLabel',total);
    text('shape',s.counts.filter(Boolean).join(' + '));
    text('band',s.balanced.join('–')+' files');
    text('answer',!s.considered?'Fewer than three groups':s.terminal?'Rank action ends':'Rank cycle can continue');
    text('explain',!s.considered?'The third group is empty, so this particular test does not end the rank action.':
      'Group III has '+s.counts[2]+' entries. The cutoff is '+s.half+', half of '+w+' rounded down. '+
      (s.terminal?'A group below that cutoff sends the action to its end state.':'Equality or more passes this check.'));
    byId('decision').classList.toggle('short',s.terminal);
    text('turnResult',s.turnWait?'Wait for the order':'No blocking order');
    text('groupResult',s.groupWait?'Wait for the order':'No blocker in this group');
    text('turnDetail',s.turnWait?'The turn checks the full list. One blocking order can hold this transition.':
      'The facing check scans the full formation for blocking orders.');
    text('groupDetail',s.groupWait?'The blocker belongs to the selected group. Its own check waits too.':
      'The group check looks only at rank '+['I','II','III'][s.current-1]+'. Other ranks do not block that particular check.');
    text('volleyResult','Up to '+s.candidates+' candidates');
    text('volleyDetail','The list covers '+s.window+' entries. '+
      (s.window>s.candidates?'The blocking order removes one. ':'')+
      'The later count check needs at least '+(s.minimum[0]===s.minimum[1]?s.minimum[0]:s.minimum.join(' or ')+' depending on rounding')+'.');
    for(const button of document.querySelectorAll('[data-files]'))
      button.setAttribute('aria-pressed',String(total===300&&w===Number(button.dataset.files)));
    for(const button of document.querySelectorAll('[data-spacing]'))
      button.setAttribute('aria-pressed',String(button.dataset.spacing===spacingExample));
    draw(s);
  }
  for(const c of [strength,width,current,blocked,flag])c.addEventListener('input',()=>{
    if(c===strength||c===width)spacingExample=null;
    render();
  });
  for(const b of document.querySelectorAll('[data-files]'))b.addEventListener('click',()=>{
    spacingExample=null;
    strength.value=300;width.min=100;width.max=300;width.value=b.dataset.files;render();
  });
  for(const b of document.querySelectorAll('[data-spacing]'))b.addEventListener('click',()=>{
    spacingExample=b.dataset.spacing;
    strength.value=300;width.min=100;width.max=300;
    width.value=capacity(300,110,.56,Number(spacingExample));
    current.value='1';blocked.value='0';flag.checked=false;render();
  });
  byId('reset').addEventListener('click',()=>{
    spacingExample=null;
    strength.value=300;width.min=100;width.max=300;width.value=120;current.value='1';blocked.value='3';flag.checked=false;render();
  });
  window.addEventListener('resize',()=>draw(last));
  render();
}
