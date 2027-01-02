'use strict';
// Measure the installed naval gun rig. The height study reads scalar summaries.
// Optional observers can also measure the rotating barrel in memory.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {header,markers,mul,rotate}=require('../animation/clips.cjs');
const {unpack}=require('../naval/pack.cjs');
const round=n=>+n.toFixed(6);
const skeleton=['cannon_base','chassis','backwheel','barrel','frontwheel'].map((name,i)=>
  ({name:'bone_'+name,parent:[-1,0,1,1,1][i]}));
const actions={STAND:'idle',STEP_FORWARD:'move_forward',STEP_BACKWARD:'move_forward',
  TURN_LEFT_45:'turn_left',TURN_RIGHT_45:'turn_right',FIRE:'fire',RETURN_TO_FIRING_POSITION:'finishfire'};
const config='animations\\battleconfiguration\\naval_cannon_fragment.txt';
const clip=name=>'animations\\engine\\navalcannon\\naval_cannon_anim_'+name+'.anim';
const weights=[3,9,12,18,24,32];
const model=w=>'Naval_Cannon_'+w+'lb';
const filename=(w,k)=>'enginemodels\\'+model(w).toLowerCase()+'_lod'+k+'.animatable_rigid_model';
const reference='rigidmodels\\naval\\2deck74\\britain_ship.rigid_naval_model';
const normalize=s=>s.toLowerCase().replaceAll('/','\\');

function fragment(buf){
  const [version,...lines]=buf.toString('utf8').trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  assert.equal(version,'version 1');
  const blend={};
  for(const line of lines){
    const m=/^([A-Z_0-9]+)\s+filename\s*=\s*"([^"]+)"(?:,\s*blend_in_time\s*=\s*(\d+\.\d+))?$/.exec(line);
    assert(m&&Object.hasOwn(actions,m[1])&&!Object.hasOwn(blend,m[1]),'Unexpected naval action');
    const key=m[1];
    assert.equal(normalize(m[2]),clip(actions[key]),'Naval action remapped');
    blend[key]=m[3]===undefined?null:Number(m[3]);
    assert(blend[key]===null||blend[key]>=0&&blend[key]<=1);
  }
  assert.deepEqual(Object.keys(blend).sort(),Object.keys(actions).sort());
  return blend;
}
function frame(b,h,f){
  const pose=[];
  for(const [i,{parent}] of h.bones.entries()){
    const off=h.p+h.stride*f+i*40;
    const row=Array.from({length:10},(_,j)=>b.readFloatLE(off+4*j));
    assert(row.every(Number.isFinite),'Non-finite transform');
    const t=row.slice(0,3),q=row.slice(3,7),len=Math.hypot(...q);
    assert(t.every(v=>Math.abs(v)<4)&&Math.abs(len-1)<.01,'Unexpected position or orientation');
    // Like the infantry audit, leave the final three values unclassified.
    const unit=q.map(v=>v/len),p=pose[parent];
    pose.push(p?{q:mul(p.q,unit),t:rotate(p.q,t).map((v,j)=>v+p.t[j])}:{q:unit,t});
  }
  return pose;
}
function marker(b,h){
  const tags=markers(b);
  let at=h.p+h.frames*h.stride;
  const count=()=>{const n=b.readUInt32LE(at);at+=4;return n;};
  const text=()=>{
    const len=b.readUInt16LE(at)*2;at+=2;
    assert(len>0&&len<=64&&at+len<=b.length);
    at+=len;return b.toString('utf16le',at-len,at);
  };
  assert.equal(count(),2);
  const positions={};
  for(let i=0;i<2;i++){
    assert.equal(count(),4);
    const k=text();
    assert(['FIRE_POSITION','FUSE_POSITION'].includes(k)&&!Object.hasOwn(positions,k));
    positions[k]=Array.from({length:3},()=>{
      const s=text();assert(/^-?\d+\.\d+$/.test(s)&&Math.abs(+s)<3);return +s;
    });
  }
  assert.equal(at,b.length);
  const [x,y,z]=positions.FIRE_POSITION;
  assert.equal(y,tags.FIRE_POSITION_Y);
  assert(x===0&&.5<y&&y<.9&&.8<z&&z<1.2);
  return {height:y,forward:z};
}
function motion(files,observe){
  const parts={};
  for(const k of new Set([...Object.values(actions),'finishfire_idle'])){
    const b=files.get(clip(k));
    assert(Buffer.isBuffer(b)&&b.length<64000,'Missing or oversized cannon clip');
    const h=header(b);
    assert.deepEqual(h.bones,skeleton);
    assert.equal(h.hz,20);
    if(k!=='fire'){
      assert.deepEqual(markers(b),{});
      assert.equal(b.length,h.p+h.frames*h.stride+4);
    }
    const rows=Array.from({length:h.frames},(_,f)=>frame(b,h,f));
    parts[k]={rows,h};
    if(observe&&['idle','fire','finishfire'].includes(k))observe(k,b,h,rows);
  }
  const fire=parts.fire,back=parts.finishfire,stand=parts.idle.rows[0];
  const tag=marker(files.get(clip('fire')),fire.h);
  const gap=(a,b)=>Math.hypot(...a[3].t.map((v,i)=>v-b[3].t[i]));
  assert(gap(stand,fire.rows[0])<.0001&&gap(stand,back.rows.at(-1))<.0001);
  assert(gap(fire.rows.at(-1),back.rows[0])<.001);
  const barrel=stand[3],axis=rotate(barrel.q,[-1,0,0]);
  assert(Math.hypot(axis[0],axis[1],axis[2]-1)<.0001,'Unexpected gun axis');
  const recoil=fire.rows.map(p=>-p[0].t[2]),returning=back.rows.map(p=>-p[0].t[2]);
  const travel=Math.max(...recoil);
  assert(Math.abs(recoil[0])<.0001&&Math.abs(returning.at(-1))<.0001);
  assert(travel>.5&&Math.abs(travel-returning[0])<.0001&&Math.abs(travel-recoil.at(-1))<.0001);
  const hz=fire.h.hz;
  const first=(a,test)=>{const i=a.findIndex(test);assert(i>=0);return i/hz;};
  const summary={tag,hz,pivot:round(barrel.t[1]),travel:round(travel),
    fire:fire.h.seconds,back:back.h.seconds,halfOut:first(recoil,x=>x>=travel/2),
    startsBack:first(returning,x=>x<=travel-.01),halfBack:first(returning,x=>x<=travel/2),
    clips:Object.keys(parts).length};
  return {barrel,summary};
}

