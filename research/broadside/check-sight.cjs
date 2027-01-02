'use strict';
const assert=require('node:assert/strict');
const api=require('./sight.js'),signals=require('../contact/signal.js');
const {W,H,presets}=api;
function projection(board,pose,item,rounded=true){
  // Independent polar rotations. First roll X/Y about the longitudinal
  // axis, then rotate in the screen plane and shift the image vertically.
  const {g}=item,x=g.x+1,y=g.y+.74;
  const radians=deg=>deg*Math.PI/180;
  const h=Math.hypot(x,y)*Math.sin(Math.atan2(y,x)-radians(pose.heel))-board.y0;
  const z=g.z-board.z0;
  const angle=Math.atan2(h,z)+radians(pose.bank);
  const radius=Math.hypot(z,h)*board.scale;
  const snap=rounded?Math.round:n=>n;
  return {x:snap(W/2+radius*Math.cos(angle)),y:snap(H/2+pose.down-radius*Math.sin(angle))};
}
// Rebuild the coverage using projections along and across a unit vector
// between the two measured fittings. No differencing of camera angles.
function independentlyAligned(board,pose,errors){
  const basis=(points,[aft,fore])=>{
    const [p,q]=board.ends.map(i=>points[i]);
    const a=p.y+aft,b=q.y+fore;
    const x=q.x-p.x,y=b-a,length=Math.hypot(x,y);
    return {x:(p.x+q.x)/2,y:(a+b)/2,u:x/length,v:y/length};
  };
  const first=basis(board.start,[0,0]);
  const bands=api.names.map(()=>({top:H,bottom:0}));
  for(let t=0;t<=20;t++){
    const step=Object.fromEntries(Object.entries(pose).map(([k,v])=>[k,v*t/20]));
    const points=board.guns.map(g=>projection(board,step,{g},false));
    const last=basis(points,errors.map(n=>n*t/20));
    points.forEach((p,i)=>{
      const x=p.x-last.x,y=p.y-last.y;
      const along=x*last.u+y*last.v,across=y*last.u-x*last.v;
      const row=Math.round(first.y+along*first.v+across*first.u);
      const band=bands[board.guns[i].deck-1];
      band.top=Math.min(band.top,row-2);
      band.bottom=Math.max(band.bottom,row+3);
    });
  }
  return bands;
}
function probes(board,items){
  // Send independent pulses through the real scanner in short batches.
  // Their 300 ms spacing also exercises grouping without merging neighbours.
  const dark=new Uint8ClampedArray(W*H*4),light=new Uint8ClampedArray(dark.length);
  for(let k=0;k<items.length;k+=90){
    const rows=items.slice(k,k+90);
    const run=signals.scan({mode:'decks',width:W,height:H,zones:board.zones});
    const expected=[];
    run.push(0,dark);
    for(const [i,item] of rows.entries()){
      const t=100+300*i;
      run.push(t-50,dark);
      if(item.active)for(let y=item.p.y-2;y<=item.p.y+2;y++){
        for(let x=item.p.x-2;x<=item.p.x+2;x++)light.set([244,186,51,255],4*(y*W+x));
      }
      run.push(t,light);
      run.push(t+100,dark);
      run.push(t+200,dark);
      for(const j of item.hits)expected.push([t,j]);
      light.fill(0);
    }
    const scan=run.finish();
    assert.deepEqual(scan.gaps,[]);
    assert.deepEqual(scan.events.map(e=>[e.at,e.area]),expected);
  }
}
function sweep(board){
  const summary=api.modes.map(()=>({complete:0,middle:0,affected:0}));
  let cases=0;
  for(let heel=-16;heel<=16;heel++)for(let bank=-4;bank<=4;bank++){
    const pose={heel,bank,down:0};
    const span=api.allowance(board,pose,'grape');
    for(let down=-32;down<=32;down++){
      cases++;
      for(const [k,mode] of api.modes.entries()){
        const q=api.score(board,{...pose,down},'grape',mode),c=q.counts;
        const tally=summary[k];
        assert.equal(c.right+c.wrong+c.split+c.miss,c.total);
        if(mode==='fixed')assert.equal(q.room>=0,!!span&&span[0]<=down&&down<=span[1]);
        if(c.right===c.total)tally.complete++;
        if(c.falseMiddle)tally.middle++;
        tally.affected+=c.total-c.right;
      }
    }
  }
  assert.equal(cases,19305);
  assert(summary[1].complete>summary[0].complete);
  assert(summary[2].complete>summary[1].complete);
  assert(summary[2].affected<summary[1].affected&&summary[1].affected<summary[0].affected);
  return summary;
}
function inspect(board){
  const custom=board.key==='gnw_nordstjernan';
  const expected=custom?[8,14,13]:[6,10,11];
  assert.deepEqual(board.rows.map(r=>r.ids.length),expected);
  assert.deepEqual(board.rows.map(r=>Array.from(new Set(r.ids.map(j=>board.guns[j].weight)))),
    custom?[[9],[12],[24]]:[[9],[9],[18]]);
  assert.equal(board.start.length,expected.reduce((a,b)=>a+b));
  const level=api.score(board,presets.level,'all');
  assert.equal(level.counts.right,level.items.length);
  assert(level.room>0);
  const tests=[];
  for(const p of Object.values(presets)){
    const raw=api.score(board,p,'all');
    for(const item of raw.items)assert.deepEqual(item.p,projection(board,p,item));
    tests.push(...raw.items);
    const grouped=api.score(board,p,'grape');
    assert.deepEqual(api.detect(board,grouped.items),
      Array.from(new Set(grouped.items.flatMap(v=>v.hits))).sort());
    for(const method of api.modes){
      const r=api.score(board,p,'all',method);
      if(p.heel===0&&method==='pair')assert.deepEqual(r.items.map(v=>v.p),level.items.map(v=>v.p));
      const t=api.trace(board,p,method);
      if(method==='pair')assert.deepEqual(t.tracks,independentlyAligned(board,p,[0,0]));
      for(const end of [level,r])for(const q of end.items){
        const band=t.tracks[q.g.deck-1];
        assert(band.top<=q.p.y-2&&q.p.y+2<band.bottom);
      }
      assert.equal(t.lost===null,t.gaps.every(v=>v>=2));
    }
  }
  const stress=api.sensitivity(board,presets.heel,'grape');
  assert.equal(stress.cells.length,169);assert.equal(stress.cells[84].kind,'clear');
  assert(stress.cells.every(c=>c.kind==='lost'?c.errors>0:c.errors===0));
  for(const pose of [{heel:16,down:32,bank:4},{heel:-16,down:-32,bank:-4}]){
    for(const e of [[-6,6],[6,-6],[-6,-6],[6,6]]){
      const t=api.trace(board,pose,'pair',e);
      assert.deepEqual(t.tracks,independentlyAligned(board,pose,e));
      assert(t.tracks.every(b=>b.top>=0&&b.bottom<=H));
    }
  }
  if(custom){
    const fixed=api.score(board,presets.heel);
    assert.deepEqual(fixed.counts,{total:21,right:9,wrong:6,split:1,miss:5,falseMiddle:7});
    assert(fixed.items.filter(q=>q.g.deck===2).every(q=>!q.active));
    assert.deepEqual(api.detect(board,fixed.items),[0,1,2]);
    assert.deepEqual(api.detect(board,api.score(board,presets.level).items),[0,2]);
    assert.deepEqual(api.allowance(board,presets.level,'grape'),[-4,5]);
    assert.deepEqual(api.allowance(board,presets.heel,'grape'),[-17,-12]);
    assert.deepEqual(api.trace(board,presets.heel).gaps,[-4,-8]);
    assert.deepEqual(api.trace(board,presets.heel,'pair').gaps,[10,5]);
    assert.equal(stress.clear,81);assert.equal(stress.right,140);
    assert.equal(stress.nearest.peak,5);
    const {aft,fore}=stress.nearest;
    const missed=api.score(board,presets.heel,'grape','pair',[aft,fore]);
    assert.equal(missed.counts.split,1);
    tests.push(...missed.items,...fixed.items);
  }
  probes(board,tests);
  const totals=sweep(board);
  // Freeze only the calibrated controls. A changed custom model should be
  // reviewed before accepting a different projection into the field guide.
  if(custom){
    assert.deepEqual(totals.map(v=>v.complete),[1321,7150,19305]);
    assert.deepEqual(totals.map(v=>v.middle),[17981,12155,0]);
  }else assert.deepEqual(totals.map(v=>v.complete),[2507,9620,19305]);
  console.log('Deck camera • '+board.name+' • '+tests.length+' isolated scanner checks. '+
    totals.map(v=>v.complete).join(' / ')+' of 19305 views kept every active label with fixed, one and two ideal references.');
}
function check(data){
  const models=api.models(data);
  assert.equal(models.length,data.ship?2:1);
  for(const model of models)inspect(api.prepare(model));
  const copy=fn=>{const m=structuredClone(models[0]);fn(m);return m;};
  for(const fn of [m=>m.guns[0].x=-1,m=>m.guns[1].id=m.guns[0].id,m=>m.guns[2].deck=4,
    m=>m.guns[1].z=NaN,m=>m.guns[0].range=0,m=>m.guns.length=1,m=>m.tag.height=.6]){
    assert.throws(()=>api.prepare(copy(fn)));
  }
  const b=api.prepare(models[0]);
  for(const bad of [{heel:16.1},{down:33},{bank:-5},{down:'2'},{heel:NaN}]){
    assert.throws(()=>api.score(b,{...presets.level,...bad}));
  }
  assert.throws(()=>api.score(b,presets.level,'all','wrong'));
  assert.throws(()=>api.score(b,presets.level,'fire','fixed'));
  assert.throws(()=>api.score(b,presets.level,'all','fixed',[0,1]));
  assert.throws(()=>api.score(b,presets.level,'all','pair',[7,0]));
  assert.throws(()=>api.score(b,presets.level,'all','pair',[0]));
}
if(require.main===module)check(require('./check.cjs').assemble());
module.exports=check;
