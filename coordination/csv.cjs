'use strict';
// Local sound manifests use simple headers and one record per line.
const assert=require('node:assert/strict');
module.exports=function csv(buffer,name,count){
  const records=buffer.toString('utf8').replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/);
  const headings=records.shift().split(',');
  assert.equal(new Set(headings).size,headings.length,name);
  assert(headings.every(h=>/^\w+$/.test(h)),name);
  assert.equal(records.length,count,name);
  return records.map(line=>{
    const matches=[...(line+',').matchAll(/(?:"((?:[^"]|"")*)"|([^,"]*)),/g)];
    assert.equal(matches.map(m=>m[0]).join(''),line+',');
    assert.equal(matches.length,headings.length);
    return Object.fromEntries(matches.map((m,i)=>[headings[i],m[2]??m[1].replaceAll('""','"')]));
  });
};
