'use strict';
// Test only the supplied trial's rigid display triangles. Reflections, rigging,
// moving gun models, crew and engine hit boxes are outside this computation.
const assert=require('node:assert/strict');
const {dot,sub,cross,len2,gap2}=require('../spatial.cjs');
function decodeDisplay(buf,allowPanels,installed=false,observe=null){
  let at=0;
  const n=(max=1000000)=>{const v=buf.readUInt32LE(at);at+=4;assert(v<=max);return v;};
  const f=()=>{const v=buf.readFloatLE(at);at+=4;assert(Number.isFinite(v));return v;};
  const text=()=>{
    const size=buf.readUInt16LE(at)*2;at+=2;
    assert(size<=1024&&at+size<=buf.length);
    at+=size;return buf.toString('utf16le',at-size,at);
  };
  const faces=[],damage=[],panels=[],maps=new Set();
  const layers={skin:[],linings:[],iron:[],lips:[],chips:[]},uvBounds={},hardware=[];
  let vertices=0;
  function mesh(layout,output=null,material=null,texture=null){
    const size=n(100000),begin=at;
    assert(size>0&&at+size*layout*4<=buf.length);
    const points=[],uv=[];
    const start=hardware.length;
    for(let i=0;i<size;i++){
      const pos=at;
      const p=[f(),f(),f()];
      assert(p.every(x=>Math.abs(x)<120));
      if(output)points.push(p);
      if(material){
        const u=buf.readFloatLE(pos+24),v=buf.readFloatLE(pos+28);
        assert(u>0&&u<1/3&&v>0&&v<1);
        const layer=v<.64?'skin':v>.966?'chips':v>=.918?'lips':v>=.85?'iron':'linings';
        uv.push({u,v,layer});
        if(layer==='iron'||layer==='lips')hardware.push({...material,p,layer,pos:pos+4});
      }
      at+=(layout-3)*4;
    }
    const sphere=layout===20?[f(),f(),f(),f()]:null;
    for(let j=start;j<hardware.length;j++)hardware[j].sphere=sphere;
    const count=n();
    assert(count%3===0&&at+count*4<=buf.length);
    if(output){
      vertices+=size;
      assert(vertices<=300000);
      assert(output.length+count/3<100000);
    }
    for(let j=0;j<count;j+=3){
      const a=n(size-1),b=n(size-1),c=n(size-1);
      if(output)output.push([points[a],points[b],points[c]]);
      if(output===damage&&!installed){
        const key=uv[a].layer;
        // The local refit atlas reserves separate horizontal strips. A
        // triangle crossing strips would invalidate the layer comparison.
        assert(uv[b].layer===key&&uv[c].layer===key);
        layers[key].push(output.at(-1));
        const span=uvBounds[key]??={left:1,right:0,top:1,bottom:0};
        for(const {u,v} of [uv[a],uv[b],uv[c]]){
          span.left=Math.min(span.left,u);span.right=Math.max(span.right,u);
          span.top=Math.min(span.top,v);span.bottom=Math.max(span.bottom,v);
        }
      }
    }
    if(observe&&output===faces)observe({texture,points,begin,sphere});
    return {triangles:count/3,sphere};
  }
  const groups=n(installed?230:120);
  for(let i=0;i<groups;i++){
    const role=text();
    const panel=role==='damage';
    assert(role==='display'||role==='reflection'||allowPanels&&panel);
    assert.equal(n(0xffffffff),0x12345678);
    assert.equal(n(),4);
    const name=text(),textures=[];
    if(panel)assert.match(name,installed?/^damage_panel(s_motif_britain)?_[0-9]+$/:/^damage_panel_[0-9]{2}$/);
    else assert.equal(name,'compound');
    for(let k=0;k<4;k++){
      if(k<3)at++;
      const key=text();textures.push(key);maps.add(key);
    }
    for(const width of [1,4]){
      const count=n(64);
      for(let k=0;k<count;k++){text();for(let j=0;j<width;j++)f();}
    }
    const side=allowPanels&&!installed&&/^gnwr_side[1-3]_diffuse$/.test(textures[0]);
    if(installed)assert([1,3,4].includes(n()));
    else assert.equal(n(),side?3:1);
    assert.equal(n(),1);
    const meta=mesh(20,role==='display'?faces:panel?damage:null,side?{role,name,texture:textures[0]}:null,textures[0]);
    if(panel){
      assert(installed||side);
      panels.push({name,texture:textures[0],...meta});
    }
  }
  for(let i=0;i<6;i++)f();
  mesh(6);mesh(6);
  assert.equal(at,buf.length);
  assert(faces.length>0);
  if(installed){
    assert.equal(groups,230);
    assert.equal(faces.length,19278);assert.equal(damage.length,1809);
  }
  return {faces,damage,panels,vertices,maps,layers,uvBounds,hardware};
}
// The British reference has its own panel names and atlas. It never enters
// the Swedish refit code or relaxes the checks on a custom pack.
function reference(buf){
  const {faces,damage}=decodeDisplay(buf,true,true);
  return faces.concat(damage);
}
function display(buf,observe=null){return decodeDisplay(buf,false,false,observe).faces;}
function panelMesh(buf){return decodeDisplay(buf,true);}
// A triangle dilated by the radius consists of the normal prism through its
// interior and three circular edge sweeps with spherical ends. Clip the axis
// against the prism, then test the edges. Reversing face winding has no effect.
function contact(p,q,r,face){
  const [a,b,c]=face;
  for(let k=0;k<3;k++){
    if(Math.max(a[k],b[k],c[k])<Math.min(p[k],q[k])-r-1e-9||
      Math.min(a[k],b[k],c[k])>Math.max(p[k],q[k])+r+1e-9)return false;
  }
  const u=sub(b,a),v=sub(c,a),normal=cross(u,v),area2=len2(normal);
  if(area2>0){
    const margin=r*Math.sqrt(area2);
    let lo=0,hi=1;
    const bound=(left,right)=>{
      if(left<0&&right<0)return false;
      if(left<0)lo=Math.max(lo,left/(left-right));
      if(right<0)hi=Math.min(hi,left/(left-right));
      return lo<=hi+1e-12;
    };
    const pa=sub(p,a),qa=sub(q,a),x=dot(normal,pa),y=dot(normal,qa);
    if(!bound(margin+x,margin+y)||!bound(margin-x,margin-y))return false;
    const edge=(corner,step)=>{
      const inside=cross(normal,step);
      return bound(dot(inside,sub(p,corner)),dot(inside,sub(q,corner)));
    };
    if(edge(a,u)&&edge(b,sub(c,b))&&edge(c,sub(a,c)))return true;
  }
  const limit=(r+1e-9)**2;
  return gap2(p,q,a,b)<=limit||gap2(p,q,b,c)<=limit||gap2(p,q,c,a)<=limit;
}
const LENGTH=2.55,RADII=[0,.14,.16,.18];
const angles=Array.from({length:17},(_,k)=>2*k-16);
// Positive heel lowers the selected side. Keep the illustrated axis horizontal
// in the world and rotate it back to hull coordinates. Z points toward the bow.
function direction(side,heel,bearing){
  const h=heel*Math.PI/180,b=bearing*Math.PI/180;
  return [side*Math.cos(b)*Math.cos(h),Math.cos(b)*Math.sin(h),Math.sin(b)];
}
function survey(faces,guns){
  const views=[],near=1+LENGTH*Math.sin(16*Math.PI/180);
  // For the sampled grid, neither Y nor Z can move more than length*sin(16°).
  // Expand by a full unit to include both end caps and floating point error.
  for(const g of guns){
    const p=[g.x,g.y+.6,g.z],side=Math.sign(g.x),r=RADII[g.deck];
    assert(side&&r>0);
    const nearby=faces.filter(([a,b,c])=>
      Math.max(a[2],b[2],c[2])>=p[2]-near&&Math.min(a[2],b[2],c[2])<=p[2]+near&&
      Math.max(a[1],b[1],c[1])>=p[1]-near&&Math.min(a[1],b[1],c[1])<=p[1]+near&&
      Math.max(a[0]*side,b[0]*side,c[0]*side)>=Math.abs(p[0])-r-1e-6);
    let grid='';
    for(const heel of angles)for(const bearing of angles){
      const dir=direction(side,heel,bearing);
      const q=p.map((v,k)=>v+dir[k]*LENGTH);
      let result=0;
      for(const t of nearby){
        if(!contact(p,q,r,t))continue;
        result=1;
        if(contact(p,q,0,t)){result=2;break;}
      }
      grid+=result;
    }
    views.push({id:g.id,deck:g.deck,side,grid});
  }
  return {angles,views,faces:faces.length,radii:RADII,length:LENGTH};
}
module.exports={display,panelMesh,gap2,contact,direction,survey,reference};
