'use strict';
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const h=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
function kitPanel(kits){
  if(!kits)return '';
  const {states,explanation}=require('./receipts.cjs');
  const date=new Intl.DateTimeFormat('en-US',{timeZone:'America/Phoenix',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  const heading='<h2 id="kit-title">Which build was staged?</h2>';
  const warning=kits.unavailable?'Could not check the saved display receipts.':
    [kits.cut?'Showing up to 128 recent receipts.':'',kits.incomplete?kits.incomplete+' unreadable record(s).':''].filter(Boolean).join(' ');
  const tiles=kits.rows.map(r=>{
    const css=r.state==='same'?'same':r.state==='invalid'?'invalid':'review';
    const time=r.closed?date.format(new Date(r.closed))+' Phoenix':'No date';
    return '<div class="kit '+css+'"><small>'+h(states[r.state])+'</small><h3>'+h(r.label)+'</h3>'+
      '<dl><dt>Receipt</dt><dd>'+h(r.previous||'—')+'</dd><dt>Current</dt><dd>'+h(r.current||'—')+
      '</dd></dl><time>'+h(time)+'</time><p>'+h(explanation(r))+'</p></div>';
  }).join('');
  return '<section id="kits" aria-labelledby="kit-title">'+heading+
    '<p>The last closed display receipt for each kit records temporary files. It cannot show which battle loaded or how troops behaved.</p>'+
    (warning?'<aside>'+h(warning)+'</aside>':'')+'<div class="kit-grid">'+tiles+'</div></section>';
}
// A successful check applies only to the preview it actually measured.
function samePage(root,file,stamp,limit){
  try{
    const p=path.join(root,file),stat=fs.lstatSync(p);
    if(!stamp||!stat.isFile()||stat.nlink!==1||stat.size>limit||fs.realpathSync(p)!==p)return false;
    const data=require('../research/replays/reader.cjs').readStable(p,limit);
    return require('node:crypto').createHash('sha256').update(data).digest('hex').slice(0,16)===stamp;
  }catch{return false;}
}
function page(report,root,models){
  const field=require('./field-audio.cjs');
  const folder=path.join(root,'local/coordination');
  const url=(relative,base=root)=>{
    if(!base)return '';
    const file=path.join(base,relative);
    if(!fs.existsSync(file))return '';
    return h(base===root?path.relative(folder,file).split(path.sep).map(encodeURIComponent).join('/'):pathToFileURL(file).href);
  };
  const options=[
    ['01','Infantry','Try the last signal against cavalry','research/doctrine/index.html',root,'rally'],
    ['02','Animation','Watch the fall study','local/animation/Svea_Fall_01.mp4'],
    ['03','Models','Inspect the Uppland lineup','local/swedish-line/mixed/index.html',models||null],
    ['04','Sound','Listen to company calls','Sound/Brothers/Listen.html'],
    ['05','Naval','Rotate Nordstjernan','local/naval/Sweden/Nordstjernan.html'],
    ['06','Gameplay','Compare reload timing','research/firing/logs/Reload.html'],
    ['07','History','Read the Swedish field guide','Sweden/Field-guide.md'],
    ['08','Evidence','Read the motion audit','local/animation/line-audit/report.md'],
    ['09','Voice review','Compare the second cast','Sound/Revoice/Listen.html'],
    ['10','Animation','Review casualty motion','local/animation/casualties/Review.html'],
    ['11','Naval','Explore the fleet','local/naval/Fleet.html'],
    ['12','Regiments','Browse unit records','Roster.html'],
    ['13','Artwork','Compare historical cards','local/swedish-line/mixed/plates-preview.png',models||null],
    ['14','Compatibility','Inspect pack conflicts','local/responsiveness/conflicts.json'],
    ['15','Training','Compare firing drills','research/firing/engine/range.html'],
    ['16','Navigation','Browse naval records','local/naval/catalogue.html'],
    ['17','Gunnery','Compare broadside ranges','local/coordination/broadside.html'],
    ['18','Infantry','Inspect reload and landing cues','local/coordination/musket.html'],
    ['19','Sweden','Compare kneeling and command roles','local/coordination/company.html'],
    ['20','Morale','Test cavalry pressure and rally checks','local/coordination/morale.html'],
    ['21','Recordings','Review ranks and gun decks','research/contact/index.html'],
    ['22','Field test','Score the Swedish firing pair','local/coordination/paired.html'],
    ['23','Uppland','Inspect the full Swedish regiment','local/showcase/index.html'],
    ['24','Command','Orbit the captain and ensign','local/showcase/motion/index.html'],
    ['25','Grenadiers','Compare two breast facings','local/showcase/grenadiers/index.html'],
    ['26','Equipment','Pause the grenade throw','local/showcase/grenadier-motion/index.html'],
    ['27','Formation','Inspect 48 grenadiers','local/showcase/wing/index.html'],
    ['28','Movement','Compare ready poses and movement cards','local/coordination/movement.html'],
    ['29','Reload','Tell the two standing motions apart','local/coordination/reload.html'],
    ['30','Gunports','Compare the gun height and recoil','local/coordination/gunports.html'],
    ['31','Infantry','Should the line wait for one man?','local/coordination/alignment.html'],
    ['32','Sound','Which morale call gets through?','local/coordination/calls.html'],
    ['33','Swedish audio','Hear the 30-second Uppland field session',field.pagePath],
    ['34','Infantry','Can one man fire late?','local/coordination/release.html'],
    ['35','Film review','One flash, two possible explanations','research/contact/index.html',undefined,'duties'],
    ['36','Sea trials','Which deck lit up?','local/coordination/deckwatch.html'],
    ['37','Film review','Catch a flash in the wrong box','research/contact/index.html',undefined,'drift'],
    ['38','Melee','Watch a grenadier return to guard','local/melee/thrust/index.html',undefined,'guard'],
    ['39','Uppland in 3D','Compare the grenadier coats','local/melee/thrust/guard.html',undefined,'coats'],
    ['40','Sound and motion','Find the third footfall','local/melee/footwork/index.html'],
    ['41','Dress study','Compare the coat and stockings','local/melee/footwork/index.html',undefined,'stockings'],
    ['42','Infantry','When should the second line join in?','local/coordination/support.html'],
    ['43','Uppland · 1775','Fit the grenadier’s crossbelt','local/melee/belts/index.html'],
    ['44','Naval gunnery','Room for recoil','local/broadside/recoil/index.html'],
    ['45','Uppland · 1775','The grenadier’s orders','local/coordination/orders/index.html'],
    ['46','Uppland · 1775','Can you spot the yellow?','local/coordination/orders/sight/index.html']
  ];
  const entries=options.map(([number,topic,label,file,base,example])=>{
    if(file===field.pagePath&&!field.eligible(report))return '';
    if(file==='local/coordination/alignment.html'&&
      !['Threat-aware infantry decisions','Local frame review for ranks and decks'].every(name=>
        report.results.some(r=>r.name===name&&r.status==='PASS')))return '';
    if(file==='local/coordination/orders/sight/index.html'){
      const markers=['Coat visibility •','Viewed at rest •','Seam controls •','Back edge •'];
      const ok=report.results.find(r=>r.name==='Uppland coat visibility and seam controls'&&r.status==='PASS'&&
        markers.every(marker=>r.detail?.includes(marker)));
      const stamp=ok?.detail.match(/Sight page • ([a-f0-9]{16}) •/)?.[1];
      if(!samePage(root,file,stamp,12*1024*1024))return '';
    }
    if(file==='local/coordination/orders/index.html'){
      const markers=['Coat fronts •','Wing flags •','Step clocks •','Infantry selections •','Private exhibition •','Speech check •'];
      const ok=report.results.find(r=>r.name==='Grenadier orders and Swedish replies'&&r.status==='PASS'&&
        markers.every(marker=>r.detail?.includes(marker)));
      const stamp=ok?.detail.match(/Orders page • ([a-f0-9]{16}) •/)?.[1];
      if(!samePage(root,file,stamp,512*1024))return '';
    }
    if(file==='local/broadside/recoil/index.html'){
      const markers=['Gun motion •','Triangle pairs •','British controls •','Swedish comparison •','Trial limits •'];
      const ok=report.results.find(r=>r.name==='Naval recoil and interior clearance'&&r.status==='PASS'&&
        markers.every(marker=>r.detail?.includes(marker)));
      const stamp=ok?.detail.match(/Recoil preview • ([a-f0-9]{16}) •/)?.[1];
      if(!stamp)return '';
      const paired=['Deck height •','Wheel height •','Wheel drawings •','Matched slices •','Carriage •','Hull details •'];
      if(!ok.detail.includes('Swedish comparison • optional hull absent.')&&
        !paired.every(marker=>ok.detail.includes(marker)))return '';
      if(!samePage(root,file,stamp,16*1024*1024))return '';
    }
    if(file==='local/melee/belts/index.html'){
      const markers=['Belt fit •','Centre line •','Other contacts •','Round trip •','Drill limits •','Viewer geometry •'];
      const ok=report.results.find(r=>r.name==='Grenadier crossbelt fitting'&&r.status==='PASS'&&
        markers.every(marker=>r.detail?.includes(marker)));
      const stamp=ok?.detail.match(/Belt preview • ([a-f0-9]{16}) •/)?.[1];
      if(!stamp)return '';
      if(!samePage(root,file,stamp,16*1024*1024))return '';
    }
    if(file==='local/coordination/support.html'){
      const markers=['Two lines •','Order timing •','Long approach •','Early warning •','Local alternatives •'];
      const ok=report.results.find(r=>r.name==='Two infantry lines against cavalry'&&r.status==='PASS'&&
        markers.every(marker=>r.detail?.includes(marker)));
      const stamp=ok?.detail.match(/Support preview • ([a-f0-9]{16}) •/)?.[1];
      if(!stamp)return '';
      if(!samePage(root,file,stamp,512*1024))return '';
    }
    if(file==='local/coordination/release.html'&&
      !report.results.some(r=>r.name==='Threat-aware infantry decisions'&&r.status==='PASS'&&
        r.detail?.includes('Single release •')))return '';
    if(file==='research/doctrine/index.html'&&
      !report.results.some(r=>r.name==='Threat-aware infantry decisions'&&r.status==='PASS'))return '';
    if(file==='local/coordination/reload.html'&&
      !report.results.some(r=>r.name==='Standing reload cards and sound comparison'&&r.status==='PASS'))return '';
    if(file==='local/coordination/movement.html'&&
      !report.results.some(r=>r.name==='Swedish movement cards and guard poses'&&r.status==='PASS'))return '';
    if(['local/coordination/broadside.html','local/coordination/gunports.html'].includes(file)&&
      !report.results.some(r=>r.name==='Broadside ranges and hull clearance'&&r.status==='PASS'))return '';
    if(file==='local/coordination/musket.html'&&
      !report.results.some(r=>r.name==='Musket sound cues and motion timing'&&r.status==='PASS'))return '';
    if(file==='local/coordination/company.html'&&
      !report.results.some(r=>r.name==='Kneeling reload joins and Swedish command roles'&&r.status==='PASS'))return '';
    if(['local/coordination/morale.html','local/coordination/calls.html'].includes(file)&&
      !report.results.some(r=>r.name==='Morale, cavalry contact and recovery'&&r.status==='PASS'))return '';
    if(example==='coats'&&(!report.results.some(r=>r.name==='Uppland regiment and exhibition'&&r.status==='PASS')||
      !report.results.some(r=>r.name==='Bayonet thrust and coat clearance'&&r.status==='PASS'&&
        r.detail?.includes('Grenadier 3D •'))))return '';
    if((example==='guard'||example==='coats')&&!report.results.some(r=>r.name==='Bayonet thrust and coat clearance'&&
      r.status==='PASS'&&r.detail?.includes('Thrust pair •')&&r.detail.includes('Coat clearance •')&&
      r.detail.includes('Grenadier guard •')))return '';
    if(file==='local/melee/footwork/index.html'){
      const fitted=example==='stockings';
      const checks=['Three steps •','Four cues •','Boot check •','Sound paths •'];
      if(fitted){
        if(!report.results.some(r=>r.name==='Uppland regiment and exhibition'&&r.status==='PASS'))return '';
        checks.push('Fitted footwork •');
      }
      if(!report.results.some(r=>r.name==='Footfalls and high attack timing'&&r.status==='PASS'&&
        checks.every(marker=>r.detail?.includes(marker))))return '';
    }
    if(file==='local/coordination/deckwatch.html'&&!report.results.some(r=>r.name==='Broadside ranges and hull clearance'&&
      r.status==='PASS'&&r.detail?.includes('Deck camera •')))return '';
    if(example==='drift'&&!report.results.some(r=>r.name==='Local frame review for ranks and decks'&&
      r.status==='PASS'&&r.detail?.includes('Deck motion •')))return '';
    if(example==='duties'&&!report.results.some(r=>r.name==='Local frame review for ranks and decks'&&
      r.status==='PASS'&&r.detail?.includes('Rank duties •')))return '';
    if(file==='research/contact/index.html'&&
      !report.results.some(r=>r.name==='Local frame review for ranks and decks'&&r.status==='PASS'))return '';
    if(file==='local/coordination/paired.html'&&
      !report.results.some(r=>r.name==='Paired Swedish firing and recovery'&&r.status==='PASS'))return '';
    if(file.startsWith('local/showcase/')&&
      !report.results.some(r=>r.name==='Uppland regiment and exhibition'&&r.status==='PASS'))return '';
    const link=url(file,base);
    if(!link)return '';
    const href=example==='coats'?link+'?view=coat&amp;dress=compare':
      example==='stockings'?link+'?dress=compare&amp;wool=1&amp;ms=0':
      example?link+'#'+encodeURIComponent(example):link;
    return '<a class="item" href="'+href+'"><small>'+number+' &nbsp; '+topic+'</small><span>'+label+'</span></a>';
  }).join('');
  const count=type=>report.results.filter(r=>r.status===type).length;
  const top=count('FAIL')?'Needs review':count('SKIP')?'Partial coverage':'All checks passed';
  const rows=report.results.map(r=>'<details><summary><em class="'+r.status+'">'+r.status+'</em><span>'+h(r.name)+'</span><time>'+
    (r.ms==null?'':h((r.ms/1000).toFixed(2))+' s')+'</time></summary><pre>'+h(r.detail)+'</pre></details>').join('');
  const queue=(report.readiness?.rows||report.queue).map(item=>{
    const note=report.queue.find(q=>q.name===item.name)?.note;
    return '<li><b>'+h(item.name)+'</b><p>'+h(note||'Awaiting lead review')+'</p></li>';
  }).join('');
  const ship=url('local/naval/Sweden/Nordstjernan-Baltic.png');
  const replay=report.results.some(t=>t.name==='Saved setup inventory'&&t.status==='PASS')&&url('local/coordination/replays.html');
  const desk=report.results.some(t=>t.name==='Battle evidence and first-cycle review'&&t.status==='PASS')&&url('local/coordination/evidence.html');
  const formation=report.results.some(t=>t.name==='Formation width and firing waits'&&t.status==='PASS')&&url('research/responsiveness/formation.html');
  const tokens={title:top,when:h(new Date(report.at).toLocaleString()),passed:count('PASS'),failed:count('FAIL'),skipped:count('SKIP'),
    kits:kitPanel(report.kits),
    jump:(desk?'<a class="jump" href="'+desk+'">Review battle evidence →</a>':'')+
      (report.kits?'<a class="jump" href="#kits">Compare staged builds ↓</a>':''),
    formation:formation?'<a class="replays" href="'+formation+'">Try the short third rank &nbsp; →</a>':'',
    replay:replay?'<a class="replays" href="'+replay+'">Inspect saved armies and firing drills &nbsp; →</a>':'',
    img:ship?'<img alt="Nordstjernan model" src="'+ship+'">':'',summary:h(report.summary||'Offline only'),
    entries,rows,queue:queue||'<li>No open requests</li>',pending:report.queue.length};
  return fs.readFileSync(path.join(__dirname,'report.html'),'utf8').replace(/\{\{(\w+)\}\}/g,(_,k)=>tokens[k]);
}
module.exports={page};
