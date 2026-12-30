'use strict';
// A second check of the gunports. Hold the direction and the reference
// length fixed. Change the starting height and the clearance radius separately.
const assert=require('node:assert/strict');
const {direction,contact,display,reference}=require('./geometry.cjs');
const {read}=require('./cannon.cjs');
const H=[-6,-4,-2,0,2,4,6],B=[-8,-6,-4,-2,0,2,4,6,8];
const length=2.55,author=.6,wide=[.14,.14,.16,.18],low=.4,high=1,eps=1e-10;
const level=H.indexOf(0)*B.length+B.indexOf(0);

// For all possible heights y, trace g+[0,y,0]+t*d, 0<=t<=limit.
// In coordinates (t, y, lateral distance) a line hits the face if the
// section at lateral distance zero contains that height inside the slab.
// Clip both edges of a segment or all three edges of a coplanar triangle.
function cut(g,d,limit,face){
  assert(Math.abs(d[0])>.5&&Number.isFinite(limit)&&limit>0);
  const v=face.map(([x,y,z])=>{
    const t=(x-g.x)/d[0];
    return [t,y-g.y-t*d[1],z-g.z-t*d[2]];
  });
  if(v.every(p=>p[2]>eps)||v.every(p=>p[2]<-eps))return null;
  const section=[];
  for(let i=0;i<3;i++){
    const a=v[i],b=v[(i+1)%3];
    if(Math.abs(a[2])<=eps)section.push(a);
    if(a[2]<-eps&&b[2]>eps||a[2]>eps&&b[2]<-eps){
      const k=a[2]/(a[2]-b[2]);
      section.push([a[0]+k*(b[0]-a[0]),a[1]+k*(b[1]-a[1])]);
    }
  }
  const heights=[];
  for(let i=0;i<section.length;i++){
    const a=section[i],b=section[(i+1)%section.length];
    if(a[0]>=-eps&&a[0]<=limit+eps)heights.push(a[1]);
    for(const t of [0,limit]){
      if((a[0]-t)*(b[0]-t)>=0)continue;
      heights.push(a[1]+(t-a[0])*(b[1]-a[1])/(b[0]-a[0]));
    }
  }
  return heights.length?[Math.min(...heights),Math.max(...heights)]:null;
}
function blocked(g,d,near,limit=length){
  const bands=[];
  for(const face of near){
    const pair=cut(g,d,limit,face);
    if(pair&&pair[0]<=high&&pair[1]>=low)bands.push([Math.max(pair[0],low),Math.min(pair[1],high)]);
  }
  bands.sort((a,b)=>a[0]-b[0]);
  const result=[];
  for(const [a,b] of bands){
    const last=result.at(-1);
    if(last&&a<=last[1]+eps)last[1]=Math.max(last[1],b);
    else result.push([a,b]);
  }
  return result;
}
const contains=(bands,h)=>bands.some(([a,b])=>h>=a-eps&&h<=b+eps);
function classify(g,d,h,r,R,near,bands){
  assert(r>0&&r<R&&R<=.18&&h>=low&&h<=high);
  const p=[g.x,g.y+h,g.z],q=p.map((v,i)=>v+length*d[i]);
  let state=0;
  for(const tri of near){
    if(!contact(p,q,R,tri))continue;
    state=Math.max(1,state);
    if(!contact(p,q,r,tri))continue;
    state=2;
    if(contact(p,q,0,tri)){state=3;break;}
  }
  assert.equal(state===3,contains(bands,h),'Independent centre-line tests disagree at station '+g.id);
  return state;
}
function index(faces){
  const box=new Float64Array(faces.length*6);
  for(let i=0;i<faces.length;i++){
    const [a,b,c]=faces[i];
    for(let j=0;j<3;j++){
      box[6*i+j]=Math.min(a[j],b[j],c[j]);
      box[6*i+j+3]=Math.max(a[j],b[j],c[j]);
    }
  }
  const z=length*Math.sin(8*Math.PI/180)+.19,y=length*Math.sin(6*Math.PI/180)+.19;
  return g=>{
    const min=g.x-(g.x<0?length:0)-.19,max=g.x+(g.x>0?length:0)+.19;
    const near=[];
    for(let k=0;k<box.length;k+=6){
      if(box[k]>max||box[k+3]<min||box[k+1]>g.y+high+y||box[k+4]<g.y+low-y||
        box[k+2]>g.z+z||box[k+5]<g.z-z)continue;
      near.push(faces[k/6]);
    }
    return near;
  };
}
function counts(positions,which,filter=()=>true){
  const n=[0,0,0,0];
  for(const row of positions){
    const grid=row.grids[which];
    for(let i=0;i<grid.length;i++)if(filter(row,i))n[grid[i]]++;
  }
  return n;
}
// Continuous heights along one sampled direction. Limit to one contiguous
// range. A thin interval strictly between the three chosen heights counts.
function status(bands,lower,upper){
  assert(upper>lower&&lower>=low&&upper<=high);
  if(bands.some(([a,b])=>a<=lower&&b>=upper))return '2';
  return bands.some(([a,b])=>a<=upper&&b>=lower)?'1':'0';
}
// For an arbitrary direction, a line starting anywhere in the height band
// lies inside a capsule centred on its midpoint. The cell bound in fittings
// adds the maximum angular displacement. Only a miss proves clearance.
// A capsule contact alone might be to the side of every centre line.
function coverage(faces,guns,positions,lower,upper,opts={}){
  const middle=(upper+lower)/2,radius=(upper-lower)/2;
  assert(radius>0);
  const moved=guns.map(g=>({...g,y:g.y+middle-.60})); // boundAngles adds 0.60
  const result=require('./fittings.cjs').boundAngles(faces,moved,
    {length,radii:Array(4).fill(radius+1e-8)},{...opts,slack:0});
  const candidates=new Set([...result.unresolved,...result.hits.map(v=>v.id)]);
  const seen=positions.filter(p=>/[12]/.test(p.band)).map(p=>p.id);
  assert.equal(result.clear+candidates.size,guns.length);
  for(const id of seen)assert(candidates.has(id),'Band bound contradicted by a sampled intersection');
  const open=[...candidates].filter(id=>!seen.includes(id));
  return {cells:result.cells,depth:result.deepest,clear:result.clear,seen,open};
}
function measure(key,stamp,faces,guns,rig,previous){
  const select=index(faces);
  const positions=[];
  if(previous){
    assert.equal(length,previous.length);
    assert.deepEqual(previous.radii.slice(1),wide.slice(1));
  }
  for(const g of guns){
    const {id,deck,weight}=g,side=Math.sign(g.x),r=rig.profiles[weight];
    const heights=[author,rig.tag.height,r.height],R=wide[deck];
    assert(side&&g.ty===g.y&&g.tz===g.z&&(g.tx-g.x)*side>0);
    const near=select(g);
    assert(near.length);
    const old=previous?.stations.find(s=>(side>0?s.id:s.mirror)===id);
    const baseline=previous&&(side>0?old.plus:old.minus);
    const grids=['','',''],windows=[];
    let band='';
    for(const heel of H)for(const bearing of B){
      const d=direction(side,heel,bearing);
      const bands=blocked(g,d,near);
      band+=status(bands,author,rig.tag.height);
      // Keep one-dimensional intervals only. Rounding is for the screen
      // ruler. The state calculation always uses the unrounded intervals.
      windows.push(bands.flat().map(v=>Math.round(v*100000)));
      for(const [i,h] of heights.entries()){
        const state=classify(g,d,h,r.radius,R,near,bands);
        grids[i]+=state;
        if(i===0&&previous){
          const a=previous.angles,k=a.indexOf(heel)*a.length+a.indexOf(bearing);
          assert.equal(state===3?2:Math.min(1,state),Number(baseline[k]),'Changed reference at '+id);
        }
      }
    }
    positions.push({id,deck,side,weight,grids,windows,band});
  }
  const all=[0,1,2].map(i=>counts(positions,i));
  const straight=[0,1,2].map(i=>counts(positions,i,(_,k)=>k===level));
  const span=coverage(faces,guns,positions,author,rig.tag.height);
  return {key,stamp:stamp.slice(0,12),positions,all,straight,span};
}
function start(data,base){
  const {rig,bindings,controls}=read(data);
  function mounts(guns,records,key){
    const rows=records.filter(v=>v.row[0]===key);
    assert.equal(rows.length,1);
    const row=rows[0].row;
    assert.equal(guns.length,70);assert.equal(new Set(guns.map(v=>v.id)).size,70);
    return guns.map(g=>{
      const gun=row[7+g.deck],weight=bindings.get(gun);
      assert(weight&&rig.profiles[weight],'Unconfirmed model for '+gun);
      return {...g,weight};
    }).sort((a,b)=>Math.sign(b.x)-Math.sign(a.x)||a.deck-b.deck||a.z-b.z);
  }
  const study={rig,length,wide,author,low,high,heels:H,bearings:B,level,hulls:[]};
  const third=mounts(data.source.models.get('2deck74'),data.source.naval,'3rd_rate');
  for(const {key,bytes,stamp} of controls){
    study.hulls.push(measure(key,stamp,reference(bytes),third,rig));
  }
  const guns=base&&mounts(base.ports,base.records,'gnw_nordstjernan');
  function observe(key,faces,previous,digest){
    assert(guns&&previous&&!study.hulls.some(h=>h.key===key));
    study.hulls.push(measure(key,digest,faces,guns,rig,previous));
  }
  function current(geometry){
    observe('current',display(base.mesh),geometry,base.digest);
  }
  return {study,observe,current};
}
module.exports={cut,blocked,contains,classify,index,counts,status,coverage,start};
