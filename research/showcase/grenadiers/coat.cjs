'use strict';
// Fitting study only. Never stage a pack or replace a shared texture.
const assert=require('node:assert/strict');
const {texture}=require('../wardrobe.cjs');
const {game}=require('../../company/local.cjs');
const {isolatedBody}=require('../livery/masks.cjs');
const {paint}=require('../livery/blocks.cjs');
const {collar,fold}=require('./collar.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const studs=[[81,110,.26],[71,137,.05],[63,170,.14],[54,201,.19]];
// The two breast panels use different origins on the existing UV sheet.
// The tabs, studs and old centre seam are visible at native resolution.
function pieces(x,y){
  if(y<73||y>232||x>340)return null;
  const second=x>220,u=x-(second?240:0);
  if(u<10||u>100)return null;
  const mid=18+(second?2:0)+16*Math.max(0,(124-y)/46);
  const neck=83-.18*(u-34);
  const outer=93-.263*(y-81)+2.3*Math.sin(Math.PI*(y-80)/156);
  const edge=Math.min(outer-u,y-neck,226-y+.04*(u-mid),u-mid-1.7);
  if(edge < -2.7)return null;
  const [a,b,slope]=studs.reduce((a,b)=>Math.abs(y-a[1])<Math.abs(y-b[1])?a:b);
  const dx=a-u,dy=y-b+slope*dx,metal=Math.hypot(dx,y-b);
  return {u,edge,metal,slit:Math.hypot(Math.max(0,5-dx,dx-18),dy)};
}
function panel(x,y,r,g,b){
  const p=pieces(x,y);if(!p||p.metal<4.05)return null;
  const {u,edge,metal,slit}=p;
  const speckle=((((u*23+y*113+u*y*227)>>>0)&255)/127.5-1)*.035;
  const wool=.84+.052*Math.cos(.097*u+.049*y)+.041*Math.sin(.093*y-.025*u)+
    .017*Math.sin(1.15*y+.32*u)+.02*Math.sin(1.37*u-1.03*y)+speckle;
  const fall=edge<1 ? .76 : edge<2.3?1.07:edge<3.2&&((u+y)%3===0) ? .86 : 1;
  const trim=metal<5.3 ? .56 : 1-.5*Math.max(0,1.17-slit)+.1*Math.max(0,1-2*Math.abs(slit-1.32));
  const k=wool*fall*trim*Math.min(1,.88+.055*(y-80))*(1-.24*Math.exp(-((u-51)**2+(y-228)**2)/210));
  const w=Math.min(1,Math.max(0,edge+.5)),shadow=Math.min(1,.73-.1*edge);
  return [r,g,b].map((v,i)=>v*shadow*(1-w)+[203,156,68][i]*k*w);
}
function fit(x,y,r,g,b){
  const under=panel(x,y,r,g,b),band=collar(x,y);
  return band?fold(band,...(under||[r,g,b])):under;
}
function matte(x,y,r,g,b){
  const band=collar(x,y);
  if(band&&band.k>=-1)return [48,13,255];
  const p=pieces(x,y);if(!p||p.metal<4||p.edge < -1.2)return null;
  return [48,p.slit<1.6?22:13,255];
}

// Only use complete 4x4 blocks belonging to the torso in all four meshes.
// Original cutouts, skin, headgear, hands, straps and cuffs stay intact.
function fitCoat(files){
  const maps=new Map(files),report={};
  const mask=isolatedBody(game,'euro_grenadiers');
  for(const [channel,brush] of [['diffuse',fit],['gloss_map',matte]]){
    const key=texture('gren',channel),source=files.get(key);
    const stride=channel==='diffuse'?8:16;
    assert.equal(source.toString('ascii',84,88),stride===8?'DXT1':'DXT5');
    const output=paint(source,mask,brush);
    const blocks=[];
    let offset=128;
    for(let level=0;level<source.readUInt32LE(28);level++){
      let changes=0;
      for(const ok of mask[level]){
        if(stride===16)assert.equal(output.readBigUInt64LE(offset),source.readBigUInt64LE(offset));
        if(source.readBigUInt64LE(offset+stride-8)!==output.readBigUInt64LE(offset+stride-8)){
          assert(ok&&level<=5);
          changes++;
        }
        offset+=stride;
      }
      blocks.push(changes);
    }
    assert.equal(offset,source.length);
    assert(blocks[0]>500&&blocks[0]<2000);
    maps.set(key,output);
    report[channel]={source:digest(source),study:digest(output),blocks};
  }
  return {maps,report};
}
module.exports={fitCoat};
