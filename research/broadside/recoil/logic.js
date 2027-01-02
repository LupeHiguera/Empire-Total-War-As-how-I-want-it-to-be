'use strict';
// Shared by the report generator, numerical checks and offline viewer.
const Recoil=(()=>{
  function encode(frames){
    const out=[];
    for(let i=0;i<frames.length;i++){
      const a=frames[i];
      if(!a.length)continue;
      const previous=out.at(-1);
      if(previous&&previous[1]===i-1&&previous.length===a.length+2&&a.every((v,k)=>v===previous[k+2]))
        previous[1]=i;
      else out.push([i,i,...a]);
    }
    return out;
  }
  function expand(sequence,count){
    const frames=Array.from({length:count},()=>[]);
    for(const [a,b,...ranges] of sequence)for(let i=a;i<=b;i++)frames[i]=ranges;
    return frames;
  }
  function contains(limits,at,start=0){
    for(let i=start;i<limits.length;i+=2)if(at>=limits[i]&&at<=limits[i+1])return true;
    return false;
  }
  function where(sequence,at){
    let fire=0,back=0,first=null,last=null;
    for(const row of sequence){
      if(!contains(row,at,2))continue;
      const [a,b]=row;
      if(first===null)first=a;
      last=b;
      if(a<21)fire+=Math.min(20,b)-a+1;
      if(b>20)back+=b-Math.max(a,21)+1;
    }
    return {fire,back,first,last};
  }
  function classify(sequence,at){
    const {first}=where(sequence,at);
    return first===null?0:first===0?1:first<21?2:3;
  }
  // One point in the overlap at this placement. Contact comes from the
  // exact slider bands. The rounded display coordinates never decide it.
  function witness(study,station,angle,level,i,at){
    const rows=study.pool[angle.tracks[level]];
    if(!rows.some(row=>row[0]<=i&&i<=row[1]&&contains(row,at,2)))return null;
    const id=angle.refs[level][study.groupByFrame[i]],pairs=study.marks[id];
    const x=study.models[station.weight].samples[i][3]+at/study.tickCount;
    for(let k=0;k<pairs.length;k+=8){
      const a=pairs[k]/1e9,b=pairs[k+1]/1e9;
      if(x<a-2e-9||x>b+2e-9)continue;
      const t=b===a?0:Math.max(0,Math.min(1,(x-a)/(b-a)));
      return [k+2,k+3,k+4].map(j=>(pairs[j]+t*(pairs[j+3]-pairs[j]))/1e5);
    }
    return null;
  }
  // Difference array over the slider. One blocked pose at any chosen
  // station, direction or detail level rules out that placement.
  function clearBands(study,stations,levels=[0,1,2,3]){
    const steps=study.tickCount,delta=new Int32Array(steps+2);
    const seen=new Set();
    for(const s of stations)for(const a of s.angles)for(const level of levels){
      const id=a.tracks[level];
      if(seen.has(id))continue;
      seen.add(id);
      for(const row of study.pool[id])for(let j=2;j<row.length;j+=2){
        delta[row[j]]++;delta[row[j+1]+1]--;
      }
    }
    const bands=[];
    let n=0;
    for(let i=0;i<=steps;i++){
      n+=delta[i];
      if(n!==0)continue;
      if(bands.at(-1)?.[1]===i-1)bands.at(-1)[1]=i;
      else bands.push([i,i]);
    }
    return bands;
  }
  function section(study,key,id,angle,level,frame,plan,at){
    if(at!==0||!['current','room'].includes(key)||!study.depth)return null;
    const {views,pool,lines}=study.depth;
    const run=views[id]?.[angle]?.[level].find(([a,b])=>a<=frame&&frame<=b);
    if(!run)return null;
    const cut=run[2],get=k=>{
      const data=[];
      for(const idx of pool[cut[k]])data.push(...lines.slice(idx*4,idx*4+4));
      return data;
    };
    const dir=plan?1:0,old=get(2+dir);
    return {offset:cut[dir]/1e5,points:key==='current'?old:get(4+dir),original:key==='room'?old:null};
  }
  function furnitureBand(study){
    const c=study.carriage;
    if(!c.paths)return [];
    const stations=Object.values(c.signals).map(info=>({
      angles:info.map(tracks=>({tracks:tracks.flat()}))
    }));
    return clearBands({tickCount:study.tickCount,pool:c.paths},stations,Array.from({length:12},(_,i)=>i));
  }
  // View along the bore with the stern at left on both sides of the hull.
  // The inclination and lowering are fixed from the resting sample.
  function axle(study,station,i,level,which,mode){
    const {wheels,drop}=study.heights,mount=wheels.mounts[station.id];
    const slope=mode==='slope',angle=slope?mount.roll:0;
    const lower=slope?mount.drop:mode==='centre'?drop[station.id]:0;
    const cos=Math.cos(angle),sin=Math.sin(angle);
    const rims=wheels.profiles[i][level][which],values=mount.samples[i][level];
    const pair=[0,1].map(k=>{
      const raw=rims[station.side===1?1-k:k],profile=[];
      for(let j=0;j<raw.length;j+=2){
        const z=-station.side*raw[j]/1e5,y=raw[j+1]/1e5;
        profile.push([z*cos-y*sin,y*cos+z*sin-lower]);
      }
      const gap=values[which*4+k*2+Number(slope)]/1e7-(slope?0:lower);
      return {profile,gap};
    });
    return {planks:mount.line,pair,angle,lower};
  }
  function other(hull,station){
    return hull.stations.find(s=>s.side===-station.side&&s.deck===station.deck&&Math.abs(s.z-station.z)<.002);
  }
  function status(study,stations,at,level){
    const counts=[0,0,0,0];
    for(const s of stations)for(const a of s.angles)
      counts[classify(study.pool[a.tracks[level]],at)]++;
    return counts;
  }
  const decks=['','Light','Middle','Lower'];
  const short={empire:'Empire',navy:'DarthMod',current:'Current',room:'Clearance',deck:'Lower',refit:'Refit',fittings:'Fittings'};
  const names={empire:'British · Empire',navy:'British · DarthMod',current:'Nordstjernan',
    room:'Clearance trial',deck:'Lower mounts',refit:'Swedish refit',fittings:'Raised fittings'};
  const codes=['Clear','Wide envelope','Rim envelope','Centre line'];
  const frameTime=i=>i<=20?i*50:(i-21)*50;
  const phase=i=>i<=20?'Fire':'Return';
  return {encode,expand,contains,where,classify,witness,names,short,decks,codes,frameTime,phase,clearBands,other,status,furnitureBand,section,axle};
})();
if(typeof module!=='undefined')module.exports=Recoil;
