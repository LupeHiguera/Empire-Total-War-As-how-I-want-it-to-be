'use strict';
// The reference calculation uses direct horizontal distances. Locate boundary
// angles by bisection, then evaluate each boundary and the spaces between them.
const assert=require('node:assert/strict');
const {plan,shared,paired,defaults}=require('./reach.js');
const {calculate}=require('./study.js');
const setting=(distance,changes={})=>({...defaults,distance,...changes});
const point=(x,z,range=150,deck=1)=>({x,z,range,deck,status:'inside'});
function oracle(ports,settings,gun,edge){
  const {bearing,error,distance,radius}=settings;
  const a=bearing*Math.PI/180;
  let lo=ports.length,hi=0;
  for(const d of [Math.max(0,distance-error),distance+error]){
    const dist=(p,b)=>Math.hypot(d*Math.cos(b)-(gun?p.x:0),d*Math.sin(b)-(gun?p.z:0))-
      p.range-(edge?radius:0);
    const knots=[-a,a,0];
    if(gun)for(const p of ports){
      // Each half is monotone about the nearest direction.
      const best=Math.max(-a,Math.min(a,Math.atan2(p.z,p.x)));
      knots.push(best);
      for(let outer of [-a,a]){
        let inner=best;
        if(dist(p,inner)>0||dist(p,outer)<=0)continue;
        for(let i=0;i<48;i++){
          const mid=(inner+outer)/2;
          if(dist(p,mid)>0)outer=mid;else inner=mid;
        }
        knots.push(inner);
      }
    }
    knots.sort((x,y)=>x-y);
    const tests=knots.concat(knots.slice(1).map((x,i)=>(x+knots[i])/2));
    for(const b of tests){
      const count=ports.reduce((n,p)=>n+Number(dist(p,b)<=1e-9),0);
      lo=Math.min(lo,count);hi=Math.max(hi,count);
    }
  }
  return [lo,hi];
}
function compare(ports,opt){
  const report=plan(ports,opt);
  const known=ports.filter(p=>p.status!=='unknown');
  const cases=[[false,false],[true,false],[false,true],[true,true]];
  let n=0;
  for(const [i,[gun,edge]] of cases.entries()){
    const q=report.predictions[i];
    assert.deepEqual(q.total,oracle(known,opt,gun,edge));
    n++;
    for(const [j,t] of report.decks.entries()){
      assert.deepEqual(q.decks[j],oracle(known.filter(p=>p.deck===t.deck),opt,gun,edge));
      n++;
    }
  }
  return n;
}
function synthetic(){
  const p=point(4,0);
  const pair=[point(4,-10),point(4,10)];
  const at=(distance,radius=0,bearing=8)=>({distance,radius,bearing,error:0});
  const test=(ps,opt)=>plan(ps,opt).predictions[1].total;
  assert.deepEqual(test([p],at(0)),[1,1]);
  assert.deepEqual(test([p],at(154)),[0,1]); // A single angle in range.
  assert.deepEqual(test([p],at(154,0,0)),[1,1]);
  assert.deepEqual(test([p],at(155,0,0)),[0,0]);
  assert.deepEqual(test([point(40,9)],at(191,0,16)),[0,1]);
  assert.deepEqual(test(pair,at(154)),[0,1]); // Incompatible headings.
  assert.deepEqual(test([point(4,90),point(4,-90)],at(124)),[1,2]); // Shared endpoint.
  assert.deepEqual(test([p],at(155)),[0,0]);
  assert.deepEqual(plan([p],at(150,0,0)).targets,
    {through:150,out:155,contrast:{shortest:150,distance:151,guaranteed:1},split:null,mixed:false});
  const unknown={...p,status:'unknown',range:undefined};
  const partial=plan([p,unknown],at(120));
  assert.equal(partial.targets,null);assert.equal(partial.stations[1].status,'unknown');
  assert(partial.predictions.every(v=>v.total[0]===1&&v.total[1]===1));
  assert.deepEqual(plan([unknown]).decks,[]);
  for(const cfg of [{distance:NaN},{error:1.2},{radius:13},{bearing:17},{error:-1},{distance:651}]){
    assert.throws(()=>plan([p],{...defaults,...cfg}));
  }
  for(const bad of [[],[point(0,0)],[point(-4,5)],[point(5,NaN)],[point(6,0,6)],
    [point(2,1),point(2,2,120)],[point(2,1,Infinity)]])assert.throws(()=>plan(bad));
  const both=[p,point(4,10,170,2)],other=both.map(g=>({...g,range:170}));
  const a=plan(both),b=plan(other);
  assert.equal(paired(a,b).split.control,1);
  assert.throws(()=>paired(b,a));
  assert.throws(()=>paired(a,plan(other,setting(160,{error:2}))));
  assert.throws(()=>paired(a,plan([{...other[0],z:3},other[1]])));
  assert.throws(()=>paired(a,plan([{...other[0],weight:9},other[1]])));
  const tight=setting(160,{bearing:16,radius:12,error:5});
  assert.equal(paired(plan(both,tight),plan(other,tight)).split,null);
  assert.equal(shared([{ports:[p]},{ports:[unknown]}]).common,null);
  const mixed=shared([{ports:both},{ports:[unknown]}]);
  assert.equal(mixed.mixed,1);assert.equal(mixed.missing,1);
  let seed=1775;
  function random(n){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return Math.floor(n*seed/2**32);}
  let checks=0;
  for(let i=0;i<240;i++){
    const ps=Array.from({length:8},(_,k)=>point(1+random(600)/100,random(6001)/100-30,k<4?150:170,k<4?1:2));
    const opt={distance:142+random(45),radius:random(13),error:random(6),bearing:random(17)};
    checks+=compare(ps,opt);
    const opposite=ps.map(f=>({...f,z:-f.z}));
    const actual=plan(ps,opt);
    assert.deepEqual(actual.predictions,plan(opposite,opt).predictions);
    assert.deepEqual(actual.targets,plan(ps.slice().reverse(),opt).targets);
    // Each station envelope is independent of the other stations.
    for(const [j,g] of ps.entries()){
      const [first,last]=[oracle([g],opt,false,false),oracle([g],opt,true,false),
        oracle([g],opt,false,true),oracle([g],opt,true,true)].reduce(
        ([l,h],[u,v])=>[Math.min(l,u),Math.max(h,v)],[1,0]);
      assert.equal(actual.stations[j].status,first?'inside':last?'varies':'beyond');
      checks+=4;
    }
  }
  return checks;
}
function steady(ports,d,expected,opts=defaults){
  const r=plan(ports,{...opts,distance:d});
  for(const m of r.predictions)assert.deepEqual(m.total,[expected,expected]);
  assert.equal(r.stations.filter(p=>p.status==='inside').length,expected);
  assert(!r.stations.some(p=>p.status==='varies'));
}
function fleet(data){
  let comparisons=0,builds=0;
  const batteries=[];
  for(const [i,v] of data.fleet.entries()){
    for(const ammo of ['grape','improved','round','chain','rifled']){
      const table=calculate(data,v.key,'stock',ammo,160);
      const r=plan(table.ports);
      assert.equal(r.unresolved,table.unresolved);
      assert.equal(r.stations.length,table.total);
      assert.equal(r.targets===null,r.unresolved!==0);
      const exact=plan(table.ports,setting(160,{error:0})).predictions[0];
      assert.deepEqual(exact.total,[table.inside,table.inside]);
      if(ammo==='grape'){
        batteries.push(table);
        const t=r.targets;
        steady(table.ports,t.through,v.ports.length);steady(table.ports,t.out,0);
        if(t.mixed){
          assert(t.split);steady(table.ports,t.split.from,t.split.inside);
          steady(table.ports,t.split.to,t.split.inside);
        }
        comparisons+=compare(table.ports,setting(148+i%30,{bearing:i%17,error:i%6,radius:i%13}));
      }
      builds++;
    }
  }
  const windows=shared(batteries);
  assert.equal(windows.missing,0);assert.equal(windows.mixed,46);
  assert.equal(windows.at(160),1);assert.equal(windows.at(165),46);
  assert.deepEqual(windows.common,{from:164,to:168});
  assert.equal(shared(batteries,setting(160,{radius:12,error:5,bearing:16})).common,null);
  if(data.ship){
    const read=fit=>calculate(data,data.ship.active.key,fit,'grape',160).ports;
    const active=read('stock'),trial=read('range'),a=plan(active),b=plan(trial);
    const pair=paired(a,b);
    assert.equal(pair.split?.control,21);assert.equal(pair.split?.trial,35);
    assert.throws(()=>paired(a,plan(read('mass'))));
    const geometry=active.map(p=>[p.deck,p.x,p.z,p.range]);
    for(const d of [pair.through,pair.split.from,pair.split.distance,pair.split.to,pair.out]){
      const near=d===pair.through,far=d===pair.out;
      steady(active,d,near?35:far?0:21);
      steady(trial,d,far?0:35);
    }
    for(const d of [149,150,152,160,165,170,182])comparisons+=compare(active,setting(d));
    if(data.ship.digest.startsWith('0e64e7714e2a')){
      assert.deepEqual(pair,{through:149,out:182,split:{from:162,to:169,distance:165,control:21,trial:35}});
      assert.deepEqual(a.predictions.map(x=>x.total),[[21,21],[21,21],[21,21],[21,31]]);
      assert.equal(a.stations.filter(p=>p.status==='varies').length,11);
      assert.deepEqual(a.targets.contrast,{distance:152,guaranteed:9,shortest:150});
    }
    assert.deepEqual(geometry,active.map(p=>[p.deck,p.x,p.z,p.range]));
    console.log('Swedish Control and Range • all guns through '+pair.through+', compare '+pair.split.from+'–'+
      pair.split.to+' ('+pair.split.control+' vs '+pair.split.trial+'), none from '+pair.out+'. Predictions only.');
  }
  console.log('Range hypotheses • '+builds+' ship and ammunition combinations, '+windows.mixed+
    ' mixed grape records share '+windows.common.from+'–'+windows.common.to+' with the illustrative tolerances.');
  return comparisons;
}
function check(data){
  const total=synthetic()+(data?fleet(data):0);
  console.log('Bearing and distance stress test • '+total+' independent interval comparisons passed.');
}
module.exports=check;
if(require.main===module)check();
