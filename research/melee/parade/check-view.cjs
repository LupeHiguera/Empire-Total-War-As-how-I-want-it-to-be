'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {home}=require('./build.cjs');
async function check(){
  const exe=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(exe)?exe:undefined,
    args:['--disable-gpu','--disable-background-networking','--disable-sync','--disable-component-update']});
  try{
    const errors=[];
    const page=await browser.newPage({offline:true,viewport:{width:1260,height:870}});
    page.on('pageerror',e=>errors.push(e.message));page.on('requestfailed',r=>errors.push(r.url()));
    const $=s=>page.locator(s);page.setDefaultTimeout(5000);
    await page.goto(pathToFileURL(path.join(home,'index.html')).href);
    async function frame(n,src){
      assert.equal(+(await $('#seek').inputValue()),n);
      assert.equal(await $('#picture').getAttribute('src'),src+'.webp');
      await $('#picture').evaluate(img=>img.decode());
      assert.equal(await $('#picture').evaluate(img=>img.naturalWidth),720);
    }
    await frame(91,'ripple-091');
    assert.equal(await $('.hot').count(),2);
    await page.screenshot({path:path.join(home,'desktop.png'),fullPage:true});
    for(const [id,end] of [['direct',106],['wait',150],['ripple',118],['band',106]]){
      await $('[data-id='+id+']').click();
      assert.equal(+(await $('#seek').getAttribute('max')),end);
      await frame(0,id==='band'?'band-000':'line-000');
      const buttons=$('#beats button');
      for(let i=0;i<await buttons.count();i++){
        await buttons.nth(i).click();
        const t=+(await $('#seek').inputValue());
        assert.equal((await buttons.nth(i).locator('time').innerText()),(t/20).toFixed(2)+' s');
        assert.equal(await buttons.nth(i).getAttribute('aria-current'),'true');
        await $('#picture').evaluate(img=>img.decode());
      }
      if(id==='direct'||id==='wait'){
        await buttons.filter({hasText:'Recoil'}).click();
        await frame(id==='direct'?86:130,'line-130');assert.equal(await $('.hot').count(),4);
      }
      if(id==='band'){
        await buttons.filter({hasText:'Playing'}).click();await frame(55,'band-055');
        assert.equal(await $('.hot').count(),2);
        await page.screenshot({path:path.join(home,'music-room.png'),fullPage:true});
      }
    }
    await page.keyboard.press('ArrowLeft');await frame(54,'band-054');
    await page.keyboard.press('ArrowRight');await frame(55,'band-055');
    await $('#speed').selectOption('1');
    await $('#play').click();await page.waitForTimeout(240);await $('#play').click();
    assert(+(await $('#seek').inputValue())>55);
    await $('[data-id=wait]').click();
    await $('#beats button').filter({hasText:'Shoulder idle'}).click();
    assert.equal(await $('.crew b').first().textContent(),'Waiting');
    for(const width of [1040,860,390,340]){
      await page.setViewportSize({width,height:820});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(width===390)await page.screenshot({path:path.join(home,'phone.png'),fullPage:true});
    }
    await page.goto(pathToFileURL(path.join(home,'preview.webp')).href);
    await $('img').evaluate(img=>img.decode());
    const first=await page.screenshot({animations:'allow'});
    await page.waitForTimeout(350);
    assert(!first.equals(await page.screenshot({animations:'allow'})),'Preview did not advance');
    assert.deepEqual(errors,[]);
    console.log('Verified silent player in four modes, controls, all cues and responsive widths.');
  }finally{await browser.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1});
