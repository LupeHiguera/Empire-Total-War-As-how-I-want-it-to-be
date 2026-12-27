// Called by build.cjs after parsing the user's DarthMod and patch data.
module.exports=function(api){
  const {assert,fs,path,hash,entries,db,patch5,formats,fragments,unique,land,people,techs,allowed,buildings,abilityLinks,get,u32,str,expected}=api;
  const design=JSON.parse(fs.readFileSync(path.join(__dirname,'sweden.json'),'utf8'));
  const out=path.join(__dirname,'Sweden');
  fs.mkdirSync(out,{recursive:true});
  Object.assign(formats,{battle_personalities:'sssss',building_units_allowed:'ssib',unit_required_technology_junctions:'ss'});
  const manifest=[];
  // Encode only database parameters. All visual and animation keys refer to installed content.
  function encode(fmt,row){
    assert.equal(fmt.length,row.length);
    return Buffer.concat(row.map((v,i)=>{
      switch(fmt[i]){
        case 's': return str(v);
        case '?': return v===null?Buffer.from([0]):Buffer.concat([Buffer.from([1]),str(v)]);
        case 'i': {const b=Buffer.alloc(4);b.writeInt32LE(v);return b}
        case 'b': assert.ok(v===0||v===1);return Buffer.from([v]);
        case 'f': {const b=Buffer.alloc(4);b.writeFloatLE(v);return b}
        default: throw Error(fmt);
      }
    }));
  }
  function make(name,tables,folder=out,log=manifest){
    const index=[],payload=[];
    for(const [table,records] of Object.entries(tables)){
      const version=table==='unit_stats_land'?2:0;
      const key='db\\'+table+'_tables\\000_'+name.toLowerCase();
      assert.ok(records.length>0);
      const data=Buffer.concat([version?Buffer.concat([u32(0xfffefdfc),u32(version)]):Buffer.alloc(0),
        Buffer.from([1]),u32(records.length),...records.map(r=>encode(formats[table],r))]);
      index.push(u32(data.length),Buffer.from(key+'\0'));
      payload.push(data);
    }
    const ix=Buffer.concat(index);
    const pack=Buffer.concat([Buffer.from('PFH0'),u32(3),u32(0),u32(0),u32(payload.length),u32(ix.length),ix,...payload]);
    const file=name+'.pack';
    fs.writeFileSync(path.join(folder,file),pack);
    const check=entries(name,folder);
    assert.equal(check.length,payload.length);
    for(const [table,records] of Object.entries(tables)){
      assert.deepEqual(fragments(table,check).map(r=>r.row),records);
    }
    log.push({file,bytes:pack.length,sha256:hash(pack),tables:Object.fromEntries(Object.entries(tables).map(([k,v])=>[k,v.length]))});
  }
  function swedish(id){
    const links=allowed.filter(r=>r.row[0]===id&&r.row[2]).map(r=>r.row[1]);
    assert.deepEqual([...new Set(links)],['sweden'],id);
    const {row,source,start,end}=unique(land,id);
    assert.deepEqual(encode(formats.unit_stats_land,row),source.data.subarray(start,end));
    return row.slice();
  }
  const models=get('warscape_animated','sss'),lods=get('warscape_animated_lod','ssfs');
  const skins=new Set(entries('DME_UnitsPack',undefined,true).map(e=>e.name.replaceAll('\\','/').toLowerCase()));
  const roles=[],regiments=[],school=[];
  const ids=design.regiments;
  assert.equal(new Set(ids).size,ids.length);
  for(const id of ids){
    const r=swedish(id);
    assert.deepEqual(r.slice(4,6),['euro_officer2_sweden','euro_drummer2']);
    const model=r[7],base=models.find(a=>a[0]===model)?.[1];
    assert.ok(base&&lods.filter(a=>a[3]===model).length>=4);
    for(const suffix of ['_diffuse','_gloss_map','_normal'])assert.ok(skins.has(base.toLowerCase()+suffix+'.dds'),base+suffix);
    for(const [col,role] of [[4,'officer'],[5,'drummer']]){
      const original=people.find(a=>a[0]===r[col]&&a[4]===role);
      assert.ok(original);
      const key='svea_'+id.toLowerCase()+'_'+role;
      assert.ok(!people.some(a=>a[0]===key)&&!roles.some(a=>a[0]===key));
      roles.push([key,model,original[2],original[3],role]);
      r[col]=key;
    }
    regiments.push(r);
    for(const [building,xp] of Object.entries(design.advancedRecruitment)){
      assert.ok(buildings.some(b=>b.row[0]===building));
      assert.ok(!buildings.some(b=>b.row[0]===building&&b.row[1]===id));
      assert.ok(Number.isInteger(xp)&&xp>=0&&xp<=6);
      school.push([building,id,xp,0]);
    }
  }
  make('Svea_Regiments',{battle_personalities:roles,unit_stats_land:regiments});
  api.packTools={make,roles,regiments};
  make('Svea_Drill',{building_units_allowed:school});
  const assault=design.assault;
  assert.ok(!ids.includes(assault.unit));
  const r=swedish(assault.unit);
  for(const [col,values] of [[35,assault.charge],[27,assault.reload]]){
    assert.equal(r[col],values[0]);assert.ok(Number.isInteger(values[1])&&values[1]>=0&&values[1]<=100);r[col]=values[1];
  }
  make('Svea_GaPa',{unit_stats_land:[r]});
  const {unit,requires}=design.technology;
  swedish(unit);unique(techs,requires);
  assert.ok(!fragments('unit_required_technology_junctions',[...patch5,...db]).some(v=>v.row[0]===unit));
  make('Svea_Cadence',{unit_required_technology_junctions:[[unit,requires]]});
  const trial=design.firingTest;
  swedish(trial.unit);
  assert.ok(get('unit_abilities','sb?b').some(a=>a[0]===trial.ability));
  assert.ok(!abilityLinks.some(a=>a[0]===trial.unit&&a[1]===trial.ability));
  make('Svea_Volley_TEST',{unit_to_unit_abilities_junctions:[[trial.unit,trial.ability]]});
  fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({sourceSHA256:expected,design,manifest},null,2)+'\n');
  console.log('Sweden verified',manifest.map(m=>m.file).join(', '));
};
