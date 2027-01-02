'use strict';
// Optional rendering check with existing Playwright and Chrome.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {chromium}=require('playwright');
const {page}=require('./report.cjs');
const root=path.resolve(__dirname,'..');
const folder=path.join(root,'local/coordination');
const example={queue:[{name:'test',note:'<script>bad</script>'}],at:new Date(),results:[]};
assert(!page(example,root).includes('<script>'));
const failed=page({...example,results:[{name:'Threat-aware infantry decisions',status:'FAIL'}]},root);
assert(!failed.includes('doctrine/index.html'));
assert(!failed.includes('alignment.html'));
assert(!failed.includes('release.html'));
const stale=page({...example,results:[{name:'Threat-aware infantry decisions',status:'PASS',detail:'Earlier model'}]},root);
assert(!stale.includes('release.html'));
const belts='Grenadier crossbelt fitting';
const beltMarkers=['Belt fit •','Centre line •','Other contacts •','Round trip •','Drill limits •','Viewer geometry •'];
const beltLink=(detail,status='PASS')=>page({...example,results:[{name:belts,status,detail}]},root).includes('melee/belts/index.html');
const beltFile=path.join(root,'local/melee/belts/index.html');
assert(!beltLink()&&!beltLink(beltMarkers.join(' ')));
if(fs.existsSync(beltFile)){
  const stamp=require('node:crypto').createHash('sha256').update(fs.readFileSync(beltFile)).digest('hex').slice(0,16);
  const detail=beltMarkers.join(' ')+' Belt preview • '+stamp+' •';
  assert(beltLink(detail));
  for(const m of beltMarkers)assert(!beltLink(detail.replace(m,'')));
  assert(!beltLink(detail.replace(stamp,stamp==='0'.repeat(16)?'1'.repeat(16):'0'.repeat(16))));
  assert(!beltLink(detail,'FAIL')&&!beltLink(detail,'SKIP'));
}
const visibility='Uppland coat visibility and seam controls';
const sightMarkers=['Coat visibility •','Viewed at rest •','Seam controls •','Back edge •'];
const sightLink=(detail,status='PASS')=>page({...example,results:[{name:visibility,status,detail}]},root).includes('orders/sight/index.html');
const sightFile=path.join(folder,'orders/sight/index.html');
assert(!sightLink()&&!sightLink(sightMarkers.join(' ')));
if(fs.existsSync(sightFile)){
  const stamp=require('node:crypto').createHash('sha256').update(fs.readFileSync(sightFile)).digest('hex').slice(0,16);
  const detail=sightMarkers.join(' ')+' Sight page • '+stamp+' •';
  assert(sightLink(detail));
  for(const m of sightMarkers)assert(!sightLink(detail.replace(m,'')));
  assert(!sightLink(detail.replace(stamp,stamp==='0'.repeat(16)?'1'.repeat(16):'0'.repeat(16))));
  assert(!sightLink(detail,'FAIL')&&!sightLink(detail,'SKIP'));
}
const orders='Grenadier orders and Swedish replies';
const orderMarkers=['Coat fronts •','Wing flags •','Step clocks •','Infantry selections •','Private exhibition •','Speech check •'];
const orderLink=(detail,status='PASS')=>page({...example,results:[{name:orders,status,detail}]},root).includes('orders/index.html');
const orderFile=path.join(folder,'orders/index.html');
assert(!orderLink()&&!orderLink(orderMarkers.join(' ')));
if(fs.existsSync(orderFile)){
  const stamp=require('node:crypto').createHash('sha256').update(fs.readFileSync(orderFile)).digest('hex').slice(0,16);
  const detail=orderMarkers.join(' ')+' Orders page • '+stamp+' •';
  assert(orderLink(detail));
  for(const m of orderMarkers)assert(!orderLink(detail.replace(m,'')));
  assert(!orderLink(detail.replace(stamp,stamp==='0'.repeat(16)?'1'.repeat(16):'0'.repeat(16))));
  assert(!orderLink(detail,'FAIL')&&!orderLink(detail,'SKIP'));
}
const recoil='Naval recoil and interior clearance';
const recoilKeys=['Gun motion •','Triangle pairs •','British controls •','Swedish comparison •','Trial limits •'];
const recoilMore=['Deck height •','Wheel height •','Wheel drawings •','Matched slices •','Carriage •','Hull details •'];
const recoilLink=(detail,status='PASS')=>page({...example,results:[{name:recoil,status,detail}]},root)
  .includes('broadside/recoil/index.html');
