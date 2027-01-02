'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const P=require('./policy.js'),C=require('./cases.cjs');
function table(key,options={},watch=4){
  const {rows,totals}=C.grid(key,38,options,watch);
  const metrics=P.modes.map(mode=>{
    const stats={mode,clear:0,separate:0,full:0};
    for(const {speed,distance} of rows.flat()){
      const plan=C.make(key,{speed,distance});
      const run=P.run(plan.samples,C.axis,mode,options,watch);
      if(run.both){
        stats.clear++;
        if(run.spacing>0)stats.separate++;
        if(run.spacing>=P.settings(options).interval)stats.full++;
      }
    }
    return stats;
  });
  return {key,metrics,totals};
}
// Paired sensitivity around the long approach. The treatment is the hold
// alone. The trajectory, response allowance and three permission plans stay fixed.
function approachGrid(){
  const counts=Object.fromEntries(P.codes.map(k=>[k,{clear:0,apart:0}]));
  let improved=0,worse=0,changed=0,n=0;
  for(let distance=128;distance<=135;distance++)for(let speed=4;speed<=12;speed+=0.5)for(let spacing=35;spacing<=41;spacing++){
    const {samples}=C.make('approach',{distance,speed,spacing});
    // Rounding translated coordinates to float32 used to postpone a
    // nominal 86 m crossing by a full callback on this same geometry.
    const point=p=>({...p,x:Math.fround(p.x+0.07),z:Math.fround(p.z+0.07)});
    const rounded=samples.map(q=>({tick:q.tick,rider:point(q.rider),lines:q.lines.map(point)}));
    const active={};
    for(const code of P.codes){
      const r=P.run(samples,C.axis,code);
      const check=P.run(rounded,C.axis,code);
      assert.deepEqual(check.grants,r.grants);
      assert.deepEqual(check.states.at(-1).gate,r.states.at(-1).gate);
      if(r.both)counts[code].clear++;
      if(r.spacing>0)counts[code].apart++;
      active[code]=r;
    }
    if(active['3'].both&&!active.r.both)improved++;
    if(!active['3'].both&&active.r.both)worse++;
    if(active['3'].grants[0].tick!==active.r.grants[0].tick)changed++;
    n++;
  }
  return {counts,improved,worse,changed,n};
}
function examples(){
  const run=(key,m='R',opt={},window)=>P.run(C.make(key).samples,C.axis,m,opt,window);
  const first=run('front'),fixed=run('front','S');
  assert.deepEqual(first.grants.map(g=>[g.tick,g.reason,g.status]),[[5,'first','clear'],[7,'arc','clear']]);
  assert.deepEqual(fixed.grants[1],{tick:11,reason:'interval',until:15,status:'cut',lost:13,why:'angle'});
  assert.equal(run('front','U').spacing,0);
  assert.equal(run('front','R',{},6).grants[1].status,'cut');
  assert.deepEqual(run('front','R',{},6).states,first.states);
  assert.equal(run('room').spacing,6);
  assert.equal(run('rush').grants[1].status,'cut');
  assert.equal(run('halt').grants[1].tick,7);
  assert.equal(run('side').grants[1].reason,'arc');
  assert.equal(run('feint').grants[1].status,'cut');
  assert(run('feint','S').both);
  assert.equal(run('late').states[4].lead.index,1);
  assert.equal(run('late','U').spacing,5);
  assert.equal(run('screen').states[4].rows[1].state,'screen');
  assert.equal(run('screen').grants[1].status,'returned');
  assert.equal(run('flicker','U').grants[1].why,'outside');
  assert(run('flicker').both);
  assert.deepEqual(run('flank').grants.map(g=>[g.tick,g.status]),[[13,'returned'],[13,'returned']]);
  assert.equal(run('short').grants[1].status,'unknown');
  const range=C.compare(C.make('approach')),hold=C.compare(C.make('approach',{hold:true}));
  assert.deepEqual(range[1].grants,range[2].grants);
  assert.deepEqual(range.map(r=>r.grants.map(g=>C.seconds(g.tick))),[[0,1],[0,3],[0,3]]);
  assert.deepEqual(hold.map(r=>r.grants.map(g=>C.seconds(g.tick))),[[6,6],[6,9],[6,7]]);
  assert.deepEqual(hold.map(r=>r.both),[true,false,true]);
  for(const r of hold)assert.deepEqual(r.states.at(-1).gate,{cause:'depth',tick:17});
  const only=Array.from({length:11},(_,i)=>[i+1,Math.max(0,i-5)*0.25,0,-114,-20,116,i>=4?1:0,80,i===10?15:16]);
  const context=observe(only,'v4');
  assert.equal(context.angle,0);
  assert.equal(context.motion,1.3);
  assert.deepEqual(context.track.map(r=>r.stable),[true,true,true,true,true,false,false]);
  assert.deepEqual(observe(only.slice(0,4),'v3'),{era:'v3',samples:4});
  const grid=['front','halt','side','feint','flicker'].map(k=>table(k));
  assert.deepEqual(grid[0].metrics.map(m=>[m.clear,m.separate,m.full]),[[73,0,0],[42,42,42],[73,61,35]]);
  assert.deepEqual(grid[3].totals,{both:59,adaptive:0,fixed:19,neither:13});
  const sensitivity=[2,3,4,5,6].map(watch=>({watch,values:table('front',{},watch).metrics.map(m=>m.clear)}));
  const long=approachGrid(),turns=uncertain(1200);
  assert.deepEqual(turns,{n:1200,eligible:475,changed:121,gained:35,lost:6,samePass:192,sameFail:242});
  assert.equal(long.n,952);
  assert.deepEqual([long.counts.R.clear,long.counts.r.clear,long.counts['3'].clear],[952,946,952]);
  assert.equal(long.improved,6);
  assert.equal(long.worse,0);
  for(const [key,before,after] of [['fast',false,true],['break',true,false]]){
    const [prior,alert]=[false,true].map(protect=>C.compare(C.make(key,{hold:true,protect}))[2]);
    assert.equal(prior.both,before);
    assert.equal(alert.both,after);
    assert.equal(alert.states.at(-1).gate.cause,'risk');
    assert(alert.grants[0].tick<prior.grants[0].tick);
  }
  return {grid,sensitivity,long,turns};
}
// Independent reference solution for straight, settled lines. With no turns
// or pauses the last valid instant for B is bounded by a single crossing.
function straight(){
  let tests=0;
  for(let v=2;v<=14;v++)for(let d=60;d<=120;d+=2)for(const allowance of [2,4,6]){
    const tCross=(d-38.05/Math.tan(35*Math.PI/180))/v;
    const alert=Math.max(0,Math.ceil(2*(tCross-1-allowance/2))/2);
    for(const [hold,protect] of [[false,false],[true,false],[true,true]]){
      const {samples}=C.make('front',{speed:v,distance:d,hold,protect});
      const limit=hold?Math.min(6,Math.max(0,Math.ceil(2*(d-86)/v)/2)):0;
      const start=protect?Math.min(limit,alert):limit;
      const grant=Math.min(start+3,Math.max(start,alert));
      const clearA=d-v*(start+allowance/2)>15.05;
      for(const [mode,time] of [['U',start],['S',start+3],['R',grant]]){
        const r=P.run(samples,C.axis,P.variant(mode,hold,protect),{prepare:allowance});
        assert.equal(r.grants[0].tick,5+2*start);
        if(time<tCross)assert.equal(r.grants[1].tick,5+2*time);
        else assert.equal(r.grants[1].status,'returned');
        assert.equal(r.both,clearA&&time+allowance/2<tCross);
        tests++;
      }
    }
  }
  return tests;
}
function edges(){
  const axis={x:1,z:0},at=(t,x=90,z=0,a=0,b=38,flag=true)=>({
    tick:t,rider:{x,z},lines:[{x:a,z:0,inside:flag},{x:0,z:-b,inside:flag}]
  });
  const series=fn=>Array.from({length:16},(_,i)=>fn(i+1));
  const state=(x,z,a=0,b=38,opt={})=>P.run(series(t=>at(t,x,z,t<5?a:0,b,t>=5)),axis,'R',opt).states[4].rows[0].state;
  assert.equal(state(15.05,0),'behind');
  assert.equal(state(15.051,0),'ready');
  assert.equal(state(100,49.951,0,38,{tangent:0.5}),'angle');
  assert.equal(state(100,49.949,0,38,{tangent:0.5}),'ready');
  assert.equal(state(100,0,0.75),'ready');
  assert.equal(state(100,0,0.7501),'moving');
  assert.equal(state(100,0,0,16.79),'screen');
  assert.equal(state(100,0,0,16.791),'ready');
  const reset=P.run(series(t=>at(t,80,80,0,38,t!==7)),axis,'R');
  assert.equal(reset.grants[0].tick,16);
  assert.equal(reset.grants[1].tick,16);
  assert.equal(reset.grants[0].reason,'fallback');
  for(const [x,tick] of [[86.0005,5],[86.0015,17]]){
    const gate=P.run(Array.from({length:20},(_,j)=>at(j+1,x,0,0,38,j>=4)),axis,'r');
    assert.equal(gate.states.at(-1).gate.tick,tick);
  }
  const wait=P.run(series(t=>at(t,87)),axis,'r');
  assert.deepEqual(wait.states.at(-1).gate,{cause:'deadline',tick:13});
  assert.equal(wait.grants[0].tick,13);
  assert.equal(wait.states[11].rows[1].state,'withheld');
  const restart=P.run(series(t=>at(t,87,0,0,38,t!==8)),axis,'r');
  assert.equal(restart.states.at(-1).gate,null);
  assert(restart.grants.every(v=>v.status==='waiting'));
  const rejoin=P.run(series(t=>at(t,t===6?86:95)),axis,'r');
  assert.deepEqual(rejoin.states.at(-1).gate,{cause:'depth',tick:6});
  assert.equal(rejoin.grants[0].tick,6);
  const close=at(1,102,0);close.lines[1].x=60;
  assert.equal(P.run([close],axis,'r').states[0].gate.cause,'near');
  const flank=P.run(series(t=>at(t,90,94)),axis,'r');
  assert.equal(flank.grants[0].reason,'fallback');
  assert.equal(flank.grants[0].tick,9);
  const near=P.run([at(1,60)],axis,'R');
  assert.equal(near.grants[0].reason,'fallback');
  assert.equal(near.grants[1].status,'waiting');
  const advance=P.run(series(t=>at(t,90,0,t*2)),axis,'R');
  assert(advance.states.every(r=>!r.rows[0].risk&&!r.rows[1].risk));
  assert.equal(advance.grants[0].status,'returned');
  // B is ahead and to one side of A. A surge toward the minimum depth
  // triggers an early order even though the cross-track offset is small.
  const push=series(t=>{
    const q=at(t,70-(t-5)*11.5,0,0,38,t>=5);
    q.lines[1]={x:30,z:-19,inside:t>=5};
    return q;
  });
  const depth=P.run(push,axis,'R');
  assert.equal(depth.grants[1].reason,'depth');
  assert.equal(depth.grants[1].tick,5);
  // A safety return does not start the interval for the other unit.
  const early=series(t=>at(t,60,0));
  const both=P.run(early,axis,'S');
  assert.equal(both.grants[0].reason,'fallback');
  assert.equal(both.grants[1].reason,'first');
  assert.equal(both.grants[1].tick,5);
  const step=P.make('R',axis);
  for(const bad of [{...at(1),rider:{x:NaN,z:0}},at(0),at(2),{...at(1),lines:[]},
    {...at(1),lines:[{x:0,z:0,inside:1},at(1).lines[1]]},at(1,1e7)]){
    assert.throws(()=>step(bad));
  }
  step(at(1));assert.throws(()=>step(at(1)));
  for(let i=2;i<=480;i++)step(at(i));
  assert.throws(()=>step(at(481)));
  assert.throws(()=>P.make('X',axis));
  assert.throws(()=>P.make('R',{x:0,z:0}));
  for(const cfg of [{tangent:NaN},{cushion:-1},{prepare:9},{interval:0},{history:2}])
    assert.throws(()=>P.make('U',axis,cfg));
  assert.throws(()=>P.assess([],0));
  assert.throws(()=>C.make('front',{distance:NaN}));
  assert.throws(()=>C.make('unknown'));
}
function signature(r){
  return r.states.map(s=>s.rows.map(q=>[q.state,q.risk,q.signal,q.open?.tick??null,q.settled,s.gate?.cause??null]));
}
// Reproducible irregular movement, brief range loss and reversals. Both the
// JS tests and the independent Lua 5.1 runner consume these samples.
function* corpus(n){
  let seed=728491;
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  for(let k=0;k<n;k++){
    const axis={x:rand()*2-1,z:rand()*2-1},f=P.basis(axis);
    const spacing=22+rand()*32;
    let d=60+rand()*82,a=(rand()-0.44)*74,v=rand()*14,w=rand()*14-7;
    let offset=rand()<0.2?-24:0,start=rand()<0.5?4:8;
    const options={prepare:1+k%6,cushion:k%3,interval:1+k%8,tangent:0.4+rand()*0.65};
    const samples=[];
    for(let t=1;t<=24;t++){
      if(rand()<0.11){v=rand()*17-3;w=rand()*24-12;}
      d-=v/2;a+=w/2;
      if(t<start)offset+=rand()*1.6;
      const rider=C.world(d,a,f);
      const lines=[C.world(0,0,f),C.world(offset,spacing,f)].map(u=>({...u,
        inside:t>3&&Math.hypot(rider.x-u.x,rider.z-u.z)<135&&rand()>0.04}));
      samples.push({tick:t,rider,lines});
    }
    yield {axis,samples,options};
  }
}
// Do not call a missing permission, fallback or cut-off recording a loss
// for the other treatment. Disclose the surviving denominator explicitly.
function uncertain(n){
  const count={n,eligible:0,changed:0,gained:0,lost:0,samePass:0,sameFail:0};
  for(const {samples,axis} of corpus(n)){
    const ordinary=P.run(samples,axis,'r'),warned=P.run(samples,axis,'3');
    const relevant=[...ordinary.grants,...warned.grants];
    if(!relevant.every(g=>g.status==='clear'||g.status==='cut'))continue;
    count.eligible++;
    if(ordinary.grants.some((g,i)=>g.tick!==warned.grants[i].tick))count.changed++;
    const key=ordinary.both?(warned.both?'samePass':'lost'):(warned.both?'gained':'sameFail');
    count[key]++;
  }
  return count;
}
function invariants(n){
  for(const {axis,samples,options} of corpus(n)){
    const flip=p=>({...p,x:1000-p.z,z:p.x-600});
    const rotate=s=>({tick:s.tick,rider:flip(s.rider),lines:s.lines.map(flip)});
    const altered=samples.map(s=>s.tick<=10?s:rotate(s));
    const mirrored=samples.map(s=>({tick:s.tick,rider:{...s.rider,z:-s.rider.z},
      lines:s.lines.map(u=>({...u,z:-u.z}))}));
    const outcomes=P.codes.map(mode=>{
      const r=P.run(samples,axis,mode,options);
      for(let i=0;i<2;i++){
        const issues=r.states.filter(s=>s.rows[i].signal);
        assert(issues.length<=1);
        for(const s of issues)assert(s.rows[i].signal==='fallback'||s.rows[i].state==='ready');
      }
      const original=signature(r);
      assert.deepEqual(signature(P.run(samples.map(rotate),{x:-axis.z,z:axis.x},mode,options)),original);
      assert.deepEqual(signature(P.run(mirrored,{x:axis.x,z:-axis.z},mode,options)),original);
      assert.deepEqual(signature(P.run(altered,axis,mode,options)).slice(0,10),original.slice(0,10));
      return r;
    });
    for(const x of outcomes)assert.equal(x.mode,P.baseMode(x.code));
    for(const [u,s,r] of [outcomes.slice(0,3),outcomes.slice(3,6),outcomes.slice(6)]){
      assert.deepEqual(u.states.at(-1).lead,s.states.at(-1).lead);
      assert.deepEqual(u.states.at(-1).lead,r.states.at(-1).lead);
      for(let i=0;i<2;i++){
        const tick=run=>run.grants[i].tick??Infinity;
        assert(tick(u)<=tick(r)&&tick(r)<=tick(s));
      }
    }
  }
  return n;
}
// Derive single-line geometry only. Both the historical axis and the
// tolerance are estimates. An order in the record is a marker, not a cause.
function observe(records,era){
  const out={era,samples:records.length};
  const i=records.findIndex(r=>r[6]===1);
  if(i<0)return out;
  const first=records[i],axis=P.basis(era==='v3'?{x:-3,z:-143}:C.axis);
  const {depth,side}=P.project(axis,first[3]-first[1],first[4]-first[2]);
  const fixed=n=>Math.round(n*100)/100;
  out.second=first[0]/2;
  out.distance=Number(first[5].toFixed(1));
  out.angle=Number((Math.atan2(Math.abs(side),depth)*180/Math.PI).toFixed(1));
  const motion=r=>Math.hypot(r[1]-first[1],r[2]-first[2]);
  const loss=records.find(r=>r[0]>first[0]&&(r[7]<first[7]||r[8]<first[8]));
  if(loss)out.motion=Number(motion(loss).toFixed(1));
  out.track=records.slice(i,i+13).map((r,j)=>{
    const k=i+j;
    const drift=k<4?null:Math.max(...records.slice(k-4,k).map(p=>Math.hypot(r[1]-p[1],r[2]-p[2])));
    return {second:j/2,moved:fixed(motion(r)),stable:drift===null?null:drift<=P.standard.drift};
  });
  return out;
}
// Earlier single-line recordings are optional local context only. Never
// create a second unit or manufacture range flags to fit the paired model.
function earlier(){
  const folder=path.resolve(__dirname,'../logs');
  if(!fs.existsSync(folder)||!fs.lstatSync(folder).isDirectory())return [];
  const files=fs.readdirSync(folder).filter(s=>/^v[34]-\d{13}\.csv$/.test(s)).sort().slice(-12);
  const results=[];
  for(const name of files){
    const file=path.join(folder,name),s=fs.lstatSync(file);
    if(!s.isFile()||s.size>200000)continue;
    const text=fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
    const records=text.filter(l=>/^\d+,/.test(l)).map(l=>l.split(',').map(Number));
    // The recorded vector distance can include height. Only x and z were
    // saved, so horizontal separation is a lower bound up to rounding.
    if(!records.length||records.length>480||records.some((r,i)=>
      r.length!==9||!r.every(n=>Number.isFinite(n)&&Math.abs(n)<100000)||
      r[0]!==i+1||![0,1].includes(r[6])||r[5]<0||r[5]+0.01<Math.hypot(r[1]-r[3],r[2]-r[4])))continue;
    const o=observe(records,name.slice(0,2));
    if(o.second)o.target=text.includes('target_order,'+(o.second*2));
    results.push(o);
  }
  return results;
}
module.exports={examples,edges,straight,corpus,signature,invariants,earlier};
