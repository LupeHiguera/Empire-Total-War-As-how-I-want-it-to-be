'use strict';
// Headless, private file-only verification. Playwright must already be installed.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {hash}=require('./atlas.cjs');
const {out}=require('./build.cjs');
const {audit}=require('../check-faces.cjs');

async function check(){
  const proof=JSON.parse(fs.readFileSync(path.join(out,'plates.json'),'utf8'));
  assert.equal(proof.revision,audit().revision,'Rebuild portraits for the current showcase');
  assert.equal(proof.matched,16);
  const files=Object.keys(proof.sha256);
  assert.equal(files.length,96);
  for(const file of files){
    assert(/^plate-[1-4]-[1-4]-(?:stock|plain|braid)-(?:front|profile)\.webp$/.test(file));
    assert.equal(hash(fs.readFileSync(path.join(out,file))),proof.sha256[file]);
  }
  const exe=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(exe)?exe:undefined,
    args:['--disable-gpu','--disable-background-networking']});
  try{
    const page=await browser.newPage({offline:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('requestfailed',r=>errors.push([r.url(),r.failure()?.errorText]));
    page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())});
    await page.goto(pathToFileURL(path.join(out,'index.html')).href);
    assert.equal(await page.textContent('#revision'),proof.revision);
    const decode=selector=>page.locator(selector).evaluateAll(async imgs=>Promise.all(imgs.map(async img=>{
      await img.decode();
      if(img.naturalWidth!==512||img.naturalHeight!==464)throw Error('Unexpected plate dimensions');
      return img.src.split('/').pop();
    })));
    const press=async key=>{
      await page.keyboard.press(key);
      await decode('.plate img,dialog[open] .zoom img');
    };
    const inspected=[];
    for(const level of [1,2,3,4]){
      await press(String(level));
      for(const style of ['stock','plain','braid']){
        await page.click(style==='braid'?'[data-hat=braid]':'[data-style='+style+']');
        const names=await decode('.plate img');
        assert.equal(names.length,8);
        assert(names.every(s=>s.startsWith('plate-'+level+'-')&&s.includes('-'+style+'-')));
        inspected.push(...names);
      }
    }
    assert.deepEqual(inspected.sort(),files.sort());
    await press('1');await press('u');await press('b');
    for(const [width,height] of [[1250,840],[800,630],[390,844],[320,568]]){
      await page.setViewportSize({width,height});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      const first=page.locator('.plate').first();await first.focus();await press('Enter');
      assert.deepEqual(await decode('.zoom img'),['plate-1-1-stock-front.webp','plate-1-1-braid-front.webp']);
      await press('ArrowLeft');await press('v');await press('z');await press('3');await press('b');
      assert.deepEqual(await decode('.zoom img'),['plate-3-4-stock-profile.webp','plate-3-4-plain-profile.webp']);
      assert(await page.locator('dialog').evaluate(d=>d.open&&d.scrollWidth===d.clientWidth&&d.scrollHeight===d.clientHeight));
      assert.equal(await page.locator('.magnified img').count(),2);
      await page.click('#next');await page.click('[data-view=front]');await press('1');await press('b');
      assert.equal(await page.textContent('#comparison-title'),'Head 01');
      await press('Escape');assert.equal(await page.locator('dialog[open]').count(),0);
      assert(await first.evaluate(el=>document.activeElement===el));
    }
    assert.deepEqual(errors,[]);
    console.log('Offline loupe passed. 96 decoded portraits, 4 viewport sizes, keyboard, zoom and comparison controls.');
  }finally{await browser.close()}
}
if(require.main===module)check().catch(e=>{console.error(e);process.exitCode=1});
module.exports={check};