const recoilFile=path.join(root,'local/broadside/recoil/index.html');
assert(!recoilLink()&&!recoilLink([...recoilKeys,...recoilMore].join(' ')));
if(fs.existsSync(recoilFile)){
  const stamp=require('node:crypto').createHash('sha256').update(fs.readFileSync(recoilFile)).digest('hex').slice(0,16);
  const tail=' Recoil preview • '+stamp+' •';
  const detail=[...recoilKeys,...recoilMore].join(' ')+tail;
  assert(recoilLink(detail));
  assert(recoilLink(recoilKeys.join(' ').replace('Swedish comparison •','Swedish comparison • optional hull absent.')+tail));
  for(const m of [...recoilKeys,...recoilMore])assert(!recoilLink(detail.replace(m,'')));
  assert(!recoilLink(detail.replace(stamp,stamp==='0'.repeat(16)?'1'.repeat(16):'0'.repeat(16))));
  assert(!recoilLink(detail,'FAIL')&&!recoilLink(detail,'SKIP'));
}
const support='Two infantry lines against cavalry';
const supportMarkers=['Two lines •','Order timing •','Long approach •','Early warning •','Local alternatives •'];
const supportLink=(detail,status='PASS')=>page({...example,results:[{name:support,status,detail}]},root).includes('support.html');
const supportFile=path.join(folder,'support.html');
assert(!supportLink()&&!supportLink(supportMarkers.join(' ')));
if(fs.existsSync(supportFile)){
  const stamp=require('node:crypto').createHash('sha256').update(fs.readFileSync(supportFile)).digest('hex').slice(0,16);
  const detail=supportMarkers.join(' ')+' Support preview • '+stamp+' •';
  assert(supportLink(detail));
  for(const m of supportMarkers)assert(!supportLink(detail.replace(m,'')));
  assert(!supportLink(detail.replace(stamp,stamp==='0'.repeat(16)?'1'.repeat(16):'0'.repeat(16))));
  assert(!supportLink(detail,'FAIL')&&!supportLink(detail,'SKIP'));
}
for(const [status,detail] of [['PASS','Older viewer'],['FAIL','Rank duties •']]){
  const review=page({...example,results:[{name:'Local frame review for ranks and decks',status,detail}]},root);
  assert(!review.includes('index.html#duties'));
}
for(const [name,stamp,link] of [['Local frame review for ranks and decks','Deck motion •','index.html#drift'],
  ['Broadside ranges and hull clearance','Deck camera •','deckwatch.html']]){
  for(const [status,detail] of [['PASS','Earlier checks'],['FAIL',stamp],['SKIP',stamp]]){
    assert(!page({...example,results:[{name,status,detail}]},root).includes(link));
  }
}
const [arm,line,gren]=['Thrust pair •','Coat clearance •','Grenadier guard •'];
for(const [status,detail] of [['PASS',arm+line],['PASS',line+gren],['PASS',arm+gren],
  ['FAIL',arm+line+gren],['SKIP',arm+line+gren]]){
  assert(!page({...example,results:[{name:'Bayonet thrust and coat clearance',status,detail}]},root).includes('melee/thrust/index.html'));
}
for(const [status,detail] of [['FAIL',arm+line+gren+'Grenadier 3D •'],['PASS',arm+line+gren],['PASS','Grenadier 3D •']]){
  const check=page({...example,results:[{name:'Uppland regiment and exhibition',status:'PASS'},
    {name:'Bayonet thrust and coat clearance',status,detail}]},root);
  assert(!check.includes('melee/thrust/guard.html'));
}
assert(!page({...example,results:[{name:'Bayonet thrust and coat clearance',
  status:'PASS',detail:arm+line+gren+'Grenadier 3D •'}]},root).includes('melee/thrust/guard.html'));
