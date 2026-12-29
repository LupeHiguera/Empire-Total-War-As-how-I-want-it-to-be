'use strict';
// Optional still-image adapter for the showcase studio. No disk writes.
// Assign rigid meshes to the local pose's attachment bones before reflecting
// world X into the front-facing plate convention used in studio.cjs.
const assert=require('node:assert/strict');
const {equipment,attachment,rigid,atlas,types}=require('./fit.cjs');
const {dds,sample}=require('./paint.cjs');
const gun=[[1,'euro_musket01'],[1,'gen_plug_bayonet01']];
const layout={
  rank:gun,corporal:gun,gren:gun,
  pike:[[3,'gen_pike01']],
  drum:[[0,'euro_drum01'],[29,'euro_ldrumstick01'],[30,'euro_rdrumstick01']],
  fife:[[30,'euro_flute01']]
};
// Static uniform plates only. In the trained idle socket the very wide lock
// passes through the breast and the barrel intersects the brim. Re-seat the
// butt in the same palm and turn the whole rigid assembly together. No scaling
// or changes to the rig, animated preview, or underlying equipment data.
function shoulder(v,point){
  const a=40*Math.PI/180,k=5*Math.PI/180;
  const u=Math.cos(a),w=Math.sin(a),c=Math.cos(k),s=Math.sin(k);
  const px=v[0]-(point ? .213 : 0),y=v[1]-(point ? .94 : 0),pz=v[2]-(point ? .14 : 0);
  const x=u*px+w*pz,z=u*pz-w*px,j=c*y-s*x;
  return [c*x+s*y+(point ? .225 : 0),c*j-s*z+(point ? .947 : 0),s*j+c*z+(point ? .188 : 0)];
}
function mounted(part,bone,pigment,fit=false){
  const vector=([x,y,z],translate=false)=>[0,1,2].map(k=>{
    const value=bone.axes[0][k]*x+bone.axes[1][k]*y+bone.axes[2][k]*z+(translate?bone.o[k]:0);
    return k===0?-value:value;
  });
  const points=part.vertices.map(({weights,uv,t,b})=>{
    const {p,n}=weights[0];
    const place=(v,point=false)=>{
      const result=vector(v,point);
      if(fit&&part.bone===1)return shoulder(result,point);
      // The band's short coat protrudes through the native drum shell at
      // the waist. Seat the drum forward while retaining its pitch and size.
      if(fit&&point&&part.name==='rigid_equip_euro_drum01')result[2]+=.070;
      if(fit&&point&&part.name==='rigid_equip_euro_flute01')result[2]+=.020;
      return result;
    };
    return [...place(p,true),...uv,...place(n),...place(t),...place(b)];
  });
  const faces=[];
  for(let j=0;j<part.indices.length;j+=3){
    const tri=part.indices.slice(j,j+3).map(i=>points[i]);
    tri.pigment=pigment;
    faces.push(tri);
  }
  return faces;
}
function studioKit(root){
  const models=equipment(root);
  const gear=new Map();
  for(const [bone,id] of Object.values(layout).flat()){
    if(!gear.has(id))gear.set(id,attachment(models.get(rigid),'rigid_equip_'+id));
    assert.equal(gear.get(id).bone,bone,id);
  }
  const maps=Object.fromEntries(types.map(t=>[t,dds(models.get(atlas+t+'.dds'))]));
  function pigment(p,base,norm,gloss){
    sample(maps.diffuse,p[3],p[4],base);
    sample(maps.normal,p[3],p[4],norm);
    sample(maps.gloss_map,p[3],p[4],gloss);
    gloss[3]=0; // No cloth dye on the weapon.
  }
  const {w,h,rgba}=maps.diffuse;
  pigment.opaque=(u,v)=>rgba[4*((Math.floor(v*h)&(h-1))*w+(Math.floor(u*w)&(w-1)))+3]!==0;
  return function equip(faces,role,rig){
    if(!Object.hasOwn(layout,role))return false;
    assert.equal(rig.length,41);assert.equal(rig[1].name,'Weapon1');
    for(const [i,id] of layout[role])faces.push(...mounted(gear.get(id),rig[i],pigment,true));
    return true;
  };
}
module.exports={studioKit,mounted,layout,shoulder};
