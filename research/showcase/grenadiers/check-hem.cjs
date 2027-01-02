'use strict';
const assert=require('node:assert/strict');
const {section,surface,survey}=require('./hem.cjs');

function synthetic(){
  const bottom=[[-1,1,.5,.25,0],[1,1,.75,.75,0]];
  const top=bottom.map(p=>[p[0],p[1],0,p[3],1]);
  const wall=[[bottom[0],top[0],bottom[1]],[top[0],top[1],bottom[1]]];
  let checks=0;
  for(const i of [-40,-25,-1,0,12,37]){
    const x=Math.tan(i*Math.PI/180);
    const {edge,segments}=section(wall,i);
    assert(Math.abs(edge-(.625+x*.125))<1e-12);
    const hit=surface(segments,.25);
    assert(Math.abs(hit[0]-Math.hypot(x,1))<1e-12);
    assert(Math.abs(hit[2]-(.5+x*.25))<1e-12);
    assert.equal(surface(segments,.78),null);checks++;
  }
  const double=wall.concat(wall.map(t=>t.map(([x,z,d,u,v])=>[x,z*2,d,u,v])));
  assert.equal(surface(section(double,0).segments,.25)[0],2);
  assert.throws(()=>section(wall,180),/No torso/);
  assert.throws(()=>section(wall,0,0,.95),/central axis/);
  return checks+3;
}
function audit(){
  const stats={synthetic:synthetic(),edges:0,pixels:0,empty:0};
  let worst=0;
  function close(a,b){
    const distance=Math.abs(a-b);
    assert(distance<1e-7,'Independent garment measurements disagree');
    worst=Math.max(worst,distance);
  }
  function verify(triangles){
    // Each projected triangle has to remain outside the measurement axis.
    // Check the origin against its three half-spaces and every edge against
    // the largest tested origin offset plus the 100 mm radial clearance.
    for(const t of triangles){
      const signs=[];
      for(let i=0;i<3;i++){
        const a=t[i],b=t[(i+1)%3],dx=b[0]-a[0],dz=b[1]-a[1];
        signs.push(a[0]*b[1]-a[1]*b[0]);
        const u=Math.max(0,Math.min(1,-(a[0]*dx+a[1]*dz)/(dx*dx+dz*dz||1)));
        assert(Math.hypot(a[0]+u*dx,a[1]+u*dz)>.11);
      }
      assert(Math.min(...signs)<0&&Math.max(...signs)>0);
    }
    function edge(angle,expected){
      // Solve [P Q] [u v]' = unit ray in the horizontal plane. Positive
      // coefficients, rescaled to sum to one, locate an edge intersection.
      const r=(90-angle)*Math.PI/180,x=Math.cos(r),z=Math.sin(r);
      let low=0;
      for(const tri of triangles)for(let i=0;i<3;i++){
        const a=tri[i],b=tri[(i+1)%3],m=a[0]*b[1]-a[1]*b[0];
        if(!m)continue;
        const u=(x*b[1]-z*b[0])/m,v=(a[0]*z-a[1]*x)/m;
        if(u>=0&&v>=0)low=Math.max(low,(a[2]*u+b[2]*v)/(u+v));
      }
      close(low,expected);stats.edges++;
    }
    function point(angle,depth,expected){
      // Direct ray against all triangles at this depth. Solve barycentric
      // weights in the plane perpendicular to the ray. No section endpoints
      // or texture interpolation from the first solver enter this test.
      const r=(90-angle)*Math.PI/180,x=Math.cos(r),z=Math.sin(r);
      const across=p=>x*p[1]-z*p[0];
      let best=null;
      for(const [a,b,c] of triangles){
        const m=across(a),n=across(b)-m,q=across(c)-m;
        const h=b[2]-a[2],k=c[2]-a[2],d=depth-a[2],det=n*k-h*q;
        if(!det)continue;
        const u=(-m*k-d*q)/det,v=(n*d+h*m)/det;
        if(u<0||v<0||u+v>1)continue;
        const mix=j=>(1-u-v)*a[j]+u*b[j]+v*c[j];
        const radius=x*mix(0)+z*mix(1);
        if(radius>0&&(!best||radius>best[0]))best=[radius,depth,mix(3),mix(4)];
      }
      assert.equal(!!best,!!expected,'Missing or extra surface');
      if(!best){stats.empty++;return;}
      for(const i of [0,2,3])close(best[i],expected[i]);
      for(const i of [2,3])assert.equal(Math.floor(best[i]*1024),Math.floor(expected[i]*1024));
      stats.pixels++;
    }
    return {edge,point};
  }
  return {stats,verify,error:()=>worst};
}
function measure(kit){
  const trial=audit();
  const {report,study}=survey(kit,trial.verify);
  const {records,results}=report;
  assert.equal(records.length,8);
  assert.equal(report.hipToKnee,458.6);
  assert.deepEqual(results.map(r=>[r.front,r.side,r.back,r.lowest]),[
    [[71.7,72.1],[71.8,74.5],[71.4,73.3],[73.4,74.6]],
    [[51,55.4],[61.6,75.5],[71.4,73.3],[73.5,76.4]]]);
  assert.deepEqual(results.map(r=>[r.orthographic,r.shifted,r.redBlue]),[
    [[71.7,72.1],[71.6,72.1],[-28,-11]],
    [[51.1,55.2],[50.8,55.5],[42,132]]]);
  for(const r of records){
    assert.equal(r.columns.length,180);assert(r.columns.every(c=>/^[.wbn]{32}$/.test(c)));
    assert.equal(r.angles.length,720);assert.equal(r.points,240);
    assert(r.angles.every(x=>x>0&&x<=r.lowest));
    assert(Math.abs(r.lowest-Math.max(...r.angles))<.2);
    assert(Math.max(r.angles[359],r.angles[360])<25);
    assert(r.coat===1?r.redBlue[1]<0:r.redBlue[0]>0);
  }
  const {stats}=trial;
  assert.equal(stats.edges,5760);
  assert.equal(stats.pixels+stats.empty,48000);
  assert.equal(records.reduce((n,r)=>n+r.paints+r.points,0),stats.pixels);
  report.validation={...stats,worst:trial.error()};
  return {report,study};
}
if(require.main===module){
  const {results,validation}=measure().report;
  console.log('Coat fronts • '+results.map(r=>r.front.join('–')).join(' and ')+'% from hip to knee.');
  console.log('Hem check • '+validation.edges+' directions, '+validation.pixels+
    ' surface samples and '+validation.empty+' open rays. No game changes.');
}
module.exports={measure};
