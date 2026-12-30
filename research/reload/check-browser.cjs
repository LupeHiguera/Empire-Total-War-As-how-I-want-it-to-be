'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL,fileURLToPath}=require('node:url'),{chromium}=require('playwright');
const {fixture}=require('./check-sound.cjs');
const out=path.resolve(__dirname,'../../local/coordination');
const preview=process.argv.includes('--preview');
const widths=[320,360,390,461,640,690,691,768,900,901,960,1100,1280,1440,2194,3840];
const name='test-should-stay-private.webm';
async function test(){
  const exe=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(exe)?exe:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio']});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1440,height:1024}});
    page.setDefaultTimeout(5500);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!/^(file|blob):/.test(r.url()))errors.push(r.url());});
    page.on('requestfailed',r=>{if(!r.url().startsWith('blob:'))errors.push(r.url());});
    const el=id=>page.locator('#'+id),read=id=>el(id).innerText(),click=id=>el(id).click();
    const field=(id,n)=>el(id).fill(String(n));
    async function checkWidth(width){
      await page.setViewportSize({width,height:1024});
      const bad=await page.evaluate(async()=>{
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        const clipped=[...document.querySelectorAll('.sheet,.board,.card,td,th,#lens,.inset,.fields,nav,button,summary')].filter(
          n=>n.scrollWidth>n.clientWidth+1).map(n=>n.tagName+' '+n.textContent.slice(0,15));
        if(document.documentElement.scrollWidth>innerWidth)clipped.push('page');
        return clipped;
      });
      assert.deepEqual(bad,[],width+'px '+bad);
    }
    const json=async()=>{
      const [save]=await Promise.all([page.waitForEvent('download'),click('save')]);
      try{
        const content=fs.readFileSync(await save.path(),'utf8');
        assert(!content.includes(name));assert(!/file:|blob:|data:|[\\/]Users[\\/]/i.test(content));
        return JSON.parse(content);
      }finally{await save.delete();}
    };
    const target=path.join(out,'reload.html');
    await page.goto(pathToFileURL(target).href);
    assert.deepEqual(errors,[]);
    for(const href of await page.locator('a').evaluateAll(xs=>xs.map(x=>x.href))){
      const url=new URL(href);assert.equal(url.protocol,'file:');
      assert(fs.existsSync(fileURLToPath(url)),url.href);
      if(url.hash)assert.equal(await page.locator(url.hash).count(),1);
    }
    assert.equal(await read('clock'),'3.50 s');
    assert.equal(await read('angle0'),'17.7°');assert.equal(await read('angle1'),'81.1°');
    assert.match(await read('contrast'),/63\.4°/);
    assert.equal(await page.locator('#trace polyline').count(),2);
    assert.equal(await page.locator('#list .card').count(),4);
    assert.equal(await page.locator('#cueTable .late').count(),3);
    if(preview)await page.screenshot({path:path.join(out,'reload-1440.png')});
    await el('frame').press('End');assert.equal(await read('angle0'),'Ended');assert(await el('next').isDisabled());
    await el('frame').press('Home');assert(await el('back').isDisabled());await click('next');
    assert.equal(await read('clock'),'0.05 s');await click('back');assert.equal(await read('clock'),'0.00 s');
    for(const ms of [1350,3300,4100,4900,6500,3500]){
      await page.locator('[data-ms="'+ms+'"]').click();
      assert.equal(await read('clock'),(ms/1000).toFixed(2)+' s');
    }
    for(let i=0;i<6;i++){
      await page.locator('[data-cue="'+i+'"]').press('Enter');
      assert.equal(await page.locator('#cueTable tr.active').count(),1);
      assert.equal(await page.locator('#gaps tbody tr').count(),3);
    }
    assert.match(await read('cueNote'),/6036 ms/);
    await page.locator('[data-cue="4"]').click();assert.match(await read('cueGap'),/slightly closer/);
    await click('exampleA');
    assert.match(await read('result'),/Example.*Short/);assert.match(await read('heard'),/2\.400 s/);
    assert.equal((await json()).source,'illustration');
    await click('pin');assert.match(await read('held'),/Example.*R02/);
    assert(await el('save').isDisabled());assert.equal(await el('head').inputValue(),'');
    await click('exampleB');assert.match(await read('wait'),/Verify/);
    await el('conditions').check();assert.match(await read('wait'),/overlap/);
    assert.match(await read('comparison'),/1\.600/);
    assert.deepEqual((await json()).comparison.rows.at(-1).difference,[-300,0,300]);
    await field('nextShot',9.551);assert(!await el('conditions').isChecked());
    await el('conditions').check();assert.match(await read('wait'),/Short has/);
    await field('nextShot',8.949);await el('conditions').check();assert.match(await read('wait'),/Long has/);
    await checkWidth(320);
    await click('forget');await click('exampleA');
    await page.evaluate(()=>document.querySelectorAll('details').forEach(d=>d.open=true));
    assert.match(await read('lensText'),/1069 correct, 0 wrong and 1107 unresolved/);
    assert.equal(await el('lens').locator('td').count(),72);
    await el('lensRule').selectOption('0');
    assert.match(await read('lensText'),/1114 correct, 7 wrong/);
    assert(await el('lens').locator('td.warn').count()>0);
    await el('lensError').selectOption('25');
    assert.match(await read('lensText'),/1287 correct, 19 wrong/);
    await checkWidth(320);
    await el('lensRule').selectOption('2');assert.match(await read('lensText'),/1182 correct, 11 wrong/);
    await el('lensError').selectOption('500');assert.match(await read('lensText'),/2176 unresolved/);
    await el('lensError').selectOption('75');
    await checkWidth(1440);
    if(preview)await el('angles').screenshot({path:path.join(out,'reload-camera.png')});
    for(const width of widths){
      await checkWidth(width);
      if(preview&&width===390){
        await page.evaluate(()=>scrollTo(0,0));
        await page.screenshot({path:path.join(out,'reload-390.png')});
      }
    }
    await checkWidth(1440);
    await el('unit').selectOption('R03');assert.match(await read('reading'),/different motion/);
    assert.equal((await json()).result.recheckCard,true);
    await el('unit').selectOption('R04');
    assert.match(await read('reading'),/orientation/);assert.equal((await json()).result.candidate,null);
    await click('exampleB');assert.match(await read('result'),/Long reference/);
    assert.match(await read('heard'),/without a score/);
    await el('steady').uncheck();assert(await el('save').isDisabled());assert.match(await read('result'),/continuous/);
    await el('steady').check();await field('up',1);assert.match(await read('result'),/out of order/);
    await field('up','1.950');assert.match(await read('result'),/overlaps/);
    await field('up','-1');assert.match(await read('result'),/values/);
    await click('clear');
    for(const [id,n] of [['head',0],['up',.55],['rod',1]])await field(id,n);
    await el('steady').check();
    await el('error').selectOption('100');assert.match(await read('result'),/Both motions/);
    await el('error').selectOption('25');assert.match(await read('result'),/Neither/);
    assert.equal((await json()).source,'manual times');
    const f=await fixture(page);
    const put=async buffer=>{
      await page.setInputFiles('#file',{name,mimeType:'video/webm',buffer});
      await page.waitForFunction(()=>!document.getElementById('videoStatus').textContent.includes('Reading'));
    };
    const scan=async()=>{
      await click('scan');
      await page.waitForFunction(()=>!document.getElementById('scanStatus').textContent.includes('Checking'));
    };
    await put(Buffer.from('broken'));
    assert.match(await read('videoStatus'),/Unavailable/);assert(await el('scan').isDisabled());
    await put(f.silent);await scan();assert.match(await read('scanStatus'),/No supported/);
    await put(f.audio);assert(await el('film').evaluate(f=>f.paused&&f.muted&&f.duration===7.5));
    assert.equal(await el('head').inputValue(),'');assert(!await el('steady').isChecked());
    await scan();
    const peaks=()=>el('peaks').locator('button').evaluateAll(ns=>ns.map(n=>Math.round(parseFloat(n.textContent)*1000)));
    const hits=await peaks();
    assert.equal(hits.length,f.marks.length);
    for(const [i,t] of f.marks.entries())assert(Math.abs(hits[i]-t)<=20);
    const seek=async t=>{
      await el('film').evaluate((f,t)=>{f.currentTime=t;},t);
      await page.waitForFunction(()=>!document.getElementById('film').seeking);
    };
    const mark=async key=>{
      await page.waitForFunction(()=>!document.getElementById('film').seeking);
      await page.locator('[data-mark="'+key+'"]').click();
    };
    await seek(1.80);await click('later');await mark('head');
    assert.equal(await el('head').inputValue(),'1.850');
    await seek(4.65);await click('earlier');await mark('up');assert.equal(await el('up').inputValue(),'4.600');
    await seek(5.40);await mark('rod');
    await click('jump');await page.waitForFunction(()=>!document.getElementById('film').seeking);
    assert.equal(await el('film').evaluate(f=>f.currentTime.toFixed(3)),'3.625');
    assert.match(await read('middleNote'),/3\.625/);
    assert.deepEqual(await peaks(),hits.slice(1,3));
    for(const [i,key] of ['tear','pour'].entries()){
      await el('peaks').locator('button').nth(i).click();await mark(key);
    }
    await el('steady').check();await el('unit').selectOption('R02');
    await el('barrel').selectOption('upright');assert.match(await read('result'),/Recheck the barrel/);
    assert.equal((await json()).result.candidate,null);
    await el('barrel').selectOption('low');
    const report=await json();
    assert.equal(report.source,'local clip');assert.equal(report.result.candidate,'Short');
    assert.equal(report.midpointPose,'low');
    assert.deepEqual(report.result.events.map(e=>e.models.map(m=>m.near)),[[null,false,true],[null,false,true]]);
    assert.equal(report.marksMs.tear,hits[1]);assert.equal(report.marksMs.pour,hits[2]);
    assert(await el('film').evaluate(f=>f.paused&&f.muted));
    for(const w of [320,390,691,901,1440])await checkWidth(w);
    if(preview)await el('clip').screenshot({path:path.join(out,'reload-synthetic.png')});
    await field('rod',9);assert(await el('save').isDisabled());
    await click('erase');assert.equal(await el('rod').inputValue(),'');
    await click('clear');assert(!await el('wave').isVisible());assert(await el('scan').isDisabled());
    assert(await el('film').evaluate(f=>!f.hasAttribute('src')));
    // Simulate a filtered closed receipt in this tab without changing the local data.
    const measured=JSON.parse(fs.readFileSync(path.join(out,'reload.json'),'utf8'));
    measured.kit.last={state:'observed',at:'2026-01-01T00:00:00Z',seen:[0,1,2,3],warnings:[],
      groups:measured.kit.pairs.map(p=>({key:p.key,match:true,orders:'same counts',clock:'different'})),
      previews:[{id:0,expected:true}]};
    const content=fs.readFileSync(target,'utf8').replace(/(<script type="application\/json" id="data">).*?(<\/script>)/,
      (_,a,b)=>a+JSON.stringify(measured).replaceAll('<','\\u003c')+b);
    const tab=await browser.newPage({offline:true,viewport:{width:320,height:880}});
    tab.on('pageerror',e=>errors.push(e.message));
    await tab.setContent(content);
    assert.match(await tab.locator('#last').innerText(),/R00, R01, R02, R03/);
    assert.equal(await tab.locator('#results tbody tr').count(),4);
    assert(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('Standing reload review • '+widths.length+' widths, six cues, scope, examples, replay summaries, private JSON and manual marks passed.');
    console.log('Synthetic WebM • muted silent and Opus paths, invalid video, four changes within 20 ms, two in the marked window. No game evidence.');
  }finally{await browser.close();}
}
test().catch(e=>{console.error(e);process.exitCode=1;});
