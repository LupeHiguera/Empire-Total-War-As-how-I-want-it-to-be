'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
module.exports=function(data,folder){
  const source=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
  const payload=JSON.stringify(data).replaceAll('<','\\u003c').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029');
  const tokens={logic:source('study.js'),data:payload,view:source('view.js')};
  const template=source('view.html');
  const html=template.replace(/\{\{(\w+)\}\}/g,(_,k)=>{
    assert(Object.hasOwn(tokens,k));return tokens[k];
  });
  const temp=path.join(folder,randomUUID()+'.tmp');
  fs.writeFileSync(temp,html,{flag:'wx'});
  fs.renameSync(temp,path.join(folder,'broadside.html'));
};
