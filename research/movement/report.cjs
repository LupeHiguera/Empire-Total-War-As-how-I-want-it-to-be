'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {save,local}=require('../company/local.cjs');
const {cards,pairs,groups}=require('./plan.cjs');
const {readKit}=require('./receipt.cjs');
const source=k=>fs.readFileSync(path.join(__dirname,k),'utf8');
function page(status,report){
  const payload={status,report,cards:cards.map(({id,name,code,title,price})=>({id,name,code,title,price})),pairs,
    groups:groups.map(({name,id,ids,title})=>({name,id,ids,title}))};
  const values={data:JSON.stringify(payload).replaceAll('<','\\u003c'),script:source('view.js'),style:source('view.css')};
  return source('view.html').replace(/\{\{(\w+)\}\}/g,(_,name)=>{
    assert(Object.hasOwn(values,name));return values[name];
  });
}
function write(status,report){
  const actual=readKit(path.join(local,'coordination'));
  if(status)assert.equal(actual.revision,status.revision);
  const stats=report||require('./guards.cjs').study(require('./build.cjs').source());
  return save('coordination/movement.html',page(actual,stats));
}
module.exports={page,write};
if(require.main===module)console.log(write());
