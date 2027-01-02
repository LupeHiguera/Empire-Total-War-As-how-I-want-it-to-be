'use strict';
// Keep the source, a private control and two choices on the same roster.
// All single-unit settings retain the source's army key length.
const {original,sets,map,terrain}=require('../paired/plan.cjs');
const file='Svea_Ost_Reload_TEST.pack',prefix='svea_rl_';
const cards=[
  ['Original','Source',690],['Control','Control',661],['First','Short',662],['Second','Long',663]
].map(([mode,title,price],id)=>{
  const number=String(id).padStart(2,'0'),code='R'+number;
  return {mode,title,id,code,price:[price,price-40],name:'Svea_'+code+'_'+title,
    key:id?prefix+'u_'+number:original,alias:id?prefix+'a'+number:'man_musket',
    fragment:id?prefix+'f'+number:'musket_fragment',label:code+' '+title+' - Österbottens'};
});
const line=sets.find(s=>s.key==='Line');
const setup=ids=>({period:'Late',map,sides:[
  {human:true,faction:'sweden',units:ids.map(i=>({id:cards[i].key}))},
  {human:false,faction:line.faction,units:ids.map(()=>({id:line.unit}))}
]});
const presets=cards.map(({name,id})=>({name,setup:setup([id])}));
const ids=[1,2,3],groups=[{id:0,name:'Svea_R04_Together',ids,setup:setup(ids)}];
const pairs=[{key:'private',a:0,b:1},{key:'short',a:1,b:2},{key:'long',a:1,b:3},{key:'length',a:2,b:3}];
const lineups=[...presets,...groups];
module.exports={file,prefix,cards,presets,groups,lineups,terrain,pairs};
