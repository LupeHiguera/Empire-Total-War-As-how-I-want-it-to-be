'use strict';
const assert=require('node:assert/strict');
const F=require('./fittings.cjs'),{direction,contact,display,panelMesh}=require('./geometry.cjs');
const {compare,indexPanels,summarize}=require('./refit.cjs');
const {reference}=require('./check-math.cjs');
function checkDistances(result){
  const {angles,length,radii}=result.refit;
  let count=0;
  for(const [name,parts] of Object.entries(result.details))for(const {id,surfaces,gap,side} of parts){
    assert.equal(id,side===1?57:70);
    // Test actual measured parts with the independent convex search. Local
    // display vertices were rounded to six decimals and gap to four places.
    for(const [heel,bearing] of [[6,4],[6,6],[6,8],[0,0],[-12,-14],[16,16]]){
      const end=direction(side,heel,bearing).map(v=>v*length);
      const distance=Math.min(...Object.values(surfaces).flat().map(t=>reference([0,0,0],end,t)));
      const margin=distance-radii[3],at=angles.indexOf(heel)*angles.length+angles.indexOf(bearing);
      assert(Math.abs(margin-gap[at]/10000)<.00006);
      if(heel===6)assert(name==='refit'?margin<0:margin>.005);
      count++;
    }
  }
  assert.equal(count,24);
  console.log(count+' independent gap measurements agree for both lower guns before and after the lift.');
}
function model(mixed=false){
  // Small artificial input exercises the parser without the optional art.
  const word=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;};
  const text=s=>{const b=Buffer.alloc(2);b.writeUInt16LE(s.length);return Buffer.concat([b,Buffer.from(s,'utf16le')]);};
  function mesh(size){
    const v=Buffer.alloc(size*3*4);
    for(let i=0;i<3;i++){
      const pos=i*size*4;
      v.writeFloatLE(i%2,pos);v.writeFloatLE(i>>1,pos+4);
      if(size===20){
        v.writeFloatLE(.25,pos+24);
        v.writeFloatLE(mixed&&i===2?.98:.90,pos+28);
      }
    }
    return [word(3),v,...size===20?[Buffer.alloc(16)]:[],word(3),word(0),word(1),word(2)];
  }
  const group=panel=>[text(panel?'damage':'display'),word(0x12345678),word(4),
    text(panel?'damage_panel_01':'compound'),Buffer.of(1),text(panel?'gnwr_side1_diffuse':'gnwr_hull'),
    Buffer.of(1),text('normal'),Buffer.of(1),text('gloss'),text('ao'),word(0),word(0),
    word(panel?3:1),word(1),...mesh(20)];
  return Buffer.concat([word(2),...group(false),...group(true),Buffer.alloc(24),...mesh(6),...mesh(6)]);
}
function check(){
  const b=model(),mesh=panelMesh(b);
  assert.equal(mesh.faces.length,1);
  assert.equal(mesh.layers.iron.length,1);
  assert.equal(mesh.hardware.length,3);
  assert.throws(()=>display(b));assert.throws(()=>panelMesh(model(true)));
  assert.throws(()=>panelMesh(b.subarray(0,b.length-1)));
  assert.throws(()=>panelMesh(Buffer.concat([b,Buffer.of(0)])));
  assert.throws(()=>F.select(mesh,[]));
  const one={layer:'iron',p:[1,2,3],pos:4,role:'damage',texture:'x',sphere:[1,2,3,1]};
  const two={...one,role:'reflection',pos:16};
  const orig=Buffer.alloc(32);
  for(const {p,pos} of [one,two])p.forEach((x,k)=>orig.writeFloatLE(x,pos-4+4*k));
  const next=Buffer.from(orig);
  const operations=F.translate(next,[one],[one,two]);
  assert.deepEqual(operations.map(x=>x.index),[4,8,16,20]);
  assert.equal(next.readFloatLE(4),Math.fround(2.025));assert.equal(next.readFloatLE(20),Math.fround(2.984));
  F.verifyBytes(orig,next,operations);
  assert.throws(()=>F.verifyBytes(orig,next,operations.slice(1)));
  for(const byte of [0,4,20,31]){
    const bad=Buffer.from(next);bad[byte]^=1;
    assert.throws(()=>F.verifyBytes(orig,bad,operations));
  }
  for(const records of [[],[two,two],[{...two,texture:'y'}],[{...two,p:[1,2,4]}]]){
    assert.throws(()=>F.mirrorRows([one],records));
  }
  assert.throws(()=>F.translate(Buffer.from(orig),[{...one,sphere:[1,2,3,.01]}],[two]));
  const gun={id:70,x:1,y:-.60,z:0,deck:3},grid={length:2.55,radii:[0,.14,.16,.18]};
  const p=[1,0,0],q=h=>direction(1,h,0).map((x,i)=>p[i]+x*grid.length);
  const test=(t,settings)=>F.boundAngles([t],[gun],grid,settings);
  const point=[3.3,.6,0],face=[point,point,point];
  assert.equal(test(face).clear,1);
  assert.deepEqual(test(face,{maxDepth:0}).unresolved,[70]);
  assert.deepEqual(test(face,{maxCells:1}).unresolved,[70]);
  assert.throws(()=>test(face,{slack:NaN}));
  // A small corner barely inside the final cap at a 3 degree heel misses
  // *all* neighbouring 2-degree probes. Adaptive coverage must catch it.
  const aimed=direction(1,3,0).map((x,i)=>p[i]+x*(grid.length+.179));
  const t=[aimed,aimed,aimed];
  for(const h of [2,4])assert(!contact(p,q(h),.18,t));
  assert(contact(p,q(3),.18,t));
  const proof=test(t,{slack:0});
  assert.equal(proof.clear,0);assert.equal(proof.hits[0].id,70);
  assert.deepEqual(summarize({angles:[0],stations:[{plus:'0',minus:'1'}]}).full,[1,1,0]);
  const pair=x=>({angles:[0],views:[{id:57,grid:x}]});
  assert.equal(compare(pair('1'),pair('0')).length,1);
  assert.throws(()=>compare(pair('0'),pair('1')));
  assert.throws(()=>compare(pair('1'),pair('2')));
  assert.throws(()=>compare(pair('1'),{angles:[0],views:[]}));
  const guns=Array.from({length:70},(_,i)=>({...gun,id:70-i,z:i*2}));
  const panels=guns.map((g,i)=>({name:'damage_panel_'+String(i+1).padStart(2,'0'),texture:'gnwr_side1_diffuse',
    triangles:4,sphere:[g.x,0,g.z,.6001]}));
  const book={panels:panels.map((m,i)=>({...m,station:i+1,material:'side1',radius:.6,centre:m.sphere.slice(0,3)}))};
  indexPanels({panels},guns,book);
  assert.throws(()=>indexPanels({panels},guns.toReversed(),book));
  book.panels[1].station=1;assert.throws(()=>indexPanels({panels},guns,book));
  console.log('Panel ordering, UV boundaries, reflected edits, preserved bytes and an obstruction between samples passed.');
}
module.exports=check;
module.exports.checkDistances=checkDistances;
if(require.main===module)check();
