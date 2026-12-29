'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {chromium}=require('playwright'),{page}=require('./report.cjs');
const folder=path.resolve(__dirname,'../../local/coordination');
const widths=[320,360,390,480,550,768,816,960,1000,1024,1200,1280,1366,1440,1920,2194,3840];
async function main(){
  const file=path.join(folder,'paired.html'),url=pathToFileURL(file).href;
  const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(chrome)?chrome:undefined,
    args:['--disable-background-networking','--disable-component-update','--disable-sync','--mute-audio']});
  try{
    const t=await browser.newPage({offline:true});
    t.setDefaultTimeout(4000);
    const errors=[];
    t.on('request',r=>{if(r.url()!==url&&!r.url().startsWith('blob:'))errors.push('Unexpected network request');});
    t.on('pageerror',e=>errors.push(e.message));
    await t.goto(url);
    assert.equal(await t.locator('article').count(),2);
    assert.equal(await t.locator('.rank').count(),12);
    assert.equal(await t.locator('select').count(),12);
    assert.deepEqual(await t.locator('.cost b').allTextContents(),['690','691']);
    assert.match(await t.locator('#task').textContent(),/A 9,310 and B 9,309/);
    for(const link of await t.locator('a').evaluateAll(items=>items.map(a=>a.href)))assert(fs.existsSync(fileURLToPath(link)));
    const get=id=>t.locator('#'+id),say=async expr=>assert.match(await get('verdict').textContent(),expr);
    const click=name=>t.getByRole('button',{name,exact:true}).click();
    const select=(name,index)=>t.getByRole('combobox',{name,exact:true}).selectOption(String(index));
    const switchTo=i=>get('tabs').locator('button').nth(i).click();
    for(const w of widths){
      const height=w===1366?768:w===1920?1080:w===3840?2160:w===1440?900:960;
      await t.setViewportSize({width:w,height});
      for(let k=0;k<3;k++){
        await switchTo(k);
        const result=await t.evaluate(()=>({
          overflow:document.documentElement.scrollWidth-innerWidth,
          clipped:[...document.querySelectorAll('button,h3,select,p,.tag,article,code,nav')].filter(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+2).map(n=>n.tagName+' '+n.textContent.slice(0,20)),
          bottom:document.querySelector('.summary').getBoundingClientRect().bottom+scrollY
        }));
        if(result.overflow>0||result.clipped.length||w===1920&&result.bottom>height)errors.push([w,k,result]);
      }
      await switchTo(0);
      if([1440,390].includes(w)&&process.argv.includes('--preview')){
        await t.evaluate(()=>scrollTo(0,0));
        await t.screenshot({path:path.join(folder,'paired-'+w+'.png'),fullPage:true});
      }
    }
    await t.setViewportSize({width:1440,height:900});
    await get('how').click();assert(await get('guide').isVisible());
    await get('how').click();assert(!await get('guide').isVisible());
    await click('A, Opening, Front only');await click('B, Opening, All three');
    await say(/A 1 \/ B 3/);
    await click('B, Opening, Middle, Fired');await say(/A 1 \/ B 2/);
    await click('B, Opening, Middle, Did not fire');await say(/Opening incomplete/);
    await click('B, Opening, Middle, Unknown');
    await select('B Opening pattern',1);await say(/disagree/);
    await select('B Opening pattern',3);await select('B Swedish movement',3);await say(/Withdrawal/);
    await select('B Swedish movement',1);await select('A Swedish movement',1);
    await select('B Skirmish button',1);await say(/order unknown/);
    await select('B Skirmish button',2);await say(/held position with skirmishing off/);
    await select('B Skirmish button',3);await say(/active skirmish order/);
    await select('B Skirmish button',2);
    await select('B Swedish movement',0);await say(/Movement unconfirmed/);
    assert.doesNotMatch(await get('verdict').textContent(),/skirmishing off/);
    await select('B Swedish movement',1);await select('B Opening pattern',0);
    await click('B, Opening, Front only');
    assert.doesNotMatch(await get('verdict').textContent(),/skirmishing off/);
    await click('B, Opening, All three');await say(/held position with skirmishing off/);
    await select('A First aim',2);await say(/before the line/);
    await select('B Second cycle',5);await say(/cut short/);
    await t.reload();await say(/A 1 \/ B 3/);
    await switchTo(2);await say(/Click each/);
    assert.match(await get('task').textContent(),/funds are Russian/);
    assert.doesNotMatch(await get('task').textContent(),/9,30/);
    await select('A Approach',1);await select('B Approach',2);await say(/approaches differ/);
    await switchTo(1);await say(/Click each/);
    await switchTo(0);await say(/A 1 \/ B 3/);
    const [download]=await Promise.all([t.waitForEvent('download'),get('save').click()]);
    const report=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
    assert.equal(report.source,'Manual observations only');assert.equal(report.pairs.length,3);
    assert.equal(report.pairs[0].cards[0].ranks[0].Middle,'Did not fire');
    assert.equal(report.pairs[0].cards[1].ranks[0].Rear,'Fired');
    assert.equal(report.pairs[0].cards[1].notes['Skirmish button'],'Visible and off');
    assert.equal(report.pairs[2].cards[1].notes.Approach,'Charged from outside');
    assert.deepEqual(report.needsReview,[false,false,false]);
    assert(!JSON.stringify(report).includes('file:'));
    await get('clear').click();await say(/A 1 \/ B 3/);
    await get('clear').click();await say(/Click each/);
    await switchTo(2);await say(/approaches differ/);
    // Unversioned notes and a changed session summary must stay available
    // for export. Confirming or resetting one pair leaves the others alone.
    const prior=async legacy=>t.evaluate(legacy=>{
      const k='svea.oster.v1.'+KIT.revision,o=JSON.parse(localStorage.getItem(k));
      if(legacy)delete o.reviewed;
      else o.reviewed[2]='2001-01-01T00:00:00.000Z';
      localStorage.setItem(k,JSON.stringify(o));
    },legacy);
    await prior(false);await t.reload();await switchTo(2);
    assert(await get('older').isVisible());
    assert(await get('cards').evaluate(el=>el.inert));
    await say(/retained marks/);
    await switchTo(0);assert(!await get('older').isVisible());
    await click('A, Opening, All three');
    await switchTo(2);assert(await get('older').isVisible());
    const [retained]=await Promise.all([t.waitForEvent('download'),get('save').click()]);
    const saved=JSON.parse(fs.readFileSync(await retained.path(),'utf8'));
    assert.deepEqual(saved.needsReview,[false,false,true]);
    assert.deepEqual(saved.pairs[2],report.pairs[2]);
    await get('retain').click();await say(/approaches differ/);
    assert(!await get('cards').evaluate(el=>el.inert));
    await t.reload();assert(!await get('older').isVisible());
    await prior(true);await t.reload();
    assert(await get('older').isVisible());
    await t.setViewportSize({width:320,height:760});
    assert(await t.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await get('clear').click();await get('clear').click();await say(/Click each/);
    await switchTo(0);assert(await get('older').isVisible());
    await get('retain').click();assert(!await get('older').isVisible());
    assert.equal(await t.getByRole('button',{name:'A, Opening, Rear, Fired',exact:true}).count(),1);
    const m=JSON.parse(fs.readFileSync(path.join(folder,'paired/manifest.json')));
    const fake={at:'2026-01-01T00:00:00.000Z',status:'<script>throw 1</script>',pairs:[{id:1,status:'fixture match',match:true}]};
    fake.pairs[0].orderReview=['Recorded orders differ.','A · No tactical requests','B · Between markers · move × 13.','<script>throw 2</script>'];
    await t.goto('about:blank');
    await t.setContent(page(m,fake));
    assert.match(await get('last').textContent(),/fixture match/);
    assert.match(await get('last').textContent(),/Recorded orders differ/);
    assert.match(await get('last').textContent(),/move × 13/);
    assert.equal(await get('last').locator('script').count(),0);
    await t.setViewportSize({width:320,height:700});
    assert(await t.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await switchTo(2);assert.match(await get('last').textContent(),/not present/);
    assert.doesNotMatch(await get('last').textContent(),/Recorded orders differ/);
    assert.deepEqual(errors,[]);
    console.log('Scorecard • '+widths.length+' widths × three opponents, visibility, incomplete evidence, reset, retention, export and local links passed.');
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