function measure(b,barrel,observe){
  assert(Buffer.isBuffer(b)&&b.length>=20&&b.length<=350000,'Invalid animated gun');
  let p=0;
  const n=limit=>{const v=b.readUInt32LE(p);p+=4;assert(v<=limit,'Count out of bounds');return v;};
  const f=()=>{const v=b.readFloatLE(p);p+=4;assert(Number.isFinite(v));return v;};
  const text=()=>{
    const len=b.readUInt16LE(p)*2;p+=2;
    assert(len<=512&&p+len<=b.length);
    p+=len;return b.toString('utf16le',p-len,p);
  };
  assert.equal(n(4),4);
  let rim,metal;
  const carriage={};
  for(const bone of [4,2,3,1]){
    assert.equal(n(0xffffffff),0x12345678);
    assert.equal(n(4),4);
    for(const suffix of ['diffuse','normal','gloss_map']){
      assert.equal(b[p++],0);
      assert.equal(text(),(bone===3?'euro_cannon_barrel_':'naval_carriage_')+suffix);
    }
    assert.equal(text(),'');
    for(const width of [1,4])for(let j=n(64);j>0;j--){
      assert(text().length);for(let k=0;k<width;k++)f();
    }
    const size=n(4096),points=[],rest=[],indices=[];
    assert(size>0&&p+80*size<=b.length);
    for(let j=0;j<size;j++){
      const v=[f(),f(),f()];assert(v.every(x=>Math.abs(x)<3));
      p+=68;
      if(bone===3)points.push(rotate(barrel.q,v).map((x,k)=>x+barrel.t[k]));
      if(observe)rest.push(v);
    }
    const count=n(24000);
    assert(count>0&&count%3===0&&p+4*count+4<=b.length);
    const used=new Set();
    for(let j=0;j<count;j++){
      const i=n(size-1);
      used.add(i);
      if(observe)indices.push(i);
    }
    assert.equal(n(4),bone,'Unexpected rigid group binding');
    if(bone!==3){
      if(observe)carriage[bone]={points:rest,indices};
      continue;
    }
    const active=[...used].map(i=>points[i]);
    const forward=Math.max(...active.map(v=>v[2]));
    const lip=active.filter(v=>v[2]>=forward-.001);
    assert(lip.length>=6&&forward>.8&&forward<1.2);
    const mid=k=>.5*(Math.min(...lip.map(v=>v[k]))+Math.max(...lip.map(v=>v[k])));
    const height=mid(1);
    assert(Math.abs(mid(0))<.001&&height>.5&&height<.9);
    // This samples vertices close to the lip. It is an alternative radius,
    // never a bound on the complete barrel or its in-game transform.
    const radius=Math.max(...active.filter(v=>v[2]>=forward-.10).map(v=>Math.hypot(v[0],v[1]-height)));
    assert(radius>.025&&radius<.14);
    rim={height,forward,radius};
    if(observe)metal={rest,indices};
  }
  assert.equal(p,b.length,'Trailing animated gun data');
  if(observe)observe(metal.rest,metal.indices,rim,carriage);
  return rim;
}

