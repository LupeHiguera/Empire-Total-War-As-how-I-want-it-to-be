'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {setTimeout:wait}=require('node:timers/promises');
const {digest}=require('../../../coordination/variant.cjs');
const {prepare,clips,local}=require('./sample.cjs');
const {compose,W,H}=require('./scene.cjs');
const {animate}=require('./preview.cjs');
const home=path.join(local,'melee','parade');
function save(file,data){
  assert(/^(?:cover\.png|players\.png|preview\.webp|index\.html|measurements\.json|(?:line|band|ripple)-\d{3}\.webp)$/.test(file));
  const output=path.join(home,file);
  if(fs.existsSync(output)){const info=fs.lstatSync(output);assert(info.isFile()&&info.nlink===1)}
  fs.writeFileSync(output,data);
}
const id=(scene,f)=>scene+'-'+String(f).padStart(3,'0')+'.webp';
function player(report){
  const stills=Array.from({length:119},(_,i)=>{
    const name=id(i<46?'line':'ripple',i);
    const bytes=fs.readFileSync(path.join(home,name));
    assert.equal(digest(bytes),report.frames[name]);
    return bytes;
  });
  save('preview.webp',animate(stills));
  const page=fs.readFileSync(path.join(__dirname,'page.html'),'utf8').replace('<!--REVISION-->',report.revision);
  assert(!/https?:|data:|\.dds|\.pack|\.anim\b|variant_weighted_mesh/.test(page));
  save('index.html',page);
}
async function build(options={}){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  const data=prepare(options),draw=compose(data);
  const timings=Object.fromEntries(Object.entries(data.library).map(([key,c])=>[key,{sample:clips[key],durationMs:c.duration*50,hash:c.hash}]));
  const report={revision:data.revision,pack:data.pack,hz:20,width:W,height:H,timings,
    line:data.line.clock,seams:data.line.seams,files:data.ripple.map(t=>({seams:t.seams,clock:t.clock})),
    band:{fife:data.flute.clock,drum:data.drum.clock},margins:{},frames:{}};
  fs.mkdirSync(home,{recursive:true});assert(!fs.lstatSync(home).isSymbolicLink());
  // The first 2.30 seconds are identical across all three firing modes.
  // The direct version also shares the held version's entire second half.
  for(const [scene,start,end] of [['line',0,150],['ripple',46,118],['band',0,106]]){
    let min=Infinity;
    for(let f=start;f<=end;f++){
      const {canvas,clearance}=draw(scene,f);
      assert(clearance>0,scene+' crop '+f+' '+clearance);
      min=Math.min(min,clearance);
      const name=id(scene,f),bytes=canvas.toBuffer('image/webp',91);
      save(name,bytes);report.frames[name]=digest(bytes);
      if((scene==='ripple'&&f===91)||(scene==='band'&&f===36)){
        const cover=scene==='band'?'players.png':'cover.png';
        const png=canvas.toBuffer('image/png');save(cover,png);report[cover]=digest(png);
      }
      if(f%4===0)await wait(45);
    }
    report.margins[scene]=+min.toFixed(2);
    console.log('Finished '+scene+' • minimum margin '+report.margins[scene]+' px');
  }
  save('measurements.json',JSON.stringify(report,null,2)+'\n');player(report);
  console.log('Silent two-scene study '+data.revision+' • '+Object.keys(report.frames).length+' rendered frames.');
}
module.exports={build,home,player,id};
if(require.main===module)build({manifest:process.argv[2],data:process.argv[3]}).catch(e=>{console.error(e);process.exitCode=1});
