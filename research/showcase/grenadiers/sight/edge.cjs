'use strict';
const assert=require('node:assert/strict');
const {digest}=require('../../../../coordination/variant.cjs');
const {separate}=require('./verify.cjs');
const {delta}=require('./observe.cjs');

// At 64 pixels and below, the dark back of body 01 can interpolate
// colours from the yellow breast of 02, across u = .25. Try restricting
// the first column on the yellow side, using only existing BC1 colours.
// This touches no other column, endpoint, opacity bit or gloss sample.
function testEdge(original,study,weight=1){
 assert([.5,1].includes(weight));
 const buf=Buffer.from(study),controls=[];
 const code=col=>[(col>>11)*255/31,((col>>5)&63)*255/63,(col&31)*255/31];
 for(const level of [4,5]){
  const w=1024>>level,x=w/4,begin=128+(1024*1024-w*w)*2/3;
  const experiment={w,changed:0,blocks:0,before:0,after:0};
  for(let row=0;row<w/4;row++){
   const index=begin+8*(row*(w/4)+x/4);
   if(buf.readBigUInt64LE(index)===original.readBigUInt64LE(index))continue;
   const a=buf.readUInt16LE(index),b=buf.readUInt16LE(index+2);
   assert(a>b);
   const p=code(a),q=code(b);
   const colours=[p,q,...[1/3,2/3].map(t=>p.map((v,k)=>v+(q[k]-v)*t))];
   experiment.blocks++;
   for(let i=0;i<4;i++){
    const target=separate(original,level,(x+.5)/w,(row*4+i+.5)/w);
    const offset=index+4+i,was=buf[offset]&3;
    const errors=colours.map(c=>Math.max(...c.map((v,k)=>Math.abs(v-target[k]))));
    // Compare a closest-original choice with a midpoint choice. Neither
    // uses the display threshold or the observed views to tune its fit.
    const goal=target.map((v,k)=>v*weight+colours[was][k]*(1-weight));
    const loss=colours.map(c=>Math.max(...c.map((v,k)=>Math.abs(v-goal[k]))));
    let chosen=was;
    for(let j=0;j<4;j++)if(loss[j]<loss[chosen])chosen=j;
    experiment.before=Math.max(experiment.before,errors[was]);
    experiment.after=Math.max(experiment.after,errors[chosen]);
    if(was===chosen)continue;
    experiment.changed++;
    buf[offset]=(buf[offset]&252)|chosen;
   }
  }
  experiment.before=+experiment.before.toFixed(3);
  experiment.after=+experiment.after.toFixed(3);
  controls.push(experiment);
 }
 const trial=delta(original,buf),effect=delta(study,buf);
 let touched=0;
 for(const [i,row] of effect.maps.entries()){
  for(let j=0;j<row.buf.length;j+=3){
   if(!row.buf[j]&&!row.buf[j+1]&&!row.buf[j+2])continue;
   assert(i===4||i===5);assert.equal(j/3%row.w,row.w/4);touched++;
  }
 }
 assert.equal(touched,controls.reduce((n,r)=>n+r.changed,0));
 assert.deepEqual(trial.blocks,delta(original,study).blocks);
 return {buf,changes:trial,proof:{weight,controls,touched,digest:digest(buf)}};
}
module.exports={testEdge};
