'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {readStable}=require('../replays/reader.cjs'),{save,local}=require('../company/local.cjs');
const {verifyList}=require('./session.cjs'),{sets,presets}=require('./plan.cjs');
const folder=path.join(local,'coordination');
function lastRun(dir){
  if(!fs.existsSync(dir))return null;
  const candidates=fs.readdirSync(dir).filter(s=>/^\d{13}-[0-9a-f-]{36}\.json$/.test(s)).sort().reverse().slice(0,128);
  for(const name of candidates){
    try{
      const r=JSON.parse(readStable(path.join(dir,name),65536).toString('utf8'));
      if(r.event!=='run'||r.name!=='firing'||r.mode!=='paired')continue;
      const at=new Date(r.at).toISOString();
      if(r.code!==0||r.clean!==true||r.unattended!==false)return {at,status:'Session interrupted. Check cleanup before another launch.',pairs:[]};
      const pairs=sets.flatMap(({id})=>{
        const g=r.evidence?.groups?.find(t=>t.id===id);
        if(!g)return [];
        const item={id,status:String(g.status).slice(0,180),match:g.match===true};
        if(Array.isArray(g.orderReview)&&g.orderReview.length<=4&&g.orderReview.every(s=>typeof s==='string'&&s.length<=3200))
          item.orderReview=g.orderReview;
        return [item];
      });
      return {at,status:String(r.evidence?.status||'No replay evidence').slice(0,160),pairs};
    }catch{/* Other kinds of history entry can be unreadable. */}
  }
  return null;
}
function page(m,last){
  const source=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
  const dry=m.items.length>1;
  const data={dry,revision:verifyList(m.items),last,
    // In the loaded Late preset B left 9,309 of 10,000 funds. Use the first price.
    lineups:presets.map(({card,name,set})=>({id:set.id,name,letter:card.letter,price:card.price[0]}))};
  const values={styles:source('card.css'),code:source('card.js'),data:JSON.stringify(data).replaceAll('<','\\u003c')};
  return source('card.html').replace(/\{\{(\w+)\}\}/g,(_,k)=>{assert(Object.hasOwn(values,k));return values[k];});
}
function write(){
  const m=JSON.parse(readStable(path.join(folder,'paired/manifest.json'),8192).toString('utf8'));
  return save('coordination/paired.html',page(m,lastRun(path.join(folder,'history'))));
}
module.exports={write,page,lastRun};
if(require.main===module)console.log(write());
