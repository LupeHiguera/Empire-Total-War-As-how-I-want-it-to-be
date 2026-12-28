'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const game=process.argv[2]||path.join(process.env['ProgramFiles(x86)']||'C:/Program Files (x86)',
  'Steam','steamapps/common/Empire Total War/data');
const local=path.join(root,'local');

// Local comparison products have fixed names and never go to an installation,
// a linked author's directory, a profile or a committed source directory.
function save(relative,data,{immutable=false}={}){
  assert(/^(?:company|morale|coordination)\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\.(?:pack|candidate|json|html|md)$/.test(relative));
  const file=path.join(local,relative),dirs=relative.split('/').slice(0,-1);
  const installation=fs.realpathSync(game);
  const outside=p=>{
    const diff=path.relative(installation,p);
    assert(diff==='..'||diff.startsWith('..'+path.sep)||path.isAbsolute(diff),'Unsafe destination under Empire data');
  };
  outside(path.join(fs.realpathSync(root),'local',relative));
  let current=root;
  for(const name of ['local',...dirs]){
    current=path.join(current,name);
    try {fs.mkdirSync(current);} catch(e){if(e.code!=='EEXIST')throw e;}
    assert(fs.lstatSync(current).isDirectory(),'Unsafe output folder');
    outside(fs.realpathSync(current));
  }
  const b=Buffer.isBuffer(data)?data:Buffer.from(data);
  if(fs.existsSync(file)){
    const s=fs.lstatSync(file);
    assert(s.isFile()&&s.nlink===1&&s.size<=64*1024*1024,'Unexpected local product');
    if(fs.readFileSync(file).equals(b))return file;
    assert(!immutable,'Content at an immutable comparison path changed');
  }
  if(immutable)fs.writeFileSync(file,b,{flag:'wx'});
  else{
    const temp=path.join(path.dirname(file),randomUUID()+'.tmp');
    fs.writeFileSync(temp,b,{flag:'wx'});
    fs.renameSync(temp,file);
  }
  assert(fs.readFileSync(file).equals(b));
  return file;
}
function report(name,value){
  assert(['company','morale'].includes(name));
  const file=ext=>fs.readFileSync(path.join(__dirname,'../'+name+'/view.'+ext),'utf8');
  const data=JSON.stringify(value).replaceAll('<','\\u003c');
  const tokens={data,program:file('js'),styles:fs.readFileSync(path.join(__dirname,'field.css'),'utf8')};
  if(name==='morale')tokens.rules=fs.readFileSync(path.join(__dirname,'../morale/rules.js'),'utf8');
  const html=file('html').replace(/\{\{(\w+)\}\}/g,(_,k)=>{assert(Object.hasOwn(tokens,k));return tokens[k];});
  assert(!/\{\{\w+\}\}/.test(html));
  save('coordination/'+name+'.json',JSON.stringify(value,null,2)+'\n');
  save('coordination/'+name+'.html',html);
}
module.exports={root,game,local,save,report};
