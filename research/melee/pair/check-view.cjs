'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {build}=require('./build.cjs');
const {sets}=require('./movement.js');
async function run(){
  const home=build();
  const exe=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(exe)?exe:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update']});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1340,height:916}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(5000);
    const $=q=>page.locator(q);
    await page.goto(pathToFileURL(path.join(home,'index.html')).href);
    await page.waitForTimeout(180);
    assert.deepEqual(errors,[]);
    assert.equal(await $('#distance').innerText(),'In contact');
    for(const mode of sets){
      await $('[data-mode="'+mode.id+'"]').click();
      assert.equal(await $('#heading').textContent(),mode.name);
      const out=mode.id==='parry'?'preview':mode.id;
      await page.screenshot({path:path.join(home,out+'.png'),fullPage:true});
      for(const [i,[t,label]] of mode.cues.entries()){
        await $('[data-step="'+i+'"]').click();
        assert.equal(+(await $('#seek').inputValue()),t);
        assert.equal(await $('#current').textContent(),label);
      }
    }
    await page.keyboard.press('ArrowLeft');assert.equal(+(await $('#seek').inputValue()),4.16);
    await $('[data-step="0"]').click();
    await $('#play').click();await page.waitForTimeout(500);await $('#play').click();
    assert(+(await $('#seek').inputValue())>0);
    for(let i=0;i<4;i++)await $('[data-angle]').nth(i).click();
    const box=await $('#scene').boundingBox();
    await page.mouse.move(box.x+100,box.y+100);await page.mouse.down();
    await page.mouse.move(box.x+165,box.y+130);await page.mouse.up();
    assert.equal(await $('[data-angle][aria-pressed=true]').count(),0);
    await $('#trace').click();assert.equal(await $('#trace').getAttribute('aria-pressed'),'false');
    await $('[data-mode="parry"]').click();await $('[data-angle]').first().click();
    for(const [width,height] of [[390,860],[860,700],[1600,950]]){
      await page.setViewportSize({width,height});await page.waitForTimeout(100);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Width '+width);
      if(width===390)await page.screenshot({path:path.join(home,'phone.png'),fullPage:true});
    }
    assert.deepEqual(errors,[]);
    console.log('Three offline drills, every cue, keyboard, playback, drag, four angles, footwork control and three widths passed.');
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
