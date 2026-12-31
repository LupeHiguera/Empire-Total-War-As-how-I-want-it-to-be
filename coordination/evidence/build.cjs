'use strict';
// Project the latest completed local checks into a read-only field notebook.
// No profile access, history search, launcher import or queue mutation here.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash,randomUUID}=require('node:crypto');
const {readStable}=require('../../research/replays/reader.cjs');
const {sets,presets}=require('../../research/paired/plan.cjs');
const root=path.resolve(__dirname,'../..');
const folder=path.join(root,'local','coordination');
const id=/^[a-f0-9]{64}$/;
const count=n=>Number.isSafeInteger(n)&&n>=0;
const empty=()=>sets.map(({id})=>({id,a:[],b:[],pairs:[],rejected:0}));
function snapshot(data){
  if(!data)return {available:false,groups:empty()};
  const {paired,recordings:r}=data;
  assert(typeof r.available==='boolean'&&[r.seen,r.parsed,r.deferred,r.unsupported].every(count));
  assert(r.seen===r.parsed+r.deferred+r.unsupported&&r.parsed<=48);
  assert(Array.isArray(paired)&&paired.length===sets.length);
  const seen=new Set();
  let recognized=0;
  const groups=paired.map((g,i)=>{
    assert(g.id===sets[i].id&&count(g.rejected)&&Array.isArray(g.pairs));
    recognized+=g.rejected;
    for(const side of [g.a,g.b]){
      assert(Array.isArray(side)&&side.length<=r.parsed);
      for(const hash of side){
        assert(typeof hash==='string'&&id.test(hash)&&!seen.has(hash));
        recognized++;seen.add(hash);
      }
    }
    const matches=new Set();
    assert(g.pairs.length<=g.a.length*g.b.length);
    const pairs=g.pairs.map(({a,b,orders})=>{
      assert(g.a.includes(a)&&g.b.includes(b)&&!matches.has(a+b));
      assert(['different','unknown','similar'].includes(orders));
      matches.add(a+b);
      return {a,b,orders};
    });
    return {id:g.id,a:g.a,b:g.b,rejected:g.rejected,pairs};
  });
  assert(recognized<=r.parsed&&(r.available||r.seen===0));
  return {available:r.available,parsed:r.parsed,unsupported:r.unsupported,deferred:r.deferred,groups};
}
const plans={
  models:{title:'Uppland uniforms',checks:[
    'Identify each card and its weapon from the tooltip',
    'Watch the officer, drummer and flag on level ground',
    'Follow a turn and three volleys from the same side']},
  naval:{title:'Nordstjernan',checks:[
    'Identify the hull and its gun layout',
    'Watch the aft pair through flash and return under heel',
    'Record damage, sinking and frame rate']},
  firing:{title:'Österbottens',kit:'paired',checks:[
    'Save a fresh replay for each side of the comparison',
    'Capture first aim, kneeling and any withdrawal',
    'Follow the second firing cycle in both battles']},
  movement:{title:'Movement',kit:'movement',checks:[
    'Identify both cards and save separate replays',
    'Watch the left hand and right boot during aim',
    'Follow the turn and the return to formation']},
  sound:{title:'Spoken orders',checks:[
    'Keep the speaker role and army fixed',
    'Check the same English morale label twice',
    'Check the change after six seconds']},
  animation:{title:'Casualty motion',checks:[
    'Record a clean baseline and separate Control and Trial runs',
    'Compare weapon visibility and impact audio',
    'Review all nine motions, including charge, run and march']},
  display:{title:'Borderless display',checks:[
    'Check the desktop and menu sizes','Check before and after battle','Switch monitors and return']},
  regiments:{title:'Regiments',checks:[
    'Confirm the unit count','Observe the halt','Observe release and reformation']},
  reserves:{title:'Reserves',checks:[
    'Confirm the setup','Record starting positions','Check arrival and formation']}
};
const cueTest='Musket sound cues and motion timing';
const links={
  firing:['Paired Swedish firing and recovery','paired.html','Firing card'],
  movement:['Swedish movement cards and guard poses','movement.html','Movement cards'],
  models:['Uppland regiment and exhibition','../showcase/grenadiers/index.html','Inspect both coats'],
  plate:['Uppland regiment and exhibition','../showcase/grenadiers/comparison.png','Enlarge the two coats'],
  sources:[null,'../../research/showcase/grenadiers/README.md','Uniform sources'],
  naval:['Broadside ranges and hull clearance','gunports.html','Gunport study'],
  animation:[cueTest,'musket.html#settling','Compare nine landings'],
  illustrated:[cueTest,'../animation/under-fire/Under-fire.html?shot=charge&cue=ground','Charge • paused at the cue'],
  sound:[null,'../../Sound/Morale/Listen.html','Morale • preview'],
  ranks:['Local frame review for ranks and decks','../../research/contact/index.html#ranks','Mark rank clips'],
  decks:['Local frame review for ranks and decks','../../research/contact/index.html#decks','Mark gun decks'],
  inventory:['Saved setup inventory','replays.html','Saved armies']
};
function model({at,queue,kits,results},inventory,exists=fs.existsSync,falls=null){
  const passed=title=>results.some(r=>r.name===title&&r.status==='PASS');
  const available={};
  for(const [key,[title,href,text]] of Object.entries(links)){
    if(title===cueTest&&(!falls?.rest||falls.jobs?.length!==9))continue;
    if(key==='illustrated'&&falls.reel?.shots?.DEATH_CHARGE_1!=='charge')continue;
    if((!title||passed(title))&&exists(path.join(folder,href.split(/[?#]/)[0])))available[key]={href,text};
  }
  const projects=queue.map(({name,requested,note})=>{
    assert(Object.hasOwn(plans,name)&&typeof note==='string'&&typeof requested==='string');
    const {title,checks,kit}=plans[name];
    // The Uppland exhibition, reply pack and separate role experiments
    // must never stand in for the Plates or morale requests.
    const row=kit&&passed('Closed display kit receipts')&&kits?.rows.find(k=>k.mode===kit);
    const receipt=row?{state:row.state,current:row.current||null}:null;
    const revision=createHash('sha256').update(JSON.stringify([name,requested,note,checks,receipt?.current])).digest('hex');
    return {id:name,title,checks,note,receipt,revision};
  });
  const choices=sets.map(set=>({
    id:set.id,label:set.id===1?'Bavarian line':set.swedishPlayer?'Russian horse':'Russian horse · AI fires',
    names:presets.filter(p=>p.set===set).map(p=>p.name),strength:set.strength
  }));
  return {at,projects,choices,links:available,
    inventory:snapshot(passed('Saved setup inventory')?inventory:null)};
}
function page(data){
  const json=JSON.stringify(data).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
  return fs.readFileSync(path.join(__dirname,'index.html'),'utf8').replace('{{payload}}',()=>json);
}
function publish(report){
  // Write only beside the current inventory. A linked directory cannot
  // redirect this page or the catalog read to a profile or another checkout.
  assert.equal(fs.realpathSync(folder),path.join(fs.realpathSync(root),'local','coordination'));
  const data=report.results.some(r=>r.name==='Saved setup inventory'&&r.status==='PASS')?
    JSON.parse(readStable(path.join(folder,'replays.json'),16*1024*1024).toString('utf8')):null;
  const falls=report.results.some(r=>r.name===cueTest&&r.status==='PASS')?
    JSON.parse(readStable(path.join(folder,'musket.json'),2*1024*1024).toString('utf8')).pair:null;
  const out=model(report,data,fs.existsSync,falls);
  const prior=fs.readdirSync(folder,{withFileTypes:true}).filter(e=>e.isFile()&&
    /^paired-observations-\d{8}T\d{4}Z\.md$/.test(e.name)).map(e=>e.name).sort().at(-1);
  if(prior)out.links.prior={href:prior,text:'Earlier observations'};
  const file=path.join(folder,'evidence.html');
  const previous=fs.lstatSync(file,{throwIfNoEntry:false});
  if(previous)assert(previous.isFile()&&previous.nlink===1);
  const scratch=path.join(folder,randomUUID()+'.tmp');
  fs.writeFileSync(scratch,page(out),{flag:'wx'});
  try{fs.renameSync(scratch,file);}catch(err){fs.unlinkSync(scratch);throw err;}
  const n=out.inventory.groups.reduce((s,g)=>s+g.pairs.length,0);
  return out.projects.length+' open requests. '+(out.inventory.available?n+' compatible saved A/B combinations.':'Replay inventory unavailable.')+
    ' Rank timing needs separate battles and reviewed clips.';
}
module.exports={model,page,publish,snapshot};
