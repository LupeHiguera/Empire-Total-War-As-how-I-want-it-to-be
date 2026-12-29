// Original offline motion study. No game files are accessed.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const folder=path.resolve(__dirname,'../../../local/melee/pair');
const read=f=>fs.readFileSync(path.resolve(__dirname,f),'utf8');
function build(){
  const renderer=read('../view.js');
  // Share only the original figure viewer's geometry and GPU/Canvas renderer.
  // Refuse silent drift to an incompatible version of the low-level helpers.
  function part(a,b){
    const i=renderer.indexOf(a),j=renderer.indexOf(b,i);
    assert(i>=0&&j>i,'Review shared renderer changes');
    return renderer.slice(i,j);
  }
  const api=part('const rad=Math.PI','function figure(')+part('function cameraBasis()','function draw(i)');
  const render=read('scene.js').replace('/*RENDERER*/',()=>api);
  const doc=read('index.html').replace('/*STUDY*/',()=>read('movement.js')).replace('/*SCENE*/',()=>render);
  assert(!/https?:\/\/|<script [^>]*src=|\/\*(STUDY|SCENE|RENDERER)\*\//.test(doc));
  assert(!doc.includes('data.poses'));
  fs.mkdirSync(folder,{recursive:true});
  assert(!fs.lstatSync(folder).isSymbolicLink());
  fs.writeFileSync(path.join(folder,'index.html'),doc);
  return folder;
}
module.exports={build,folder};
if(require.main===module){build();console.log('Built local/melee/pair/index.html');}
