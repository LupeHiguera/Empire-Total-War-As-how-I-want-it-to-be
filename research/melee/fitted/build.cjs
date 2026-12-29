'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {digest}=require('../../../coordination/variant.cjs');
const {load}=require('./fit.cjs');
const {create,W,H,angles,density}=require('./paint.cjs');
const home=path.resolve(__dirname,'../../../local/melee/fitted');
function save(name,bytes){
  assert.match(name,/^(?:(?:detail|broad)-\d\d\.png|index\.html|cover\.png|report\.json)$/);
  const file=path.join(home,name);
  if(fs.existsSync(file))assert(fs.lstatSync(file).isFile());
  fs.writeFileSync(file,bytes);
}
function run(options={}){
  const {info,materials,pose}=load(options),paint=create(materials);
  fs.mkdirSync(home,{recursive:true});assert(!fs.lstatSync(home).isSymbolicLink());
  const stats=[],sums={broad:[],detail:[]},rest=pose(0).p;
  let cover=undefined;
  for(let f=0;f<=40;f++){
    const frame=pose(f),{surfaces,p}=frame;
    const blade=surfaces.find(s=>s.name.includes('_bayonet')).points;
    const tip=blade.reduce((a,b)=>a[2]>b[2]?a:b);
    const ankle=p[11][2]-rest[11][2],reach=tip[2];
    assert.equal(blade.indexOf(tip),11,'Review native bayonet tip');
    stats.push([ankle,reach]);
    assert(Math.abs(p[12][1]-rest[12][1])<.00001);
    for(const [view,cam] of Object.entries(angles)){
      for(const s of surfaces)for(const v of s.points){
        const [x,y]=cam.toScreen(v);
        assert(x>0&&x<W*density&&y>0,view+' crop');
        if(view==='broad'||s.material===1||s.name.includes('hat'))assert(y<H*density);
      }
    }
    const images=paint(frame);
    for(const [id,b] of Object.entries(images)){
      const name=id+'-'+String(f).padStart(2,'0')+'.png';
      save(name,b);sums[id].push(digest(b));
      if(id==='broad'&&f===15)cover=b;
    }
  }
  for(const arr of Object.values(sums)){
    assert.equal(arr[0],arr.at(-1),'Loop endpoint mismatch');
    assert.equal(new Set(arr).size,40);
  }
  assert(Math.abs(stats[15][0]-.39)<.00001);
  assert.equal(Math.max(...stats.map(s=>s[1])),stats[15][1]);
  const series=stats.map(([foot,tip])=>[Math.round(foot*100),Math.round((tip-stats[0][1])*100)]);
  const report={...info,frames:41,fps:20,views:Object.keys(sums),width:W,height:H,
    peakFrame:15,leadFootCm:series[15][0],bladeAdvanceCm:series[15][1],cover:digest(cover),images:sums};
  const html=fs.readFileSync(path.join(__dirname,'page.html'),'utf8')
    .replace('/*SERIES*/',JSON.stringify(series)).replace('<!--REVISION-->',info.revision);
  assert(!/https?:|data:|\.dds|\.pack|\.anim\b|variant_weighted_mesh/.test(html));
  save('cover.png',cover);save('report.json',JSON.stringify(report,null,2)+'\n');
  save('index.html',html);
  console.log('Rendered '+info.revision+' at '+home+' with '+report.frames+' frames in each view.');
  return report;
}
module.exports={run,home};
if(require.main===module)run({manifest:process.argv[2],data:process.argv[3]});
