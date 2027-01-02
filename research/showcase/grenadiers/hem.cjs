'use strict';
// Measure the whole lower torso, including any visible inset under a turned
// skirt. A texture colour or a geometric edge cannot identify a garment.
const assert=require('node:assert/strict');
const {geometry,points,reader}=require('./stockings.cjs');
const {texture,wardrobe}=require('../wardrobe.cjs');
const {fitCoat}=require('./coat.cjs');

const precision=720;
const deg=i=>(i+.5)*360/precision-180;
const zones=[[15,35],[80,100],[145,165]];
const inZone=(a,[lo,hi])=>Math.abs(a)>=lo&&Math.abs(a)<hi;
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const pct=ratio=>Math.round(ratio*1000)/10;
const range=a=>[Math.min(...a),Math.max(...a)];
function legs(bones){
  const line=name=>['Left','Right'].map(side=>bones.find(b=>b.name===side+name).o)
    .reduce((l,r)=>l.map((x,i)=>(x+r[i])/2));
  const hip=line('UpLeg'),knee=line('Leg'),drop=hip[1]-knee[1];
  assert(drop>.44&&drop<.48);
  return {hip,knee,drop};
}
function relative(part,bones,axis){
  const {hip,drop}=axis;
  // The first two coordinates are horizontal and point across and forward.
  // Depth is the fraction of the vertical distance from hips to knees.
  const vertices=points(part,bones).map(([x,y,z,u,v])=>[x-hip[0],z-hip[2],(hip[1]-y)/drop,u,v]);
  const triangles=[];
  for(let i=0;i<part.ni;i+=3){
    const t=part.indices.slice(i,i+3).map(j=>vertices[j]);
    if(t.some(p=>p[2]>0))triangles.push(t);
  }
  return triangles;
}
function direction(angle){
  const t=angle*Math.PI/180;
  return [Math.sin(t),Math.cos(t)];
}
// Cut each triangle by a radial half-plane. Its lowest point in this slice
// is an endpoint of a segment. Restrict inputs to triangles clear of the
// axis. This avoids counting the far side or the middle of a closed face.
function section(triangles,angle,x=0,z=0){
  const [s,c]=direction(angle),segments=[];
  let edge=-Infinity;
  for(const t of triangles){
    const line=[];
    for(let i=0;i<3;i++){
      const a=t[i],b=t[(i+1)%3];
      const m=(a[0]-x)*c-(a[1]-z)*s,n=(b[0]-x)*c-(b[1]-z)*s;
      if((m<0)===(n<0))continue;
      const p=lerp(a,b,m/(m-n)),radius=(p[0]-x)*s+(p[1]-z)*c;
      if(radius>0)line.push([radius,p[2],p[3],p[4]]);
    }
    if(!line.length)continue;
    assert(line.length===2&&line.every(p=>p[0]>.10),'Unexpected intersection at the central axis');
    edge=Math.max(edge,line[0][1],line[1][1]);
    segments.push(line);
  }
  assert(edge>0&&edge<1,'No torso edge between hip and knee');
  return {edge,segments};
}
function surface(segments,depth){
  let best=null;
  for(const [a,b] of segments){
    if((a[1]<depth)===(b[1]<depth))continue;
    const p=lerp(a,b,(depth-a[1])/(b[1]-a[1]));
    if(best===null||p[0]>best[0])best=p;
  }
  return best;
}
// Orthographic comparison from the front. Choose fixed distances either
// side of centre so this estimate uses no polar angles.
function straight(triangles){
  const front=[];
  for(const side of [-1,1])for(let mm=50;mm<=100;mm++){
    const x=side*mm/1000;
    let edge=-Infinity;
    for(const tri of triangles)for(let j=0;j<3;j++){
      const a=tri[j],b=tri[(j+1)%3];
      if((a[0]<x)===(b[0]<x))continue;
      const t=(x-a[0])/(b[0]-a[0]);
      if(a[1]+(b[1]-a[1])*t>0)edge=Math.max(edge,a[2]+(b[2]-a[2])*t);
    }
    assert(edge>0&&edge<1);
    front.push(edge);
  }
  return front;
}
function materials(kit){
  const original=kit?.files||wardrobe({livery:false}).maps;
  const study=fitCoat(original);
  const key=texture('gren','diffuse');
  const readers=[original.get(key),study.maps.get(key)].map(reader);
  function pixel(p){
    const u=Math.floor(p[2]*1024),v=Math.floor(p[3]*1024);
    assert(u>=0&&v>=0&&u<1024&&v<1024);
    const [a,b]=readers.map(read=>read(u,v));
    assert.deepEqual(a,b,'The colour study changed a sample below the hips');
    return a;
  }
  return {study,pixel};
}
function readBody(triangles,pixel,check){
  const angles=[],columns=[],redBlue=[],bands=zones.map(()=>[]);
  const test=check?.(triangles);
  let paints=0;
  for(let i=0;i<precision;i++){
    const a=deg(i),{edge,segments}=section(triangles,a);
    angles.push(pct(edge));
    test?.edge(a,edge);
    zones.forEach((z,n)=>{if(inZone(a,z))bands[n].push(edge);});
    if(inZone(a,zones[0])){
      // Above the lower piping. These three locations distinguish a warm
      // inset or facing from a long blue panel without assuming its name.
      for(const up of [.06,.09,.12]){
        const depth=edge-up,p=surface(segments,depth);
        assert(p);test?.point(a,depth,p);
        const [r,,b]=pixel(p);redBlue.push(r-b);
      }
    }
    if(i%4!==2)continue;
    // Categorical diagram only. No recorded RGB, UV or geometry is saved.
    let column='';
    for(let j=0;j<32;j++){
      const depth=(j+.5)/40,p=surface(segments,depth);
      test?.point(a,depth,p);
      if(!p){column+='.';continue;}
      const [r,,b]=pixel(p);
      column+=r>b?'w':b>r?'b':'n';paints++;
    }
    columns.push(column);
  }
  const ortho=straight(triangles);
  // Move the origin by ten model millimetres in each cardinal direction.
  const shifts=[];
  for(const [x,z] of [[.01,0],[-.01,0],[0,.01],[0,-.01]]){
    for(let i=0;i<precision;i++){
      const angle=deg(i);
      if(!inZone(angle,zones[0]))continue;
      shifts.push(section(triangles,angle,x,z).edge);
    }
  }
  return {angles,columns,paints,front:range(bands[0]).map(pct),side:range(bands[1]).map(pct),
    back:range(bands[2]).map(pct),lowest:pct(Math.max(...triangles.flat().map(p=>p[2]))),
    direct:range(ortho).map(pct),offset:range(shifts).map(pct),redBlue:range(redBlue),points:redBlue.length};
}
function survey(kit,check){
  const {bones,levels}=geometry('body'),axis=legs(bones);
  const {study,pixel}=materials(kit);
  const records=[];
  for(const [level,parts] of levels.entries()){
    // The order in the archive is 02, 01. The fitting gallery uses the
    // suffix on the body, not the position of the part in the archive.
    for(const coat of [1,2]){
      const part=parts.find(p=>p.name.toLowerCase()==='euro_grenadiers_body0'+coat);
      const triangles=relative(part,bones,axis);
      records.push({level:level+1,coat,...readBody(triangles,pixel,check)});
    }
  }
  const results=[1,2].map(n=>{
    const rows=records.filter(r=>r.coat===n);
    const measure=k=>range(rows.flatMap(r=>r[k]));
    return {coat:n,front:measure('front'),side:measure('side'),back:measure('back'),
      orthographic:measure('direct'),shifted:measure('offset'),lowest:measure('lowest'),redBlue:measure('redBlue')};
  });
  return {study,report:{records,results,zones,precision,hipToKnee:Math.round(axis.drop*10000)/10}};
}
module.exports={direction,section,surface,survey};
