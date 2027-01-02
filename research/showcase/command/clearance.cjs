'use strict';
const {add,cross,dot}=require('../rig.cjs');
const sub=(a,b)=>add(a,b,-1);
function contact(l,r,[a,b,c]){
  const d=sub(r,l),ab=sub(b,a),ac=sub(c,a),q=cross(d,ac),det=dot(ab,q);
  if(Math.abs(det)<1e-12)return;
  const p=sub(l,a),u=dot(p,q)/det;
  if(u<0||u>1)return;
  const s=cross(p,ab),v=dot(d,s)/det;
  if(v<0||u+v>1)return;
  const t=dot(ac,s)/det;
  if(t>0&&t<1)return add(l,d,t);
}
const bounds=triangles=>triangles.map((tri,i)=>{
  const t=tri.map(v=>v.p),xs=t.map(q=>q[0]),ys=t.map(q=>q[1]),zs=t.map(q=>q[2]);
  return {i,t,x:Math.min(...xs),X:Math.max(...xs),y:Math.min(...ys),Y:Math.max(...ys),z:Math.min(...zs),Z:Math.max(...zs)};
});
function collisions(surface,trim){
  const left=bounds(surface),right=bounds(trim),hits=[];
  for(const a of left)for(const b of right){
    if(a.x>b.X||b.x>a.X||a.y>b.Y||b.y>a.Y||a.z>b.Z||b.z>a.Z)continue;
    for(let j=0;j<3;j++){
      const p=contact(a.t[j],a.t[(j+1)%3],b.t)||contact(b.t[j],b.t[(j+1)%3],a.t);
      if(p){
        hits.push({coat:a.i,trim:b.i,at:p.map(v=>Math.round(v*1000))});
        break;
      }
    }
  }
  return hits;
}
function inspect(){
  const {parse}=require('../native-dress.cjs'),{game}=require('../../company/local.cjs');
  const {sources,read,coats,output,stock}=require('./baldric.cjs');
  const {m,rig}=sources(game),{meshes}=coats(game),list=[];
  for(const role of ['captain','ensign'])for(let i=1;i<=4;i++){
    const after=meshes.get(output(role,i)),before=parse(m.get(stock(role,i)));
    for(const [key,part] of parse(after).parts){
      if(!key.includes('_body'))continue;
      const triangles=read(after,part,rig).triangles;
      const split=before.parts.get(key).ni/3;
      const hits=collisions(triangles.slice(0,split),triangles.slice(split));
      list.push({role,lod:i,key,hits});
    }
  }
  return list;
}
module.exports={inspect,collisions};
if(require.main===module){
  for(const {role,lod,key,hits} of inspect())console.log(role,lod,key.slice(-2),hits.length,hits.filter((_,i)=>i%Math.ceil(hits.length/6)===0).map(k=>k.at.join('/')).join(' '));
}
