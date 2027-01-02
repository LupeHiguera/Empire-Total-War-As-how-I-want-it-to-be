'use strict';
const assert=require('node:assert/strict');
const {summarize}=require('./study.cjs');
const {merge,ticks}=require('./sweep.cjs');
const L=require('./logic.js');

function ranges(rows,limit){
  let last=-2;
  assert(rows.length%2===0);
  for(let k=0;k<rows.length;k+=2){
    const a=rows[k],b=rows[k+1];
    assert(Number.isInteger(a)&&Number.isInteger(b)&&a>last+1&&a>=0&&a<=b&&b<=limit);
    last=b;
  }
}
function validateSequences(r){
  let count=0;
  for(const path of r.pool){
    let last=-1;
    for(const [a,b,...limits] of path){
      assert(Number.isInteger(a)&&Number.isInteger(b)&&a>last&&a<=b&&b<128);
      assert(limits.length);
      ranges(limits,r.tickCount);
      last=b;count++;
    }
    assert.deepEqual(L.encode(L.expand(path,128)),path);
  }
  return count;
}
function checkMarks(r){
  const sets=r.marks.map(m=>{
    assert(m.length%8===0&&m.every(Number.isSafeInteger));
    const parts=[];
    for(let i=0;i<m.length;i+=8)parts.push([m[i]/1e9,m[i+1]/1e9]);
    return merge(parts);
  });
  const cache=new Map(),seen=new Set();
  let poses=0,points=0;
  for(const hull of r.hulls)for(const s of hull.stations){
    if(seen.has(s))continue;
    seen.add(s);
    const samples=r.models[s.weight].samples;
    assert.equal(samples.length,128);
    for(const a of s.angles){
      assert.equal(a.refs.length,4);
      for(const [k,refs] of a.refs.entries()){
        assert.equal(refs.length,r.groups);
        const track=a.tracks[k];
        if(!cache.has(track))cache.set(track,L.expand(r.pool[track],128));
        const rows=cache.get(track);
        for(const [i,row] of rows.entries()){
          const limits=sets[refs[r.groupByFrame[i]]];
          if(!limits.length){assert(!row.length);continue;}
          const expected=ticks(limits,samples[i][3]);
          assert(expected.length===row.length&&expected.every((v,j)=>v===row[j]),
            'Stored witnesses do not cover the displayed slider bands');
          if(!row.length)continue;
          poses++;
          for(let j=0;j<row.length;j+=2){
            const lo=row[j],hi=row[j+1];
            for(const tick of [lo,(lo+hi)>>1,hi]){
              const point=L.witness(r,s,a,k,i,tick);
              assert(point&&point.every(Number.isFinite));
              assert(Math.abs(point[0])<2.1&&point[1]>.45&&point[1]<1.1&&Math.abs(point[2])<.4);
              points++;
            }
          }
        }
      }
    }
  }
  assert.equal(cache.size,r.pool.length);
  return {poses,points};
}
function compare(r,before,after){
  assert.equal(after.stations.length,before.stations.length);
  const byGun={};
  let trajectories=0,removed=0;
  // A trajectory is one station, one angle pair and one detail level.
  // Check all 128 poses, including every placement between marked ends.
  function count(row){
    let n=0;
    for(let i=0;i<row.length;i+=2)n+=row[i+1]-row[i]+1;
    return n;
  }
  for(const [i,s] of before.stations.entries()){
    const t=after.stations[i];
    assert.equal(s.id,t.id);
    if(r.change.reused.includes(s.id))assert(s===t||JSON.stringify(s)===JSON.stringify(t));
    let removedHere=0;
    for(const [j,a] of s.angles.entries()){
      const b=t.angles[j];
      assert.equal(a.full,b.full);
      assert.equal(a.first,b.first);
      for(const [k,original] of a.tracks.entries()){
        const proposed=b.tracks[k];
        if(proposed===original)continue;
        trajectories++;
        const old=L.expand(r.pool[original],128),trial=L.expand(r.pool[proposed],128);
        for(const [i,row] of trial.entries()){
          const prior=old[i];
          for(let j=0;j<row.length;j+=2){
            let inside=false;
            for(let p=0;p<prior.length;p+=2)
              if(prior[p]<=row[j]&&prior[p+1]>=row[j+1])inside=true;
            assert(inside,'New trial contact at station '+s.id);
          }
          removedHere+=count(prior)-count(row);
        }
      }
    }
    if(removedHere)byGun[s.id]=removedHere;
    removed+=removedHere;
  }
  assert.deepEqual(byGun,{7:154010,15:154183,57:1534574,70:1535316});
  assert.equal(trajectories,540);
  assert.equal(removed,3378083);
  return {byGun,trajectories,removed,added:0};
}
function cases(r,key){
  const h=r.hulls.find(h=>h.key===key);
  function check(id,heel,bearing,offset,level,limits){
    const s=h.stations.find(s=>s.id===id);
    const a=s.angles[r.heels.indexOf(heel)*r.bearings.length+r.bearings.indexOf(bearing)];
    const path=r.pool[a.tracks[level]];
    const expected=Array(128).fill(false);
    for(const [lo,hi] of limits)expected.fill(true,lo,hi+1);
    assert.deepEqual(L.expand(path,128).map(v=>L.contains(v,offset)),expected);
    return a;
  }
  if(['empire','navy'].includes(key)){
    assert.equal(check(15,0,0,0,0,[]).first,1.373699);
    assert.equal(check(43,0,0,0,0,[]).first,1.399468);
    return;
  }
  for(const id of [57,70])check(id,0,0,0,0,key==='room'?[]:[[13,20],[21,73]]);
  for(const id of [7,15])check(id,-6,-8,0,0,key==='room'?[]:[[12,20],[21,key==='deck'?74:75]]);
  if(key==='deck'){
    check(57,6,2,1000,0,[[2,3]]);
    check(30,6,6,370,0,[]);
    check(8,2,2,600,0,[]);
    return;
  }
  const focus=check(57,6,2,1000,0,key==='refit'?[[0,5],[92,127]]:
    key==='fittings'?[[1,5],[96,100]]:[[1,5]]);
  assert.equal(focus.first,null);
  if(['current','room'].includes(key)){
    check(8,2,2,600,0,[[0,0],[99,127]]);
    check(30,6,6,370,0,[[2,2]]);
    for(const level of [1,2,3])check(30,6,6,370,level,[]);
  }else check(8,2,2,600,0,[]);
}
// Independently measure the projected gaps. Search rim vertices and any
// crossings of a seam. A mismatch can reveal a missing edge or swapped side.
function projected(r){
  let count=0,worst=0;
  for(const s of r.hulls[2].stations){
    for(const mode of ['table','centre','slope'])for(let i=0;i<128;i++)
    for(let k=0;k<4;k++)for(let a=0;a<2;a++){
      const {planks,pair}=L.axle(r,s,i,k,a,mode);
      for(const [side,{profile,gap}] of pair.entries()){
        let low=Infinity;
        for(const [n,[x,y]] of profile.entries()){
          assert.equal(x>0,side===1);
          const [u,v]=profile[(n+1)%profile.length];
          for(let j=1;j<planks.length;j++){
            const [p,q]=planks[j-1],[b,d]=planks[j];
            if(x>=p&&x<=b)low=Math.min(low,y-q-(x-p)*(d-q)/(b-p));
            if((p-x)*(p-u)<0)low=Math.min(low,y+(v-y)*(p-x)/(u-x)-q);
          }
        }
        const delta=Math.abs(low-gap);
        assert(delta<.000006,'Wheel drawing and indexed distances disagree');
        worst=Math.max(worst,delta);
        count++;
      }
    }
  }
  return {count,worst};
}
function verify(r){
  assert.deepEqual([r.version,r.tickCount,r.length,r.hz,r.groups,r.matrices],[1,1000,2.55,20,23,675]);
  assert.deepEqual(r.frames,[21,107]);
  const keys=['empire','navy'];
  if(r.change){
    keys.push('current','room');
    if(r.hulls.some(h=>h.key==='refit'))keys.push('refit','fittings');
    keys.push('deck');
  }
  assert.deepEqual(r.hulls.map(h=>h.key),keys);
  const valid=validateSequences(r);
  assert.deepEqual(r.hulls[0].stations,r.hulls[1].stations);
  const result={keys,sequences:valid,hulls:{},marks:checkMarks(r)};
  const targets={
    empire:[4,73,137,0,32,151,0,349,151],navy:[4,73,137,0,32,151,0,349,151],
    current:[70,8,36,136,127,657,198,327,84],room:[70,8,36,0,127,657,0,327,84],
    deck:[8,4,16,132,0,44,179,497,44],
    refit:[8,0,18,136,6,104,198,327,54],fittings:[8,0,12,136,6,104,198,327,54]
  };
  for(const h of r.hulls){
    const stations=h.stations;
    for(const s of stations){
      assert.equal(L.other(h,L.other(h,s)),s);
      assert.equal(s.angles.length,63);
      for(const a of s.angles){
        assert.equal(a.tip,0);
        assert.equal(a.tracks.length,4);
        assert.equal(a.side.length%4+a.plan.length%4,0);
      }
    }
    const zero=summarize(r,h,0),step=summarize(r,h,'step'),end=summarize(r,h,1000);
    const all=L.clearBands(r,stations),focus=stations.slice(0,4);
    const four=L.clearBands(r,focus);
    assert.equal(all.length,1);
    const focusEnd=summarize(r,{stations:focus},1000).total;
    assert.deepEqual([stations.length,zero.line,zero.lip,zero.total,step.total,end.total,...all[0],focusEnd],targets[h.key]);
    assert.deepEqual(L.status(r,stations,0,0),[zero.cases-zero.total,0,zero.total,0]);
    const details=[0,1,2,3].map(k=>[0,'step',1000].map(t=>{
      const {total,fire,back}=summarize(r,h,t,k);
      return {total,fire,back};
    }));
    cases(r,h.key);
    result.hulls[h.key]={stamp:h.stamp,stations:stations.length,zero,step,end,all,four,focusEnd,details};
  }
  if(r.change){
    assert.equal(r.change.reused.length,54);
    assert.deepEqual(r.change.joints,{retained:356,added:34,posts:4,panels:948});
    assert.deepEqual(r.change.reach,[.1342101,.1389179]);
    assert.equal(r.change.sha256,'49c837e2c4b84d004297b29c0324257c3f01d0439861b17c35e55d92aa5b34e6');
    assert.equal(Object.keys(r.heights.drop).length,70);
    assert.deepEqual([r.heights.low,r.heights.high],[.0707898,.0799966]);
    const {wheels,...height}=r.heights;
    result.heights=height;
    result.wheels=wheels.summary;
    result.projections=projected(r);
    assert.equal(result.projections.count,430080);
    assert.equal(Object.keys(wheels.mounts).length,70);
    assert.equal(wheels.summary.matches,2240);
    for(const [id,mount] of Object.entries(wheels.mounts)){
      assert.equal(mount.samples.length,128);
      for(const [lev,points] of mount.samples[0].entries()){
        assert.equal(points.length,8);
        for(let j=0;j<4;j++){
          assert.equal(points[2*j]/1e7,mount.table[lev][j]);
          assert.equal(points[2*j+1]/1e7,mount.slope[lev][j]);
          assert(Math.abs(points[2*j]/1e7-r.heights.drop[id]-mount.centre[lev][j])<1.01e-7);
        }
      }
    }
    assert.deepEqual(r.carriage.summary,{nearby:16,body:74906,rear:71734,front:0,removed:25003723,added:0});
    result.sections=r.depth.stats;
    assert.equal(r.depth.stats.poses,32038);
    assert.equal(r.depth.stats.missed,0);
    const witness=L.section(r,'current',7,0,0,12,false,0);
    const trial=L.section(r,'room',7,0,0,12,false,0);
    assert.deepEqual(witness.points,trial.original);
    assert.notDeepEqual(witness.points,trial.points);
    assert.equal(witness.offset,trial.offset);
    assert.equal(L.section(r,'current',7,0,0,12,false,1),null);
    result.furniture={...r.carriage.summary,clear:L.furnitureBand(r)};
    assert.deepEqual(result.furniture.clear,[[475,1000]]);
    validateSequences({pool:r.carriage.paths,tickCount:r.tickCount});
    assert.deepEqual(result.hulls.current.four,[[145,486]]);
    const before=r.hulls[2],after=r.hulls[3];
    result.delta=compare(r,before,after);
    const p=r.models[24].samples;
    assert.deepEqual([p[3][5],p[7][5],p[3][1]],[3.4288214,-3.2314921,.8420315]);
    const s=before.stations[0],a=s.angles[31];
    assert.equal(L.witness(r,s,a,0,12,0),null);
    assert(Math.abs(L.witness(r,s,a,0,13,0)[0]+1.833)<.001);
  }
  return result;
}
module.exports={verify,compare,checkMarks};
