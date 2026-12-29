'use strict';
// The plan contains identifiers only. No personal presets or exported unit data.
const {map}=require('../paired/plan.cjs');
const file='Svea_Uppland_Showcase_TEST.pack';
const limit=58*1024*1024;
const slots=[1,2,3,4,5,6];
const enemy=['euro_regiment_of_horse','euro_line_infantry_russia','euro_line_infantry_russia','euro_regiment_of_horse'];
const equipment={
  Muskets:{from:'euro_line_infantry_sweden',model:'svea_upl_rank'},
  Pikes:{from:'euro_pikemen',model:'svea_upl_rank'},
  Grenadiers:{from:'euro_grenadiers',model:'svea_upl_gren'}
};
function muster(year){
  const early=year===1712;
  const period=early?'Early':'Late',ranks=early?4:3;
  const cards=slots.map((slot,i)=>{
    const place=i%3,battalion=i<3?'I':'II',centre=place===1;
    const role=early?(centre?'Pikes':'Muskets'):(centre?'Muskets':'Grenadiers');
    const men=early?200:centre?504:48;
    return {id:'svea_u'+year+'_'+(i+1),year,period,battalion,position:['Left','Centre','Right'][place],
      title:'Uppland '+year+' '+battalion+' - '+['L','C','R'][place]+' '+role,
      plate:'svea_upl_o'+year+'_'+slot,men,ranks,files:men/ranks,role,...equipment[role],
      officer:centre?'captain':'lieutenant',music:place===0?'fife':'drum'};
  });
  return {year,period,ranks,cards};
}
const formations=[1712,1775].map(muster);
const lineups=formations.map(({year,period,cards})=>({name:'Svea_'+year,setup:{period,map,sides:[
  {human:true,faction:'sweden',units:cards.map(({id})=>({id}))},
  {human:false,faction:'russia',units:enemy.map(id=>({id}))}
]}}));
module.exports={file,limit,formations,lineups,enemy};
