'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
module.exports=function(data,folder){
  const source=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
  // Other offline tools consume #source. Keep optional refit geometry separate.
  const {refit=null,height,...existing}=data;
  assert(height&&height.hulls.length);
  const encode=value=>JSON.stringify(value).replaceAll('<','\\u003c').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029');
  const tokens={logic:source('study.js'),reach:source('reach.js'),trial:source('trial.js'),
    data:encode(existing),refit:encode(refit),ports:source('ports.js'),view:source('view.js')};
  function write(file,template,parts){
    const html=source(template).replace(/\{\{(\w+)\}\}/g,(_,k)=>{
      assert(Object.hasOwn(parts,k));return parts[k];
    });
    const temp=path.join(folder,randomUUID()+'.tmp');
    fs.writeFileSync(temp,html,{flag:'wx'});
    fs.renameSync(temp,path.join(folder,file));
  }
  const models=require('./sight.js').models(data);
  write('deckwatch.html','sight.html',{models:encode(models),signals:source('../contact/signal.js'),
    study:source('study.js'),logic:source('sight.js'),view:source('sight-view.js')});
  write('gunports.html','height.html',{study:encode(height),script:source('height.js')});
  write('broadside.html','view.html',tokens);
};
