'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const Drill=require('./drill.js');
const {formations}=require('../plan.cjs');
for(const name of ['controls.js','paint.js','drill.js'])new vm.Script(fs.readFileSync(path.join(__dirname,name),'utf8'));
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
assert.deepEqual([...html.matchAll(/<script src="(.+?)"/g)].map(m=>m[1]),['drill.js','paint.js','controls.js']);
assert.doesNotMatch(html,/https?:\/\//);
assert.throws(()=>Drill.plan(1690));
assert.throws(()=>Drill.plan(1775,'fast'));
assert.throws(()=>Drill.plan(1775,'rush','immediate'));
for(const invalid of [-1,1.01,NaN,Infinity,'1'])assert.throws(()=>Drill.plan(1775,'rush','manual',invalid));
let checks=0;
for(const {year,cards} of formations){
  for(const pace of ['rush','steady']){
    const plans=Object.fromEntries(Drill.modes.map(key=>[key,Drill.plan(year,pace,key)]));
    const {threat,manual,ranks,volley,front}=plans;
    assert.equal(threat.men.length,year===1712?72:75);
    assert.equal(threat.armed.length,year===1712?48:75);
    // Preserve the full plan's ratios and rank counts while keeping the sample small.
    for(const role of ['Muskets','Pikes','Grenadiers']){
      const n=threat.men.filter(m=>(m.pike?'Pikes':m.gren?'Grenadiers':'Muskets')===role).length;
      assert.equal(n*600,cards.slice(0,3).filter(c=>c.role===role).reduce((s,c)=>s+c.men,0)*threat.men.length);
    }
    for(const p of Object.values(plans)){
      assert.equal(p.ranks,cards[0].ranks);
      assert.deepEqual(p.men.map(m=>m.ready),manual.men.map(m=>m.ready));
      for(const m of p.men){
        if(m.shot===null)continue;
        assert.ok(!m.pike&&m.ready<=m.shot&&m.shot<p.cutoff&&m.shot>=p.entry);
        for(const ahead of p.men.filter(other=>other.file===m.file&&other.rank<m.rank))assert(ahead.formed<m.shot);
      }
      let fired=0;
      for(let step=0;step<=100;step++){
        const t=p.end*step/100,f=Drill.frame(p,t);
        assert.ok(f.fired>=fired&&f.fired<=p.total&&f.ready+f.fired<=p.armed.length);
        assert.equal(f.rows.reduce((a,r)=>a+r.count,0),p.armed.length);
        fired=f.fired;
        for(const m of p.men){
          const {x,y}=Drill.pose(p,m,t);
          assert(x>0&&x<1176&&y>0&&y<660);
        }
        checks++;
      }
      assert.equal(fired,p.total);
      assert.equal(Drill.frame(p,p.end).phase,'Contact');
    }
    assert.equal(manual.total,0);
    assert.ok(front.total>0&&front.armed.every(m=>m.shot===null||m.rank===0));
    assert.equal(new Set(volley.armed.filter(m=>m.shot!==null).map(m=>m.shot)).size,1);
    assert.equal(threat.order,pace==='rush'?'volley':'ranks');
    assert.ok(threat.total>front.total);
    if(pace==='rush'){
      assert.equal(new Set(threat.armed.filter(m=>m.shot!==null).map(m=>m.rank)).size,threat.ranks);
      assert.ok(ranks.total<plans.threat.total);
    }else{
      assert.deepEqual(threat.men,ranks.men);
      assert.equal(new Set(ranks.armed.filter(m=>m.shot!==null).map(m=>m.shot)).size,year===1712?2:3);
    }
    for(let i=0;i<=1000;i++){
      const t=i/1000,p=Drill.plan(year,pace,'manual',t);
      assert.equal(p.total,Drill.frame(manual,t).ready);
      assert.equal(Drill.frame(p,t).fired,p.total);
      if(t>0)assert.equal(Drill.frame(p,t-.00001).fired,0);
      if(t<manual.entry||t>=manual.cutoff)assert.equal(p.total,0);
      checks++;
    }
  }
}
console.log('Both periods, both cavalry approaches and five firing orders passed. Checked '+checks+' frames and firing windows.');
