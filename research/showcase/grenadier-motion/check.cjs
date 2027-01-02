'use strict';
const assert=require('node:assert/strict');
const {header}=require('../../animation/clips.cjs');
const {pose}=require('../rig.cjs');
const {build,sample,sources}=require('./build.cjs');
// Rebuild entirely in memory, checking the stored page and signed kit.
build(true);
// Cross-check the animated FK against the independent static studio solver.
const {clips}=sources();
for(const [id,b] of clips){
  const {poses,timing}=sample(b,id);
  const {p,stride}=header(b);
  const one=Buffer.from(b.subarray(0,p+stride));
  for(let f=0;f<timing.frames;f++){
    b.copy(one,p,p+f*stride,p+(f+1)*stride);
    // The motion solver normalizes quaternions. Ten stored local rotations
    // deviate by more than the static solver's 0.001 norm tolerance.
    for(let i=0;i<41;i++){
      const at=p+40*i+12;
      const q=[0,4,8,12].map(j=>one.readFloatLE(at+j)),len=Math.hypot(...q);
      assert(Math.abs(len-1)<.002);
      q.forEach((v,j)=>one.writeFloatLE(v/len,at+j*4));
    }
    const rig=pose(one);
    for(const [i,bone] of rig.entries()){
      for(const [j,v] of [...bone.axes,bone.o].entries()){
        const at=(f*41+i)*16+4*j;
        const want=[-v[0],v[1],v[2],Number(j===3)];
        assert(want.every((x,q)=>Math.abs(poses[at+q]-x)<1e-5),id+' frame '+f+' bone '+i);
      }
    }
  }
}
console.log('Checked 242 poses and every joint transform using the studio solver.');
