'use strict';
// Shared by the HTML report and the offline assertions. A common range for
// every port isolates one data field. Real gun-to-target distances can differ.
const Study=(()=>{
  const matches=(name,weight)=>name.startsWith('naval_'+weight+'_')||
    name.startsWith('naval_carronade_'+weight+'_');
  function layout(data,key,fit='stock'){
    const custom=data.ship&&key===data.ship.active.key;
    if(!custom&&fit!=='stock')throw Error('The selected fit needs the Swedish trial');
    if(fit==='baltic'&&data.ship?.comparison)return data.ship.comparison.baseline;
    if(!['stock','range','mass'].includes(fit))throw Error('Unknown fit');
    const ship=custom?data.ship.active:data.fleet.find(s=>s.key===key);
    if(!ship)throw Error('Unknown ship');
    if(fit!=='mass')return ship;
    return {...ship,ports:ship.ports.map(p=>p.deck===2?{...p,gun:'naval_9_pounder'}:p)};
  }
  function calculate(data,key,fit,mode,distance){
    if(!['round','chain','grape','improved','rifled'].includes(mode)||
      !Number.isFinite(distance)||distance<0)throw Error('Unknown comparison');
    const ship=layout(data,key,fit),rows=new Map();
    let weight=0,inside=0,unresolved=0;
    const ports=ship.ports.map(p=>{
      const gun=data.ammo[p.gun],choices=gun[mode]||[];
      const one=choices.length===1&&matches(choices[0].name,gun.weight)?choices[0]:null;
      const changed=fit==='range'&&mode==='grape'&&p.deck===2&&p.gun==='naval_12_pounder';
      const range=changed?170:one?.range;
      const status=!one?'unknown':distance<=range?'inside':'beyond';
      const id=p.deck+'/'+p.gun;
      if(!rows.has(id))rows.set(id,{deck:p.deck,gun:p.gun,weight:gun.weight,status,range,
        count:0,reload:one?.reload,choices:choices.length,short:!!one&&!changed&&one.name==='naval_12_pounder_grape'});
      rows.get(id).count++;
      weight+=gun.weight;
      inside+=Number(status==='inside');
      unresolved+=Number(status==='unknown');
      return {...p,weight:gun.weight,status,range};
    });
    return {key,model:ship.model,ports,weight,inside,unresolved,total:ports.length,
      beyond:ports.length-inside-unresolved,rows:[...rows.values()]};
  }
  function sample(ship,heel,bearing,side){
    const {angles,stations}=ship.geometry;
    const row=angles.indexOf(heel),col=angles.indexOf(bearing);
    if(row<0||col<0||![1,-1].includes(side))throw Error('Outside sampled grid');
    const states=[0,0,0],ids=[];
    const ports=ship.active.ports.map(p=>{
      const station=stations.find(s=>s.id===p.id);
      const index=row*angles.length+col;
      const code=Number((side===1?station.plus:station.minus)[index]);
      const id=side===1?p.id:station.mirror;
      if(code)ids.push(id);
      states[code]++;
      return {...p,id,status:['inside','rim','axis'][code]};
    });
    return {states,ports,ids};
  }
  return {layout,calculate,sample};
})();
if(typeof module!=='undefined')module.exports=Study;
