'use strict';
// Shared roster contract. The custom battle menu has one extra card, not a global override.
const original='Osterbottens',trial='svea_ost_b01';
const file='Svea_Ost_Pair_TEST.pack';
const map='MP_Grassy_Flatlands_1v1',terrain='BattleTerrain/Presets/P6_MP_Grassy_Flatlands/';
const sets=[
  {id:1,key:'Line',faction:'bavaria',unit:'euro_line_infantry_bava',strength:300,swedishPlayer:true},
  {id:2,key:'Horse',faction:'russia',unit:'euro_regiment_of_horse',strength:120,swedishPlayer:true},
  {id:3,key:'Riders',faction:'russia',unit:'euro_regiment_of_horse',strength:120,swedishPlayer:false}
];
const cards=[{letter:'A',key:original,flag:0,price:[690,650]},{letter:'B',key:trial,flag:1,price:[691,651]}];
const presets=sets.flatMap(set=>cards.map(card=>{
  const swede={human:set.swedishPlayer,faction:'sweden',units:[{id:card.key}]};
  const enemy={human:!set.swedishPlayer,faction:set.faction,units:[{id:set.unit}]};
  const name='Svea_'+set.id+card.letter+'_'+set.key;
  return {name,set,card,setup:{period:'Late',map,sides:set.swedishPlayer?[swede,enemy]:[enemy,swede]}};
}));
module.exports={file,map,terrain,sets,cards,presets,original,trial};
