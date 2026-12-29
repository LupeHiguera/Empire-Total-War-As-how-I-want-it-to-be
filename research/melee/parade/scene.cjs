'use strict';
const assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const {cursor}=require('../fitted/fit.cjs');
const {render}=require('../../showcase/raster.cjs');
const W=720,H=412;
const figures=[
  ['gren',3,1,1,-1.67],['rank',1,2,1,-.56],['rank',2,1,2,.56],['rank',4,3,1,1.67]
];
const band=[['drum',1,1,1,-.72],['fife',3,1,1,.72]];
const rad=Math.PI/180;
function parts(mesh,head,hat,coat){
  const {u,s,f,vec,skip,props}=cursor(mesh);
  assert.equal(u(),0x12345678);assert.equal(u(),1);props();
  const src=Array.from({length:u()},()=>({name:s(),count:u(),num:u()})),selected=[];
  for(const {name,count,num} of src){
    const variant=/head/i.test(name)?head:/hat/i.test(name)?hat:/(arms|legs|body|cuffs)/i.test(name)?coat:1;
    const use=variant===Number(name.match(/\d+$/)?.[0]||1);
    assert.equal(u(),count);const vertices=[];
    for(let j=0;j<count;j++){
      if(!use){skip(32);skip(32*u()+16);continue}
      const uv=[f(),f()],t=vec(),b=vec(),weights=Array.from({length:u()},()=>({id:u(),p:vec(),n:vec(),w:f()}));
      skip(16);vertices.push({uv,t,b,weights});
    }
    assert.equal(u(),num);
    if(!use)skip(4*num);
    else selected.push({name,vertices,indices:Array.from({length:num},u)});
  }
  for(const label of ['head','hat','hands','body','legs','arm'])assert.equal(selected.filter(p=>p.name.toLowerCase().includes(label)).length,1,label);
  return selected;
}
function actor(wardrobe,[id,head,hat,coat,x]){
  const {body,kit,cloth,metal}=wardrobe[id];
  const groups=parts(body,head,hat,coat).map(part=>({...part,pigment:cloth}));
  for(const part of kit)groups.push({...part,pigment:metal});
  return {id,x,groups};
}
function camera(music,frame){
  const theta=(music?11:-24)*rad,elevation=(music?2:7)*rad;
  const a=Math.cos(theta),b=Math.sin(theta),c=Math.cos(elevation),s=Math.sin(elevation);
  // Ease the camera's tracking motion out as the feet settle. Ground lines
  // stay in world coordinates, so the line moves past fixed distance marks.
  const phase=Math.min(26,Math.max(0,frame-20))/26;
  const travel=(Math.min(20,frame)*1.929/20+1.08*(2*phase-phase*phase));
  const look=music?0:travel*.69+.74;
  const scale=music?184:125,cy=music?1.02:1.34;
  const turn=(v,point=true)=>{
    const z=v[2]-(point?look:0),depth=a*z-b*v[0];
    return [a*v[0]+b*z,c*v[1]-s*depth,s*v[1]+c*depth];
  };
  const screen=p=>{const [x,y]=turn(p);return [W/2+scale*x,H/2-(y-cy)*scale]};
  return {turn,screen,scale,cy};
}
function skin(group,bones,out){
  const vertices=group.vertices.map(({uv,t,b,weights})=>{
    const v=[0,0,0,uv[0],uv[1],0,0,0,0,0,0,0,0,0];
    for(const {id,p,n,w} of weights){
      const {o,axes:[x,y,z]}=bones[id];
      for(let j=0;j<3;j++){
        v[j]+=w*(o[j]+p[0]*x[j]+p[1]*y[j]+p[2]*z[j]);
        v[j+5]+=w*(n[0]*x[j]+n[1]*y[j]+n[2]*z[j]);
      }
    }
    const [x,y,z]=bones[weights[0].id].axes;
    for(let j=0;j<3;j++){
      v[j+8]=t[0]*x[j]+t[1]*y[j]+t[2]*z[j];
      v[j+11]=b[0]*x[j]+b[1]*y[j]+b[2]*z[j];
    }
    return v;
  });
  const indices=group.indices;
  for(let i=0;i<indices.length;i+=3){
    const tri=[vertices[indices[i]],vertices[indices[i+1]],vertices[indices[i+2]]];
    tri.pigment=group.pigment;out.push(tri);
  }
  return vertices;
}
function stage(g,cam,music){
  const sky=g.createRadialGradient(365,158,0,355,193,460);
  sky.addColorStop(0,'#95a5ab');sky.addColorStop(.52,'#71848b');sky.addColorStop(1,'#324852');
  g.fillStyle=sky;g.fillRect(0,0,W,H);
  const grad=g.createLinearGradient(0,220,0,H);
  grad.addColorStop(0,'#34465200');grad.addColorStop(.51,'#3d525a38');grad.addColorStop(1,'#223039ad');
  g.fillStyle=grad;g.fillRect(0,0,W,H);
  if(music)return;
  const line=(p,q)=>{
    const a=cam.screen(p),b=cam.screen(q);
    g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke();
  };
  const fade=g.createLinearGradient(0,290,0,H);
  fade.addColorStop(0,'#f6e9cc00');fade.addColorStop(.54,'#f6e9cc38');fade.addColorStop(1,'#f6e9cc21');
  g.strokeStyle=fade;g.lineWidth=.67;
  for(let i=-10;i<16;i++){line([i,0,-10],[i,0,13]);line([-13,0,i],[13,0,i])}
}
function ellipse(g,p,w,h,alpha){
  g.save();g.translate(...p);g.scale(w,h);
  const grad=g.createRadialGradient(0,0,0,0,0,1);
  grad.addColorStop(0,'rgba(7,18,23,'+alpha+')');grad.addColorStop(.54,'rgba(7,18,23,'+alpha*.43+')');
  grad.addColorStop(1,'rgba(7,18,23,0)');
  g.fillStyle=grad;g.fillRect(-1,-1,2,2);g.restore();
}
function compose(source){
  const groups={line:figures.map(a=>actor(source.wardrobe,a)),band:band.map(a=>actor(source.wardrobe,a))};
  const canvas=createCanvas(W,H),g=canvas.getContext('2d');
  return (scene,f)=>{
    const music=scene==='band',cam=camera(music,f),tris=[];
    stage(g,cam,music);
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    for(const [index,{id,x,groups:parts}] of groups[music?'band':'line'].entries()){
      const track=music?(id==='drum'?source.drum:source.flute):scene==='ripple'?source.ripple[index]:source.line;
      const {rig}=track.frames[f];
      const bones=rig.map(({o,axes})=>({
        o:cam.turn([o[0]+x,o[1],o[2]]),axes:axes.map(v=>cam.turn(v,false))
      }));
      const foot=(i,j)=>{const p=rig[i].o,q=rig[j].o;return cam.screen([(p[0]+q[0])/2+x,0,(p[2]+q[2])/2])};
      ellipse(g,foot(11,12),cam.scale*.67,cam.scale*.094,.34);
      for(const [i,j] of [[11,15],[12,18]]){
        const a=Math.max(.06,.72-Math.max(0,rig[i].o[1]-.07)*5);
        ellipse(g,foot(i,j),cam.scale*.143,cam.scale*.033,a);
      }
      for(const part of parts){
        // Small rigid offsets for the two instrument props. The firearm
        // stays on unmodified Weapon1 throughout the shoulder transfer.
        let use=bones;
        const shift=part.name==='rigid_equip_euro_drum01' ? .070 : part.name==='rigid_equip_euro_flute01' ? .020 : 0;
        if(shift){
          use=bones.slice();
          const {axes,o}=bones[part.bone];
          use[part.bone]={axes,o:o.map((n,i)=>n+cam.turn([0,0,shift],false)[i])};
        }
        const verts=skin(part,use,tris);
        for(const v of verts){
          const sx=W/2+v[0]*cam.scale,sy=H/2-(v[1]-cam.cy)*cam.scale;
          left=Math.min(left,sx);right=Math.max(right,sx);top=Math.min(top,sy);bottom=Math.max(bottom,sy);
        }
      }
    }
    const sampling=1.25;
    const frame=render(tris,{}, {w:W*sampling,h:H*sampling,zoom:cam.scale*sampling,cy:cam.cy});
    g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
    g.drawImage(frame,0,0,W,H);
    const clearance=Math.min(left,top,W-right,H-bottom);
    return {canvas,clearance};
  };
}
module.exports={W,H,compose};
