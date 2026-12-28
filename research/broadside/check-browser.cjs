'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL,fileURLToPath}=require('node:url');
const output=path.resolve(__dirname,'../../local/coordination');
const preview=process.argv.includes('--preview');
async function check(){
  const exe=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(exe)?exe:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update']});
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
      await page.locator('#reset').click();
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
    await page.locator('#reset').click();
    await page.evaluate(()=>window.scrollTo(0,0));
    const widths=[320,360,390,768,960,1050,1280,1440,2194,3840];
    for(const width of widths){
      await page.setViewportSize({width,height:930});
      if(preview&&[1440,390].includes(width)){
        await page.screenshot({path:path.join(output,'broadside-'+width+'.png'),fullPage:true});
      }
      for(const ship of [custom?'gnw_nordstjernan':'3rd_rate','1st_rate_russian','carronade_frigate']){
        await select(ship);
        const overflow=await page.evaluate(()=>{
          document.querySelectorAll('details').forEach(d=>{d.open=true;});
          const parts=Array.from(document.querySelectorAll('.plate,.paper,.counter,.controls,table,details'));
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
    console.log('Broadside report passed '+widths.length+' widths, '+count+' records, local links, keyboard and ammunition boundaries'+
      (custom?', alternative fittings and both hull sides.':'.'));
  } finally {await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
