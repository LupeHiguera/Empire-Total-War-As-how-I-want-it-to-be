'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const api=require('../../build.cjs'),archive=require('../../coordination/variant.cjs');
const kit=require('./session.cjs'),build=require('./build.cjs'),{file,cards,lineups,pairs}=require('./plan.cjs');
const {preset}=require('../replays/reader.cjs');
const {extension}=require('../paired/presets.cjs');
const {modList,expectedMods}=require('../../display/play.cjs');
const {band,compare,predict,review,cycle,pair}=require('./timing.js');
const {study,schedules,exposure}=require('./study.cjs');
const {save,local}=require('../company/local.cjs');
const {readKit}=require('../movement/receipt.cjs');
function checkCards({active,manual,input}){
  const bytes=active.files.get(file),items=archive.unpack(bytes);
  assert.equal(items.size,12);
  assert(![...items.keys()].some(k=>/\.(anim|anim_sound_event|wav|mp3|dds|rigid_model)$/i.test(k)));
  assert.equal(archive.digest(kit.modList(modList())),expectedMods('reload'));
  assert.notEqual(expectedMods('movement'),expectedMods('reload'));
  assert.equal(manual.files.size,1);assert(bytes.equals(manual.files.get(file)));
  assert.deepEqual([active.signature,manual.signature].map(s=>s.slice(0,16)),
    [active.manifest.revision,manual.manifest.revision]);
  for(const p of new Set([active,manual])){
    kit.verifyList(p.manifest.items);
    assert.throws(()=>require('../movement/session.cjs').verifyList(p.manifest.items));
    const changed=structuredClone(p.manifest.items);changed[0].size++;
    assert.throws(()=>kit.verifyList(changed));
  }
  const name=build.db('unit_stats_land');
  const land=api.fragments('unit_stats_land',[{name,data:items.get(name)}]);
  assert.equal(land.length,3);
  for(const card of cards.slice(1)){
    const {row}=api.unique(land,card.key);
    assert.deepEqual([row[1],row[7],row[9],row[40],row[41],row[53]],
      [300,'Osterbottens',card.alias,'drill_set_infantry_line','trained',0]);
  }
  const f=i=>build.fragment(cards[i]),d=i=>build.definition(cards[i]);
  const offset=i=>items.get(f(1)).findIndex((v,j)=>v!==items.get(f(i))[j]);
  assert(offset(2)>offset(3)&&offset(3)>0);
  assert.equal(items.get(f(2))[offset(2)],49);
  assert.equal(items.get(f(3))[offset(3)],50);
  assert(![...items.keys()].some(n=>n.endsWith('musket_fragment.txt')));
  const original=input.src.base;
  for(const [mode,other] of [['First','Second'],['Second','First']]){
    const text=input.configs[mode];
    for(const wrong of [input.configs[other],original,text+'\n',text.replace('blend_in_time = 0.65','blend_in_time = 0.25'),
      text.replace('COMBAT_READY_TO_RELOAD_1','COMBAT_READY_TO_RELOAD_2')])
      assert.throws(()=>build.confirm(mode,input.src,wrong));
  }
  for(const spoil of [
    p=>p.delete(build.loc),p=>p.set('animations\\shared.anim_sound_event',Buffer.of(1)),
    p=>p.set(d(3),p.get(d(1))),p=>p.set(f(2),p.get(f(3))),p=>p.get(name)[land[0].spans[53]]=1,
    p=>p.get(name)[land[2].spans[1]]^=1,p=>p.get(f(1))[30]^=1
  ]){
    const changed=archive.unpack(Buffer.from(bytes));spoil(changed);
    assert.throws(()=>build.verify(archive.pack(changed),input));
  }
  for(const [i,p] of lineups.entries()){
    const data=active.files.get(p.name+extension);
    if(active.files.size===1)assert(!data);
    else assert.deepEqual(preset(data),p.setup);
    assert.equal(p.setup.period,'Late');
    const [a,b]=p.setup.sides;
    assert.deepEqual(a.units.map(u=>u.id),(i===4?cards.slice(1):[cards[i]]).map(c=>c.key));
    assert.equal(a.faction,'sweden');assert.equal(b.faction,'bavaria');
    assert.equal(b.units.length,a.units.length);
    assert(b.units.every(u=>u.id==='euro_line_infantry_bava'));
  }
}
function checkTiming(data){
  const {preparations:p,rods,back,unused,kneeling,scope}=data,[a,b]=p;
  assert.deepEqual(p.map(v=>[v.duration,v.samples.length,v.origin,v.events,v.blend]),
    [[4900,99,'patch',6,.65],[6500,131,'none',0,.65]]);
  assert.deepEqual(p.map(v=>[v.marks.head[1],v.marks.up[1],v.marks.root,v.marks.muzzle]),
    [[1350,4100,1900,4750],[1350,3300,2700,5350]]);
  assert.deepEqual(p.map(v=>v.toRod.map(r=>r.body)),[[.00174,.00175],[.00893,.00894]]);
  assert.deepEqual(p.map(v=>v.toOther.body),[.19065,.19361]);
  assert.deepEqual(unused.toRod.map(r=>r.body),[.15420,.15421]);
  assert.equal(unused.duration,4700);
  assert.deepEqual(rods.map(r=>[r.duration,r.cues,r.back.body]),[[1400,[575,1305],0],[700,[515],.00003]]);
  assert.deepEqual(back,{duration:1100,cues:[1110]});
  assert.deepEqual(kneeling.map(k=>[k.duration,k.head,k.markers.map(r=>r.ms)]),
    [[5500,2050,[2507]],[14500,3250,[3054,4364,4863]]]);
  assert(kneeling.flatMap(k=>k.markers).filter(r=>r.name.endsWith('pour')).every(r=>r.root<.27&&r.tip>1));
  assert.equal(a.changed,4);
  const {source,uniform,gesture}=a.timing;
  assert.deepEqual(source.map(e=>e.ms),[1780,3891,4493,5412,6509,10936]);
  assert.deepEqual(uniform.map(e=>e.ms),[789,1726,1993,2400,2887,4850]);
  assert.deepEqual(gesture.map(e=>e.ms),[700,1078,1186,1350,1900,4850]);
  for(const xs of [uniform,gesture])assert.deepEqual(xs.map(e=>[e.id,e.name]),source.map(e=>[e.id,e.name]));
  assert.deepEqual(source.map(e=>e.sample),[1800,3900,4500,null,null,null]);
  assert(gesture[3].head<uniform[3].head&&gesture[4].root>uniform[4].root);
  const tags=source.map(r=>({...r,time:r.ms}));
  assert.throws(()=>schedules(tags.slice(1),a,a.blend));
  assert.throws(()=>schedules(tags,a,1.5));
  assert.throws(()=>schedules(tags.map((r,i)=>i===1?{...r,time:0}:r),a,a.blend));
  assert.deepEqual([data.packs,scope.references.length,scope.fragments.length,scope.candidates.length,
    scope.all.length,scope.land,scope.anyRows,scope.allRows,scope.musketRows],[22,26,10,28,27,794,685,537,292]);
  assert.deepEqual(scope.candidates.filter(n=>!scope.all.includes(n)),['rider_sabre']);
  assert(scope.references.every(r=>r.slots.join(',')==='COMBAT_READY_TO_RELOAD_1'));
  assert(scope.all.includes('man_musket')&&scope.all.includes('personality_officer'));
  const test=exposure([{key:'animations\\battleconfiguration\\test.txt',text:'// TEST filename = "hidden.anim"'}],
    'hidden.anim',[]);
  assert.equal(test.references.length,0);
  assert(!/Weapon1|LeftHand|RightHand|\.anim\b|\\Users\\/i.test(JSON.stringify(data)));
  assert(a.marks.fraction[0]>.70&&b.marks.fraction[2]<.43);
}
function checkReview(p){
  const refs=p.map(r=>r.marks.fraction);
  let corners=0,sequences=0;
  for(const [i,r] of p.entries()){
    const {head,up,rod,fraction}=r.marks,marks=[head[1],up[1],rod[1]];
    const values=[];
    for(const h of head)for(const u of up)for(const end of rod){
      values.push((u-h)/(end-h));corners++;
    }
    assert.equal(Math.min(...values),fraction[0]);assert.equal(Math.max(...values),fraction[2]);
    for(const speed of [.25,.5,.75,1,1.125,1.5,2,3,4]){
      for(const start of [0,501.25,670042]){
        const shifted=marks.map(ms=>start+ms/speed);
        const exact=compare(refs,shifted,0,true);
        assert.equal(exact.reason,'inside');assert.deepEqual(exact.matches,[i]);
        assert(Math.abs(exact.range[1]-fraction[1])<1e-10);
        for(const dh of [-20,0,20])for(const du of [-20,0,20])for(const dr of [-20,0,20]){
          const v=shifted.map((x,k)=>x+[dh,du,dr][k]);
          const result=compare(refs,v,20,true);
          assert(result.matches.includes(i));sequences++;
        }
      }
    }
    for(const [v,e,ok,want] of [[marks,75,false,'cut'],[[null,0,1],0,true,'missing'],
      [[1,3,3],0,true,'order'],[[0,20,1000],10,true,'overlap'],[[-1,5,7],0,true,'invalid'],
      [[0,500,1000],0,true,'neither'],[[0,550,1000],105,true,'both'],[[0,700,1000],25,true,'edge'],
      [marks,NaN,true,'invalid'],[marks,-1,true,'invalid'],[marks,1001,true,'invalid']]){
      const result=review(p,v,e,ok,[]);
      assert.equal(result.reason,want);assert.deepEqual(result.events,[]);
    }
    const fit=review(p,marks,75,true,[1350,1900]);
    assert.equal(fit.reason,'inside');assert.equal(fit.events.length,i?0:2);
    assert.deepEqual(review(p,marks,75,true,[1350,1900],i?'upright':'low'),fit);
    for(const wrong of ['unclear',i?'low':'upright']){
      const veto=review(p,marks,75,true,[1350,1900],wrong);
      assert.equal(veto.reason,'pose');assert.deepEqual(veto.events,[]);
    }
    for(const event of fit.events){
      assert.deepEqual(event.models.map(v=>v.near),[null,false,true]);
      assert.equal(event.models[0].at,null);assert.equal(event.models[2].delta,0);
    }
    assert(review(p,marks,75,true,[null,9000]).events.every(e=>!e.observed&&e.models.every(m=>m.delta===null)));
  }
  assert.equal(band([1,2,3],[3,5,6],[7,8,9]),null);
  assert.equal(band([1,3,2],[4,5,6],[7,8,9]),null);
  assert.equal(predict(6509,1350,4900,1600,5600),null);
  assert.equal(predict(2400,1350,4900,1750,8850),3850);
  const take=(i,e,next=9250,source='manual times',first=250)=>{
    const m=p[i].marks,head=m.head[1]+500,rod=m.rod[1]+500;
    const result=review(p,[head,m.up[1]+500,rod],e,true,[]);
    return cycle({head,rod,first,next},e,result,i?'R03':'R02',source);
  };
  const a=take(0,75),b=take(1,75);
  assert.deepEqual(a.total,[8850,9000,9150]);assert.deepEqual(b.total,a.total);
  assert.equal(pair(a,b,false).reason,'conditions');
  assert.equal(pair(a,take(1,75,9250,'illustration'),true).reason,'mixed');
  assert.equal(pair(a,a,true).reason,'repeat');assert.equal(pair(null,a,true).reason,'empty');
  assert.equal(pair(a,take(1,75,7110),true).reason,'pending');
  assert.equal(take(0,75,9200,'local clip',1760).reason,'bracket');
  assert.equal(take(0,500).reason,'unconfirmed');
  const same=pair(a,b,true);
  assert.deepEqual(pair(b,a,true),same);assert.equal(same.reason,'unresolved');
  assert.deepEqual(same.rows.map(r=>r.difference[1]),[0,1600,-1600,0]);
  assert.deepEqual(same.rows[3].difference,[-300,0,300]);
  let trials=0;
  for(const x of [25,50,75,100])for(const y of [25,50,75,100]){
    const d=2*(x+y);
    for(const gap of [-d-1,-d,0,d,d+1]){
      const result=pair(take(0,x),take(1,y,9250+gap),true);
      assert.equal(result.reason,gap>d?'short':gap< -d?'long':'unresolved');
      assert.deepEqual(result.rows.at(-1).difference,[gap-d,gap,gap+d]);trials++;
    }
  }
  return {corners,sequences,trials};
}
function cameraCheck({yaw,pitch,errors,cells,frames}){
  assert.equal(frames,230);
  assert.equal(cells.length,yaw.length*pitch.length);
  assert.equal(new Set(cells.map(c=>[c.tilt,c.angle].join('/'))).size,72);
  const low=cells.filter(c=>c.angle<=5&&c.tilt<=20);
  function total(xs,e){
    const sums=[0,0,0,0,0],index=errors.indexOf(e);
    for(const cell of xs)for(const g of cell.groups){
      const [right,wrong,kept,misread]=g.counts[index];
      assert(right>=kept&&wrong>=misread&&right+wrong<=g.n);
      for(const [k,n] of [g.n,right,wrong,kept,misread].entries())sums[k]+=n;
      if(wrong)assert(cell.tilt>=60);
    }
    return sums;
  }
  for(const e of errors)total(cells,e);
  assert.deepEqual(total(cells,25),[2176,1287,19,1182,11]);
  assert.deepEqual(total(cells,75),[2176,1114,7,1069,0]);
  assert.deepEqual(total(low,75),[192,192,0,192,0]);
  assert.deepEqual(total(cells,500),[2176,0,0,0,0]);
  assert(low.every(c=>c.groups[0].mid[0]>=3&&c.groups[0].mid[1]<=19&&
    c.groups[1].mid[0]>=80&&c.groups[1].mid[1]<=88));
}
function measure(input){
  const data=study(input);checkTiming(data);
  cameraCheck(data.projection);
  data.tests=checkReview(data.preparations);
  data.tests.transients=require('./check-sound.cjs').validate();
  return data;
}
function attach(data,manifest){
  const status=readKit(path.join(local,'coordination'),'reload');
  assert.equal(status.revision,manifest.revision);
  data.kit={revision:manifest.revision,sha256:manifest.sha256,presets:manifest.items.length-1,
    cards:cards.map(({name,price,code,title})=>({name,price,code,title})),preview:lineups.at(-1).name,
    pairs,last:status.last};
  return data;
}
async function check(){
  const products=build.products();checkCards(products);
  const data=measure(products.input);
  await require('../movement/check-kit.cjs').exercise('reload',products);
  const manifest=build.saveBuild(products.active);
  attach(data,manifest);
  console.log('Österbottens • three private cards, one changed byte per selected command list, '+data.kit.presets+
    ' setups, '+manifest.sha256.slice(0,12)+'. Existing motion, sound and firing settings retained.');
  console.log('22 archives, 10 shared fragments, 28 possible table names. No shared replacement. '+
    data.tests.sequences+' shifted observations, '+data.tests.corners+' reference bounds and '+
    data.tests.transients+' synthetic transients passed.');
  console.log('230 poses independently checked. At ±75 ms all 192 low side projections match. Across 2,176 views a midpoint check excludes seven wrong and 45 correct matches. '+data.tests.trials+' paired interval boundaries passed.');
  return data;
}
function write(data){
  const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
  const tokens={data:JSON.stringify(data).replaceAll('<','\\u003c'),logic:read('timing.js'),
    audio:read('onsets.js'),view:read('view.js')};
  const html=read('view.html').replace(/\{\{(\w+)\}\}/g,(_,key)=>{assert(Object.hasOwn(tokens,key));return tokens[key];});
  save('coordination/reload.json',JSON.stringify(data,null,2)+'\n');
  return save('coordination/reload.html',html);
}
module.exports={check,checkReview,write,attach,measure};
if(require.main===module)check().then(write).catch(e=>{console.error(e);process.exitCode=1;});
