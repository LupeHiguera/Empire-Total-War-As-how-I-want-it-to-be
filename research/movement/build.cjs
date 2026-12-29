'use strict';
// Local only. No animation, sound, portrait or model bytes go into this kit.
const path=require('node:path'),assert=require('node:assert/strict');
const api=require('../../build.cjs'),archive=require('../../coordination/variant.cjs');
const {walk}=require('../company/names.cjs');
const {save}=require('../company/local.cjs');
const {tables,records,auditSource}=require('../paired/build.cjs');
const {generate,locate,standard,extension}=require('../paired/presets.cjs');
const {sources,changes,verifyCommands}=require('../animation/check-transition.cjs');
const {actions,tables:declarations}=require('../animation/audit.cjs');
const {prefix,file,cards,presets,groups,lineups}=require('./plan.cjs');
const units=cards.slice(1),keys=Object.keys(tables),cat=parts=>Buffer.concat(parts);
const db=t=>'db\\'+t+'_tables\\000_'+prefix+'cards',loc='text\\'+prefix+'cards.loc';
const definition=c=>'animations\\animation_tables\\'+c.alias+'.txt';
const fragment=c=>'animations\\battleconfiguration\\'+c.fragment+'.txt';
const paths=[...keys.map(db),loc,...units.flatMap(c=>[definition(c),fragment(c)])];
const ready=text=>actions(text).filter(r=>r.slot==='COMBAT_READY');
function guardText(src,mode){
  // Replace just the quoted reference. Keep line order, weights, blending,
  // equipment and every other command (including the firing flag) unchanged.
  const pool=ready(src.stock),base=ready(src.base);
  assert.equal(pool.length,5);assert.equal(base.length,3);
  const stockNames=[...src.stock.matchAll(/^COMBAT_READY[\t ]+filename[\t ]*=[\t ]*"([^"]+)"/gm)].map(m=>m[1]);
  assert.equal(stockNames.length,5);
  let n=0;
  const out=src.base.replace(/^COMBAT_READY[\t ]+filename[\t ]*=[\t ]*"[^"]+"/gm,line=>{
    const i=n++;
    if(i===2||(i===0&&mode==='Ready'))return line;
    return line.replace(/"[^"]+"/,()=>'"'+stockNames[i]+'"');
  });
  assert.equal(n,3);
  return out;
}
function confirmGuards(src,mode,text){
  const base=actions(src.base),after=actions(text);
  const clips=ready(text);
  assert.deepEqual(clips.map(c=>path.win32.basename(c.clip,'.anim')),
    [mode==='Ready'?'mus_vguard':'mus_hguard','mus_hguard_alt1','mus_hguard_alt4']);
  assert.deepEqual(ready(src.base).map(c=>path.win32.basename(c.clip,'.anim')),
    ['mus_vguard','mus_hguard_alt3','mus_hguard_alt4']);
  assert(clips.every(c=>c.blend===.25&&src.paths.has(c.clip)));
  assert.equal(after.length,475);
  let changed=0;
  for(const [i,r] of base.entries()){
    const next=after[i];
    if(r.slot!=='COMBAT_READY')assert.deepEqual(r,next);
    else{
      assert.equal(next.signature,r.signature.replace(r.clip,next.clip));
      assert.equal(next.slot,r.slot);
      if(next.clip!==r.clip)changed++;
    }
  }
  assert.equal(changed,mode==='Ready'?1:2);
}
function source(){
  auditSource(prefix);
  const src=sources(prefix);
  assert.equal(src.checked.length,21);
  assert.equal(src.source.row[53],0);
  assert.equal(src.source.row[7],cards[0].key);
  assert(!api.land.some(r=>r.row[9]?.toLowerCase().startsWith(prefix)));
  for(const field of [0,1]){
    const prices=units.map(c=>c.price[field]);
    assert.equal(new Set(prices).size,prices.length);
    assert(!api.units.some(({row})=>prices.includes(row[field+4])));
  }
  const configs=changes(src);
  for(const mode of ['Ready','High'])configs[mode]=guardText(src,mode);
  assert.deepEqual(Object.keys(configs).sort(),units.map(c=>c.mode).sort());
  return {src,configs};
}
function edits(t,c){
  const fields=new Map([[0,api.str(c.key)]]);
  if(t==='units'){
    fields.set(1,api.str('Osterbottens '+c.code));
    c.price.forEach((price,j)=>fields.set(4+j,api.u32(price)));
  }
  if(t==='unit_stats_land')fields.set(9,api.str(c.alias));
  return fields;
}
function table(t){
  const rows=records(t),first=rows[0];
  const v=first.version;
  assert.equal(v,t==='units'?3:t==='unit_stats_land'?2:0);
  const bodies=units.flatMap(c=>{
    const override=edits(t,c);
    return rows.map(({row,spans,source:{data}})=>cat(row.map((_,i)=>
      override.get(i)??data.subarray(spans[i],spans[i+1]))));
  });
  return cat([first.source.data.subarray(0,v?9:1),api.u32(bodies.length),...bodies]);
}
function make({src,configs}){
  const files=new Map(keys.map(t=>[db(t),table(t)]));
  files.set(loc,cat([Buffer.from('fffe4c4f430001000000','hex'),api.u32(units.length),
    ...units.flatMap(c=>[api.str('units_on_screen_name_'+c.key),api.str(c.label),Buffer.of(0)])]));
  for(const c of units){
    const text=src.table.replace('svea_ost_motion_fragment',c.fragment).replace('svea_ost_motion',c.alias);
    files.set(definition(c),Buffer.from(text,'latin1'));
    files.set(fragment(c),Buffer.from(configs[c.mode],'latin1'));
  }
  return archive.pack(files);
}
function verify(bytes,{src,configs}){
  const files=archive.unpack(bytes);
  assert.deepEqual([...files.keys()],paths);
  assert.equal(new Set(paths.map(k=>k.toLowerCase())).size,28);
  const labels=[];
  walk(files.get(loc),(k,v,flag)=>labels.push([k,v,flag]));
  assert.deepEqual(labels,units.map(c=>['units_on_screen_name_'+c.key,c.label,0]));
  const parsed=[...files].map(([name,data])=>({name,data}));
  const counts={};
  for(const t of keys){
    const before=records(t),after=api.fragments(t,parsed,tables[t]);
    counts[t]=after.length;
    assert.equal(after.length,before.length*units.length);
    for(const [i,entry] of after.entries()){
      const c=units[Math.floor(i/before.length)],base=before[i%before.length],expected=base.row.slice();
      expected[0]=c.key;
      if(t==='units'){expected[1]='Osterbottens '+c.code;[expected[4],expected[5]]=c.price;}
      if(t==='unit_stats_land')expected[9]=c.alias;
      assert.equal(entry.version,base.version);
      assert.deepEqual(entry.row,expected);
      const changed=edits(t,c);
      for(let j=0;j<expected.length;j++)if(!changed.has(j)){
        const value=r=>r.source.data.subarray(r.spans[j],r.spans[j+1]);
        assert(value(entry).equals(value(base)),'Unexpected encoded column change');
      }
    }
  }
  assert.deepEqual(Object.values(counts),[11,11,22,11,44]);
  const hashes=new Set();
  for(const c of units){
    const raw=files.get(definition(c)).toString('latin1'),rows=declarations(raw);
    assert.equal(rows.length,1);assert.equal(rows[0].name,c.alias);
    assert.equal(rows[0].signature.replace(c.fragment,'musket_fragment'),src.signature);
    assert.equal(raw.replace(c.fragment,'svea_ost_motion_fragment').replace(c.alias,'svea_ost_motion'),src.table);
    const text=files.get(fragment(c)).toString('latin1');
    assert(text===configs[c.mode],'Wrong movement commands for '+c.code);
    if(['Ready','High'].includes(c.mode))confirmGuards(src,c.mode,text);
    else verifyCommands(c.mode,src,text);
    hashes.add(archive.digest(files.get(fragment(c))));
  }
  assert.equal(hashes.size,units.length);
  return counts;
}
function compile(archiveBytes,counts,header){
  const settings=header?generate(header,lineups):new Map();
  const baseline=settings.get(presets[0].name+extension);
  if(header)for(const c of units){
    const copy=Buffer.from(settings.get(c.name+extension));
    const key=api.str(c.key),first=copy.indexOf(key);
    assert(first>508&&first===copy.lastIndexOf(key));
    assert.equal(key.length,api.str(cards[0].key).length);
    api.str(cards[0].key).copy(copy,first);
    assert(copy.equals(baseline),'Unexpected settings difference');
  }
  if(header)for(const g of groups){
    const bytes=settings.get(g.name+extension);
    assert(bytes.subarray(0,header.length).equals(header));
    assert.equal(new Set(g.ids).size,g.ids.length);
    assert(g.ids.length>=3&&g.ids.length<=4);
    assert.equal(g.setup.sides[1].units.length,g.ids.length);
    for(const [i,side] of g.setup.sides.entries()){
      for(const field of [0,1]){
        const total=side.units.reduce((sum,u,k)=>sum+(i?
          api.unique(api.units,u.id).row[4+field]:cards[g.ids[k]].price[field]),0);
        assert(total>0&&total<=10000);
      }
    }
  }
  const files=new Map([[file,archiveBytes],...settings]);
  const items=[...files].map(([target,b])=>({target,sha256:archive.digest(b),size:b.length,
    local:target.endsWith(extension)?target.slice(0,-extension.length)+'.candidate':target}));
  const signature=archive.digest(JSON.stringify(items));
  const manifest={revision:signature.slice(0,16),source:api.expected,sha256:items[0].sha256,counts,items};
  return {manifest,files,signature};
}
function products(){
  const input=source(),bytes=make(input),counts=verify(bytes,input);
  const manual=compile(bytes,counts,null),header=locate(standard());
  return {manual,active:header?compile(bytes,counts,header):manual,input};
}
function saveBuild(product){
  const {manifest,files}=product;
  const base='coordination/movement/'+manifest.revision+'/';
  for(const {target,local,sha256} of manifest.items){
    const full=save(base+local,files.get(target),{immutable:true});
    assert.equal(archive.digest(archive.read(full)),sha256);
    if(target===file){
      const records=api.entries(path.basename(file,'.pack'),path.dirname(full));
      for(const key of keys)assert.equal(api.fragments(key,records,tables[key]).length,manifest.counts[key]);
    }
  }
  save('coordination/movement/manifest.json',JSON.stringify(manifest,null,2)+'\n');
  return manifest;
}
module.exports={source,make,verify,confirmGuards,products,saveBuild,db,definition,fragment,loc};
