'use strict';
// Joint positions exist only during the measurement. Return intervals, short
// movement summaries and evidence counts, never positions or motion tracks.
const assert=require('node:assert/strict');
const step=50,hold=150,travel=250;
const radii=Object.freeze([.03,.06,.10]);
const parts=Object.freeze(['Hips','Spine2','LeftArm','RightArm']);
const axes=Object.freeze(['height','space']);
const diff=(p,q)=>p.map((v,i)=>v-q[i]);
const norm=v=>Math.hypot(...v);
const round=x=>Math.round(x*1000)/1000;

// Report the last miss and the first sample that stays in range to the
// end. A brief dip or an incomplete tail cannot establish a sustained pose.
function windowFor(errors,radius,cue){
  const i=errors.findLastIndex(d=>d>radius)+1;
  if((errors.length-1-i)*step<hold)return null;
  const first=errors.findIndex(d=>d<=radius);
  return {from:i?(i-1)*step-cue:null,to:i*step-cue,reentry:(i-first)*step};
}
function follow(frames,start){
  const end=start+travel/step;
  if(end>=frames.length)return null;
  const origin=frames[start],hip=origin[0];
  let shift=0;
  for(let i=start+1;i<=end;i++){
    const at=frames[i];
    for(let j=1;j<parts.length;j++){
      // Subtract the translation only. A body roll still changes the vectors.
      shift=Math.max(shift,norm(diff(diff(at[j],at[0]),diff(origin[j],hip))));
    }
  }
  const [x,,z]=diff(frames[end][0],hip);
  return {from:start*step,to:end*step,hip:round(Math.hypot(x,z)),shift:round(shift)};
}
function measure(frames,cue){
  assert(Array.isArray(frames)&&frames.length>=2&&frames.length<=256,'Expected a bounded fall');
  assert(Number.isInteger(cue)&&cue>=0&&cue<=(frames.length-1)*step,'Invalid landing marker');
  for(const frame of frames){
    assert(Array.isArray(frame)&&frame.length===parts.length,'Expected four landmarks');
    for(const p of frame)assert(Array.isArray(p)&&p.length===3&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<100));
  }
  const last=frames.at(-1);
  const result={samples:frames.length,follow:[Math.floor(cue/step),Math.ceil(cue/step)].map(k=>follow(frames,k))};
  for(const axis of axes){
    const errors=frames.map(frame=>frame.map((point,i)=>axis==='height'?
      Math.abs(point[1]-last[i][1]):norm(diff(point,last[i]))));
    const tracks=parts.map((_,i)=>errors.map(row=>row[i]));
    // Use the same sample for every joint, never four separate minima.
    const worst=errors.map(row=>Math.max(...row));
    result[axis]=radii.map(radius=>({
      joints:tracks.map(track=>windowFor(track,radius,cue)),all:windowFor(worst,radius,cue)
    }));
  }
  return result;
}
function distance(band){
  if(!band||band.from===null)return null;
  const {from,to}=band;
  return [Math.max(0,from,-to),Math.max(Math.abs(from),Math.abs(to))];
}
function compare(a,b){
  const x=distance(a),y=distance(b);
  if(!x||!y)return 'unknown';
  if(x[1]<y[0])return 'stock';
  if(y[1]<x[0])return 'trial';
  return 'overlap';
}
function summarize(jobs){
  const counts={};
  for(const axis of axes){
    counts[axis]=radii.map((radius,i)=>{
      const scores=jobs.map(j=>compare(j.stock.rest[axis][i].all,j.trial.rest[axis][i].all));
      const result={radius,stock:0,trial:0,overlap:0,unknown:0,scores};
      for(const score of scores)result[score]++;
      return result;
    });
  }
  const consistent=side=>jobs.filter(j=>axes.every(axis=>radii.every((_,i)=>
    compare(j.stock.rest[axis][i].all,j.trial.rest[axis][i].all)===side))).map(j=>j.slot);
  return {step,hold,travel,counts,trial:consistent('trial'),stock:consistent('stock')};
}

// Link only the optional private illustration with matching trial identity,
// slots, cues and all measured joint samples. Read embedded JSON as data.
// The drawn equipment and the rest of the figure are outside this check.
function reel(text,expected,slots){
  let clips=null,count=0;
  const verified=new Map();
  if(typeof text==='string'&&text.length<=2*1024*1024){
    try{
      const rows=text.split(/\r?\n/).filter(l=>l.startsWith('const film='));
      assert(rows.length===1&&rows[0].endsWith(';'));
      const data=JSON.parse(rows[0].slice('const film='.length,-1));
      assert(/^[a-f0-9]{64}$/.test(expected)&&data.hash===expected);
      assert(Array.isArray(data.clips)&&data.clips.length===slots.length&&slots.length===9);
      assert.equal(new Set(data.clips.map(c=>c.id)).size,slots.length);
      for(const c of data.clips)assert(typeof c.id==='string'&&/^[a-z]{2,18}$/.test(c.id)&&slots.includes(c.slot));
      clips=new Map(data.clips.map(c=>[c.slot,c]));
      assert.equal(clips.size,slots.length);
    }catch{clips=null;}
  }
  return {
    observe(slot,impact,cue,frames,indices){
      if(!clips)return;
      try{
        const c=clips.get(slot);
        assert(!verified.has(slot)&&c.hit===impact&&c.land===cue&&c.end===(frames.length-1)*step);
        assert(Array.isArray(c.pts)&&c.pts.length===frames.length);
        assert(indices.length===4&&new Set(indices).size===4);
        for(const [i,frame] of frames.entries()){
          assert(Array.isArray(c.pts[i])&&frame.length===4);
          for(const [j,k] of indices.entries()){
            const xyz=c.pts[i][k];
            assert(Array.isArray(xyz)&&xyz.length===3);
            for(let a=0;a<3;a++){
              assert(Number.isSafeInteger(xyz[a])&&Math.abs(xyz[a]-frame[j][a]*1000)<=.500001);
              count++;
            }
          }
        }
        verified.set(slot,c.id);
      }catch{clips=null;}
    },
    finish(){
      if(!clips||verified.size!==slots.length)return null;
      return {count,shots:Object.fromEntries(verified)};
    }
  };
}
module.exports={step,hold,travel,parts,radii,axes,measure,compare,summarize,reel};
