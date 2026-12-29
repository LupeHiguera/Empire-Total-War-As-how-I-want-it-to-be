'use strict';
// This plan is the only source of destinations and selectable unit keys.
const {original,sets,map,terrain}=require('../paired/plan.cjs');
const file='Svea_Ost_Movement_TEST.pack',prefix='svea_mt_';
const roles=[
  ['Original','Source',690],['Control','Control',681],
  ['Ready','Steady',682],['High','High',683],
  ['Charge','Charge',684],['Walk','March',685],
  ['FireBlend','Shot',686],['ReloadBlend','Load',687],
  ['KneelShort','Short',688],['MatchedShort','Return',689],
  ['KneelLong','Long',671],['MatchedLong','Prep',672]
];
const cards=roles.map(([mode,title,price],id)=>{
  const number=String(id).padStart(2,'0'),code='M'+number;
  return {mode,title,id,code,price:[price,price-40],name:'Svea_'+code+'_'+title,
    key:id?prefix+'u_'+number:original,alias:id?prefix+'a'+number:'man_musket',
    fragment:id?prefix+'f'+number:'musket_fragment',label:code+' '+title+' - Österbottens'};
});
const line=sets.find(s=>s.key==='Line');
const presets=cards.map(({name,key})=>({name,setup:{period:'Late',map,sides:[
  {human:true,faction:'sweden',units:[{id:key}]},
  {human:false,faction:line.faction,units:[{id:line.unit}]}
]}}));
// Compare adjacent steps for both guard changes and each kneeling pair.
const pairs=[
  ['private',0,1],['steady',1,2],['high',2,3],['charge',1,4],['march',1,5],
  ['shot',1,6],['load',1,7],['short',8,9],['long',10,11],['stroke',8,10]
].map(([key,a,b])=>({key,a,b}));
// Optional quick looks. These are never used as single-regiment controls.
// Mirror the number of units so the only enemy card stays the Bavarian line.
const groups=[
  ['Ready',[0,1,2,3]],['Move',[1,4,5]],['Fire',[1,6,7]],['Kneel',[8,9,10,11]]
].map(([title,ids],id)=>({
  name:'Svea_G'+(id+1)+'_'+title,id,ids,title,
  setup:{period:'Late',map,sides:[
    {human:true,faction:'sweden',units:ids.map(i=>({id:cards[i].key}))},
    {human:false,faction:line.faction,units:ids.map(()=>({id:line.unit}))}
  ]}
}));
const lineups=[...presets,...groups];
module.exports={file,prefix,cards,presets,pairs,groups,lineups,terrain};