function read(data,inspect={}){
  const {fragments,hash}=require('../../build.cjs');
  const folder=process.argv[2]||path.join(process.env['ProgramFiles(x86)'],'Steam','steamapps','common','Empire Total War','data');
  const wanted=new Set([reference,config,...[...Object.values(actions),'finishfire_idle'].map(clip)]);
  for(const w of weights)for(let i=1;i<=4;i++)wanted.add(filename(w,i));
  const pack=p=>path.join(folder,p+'.pack');
  function assets(p,db=false){
    const selected=unpack(pack(p),k=>wanted.has(normalize(k))||db&&/^db\\warscape_(?:animated|animated_lod|naval_lod)_tables\\/.test(k));
    const files=new Map();
    for(const [key,b] of selected){
      const k=normalize(key);assert(!files.has(k));files.set(k,b);
    }
    return files;
  }
  const main=assets('models',true),anim=assets('anim'),dme=assets('DME_darthmod');
  const records=[...main].filter(([name])=>name.startsWith('db\\')).map(([name,data])=>({name,data}));
  const select=(source,key,fmt,col,test)=>fragments(key,source,fmt).filter(r=>test(r.row[col])).map(r=>{
    assert.equal(r.version,0);return r.row;
  }).sort((a,b)=>a[0].localeCompare(b[0]));
  const match=s=>weights.some(w=>model(w)===s);
  const detail=src=>select(src,'warscape_animated_lod','ssfs',3,match);
  const rows=detail(records);
  assert.equal(rows.length,24);
  assert.equal(select(records,'warscape_animated','sss',0,match).length,6);
  for(const files of [data.source.patch,data.source.patch2,data.source.patch5])assert.deepEqual(detail(files),rows);
  const hull=select(records,'warscape_naval_lod','ssis',3,s=>s==='2deck74');
  assert.equal(hull.length,1);assert.equal(hull[0][2],0);assert.equal(normalize(hull[0][1]),reference);
  for(const p of ['patch','patch2','patch3','patch4','patch5']){
    if(fs.existsSync(pack(p)))assert.equal(assets(p).size,0,'Review the gun overrides in '+p);
  }
  assert.equal(dme.size,1);
  const stock=fragment(anim.get(config)),mod=fragment(dme.get(config));
  const changes=Object.keys(actions).filter(k=>mod[k]!==stock[k]);
  assert.deepEqual(changes,['STEP_FORWARD','STEP_BACKWARD','TURN_LEFT_45','TURN_RIGHT_45']);
  for(const k of changes)assert(stock[k]===.25&&mod[k]===.5);
  for(const k of ['FIRE','RETURN_TO_FIRING_POSITION','STAND'])assert.equal(mod[k],null);
  const units=fs.existsSync(pack('DME_UnitsPack'));
  if(units)assert.deepEqual(assets('DME_UnitsPack'),dme);
  const {barrel,summary}=motion(anim,inspect.motion);
  const profiles={};
  for(const w of weights){
    const lods=[];
    for(let i=1;i<=4;i++){
      const name=filename(w,i),links=rows.filter(row=>row[3]===model(w)&&normalize(row[1])===name);
      assert.equal(links.length,1);
      assert.equal(links[0][2],i===4?0:i*10);
      const bytes=main.get(name);
      const rim=measure(bytes,barrel,inspect.barrel&&((points,indices,lip,carriage)=>
        inspect.barrel(w,i,hash(bytes),points,indices,lip,carriage)));
      assert(Math.abs(rim.height-summary.tag.height)<.025&&Math.abs(rim.forward-summary.tag.forward)<.01);
      lods.push(rim);
    }
    const r=lods[0];
    profiles[w]={height:round(r.height),forward:round(r.forward),radius:round(Math.max(...lods.map(z=>z.radius))),
      spread:round(Math.max(...lods.map(z=>Math.abs(z.height-r.height))))};
  }
  const models={},gunLinks=data.source.types.filter(v=>v.row[1]==='naval_cannon'&&match(v.row[2]));
  assert.equal(gunLinks.length,11);
  const bindings=new Map();
  for(const {row:[name,,key]} of gunLinks){
    const m=/^naval_(\d+)_pounder(?:_lr)?$/.exec(name),weight=weights.find(w=>key===model(w));
    assert(m&&weight&&!bindings.has(name));
    bindings.set(name,weight);
    if(Object.hasOwn(models,m[1]))assert.equal(models[m[1]],weight);
    models[m[1]]=weight;
  }
  assert(!fragments('gun_types',data.source.db,'ssssssss').some(r=>bindings.has(r.row[0])));
  assert(!detail(data.source.db).length);
  const targets=[['empire',main.get(reference)]];
  if(fs.existsSync(pack('DME_Navy'))){
    const navy=assets('DME_Navy');
    assert.equal(navy.size,1);
    targets.push(['navy',navy.get(reference)]);
  }
  const controls=targets.map(([key,bytes])=>{
    assert(Buffer.isBuffer(bytes)&&bytes.length<=8*1024*1024);
    return {key,bytes,stamp:hash(bytes).slice(0,12)};
  });
  return {rig:{...summary,profiles,models,units,lods:rows.length,links:bindings.size,
    blend:{count:changes.length,stock:stock.STEP_FORWARD,mod:mod.STEP_FORWARD}},bindings,controls};
}
module.exports={read,measure,fragment,marker};
