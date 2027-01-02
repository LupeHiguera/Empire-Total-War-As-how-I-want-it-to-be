'use strict';
const $=id=>document.getElementById(id);
const {report,images}=JSON.parse($('data').textContent);
const {metadata:m,rows,verified}=report;
const pages=new Map(rows.map((r,i)=>[[r.pose,r.detail,r.pitch,r.angle,r.cut].join('/'),i]));
const number=v=>v.toLocaleString('en-US');
const select=(id,items)=>items.forEach(([value,title])=>$(id).add(new Option(title,String(value))));
select('pose',m.poses.map(([k,name,t])=>[k,name+' · '+(t/20).toFixed(2)+' s']));
const title=a=>a===180?'Rear · 180°':a===0?'Front · 0°':(a>0?'+':'−')+Math.abs(a)+'°';
select('angle',m.bearings.map(a=>[a,title(a)]));
select('detail',[1,2,3,4].map(k=>[k,['1 · Near','2','3','4 · Far'][k-1]]));
select('mip',m.sizes.map(s=>[s,number(s)+' px']));
const modes=['levels','blend','trial'];
const colours=[[0,0,0,0],[150,173,186,255],[94,144,166,255],[255,202,86,255],[241,136,112,255]];
const params=new URLSearchParams(location.search);
const choices=['pose','angle','detail','pitch','mip','variant'];
for(const k of choices){
 const v=params.get(k);
 if(Array.from($(k).options).some(o=>o.value===v))$(k).value=v;
 $(k).onchange=draw;
}
$('hidden').checked=params.get('hidden')==='1';
$('hidden').onchange=draw;
$('proof').textContent=number(rows.length)+' camera, pose and outfit combinations. Checked '+number(verified.rays)+' rays directly for the yellow study. At the nearest detail, doubling the grid in both directions changed the full texture count by at most '+verified.maxGap+' samples after area scaling.';
function paint(canvas,i,slot,variant,show){
 const [shape,marks,blend,trial]=images[i],pixels=m.size*m.size;
 const field=new Uint8Array(pixels),flags=new Uint8Array(pixels);
 let j=0;
 for(const c of atob(shape)){
  const n=c.charCodeAt(0),end=j+(n&63)+1;
  field.fill(n>>6,j,end);j=end;
 }
 if(j!==pixels)throw Error('Damaged outline');
 for(const source of [marks,[null,blend,trial][variant]]){
  if(!source)continue;
  const bytes=atob(source);
  for(let p=0;p<bytes.length;p+=3)flags[bytes.charCodeAt(p)+256*bytes.charCodeAt(p+1)]^=bytes.charCodeAt(p+2);
 }
 const ctx=canvas.getContext('2d'),img=ctx.createImageData(m.size,m.size);
 for(let k=0;k<pixels;k++){
  const type=field[k],key=flags[k]&(1<<slot)?(type===2?3:show?4:type):type;
  img.data.set(colours[key],k*4);
 }
 ctx.putImageData(img,0,0);
}
const bars=m.sizes.map((w,i)=>{
 const b=document.createElement('button'),pair=document.createElement('i');
 pair.append(document.createElement('span'),document.createElement('span'));
 b.append(pair,String(w));b.onclick=()=>{$('mip').value=String(w);draw();};
 $('steps').appendChild(b);return b;
});
function reading(row,j,v){
 return v&&j>=4&&j<=5?row[modes[v]][j-4]:row.levels[j];
}
const blockNames=['crossbelt','sleeves','cuffs','legs','hands','cap','head','musket','bayonet'];
function draw(){
 const [pose,angle,detail,pitch,width,variant]=choices.map((key,i)=>i?Number($(key).value):$(key).value);
 const j=m.sizes.indexOf(width),show=$('hidden').checked;
 const idx=[1,2].map(cut=>pages.get([pose,detail,pitch,angle,cut].join('/')));
 const pair=idx.map(i=>rows[i]),current=pair.map(row=>reading(row,j,variant));
 const counts=current.map(q=>q.thresholds[1]);
 for(const [k,r] of current.entries()){
  const canvas=$(k?'right':'left'),n=counts[k],total=n+r.behind;
  paint(canvas,idx[k],j,variant,show);
  $(k?'b':'a').textContent=number(n);
  canvas.setAttribute('aria-label','Coat '+(k+1)+' shows '+number(n)+' changed samples. '+number(r.behind)+' more are covered.');
  $('sub'+(k+1)).textContent=number(r.behind)+' covered · '+(total?Math.round(100*n/total)+'% exposed':'no change');
  $('bar'+(k+1)).style.width=(total?100*n/total:0)+'%';
 }
 const numbers=m.sizes.map((w,ix)=>pair.map(row=>reading(row,ix,variant).thresholds[1]));
 const ceiling=Math.max(...numbers.flat(),1);
 for(const [ix,b] of bars.entries()){
  b.setAttribute('aria-pressed',String(j===ix));
  const desc=m.sizes[ix]+' pixels. Coat 1 has '+numbers[ix][0]+', coat 2 has '+numbers[ix][1]+' exposed samples.';
  b.title=desc;b.setAttribute('aria-label',desc);
  Array.from(b.querySelectorAll('span')).forEach((s,k)=>s.style.height=(numbers[ix][k]/ceiling*100)+'%');
 }
 const [,b]=pair.map(row=>row.levels[j].thresholds[1]);
 $('edge').textContent=j===4||j===5?
  'Near the seam on coat 1, the count goes from '+pair[0].levels[j].edge[1]+' to '+current[0].edge[1]+'. Coat 2 shows '+counts[1]+' exposed across the whole figure, compared with '+b+' in the yellow study.':
  'Both tests change only the 64 and 32 pixel textures. Choose 32 px seam to see the difference.';
 const first=pair[0].levels[0].thresholds[1],second=pair[1].levels[0].thresholds[1];
 $('reading').textContent=width===16?'Same colours at 16 pixels':j===5?'One cut loses the yellow front':angle===180?'What survives from behind?':angle===0?'Which details face you?':'Look across the chest';
 const neck=current.map(q=>q.neck);
 $('advice').textContent=width===16?'The original and yellow study share this colour map. All smaller maps also match.':
  j===5?'Only one block changed on this texture. Part of the back of coat 1 can pick up yellow intended for the front of coat 2. The boundary tests reduce that spill.':
  'Inside the painted collar outline, '+number(neck[0])+' samples on coat 1 and '+number(neck[1])+' on coat 2 pass the threshold. The shape of the collar itself stays the same.';
 const blockers=blockNames.map((name,k)=>[name,current[0].by[k]+current[1].by[k]]).sort((a,b)=>b[1]-a[1]);
 const actor=blockers[0];
 const loss=actor[1]?'The '+actor[0]+' '+(['sleeves','cuffs','legs','hands'].includes(actor[0])?'cover ':'covers ')+number(actor[1])+' of the marked changes across the two figures.':'No qualifying change is covered by another piece in this pair.';
 $('loss').textContent=(j?'With the full texture, the exposed counts here are '+number(first)+' and '+number(second)+'. ':'')+loss;
}
function turn(direction){
 const i=m.bearings.indexOf(Number($('angle').value));
 $('angle').value=String(m.bearings[(i+direction+8)%8]);draw();
}
$('prev').onclick=()=>turn(-1);$('next').onclick=()=>turn(1);$('flip').onclick=()=>turn(4);
function preset(pose,angle,width){
 const values=[pose,angle,1,0,width,0];
 choices.forEach((k,i)=>$(k).value=String(values[i]));
 $('hidden').checked=false;draw();
}
$('parade').onclick=()=>preset('stand',0,1024);
$('ready').onclick=()=>preset('stand',180,1024);
$('aim').onclick=()=>preset('fire_med',0,1024);
$('small').onclick=()=>preset('stand',180,32);
draw();
