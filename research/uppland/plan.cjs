'use strict';
const {map}=require('../paired/plan.cjs');
const file='Svea_Uppland_Field_TEST.pack';
function roster(name,slots){
  return {name,setup:{period:'Late',map,sides:[
    {human:true,faction:'sweden',units:slots.map(i=>({id:(i>6?'uplmx_test':'uplmx_review')+i}))},
    {human:false,faction:'bavaria',units:slots.map(()=>({id:'euro_line_infantry_bava'}))}
  ]}};
}
const lineups=[roster('Svea_Uppland',[698,6]),roster('Svea_Six_Cards',[1,2,3,4,5,6]),
  roster('Svea_Drum',[6]),roster('Svea_Officers',[2,698,702])];
module.exports={file,lineups};
