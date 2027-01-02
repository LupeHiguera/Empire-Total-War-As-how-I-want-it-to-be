'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {home}=require('./build.cjs');
async function run(){
  const executable=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(executable)?executable:undefined,
    args:['--disable-gpu','--disable-background-networking','--disable-sync','--disable-component-update']});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1260,height:850}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('requestfailed',r=>errors.push(r.url()));
    const $=s=>page.locator(s);
    page.setDefaultTimeout(5000);
    await page.goto(pathToFileURL(path.join(home,'index.html')).href);
    async function frame(n,id){
      assert.equal(+(await $('#seek').inputValue()),n);
      await $('#picture').evaluate(p=>p.decode());
      assert.equal(await $('#picture').evaluate(p=>p.naturalWidth),704);
      assert((await $('#picture').getAttribute('src')).endsWith(id+'-'+String(n).padStart(2,'0')+'.png'));
    }
    await frame(15,'broad');
    assert.equal(await $('#tip').innerText(),'83 cm');
    assert.equal(await $('#foot').innerText(),'39 cm');
    await page.screenshot({path:path.join(home,'desktop.png'),fullPage:true});
    await $('[data-camera=detail]').click();await frame(15,'detail');
    for(const [i,t] of [0,5,10,15,21,26,34].entries()){
      await $('#steps button').nth(i).click();
      await frame(t,'detail');
    }
    await page.keyboard.press('ArrowLeft');await frame(33,'detail');
    await page.keyboard.press('ArrowRight');await frame(34,'detail');
    await $('#rate').selectOption('1');
    await $('#play').click();
    await page.waitForFunction(()=>document.querySelector('#seek').value==='40');
    await frame(40,'detail');
    await $('[data-camera=broad]').click();await frame(40,'broad');
    await $('#play').click();await page.waitForTimeout(200);await $('#play').click();
    const n=+(await $('#seek').inputValue());assert(n>0&&n<40);
    await $('#steps button').nth(3).click();
    for(const width of [940,820,390,340]){
      await page.setViewportSize({width,height:834});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(width===390)await page.screenshot({path:path.join(home,'phone.png'),fullPage:true});
    }
    assert.deepEqual(errors,[]);
    console.log('Offline playback, camera switches, all seven poses, keyboard and responsive widths passed.');
  }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
