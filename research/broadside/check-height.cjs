'use strict';
const assert=require('node:assert/strict');
const {direction}=require('./geometry.cjs');
const {cut,blocked,contains,classify,index,counts,status,coverage}=require('./height.cjs');
const {reference}=require('./check-math.cjs');
const {marker,fragment,measure}=require('./cannon.cjs');
const {header}=require('../animation/clips.cjs');
function shapes(){
  const origin={x:0,y:0,z:0},dir=[1,0,0];
  const test=(face,expected)=>{
    for(const side of [1,-1])for(const t of [face,face.slice().reverse()]){
      const got=cut(origin,[side,0,0],2,t.map(([x,y,z])=>[side*x,y,z]));
      if(!expected)assert.equal(got,null);
      else assert(got&&got.every((v,i)=>Math.abs(v-expected[i])<1e-9));
    }
  };
  test([[-1,0,0],[3,1,0],[1,1,0]],[.25,1]);
  test([[-2,1,1],[-1,2,-1],[-1,2,0]],null);
  test([[3,1,0],[4,2,0],[3,.7,0]],null);
  test([[1,1,.1],[1,1,1],[2,2,.2]],null);
  test([[1,.6,0],[1,.6,0],[1,.6,0]],[.6,.6]);
  test([[2,.8,0],[3,.6,1],[3,.5,-1]],[.8,.8]);
  test([[1,.5,-1],[1,.5,1],[1,.75,0]],[.5,.75]);
  const plane=(a,b)=>[[1,a,-1],[1,a,1],[1,b,0]];
  const near=[plane(.6,.7),plane(.4,.45),plane(.67,.78),plane(.9,1.1)];
  const bands=blocked(origin,dir,near);
  assert.deepEqual(bands,[[.4,.45],[.6,.78],[.9,1]]);
  for(const v of [.4,.45,.6,.77,.9,1])assert(contains(bands,v));
  assert(!contains(bands,.55)&&!contains(bands,.8));
  assert.equal(status(bands,.65,.74),'2');
  assert.equal(status(bands,.46,.59),'0');
  assert.equal(status([[.652,.653]],.6,.74),'1');
  assert.equal(status([[.5,.6]],.6,.74),'1');
  assert.throws(()=>status([],1,.5));
  // A point just off the axis falls inside the vertical band's bounding
  // capsule. A hit on this conservative bound cannot count as a witness.
  const guns=[{x:1,y:0,z:0,deck:1,id:19}];
  const cover=(z,band)=>coverage([Array(3).fill([2,.65,z])],guns,[{id:19,band}],.60,.74,{heel:0,bearing:0});
  assert.deepEqual(cover(.03,'0').open,[19]);
  assert.equal(cover(.14,'0').clear,1);
  assert.deepEqual(cover(0,'1').seen,[19]);
  assert.throws(()=>cover(.14,'1'),/contradicted/);
  for(const [h,n] of [[.5,0],[.63,1],[.67,2],[.70,3]]){
    const faces=[plane(.70,1)];
    assert.equal(classify(origin,dir,h,.03,.08,faces,blocked(origin,dir,faces)),n);
  }
  assert.throws(()=>classify(origin,dir,.6,.2,.18,near,bands));
  let seed=2411;
  const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  let checks=0;
  const found=new Set();
  for(const side of [-1,1])for(let i=0;i<160;i++){
    const g={x:side*(next()*4+.1),y:next()*6,z:next()*50-25};
    const d=direction(side,next()*12-6,next()*16-8);
    const triangles=Array.from({length:5},()=>{
      const x=g.x+side*(3.5*next()-.35),y=g.y+next()*1.8-.2,z=g.z+next()*1.9-.95;
      return Array.from({length:3},()=>[x+next()-.5,y+next()-.5,z+next()-.5]);
    });
    const subset=index(triangles)(g);
    const shadow=blocked(g,d,subset);
    assert.deepEqual(shadow,blocked(g,d,triangles));
    for(const h of [.4,.60,.733,.74,1]){
      const p=[g.x,g.y+h,g.z],q=p.map((v,j)=>v+2.55*d[j]);
      const gap=Math.min(...triangles.map(t=>reference(p,q,t)));
      const state=gap<1e-7?3:gap<=.08?2:gap<=.18?1:0;
      assert.equal(classify(g,d,h,.08,.18,subset,shadow),state);
      checks++;found.add(state);
    }
  }
  assert.equal(found.size,4);
  return checks;
}
function corrupt(){
  const u=x=>{const b=Buffer.alloc(4);b.writeUInt32LE(x);return b;};
  const f=x=>{const b=Buffer.alloc(4);b.writeFloatLE(x);return b;};
  const s=x=>{const b=Buffer.alloc(2);b.writeUInt16LE(x.length);return Buffer.concat([b,Buffer.from(x,'utf16le')]);};
  const group=id=>{
    const t=id===3?'euro_cannon_barrel_':'naval_carriage_';
    const names=['diffuse','normal','gloss_map'].flatMap(k=>[Buffer.of(0),s(t+k)]);
    const point=i=>[f(-1),f(.07*Math.cos(i*Math.PI/3)),f(.07*Math.sin(i*Math.PI/3)),Buffer.alloc(68)];
    return [u(0x12345678),u(4),...names,s(''),u(0),u(0),u(6),...[0,1,2,3,4,5].flatMap(point),
      u(6),...[0,1,2,3,4,5].map(u),u(id)];
  };
  const buf=Buffer.concat([u(4),...[4,2,3,1].flatMap(group)]);
  const sample=b=>measure(b,{q:[-.5,.5,.5,.5],t:[0,.73,0]});
  const r=sample(buf);
  assert(Math.abs(r.height-.73)<1e-5&&Math.abs(r.forward-1)<1e-5&&Math.abs(r.radius-.07)<1e-5);
  for(const at of [0,4,8,12,buf.length-4,buf.length-8,buf.length-28]){
    const data=Buffer.from(buf);data[at]=255;assert.throws(()=>sample(data));
  }
  for(let n=0;n<buf.length;n+=37)assert.throws(()=>sample(buf.subarray(0,n)));
  assert.throws(()=>sample(Buffer.concat([buf,u(0)])));
  const tag=(name,y)=>[u(4),s(name),s('0.00'),s(y),s('1.00')];
  const test=(y,k='FUSE_POSITION')=>{
    const b=Buffer.concat([f(20),f(0),u(1),s('test'),u(0xffffffff),u(1),Buffer.alloc(40),
      u(2),...tag('FIRE_POSITION',y),...tag(k,'0.20')]);
    return marker(b,header(b));
  };
  assert.deepEqual(test('0.75'),{height:.75,forward:1});
  for(const k of ['NaN','1.50','*','0.00','0.7x'])assert.throws(()=>test(k));
  assert.throws(()=>test('0.74','FIRE_POSITION'));
  assert.throws(()=>fragment(Buffer.from('version 1\nFIRE filename = "other"')));
  assert.throws(()=>fragment(Buffer.from('version 1\n')));
}
function math(){
  corrupt();return shapes();
}

