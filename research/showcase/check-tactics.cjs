'use strict';
// Offline, read-only. The page runs standalone, the test compares it to the actual roster plan.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const vm=require('node:vm');
const {formations}=require('./plan.cjs');
const html=fs.readFileSync(path.join(__dirname,'tactics.html'),'utf8');
const parts=Object.fromEntries([...html.matchAll(/<script id="([\w-]+)">([\s\S]+?)<\/script>/g)].map(m=>[m[1],m[2]]));
assert.deepEqual(Object.keys(parts),['formation-model','drawing','controller']);
new vm.Script(parts.controller);
const {Tactics,Drawing}=vm.runInNewContext(parts['formation-model']+parts.drawing+'\n;({Tactics,Drawing})');
const count=(s,re)=>[...s.matchAll(re)].length;
assert.deepEqual(Array.from(Tactics.years),formations.map(f=>f.year));
assert.throws(()=>Tactics.formation(1700,1),/Unknown year/);
assert.throws(()=>Tactics.formation(1712,5),/Unknown stage/);
for(const {year,cards} of formations){
  const early=year===1712;
  const roll=Drawing.roll(year);
  assert.equal(new Set(Tactics.names[year]).size,8);
  assert.equal(count(roll,/class="company"/g),8);
  for(const company of roll.split('<div class="company">').slice(1)){
    assert.equal(count(company,/class="private"/g),144);
    assert.equal(count(company,/class="corporal"/g),6);
  }
  const battlefield=[];
  for(const stage of [0,1,2,3,4,'horse']){
    const f=Tactics.formation(year,stage);
    battlefield.push(f);
    assert.equal(f.men.length,1200);
    assert.equal(new Set(f.men.map(m=>m.id)).size,1200);
    assert.equal(new Set(f.men.map(m=>[m.battalion,m.x,m.rank].join('/'))).size,1200);
    assert.equal(f.width,early?(stage==='horse'?100:150):200);
    assert.equal(f.depth,early?(stage==='horse'?6:stage<2?4:2):3);
    for(const c of f.cards){
      for(const key of ['role','men','files','ranks','position','battalion','officer','music'])
        assert.equal(c[key],cards[c.id][key],year+' card '+c.id+' '+key);
      const posts=f.men.filter(m=>m.card===c.id);
      assert.equal(posts.length,c.men);
      assert.ok(posts.every(m=>m.role===c.role&&m.battalion===c.battalion));
      assert.ok(posts.every(m=>m.x>0&&m.x<f.width&&m.slot===Math.floor(m.x)&&m.rank>=0&&m.rank<f.depth));
      const from=c.anchor-6;
      const svg=Drawing.detail(f,c.id,from);
      const ids=Array.from(f.men.filter(m=>m.battalion===c.battalion&&m.slot>=from&&m.slot<from+12),m=>m.id);
      assert.deepEqual([...svg.matchAll(/data-close="(\d+)"/g)].map(m=>+m[1]),ids);
      assert.equal(ids.length,12*(f.mixed?6:early?4:3));
    }
    const volley=f.men.filter(m=>m.fire);
    assert.equal(volley.length,stage===2?(early?400:1200):stage===3?(early?400:800):0);
    assert.ok(volley.every(m=>m.role!=='Pikes'));
    assert.equal(f.men.filter(m=>m.kneel).length,!early&&(stage===2||stage===3)?400:0);
    if(f.mixed)assert.ok(f.men.every(m=>(m.role==='Pikes')===(m.rank===2||m.rank===3)));
    for(const view of ['all','I','II']){
      const all=view==='all', show=all?6:3;
      const svg=Drawing.overview(f,view,view==='II'?3:0,0);
      assert.doesNotMatch(svg,/NaN|undefined|Infinity/);
      assert.equal(count(svg,/data-post="/g),all?1200:600);
      assert.equal(count(svg,/data-command="/g),show);
      assert.equal(count(svg,/href="#map-flag"/g),show);
      assert.equal(count(svg,/href="#map-captain"/g),show/3);
      assert.equal(count(svg,/href="#map-lieutenant"/g),show*2/3);
      assert.equal(count(svg,/href="#map-drum"/g),show*2/3);
      assert.equal(count(svg,/href="#map-fife"/g),show/3);
      assert.equal(count(svg,/href="#map-flash"/g),all?volley.length:volley.length/2);
      const {dx,span,origin}=Drawing.geometry(f,view);
      assert.equal(dx,all?4:8);
      assert.equal(span,dx*f.width);
      assert.ok(origin('I')>=0&&origin('II')+span<=1720);
    }
    for(const b of ['I','II']){
      const men=f.men.filter(m=>m.battalion===b);
      assert.equal(men.length,600);
      for(let rank=0;rank<f.depth;rank++)assert.equal(men.filter(m=>m.rank===rank).length,600/f.depth);
    }
  }
  for(const man of battlefield[0].men){
    const first=battlefield[2].men[man.id],last=battlefield[3].men[man.id];
    assert.equal(first.fire,early?man.role==='Muskets'&&man.original>=2:true);
    assert.equal(last.fire,early?man.role==='Muskets'&&man.original<2:man.original>0);
  }
}
console.log('Both Uppland rosters match. Checked 12 formations, 36 map views, 72 close views and 16 company rolls.');
