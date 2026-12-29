'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const archive=require('../../coordination/variant.cjs'),api=require('../../build.cjs');
const {cards,presets,groups,lineups,file}=require('./plan.cjs');
const kit=require('./session.cjs'),build=require('./build.cjs');
const {readKit,witness}=require('./receipt.cjs');
const {local}=require('../company/local.cjs');
const {preset}=require('../replays/reader.cjs');
const {extension}=require('../paired/presets.cjs');
const {modList,expectedMods}=require('../../display/play.cjs');
function checkData({active,input}){
  const data=active.files.get(file),m=active.manifest;
  assert.equal(archive.digest(data),m.sha256);
  assert.equal(archive.digest(kit.modList(modList())),expectedMods('movement'));
  assert.notEqual(expectedMods(true),expectedMods('movement'));
  const db=build.db('unit_stats_land');
  const choices=archive.unpack(data);
  const land=api.fragments('unit_stats_land',[{name:db,data:choices.get(db)}]);
  for(const c of cards.slice(1)){
    const unit=api.unique(land,c.key);
    assert.deepEqual([unit.row[1],unit.row[9],unit.row[40],unit.row[41],unit.row[53]],
      [300,c.alias,'drill_set_infantry_line','trained',0]);
  }
  assert.equal(presets.length,12);assert.equal(lineups.length,16);
  assert.deepEqual([...new Set(groups.flatMap(v=>v.ids))].sort((a,b)=>a-b),cards.map(c=>c.id));
  for(const [i,g] of groups.entries()){
    assert.equal(g.name,'Svea_G'+(i+1)+'_'+g.title);
    assert.deepEqual(g.setup.sides[0].units,g.ids.map(id=>presets[id].setup.sides[0].units[0]));
    assert.deepEqual(g.setup.sides[1].units,g.ids.map(id=>presets[id].setup.sides[1].units[0]));
  }
  for(const p of lineups){
    const settings=active.files.get(p.name+extension);
    if(m.items.length>1)assert.deepEqual(preset(settings),p.setup);
    else assert(!settings);
  }
  const identity=fn=>fn(cards[2]);
  for(const change of [
    p=>p.delete(build.loc),p=>p.set('extra\\other',Buffer.of(1)),
    p=>p.set(identity(build.fragment),p.get(build.fragment(cards[1]))),
    p=>p.set(identity(build.definition),p.get(build.definition(cards[1]))),
    p=>p.get(db)[land[1].spans[53]]=1,p=>p.get(db)[land[1].spans[1]]^=1,
    p=>p.get(build.db('units'))[20]^=1
  ]){
    const entries=archive.unpack(Buffer.from(data));change(entries);
    assert.throws(()=>build.verify(archive.pack(entries),input));
  }
  const {configs,src}=input;
  for(const [a,b] of [['Control','Ready'],['Ready','High']]){
    const before=configs[a].split('\r\n'),after=configs[b].split('\r\n');
    assert.equal(before.length,after.length);
    const edits=before.filter((s,i)=>after[i]!==s);
    assert.equal(edits.length,1);assert.match(edits[0],/^COMBAT_READY\s+filename/);
    assert.throws(()=>build.confirmGuards(src,b,configs[a]));
    assert.throws(()=>build.confirmGuards(src,b,configs[b].replace('blend_in_time = 0.25','blend_in_time = 2.5')));
  }
  for(const c of cards.slice(1).filter(c=>!['Ready','High'].includes(c.mode))){
    // When the separate pack exists it must agree command for command.
    const disk=path.join(local,'animation/line-transitions','Svea_OsterMotion_'+c.mode+'_TEST.pack');
    if(!fs.existsSync(disk))continue;
    const bytes=archive.unpack(archive.read(disk)).get('animations\\battleconfiguration\\svea_ost_motion_fragment.txt');
    assert(bytes?.equals(choices.get(build.fragment(c))));
  }
}
function checkGuards(input){
  const G=require('./guards.cjs'),report=G.study(input);
  const zero=[0,0,0,1];
  for(let n=0;n<=360;n++){
    const x=Math.PI*n/360,b=[Math.sin(x),0,0,Math.cos(x)];
    assert(Math.abs(G.angle(zero,b)-Math.min(n,360-n))<1e-5);
    assert.equal(G.angle(zero,b),G.angle(zero,b.map(v=>-v)));
  }
  assert.throws(()=>G.angle(zero,[0,0,0,0]));
  assert.equal(report.checks,5640);
  for(const kind of ['points','center']){
    const r=report.results[kind];
    assert.equal(r.alternatives.length,20);
    assert.equal(r.alternatives.filter(c=>c.delta.every(v=>!v.larger)).length,1);
    const eligible=r.alternatives.filter(c=>c.delta[1].smaller>=17&&!c.delta[1].larger&&!c.delta[4].larger);
    assert.deepEqual(eligible.map(v=>v.group),[[1,4,5]]);
    for(const join of report.data)for(const [index,pick] of join[kind].entries()){
      assert.equal(pick.byFrame.length,join.into?1:55);
      assert.deepEqual(G.summary(pick.byFrame),pick.worst);
      assert.equal(pick.peaks.length,pick.worst.length);
      for(const [m,peak] of pick.peaks.entries()){
        assert(report.choices[index].includes(peak.guard));
        assert.equal(peak.frame,pick.byFrame.findIndex(row=>row[m]===pick.worst[m]));
        if(m===1||m===2){
          assert(['Left','Right'].includes(peak.side));
          assert(Math.abs(Math.hypot(peak.horizontal,peak.vertical)-pick.worst[m])<.000016);
        }else assert.deepEqual(Object.keys(peak),['frame','guard']);
      }
      for(const v of pick.byFrame)assert(v.every(x=>Number.isFinite(x)&&x>=0));
    }
    assert.deepEqual(r.changes[0][1],{key:'hands',smaller:17,same:5,larger:0,increase:0,
      decrease:kind==='center'?.08536:.09226});
    assert.equal(r.changes[0][4].larger,0);assert.equal(r.changes[1][4].larger,5);
    assert.equal(r.changes[1][4].increase,9.05072);
    const aim=report.data.find(d=>d.slot==='COMBAT_READY_TO_AIM');
    assert.deepEqual(aim[kind].map(v=>v.worst[1]),kind==='center'?[.4007,.31534,.22793]:[.40335,.32236,.24965]);
  }
  assert.equal(report.results.center.changes[0][2].increase,.00676);
  assert.equal(report.results.points.changes[0][2].increase,.01026);
  assert.equal(report.results.center.changes[0][2].larger,22);
  assert.equal(report.results.points.changes[0][2].larger,5);
  assert.deepEqual(report.data.filter(d=>d.center[2].worst[4]>d.center[1].worst[4]).map(d=>d.name),
    ['Turn left 45°','Turn right 45°','Turn left 90°','Turn right 90°','Advance 2']);
  assert(!/\.anim|file:|\.pack|\\|Weapon1|Hips/.test(JSON.stringify(report)));
  console.log('Six guards, 20 three-pose groups and 5,640 comparisons in two coordinate frames. M02 reduces the largest hand gap in 17 of 22 joins. Check feet.');
  return report;
}
function put(root,product){
  const m=product.manifest,folder=path.join(root,'local/coordination/movement'),dir=path.join(folder,m.revision);
  fs.mkdirSync(dir,{recursive:true});
  for(const item of m.items)fs.writeFileSync(path.join(dir,item.local),product.files.get(item.target),{flag:'wx'});
  fs.writeFileSync(path.join(folder,'manifest.json'),JSON.stringify(m),{flag:'wx'});
  assert.equal(kit.verifyList(m.items),m.revision);
  assert.equal(readKit(path.dirname(folder)).revision,m.revision);
}
function recovery(root,product){
  const m=product.manifest;
  const data=path.join(root,'Data'),prefs=path.join(root,'settings');
  fs.mkdirSync(data);fs.mkdirSync(prefs);
  const original=path.join(prefs,'original'+extension);
  fs.writeFileSync(original,'unchanged',{flag:'wx'});
  const load=()=>kit.prepare(root,data,prefs);
  const clean=()=>{
    assert.deepEqual(fs.readdirSync(data),[]);assert.deepEqual(fs.readdirSync(prefs),[path.basename(original)]);
    assert.equal(fs.readFileSync(original,'utf8'),'unchanged');
  };
  for(let stop=1;stop<=m.items.length;stop++){
    const plan=load();
    let journal;
    assert.throws(()=>kit.stage(plan,data,prefs,()=>{
      journal=structuredClone(plan.journal);
      if(journal.created.length===stop)throw Error('interrupted');
    }),/interrupted/);
    assert.equal(journal.created.length,stop);
    kit.cleanup(journal,data,prefs);kit.cleanup(journal,data,prefs);clean();
  }
  const plan=load();
  const dest=path.join(m.items.length===1?data:prefs,m.items.at(-1).target);
  fs.writeFileSync(dest,plan.buffers.at(-1),{flag:'wx'});
  assert.throws(load);
  assert.throws(()=>kit.stage(plan,data,prefs,()=>{}),/EEXIST/);
  assert.throws(()=>kit.cleanup(plan.journal,data,prefs),/Unowned/);
  assert(fs.readFileSync(dest).equals(plan.buffers.at(-1)));
  fs.unlinkSync(dest);kit.cleanup(plan.journal,data,prefs);clean();
  const verify=load();kit.stage(verify,data,prefs,()=>{});
  const fake=structuredClone(verify.journal);fake.items[0].target='bad.pack';
  assert.throws(()=>kit.cleanup(fake,data,prefs));
  fs.appendFileSync(dest,'x');assert.throws(()=>kit.cleanup(verify.journal,data,prefs),/changed/);
  assert(fs.existsSync(path.join(data,file)));
  fs.writeFileSync(dest,verify.buffers.at(-1));
  fs.renameSync(dest,dest+'.fixture');fs.writeFileSync(dest,verify.buffers.at(-1),{flag:'wx'});
  assert.throws(()=>kit.cleanup(verify.journal,data,prefs),/replaced/);
  fs.unlinkSync(dest);fs.renameSync(dest+'.fixture',dest);
  kit.cleanup(verify.journal,data,prefs);clean();
  const conflict=path.join(data,'Svea_Ost_Pair_TEST.pack');
  fs.writeFileSync(conflict,'fixture',{flag:'wx'});assert.throws(load,/Another test/);
  assert.equal(fs.readFileSync(conflict,'utf8'),'fixture');fs.unlinkSync(conflict);clean();
  console.log(m.items.length+' staging boundaries, conflicting trial, write collision, edited and replaced files, repeat cleanup passed.');
}
function verifyWitness(root,m){
  const folder=path.join(root,'local/display');
  fs.mkdirSync(folder,{recursive:true});
  const record={original:'a'.repeat(64),scaled:'b'.repeat(64),mods:expectedMods('movement'),layerPending:false,
    movement:{items:m.items,roots:m.items.length===1?['1-1']:['1-1','1-2'],created:m.items.map((_,i)=>'1-2-'+i)}};
  let now=1700000000000;
  const write=(r,t=++now)=>fs.writeFileSync(path.join(folder,'closed-'+t+'.json'),JSON.stringify(r),{flag:'wx'});
  const check=()=>witness(root,()=>now);
  const fresh=check();assert.equal(fresh(),null);
  write(record);assert.equal(fresh(),m.revision);
  write(record);assert.equal(fresh(),null);
  for(const change of [
    r=>r.layerPending=true,r=>r.movement.created.pop(),r=>r.movement.items[0].target='bad.pack',
    r=>r.movement.items[0].sha256='0'.repeat(64),r=>r.mods=expectedMods(true),
    r=>r.paired=structuredClone(r.movement)
  ]){
    const cut=check(),bad=structuredClone(record);
    change(bad);write(bad);assert.equal(cut(),null);
  }
  const stale=check();write(record,now-100);assert.equal(stale(),null);
}
function cleanup(root,tmp){
  // Only our disposable tree. Refuse links or an unrecognized root.
  const home=fs.realpathSync(root);
  assert.equal(path.dirname(home),tmp);assert.match(path.basename(home),/^svea-motion-[a-z0-9]{6}$/i);
  function clear(dir){
    assert(fs.lstatSync(dir).isDirectory()&&path.relative(dir,fs.realpathSync(dir))==='');
    for(const name of fs.readdirSync(dir)){
      const p=path.join(dir,name),s=fs.lstatSync(p);
      assert(p.startsWith(home+path.sep)&&!s.isSymbolicLink());
      if(s.isDirectory())clear(p);
      else {assert(s.isFile()&&s.nlink===1);fs.unlinkSync(p);}
    }
    fs.rmdirSync(dir);
  }
  clear(home);
}
async function test(){
  require('./track/check.cjs')();
  const products=build.products();
  checkData(products);
  const report=checkGuards(products.input);
  const tmp=fs.realpathSync(os.tmpdir()),root=fs.mkdtempSync(path.join(tmp,'svea-motion-'));
  try{
    require('./check-replays.cjs')(root,products.active.manifest.revision);
    for(const product of new Set([products.active,products.manual])){
      const dir=path.join(root,product.manifest.revision);
      put(dir,product);recovery(dir,product);
      await require('../paired/check-display.cjs').test(dir,product.manifest,'movement');
      verifyWitness(path.join(root,'logs-'+product.manifest.revision),product.manifest);
    }
  }finally{cleanup(root,tmp);}
  const m=build.saveBuild(products.active);
  const status=readKit(path.join(local,'coordination'));
  console.log('Eleven private movement cards plus original, '+(m.items.length-1)+' presets, '+status.pack+'. Offline only.');
  return {report,status};
}
module.exports={test};
if(require.main===module)test().then(({status,report})=>require('./report.cjs').write(status,report))
  .catch(e=>{console.error(e);process.exitCode=1;});
