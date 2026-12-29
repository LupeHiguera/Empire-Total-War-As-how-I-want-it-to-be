'use strict';
// Uppland musician fitting. Work in the pattern pieces of the installed UV
// sheets, so the design follows the cloth through movement and pose changes.
const assert=require('node:assert/strict');
const {garments,flags}=require('./masks.cjs');
const {paint}=require('./blocks.cjs');
const base='unitmodels\\textures\\svea_upl_';
const colours={yellow:[224,170,66],blue:[25,66,119],night:[22,43,72],cream:[234,220,177]};
function brush(role,usage,counts){
  const fife=role==='fife';
  return (x,y,r,g,b)=>{
    const part=usage[(x>>2)+(y>>2)*256],u=x%256,v=y%256;
    const light=.32*r+.52*g+.16*b;
    const wool=b>g*1.03&&b>r*1.11&&light<92;
    function dye(name,tint,mid,level=1){
      counts[name]=(counts[name]||0)+1;
      const f=level*Math.max(.26,Math.min(1.28,.23+.77*light/mid));
      return colours[tint].map(c=>c*f);
    }
    if(fife){
      if(part===flags.cuffs&&light<202)return dye('cuffs','blue',143);
      if(part===flags.arms&&wool)return dye('sleeves','yellow',45);
      if(part===flags.body){
        if(wool&&light>12)return dye('coat','yellow',46);
        // The mirrored front panel is repeated at +256 for coat 02.
        if(y>92&&y<355&&u<Math.min(92,(y-90)*.29+27)&&r>b*1.22&&light>62)
          return dye('waistcoat','blue',151);
      }
      if(part===flags.legs&&y>=848&&y<910&&light>52)return dye('stockings','blue',136,.92);
    }else{
      if(part===flags.arms&&wool){
        // The three sleeve islands each run from shoulder to wrist along V.
        // Keep the band centres on the native block grid, never world Y.
        const d=Math.abs(((v+8)%28)-14);
        if(v>12&&v<184&&d<3)return dye('braid','yellow',44);
        if(v>12&&v<184&&d<6)return dye('selvedge','cream',44);
        return dye('sleeves','night',42);
      }
      // Legs 02 are already black boots. Only the left island carries hose.
      if(part===flags.legs&&x<256&&y>=856&&y<960&&light>28)return dye('stockings','night',89);
      if(part===flags.body&&wool)return dye('coat','blue',48,.86);
    }
    return null;
  };
}
function musicians(source,game){
  const maps=new Map(source),report=[];
  for(const role of ['fife','drum']){
    const stem=role==='fife'?'euro_musician1':'euro_musician2';
    const key=base+role+'_diffuse.dds',before=maps.get(key);
    assert(Buffer.isBuffer(before)&&before.toString('ascii',84,88)==='DXT1',key);
    const groups=garments(game,stem),counts={};
    const mask=groups.body.map((level,i)=>level.map((v,j)=>v|groups.arms[i][j]|groups.cuffs[i][j]|groups.legs[i][j]));
    const after=paint(before,mask,brush(role,groups.usage[0],counts));
    assert.equal(after.length,before.length);assert(!after.equals(before));
    const changed=[];
    let offset=128;
    for(let m=0;m<after.readUInt32LE(28);m++){
      let blocks=0;
      for(const allowed of mask[m]){
        if(before.readBigUInt64LE(offset)!==after.readBigUInt64LE(offset)){
          assert(allowed,role+' changed reserved UV area');blocks++;
        }
        offset+=8;
      }
      changed.push(blocks);
    }
    assert.equal(offset,after.length);
    maps.set(key,after);report.push({role,key,counts,changed});
  }
  return {maps,report};
}
module.exports={musicians};
