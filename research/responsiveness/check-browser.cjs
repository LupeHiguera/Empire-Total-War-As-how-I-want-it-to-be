'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL,fileURLToPath}=require('node:url');
const preview=process.argv.includes('--preview');
const output=path.resolve(__dirname,'../../local/coordination');
async function run(){
  const exe=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(exe)?exe:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update']});
  try{
    const page=await browser.newPage({offline:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('requestfailed',r=>errors.push(r.url()));
    page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('external resource');});
    await page.goto(pathToFileURL(path.join(__dirname,'formation.html')).href);
    const read=selector=>page.locator(selector).innerText();
    const choose=n=>page.locator('[data-files="'+n+'"]').click();
    assert.equal(await read('#shape'),'120 + 120 + 60');
    assert.equal(await read('#answer'),'Rank cycle can continue');
    assert.equal(await read('#turnResult'),'Wait for the order');
    assert.equal(await read('#groupResult'),'No blocker in this group');
    assert.equal(await read('#volleyResult'),'Up to 120 candidates');
    assert.match(await read('#volleyDetail'),/7 or 8/);
    await page.locator('#skirmish').check();
    assert.equal(await read('#volleyResult'),'Up to 299 candidates');
    await page.locator('#current').selectOption('3');
    assert.equal(await read('#groupResult'),'Wait for the order');
    await choose(121);
    assert.equal(await read('#answer'),'Rank action ends');
    assert.equal(await read('#shape'),'121 + 121 + 58');
    assert.equal(await page.locator('[data-files="121"]').getAttribute('aria-pressed'),'true');
    await choose(150);
    assert.equal(await read('#answer'),'Fewer than three groups');
    assert.equal(await page.locator('#current').inputValue(),'1');
    assert.equal(await page.locator('#blocked').inputValue(),'0');
    assert.equal(await page.locator('#blocked option[value="3"]').evaluate(option=>option.disabled),true);
    await choose(100);
    assert.equal(await read('#shape'),'100 + 100 + 100');
    await page.locator('#strength').press('End');
    assert.equal(await read('#shape'),'200 + 200 + 200');
    await page.locator('#strength').press('Home');
    assert.equal(await read('#shape'),'60');
    await page.locator('#width').press('Home');
    assert.equal(await read('#shape'),'20 + 20 + 20');
    await page.locator('[data-spacing="0.85"]').click();
    assert.equal(await read('#shape'),'129 + 129 + 42');
    assert.equal(await read('#answer'),'Rank action ends');
    assert.equal(await page.locator('#blocked').inputValue(),'0');
    assert(!await page.locator('#skirmish').isChecked());
    await page.locator('[data-spacing="1.10"]').click();
    assert.equal(await read('#shape'),'100 + 100 + 100');
    assert.equal(await read('#answer'),'Rank cycle can continue');
    await page.locator('#reset').click();
    assert.equal(await read('#shape'),'120 + 120 + 60');
    assert.equal(await page.locator('#blocked').inputValue(),'3');
    assert(!await page.locator('#skirmish').isChecked());
    await page.locator('#width').press('ArrowRight');
    assert.equal(await read('#answer'),'Rank action ends');
    for(const link of await page.locator('a').evaluateAll(nodes=>nodes.map(n=>n.href))){
      assert(fs.existsSync(fileURLToPath(link)),link);
    }
    if(preview)fs.mkdirSync(output,{recursive:true});
    for(const width of [320,390,540,768,850,1024,1440,2194,3840]){
      await page.setViewportSize({width,height:1024});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' overflow');
      assert(await page.locator('canvas').evaluate(canvas=>{
        const ctx=canvas.getContext('2d');
        return canvas.width>=200&&canvas.height>=140&&ctx.getImageData(35,27,1,1).data[3]===255;
      }),width+' missing formation');
      if(preview&&[390,1440].includes(width)){
        await page.evaluate(()=>window.scrollTo(0,0));
        await page.screenshot({path:path.join(output,'formation-'+width+'.png'),fullPage:true});
      }
    }
    assert.deepEqual(errors,[]);
    console.log('Formation study passed • four presets, both spacing trials, keyboard controls, blocking orders, 2.5% gate, flag, reset, local links and nine widths.');
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});
