// Optional local UI checks. No game, server, downloads from the web or audio.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {chromium}=require('playwright');
const {synthetic}=require('../contact/test-film.cjs');
const {build,fixture}=require('./check-alignment.cjs');
const folder=path.resolve(__dirname,'../../local/coordination');
const widths=[320,360,390,480,620,621,720,760,761,960,1080,1081,1200,1241,1440,2194,3840];

// Two small silent fixtures exercise the real JSON export. These are test
// stamps, never field evidence. No source file or recording is retained.
async function exportPair(page){
  const id=key=>page.locator('#'+key);
  await page.goto(pathToFileURL(path.join(__dirname,'../contact/index.html')).href+'#ranks');
  for(const key of ['a','b']){
    await id(key).click();
    const second=key==='b';
    await id('file').setInputFiles({name:key+'.webm',mimeType:'video/webm',buffer:await synthetic(page,'ranks',second)});
    await page.waitForFunction(()=>!document.getElementById('file').disabled,null,{timeout:12000});
    assert.match(await id('status').innerText(),/Local recording/);
    const marks={'In range':0,'Fire order':.2,'First aim':.3,'First flash':second ? .4 : .5,'End cycle':.8};
    if(second)Object.assign(marks,{Halt:.1,'Line formed':.6});
    for(const [label,t] of Object.entries(marks)){
      await id('bar').fill(String(t));
      await page.locator('#marks button').filter({hasText:label}).click();
    }
  }
  const wait=page.waitForEvent('download');await id('export').click();
  const download=await wait;
  const doc=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
  await download.delete();
  assert.equal(doc.mediaPair,'different');
  assert.equal(doc.a.marks['First flash'],500);
  assert.equal(doc.b.marks['Line formed'],600);
  assert.equal(doc.a.result,null);
  return doc;
}

