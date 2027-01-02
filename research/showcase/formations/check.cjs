'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {audit,readScenario,inspectPreset,lineup}=require('./read.cjs');
const {guide,project}=require('./layout.cjs');
const {formations}=require('../plan.cjs');
const {readStable}=require('../../replays/reader.cjs');
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,[a,b].join(' vs '));
const {templates,scenario,showcase}=audit();
assert.deepEqual(templates.versions.map(v=>v.templates),[53,54,49,52]);
assert.equal(scenario.units,100);assert.equal(scenario.runnerUp,67);
assert.equal(showcase.years.length,2);
for(const [i,f] of formations.entries()){
  const record=showcase.years[i],diagram=guide(f.year);
  assert.equal(record.year,f.year);
  assert.deepEqual(record.files,diagram.widths);
  assert.deepEqual(diagram.offsetsFromMiddle,i?[-192,-100,-8,8,100,192]:[-125,-75,-25,25,75,125]);
  const input=path.resolve(__dirname,'../../../local/coordination/showcase',showcase.revision,'Svea_'+f.year+'.candidate');
  const b=readStable(input,65536),damaged=Buffer.from(b);
  const first=Buffer.from(f.cards[0].id,'utf16le');
  const at=damaged.indexOf(first);assert(at>0);damaged[at+first.length]^=1;
  assert.throws(()=>inspectPreset(damaged,i),/Unreviewed settings/);
  assert.throws(()=>inspectPreset(b,1-i),/Unexpected roster/);
  assert.throws(()=>inspectPreset(b.subarray(0,b.length-2),i));
  const classes=['infantry_line','infantry_melee','infantry_grenadiers'];
  const units=f.cards.map(c=>[c.id,'','infantry',c.role==='Muskets'?classes[0]:c.role==='Pikes'?classes[1]:classes[2]]);
  const land=f.cards.map(c=>Object.assign([c.id,c.men],{43:c.ranks,44:Math.fround(.85),45:2}));
  assert.equal(lineup(f.cards,units,land,classes).permutations,48);
  land[1][43]++;assert.throws(()=>lineup(f.cards,units,land,classes));
  const centre={x:13,y:-20},options={centre,cardGap:2,battalionGap:17,widths:record.files,target:{x:4,y:11}};
  for(const [x,y] of [[0,1],[1,0],[0,-1],[-1,0],[-5,3],[5,-3]]){
    const target={x:centre.x+x,y:centre.y+y};
    const shape=project(f.year,{...options,target});
    close(shape.total,diagram.frontage+25);
    close(Math.sin(shape.radians),x/Math.hypot(x,y));
    close(Math.cos(shape.radians),y/Math.hypot(x,y));
    assert.deepEqual(shape.cards.map(c=>c.id),f.cards.map(c=>c.id));
    for(const [k,c] of shape.cards.entries()){
      const dx=c.position.x-centre.x,dy=c.position.y-centre.y;
      close(dx*x+dy*y,0);
      close((dx*y-dy*x)/Math.hypot(x,y),c.offset);
      if(k){
        const prev=shape.cards[k-1];
        close(c.offset-prev.offset-(c.width+prev.width)/2,k===3?17:2);
      }
    }
  }
  for(const bad of [{widths:[1,2,3]}, {widths:Array(6)}, {widths:Array(6).fill(Infinity)},
    {target:centre},{centre:{x:NaN,y:0}},{cardGap:-1},{battalionGap:undefined}]){
    assert.throws(()=>project(f.year,{...options,...bad}));
  }
}
const pos='<position x="4" y="3"/>';
const unit='<unit name="example"><unit_type type="example"/>'+pos+
  '<orientation radians="0"/><width metres="1"/></unit>';
const xml=('<alliance>'+unit+'</alliance>').repeat(2);
assert.equal(readScenario(xml).length,2);
for(const changed of [xml.replace(pos,''),xml.replace(pos,pos+pos),xml.replace('metres="1"','metres="0"'),xml+'<alliance></alliance>']){
  assert.throws(()=>readScenario(changed));
}
console.log('Verified both private presets, twelve cards, four formation archives and 100 scenario units.');
console.log('Passed relative frontage and bearing checks for twelve layouts. No game deployment was attempted.');
