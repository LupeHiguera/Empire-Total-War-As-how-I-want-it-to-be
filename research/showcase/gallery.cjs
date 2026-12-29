'use strict';
// Compile an entirely local, read-only inspection of the reviewed build.
// No network fetches. No game or profile writes. No media in source control.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {createCanvas}=require('@napi-rs/canvas');
const {decode}=require('./markers/tga.cjs');
const {archive,lineup}=require('./studio.cjs');
const {name,steps}=require('./turn.cjs');
const {digest}=require('../../coordination/variant.cjs');
const {readStable}=require('../replays/reader.cjs');
const {local}=require('../company/local.cjs');
const {formations}=require('./plan.cjs');
const {verify}=require('./tables.cjs');
const {worktrees}=require('../../coordination/lock.cjs');
const room=path.join(local,'showcase');
const root=path.dirname(local);
function write(file,bytes){
  assert(/^(index\.html|audio\/[a-f0-9]{64}\.(wav|mp3)|studio\/card-(?:1712|1775)-[1-6]\.png)$/.test(file));
  const b=Buffer.from(bytes);
  const filename=path.join(room,file);
  let p=root;
  for(const k of path.relative(root,path.dirname(filename)).split(path.sep)){
    p=path.join(p,k);
    if(!fs.existsSync(p))fs.mkdirSync(p);
    const s=fs.lstatSync(p);
    assert(s.isDirectory()&&!s.isSymbolicLink());
  }
  const entry=fs.lstatSync(filename,{throwIfNoEntry:false});
  if(entry){
    assert(entry.isFile()&&!entry.isSymbolicLink()&&entry.nlink===1&&entry.size<8000000);
    if(fs.readFileSync(filename).equals(b))return;
  }
  const temp=path.join(p,randomUUID()+'.tmp');
  fs.writeFileSync(temp,b,{flag:'wx'});
  fs.renameSync(temp,filename);
  assert(readStable(filename,8000000).equals(b));
}
// The 280 × 300 information plates use RLE truecolour and a bottom-left origin.
function plate(b){
  const {w,h,pixels}=decode(b,'info');
  const c=createCanvas(w,h),g=c.getContext('2d'),img=g.createImageData(w,h);
  img.data.set(pixels);
  g.putImageData(img,0,0);
  return c.toBuffer('image/png');
}
const orders={
  'Select the line':['inf_unit_type_selection_short_line_infantry','inf_unit_type_selection_short_infantry',
    'inf_unit_selection_short_2_1','inf_unit_selection_short_2_2','inf_unit_selection_1','inf_unit_selection_2','group_select_infantry'],
  'Advance':['inf_order_single_click_move_to','inf_order_double_click_fast_move_to','group_order_fast_move','inf_unit_generic_response_2'],
  'Fire at will':['inf_fire_at_will_on_1','inf_fire_at_will_on_2'],
  'Cease fire':['group_fire_at_will_off_1','inf_unit_fire_at_will_off_2','group_fire_at_will_off_2'],
  'Hold the line':['group_guard_on_1','group_guard_on_2','inf_unit_guard_on_3'],
  'Change formation':['inf_unit_special_action_order_line_formation','inf_unit_special_action_order_square_formation'],
  'Rally or retreat':['group_order_rally','group_order_retreat'],
  'Horse and guns':['cav_order_double_click_fast_move_to','art_order_single_click_move_to']
};
const effects={
  'Line musket':'emp_hyb_weapon_musketfire','Light musket':'emp_lib_weapon_lightmusketfire',
  'Flintlock pistol':'emp_lib_weapon_flintlockpistolfire',
  'Heavy gun':'emp_lib_weapon_cannonfirelrg','Medium gun':'emp_lib_weapon_cannonfiremed','Light gun':'emp_lib_weapon_cannonfiresml',
  'Bayonet on wood':'emp_cus_bayonet_hithaftweapon','Bayonet on steel':'emp_cus_bayonet_hitsword',
  'Bayonet thrust':'emp_hyb_bayonet_stabflesh','Sabre on wood':'emp_cus_sabre_hithaftweapon',
  'Sabre on steel':'emp_cus_sabre_hitsword','Sabre cut':'emp_lib_sabre_slashflesh'
};
function audio(files){
  const entries=[...files.keys()],vo=entries.filter(k=>k.startsWith('sw\\')),fx=entries.filter(k=>k.startsWith('sfx\\'));
  const labels=new Map();
  for(const [name,labelsForOrder] of Object.entries(orders)){
    labelsForOrder.forEach(tail=>{
      const key=vo.find(k=>k.endsWith('\\'+tail+'.mp3'));
      assert(key,tail);
      const sha=digest(files.get(key));
      assert(!labels.has(sha),tail);labels.set(sha,name);
    });
  }
  const table=[...Object.keys(orders),...Object.keys(effects)].map((label,i)=>({label,section:i<8?'Orders':i<14?'Gunfire':'Steel',clips:[]}));
  const filesByPath=new Map();
  for(const key of [...vo,...fx]){
    const b=files.get(key),sha=digest(b),speech=key.startsWith('sw\\');
    const group=speech?labels.get(sha):Object.keys(effects).find(n=>key.includes('\\'+effects[n]+'_'));
    assert(group,key);
    assert(speech?(b[0]===255&&(b[1]&224)===224):b.toString('ascii',0,4)==='RIFF');
    const src='audio/'+sha+(speech?'.mp3':'.wav');
    if(filesByPath.has(src)){
      assert(speech);
      filesByPath.get(src).keys.push(key);
      continue;
    }
    const item={src,keys:[key]};
    write(src,b);
    table.find(t=>t.label===group).clips.push(item);filesByPath.set(src,item);
  }
  assert.deepEqual([vo.length,fx.length,labels.size,filesByPath.size],[47,116,25,141]);
  assert(table.every(t=>t.clips.length));
  return table;
}
function viewInfo(revision){
  const read=k=>readStable(path.join(room,'studio',k),8000000);
  const proof=JSON.parse(read('proof.json')),turn=JSON.parse(read('turn.json'));
  assert.equal(proof.revision,revision);assert.equal(turn.revision,revision);assert.equal(turn.steps,steps);
  assert.deepEqual(proof.roles.map(r=>r.role),lineup.map(r=>r.id));
  assert.deepEqual(turn.rows.map(r=>r.id),lineup.map(r=>r.id));
  const field=JSON.parse(read('field.json'));
  assert.equal(field.revision,revision);
  for(const key of ['webp','png'])assert.equal(digest(read('field.'+key)),field[key]);
  for(const [i,row] of turn.rows.entries()){
    const {id}=row;assert.equal(row.spins.length,steps);
    for(const [n,sha] of row.spins.entries())assert.equal(digest(read(name(id,n))),sha);
    assert.equal(new Set(row.spins).size,steps);
    assert.equal(digest(read(id+'-kit.webp')),row.kit.sha);
    for(const [side,sha] of Object.entries(proof.roles[i].views))assert.equal(digest(read(id+'-'+side+'.webp')),sha);
  }
  return turn.rows.map(({id,start},i)=>({id,start,mounted:proof.roles[i].mounted}));
}
// Other teams publish independent pages. Omit an optional link when either
// the page or its illustration is missing. All in-kit references stay required.
function workshops(template,exists=file=>fs.statSync(path.join(room,file),{throwIfNoEntry:false})?.isFile()){
  const html=template.replace(/<a data-workshop href="([^"]+)"[^>]*>[\s\S]*?<\/a>/g,(link,file)=>{
    const targets=[file,...[...link.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map(m=>m[1])];
    for(const name of targets)
      assert(/^\.\.\/(?:animation\/under-fire|sound\/Uppland|naval\/Sweden|coordination)\/[A-Za-z0-9_-]+\.(html|png)$/.test(name),name);
    return targets.every(exists)?link.replace(' data-workshop',''):'';
  });
  assert(!html.includes('data-workshop'));
  return html;
}
function build(){
  const {revision,files}=archive();
  verify(files);
  const credits='../coordination/showcase/'+revision+'/Uppland_Plates-CREDITS.md';
  assert(readStable(path.resolve(room,credits),32768).toString().includes('Lannerbäck'));
  const orderCredits='../coordination/showcase/'+revision+'/Order-Marks-CREDITS.md';
  assert(readStable(path.resolve(room,orderCredits),32768).equals(fs.readFileSync(path.join(__dirname,'markers/CREDITS.md'))));
  const plates={};
  for(const {year,cards} of formations)for(const [i,c] of cards.entries()){
    const b=plate(files.get('ui\\units\\info\\'+c.plate+'.tga'));
    const path='studio/card-'+year+'-'+(i+1)+'.png';
    plates[c.id]={path,sha:digest(b)};
    write(path,b);
  }
  assert.equal(new Set(Object.values(plates).map(p=>p.sha)).size,12);
  const sound=audio(files);
  const roles=viewInfo(revision);
  const data={revision,credits,orderCredits,roles,steps,formations,sound,plates};
  for(const k of ['paint/plates.json','motion/report.json','grenadiers/report.json','grenadier-motion/report.json','wing/report.json','livery/distance.json','livery/fit-audit.json','../melee/fitted/report.json','../melee/parade/measurements.json']){
    const report=JSON.parse(readStable(path.join(room,k),2000000));
    assert.equal(report.revision,revision,'Rebuild '+k+' for this gallery');
    if(k.endsWith('/report.json')&&!k.startsWith('..'))
      assert.equal(report.page,digest(readStable(path.join(room,path.dirname(k),'index.html'),12000000)));
  }
  const linked=worktrees().map(r=>path.join(r,'local/swedish-line/command-dress'))
    .filter(r=>['comparison.png','index.html'].every(k=>fs.existsSync(path.join(r,k))));
  assert(linked.length<=1,'Check the command dress study location');
  const dress=linked[0]?path.relative(room,linked[0]).split(path.sep).map(encodeURIComponent).join('/'):null;
  const command=dress?'<a class="design" href="'+dress+'/index.html"><img loading="lazy" src="'+dress+
    '/comparison.png" alt="Officer and musician clothing studies compared with installed dress"><div><p class="over">Model workshop &nbsp; / &nbsp; Separate study</p><h3>Dress the command party</h3>'+
    '<p>Compare the captain’s gold sash, the ensign’s red belt and both musicians. Rotate the proposed spontoon, standard, drum and fife.</p>'+
    '<span class="link">Inspect the four designs ↗</span></div></a>':'';
  const read=k=>fs.readFileSync(path.join(__dirname,'view.'+k),'utf8');
  const tokens={command,data:JSON.stringify(data).replaceAll('<','\\u003c'),program:read('js'),style:read('css')};
  const html=workshops(read('html')).replace(/\{\{(\w+)\}\}/g,(_,k)=>{assert(Object.hasOwn(tokens,k));return tokens[k];});
  assert(!/\{\{\w+\}\}/.test(html));write('index.html',html);
  console.log('Regiment gallery • '+revision+' • 9 fittings, 216 rotation views, 12 cards, 2 rosters, 141 audio clips');
  return data;
}
if(require.main===module)build();
module.exports={build,room,plate,audio,viewInfo,workshops};
