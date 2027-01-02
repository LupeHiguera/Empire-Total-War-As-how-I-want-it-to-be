'use strict';
// Optional slower pass. Single worker, no rendering. Count intermediate
// times separately from the stored frames which are in the main report.
const assert=require('node:assert/strict');
const {digest}=require('../../../coordination/variant.cjs');
const {sample,position}=require('./mesh.cjs');
const {dot,len,cross,sub}=require('../motion.cjs');
const {parts,equipment}=require('./measure.cjs');
const {prepare,compare,stats,update,rounded,save,read}=require('./build.cjs');

function sweep({base,pairs},stepFor){
  const results={};
  for(const [name,clip] of Object.entries(base.clips)){
    const step=stepFor(name);
    assert([2.5,5,10].includes(step));
    const end=50*(clip.frames.length-1),s=stats(),events={};
    // Distinguish a temporary regression from an ongoing one. Frame
    // intervals are sampled observations, not continuous time bounds.
    function record(label,ms){
      const spans=events[label]??=[];
      const last=spans.at(-1);
      if(last&&last[1]+step===ms)last[1]=ms;
      else spans.push([ms,ms]);
    }
    for(let ms=step;ms<end;ms+=step){
      if(ms%50===0)continue;
      const rig=sample(clip,ms);
      const gear=equipment(base.weapons,rig,name==='anim'&&ms>=1300&&ms<3100);
      for(const [j,pair] of pairs.entries()){
        const samples=compare(pair,rig,gear);
        for(const [i,row] of samples.entries()){
          const {before,after,coverage}=row;
          update(s,row);
          const tag='L'+(j+1)+' body '+(i+1)+' ';
          if(after.mask&7)record(tag+'belt contact',ms);
          if(coverage[1].some(v=>v>0))record(tag+'coat covers centre',ms);
          for(const side of ['wide','narrow']){
            const added=after[side]&~before[side];
            if(!added)continue;
            for(const [n,label] of parts.entries())if(added&(1<<n))record(tag+side+' '+label,ms);
          }
          if((after.mask&~before.mask)&256)record(tag+'second strap and coat',ms);
        }
      }
    }
    assert.equal(s.samples,8*(end/step-end/50));
    results[name]={step,stats:rounded(s),events};
  }
  return results;
}
// The front of body 01 once folded inside out on the way into the
// kneeling reload. Inspect that corner independently of all contact tests.
// This includes the stored poses as well as intermediate samples.
function corner({base,pairs}){
  const {stock,fitted}=pairs[0],a=stock.coats[0],b=fitted.coats[0];
  const ids=a.indices.slice(3*147,3*148);
  assert.deepEqual(ids,[143,142,141]);
  function normal(part,rig){
    const [p,q,r]=ids.map(i=>position(part.vertices[i],rig));
    return cross(sub(q,p),sub(r,p));
  }
  const result={count:0,step:2.5,minimumAreaRatio:Infinity,maximumAreaRatio:0,peakDegrees:0};
  for(const key of ['gkneel_to_kreload_01','kreload','kreload_to_gkneel']){
    const clip=base.movements[key];
    for(let ms=0;ms<=50*(clip.frames.length-1);ms+=result.step){
      const r=sample(clip,ms),u=normal(a,r),v=normal(b,r);
      const cos=dot(u,v)/(len(u)*len(v)),ratio=len(v)/len(u);
      assert(Number.isFinite(cos)&&cos>0,'Fold at '+key+' '+ms+' ms');
      const angle=Math.acos(Math.min(1,cos))*180/Math.PI;
      result.count++;
      result.minimumAreaRatio=Math.min(result.minimumAreaRatio,ratio);
      result.maximumAreaRatio=Math.max(result.maximumAreaRatio,ratio);
      if(result.peakDegrees<angle)Object.assign(result,{peakDegrees:angle,key,ms});
    }
  }
  assert.equal(result.count,7523);
  assert(result.peakDegrees<50);
  return result;
}
// A new contact at one time can be an earlier or later point on a motion
// that already crossed this part. Check the same surfaces at neighbouring
// times in the original. Use a separate triangle test without the block tree.
function adjacent({base,pairs},name,{step,stats:summary,events}){
  const {sat}=require('./check.cjs');
  const {shape,posed,skin,surface}=require('./measure.cjs');
  function intersects(a,b){
    for(const p of a.all)for(const q of b.all){
      if(p.X+1e-9<q.x||p.Y+1e-9<q.y||p.Z+1e-9<q.z||
        q.X+1e-9<p.x||q.Y+1e-9<p.y||q.Z+1e-9<p.z)continue;
      if(sat(shape(p),shape(q)))return true;
    }
    return false;
  }
  const cases=new Map(),clip=base.clips[name],end=(clip.frames.length-1)*50;
  const links={count:0,previousOnly:0,nextOnly:0,both:0,within25:0};
  for(const [tag,spans] of Object.entries(events)){
    const [,level,body,which,part]=tag.match(/^L([1-4]) body ([12]) (wide|narrow) (sleeve|cuff|gun[1-6])$/);
    const {stock,fitted}=pairs[level-1],i=body-1;
    const item=part.startsWith('gun')?base.weapons[+part.at(-1)-1]:stock.outfits[i][parts.indexOf(part)];
    // Both straps change but the selected neighbour stays fixed.
    const earlier=new Map();
    function hit(ms,trial=false){
      if(ms<0||ms>end)return false;
      if(!trial&&earlier.has(ms))return earlier.get(ms);
      const rig=sample(clip,ms),model=posed(trial?fitted:stock,rig);
      const belt=which==='wide'?model.belt:model.coats[i].front;
      const answer=intersects(belt,surface(skin(item,rig),item));
      if(!trial)earlier.set(ms,answer);
      return answer;
    }
    for(const [from,to] of spans)for(let ms=from;ms<=to;ms+=step){
      assert(!hit(ms)&&hit(ms,true),'Recheck the contact with '+tag+' at '+ms);
      const left=ms-ms%50,a=hit(left),b=hit(left+50);
      assert(a||b,'Neither surrounding original pose contains this contact');
      links[a&&b?'both':a?'previousOnly':'nextOnly']++;
      links.count++;
      let dt=step;
      while(dt<=50&&!hit(ms-dt)&&!hit(ms+dt))dt+=step;
      assert(dt<=50);
      if(dt<=25)links.within25++;
      const key=[level,body,ms].join('/');
      const test=cases.get(key)??{nearest:50,muskets:new Set()};
      test.nearest=Math.min(test.nearest,dt);
      if(part.startsWith('gun'))test.muskets.add(part);
      cases.set(key,test);
    }
  }
  const list=[...cases.values()];
  assert.equal(list.length,summary.newContacts);
  const result={cases:list.length,within25:list.filter(v=>v.nearest<=25).length,
    anyMusket:list.filter(v=>v.muskets.size).length,shownMusket:list.filter(v=>v.muskets.has('gun1')).length,
    allMuskets:list.filter(v=>v.muskets.size===6).length,links};
  // Count a pose, body and detail only once even if several variants meet.
  assert.deepEqual([result.cases,result.within25,result.anyMusket,result.shownMusket,
    result.allMuskets,links.count,links.within25],name==='anim'?[32,27,0,0,0,32,27]:[63,60,40,30,19,197,194]);
  assert.deepEqual([links.previousOnly,links.nextOnly,links.both],name==='anim'?[9,23,0]:[92,105,0]);
  return result;
}
function verify(results){
  const groups=Object.entries(results);
  assert.deepEqual(groups.map(([name])=>name),['stock','A','D','E','anim','patch']);
  let samples=0,old=0,cover=0;
  for(const [name,{step,stats:s,events}] of groups){
    const throwing=name==='anim'||name==='patch';
    assert.equal(step,throwing?5:2.5);
    assert.equal(s.main[1],0);
    assert.equal(s.occluded[1],0);
    assert(s.nearestMM>.1&&s.smaller>.8&&s.larger<1.17&&s.turnDegrees<30);
    assert.equal(s.newContacts,throwing?(name==='anim'?32:63):0);
    for(const [event,spans] of Object.entries(events)){
      assert(throwing&&/^L[1-4] body [12] (wide|narrow) (sleeve|cuff|gun[1-6])$/.test(event));
      for(const [start,end] of spans)assert(start<=end&&start%50&&end%50);
    }
    samples+=s.samples;
    old+=s.main[0];
    cover+=s.occluded[0];
  }
  assert.deepEqual([samples,old,cover],[41600,39238,16546]);
}

