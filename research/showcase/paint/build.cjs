'use strict';
const fs=require('node:fs'),path=require('node:path');
const {stock,atlas,hash}=require('./atlas.cjs');
const {composite,psd,png}=require('./format.cjs');
const out=path.resolve(__dirname,'../../../local/showcase/paint');
const colours={wire:[110,213,244],seam:[247,190,99],eye:[246,111,106],white:[255,255,255]};
function plan(data=process.argv[2]){
  const {safe,counts,wires,seams,guards,stats}=atlas(stock(data));
  const layers=[];
  const add=(name,rgb,alpha,visible=false)=>layers.push({name,rgb,alpha,visible});
  add('Backdrop - hide before export',[25,38,53],255);
  for(const [i,mask] of safe.entries())add('Select 0'+(i+1)+' - safe blocks',colours.white,mask);
  for(let i=1;i<=4;i++)add('Paint 0'+i+' - blank',[0,0,0],0,true);
  for(let i=3;i>=0;i--)add('Wire - LOD '+(i+1),colours.wire,wires[i],i===0);
  add('Seams - LOD 1',colours.seam,seams,true);
  add('Protect eyes and lids',colours.eye,guards,true);
  return {layers,merged:composite(layers),counts,stats};
}
function build(data){
  const {layers,merged,counts,stats}=plan(data);
  const files=new Map([['Stock-Heads.psd',psd(layers,merged)],['UV-guide.png',png(merged)]]);
  for(const [i,layer] of layers.entries()){
    const name=i>=1&&i<=4?'Select-0'+i:i>=9&&i<=12?'Wire-LOD'+(13-i):
      i===13?'Seams':i===14?'Protect-eyes':null;
    if(name)files.set(name+'.png',png([...layer.rgb,layer.alpha]));
  }
  files.set('manifest.json',Buffer.from(JSON.stringify({
    size:1024,layerOrder:'bottom to top',
    layers:layers.map(({name,visible})=>({name,visible})),
    safeTexels:counts,stats,
    sha256:Object.fromEntries([...files].map(([file,b])=>[file,hash(b)]))
  },null,2)+'\n'));
  const guide=path.join(__dirname,'README.md');
  // Keep generated notes portable beside the PSD. The source notes link to
  // the same local outputs from the repository, outside the paint folder.
  if(fs.existsSync(guide))files.set('README.md',Buffer.from(fs.readFileSync(guide,'utf8')
    .replaceAll('](../../../local/showcase/paint/','](').replaceAll('\r\n','\n')));
  fs.mkdirSync(out,{recursive:true});
  for(const [file,b] of files){
    const target=path.join(out,file);
    if(fs.existsSync(target)){
      if(!fs.readFileSync(target).equals(b))throw Error('Preserving existing edits to '+file);
    }else fs.writeFileSync(target,b,{flag:'wx'});
  }
  return files;
}
module.exports={plan,build,colours,out};
if(require.main===module){
  const files=build(process.argv[2]);
  console.log(files.size,'files in',out,'•',files.get('Stock-Heads.psd').length,'PSD bytes');
}
