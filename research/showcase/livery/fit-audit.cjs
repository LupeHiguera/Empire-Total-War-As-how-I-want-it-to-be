'use strict';
// Independent offline motion study. Read native and candidate geometry, skin
// both with sampled installed clips, and keep only measurements in memory.
const fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict');
const {game}=require('../../company/local.cjs');
const {pose}=require('../rig.cjs');
const {header}=require('../../animation/clips.cjs');
const {catalog}=require('../../animation/audit.cjs');
const {parse}=require('../native-dress.cjs');
const {coats,sources,stock,output}=require('../command/baldric.cjs');
const api=require('../../../build.cjs');
const motions={
  captain:['cap_stand','axe_stand','sab_walk_100','sab_charge','sab_mguard','sab_mg_stab_kill_01','sab_crouch_turn_cw90'],
  ensign:['fla_idle1','fla_march','fla_runt','fla_charge','fla_mguard_cut_1','fla_mguard_lunge','fla_stand_to_crouch']
};
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=v=>Math.sqrt(dot(v,v));
const rounded=x=>Math.round(x*1000)/1000;
function samples(rig,count,dense=false,pick=null){
  const handles=[],wanted=new Set(Object.values(motions).flat().map(k=>k+'.anim'));
  const result={};
  try{
    const entries=catalog(api,game,['anim','patch','patch2','patch3','patch4','patch5','DME_UnitsPack'],handles,
      k=>k.startsWith('animations\\men\\')&&wanted.has(k.split('\\').pop()));
    for(const [role,names] of Object.entries(motions)){
      const poses=[{id:'fitting',rig}];
      for(const name of names){
        const rec=entries.findLast(r=>r.key.endsWith('\\'+name+'.anim'));
        assert(rec,'Missing '+name);
        const clip=rec.read(),{p,stride,frames,bones}=header(clip);
        assert.deepEqual(bones,rig.map(({name,parent})=>({name,parent})));
        const n=dense?frames:Math.min(frames,count);
        for(let i=0;i<n;i++){
          const f=Math.floor(i*frames/n),at=p+f*stride;
          if(pick&&!pick.has(name+'#'+f))continue;
          const b=Buffer.concat([clip.subarray(0,p),clip.subarray(at,at+stride)]);
          for(let j=0;j<41;j++){
            const start=p+j*40+12,q=[0,4,8,12].map(k=>b.readFloatLE(start+k));
            const size=Math.hypot(...q);
            assert(Math.abs(size-1)<.01,name+' frame '+f+' joint '+j+' quaternion length '+size);
            for(let k=0;k<4;k++)b.writeFloatLE(q[k]/size,start+k*4);
          }
          poses.push({id:name+'#'+f,rig:pose(b)});
        }
      }
      result[role]=poses;
    }
  }finally{handles.forEach(fd=>fs.closeSync(fd))}
  return result;
}
function decoded(bytes,old,rig){
  const fresh=parse(bytes),trim=[],surfaces=[];
  assert(fresh.header.equals(old.header));
  assert.deepEqual([...fresh.parts.keys()],[...old.parts.keys()]);
  for(const [name,part] of fresh.parts){
    const orig=old.parts.get(name);
    assert(part.vertices.subarray(0,orig.vertices.length).equals(orig.vertices));
    assert(part.indices.subarray(0,orig.indices.length).equals(orig.indices));
    const group=name.toLowerCase().match(/(?:^|_)(head|teeth|hat|body|legs|arms|cuffs|hands)\d*$/)?.[1]||'other';
    if(group!=='body')assert(part.body.equals(orig.body));
    const vec=at=>[bytes.readFloatLE(at),bytes.readFloatLE(at+4),bytes.readFloatLE(at+8)];
    const v=part.offsets.map((at,i)=>{
      const n=bytes.readUInt32LE(at+32);
      const influences=Array.from({length:n},(_,j)=>{
        const base=at+36+32*j,key=bytes.readUInt32LE(base);
        return {key,p:vec(base+4),normal:vec(base+16),w:bytes.readFloatLE(base+28)};
      });
      if(i>=orig.nv){
        assert(n>0&&n<=2);
        assert(Math.abs(influences.reduce((s,a)=>s+a.w,0)-1)<1e-5);
        for(const a of influences){
          assert(rig[a.key]&&a.w>0&&a.w<=1&&a.p.every(Number.isFinite));
          assert(Math.abs(norm(a.normal)-1)<.001);
        }
        for(const t of [at+8,at+20])assert(Math.abs(norm(vec(t))-1)<.001);
      }
      return influences;
    });
    const tris=Array.from({length:part.ni/3},(_,i)=>[0,4,8].map(j=>part.indices.readUInt32LE(i*12+j)));
    const surface={name,group,v:v.slice(0,orig.nv),tris:tris.slice(0,orig.ni/3)};
    surfaces.push(surface);
    if(group==='body'){
      const vertices=v.slice(orig.nv);
      const triangles=tris.slice(orig.ni/3).map(t=>t.map(j=>j-orig.nv));
      assert(triangles.length&&triangles.every(t=>new Set(t).size===3&&t.every(k=>k>=0&&k<vertices.length)));
      const borders=new Map();
      for(const ids of triangles)for(let i=0;i<3;i++){
        const a=ids[i],b=ids[(i+1)%3],k=Math.min(a,b)*vertices.length+Math.max(a,b);
        const edge=borders.get(k)||[];edge.push(a>b);borders.set(k,edge);
      }
      const winding=[...borders.values()].filter(e=>e.length>2||e.length===2&&e[0]===e[1]).length;
      trim.push({name,group:'trim',v:vertices,tris:triangles,winding});
    }
  }
  assert.equal(trim.length,2);
  for(const group of ['head','hat','arms','legs','cuffs','hands'])assert(surfaces.some(s=>s.group===group),group);
  return {trim,surfaces};
}
function skin(part,rig){
  const points=[],normals=[];
  for(const weights of part.v){
    const pt=[0,0,0],normal=[0,0,0];
    for(const v of weights){
      const {axes:[a,b,c],o}=rig[v.key];
      for(let j=0;j<3;j++){
        pt[j]+=v.w*(o[j]+a[j]*v.p[0]+b[j]*v.p[1]+c[j]*v.p[2]);
        normal[j]+=v.w*(a[j]*v.normal[0]+b[j]*v.normal[1]+c[j]*v.normal[2]);
      }
    }
    points.push(pt);normals.push(normal);
  }
  return part.tris.map((ids,i)=>{
    const [a,b,c]=ids.map(k=>points[k]);
    const x=Math.min(a[0],b[0],c[0]),X=Math.max(a[0],b[0],c[0]);
    const y=Math.min(a[1],b[1],c[1]),Y=Math.max(a[1],b[1],c[1]);
    const z=Math.min(a[2],b[2],c[2]),Z=Math.max(a[2],b[2],c[2]);
    const t={i,x,X,y,Y,z,Z,v:[a,b,c],ids};
    if(part.group==='trim'){
      const e=sub(a,b),f=sub(b,c),g=sub(c,a),n=cross(e,f);
      t.area=norm(n);t.sides=[norm(e),norm(f),norm(g)];
      t.sign=ids.reduce((s,k)=>s+dot(n,normals[k]),0);
    }
    return t;
  });
}
// Strict crossings only. Coplanar contact and common-edge contact are ignored.
function crosses(A,B){
  if(A.x>B.X||A.X<B.x||A.y>B.Y||A.Y<B.y||A.z>B.Z||A.Z<B.z)return false;
  for(const [a,b] of [[A.v,B.v],[B.v,A.v]]){
    const u=sub(b[1],b[0]),v=sub(b[2],b[0]),n=cross(u,v);
    const d=a.map(p=>dot(sub(p,b[0]),n));
    for(let i=0;i<3;i++){
      const j=(i+1)%3;
      if(d[i]*d[j]>=0)continue;
      const t=d[i]/(d[i]-d[j]),p=sub(a[i],b[0]),step=sub(a[j],a[i]);
      const q=[p[0]+t*step[0],p[1]+t*step[1],p[2]+t*step[2]],area=dot(n,n);
      const l=dot(cross(q,v),n),r=dot(cross(u,q),n);
      if(l>0&&r>0&&l+r<area)return [q[0]+b[0][0],q[1]+b[0][1],q[2]+b[0][2]];
    }
  }
  return false;
}
function assess(role,lod,parts,poses,dense=false,seamsOnly=false){
  const runs=parts.trim.map(p=>({body:p.name.slice(-2),winding:p.winding,
    bones:[...new Set(p.v.flat().map(v=>poses[0].rig[v.key].name))],samples:[]}));
  for(const {id,rig} of poses){
    const surrounding=parts.surfaces.filter(p=>seamsOnly?p.group==='body':!dense||['head','body','teeth','hat'].includes(p.group)).map(p=>({...p,faces:skin(p,rig)}));
    for(const [index,p] of parts.trim.entries()){
      const faces=skin(p,rig);
      if(id==='fitting')p.base=faces;
      const base=p.base;
      const row={id,faces:faces.length,flipped:0,collapsed:0,self:dense?null:0,max:1,min:1,hits:{}};
      for(const a of faces){
        const rest=base[a.i];
        assert(rest.area>1e-10&&a.sides.every(Number.isFinite));
        if(a.sign<=0)row.flipped++;
        if(a.area/rest.area<.1)row.collapsed++;
        for(let j=0;j<3;j++){
          const f=a.sides[j]/rest.sides[j];
          if(f>row.max){row.max=f;row.worst=a.i}
          if(f<row.min)row.min=f;
        }
        if(dense)continue;
        for(let j=0;j<a.i;j++){
          const b=faces[j];
          if(b.y>a.Y||b.Y<a.y||b.x>a.X||b.X<a.x||a.ids.some(k=>b.ids.includes(k)))continue;
          if(crosses(a,b))row.self++;
        }
      }
      const coat=surrounding.find(part=>part.name===p.name).faces;
      for(const {name,group,faces:external} of surrounding){
        if(group==='body'&&((dense&&!seamsOnly)||p.name!==name))continue;
        const hit=new Map();
        for(const b of external)for(const a of faces){
          if(a.y>b.Y||a.Y<b.y||a.x>b.X||a.X<b.x||a.z>b.Z||a.Z<b.z)continue;
          const point=crosses(a,b);
          if(point)hit.set(a.i,{point,outer:b.i});
        }
        if(hit.size>(row.hits[group]?.count||0)){
          const data={count:hit.size,part:name,first:hit.keys().next().value};
          if(seamsOnly)data.nativeTriangle=hit.values().next().value.outer;
          if(['head','arms','cuffs','hands'].includes(group)){
            const native=[],touched=new Set();
            for(const b of external)for(const a of coat){
              if(a.y>b.Y||a.Y<b.y||a.x>b.X||a.X<b.x||a.z>b.Z||a.Z<b.z)continue;
              const point=crosses(a,b);
              if(point){native.push(point);touched.add(b.i)}
            }
            const cuts=[...hit.values()];
            data.native=touched.size;
            data.shared=cuts.filter(h=>touched.has(h.outer)).length;
            const mm=cuts.map(h=>Math.round(1000*Math.min(...native.map(p=>norm(sub(h.point,p))))));
            data.near=mm.filter(d=>d<=12).length;
            data.maxDistance=native.length?Math.max(...mm):null;
          }
          row.hits[group]=data;
        }
      }
      const location=i=>{
        const t=base[i];
        return {tri:i,xyz:t.v[0].map((_,j)=>Math.round((t.v[0][j]+t.v[1][j]+t.v[2][j])*1000/3)*(j?1:-1)),
          joints:[...new Set(t.ids.flatMap(k=>p.v[k].map(v=>v.key)))]};
      };
      if(row.worst!==undefined)row.worst=location(row.worst);
      for(const entry of Object.values(row.hits))entry.first=location(entry.first);
      row.max=rounded(row.max);row.min=rounded(row.min);
      runs[index].samples.push(row);
    }
  }
  return {role,lod,runs};
}
function summary(results,dense){
  const rows=[];
  for(const {role,lod,runs} of results)for(const run of runs)for(const s of run.samples){
    if(s.id!=='fitting')rows.push({...s,role,lod,body:run.body});
  }
  const worst=rows.reduce((a,b)=>a.max>=b.max?a:b);
  const count=key=>rows.filter(s=>s.hits[key]).length;
  return {scope:dense?'Every stored frame, head/teeth/hat crossings and stretch only':'Sampled frames, all body parts and self crossings',
    clips:new Set(rows.map(r=>r.id.split('#')[0])).size,frames:new Set(rows.map(r=>r.id)).size,fits:rows.length,
    head:count('head'),hat:count('hat'),teeth:count('teeth'),flipped:rows.filter(s=>s.flipped).length,
    collapsed:rows.filter(s=>s.collapsed).length,self:dense?null:rows.filter(s=>s.self).length,
    peak:{ratio:worst.max,role:worst.role,lod:worst.lod,coat:worst.body,pose:worst.id}};
}
function inspectFits(count,dense,all,seamsOnly){
  assert(Number.isInteger(count)&&count>0);
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  const {m,rig}=sources(game),motions=samples(rig,count,dense||all),{meshes,report}=coats(game),results=[];
  for(const role of ['captain','ensign'])for(let lod=1;lod<=4;lod++){
    const old=parse(m.get(stock(role,lod))),b=meshes.get(output(role,lod));
    results.push(assess(role,lod,decoded(b,old,rig),motions[role],dense,seamsOnly));
  }
  return {report,results};
}
// Fast, coat-only iteration. The release check always runs the full audit.
function seams(){return inspectFits(1,true,true,true).results}
function audit(count=4,dense=false,all=false){
  const {report,results}=inspectFits(count,dense,all,false);
  const total=summary(results,dense);
  if(all&&!dense)total.scope='Every stored frame, all body parts and self crossings';
  return {report,results,summary:total};
}
module.exports={audit,samples,seams};
if(require.main===module){
  const {report,results,summary}=audit();
  console.log(JSON.stringify(summary));
  for(const {role,lod,runs} of results){
    const signature=report.find(e=>e.role===role&&e.lod===lod).sha256.slice(0,8);
    for(const r of runs){
      const worst=r.samples.reduce((a,b)=>a.max>b.max?a:b);
      const max=k=>Math.max(...r.samples.map(row=>row[k]||row.hits[k]?.count||0));
      console.log(role,lod,r.body,signature,'winding',r.winding,'stretch',worst.max,worst.id,'flips',max('flipped'),'self',max('self'),
        ['head','teeth','hat','hands','cuffs','arms','legs','body'].map(k=>k+'='+max(k)).join(' '));
    }
  }
}
