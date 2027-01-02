'use strict';
const {line,branch,volleyMinimum,balanced,capacity}=require('./formation.js');
const assert=require('node:assert/strict');
const standard={total:300,width:120,current:1,blocked:3};
const model=more=>line({...standard,...more});
assert.deepEqual(model().counts,[120,120,60]);
assert.deepEqual(model().balanced,[100,120]);
assert.equal(model().terminal,false);
assert.equal(model({width:121}).terminal,true);
assert.deepEqual(model({width:121}).counts,[121,121,58]);
assert.equal(model({total:299}).terminal,true);
assert.equal(model({width:149}).terminal,true);
assert.equal(model({width:150,blocked:0}).considered,false);
assert.equal(model({width:300,blocked:0}).considered,false);
assert.equal(model({width:99}).beyond,3);
assert.equal(model().turnWait,true);
assert.equal(model().groupWait,false);
assert.equal(model({current:3}).groupWait,true);
assert.equal(model({blocked:0}).turnWait,false);
assert.equal(model().candidates,120);
assert.equal(model({blocked:1}).candidates,119);
assert.equal(model({skirmish:true}).candidates,299);
assert.equal(model({skirmish:true,blocked:0}).candidates,300);
assert.deepEqual(model().minimum,[7,8]);
assert.deepEqual(volleyMinimum(1),[1,1]);
assert.deepEqual(volleyMinimum(120),[3,3]);
assert.deepEqual(volleyMinimum(400),[10,10]);
assert.equal(capacity(300,110,.56,.85),129);
assert.equal(capacity(300,110,.56,1.10),100);
assert.equal(model({width:capacity(300,110,.56,.85)}).terminal,true);
assert.equal(model({width:capacity(300,110,.56,1.10)}).terminal,false);
assert.equal(capacity(80,110,.56,.85),80);
assert.equal(capacity(300,.56,.56,.85),1);
assert.equal(capacity(300,84.71,.56,.85),100);
for(const args of [[0,1,.56,.85],[100,.25,.56,.85],[100,1,.56,0],[100,1,Infinity,.85]])
  assert.throws(()=>capacity(...args));
assert.equal(branch(147,99,[49,49,49]).terminal,false);
assert.equal(branch(146,99,[48,49,49]).terminal,true);
assert.equal(branch(146,99,[49,48,49]).terminal,true);
assert.equal(branch(146,99,[49,49,48]).terminal,true);
assert.equal(branch(146,99,[49,49,48],false).terminal,false);
assert.equal(branch(146,99,[99,0,47]).terminal,false);
assert.equal(branch(146,99,[99,47,0]).terminal,false);
assert.equal(branch(146,99,[0,99,47]).terminal,true);
assert.equal(branch(99,99,[20,30,49]).terminal,false);
for(const invalid of [{total:0},{width:301},{width:0},{width:3.5},{blocked:-1},{current:4},{skirmish:1},
  {width:150,blocked:3},{width:150,current:3,blocked:0}])assert.throws(()=>model(invalid));
for(const bad of [[1,2,3,4],[1,,2],[1,-1,0],[99,3,0],null])assert.throws(()=>branch(99,40,bad));
let cases=0;
// Independent enumeration fills rows using the list index and checks every
// possible frontage in the UI, plus narrow formations with ignored extra rows.
for(let n=1;n<=600;n++){
  const span=balanced(n);
  for(let files=1;files<=n;files++){
    const rows=[0,0,0];
    for(let i=0;i<n&&i<3*files;i++)rows[Math.floor(i/files)]++;
    const result=line({total:n,width:files});
    assert.deepEqual(result.counts,rows);
    assert.equal(result.beyond,n-rows.reduce((a,b)=>a+b,0));
    const hasThree=n>2*files&&n<=3*files;
    const adequate=rows.every(count=>2*count+(files%2)>=files);
    assert.equal(Boolean(span&&span[0]<=files&&files<=span[1]),hasThree&&adequate);
    assert.equal(result.terminal,n>2*files&&!adequate);
    cases++;
  }
}
console.log(cases.toLocaleString('en-US')+' layouts checked, including partial ranks, odd widths and the 120 to 121 boundary.');
console.log('Separate blockers, volley rounding, active groups and short-rank checks passed. Conditional arithmetic only.');