async function run(){
  const built=path.join(folder,'alignment.html');
  assert(fs.readFileSync(built,'utf8')===build().page,'Rebuild with node research/doctrine/check-alignment.cjs');
  const url=pathToFileURL(built).href;
  const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(chrome)?chrome:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio']});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900},offline:true});
    page.setDefaultTimeout(5500);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^https?:/i.test(r.url()))errors.push('Unexpected network request');});
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    const pair=await exportPair(page);
    const id=k=>page.locator('#'+k);
    const read=k=>id(k).innerText();
    const totals=async expected=>assert.deepEqual((await page.locator('.total b').allTextContents()).map(Number),expected);
    const visit=async key=>{
      const button=page.locator('[data-scene="'+key+'"]');
      await button.click();
      await page.waitForFunction(key=>document.querySelector('[data-scene="'+key+'"]').ariaPressed==='true',key);
    };
    const load=async buffer=>{
      await id('notes').setInputFiles({name:'private.json',mimeType:'application/json',buffer});
      await page.waitForFunction(()=>!document.querySelector('#status').textContent.startsWith('Checking'));
    };
    const use=doc=>load(Buffer.from(JSON.stringify(doc)));
    const checks=page.locator('#checks input');
    const confirm=async()=>{
      for(let i=0;i<3;i++){
        assert.equal(await read('result'),'');await checks.nth(i).check();
      }
    };
    const viewport=async width=>{
      await page.setViewportSize({width,height:900});
      const clipped=await page.evaluate(()=>{
        const inside='.board,.selection,.inputs,.track,.scenes,.total,.key,.dial,.files,table,td,th,.segment,.settings,.analysis,fieldset,dl';
        const issues=[...document.querySelectorAll(inside)].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.id||e.className||e.tagName);
        if(document.documentElement.scrollWidth>innerWidth)issues.push('page');
        return issues;
      });
      assert.deepEqual(clipped,[],'Overflow at '+width+' · '+clipped.join(', '));
    };
    await page.goto(url);
    assert.equal(await page.locator('.soldier').count(),144);
    assert.equal(await page.locator('.soldier[tabindex="0"]').count(),4);
    for(const href of await page.locator('a').evaluateAll(nodes=>nodes.map(n=>n.href))){
      assert(href.startsWith('file:')&&fs.existsSync(fileURLToPath(href)));
    }
    await totals([36,36,34,36]);
    assert.match(await read('headline'),/0\.2 s/);
    assert.match(await read('who'),/II · file 6/);
    assert(await id('travel').isDisabled());
    for(const width of widths){
      await viewport(width);
      if([390,1440].includes(width)&&process.argv.includes('--preview')){
        await page.screenshot({path:path.join(folder,'alignment-'+width+'.png'),fullPage:width===390});
      }
    }
    await viewport(1440);
    const chosen=page.locator('.board').nth(2).locator('.soldier').nth(17);
    await chosen.press('ArrowDown');
    assert.match(await read('who'),/III · file 6/);
    assert.equal(await page.locator('.selected').count(),4);
    assert.equal(await page.locator('.soldier:focus').getAttribute('aria-pressed'),'true');
    await page.keyboard.press('ArrowLeft');assert.match(await read('who'),/III · file 5/);
    await id('follow').click();assert.match(await read('who'),/II · file 6/);
    await id('arrival').press('ArrowRight');assert.match(await read('headline'),/0\.3 s/);
    await id('more').click();await totals([36,36,34,34]);
    await page.locator('button.segment').nth(1).click();assert.equal(await read('time'),'2.4 s');
    await id('arrival').press('Home');assert(await id('less').isDisabled());await totals([36,36,36,36]);
    await id('arrival').press('End');assert(await id('more').isDisabled());
    await visit('charge');await totals([36,0,35,35]);
    await id('less').click();await totals([36,35,35,35]);
    assert.match(await read('headline'),/delay/);
    await id('travel').selectOption('1');await totals([0,0,0,0]);
    await id('order').selectOption('hold');assert.match(await read('headline'),/hold/);
    await visit('lane');await totals([24,23,23,23]);
    assert.match(await read('headline'),/3\.2 s/);
    await visit('reload');await totals([27,30,24,24]);
    await id('loading').selectOption('0');await totals([36,33,33,33]);
    await id('rank').selectOption('3');assert.match(await read('who'),/III · file 6/);
    await id('files').selectOption('straight');await totals([12,12,12,12]);
    await id('target').selectOption('turn');assert(await id('travel').isEnabled());
    await visit('surprise');await totals([24,12,23,24]);
    assert(await id('risk').isChecked());
    assert.match(await read('stress'),/C fires 23, D fires 12/);
    assert.match(await read('headline'),/risks a rank/);
    assert.equal(await id('crew').inputValue(),'veteran');
    await id('risk').uncheck();await totals([24,12,23,23]);
    assert.match(await read('stress'),/C fires 23, D fires 23/);
    await id('risk').check();await id('target').selectOption('horse');
    assert(!await id('risk').isChecked());
    await id('crew').selectOption('trained');await id('target').selectOption('foot');
    assert(await id('exposure').isHidden());
    await visit('file');
    await page.locator('summary').click();
    await page.locator('a[href="#recordings"]').click();
    await use(pair);await confirm();
    assert.match(await read('status'),/precedes/);
    assert.match(await read('result'),/difference between openings is unresolved/);
    assert.match(await read('marked'),/−200 ms \(−300 to −100\)/);
    await id('error').selectOption('17');assert.match(await read('result'),/opens earlier/);
    await id('error').selectOption('100');assert.match(await read('status'),/withheld/);
    assert.equal(await read('result'),'');
    await id('error').selectOption('50');
    await checks.first().uncheck();assert.equal(await read('result'),'');
    await checks.first().check();assert.match(await read('result'),/−100 ms/);
    await use(fixture());
    assert.equal(await checks.first().isChecked(),false);
    assert.equal(await read('result'),'');
    await confirm();
    assert.match(await read('marked'),/−250 ms \(−350 to −150\)/);
    for(const width of widths)await viewport(width);
    await viewport(1440);
    await id('error').selectOption('34');assert.match(await read('result'),/opens later/);
    for(const bad of [{...pair,mediaPair:'indistinct'},{...pair,a:{...pair.a,source:'sample'}},null]){
      await use(bad);
      assert.equal(await read('result'),'');assert(await checks.first().isDisabled());
    }
    await load(Buffer.from('bad JSON'));assert.match(await read('status'),/Could not read/);
    await load(Buffer.alloc(0));assert.match(await read('status'),/8 MiB/);
    await use(pair);await confirm();await id('clear').click();
    assert.equal(await read('result'),'');assert(await checks.first().isDisabled());
    assert.equal(await id('notes').inputValue(),'');
    assert(!((await page.locator('body').innerText()).includes('private.json')));
    await page.goto(url+'#charge');await page.reload();await totals([36,0,35,35]);
    assert.equal(await read('result'),'');
    await page.goto(url+'#recordings');await page.reload();
    assert(await id('fieldTitle').evaluate(e=>e.getBoundingClientRect().top<innerHeight));
    assert.deepEqual(errors,[]);
    console.log('Alignment • '+widths.length+' widths, 144 soldier buttons, all five scenes, keyboard and arrival intervals. '+
      'Two silent clips passed through the manual export. Uncertainty, distinct sources, replacement and reset checked.');
  }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
