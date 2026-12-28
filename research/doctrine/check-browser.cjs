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
    await preset('trade');await count(14,15);
    assert.equal(await page.textContent('#clock'),'4.7 s');
    assert.match(await page.textContent('#selected'),/Rank II, file 5/);
    assert.match(await page.textContent('#detail'),/Missed 4.4 s/);
    await page.locator('#field1 button.man').nth(16).click();
    assert.match(await page.textContent('#detail'),/Shot at 4.7 s/);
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
    const widths=[320,375,390,768,960,1011,1180,1340,1440,2194,3840];
    for(const width of widths){
      await page.setViewportSize({width,height:1050});
      const actual=await page.evaluate(()=>document.documentElement.scrollWidth);
      assert.equal(actual,width);
      if(process.argv.includes('--preview')&&[390,1440].includes(width)){
        fs.mkdirSync(out,{recursive:true});
        await page.evaluate(()=>window.scrollTo(0,0));
        await page.screenshot({path:path.join(out,'doctrine-'+width+'.png')});
      }
    }
    console.log('Interaction, keyboard, presets, lane choice, manual orders, timing, playback and '+widths.length+' responsive widths passed.');
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
}
test().catch(error=>{console.error(error);process.exitCode=1;});
