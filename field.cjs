'use strict';
module.exports=function(api){
  const {fs,path,assert,entries,formats,fragments,units,land,get,people,abilityLinks,allowed,expected,packTools}=api;
  const out=path.join(__dirname,'Field');
  fs.mkdirSync(out,{recursive:true});
  const manifest=[];
  const write=(name,tables)=>packTools.make(name,tables,out,manifest);
  // Use the already installed officer motion set with the equipment used by DME.
  const pole=people.find(a=>a[2]==='man_spontoon'&&a[3]==='euro_officer_spontoon'&&a[4]==='officer');
  assert.ok(pole&&get('warscape_equipment_themes','s?????').some(a=>a[0]===pole[3]));
  const command=packTools.roles.map(([key,model,motion,kit,role])=>
    role==='officer'?[key,model,pole[2],pole[3],role]:[key,model,motion,kit,role]);
  write('Svea_OfficerMotion_TEST',{battle_personalities:command,unit_stats_land:packTools.regiments});

  // Keep the standard unrestricted version separate from Swedish ability experiments.
  const coverage=[];
  assert.ok(get('unit_abilities','sb?b').some(a=>a[0]==='mass_fire'));
  for(const {row:u} of units){
    const id=u[0];
    if(u[3]!=='infantry_line'||/^(gar{1,2}is{1,2}on|episodic)_/i.test(id))continue;
    const versions=land.filter(a=>a.row[0]===id);
    if(versions.length!==1)continue;
    const r=versions[0].row;
    if(r[40]!=='drill_set_infantry_line'||!['matchlock','flintlock'].includes(r[29])||r[31]<=0)continue;
    const links=abilityLinks.filter(a=>a[0]===id).map(a=>a[1]);
    if(links.some(a=>a==='mass_fire'||a.includes('platoon')))continue;
    const refs=[...new Set(allowed.filter(a=>a.row[0]===id&&a.row[2]).map(a=>a.row[1]))].sort();
    coverage.push([id,u[1],r[29],refs.join(' ')]);
  }
  assert.ok(coverage.some(a=>a[0]==='poltava_line_infantry_sweden'));
  write('LineVolley_AllNations_TEST',{unit_to_unit_abilities_junctions:coverage.map(a=>[a[0],'mass_fire'])});
  const csv=v=>'"'+String(v).replaceAll('"','""')+'"';
  fs.writeFileSync(path.join(out,'Volley-units.csv'),'\uFEFF'+[['Key','Unit','Lock','Positive faction links only'],...coverage].map(row=>row.map(csv).join(',')).join('\r\n')+'\r\n');

  // Generic shock under losses only. Never infer ranks or wounds from aggregate losses.
  formats._kv_morale='sf';
  const values=new Map(get('_kv_morale','sf'));
  const changes=[
    ['ume_concerned_general_died_recently',-7,-9],
    ['ume_concerned_general_dead',-2,-3],
    ['ume_concerned_flanks_exposed_multiple',-6,-7],
    ['extended_casualties_penalty_15',-3,-4],
    ['extended_casualties_penalty_33',-4,-6]
  ];
  for(const [k,old] of changes)assert.equal(values.get(k),old);
  write('CommandShock_TEST',{_kv_morale:changes.map(([k,,v])=>[k,v])});
  const slots=pack=>fragments('building_chain_to_slots',entries(pack),'ss').map(a=>a.row);
  let fortAudit='DME_Forts_OFF absent';
  if(fs.existsSync(path.join(process.argv[2]||String.raw`C:\Program Files (x86)\Steam\steamapps\common\Empire Total War\data`,'DME_Forts_OFF.pack'))){
    const current=slots('DME_Forts_OFF'),base=slots('patch2');
    const difference=(a,b)=>a.filter(x=>!b.some(y=>x[0]===y[0]&&x[1]===y[1]));
    fortAudit={stockRows:base.length,modRows:current.length,stockOnly:difference(base,current),modOnly:difference(current,base),standalone:current.filter(r=>r[0]==='fort')};
  }
  fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({sourceSHA256:expected,manifest,changes,fortAudit},null,2)+'\n');
  console.log('Field modules verified. Volley rows:',coverage.length);
};
