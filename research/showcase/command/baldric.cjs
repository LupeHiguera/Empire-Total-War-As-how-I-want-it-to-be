'use strict';
// Tailor a belt to each individual coat. Intersect the posed coat with
// parallel planes across the torso, then take the outer cloth envelope.
// The result is a second set of weighted triangles within the same body part.
const assert=require('node:assert/strict');
const {pose,add,dot,unit,cross}=require('../rig.cjs');
const {parse}=require('../native-dress.cjs');
const {collisions}=require('./clearance.cjs');
const {catalog}=require('../../animation/audit.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const fs=require('node:fs');
const stems={captain:'euro_officer1',ensign:'euro_officer_mid'};
const standing='animations\\men\\campaign\\cam_officer_on_foot\\cam_o_stand.anim';
const output=(role,lod)=>'unitmodels\\svea_upl_'+role+'_lod'+lod+'.variant_weighted_mesh';
const stock=(role,lod)=>'unitmodels\\'+stems[role]+'_lod'+lod+'.variant_weighted_mesh';
function sources(game){
  const handles=[],keys=new Set([standing]);
  for(const k of Object.keys(stems))for(let lod=1;lod<=4;lod++)keys.add(stock(k,lod));
  try{
    const m=new Map(catalog(require('../../../build.cjs'),game,['models','anim'],handles,k=>keys.has(k)).map(r=>[r.key,r.read()]));
    assert.equal(m.size,9);
    assert.equal(digest(JSON.stringify([...m].map(([k,b])=>[k,digest(b)]).sort())),
      'db984e7841105181305640ffede97044a74a33928a1fca4b5863859b41c80ac9','Recheck command fit on this installation');
    return {m,rig:pose(m.get(standing))};
  }finally{handles.forEach(fd=>fs.closeSync(fd));}
}
const sub=(a,b)=>add(a,b,-1);
const scale=(a,k)=>a.map(x=>x*k);
const mirror=([x,y,z])=>[-x,y,z];
const local=(joint,v)=>joint.axes.map(axis=>dot(axis,mirror(v)));
const world=(joint,v)=>joint.axes.reduce((p,a,i)=>add(p,a,v[i]),[0,0,0]);
const mix=(a,b,t)=>add(a,sub(b,a),t);
function read(mesh,part,rig){
  const read3=i=>[0,4,8].map(j=>mesh.readFloatLE(i+j));
  const vertices=part.offsets.map(at=>{
    const w=Array(rig.length).fill(0),count=mesh.readUInt32LE(at+32);
    let p=[0,0,0];
    assert(count===1||count===2);
    for(let j=0;j<count;j++){
      const i=at+36+j*32,id=mesh.readUInt32LE(i),bone=rig[id],weight=mesh.readFloatLE(i+28);
      w[id]+=weight;
      p=add(p,add(world(bone,read3(i+4)),bone.o),weight);
    }
    return {p:mirror(p),w};
  });
  const triangles=Array.from({length:part.ni/3},(_,i)=>[0,1,2].map(j=>vertices[part.indices.readUInt32LE(i*12+j*4)]));
  return {vertices,triangles};
}
function between(a,b,t){
  return {p:mix(a.p,b.p,t),w:mix(a.w,b.w,t)};
}
function normalWeights([x,y,z]){
  // A continuous two-joint blend follows the native rings at the waist and
  // the base of the shoulder. The rear of the coat rises at the waist.
  const keys=[0,6,10,13],height=[1.112-z*.052,1.248-z*.059,1.34,1.46];
  if(y<=height[0]){
    const f=Math.min(1,Math.max(0,(1.085-y)/.095))*Math.min(1,Math.max(0,(Math.abs(x)-.115)/.085));
    return f>0?[[0,1-.125*f],[x>0?4:5,.125*f]]:[[0,1]];
  }
  for(let i=1;i<4;i++)if(y<height[i]){
    const u=(y-height[i-1])/(height[i]-height[i-1]);
    return [[keys[i-1],1-u],[keys[i],u]].filter(([,w])=>w>0);
  }
  const lift=Math.min(1,Math.max(0,(y-height[3])/.108));
  const w=lift*Math.min(.965,Math.max(0,(Math.abs(x)-.051)*8.15));
  return w>0?[[13,1-w],[x>0?14:17,w]]:[[13,1]];
}
const cross2=([x,y],[u,v])=>x*v-y*u;
function hull(points){
  const sorted=points.sort((a,b)=>a.q[0]-b.q[0]||a.q[1]-b.q[1]);
  const half=list=>{
    const side=[];
    for(const p of list){
      while(side.length>1){
        const a=side.at(-2).q,b=side.at(-1).q;
        if(cross2(sub(b,a),sub(p.q,b))>1e-9)break;
        side.pop();
      }
      side.push(p);
    }
    return side.slice(0,-1);
  };
  const ring=[...half(sorted),...half(sorted.slice().reverse())];
  assert(ring.length>4);
  return ring;
}
function cut(triangles,side,off){
  const slope=side>0? .022:1.35;
  const axis=unit([side,slope,0]),band=unit([-side*slope,1,0]);
  const origin=add([0,side>0?1.141:1.384,-.008],band,off);
  const points=[];
  for(const tri of triangles){
    for(let i=0;i<3;i++){
      const a=tri[i],b=tri[(i+1)%3],da=dot(sub(a.p,origin),band),db=dot(sub(b.p,origin),band);
      if((da>0)===(db>0))continue;
      const c=between(a,b,da/(da-db));
      if(c.p[1]<.72)continue;
      const v=sub(c.p,origin);c.q=[dot(v,axis),v[2]];
      points.push(c);
    }
  }
  const shell=hull(points);
  return angle=>{
    const ray=[Math.sin(angle),Math.cos(angle)];
    for(let i=0;i<shell.length;i++){
      const a=shell[i],b=shell[(i+1)%shell.length],d=sub(b.q,a.q);
      const den=cross2(ray,d);
      if(Math.abs(den)<1e-8)continue;
      const r=cross2(a.q,d)/den,t=cross2(a.q,ray)/den;
      if(r<=0||t< -1e-6||t>1+1e-6)continue;
      const v=between(a,b,t);
      const n=unit(add(scale(axis,ray[0]),[0,0,ray[1]]));
      // Offset from the coat by a few millimetres. No idle-world coordinates
      // survive export; inverse bone bases bind the vertex to the wearer.
      v.p=add(v.p,n,.002);
      v.outward=n;
      return v;
    }
    throw Error('Open strap section');
  };
}
// A separate low-poly, slightly domed gorget. The gilt plate and small
// symbolic crown are original designs. Follow the upper spine, not the head.
function gorget(vertices,triangles,lod){
  const cols=[16,12,10,6][lod-1],rows=[5,4,3,2][lod-1],base=vertices.length;
  for(let i=0;i<=cols;i++)for(let j=0;j<=rows;j++){
    const s=i/cols,v=j/rows,k=s*2-1,t=k*k;
    const x=.079*k*(1-.025*v);
    const top=1.552+.039*t,depth=.079-.06*t;
    const y=top-depth*v,z=.151+(lod>=3? .004:0)+.51*(1.55-y)-.023*t+.0035*Math.sin(Math.PI*v);
    const n=unit([.48*k,.40,1]),across=unit(cross([0,1,0],n)),down=cross(n,across);
    vertices.push({p:[x,y,z],n,t:across,b:down,
      uv:[(616+48*s)/1024,(812+40*v)/1024],weights:[[13,.84],[10,.16]]});
    if(i>0&&j>0){
      const c=base+i*(rows+1)+j,a=c-rows-2,b=a+1,d=c-1;
      triangles.push([a,b,d],[b,c,d]);
    }
  }
}
function tape(surface,lod,role){
  const n=[56,44,36,28][lod-1],width=[4,3,2,2][lod-1],side=role==='captain'?1:-1;
  const vertices=[],triangles=[],centre=cut(surface.triangles,side,0);
  for(let k=0;k<=width;k++){
    const s=k/width,sample=cut(surface.triangles,side,(s-.5)*(role==='captain'? .07:.08));
    for(let j=0;j<n;j++){
      const angle=2*Math.PI*j/n,edge=sample(angle),sine=Math.sin(angle);
      // The same flat cut leaves the belt unnaturally wide across a hip.
      // Follow the body and draw both edges in gently at each turn.
      const takeUp=side>0?0:(sine<0? .47:.27)*Math.pow(sine,4);
      const v=between(edge,centre(angle),takeUp);
      v.outward=edge.outward;
      v.uv=[(528+64*s)/1024,(832+12*Math.sin(6*Math.PI*j/n))/1024];
      v.weights=normalWeights(v.p);
      vertices.push(v);
    }
  }
  const get=(j,k)=>k*n+((j+n)%n);
  function bases(){
    for(let k=0;k<=width;k++)for(let j=0;j<n;j++){
      const i=get(j,k),v=vertices[i];
      const across=sub(vertices[get(j,Math.min(k+1,width))].p,vertices[get(j,Math.max(0,k-1))].p);
      const along=sub(vertices[get(j+1,k)].p,vertices[get(j-1,k)].p);
      v.n=unit(cross(across,along));
      if(dot(v.n,v.outward)<0)v.n=scale(v.n,-1);
      v.t=unit(across);v.b=unit(cross(v.n,v.t));
    }
  }
  bases();
  for(let k=0;k<width;k++)for(let j=0;j<n;j++){
    const i=get(j,k);
    triangles.push([i,get(j+1,k),get(j,k+1)],[get(j+1,k),get(j+1,k+1),get(j,k+1)]);
  }
  for(const v of vertices){
    const y=v.p[1];
    // Coarser meshes bridge more of the curved waist. Ease the strap
    // where the shoulder rolls over the coat in flag and guard motions.
    const spare=Math.max(lod-2,0)*.0026;
    const ease=Math.min(1,Math.max(0,(y-1.37)/.12));
    const clearance=side>0? .010+lod*.0007+spare:.010+spare+.005*Math.min(1,Math.max(0,(1.41-y)/.18))+.005*ease;
    v.p=add(v.p,v.n,clearance);
    const outerShoulder=v.p[1]>1.50&&side*v.p[0]>.135;
    v.push=unit(add(add(v.n,v.outward,.4),[side,0,0],outerShoulder? .85:0));
  }
  const cloth=triangles.map(t=>t.map(i=>vertices[i]));
  for(let step=0;step<10;step++){
    const hits=collisions(surface.triangles,cloth);
    if(!hits.length)break;
    const shift=new Float32Array(vertices.length);
    for(const {trim} of hits)for(const i of triangles[trim]){
      const j=i%n,k=Math.floor(i/n);
      for(let h=Math.max(k-1,0);h<=Math.min(k+1,width);h++)for(let u=j-1;u<=j+1;u++){
        const f=get(u,h);
        shift[f]=Math.max(shift[f],.004/(1+Math.abs(h-k)+Math.abs(u-j)));
      }
    }
    for(let i=0;i<shift.length;i++)if(shift[i]){
      const v=vertices[i];v.p=add(v.p,v.push,shift[i]);
    }
  }
  for(const v of vertices){
    const [x,y,z]=v.p;
    if(role==='ensign'){
      const top=Math.max(0,Math.min(1,(y-1.49)/.09));
      const outer=Math.max(0,Math.min(1,(-x-.09)/.08));
      const lift=top*outer;
      const front=Math.max(0,Math.min(1,(z+.04)/.09));
      v.p=add(v.p,[-.004,.009,(front-.5)*.011],lift);
      const back=Math.max(0,Math.min(1,(-z-.04)/.07));
      const high=Math.max(0,Math.min(1,(y-1.39)/.09));
      v.p[2]-=high*back*(lod===4? .019:.003);
      if(lod>=3){
        v.p[2]+=.006*high*front;
        v.p[0]+=.006*Math.max(0,Math.min(1,(x-.13)/.07));
      }
    }else if(lod>=3){
      const front=Math.max(0,Math.min(1,(-x-.09)/.08));
      v.p=add(v.p,v.outward,.004*front+.0045);
      if(lod===4&&z>0){
        // The low-detail coat skirt is leg-weighted. Raise the belt over
        // that hip so the advancing thigh in the sword thrust clears it.
        const hip=front*Math.min(1,z/.08);
        v.p[1]+=.032*hip;
      }
    }
  }
  // Project final lighting bases onto the eased surface.
  bases();
  if(role==='captain')gorget(vertices,triangles,lod);
  return {vertices,triangles};
}
function u32(n){const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
function encode(v,rig){
  const buf=Buffer.alloc(52+v.weights.length*32);
  const first=rig[v.weights[0][0]];
  const f=(offset,vs)=>vs.forEach((x,k)=>{assert(Number.isFinite(x));buf.writeFloatLE(x,offset+4*k)});
  f(0,[...v.uv,...local(first,v.t),...local(first,v.b)]);
  buf.writeUInt32LE(v.weights.length,32);
  let total=0;
  for(const [j,[index,w]] of v.weights.entries()){
    const bone=rig[index],start=36+j*32;
    assert([0,4,5,6,10,13,14,16,17].includes(index)&&w>0&&w<=1);
    buf.writeUInt32LE(index,start);
    f(start+4,[...local(bone,sub(v.p,mirror(bone.o))),...local(bone,v.n),w]);
    total+=w;
  }
  assert(Math.abs(total-1)<1e-5);
  return buf;
}
function addTrim(mesh,part,rig,role,lod){
  const surface=read(mesh,part,rig);
  const {vertices,triangles}=tape(surface,lod,role);
  const extra=vertices.map(v=>encode(v,rig)),indices=[];
  for(const tri of triangles){
    const [a,b,c]=tri.map(i=>vertices[i]);
    const n=cross(sub(b.p,a.p),sub(c.p,a.p));
    assert(Math.hypot(...n)>1e-9);
    // Mirroring for the plate reverses the native mesh winding.
    if(dot(n,add(a.n,add(b.n,c.n)))>0)tri.reverse();
    for(const v of tri)indices.push(u32(part.nv+v));
  }
  const nv=part.nv+vertices.length,ni=part.ni+indices.length;
  const entry=Buffer.concat([part.entry.subarray(0,-8),u32(nv),u32(ni)]);
  const body=Buffer.concat([u32(nv),part.vertices,...extra,u32(ni),part.indices,...indices]);
  return {entry,body};
}
function tailor(mesh,rig,role,lod){
  const {header,parts}=parse(mesh);
  const list=[...parts].map(([name,part])=>name.includes('_body')?addTrim(mesh,part,rig,role,lod):part);
  const out=Buffer.concat([header,u32(list.length),...list.map(p=>p.entry),...list.map(p=>p.body),u32(0)]);
  const again=parse(out);assert(again.header.equals(header));
  const report=[];
  for(const [name,part] of parts){
    const b=again.parts.get(name);
    if(name.includes('_body')){
      assert(b.vertices.subarray(0,part.vertices.length).equals(part.vertices));
      assert(b.indices.subarray(0,part.indices.length).equals(part.indices));
      const errors=read(out,b,rig).vertices.slice(part.nv).map(v=>v.p.every(Number.isFinite));
      assert(errors.length&&errors.every(Boolean));
      report.push({body:name,triangles:(b.ni-part.ni)/3});
    }else assert(b.entry.equals(part.entry)&&b.body.equals(part.body));
  }
  assert.equal(report.length,2);
  return {bytes:out,report};
}
function coats(game){
  const {m,rig}=sources(game),meshes=new Map(),report=[];
  for(const role of Object.keys(stems))for(let lod=1;lod<=4;lod++){
    const {bytes,report:parts}=tailor(m.get(stock(role,lod)),rig,role,lod);
    meshes.set(output(role,lod),bytes);report.push({role,lod,parts,size:bytes.length,sha256:digest(bytes)});
  }
  return {meshes,report};
}
module.exports={coats,read,sources,output,stock,stems,tailor};
