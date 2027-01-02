'use strict';
// One local build command. Fixed tool list, no scheduler or game launcher.
// Each check runs in a fresh process so its render buffers can be released.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..');
const steps=[
  'check-tactics','drill/check','formations/check','../melee/check','check',
  'compat/check','livery/check','markers/check','command/check',
  'paint/build','paint/check','paint/preview','paint/loupe','paint/check-loupe',
  'studio','field','hat-preview','turn','identity/distance','livery/proof','livery/movement','markers/proof',
  'motion/build','motion/check','motion/check-view',
  'grenadiers/check','grenadiers/build','grenadier-motion/build','grenadier-motion/check',
  'grenadier-motion/check-view','wing/build','wing/check','wing/check-view','grenadiers/check-view',
  '../melee/check-view','../melee/pair/check','../melee/pair/check-view',
  '../melee/fitted/build','../melee/fitted/check-equipment','../melee/fitted/check','../melee/fitted/check-view',
  '../melee/parade/build','../melee/parade/check','../melee/parade/check-view',
  'check-view','check-exhibition'
];
function review(){
  assert.equal(process.argv.length,2,'Run this command without arguments. For read-only verification use verify-exhibition.cjs.');
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  const env={...process.env};
  const chrome=env.CHROME_PATH||env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  if(fs.existsSync(chrome))env.PLAYWRIGHT_CHROMIUM_EXECUTABLE=env.CHROME_PATH=chrome;
  for(const pkg of ['@napi-rs/canvas','playwright'])require.resolve(pkg);
  const paths=steps.map(step=>path.resolve(__dirname,step+'.cjs'));
  for(const p of paths)assert(fs.statSync(p).isFile(),p);
  for(const [i,p] of paths.entries()){
    const name=path.relative(root,p);
    console.log('\n['+(i+1)+'/'+paths.length+']',name);
    const result=spawnSync(process.execPath,[p],{cwd:root,env,windowsHide:true,stdio:'inherit'});
    if(result.error)throw result.error;
    if(result.status!==0)throw Error(name+' did not pass ('+(result.signal||result.status)+')');
  }
  console.log('\nReview passed. Open',path.join(root,'local/showcase/index.html'));
}
if(require.main===module)review();
