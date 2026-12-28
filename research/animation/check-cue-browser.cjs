'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {chromium}=require('playwright');
const folder=path.resolve(__dirname,'../../local/coordination');
async function check(){
  const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(chrome)?chrome:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update']});
  try{
    const page=await browser.newPage({offline:true});
    const data=JSON.parse(fs.readFileSync(path.join(folder,'musket.json')));
    const errors=[];
    page.setDefaultTimeout(4500);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('requestfailed',r=>errors.push(r.url()));
    page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('network');});
    await page.goto(pathToFileURL(path.join(folder,'musket.html')).href);
    assert.deepEqual(errors,[]);
    for(const url of await page.locator('a').evaluateAll(nodes=>nodes.map(a=>a.href))){
      assert(url.startsWith('file:')&&fs.existsSync(fileURLToPath(url)),url);
    }
    const read=id=>page.locator('#'+id).innerText();
    const button=(key,id)=>page.locator('[data-'+key+'="'+id+'"]');
    const choose=slot=>page.locator('#slot').selectOption(String(slot));
    assert.equal(await read('late'),'3');assert.match(await read('current'),/512 ms after/);
    await button('event',4).press('Enter');
    assert.match(await read('current'),/6\.509 s/);
    await button('go','FIRE').click();
    assert.equal(await read('duration'),'1.00 s');assert.equal(await read('late'),'0');
    await button('go','KNEEL_RELOAD').click();assert.equal(await read('duration'),'1.10 s');
    for(const [i,m] of data.focus.entries()){
      await choose(i);
      assert.equal(await page.locator('#markerRows tr').count(),m.details.length);
      assert.equal(await page.locator('#lane .dot').count(),m.details.length);
      assert.equal(await page.locator('#lane .over').count(),m.late.length);
      assert.equal(await page.locator('#empty').isVisible(),m.details.length===0);
    }
    const initial=data.focus.findIndex(r=>r.slots[0]==='COMBAT_READY_TO_RELOAD_1');
    await choose(initial);
    assert.equal(await page.locator('#paired').isVisible(),!!data.pair);
    if(data.pair){
      for(const i of [0,2,1]){
        await button('level',i).click();
        const stat=data.pair.stats[i];
        assert((await read('sensitivity')).includes(stat.trial+' ms in Trial'));
        assert.equal(await page.locator('#contactRows tr').count(),9);
      }
      for(const speed of [4.1,1.8,0]){
        await button('speed',speed).click();
        for(const j of data.pair.jobs){
          await page.locator('#case').selectOption(j.slot);
          assert.equal(await page.locator('#nearRows tr').count(),4);
          const v=j.trial.spacing.find(r=>r.pitch===.85&&r.speed===speed);
          assert((await read('nearRows')).includes(v.musket.min.toFixed(3)));
        }
      }
      await page.locator('#case').selectOption('DEATH_CHARGE_1');
    }
    const widths=[320,360,390,640,790,820,880,1024,1440,2194,3840];
    for(const width of widths){
      await page.setViewportSize({width,height:930});
      if([1440,390].includes(width)&&process.argv.includes('--preview')){
        await page.evaluate(()=>window.scrollTo(0,0));
        await page.screenshot({path:path.join(folder,'musket-'+width+'.png'),fullPage:true});
      }
      await page.evaluate(()=>document.querySelectorAll('details').forEach(d=>{d.open=true;}));
      for(const i of [initial,2,10]){
        await choose(i);
        const overflow=await page.evaluate(()=>{
          const nodes=[document.documentElement,...document.querySelectorAll('table,.panel,.feature,details')];
          return nodes.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>n.id||n.className||n.tagName);
        });
        assert.deepEqual(overflow,[],width+' overflow '+overflow.join(','));
      }
      await page.evaluate(()=>document.querySelectorAll('details').forEach(d=>{d.open=false;}));
      await choose(initial);
    }
    assert.deepEqual(errors,[]);
    console.log('Musket report passed '+widths.length+' viewport widths, all 11 motion choices, marker selection, keyboard and local links'+
      (data.pair?', nine casualty comparisons and six spacing conditions.':'.'));
  } finally {await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
