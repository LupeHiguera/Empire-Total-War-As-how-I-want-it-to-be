'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {fileURLToPath,pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const folder=path.resolve(__dirname,'../../local/coordination');
const sizes=[320,360,390,480,640,768,960,1024,1440,2194,3840];
async function checkPage(name,exercise){
  const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(chrome)?chrome:undefined,
    args:['--disable-background-networking','--disable-component-update','--disable-sync','--mute-audio']});
  try{
    const page=await browser.newPage({offline:true});
    page.setDefaultTimeout(4000);
    const data=JSON.parse(fs.readFileSync(path.join(folder,name+'.json'),'utf8'));
    const errors=[];
    page.on('requestfailed',r=>errors.push(r.url()));
    page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('Nonlocal resource');});
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(path.join(folder,name+'.html')).href);
    assert.deepEqual(errors,[]);
    await exercise(page,data);
    for(const url of await page.locator('a[href]').evaluateAll(els=>els.map(el=>el.href))){
      assert(url.startsWith('file:')&&fs.existsSync(fileURLToPath(url)),url);
    }
    assert(await page.evaluate(()=>[...document.images].every(i=>!i.getAttribute('src')||i.complete&&i.naturalWidth>0)));
    await page.evaluate(()=>{for(const d of document.querySelectorAll('details'))d.open=true;});
    for(const width of sizes){
      await page.setViewportSize({width,height:960});
      const problem=await page.evaluate(()=>[...document.querySelectorAll('main,section,.box,td,th,button,label')]
        .filter(el=>el.scrollWidth-el.clientWidth>2).map(el=>el.tagName+' '+el.id+' '+el.textContent.slice(0,32)));
      assert.deepEqual(problem,[],width+' px overflow '+problem.join(' | '));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if([390,1440].includes(width)&&process.argv.includes('--preview')){
        await page.evaluate(()=>window.scrollTo(0,0));
        await page.screenshot({path:path.join(folder,name+'-'+width+'.png')});
      }
    }
    assert.deepEqual(errors,[]);
    console.log(name+' • '+sizes.length+' viewport widths, all controls, local links and resources checked offline.');
  }finally{await browser.close();}
}
async function company(page,data){
  const get=id=>page.locator('#'+id);
  assert.match(await get('delta').innerText(),/0\.353 → 0\.00013/);
  await get('long').press('Enter');
  assert.match(await get('delta').innerText(),/0\.353 → 0\.00001/);
  assert.match(await get('durationNote').innerText(),/18\.8 s/);
  await get('short').click();
  assert.equal(await page.locator('#traces svg').count(),2);
  assert.equal(await page.locator('#catalogues tr').count(),3);
  assert.equal(await page.locator('#missing li').count(),4);
  assert.equal(await get('party').isVisible(),!!data.command);
  if(data.command){
    assert.equal(await page.locator('#cards button').count(),12);
    for(const period of ['late','early']){
      await get('era').selectOption(period);
      for(const card of data.command.cards){
        const btn=page.locator('#cards button[value="'+card.early+'"]');
        await btn.click();
        assert((await get('cardName').innerText()).startsWith(String(card[period])));
        assert.equal(await page.locator('#cards [aria-pressed=true]').count(),1);
        assert.equal(await page.locator('.actor').count(),3);
        assert.equal(await page.locator('.actor a').count(),card.inputs.reduce((s,k)=>s+data.command.candidates[k].length,0));
      }
      const help=page.locator('details:has(#issue)');
      await help.locator('summary').click();
      for(const key of ['leader','music','banner','wall','line','both']){
        await get('issue').selectOption(key);
        const s=await get('suggest').innerText();
        if(key==='line')assert.match(s,/MatchedShort/);
        else assert(s.includes(period==='late'?'652':'692'));
      }
      await help.locator('summary').click();
    }
    await page.locator('#cards button[value="698"]').click();
    await page.locator('.actor a').nth(1).click();
    assert.equal(await get('role').inputValue(),'personality_drummer');
  }
  for(const r of data.roles){
    await get('role').selectOption(r.name);
    assert.equal(await page.locator('#roleTable tr').count(),7);
    assert((await get('roleNote').innerText()).includes(String(r.layouts)+' distinct'));
  }
  await get('role').selectOption('personality_officer');
  await page.evaluate(()=>location.hash='');
}
module.exports={checkPage};
if(require.main===module)checkPage('company',company).catch(e=>{console.error(e);process.exitCode=1;});
