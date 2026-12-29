'use strict';
// Paint a small loom pattern in a previously unused strip of each command
// texture. No existing garment, hand, skin or hat samples a changed block.
const assert=require('node:assert/strict');
const {stems}=require('./baldric.cjs');
const {garments}=require('../livery/masks.cjs');
const {paint}=require('../livery/blocks.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const key=role=>'unitmodels\\textures\\svea_upl_'+role+'_diffuse.dds';
function yarn(role,x,y){
  const a=Math.abs(x+.5-560),t=y+.5-832;
  const captain=role==='captain';
  const blue=[17,52,99],gold=[187,138,47],pale=[222,188,117],edge=[78,47,26],cream=[224,207,162];
  if(captain&&x>=608){
    // Hammered edge, small blue crown, two fastening studs.
    const u=Math.abs(x-639.5),v=y-812;
    const rim=Math.min(24-u,v,40-v);
    const stud=Math.hypot(u-19,v-7);
    const crown=u<=12&&((v>=15+u*.18&&v<26)||(v>=26&&v<=28&&u<=10)
      ||(v>=11&&v<20&&(12-u<(v-9)*.36||u<(v-10)*.62)));
    const m=rim<.7?[115,63,24]:rim<2?pale:rim<3.6?[147,86,24]:
      stud<=1.6?pale:stud<=2.5?edge:crown?[20,50,94]:[198,148,55];
    const fall=.84+.21*Math.sin((u+v*.17)*.27)+.16*Math.cos((v-16)*.16)+.04*Math.sin((x+3*y)*.91);
    return m.map(k=>Math.max(0,Math.min(255,k*fall)));
  }
  const c=a>=31?edge:a>=29?pale:a>=27?gold:a>=25?blue:a>=23?pale:
    captain?(a>=6?gold:a>=4?cream:blue):a>=19?cream:a>=17?edge:[136,33,31];
  const sheen=.94+.085*Math.sin(t*.503+x*.08)+.068*Math.sin(.81*x)+.04*((x+y)%2?1:-1)+.04*Math.cos((x-y)*1.3);
  return c.map(v=>Math.max(0,Math.min(255,v*sheen)));
}
function allowances(game,role){
  const m=garments(game,stems[role]);
  return m.usage.map((blocks,level)=>{
    const mask=new Uint8Array(blocks.length);
    if(level>3)return mask;
    const w=256>>level,d=4<<level;
    for(let y=800/d;y<864/d;y++)for(let x=512/d;x<672/d;x++){
      const j=y*w+x;
      assert.equal(blocks[j],0,role+' unused patch '+x+' '+y+' '+level);
      mask[j]=1;
    }
    return mask;
  });
}
function weave(source,game){
  const maps=new Map(source),report=[];
  for(const role of Object.keys(stems)){
    const path=key(role),buf=maps.get(path);
    assert.equal(buf.toString('ascii',84,88),'DXT5');
    const mask=allowances(game,role);
    const after=paint(buf,mask,(x,y)=>yarn(role,x,y));
    let n=0;
    for(let at=128;at<buf.length;at+=16){
      assert(buf.subarray(at,at+8).equals(after.subarray(at,at+8)));
      if(!buf.subarray(at+8,at+16).equals(after.subarray(at+8,at+16)))n++;
    }
    assert(n>0);
    maps.set(path,after);report.push({role,path,blocks:n,sha256:digest(after)});
  }
  return {maps,report};
}
module.exports={weave,allowances,yarn,key};