const steps='Footfalls and high attack timing',marks=['Three steps •','Four cues •','Boot check •','Sound paths •'];
const fitting='Fitted footwork •',outside='Uppland regiment and exhibition';
const card=(detail,status='PASS',state='PASS')=>page({...example,results:[
  {name:outside,status:state},{name:steps,status,detail}]},root);
for(const absent of marks){
  const rest=marks.filter(s=>s!==absent).join(' ')+fitting;
  assert(!card(rest).includes('melee/footwork/index.html'));
}
for(const status of ['SKIP','FAIL']){
  assert(!card(marks.join(' ')+fitting,status).includes('melee/footwork/index.html'));
  assert(!card(marks.join(' ')+fitting,'PASS',status).includes('wool=1'));
}
assert(!card(marks.join(' ')).includes('wool=1'));
assert(!card(undefined).includes('melee/footwork/index.html'));
assert(!failed.includes('calls.html'));
assert(!failed.includes('sound/Uppland/Listen.html'));
require('./field-audio.cjs').test();
for(const name of ['Threat-aware infantry decisions','Local frame review for ranks and decks']){
  assert(!page({...example,results:[{name,status:'PASS'}]},root).includes('alignment.html'));
}
const malicious={state:'same',label:'<script>unsafe</script>',current:'<img src=x>',presets:1};
const examplePage=page({...example,kits:{rows:[malicious]}},root);
assert(!examplePage.includes('<script>')&&!examplePage.includes('<img src=x>'));
assert(examplePage.includes('&lt;script&gt;unsafe&lt;/script&gt;'));
async function test(){
  const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(chrome)?chrome:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update']});
  try {
    const tab=await browser.newPage({offline:true});
    const errors=[];
    tab.on('pageerror',e=>errors.push(e.message));
    tab.on('requestfailed',req=>errors.push(req.url()));
    await tab.goto(pathToFileURL(path.join(folder,'index.html')).href);
    const links=await tab.locator('a').evaluateAll(nodes=>nodes.map(n=>n.href));
    for(const link of links)assert(fs.existsSync(fileURLToPath(link)),link);
    assert(links.length>=3);
    const json=JSON.parse(fs.readFileSync(path.join(folder,'checks.json')));
    assert(json.kits&&!json.kits.unavailable);
    assert.equal(await tab.locator('#kits .kit').count(),json.kits.rows.length);
    const {states,explanation}=require('./receipts.cjs');
    for(const [i,r] of json.kits.rows.entries()){
      const kit=tab.locator('#kits .kit').nth(i);
      assert.equal(await kit.locator('small').textContent(),states[r.state]);
      assert.equal(await kit.locator('p').textContent(),explanation(r));
      assert.deepEqual(await kit.locator('dd').allTextContents(),[r.previous||'—',r.current||'—']);
    }
    const hasDesk=json.results.some(t=>t.name==='Battle evidence and first-cycle review'&&t.status==='PASS');
    assert.equal(await tab.locator('a[href="evidence.html"]').count(),Number(hasDesk));
    await tab.locator('a.jump[href="#kits"]').click();
    assert(tab.url().endsWith('#kits'));
    assert(await tab.locator('#kit-title').evaluate(el=>{
      const box=el.getBoundingClientRect();return box.top>=0&&box.bottom<=innerHeight;
    }));
    await tab.evaluate(()=>scrollTo(0,0));
    const exhibition=json.results.some(t=>t.name==='Uppland regiment and exhibition'&&t.status==='PASS');
    for(const page of ['','motion','grenadiers','grenadier-motion','wing']){
      const to=path.resolve(folder,'../showcase',page,'index.html');
      assert.equal(links.filter(link=>path.resolve(fileURLToPath(link))===to).length,Number(exhibition),to);
    }
    assert.equal(await tab.locator('details').count(),json.results.length);
    const hasBroadside=json.results.some(t=>t.name==='Broadside ranges and hull clearance'&&t.status==='PASS');
    assert.equal(await tab.locator('a[href="broadside.html"]').count(),Number(hasBroadside));
    assert.equal(await tab.locator('a[href="gunports.html"]').count(),Number(hasBroadside));
    const hasMusket=json.results.some(t=>t.name==='Musket sound cues and motion timing'&&t.status==='PASS');
    assert.equal(await tab.locator('a[href="musket.html"]').count(),Number(hasMusket));
    const hasCompany=json.results.some(t=>t.name==='Kneeling reload joins and Swedish command roles'&&t.status==='PASS');
    assert.equal(await tab.locator('a[href="company.html"]').count(),Number(hasCompany));
    const hasMorale=json.results.some(t=>t.name==='Morale, cavalry contact and recovery'&&t.status==='PASS');
    assert.equal(await tab.locator('a[href="morale.html"]').count(),Number(hasMorale));
    // Verify the local address without opening the listening page.
    const session=tab.locator('a[href="../sound/Uppland/Listen.html"]');
    assert.equal(await session.count(),Number(require('./field-audio.cjs').eligible(json)));
    const calls=tab.locator('a[href="calls.html"]');
    assert.equal(await calls.count(),Number(hasMorale));
    const hasPair=json.results.some(t=>t.name==='Paired Swedish firing and recovery'&&t.status==='PASS');
    assert.equal(await tab.locator('a[href="paired.html"]').count(),Number(hasPair));
    const hasMovement=json.results.some(t=>t.name==='Swedish movement cards and guard poses'&&t.status==='PASS');
    assert.equal(await tab.locator('a[href="movement.html"]').count(),Number(hasMovement));
    const hasReload=json.results.some(t=>t.name==='Standing reload cards and sound comparison'&&t.status==='PASS');
    assert.equal(await tab.locator('a[href="reload.html"]').count(),Number(hasReload));
    assert.equal(json.kits.rows.filter(r=>r.mode==='reload').length,1);
    const doctrine=tab.locator('a[href="../../research/doctrine/index.html#rally"]');
    const hasDoctrine=json.results.some(t=>t.name==='Threat-aware infantry decisions'&&t.status==='PASS');
    assert.equal(await doctrine.count(),Number(hasDoctrine));
    const hasBelts=json.results.some(t=>t.name===belts&&t.status==='PASS');
    const beltCard=tab.locator('a[href="../melee/belts/index.html"]');
    assert.equal(await beltCard.count(),Number(hasBelts));
    if(hasBelts){
      await beltCard.click();
      await tab.waitForFunction(()=>document.body.dataset.status);
      assert.equal(await tab.locator('#before').textContent(),'73.5 mm');
      assert.equal(await tab.locator('#after').textContent(),'0 mm');
      await tab.locator('[data-key="dress"]').click();
      assert.equal(await tab.locator('#right').textContent(),'1770 study');
      await tab.goBack();
    }
    const hasOrders=json.results.some(t=>t.name===orders&&t.status==='PASS');
    const ordersCard=tab.locator('a[href="orders/index.html"]');
    assert.equal(await ordersCard.count(),Number(hasOrders));
    if(hasOrders){
      await ordersCard.click();
      await tab.waitForFunction(()=>document.documentElement.dataset.ready==='yes');
      assert.equal(await tab.locator('#paths button').count(),12);
      await tab.locator('#paths button').nth(4).click();
      assert.equal(await tab.locator('#paths .related').count(),1);
      await tab.goBack();
    }
    const hasRecoil=json.results.some(t=>t.name===recoil&&t.status==='PASS');
    const recoilCard=tab.locator('a[href="../broadside/recoil/index.html"]');
    assert.equal(await recoilCard.count(),Number(hasRecoil));
    if(hasRecoil){
      await recoilCard.click();
      await tab.waitForFunction(()=>document.documentElement.dataset.ready==='true');
      assert.equal(await tab.locator('#angles button').count(),63);
      const swedish=await tab.locator('#hull').inputValue()==='current';
      assert.equal(await tab.locator('#gun').inputValue(),swedish?'57':'15');
      assert.equal(await tab.locator('#wheelStudy').isVisible(),swedish);
      if(swedish)assert.match(await tab.locator('#wheelNote').innerText(),/140 of 280/);
      await tab.locator('#swap').click();
      assert.equal(await tab.locator('#hull').inputValue(),swedish?'room':'navy');
      assert.equal(await tab.locator('#condition').textContent(),'Metal clear');
      await tab.goBack();
    }
    const hasSupport=json.results.some(t=>t.name===support&&t.status==='PASS');
    const supportCard=tab.locator('a[href="support.html"]');
    assert.equal(await supportCard.count(),Number(hasSupport));
    if(hasSupport){
      await supportCard.click();
      assert.equal(await tab.locator('#moment').textContent(),'+7 s');
      await tab.locator('#hold').uncheck();
      assert.match(await tab.locator('#change').innerText(),/same order time/);
      await tab.goBack();
    }
    const hasReview=json.results.some(t=>t.name==='Local frame review for ranks and decks'&&t.status==='PASS');
    assert.equal(await tab.locator('a[href="../../research/contact/index.html"]').count(),Number(hasReview));
    const hasCamera=json.results.some(t=>t.name==='Broadside ranges and hull clearance'&&t.status==='PASS'&&
      t.detail?.includes('Deck camera •'));
    const hasMotion=json.results.some(t=>t.name==='Local frame review for ranks and decks'&&t.status==='PASS'&&
      t.detail?.includes('Deck motion •'));
    const hasThrust=json.results.some(t=>t.name==='Bayonet thrust and coat clearance'&&t.status==='PASS'&&
      t.detail?.includes(arm)&&t.detail.includes(line)&&t.detail.includes(gren));
    const thrust=tab.locator('a[href="../melee/thrust/index.html#guard"]');
    assert.equal(await thrust.count(),Number(hasThrust));
    const hasCoats=hasThrust&&exhibition&&json.results.some(t=>t.name==='Bayonet thrust and coat clearance'&&
      t.status==='PASS'&&t.detail?.includes('Grenadier 3D •'));
    assert.equal(await tab.locator('a[href="../melee/thrust/guard.html?view=coat&dress=compare"]').count(),Number(hasCoats));
    const hasSteps=json.results.some(t=>t.name===steps&&t.status==='PASS'&&marks.every(m=>t.detail?.includes(m)));
    const hasDress=exhibition&&hasSteps&&json.results.some(t=>t.name===steps&&t.status==='PASS'&&
      t.detail?.includes(fitting));
    const footwork=tab.locator('a[href="../melee/footwork/index.html"]');
    const study=tab.locator('a[href="../melee/footwork/index.html?dress=compare&wool=1&ms=0"]');
    assert.equal(await footwork.count(),Number(hasSteps));
    assert.equal(await study.count(),Number(hasDress));
    const camera=tab.locator('a[href="deckwatch.html"]');
    const motion=tab.locator('a[href="../../research/contact/index.html#drift"]');
    assert.equal(await camera.count(),Number(hasCamera));
    assert.equal(await motion.count(),Number(hasMotion));
    const hasDuties=json.results.some(t=>t.name==='Local frame review for ranks and decks'&&t.status==='PASS'&&
      t.detail?.includes('Rank duties •'));
    const duties=tab.locator('a[href="../../research/contact/index.html#duties"]');
    assert.equal(await duties.count(),Number(hasDuties));
    const hasRelease=json.results.some(t=>t.name==='Threat-aware infantry decisions'&&t.status==='PASS'&&
      t.detail?.includes('Single release •'));
    const release=tab.locator('a[href="release.html"]');
    assert.equal(await release.count(),Number(hasRelease));
    const alignment=tab.locator('a[href="alignment.html"]');
    assert.equal(await alignment.count(),Number(hasDoctrine&&hasReview));
    await tab.locator('summary').first().click();
    assert(await tab.locator('pre').first().isVisible());
    await tab.locator('summary').first().click();
    async function layouts(file){
      for(const width of [320,390,768,1024,1400,2194,3840]){
        await tab.setViewportSize({width,height:900});
        assert(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),file+' '+width+' overflow');
        if(file==='preview'){
          assert(await tab.locator('.kit dd,.kit h3,.kit p').evaluateAll(ns=>ns.every(n=>n.clientWidth>=n.scrollWidth-1)),'Clipped kit information at '+width);
          if([390,1400].includes(width)&&process.argv.includes('--preview')){
            await tab.locator('#kits').screenshot({path:path.join(folder,'kits-'+width+'.png')});
            await tab.evaluate(()=>scrollTo(0,0));
          }
        }
        if(width===1400&&process.argv.includes('--preview'))
          await tab.screenshot({path:path.join(folder,file+'.png')});
      }
    }
    await layouts('preview');
    if(hasDoctrine){
      await doctrine.click();
      assert.equal(await tab.textContent('#count0'),'10');
      assert.equal(await tab.textContent('#count1'),'6');
      assert.equal(await tab.locator('#shots .later').count(),1);
      await tab.goBack();
    }
    if(hasMorale){
      await calls.click();
      assert.equal(await tab.locator('#calls .policy').count(),4);
      assert.match(await tab.locator('#finding').innerText(),/two missed checks/);
      await tab.goBack();
    }
    if(hasRelease){
      await release.click();
      assert.deepEqual(await tab.locator('.counter b').allTextContents(),['12','23','12','23']);
      await tab.goBack();
    }
    if(hasThrust){
      await thrust.click();
      await tab.locator('#guardRead').waitFor({state:'visible',timeout:5000});
      assert.equal(await tab.locator('#touchA').textContent(),'36');
      assert.equal(await tab.locator('#time').textContent(),'0.000 s');
      await tab.goBack();
    }
    if(hasSteps){
      await footwork.click();
      await tab.locator('#loading').waitFor({state:'hidden',timeout:6500});
      assert.equal(await tab.locator('#clock').textContent(),'1.700 s');
      assert.equal(await tab.locator('#matches tr').count(),4);
      assert.deepEqual(await tab.locator('#matches tr.feature button').allTextContents(),['L 700','R 1,500','L 1,900']);
      await tab.goBack();
    }
    if(hasDress){
      await study.click();
      await tab.locator('#loading').waitFor({state:'hidden',timeout:6500});
      assert.equal(await tab.locator('#clock').textContent(),'0.000 s');
      if(await tab.locator('#wardrobe').isVisible()){
        assert(await tab.locator('#wool').isChecked());
        assert.equal(await tab.locator('#tagE b').textContent(),'Uniform study');
      }else assert(await tab.locator('#flat').isDisabled());
      await tab.goBack();
    }
    if(hasCamera){
      await camera.click();
      await tab.locator('#map [data-station]').first().waitFor({state:'visible',timeout:5000});
      assert.equal(await tab.locator('#methods button').count(),3);
      assert.equal(await tab.locator('#stressMap [data-i]').count(),169);
      await tab.goBack();
    }
    if(hasMotion){
      await motion.click();
      await tab.locator('#motionPanel').waitFor({state:'visible',timeout:5000});
      assert.match(await tab.locator('#motionDistance').innerText(),/30 px down/);
      await tab.goBack();
    }
    if(hasDuties){
      await duties.click();
      await tab.locator('#dutyCards .detected').first().waitFor({state:'visible',timeout:5000});
      assert.equal(await tab.locator('#dutyCards .detected').count(),2);
      assert.match(await tab.locator('#dutyCards').innerText(),/Pass to Third/);
      assert.match(await tab.locator('#cycleQuality').innerText(),/same setting/);
      await tab.goBack();
    }
    if(hasDoctrine&&hasReview){
      await alignment.click();
      assert.deepEqual(await tab.locator('#boards .total b').allTextContents(),['36','36','34','36']);
      await tab.goBack();
    }
    if(json.results.some(t=>t.name==='Saved setup inventory'&&t.status==='PASS')){
      await tab.locator('a[href="replays.html"]').click();
      assert.equal(await tab.locator('h1').innerText(),'Saved battle setups');
      const catalog=JSON.parse(fs.readFileSync(path.join(folder,'replays.json')));
      assert.equal(await tab.locator('details').count(),catalog.groups.reduce((n,g)=>n+g.distinctStartingStates,0));
      assert.equal(await tab.locator('table').count(),2*await tab.locator('details').count());
      for(const link of await tab.locator('a').evaluateAll(nodes=>nodes.map(n=>n.href)))assert(fs.existsSync(fileURLToPath(link)));
      await layouts('replays-preview');
    }
    assert.deepEqual(errors,[]);
    console.log('Report passed seven layout widths, safe text rendering, '+links.length+' local links and expandable results.');
  } finally {await browser.close();}
}
test().catch(e=>{console.error(e.message);process.exitCode=1;});
