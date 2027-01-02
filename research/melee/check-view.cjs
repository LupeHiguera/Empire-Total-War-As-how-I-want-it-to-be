'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const home=path.resolve(__dirname,'../../local/melee');
const file=pathToFileURL(path.join(home,'review.html')).href;
async function check(){
  const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(chrome)?chrome:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update']});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1300,height:850}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(4000);
    await page.goto(file);
    const $=s=>page.locator(s);
    await $('button[data-sample="15"]').waitFor();
    assert.deepEqual(errors,[]);
    assert.match(await $('#clock').textContent(),/0\.75 s/);
    await page.screenshot({path:path.join(home,'point.png'),fullPage:true});
    await $('[data-view="0,0"]').click();
    await $('[data-sample="0"]').click();
    assert.match(await $('#clock').textContent(),/0\.00 s/);
    await page.screenshot({path:path.join(home,'guard.png')});
    await page.keyboard.press('ArrowRight');
    assert.match(await $('#clock').textContent(),/0\.05 s/);
    await $('#play').click();
    await page.waitForTimeout(420);
    await $('#play').click();
    assert(+await $('#frame').inputValue()>1);
    for(const n of [0,1,2,3])await $('[data-view]').nth(n).click();
    await $('#trace').uncheck();
    for(const [width,height] of [[390,780],[950,700],[1600,950]]){
      await page.setViewportSize({width,height});
      await page.waitForTimeout(90);
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      assert(overflow<=1,'Unexpected horizontal scroll at '+width);
      const size=await $('#model').boundingBox();assert(size.width>300&&size.height>200);
    }
    assert.deepEqual(errors,[]);
    console.log('Offline 3D review passed, four views, slider, keyboard, playback and three widths.');
  }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1});
