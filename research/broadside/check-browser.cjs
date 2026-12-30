'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL,fileURLToPath}=require('node:url');
const output=path.resolve(__dirname,'../../local/coordination');
const preview=process.argv.includes('--preview');
async function check(){
  const exe=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(exe)?exe:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio']});
  try{
    const page=await browser.newPage({offline:true});
    const errors=[];
    page.setDefaultTimeout(4500);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('requestfailed',r=>errors.push(r.url()));
    page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('external request');});
    await page.goto(pathToFileURL(path.join(output,'broadside.html')).href);
    assert.deepEqual(errors,[]);
    const read=id=>page.locator('#'+id).innerText();
    const choose=(name,value)=>page.locator('[data-'+name+'="'+value+'"]').click();
    assert.equal(await page.locator('h1').innerText(),'Which guns are in range?');
    const count=await page.locator('#ship option').count();
    assert([121,122].includes(count));
    const custom=count===122;
    for(const url of await page.locator('a').evaluateAll(nodes=>nodes.map(a=>a.href))){
      assert(url.startsWith('file:')&&fs.existsSync(fileURLToPath(url)),url);
    }
    const result=async n=>assert.equal(await page.locator('#face g[data-state="inside"]').count(),n);
    const id=k=>page.locator('#'+k);
    const hasRefit=await id('refitSource').evaluate(el=>!!JSON.parse(el.textContent));
    assert.equal(await id('layers').isVisible(),hasRefit);
    assert.equal(await id('metal').isVisible(),hasRefit);
    assert.equal(await id('portLink').isVisible(),custom);
    assert(await id('source').evaluate(el=>['refit','height'].every(k=>!(k in JSON.parse(el.textContent)))));
    const totals=()=>page.locator('#modelRows td:nth-child(2)').allTextContents();
    const battery=()=>page.locator('#modelRows td:last-child').allTextContents();
    const click=k=>id(k).click();
    const dropped=async()=>{
      const event=page.waitForEvent('download');
      await click('savePlan');
      const file=await event;
      const raw=fs.readFileSync(await file.path(),'utf8');
      assert(!/data:|blob:|file:|https?:|[a-z]:\\|\.pack|\.dds|\.png|\.mp4|\.webm|"x":|"z":/i.test(raw));
      const info=JSON.parse(raw);
      assert.equal(info.version,1);assert.match(info.purpose,/Offline predictions only/);
      assert.equal(info.counts.length,4);
      assert.equal(info.stations.length,await page.locator('#spread g').count());
      return info;
    };
    await page.locator('a[href="#sea-plan"]').click();
    assert(page.url().endsWith('#sea-plan'));
    assert.match(await read('common'),/164–168/);assert.match(await read('fleetBand'),/1 of 46/);
    const review=page.locator('#deckGuide a');
    assert.equal(await review.getAttribute('href'),'../../research/contact/index.html#decks');
    const [second]=await Promise.all([page.waitForEvent('popup'),review.click()]);
    await second.waitForLoadState('load');
    assert.equal(await second.locator('#mode').inputValue(),'decks');
    assert(await second.locator('#scan').isDisabled());
    await second.locator('#b').click();assert.equal(await second.locator('#mode').inputValue(),'decks');
    assert.equal(await second.locator('#events button').count(),0);
    assert.equal(await second.evaluate(()=>window.opener===null),true);await second.close();
    const initial=await dropped();
    assert.deepEqual(initial.settings,{distance:160,error:1,radius:6,bearing:2});
    assert.equal(initial.watchDeck,custom?2:1);
    const isNord=initial.sourceHull?.startsWith('0e64e7714e2a');
    if(isNord){
      assert.deepEqual(await totals(),['21','21','21','21–31']);
      assert.deepEqual(await battery(),['0','0','0','0–10']);
      assert.equal(await page.locator('#spread [data-state="varies"]').count(),11);
      assert.match(await read('sighting'),/only Gun → edge/);
      assert.match(await read('testGoal'),/162–169.*21.*35/);
      assert.deepEqual(initial.swedishPair.split,{from:162,to:169,distance:165,control:21,trial:35});
      await id('watch').selectOption('1');assert.deepEqual(await battery(),Array(4).fill('8'));
      assert.equal(await page.locator('#spread [data-deck="1"]').count(),1);
      await id('watch').selectOption('2');
      await click('through');assert.deepEqual(await totals(),Array(4).fill('35'));
      await click('contrast');assert.deepEqual(await battery(),['0','9–14','14','14']);
      await click('out');assert.deepEqual(await totals(),Array(4).fill('0'));
      await click('split');assert.deepEqual(await battery(),Array(4).fill('0'));
      assert.equal(await id('distance').inputValue(),'165');assert.equal(await read('trialOut'),'165 units');
      await choose('fit','range');assert.deepEqual(await battery(),Array(4).fill('14'));
      assert.equal(await id('watch').inputValue(),'2');
      assert.equal((await dropped()).fit,'range');
      await choose('fit','stock');
    }
    if(!custom)assert.deepEqual(await totals(),['30','30','30','30–33']);
    await click('restorePlan');
    await id('trialDistance').press('ArrowRight');
    assert.equal(await id('distance').inputValue(),'161');
    await id('distance').press('ArrowLeft');assert.equal(await id('trialDistance').inputValue(),'160');
    await click('square');assert.equal(await read('offBeamOut'),'±0°');
    assert.match(await read('common'),/157–170/);
    assert.deepEqual(await totals(),Array(4).fill(custom?'21':'30'));
    for(const slider of ['offBeam','radius','uncertainty'])await id(slider).press('End');
    assert.match(await read('common'),/No shared/);
    assert(await id('split').isDisabled());assert(await id('contrast').isDisabled());
    await click('restorePlan');
    assert.deepEqual((await dropped()).settings,initial.settings);
    const checkHull=async()=>{
      const {angles,stations}=await page.evaluate(()=>JSON.parse(document.getElementById('source').textContent).ship.geometry);
      const idx=angles.indexOf(2)*angles.length+angles.indexOf(0);
      for(const side of [1,-1]){
        await choose('side',side);
        const hits=stations.filter(s=>s[side===1?'plus':'minus'][idx]!=='0');
        assert.equal(await read('sizes'),(stations.length-hits.length)+' / 35 clear');
        if(hits.length===1)assert((await read('marker')).includes('mount '+(side===1?hits[0].id:hits[0].mirror)+'.'));
      }
      await page.locator('#level').click();
      assert.equal(await read('sizes'),'35 / 35 clear');
      await page.locator('#heel').press('ArrowRight');
      assert.equal(await read('heelOut'),'+2°');
      await page.locator('#bearing').press('End');
      assert.equal(await read('bearingOut'),'+16°');
      if(hasRefit){
        await click('portLink');assert(page.url().endsWith('#hull'));
        for(const side of [1,-1]){
          await choose('side',side);await click('twoDip');
          assert.equal(await read('sizes'),'34 / 35 clear');
          assert.equal(await read('refitCount'),'35 / 35');
          assert.equal(await read('fittingsCount'),'35 / 35');
          await click('sixDip');
          assert.equal(await read('heelOut'),'+6°');assert.equal(await read('bearingOut'),'+8°');
          const gun=side===1?57:70;
          assert((await read('marker')).includes('mount '+gun+'.'));
          assert.equal(await read('baseCount'),'34 / 35');assert.equal(await read('refitCount'),'34 / 35');
          assert.equal(await read('fittingsCount'),'35 / 35');
          assert.equal(await read('gapBefore'),(side===1?'−0.0165':'−0.0143')+' gap');
          assert.equal(await read('gapAfter'),(side===1?'+0.0084':'+0.0106')+' gap');
          for(const id of ['pinBefore','pinAfter']){
            const svg=page.locator('#'+id);
            assert((await svg.getAttribute('aria-label')).includes('Mount '+gun));
            assert.equal(await svg.locator('circle').count(),2);
            assert(!/NaN|Infinity|undefined/.test(await svg.innerHTML()));
          }
          await choose('hull','fittings');
          assert.equal(await read('sizes'),'35 / 35 clear');
          assert.match(await read('marker'),/^All sampled/);
          await click('wideDip');assert.equal(await read('sizes'),'0 / 35 clear');
          for(const key of ['Home','End']){
            await id('heel').press(key);await id('bearing').press(key);
            for(const name of ['pinBefore','pinAfter']){
              const frame=await id(name).evaluate(el=>{
                const box=el.querySelector('path[fill="#253f50"]').getBBox();
                const circle=el.querySelector('circle').getBBox();
                return [box,circle].every(b=>b.x>0&&b.x+b.width<360&&b.y>0&&b.y+b.height<185);
              });
              assert(frame,'Pin and barrel must share the frame');
            }
          }
          await id('level').press('Enter');assert.equal(await read('sizes'),'35 / 35 clear');
        }
        await page.locator('#metalAudit summary').click();
        assert.match(await read('extraMargin'),/12 outer contacts clear and 8 centre/);
        assert.deepEqual(await page.locator('#studyData tbody td:nth-child(3)').allTextContents(),[
          '4,378 / 4,410','4,404 / 4,410','4,410 / 4,410']);
        await page.locator('#metalAudit summary').click();
      }
      await page.locator('#reset').click();
      if(hasRefit)assert.equal(await page.locator('[data-hull="base"]').getAttribute('aria-pressed'),'true');
    };
    if(custom){
      await result(21);assert.equal(await page.locator('#face g[data-state="beyond"]').count(),14);
      await choose('range','150');await result(35);
      await page.locator('#distance').press('ArrowRight');await result(21);
      await choose('ammo','improved');await result(35);
      await choose('ammo','rifled');await result(22);
      assert.equal(await page.locator('#face g[data-state="unknown"]').count(),13);
      await choose('ammo','grape');await choose('fit','range');await result(35);
      await choose('fit','mass');await result(35);assert.match(await read('mass'),/510 lb/);
      if(await page.locator('[data-fit="baltic"]').isVisible()){
        await choose('fit','baltic');await result(35);assert.match(await read('mass'),/504 lb/);
        assert(await page.locator('#hull').isHidden());
      assert(await id('portLink').isHidden());
      }
      await choose('fit','stock');await checkHull();
      await page.locator('a[href="#trials"]').click();
      assert(await page.locator('#trials ol').isVisible());
      await page.locator('#trials summary').click();
    }
    const select=key=>page.locator('#ship').selectOption(key);
    await select('episodic_2_brig');
    await choose('ammo','grape');await choose('range','160');await result(0);
    assert(await page.locator('#hull').isHidden());
    await choose('range','150');
    assert((await page.locator('#face g[data-state="inside"]').count())>0);
    await choose('ammo','chain');await choose('range','500');await result(0);
    await select('carronade_frigate');await choose('ammo','rifled');await result(0);
    assert.match(await read('breakdown'),/unclear|missing/);
    assert(await id('watch').isHidden());assert(await id('through').isDisabled());
    assert.equal((await dropped()).targets,null);assert.deepEqual(await totals(),Array(4).fill('—'));
    await page.locator('#reset').click();
    await page.evaluate(()=>window.scrollTo(0,0));
    const widths=[320,360,390,768,960,1050,1280,1440,2194,3840];
    for(const width of widths){
      await page.setViewportSize({width,height:930});
      if(preview&&[1440,390].includes(width)){
        await page.screenshot({path:path.join(output,'broadside-'+width+'.png'),fullPage:true});
        await id('sea-plan').screenshot({path:path.join(output,'sea-plan-'+width+'.png')});
        if(hasRefit){
          await click('sixDip');await choose('hull','fittings');
          await id('hull').screenshot({path:path.join(output,'refit-'+width+'.png')});
          await click('twoDip');
        }
        await page.evaluate(()=>scrollTo(0,0));
      }
      for(const ship of [custom?'gnw_nordstjernan':'3rd_rate','1st_rate_russian','carronade_frigate']){
        await select(ship);
        const overflow=await page.evaluate(()=>{
          document.querySelectorAll('details').forEach(d=>{d.open=true;});
          const parts=Array.from(document.querySelectorAll('.plate,.paper,.counter,.controls,table,details,#sea-plan button,#sea-plan td,#hull button,#metal figcaption,#metal td'));
          return [document.documentElement,...parts].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+1)
            .map(el=>el.className||el.tagName);
        });
        assert.deepEqual(overflow,[],width+' overflow on '+ship+' '+overflow.join(','));
      }
      await page.evaluate(()=>document.querySelectorAll('details').forEach(d=>{d.open=false;}));
      await select(custom?'gnw_nordstjernan':'3rd_rate');
      await page.evaluate(()=>window.scrollTo(0,0));
    }
    assert.deepEqual(errors,[]);
    await require('./check-height-browser.cjs')(page,output,preview,custom,hasRefit);
    assert.deepEqual(errors,[]);
    console.log('Broadside report passed '+widths.length+' widths, '+count+' records, plan export, deck handoff, keyboard and ammunition boundaries'+
      (custom?', alternative fittings and both hull sides':'')+(hasRefit?', paired hinge views and wider-angle warnings.':'.'));
  } finally {await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
