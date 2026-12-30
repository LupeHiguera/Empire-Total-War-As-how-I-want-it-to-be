'use strict';
// build.cjs uses the first positional argument for an alternate data directory.
const writeLocal=require.main===module&&process.argv.at(-1)==='--build';
if(writeLocal)process.argv.pop();
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),zlib=require('node:zlib');
const archive=require('../../coordination/variant.cjs');
const {readStable}=require('../replays/reader.cjs');
const {readBase,inspect,verifyLocal}=require('./ship.cjs');
const {panelMesh,survey}=require('./geometry.cjs');
const F=require('./fittings.cjs');
const signed='0e64e7714e2a7fb33b7023195a128d2743cda92ffb0e1c6c5d6e8cbeec02729f';
const target='d262d9d3dd04695294248ae5d80493daf20de356176accd20035e72b8e20473e';
const model='rigidmodels\\naval\\gnw_nord70\\ship.rigid_naval_model';
const folder=path.resolve(__dirname,'../../local/naval/Sweden/Refit');
const pack='Svea_Nordstjernan.pack',note='nord-check.json',clearance='clearance.json';
function indexPanels(mesh,guns,book){
  assert.equal(book.panels.length,70);
  assert.equal(mesh.panels.length,70);
  const seen=new Set();
  for(const [i,panel] of mesh.panels.entries()){
    const mark=book.panels[i],n=mark.station;
    assert(Number.isInteger(n)&&n>=1&&n<=70&&!seen.has(n));
    seen.add(n);
    assert.equal(panel.name,'damage_panel_'+String(n).padStart(2,'0'));
    assert.equal(mark.name,panel.name);
    assert.equal(mark.triangles,panel.triangles);
    const gun=guns[n-1];
    assert.equal(gun.id,71-n);
    assert.equal(mark.material,'side'+(4-gun.deck));
    assert.equal(panel.texture,'gnwr_'+mark.material+'_diffuse');
    const [x,y,z,r]=panel.sphere;
    assert(Math.hypot(...[x,y,z].map((v,k)=>v-mark.centre[k]))<.00001);
    assert(Math.abs(r-mark.radius-.0001)<.000001);
    const ranked=guns.map(g=>({id:g.id,d:Math.hypot(g.x-x,g.y+.60-y,g.z-z)})).sort((a,b)=>a.d-b.d);
    assert.equal(ranked[0].id,gun.id,'Closest carriage disagrees with panel order');
    assert(ranked[0].d<1.9&&ranked[1].d-ranked[0].d>.65);
  }
}
function validate(base,raw,book,grid){
  assert.equal(base.digest,signed);
  assert.equal(book.baseSHA,signed);
  assert.equal(book.pack,pack);
  assert.equal(archive.digest(raw),target);
  assert.equal(book.sha256,target);assert.equal(grid.sha256,target);
  const files=archive.unpack(raw);
  assert.deepEqual([...files.keys()],book.files);
  const src=files.get(model),mesh=panelMesh(src);
  assert.equal(files.size,74);
  assert.equal(mesh.maps.size,67);
  assert.equal(mesh.faces.length,79402);assert.equal(mesh.damage.length,21336);
  assert.equal(mesh.faces.length,book.display);assert.equal(mesh.damage.length,book.damage);
  assert.equal(mesh.vertices,grid.vertices);
  assert.equal(mesh.faces.length+mesh.damage.length,grid.triangles);
  const rows=[...base.files.keys()].filter(k=>k.startsWith('db\\')||k.startsWith('text\\'));
  assert.equal(rows.length,6);
  for(const k of rows)assert(files.get(k)?.equals(base.files.get(k)),'Row or localisation change');
  for(const name of mesh.maps){
    assert(/^gnwr_[a-z0-9_]+$/.test(name));
    assert(files.has('rigidmodels\\naval\\textures\\'+name+'.dds'));
  }
  indexPanels(mesh,base.ports,book);
  const sweep=survey(mesh.faces.concat(mesh.damage),base.ports);
  assert.deepEqual(sweep,grid.grid,'Refit geometry does not reproduce its clearance file');
  return {src,mesh,sweep};
}
function summarize(geometry){
  const {angles,stations}=geometry,full=[0,0,0],inner=[0,0,0],middle=[0,0,0];
  for(const s of stations)for(const grid of [s.plus,s.minus]){
    assert(grid.length===angles.length**2&&/^[012]+$/.test(grid));
    for(let i=0;i<grid.length;i++){
      const h=Math.abs(angles[Math.floor(i/angles.length)]),b=Math.abs(angles[i%angles.length]);
      full[grid[i]]++;
      if(h<=6&&b<=8)middle[grid[i]]++;
      if(h<=4&&b<=8)inner[grid[i]]++;
    }
  }
  return {inner,middle,full};
}
function paired(sweep,base){
  const {views,...geometry}=sweep;
  for(const k of ['angles','radii','length'])assert.deepEqual(geometry[k],base[k]);
  function find(id,side){
    const v=views.find(t=>t.id===id);
    assert.equal(v.side,side);
    return v.grid;
  }
  const stations=base.stations.map(({id,mirror})=>({id,mirror,plus:find(id,1),minus:find(mirror,-1)}));
  return {...geometry,stations};
}
function compare(a,b){
  const changes=[];
  assert.deepEqual(a.angles,b.angles);
  assert.equal(a.views.length,b.views.length);
  for(const [j,old] of a.views.entries()){
    const now=b.views[j];
    assert.equal(now.id,old.id);assert.equal(now.grid.length,old.grid.length);
    for(let i=0;i<old.grid.length;i++){
      if(old.grid[i]===now.grid[i])continue;
      assert(['1','2'].includes(old.grid[i])&&['0','1'].includes(now.grid[i])&&
        now.grid[i]<old.grid[i],'Clearance class worsened');
      assert([57,70].includes(now.id));
      changes.push({id:now.id,heel:a.angles[Math.floor(i/a.angles.length)],
        bearing:a.angles[i%a.angles.length],from:Number(old.grid[i]),to:Number(now.grid[i])});
    }
  }
  return changes;
}
function previews(){
  // Only link a fixed local viewer whose header identifies this exact refit.
  // A header match does not authenticate the entire optional HTML viewer.
  const result={};
  for(const name of ['Nordstjernan','Third-rate']){
    const file=path.join(folder,name+'.html');
    if(!fs.existsSync(file)||!fs.lstatSync(file).isFile())continue;
    const fd=fs.openSync(file,'r');
    try{
      const head=Buffer.alloc(65536);
      const text=head.toString('utf8',0,fs.readSync(fd,head,0,head.length,0));
      if(name==='Third-rate')result.damage=text.includes('const review={"packSha":"'+target+'"');
      else{
        const data=text.match(/<script id="assets" type="application\/octet-stream">([A-Za-z0-9+/]{768})/);
        if(data)result.ports=zlib.gunzipSync(Buffer.from(data[1],'base64'),
          {finishFlush:zlib.constants.Z_SYNC_FLUSH,maxOutputLength:8192}).toString('utf8').startsWith('{"sha":"'+target+'"');
      }
    }catch{ /* Missing or unrecognized optional preview. */ }
    finally{fs.closeSync(fd);}
  }
  return result;
}
function inspectRefit(base,geometry,build=false,observe=null){
  function skip(message){
    if(build)throw Error(message);
    if(fs.existsSync(folder))console.log('Optional refit omitted. '+message);
    return null;
  }
  if(base.digest!==signed)return skip('This experiment needs the inspected parent hull.');
  for(let p=folder;p!==path.resolve(__dirname,'../..');p=path.dirname(p)){
    if(!fs.existsSync(p)||!fs.lstatSync(p).isDirectory())return skip('Local refit directory unavailable.');
  }
  const name=f=>path.join(folder,f);
  if(![note,clearance,pack].every(f=>fs.existsSync(name(f))))return skip('Refit files incomplete.');
  const info=f=>JSON.parse(readStable(name(f),65536).toString('utf8'));
  const book=info(note),grid=info(clearance);
  if(book.sha256!==target||grid.sha256!==target)return skip('Recheck the new refit before moving any fittings.');
  const raw=readStable(name(pack),64*1024*1024);
  const {mesh,src,sweep}=validate(base,raw,book,grid);
  const before=F.select(mesh,base.ports),bytes=Buffer.from(raw),dst=archive.unpack(bytes).get(model);
  const ops=F.translate(dst,before.selected,mesh.hardware);
  assert.equal(ops.length,1056);
  F.verifyBytes(raw,bytes,ops,src.byteOffset-raw.byteOffset);
  const next=panelMesh(dst);
  assert.deepEqual(next.panels,mesh.panels);
  const after=F.select(next,base.ports);
  assert.deepEqual(after.attachments,before.attachments,'Review detached or overlapping fittings');
  const faces=next.faces.concat(next.damage);
  const trial=survey(faces,base.ports);
  const changes=compare(sweep,trial);
  assert.equal(changes.length,20);
  assert.equal(changes.filter(t=>t.to===0).length,12);
  assert.equal(changes.filter(t=>t.from===2&&t.to===1).length,8);
  const bound=F.boundAngles(faces,base.ports,trial);
  assert.equal(bound.clear,70);
  assert.deepEqual(bound.hits,[]);assert.deepEqual(bound.unresolved,[]);
  const refit=paired(sweep,geometry),fittings=paired(trial,geometry);
  const stats={base:summarize(geometry),refit:summarize(refit),fittings:summarize(fittings)};
  assert.deepEqual(stats.base.middle,[4378,32,0]);
  assert.deepEqual(stats.refit.middle,[4404,6,0]);
  assert.deepEqual(stats.fittings.middle,[4410,0,0]);
  const details={refit:before.pieces.map(p=>F.detail(p,sweep)),fittings:after.pieces.map(p=>F.detail(p,trial))};
  const sha256=archive.digest(bytes);
  assert.notEqual(sha256,target);
  const item={mode:'Fittings',file:'Svea_Sea_Fittings_TEST.pack',sha256,bytes};
  // Do not write a derivative if the source changed during the sweep.
  if(build)assert.equal(archive.digest(readStable(name(pack),64*1024*1024)),target);
  const local=verifyLocal({digest:target},[item],build);
  if(observe){
    observe('refit',mesh.faces.concat(mesh.damage),refit,target);
    observe('fittings',faces,fittings,sha256);
  }
  return {parent:signed,digest:target,sha256,refit,fittings,stats,details,bound,changes,
    rise:F.rise,aft:F.aft,positions:before.selected.length,fields:ops.length,local,previews:previews()};
}
function describe(r){
  const suffix=r.local.built?'Verified local/broadside/'+r.local.version+'.':'Verified in memory.';
  return 'Refit '+r.digest.slice(0,12)+' to Fittings '+r.sha256.slice(0,12)+'. '+r.changes.length+
    ' station samples improved. All '+r.bound.clear+' paths clear at up to 6 degrees heel and 8 degrees aim with '+
    r.bound.slack+' extra radius. '+suffix+' No launch or deployment.';
}
module.exports={inspectRefit,describe,compare,indexPanels,summarize};
if(require.main===module){
  assert(process.argv.length===2||process.argv.length===3&&!process.argv[2].startsWith('--'));
  const base=readBase(require('./catalog.cjs').installed());
  assert(base,'Missing inspected Nordstjernan hull');
  const r=inspectRefit(base,inspect(base),writeLocal);
  assert(r,'This refit is unavailable');
  console.log(describe(r));
}