function run(){
  try{require('node:os').setPriority(0,10);}catch{}
  const proof=JSON.parse(read('report.json'));
  assert.equal(proof.page,digest(read('index.html')));
  const state=prepare();
  assert.deepEqual(proof.models,state.pairs.map(p=>p.receipt));
  assert.deepEqual(proof.hashes,state.base.hashes);
  const results=sweep(state,name=>['anim','patch'].includes(name)?5:2.5);
  assert.equal(digest(read('index.html')),proof.page,'The study changed during the sweep');
  verify(results);
  const folding=corner(state);
  assert(folding.minimumAreaRatio>.85&&folding.maximumAreaRatio<4.4);
  const timing=Object.fromEntries(['anim','patch'].map(name=>[name,adjacent(state,name,results[name])]));
  const data={page:proof.page,interpolation:'spherical',contactSweepExcludesStored:true,results,folding,timing};
  assert.equal(digest(read('index.html')),proof.page,'The page changed during the timing check');
  save('sweep.json',Buffer.from(JSON.stringify(data,null,2)+'\n'));
  assert.deepEqual(JSON.parse(read('sweep.json')),data);
  for(const [key,r] of Object.entries(timing)){
    console.log(key,r.links.count,'belt and neighbour pairings in',r.cases,'cases. All present in an adjacent original pose.',r.within25,'cases within 25 ms.');
  }
  console.log('Kneeling reload corner',folding.count,'samples, peak turn',folding.peakDegrees.toFixed(2),'degrees');
  for(const [name,{step,stats:s,events}] of Object.entries(results)){
    console.log(name,step+' ms',s.samples,'pairings, original and trial contacts',s.main,
      'new neighbouring contacts',s.newContacts,'review groups',Object.keys(events).length);
  }
}
module.exports={sweep,corner,adjacent};
if(require.main===module)run();
