// Optional offline exercise. An existing Playwright install and Chrome are required.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const R=require('./release.js');
const {makePage}=require('./check-release.cjs');
const directory=path.resolve(__dirname,'../../local/coordination');
const filename=path.join(directory,'release.html');
const text=fs.readFileSync(filename,'utf8');
const data=JSON.parse(text.match(/id="data" type="application\/json">(.+)<\/script>/)[1]);
assert.equal(text===makePage(data),true,'Run check-release.cjs to rebuild the exercise first.');
async function check(){
  const browser=await chromium.launch({
    executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless:true,args:['--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio']
  });
  const errors=[],widths=[320,360,390,480,590,591,650,750,751,768,930,1024,1100,1101,1200,1440,1920,2560,3840];
  try{
    const pg=await browser.newPage({offline:true,viewport:{width:1440,height:960}});
    pg.setDefaultTimeout(5000);
    pg.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url());});
    pg.on('pageerror',e=>errors.push(e.message));
    pg.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
    const url=pathToFileURL(filename).href;
    const counts=async()=>pg.locator('.counter b').evaluateAll(ns=>ns.map(n=>Number(n.textContent)));
    const press=async key=>{
      await pg.locator('button[data-exercise="'+key+'"]').click();
      await pg.waitForSelector('button[data-exercise="'+key+'"][aria-pressed=true]');
    };
    const slide=(id,n)=>pg.locator('#'+id).evaluate((node,value)=>{
      node.value=value;node.dispatchEvent(new Event('input'));
    },n);
    await pg.goto(url);
    assert.deepEqual(await counts(),[12,23,12,23]);
    assert.equal(await pg.locator('.rank i').count(),144);
    assert.equal(await pg.locator('.rank .picked').count(),4);
    assert.equal(await pg.locator('.rank .late').count(),13);
    for(const width of widths){
      await pg.setViewportSize({width,height:1000});
      const clipped=await pg.evaluate(()=>{
        const issues=[];
        if(document.documentElement.scrollWidth>innerWidth)issues.push('page');
        for(const n of document.querySelectorAll('article,button,select,.rank,h3,.heading,.waves,#benchRows,#controls,.sliders label'))
          if(n.scrollWidth-n.clientWidth>1)issues.push(n.tagName+' '+n.className);
        return issues;
      });
      assert.deepEqual(clipped,[],'Overflow at '+width+' '+clipped);
      if(process.argv.includes('--preview')&&[390,1440].includes(width))
        await pg.screenshot({fullPage:true,path:path.join(directory,'release-'+width+'.png')});
    }
    await pg.setViewportSize({width:1350,height:900});
    const shifts=pg.locator('#shifts button');
    assert.equal(await shifts.count(),11);
    assert.match(await pg.textContent('#direct'),/40 plans, loses in 32 and ties in 2,088/);
    assert.deepEqual(await pg.locator('#shifts button b').allTextContents(),
      ['-64','-64','-64','-64','+220','+396','+364','+256','+88','+232','-56']);
    await shifts.first().click();
    assert.equal(await pg.inputValue('#early'),'0');
    assert.deepEqual(await counts(),[12,23,24,24]);
    await shifts.nth(5).click();
    await pg.locator('#early').press('ArrowLeft');
    assert.deepEqual(await counts(),[12,23,24,24]);
    assert.equal(await pg.locator('.rank .late').count(),0);
    await pg.locator('#reset').click();
    assert.deepEqual(await counts(),[12,23,12,23]);
    await pg.locator('#field [data-at="21"][data-early="0"]').click();
    assert.deepEqual(await counts(),[12,23,24,24]);
    await pg.selectOption('#sample','mixed');
    assert.match(await pg.innerText('#matrix'),/673/);
    await press('file');
    assert(await pg.locator('#early').isDisabled());
    await shifts.nth(5).click();
    assert.equal(await pg.inputValue('#early'),'0');
    await pg.selectOption('#sample','mixed');
    assert.match(await pg.textContent('#direct'),/2 plans, loses in 3 and ties in 668/);
    assert.equal(await shifts.nth(5).getAttribute('aria-pressed'),'true');
    assert.deepEqual(await counts(),[36,34,36,36]);
    await slide('tick',32);
    assert.deepEqual(await counts(),[12,23,12,23]);
    assert.equal(await pg.locator('article:last-child .rank .flash').count(),11);
    await pg.click('#next');await pg.click('#next');
    assert.deepEqual(await counts(),[12,23,24,24]);
    assert.equal(await pg.locator('article:last-child .rank .picked.flash').count(),1);
    await slide('tick',40);
    assert.equal(await pg.locator('article:last-child .rank .picked.down').count(),1);
    await pg.click('#back');
    assert.equal(await pg.locator('article:last-child .rank .picked.down').count(),0);
    await pg.click('#end');
    await pg.click('#play');
    await pg.waitForFunction(()=>Number(document.getElementById('tick').value)>=1);
    await pg.click('#play');
    assert.equal(await pg.textContent('#play'),'Play');
    await press('cancel');
    assert.match(await pg.textContent('#explain'),/Permission revoked/);
    assert.deepEqual(await counts(),[12,23,24,23]);
    let checked=0,tiles=0;
    for(const key of R.keys){
      await press(key);
      const scene=data.scenes[key],matrix=R.grid(scene);
      for(let j=0;j<3;j++){
        await pg.selectOption('#reference',String(j));
        const colors=await pg.locator('#field span').evaluateAll(ns=>ns.map(n=>n.classList[0]));
        assert.deepEqual(colors,matrix.flat().map(v=>v[j]<0?'loss':v[j]>0?'gain':'even'));
        tiles+=colors.length;
      }
      for(const at of [0,scene.start,80]){
        await slide('arrival',at);
        for(const e of (scene.impact===null?[0]:[0,5,10])){
          await slide('early',e);
          assert.deepEqual(await counts(),R.read(scene,at,e).panels.map(p=>p.total));
          checked++;
        }
      }
    }
    await pg.goto(url+'#charge');
    await pg.waitForSelector('button[data-exercise=charge][aria-pressed=true]');
    assert.deepEqual(await counts(),[0,35,35,35]);
    await pg.locator('#arrival').press('ArrowLeft');
    assert.deepEqual(await counts(),[35,35,35,35]);
    await pg.goto(url+'#unrecognized');
    await pg.waitForSelector('button[data-exercise=surprise][aria-pressed=true]');
    assert.deepEqual(await counts(),[12,23,12,23]);
    assert.deepEqual(errors,[]);
    console.log('Single release browser • '+widths.length+' widths, 6 exercises, '+checked+
      ' slider settings, '+tiles+' map cells, 11 deadlines, four synchronized lines and playback. Offline.');
  }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