function verify(s){
  const n=math();
  assert.deepEqual(s.rig.tag,{height:.74,forward:1});
  const {rig,level}=s;
  assert.equal(rig.hz,20);assert.equal(rig.clips,7);
  assert.deepEqual([rig.fire,rig.halfOut,rig.travel,rig.back,rig.startsBack,rig.halfBack],[1,.3,1,5.3,2.45,3.15]);
  assert.equal(rig.links,11);assert.equal(rig.lods,24);
  assert.equal(rig.models[6],9);assert.equal(rig.models[42],32);
  assert.deepEqual([9,12,24].map(w=>+rig.profiles[w].height.toFixed(4)),[.7205,.7344,.7372]);
  assert.equal(level,31);assert.equal(s.heels[3],0);assert.equal(s.bearings[4],0);
  assert.deepEqual(s.heels,[-6,-4,-2,0,2,4,6]);
  assert.deepEqual(s.bearings,[-8,-6,-4,-2,0,2,4,6,8]);
  const find=key=>s.hulls.find(h=>h.key===key);
  const stock=find('empire'),navy=find('navy'),current=find('current');
  assert(stock);
  for(const h of s.hulls){
    assert.match(h.stamp,/^[a-f0-9]{12}$/);
    assert.equal(h.positions.length,70);
    assert.equal(h.positions.filter(p=>p.side>0).length,35);
    assert.equal(h.span.clear+h.span.seen.length+h.span.open.length,70);
    assert.deepEqual(h.span.seen,h.positions.filter(p=>/[12]/.test(p.band)).map(p=>p.id));
    assert(h.span.cells>0&&h.span.cells<=75000);
    for(const [i,a] of h.all.entries()){
      assert.equal(a.reduce((u,v)=>u+v),4410);
      assert.deepEqual(a,counts(h.positions,i));
      assert.deepEqual(h.straight[i],counts(h.positions,i,(_,k)=>k===level));
    }
    for(const row of h.positions){
      assert.equal(row.grids.length,3);assert.equal(row.windows.length,63);
      assert.match(row.band,/^[012]{63}$/);
      for(const grid of row.grids)assert.match(grid,/^[0123]{63}$/);
      const heights=[s.author,rig.tag.height,rig.profiles[row.weight].height];
      for(const [i,limits] of row.windows.entries()){
        assert.equal(limits.length%2,0);
        let last=40000;const intervals=[];
        for(let j=0;j<limits.length;j+=2){
          const a=limits[j],b=limits[j+1];
          assert(a>=last&&b>=a&&b<=100000);last=b;
          intervals.push([a/100000,b/100000]);
        }
        if(row.band[i]==='0')assert(row.grids.every(g=>g[i]!=='3'));
        if(row.band[i]==='2')assert(row.grids.every(g=>g[i]==='3'));
        for(const [k,y] of heights.entries()){
          if(limits.every(t=>Math.abs(t/100000-y)>.0000051))
            assert.equal(contains(intervals,y),row.grids[k][i]==='3');
        }
      }
    }
  }
  if(stock.stamp==='794e5ba146ad'){
    assert.deepEqual(stock.all[1],[2634,982,614,180]);
    assert.equal(stock.span.clear,49);assert.deepEqual(stock.span.open,[]);
    assert.deepEqual(stock.positions.filter(p=>p.grids[1][level]==='3').map(p=>p.id),[15,43]);
    if(navy?.stamp==='7c52fa25c98d')assert.deepEqual(stock.positions,navy.positions);
  }
  if(current?.stamp==='0e64e7714e2a'){
    assert.deepEqual(current.all,[[4378,24,8,0],[3624,750,24,12],[3774,600,28,8]]);
    assert.equal(current.span.clear,68);assert.deepEqual(current.span.seen,[8,16]);
    assert.equal(current.positions.reduce((n,p)=>n+[...p.band].filter(x=>x==='1').length,0),12);
    assert.deepEqual(current.straight,[[70,0,0,0],[68,0,2,0],[68,0,2,0]]);
    const risks=current.positions.filter(p=>p.grids.some(grid=>grid.includes('3')));
    assert.deepEqual(risks.map(p=>p.id),[8,16]);
    for(const row of risks){
      assert.deepEqual(row.windows[level+10],[72734,100000]);
      assert.deepEqual(row.grids.map(grid=>grid[level+10]),['1','3','2']);
      for(const [i,h] of s.heels.entries())for(const [j,b] of s.bearings.entries()){
        const k=i*9+j;
        assert.equal(row.grids[1][k]==='3',h>=2&&(b===2||b===4));
        assert.equal(row.grids[2][k]==='3',h>=4&&(b===2||b===4));
      }
    }
    if(find('refit')){
      assert.equal(find('refit').span.clear,70);assert.equal(find('fittings').span.clear,70);
      assert.deepEqual(find('refit').all,[[4404,6,0,0],[3304,1007,99,0],[3418,922,70,0]]);
      assert.deepEqual(find('fittings').all,[[4410,0,0,0],[3305,1018,87,0],[3422,924,64,0]]);
    }
  }
  const summary=JSON.stringify(s);
  assert(!/\.pack|\.anim|\.dds|\.rigid|"data":|"bytes":|"faces":|"points":|"bones":|"rows":|[a-z]:\\\\/i.test(summary));
  assert(summary.length<900000);
  console.log('Naval guns • '+rig.lods+' LODs across six models, '+rig.clips+' clips • '+n+
    ' independent distance checks • '+s.hulls.length*4410*3+' height samples.');
  console.log('Centre contacts at +0.60 / tag +0.74 / measured lip per 4,410 samples: '+
    s.hulls.map(h=>h.key+' '+h.all.map(state=>state[3]).join('/')).join(' • ')+'.');
  console.log('Clear centre paths across the full height and angle intervals • '+
    s.hulls.map(h=>h.key+' '+h.span.clear+'/70 ('+h.span.open.length+' unresolved)').join(' • ')+'.');
}
module.exports={verify,math};
if(require.main===module)console.log(math()+' independent distances, clipped windows and malformed input checks passed.');
