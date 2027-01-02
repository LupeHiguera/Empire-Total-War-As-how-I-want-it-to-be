'use strict';
// Build an offline page from local measurements. No engine, browser or
// pack is required to open the result after it has been generated.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const {gzipSync,gunzipSync}=require('node:zlib');
const {digest}=require('../../../coordination/variant.cjs');
const local=path.resolve(__dirname,'../../../local');
const root=path.join(local,'broadside/recoil');
const limit=16*1024*1024;
function target(name){
  assert(/^(?:index\.html|report\.json|deck\.json|browser\.json|breech\.png|clearance\.png|steps\.png|sight\.png|phone\.png|fleet\.png|pair\.png|pair-steps\.png|wheels\.png)$/.test(name));
  return path.join(root,name);
}
function read(name){
  const file=target(name),st=fs.lstatSync(file);
  assert(st.isFile()&&st.nlink===1&&st.size>0&&st.size<=limit&&fs.realpathSync(file)===file);
  return fs.readFileSync(file);
}
function save(name,bytes){
  const file=target(name);
  assert(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=limit);
  for(const dir of [local,path.dirname(root),root]){
    if(!fs.existsSync(dir))fs.mkdirSync(dir);
    assert(fs.lstatSync(dir).isDirectory()&&fs.realpathSync(dir)===dir);
  }
  if(fs.lstatSync(file,{throwIfNoEntry:false})&&read(name).equals(bytes))return;
  const temp=file+'.'+randomUUID()+'.tmp';
  fs.writeFileSync(temp,bytes,{flag:'wx'});
  fs.renameSync(temp,file);
  assert(read(name).equals(bytes));
}
function make(study,report){
  const raw=Buffer.from(JSON.stringify(study));
  assert(raw.length>100000&&raw.length<48*1024*1024);
  const bytes=gzipSync(raw,{level:6});
  assert(gunzipSync(bytes,{maxOutputLength:raw.length}).equals(raw));
  const source=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replace(/\r\n/g,'\n');
  const vars={
    STYLE:source('theme.css'),LOGIC:source('logic.js'),DRAW:source('drawing.js'),VIEW:source('view.js'),
    STAMP:digest(bytes),MEASURE:bytes.toString('base64'),SIZE:String(raw.length)
  };
  const used=new Set();
  const html=source('index.html').replace(/@@([A-Z]+)@@/g,(_,key)=>{
    assert(Object.hasOwn(vars,key)&&!used.has(key));
    used.add(key);return vars[key];
  });
  assert.equal(used.size,Object.keys(vars).length);
  const page=Buffer.from(html);
  const note={...report,change:study.change,study:digest(raw),page:digest(page),payload:vars.STAMP,
    raw:raw.length,bytes:page.length};
  save('index.html',page);
  save('report.json',Buffer.from(JSON.stringify(note,null,2)+'\n'));
  return note;
}
module.exports={root,limit,read,save,make};
