// Optional local UI checks. Uses an existing Playwright installation and browser.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

async function test(){
  const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({
    headless:true,executablePath:fs.existsSync(chrome)?chrome:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio']
  });
  try{
    const url=pathToFileURL(path.join(__dirname,'index.html')).href;
    const page=await browser.newPage({offline:true,viewport:{width:1340,height:960}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    page.setDefaultTimeout(4000);
    await page.route('**/*',route=>route.request().url()===url?route.continue():route.abort());
    await page.goto(url);
    const count=async(a,b)=>{assert.equal(await page.textContent('#count0'),String(a));assert.equal(await page.textContent('#count1'),String(b));};
    const preset=s=>page.click('[data-case="'+s+'"]');
    const range=(k,n)=>page.locator('#'+k).evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input',{bubbles:true}))},n);
    await count(31,0);
    assert.equal(await page.locator('.man').count(),72);
    await page.click('#field0 button.man');
    await page.keyboard.press('ArrowDown');
    assert.match(await page.textContent('#selected'),/Rank II, file 1/);
    await preset('exchange');
    await count(32,35);
    assert.equal(await page.isVisible('#margin'),false);
    assert.equal(await page.isEnabled('#travel'),false);
    await preset('switch');
    await count(36,12);
    assert.match(await page.textContent('#phase0'),/Volley/);
    await range('travel',1);await count(24,12);
    await range('travel',2);
    await page.locator('#events0 button').nth(2).click();
    assert.equal(await page.textContent('#clock'),'3.0 s');
    assert.match(await page.textContent('#why0'),/reserved for melee/);
    await preset('lanes');await count(36,12);
    await page.uncheck('#kneel');await count(12,12);
    await page.check('#stagger');await count(36,12);
    await preset('blocked');await count(24,12);
    assert.equal(await page.inputValue('#compare'),'clock');
    assert.match(await page.textContent('#summary'),/standing volley/);
    assert.equal(await page.textContent('#clock'),'3.2 s');
    assert.match(await page.textContent('#selected'),/Rank II/);
    assert.equal(await page.locator('#field0 .kneeling').count(),12);
    assert.equal(await page.locator('#field1 .kneeling').count(),0);
    await page.click('#field0 button.man');
    assert.match(await page.textContent('#detail'),/Kneels at 1.7 s/);
    await range('seek',0);
    assert.match(await page.textContent('#why0'),/time to kneel/);
    await range('travel',3);await count(12,12);
    await range('travel',6);await count(36,36);
    await range('travel',4);await count(24,12);
    await page.uncheck('#kneel');await count(12,12);
    await page.check('#kneel');await count(24,12);
    await page.click('label:has(input[value="volley"])');await count(12,12);
    assert.match(await page.textContent('#summary'),/manual order/);
    await page.click('label:has(input[value="rank"])');await count(24,24);
    await page.click('label:has(input[value="hold"])');await count(0,0);
    await preset('trade');await count(15,14);
    assert.equal(await page.inputValue('#compare'),'lanes');
    assert.equal(await page.textContent('#clock'),'4.6 s');
    assert.match(await page.textContent('#selected'),/Rank II, file 5/);
    assert.match(await page.textContent('#detail'),/Shot at 4.6 s/);
    await page.locator('#field1 button.man').nth(16).click();
    assert.match(await page.textContent('#detail'),/Missed 4.4 s/);
    await page.click('#events0 .steady');
    assert.equal(await page.textContent('#clock'),'4.4 s');
    assert.match(await page.textContent('#why0'),/Release by 4.8 s/);
    await page.click('#forward');
    assert.match(await page.textContent('#phase0'),/Finish aiming/);
    await page.click('#forward');
    assert.match(await page.textContent('#why0'),/Waited 0.2 s/);
    await page.click('#back');assert.equal(await page.textContent('#clock'),'4.5 s');
    await preset('rally');await count(10,6);
    assert.match(await page.textContent('#detail'),/Call arrives at 5.7 s.*Shot at 7.1 s/);
    assert.match(await page.textContent('#firstOnly'),/First shots match by rank/);
    const again=page.locator('#shots .later');
    assert.equal(await again.count(),1);
    assert.equal(await again.textContent(),'7.1 s · 4');
    await page.locator('#shots button').first().click();
    assert.equal(await page.textContent('#clock'),'3.0 s');
    await again.click();
    assert.equal(await page.textContent('#clock'),'7.1 s');
    await page.click('#events0 .call');
    assert.equal(await page.textContent('#clock'),'4.1 s');
    assert.match(await page.textContent('#why0'),/Call sent to 8/);
    await range('seek',59);
    assert.equal(await page.locator('#field0 .invited').count(),4);
    await page.click('#events0 .joined');
    assert.match(await page.textContent('#why0'),/2 in the main group and 4 from earlier ranks/);
    assert.equal(await page.locator('#field0 .flash').count(),6);
    await page.click('label:has(input[value="rank"])');
    assert.equal(await page.textContent('#count0'),await page.textContent('#count1'));
    assert.equal(await page.locator('#events0 .call').count(),0);
    await preset('early');await count(27,28);
    assert.match(await page.textContent('#firstOnly'),/different opening time/);
    assert.equal(await page.inputValue('#morale'),'59');
    assert.match(await page.textContent('#detail'),/Missed 5.6 s/);
    await preset('reserve');await count(31,29);
    assert.equal(await page.inputValue('#error'),'6');
    assert.equal(await page.inputValue('#allowance'),'5');
    assert.equal(await page.isChecked('#guard'),true);
    assert.match(await page.textContent('#score'),/Before 6.8 s.*10 of 31.*29 of 29/);
    assert.match(await page.textContent('#reserveStatus'),/First deficit.*0.6 s/);
    await page.click('#deadline');
    await page.focus('#allowance');await page.keyboard.press('ArrowRight');
    await count(30,29);
    assert.equal(await page.textContent('#clock'),'6.8 s');
    assert.equal(await page.inputValue('#error'),'6');
    assert.equal(await page.getAttribute('#allowance','aria-valuetext'),'0.6 s');
    assert.match(await page.textContent('#score'),/Before 6.8 s.*30 of 30.*29 of 29/);
    await range('allowance',10);await count(30,29);
    assert.match(await page.textContent('#reserveStatus'),/No deficit/);
    await range('error',8);await count(30,29);
    assert.match(await page.textContent('#score'),/10 of 30.*10 of 29/);
    await page.uncheck('#guard');await count(31,29);
    assert.equal(await page.isEnabled('#allowance'),false);
    await preset('pressure');await count(19,18);
    assert.equal(await page.inputValue('#allowance'),'5');
    assert.equal(await page.isEnabled('#allowance'),false);
    assert.match(await page.textContent('#score'),/Before 5.0 s.*10 of 19.*18 of 18/);
    await page.click('#deadline');
    assert.equal(await page.textContent('#clock'),'5.0 s');
    await page.check('#guard');await count(18,18);
    assert.match(await page.textContent('#score'),/Before 5.0 s.*18 of 18.*18 of 18/);
    assert.equal(await page.textContent('#clock'),'5.0 s');
    assert.equal(await page.locator('#events0 .steady').count(),0);
    await page.uncheck('#guard');
    await count(19,18);
    await range('error',3);
    assert.match(await page.textContent('#score'),/Before 5.1 s.*19 of 19/);
    await count(19,18);
    await range('draw',42);
    assert.equal(await page.textContent('output[for=draw]'),'Draw 42');
    await range('draw',0);await count(19,18);
    await page.click('#review summary');
    const rows=page.locator('#cases tr');
    assert.equal(await rows.count(),18);
    assert.equal(await page.locator('#cases .loss').count(),3);
    await page.click('a[href="#case-1255"]');
    await page.waitForFunction(()=>document.querySelector('#case-title').textContent.includes('1255'));
    await count(10,6);
    await page.selectOption('#compare','clock');
    await count(10,8);
    await page.click('a[href="#case-1255"]');
    await count(10,6);
    await page.selectOption('#series','draw');
    assert.equal(await rows.count(),9);
    assert.equal(await page.locator('#cases .loss').count(),6);
    await page.click('a[href="#draw-51"]');
    await page.waitForFunction(()=>document.querySelector('#case-title').textContent.includes('Shuffled'));
    assert.equal(await page.inputValue('#draw'),'5');
    await count(16,16);
    await page.selectOption('#compare','clock');await count(16,17);
    await range('travel',4);
    assert.equal(await page.textContent('#case-title'),'');
    // Every counterexample must reconstruct the same counts through
    // actual controls, including exact morale values and shuffled lineups.
    for(const key of ['case','draw']){
      await page.selectOption('#series',key);
      const entries=await rows.evaluateAll(list=>list.map(tr=>[tr.querySelector('a').hash,
        ...Array.from(tr.cells).slice(1).map(c=>Number(c.textContent))]));
      for(const [hash,clock,lanes,now] of entries){
        await page.goto(url+hash);
        await page.waitForFunction(([k,n])=>document.querySelector('#case-title').textContent.startsWith(
          (k==='case'?'Original':'Shuffled')+' · Case '+n),hash.slice(1).split('-'));
        await count(now,lanes);
        await page.selectOption('#compare','clock');
        await count(now,clock);
      }
    }
    await page.click('#review summary');
    await preset('shaken');await count(26,0);
    await page.check('#retreat');await count(0,0);
    assert.match(await page.textContent('#phase0'),/Withdrawal/);
    await page.click('label:has(input[value="rank"])');
    await count(9,0);
    await preset('charge');
    await page.click('details:last-of-type summary');
    await page.uncheck('#volley');await count(21,0);
    await page.uncheck('#rank');await count(0,0);
    await page.check('#volley');await count(31,0);
    await page.selectOption('#target','foot');
    await page.click('label:has(input[value="hold"])');
    await count(0,0);
    await preset('charge');
    await range('seek',40);
    assert.equal(await page.textContent('#phase0'),'Melee');
    await page.click('#play');
    await page.waitForFunction(()=>Number(document.querySelector('#seek').value)>=2);await page.click('#play');
    assert.equal(await page.textContent('#play'),'Play');
    await page.goto(url+'#blocked');
    await page.waitForFunction(()=>document.querySelector('#count0').textContent==='24');
    await count(24,12);
    const out=path.resolve(__dirname,'../../local/coordination');
    const widths=[320,360,375,390,480,600,760,761,768,960,1010,1011,1180,1340,1440,2194,3840];
    for(const key of ['blocked','rally','pressure','reserve']){
      await preset(key);
      assert(page.url().endsWith('#'+key));
      const muted=await page.evaluate(()=>[...document.querySelectorAll('.events button')].some(
        el=>getComputedStyle(el).color!==getComputedStyle(document.body).color));
      assert(!muted,'Every event must keep the dark text colour.');
      if(key==='rally'){
        await page.click('#review summary');
        await page.selectOption('#series','case');
      }
      if(key==='pressure')await page.selectOption('#series','draw');
      for(const width of widths){
        await page.setViewportSize({width,height:1050});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
        const clipped=await page.evaluate(()=>Array.from(document.querySelectorAll(
          '.panel,.man,.event-row,#margin,.cases,#bursts,th,td,.focus,.line,.aside,.timeline')).filter(
          el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>el.tagName+'.'+el.className));
        assert.deepEqual(clipped,[],key+' layout at '+width+' px');
        if(process.argv.includes('--preview')&&[390,1440].includes(width)){
          fs.mkdirSync(out,{recursive:true});
          await page.evaluate(()=>window.scrollTo(0,0));
          const prefix=key==='blocked'?'doctrine':'doctrine-'+key;
          await page.screenshot({path:path.join(out,prefix+'-'+width+'.png'),fullPage:key!=='blocked'});
        }
      }
    }
    console.log('Interaction, keyboard, presets, final signals, manual orders, early contact, planning allowances, case links, playback and '+widths.length+' responsive widths passed.');
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
}
test().catch(error=>{console.error(error);process.exitCode=1;});
