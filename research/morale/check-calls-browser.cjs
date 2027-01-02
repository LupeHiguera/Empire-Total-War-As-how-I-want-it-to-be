// Optional interaction tests for the generated report or its portable source preview.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {chromium}=require('playwright');
const {cases,analyze,ages,intervals}=require('./calls.js');
const folder=path.resolve(__dirname,'../../local/coordination');
const widths=[320,360,390,480,540,541,640,700,701,768,960,980,981,1024,1220,1221,1440,2194,3840];

async function run(){
  const portable=process.argv.includes('--portable');
  const file=path.join(portable?__dirname:folder,'calls.html');
  const morale=portable?{}:JSON.parse(fs.readFileSync(path.join(folder,'morale.json'),'utf8'));
  const html=fs.readFileSync(file,'utf8'),payload=JSON.parse(html.match(/id="data" type="application\/json">(.+)<\/script>/)[1]);
  assert.equal(payload===null,portable);
  const data=payload||{result:intervals()};
  if(!portable){
    // Match every script to source without executing a second compiler pass.
    for(const [id,source] of [['rules','rules.js'],['callsCode','calls.js'],['interface','calls-view.js']]){
      const body=fs.readFileSync(path.join(__dirname,source),'utf8').replace(/\r/g,'');
      assert(html.includes('<script id="'+id+'">'+body+'</script>'),'Refresh the local page after changing '+id);
    }
    assert.equal(data.result.source,!!morale.voices&&process.platform==='win32');
    assert.equal(!!data.lengths,!!morale.voices);
    assert.deepEqual(data.measurement,morale.voices?.measurement??null);
    assert.deepEqual(data.conflicts,morale.voices?require('./check-conflicts.cjs').cached():null);
    assert.equal(data.result.rows,19254);
    assert.equal(data.result.traces,3082);
    if(morale.voices)assert.deepEqual(data.lengths,Array.from({length:7},(_,i)=>morale.voices.frames['sw_1_'+(i+1)]));
  }
  const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({executablePath:fs.existsSync(chrome)?chrome:undefined,headless:true,
    args:['--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio']});
  try{
    const url=pathToFileURL(file).href;
    const page=await browser.newPage({offline:true,viewport:{width:1440,height:920}});
    page.setDefaultTimeout(4500);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('Nonlocal request');});
    page.on('requestfailed',r=>errors.push(r.url()));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    const id=k=>page.locator('#'+k);
    const value=k=>id(k).innerText();
    const change=async ms=>{
      await id('wait').fill(String(ms));await id('wait').press('Enter');
    };
    const nav=async key=>{
      await page.locator('[data-case="'+key+'"]').click();
      await page.waitForFunction(key=>document.querySelector('[data-case="'+key+'"]').getAttribute('aria-pressed')==='true',key);
    };
    const checkWidth=async width=>{
      await page.setViewportSize({width,height:920});
      const issues=await page.evaluate(()=>{
        const selector='header,nav,.policy,.controls,.workspace,.jumps,td,th,button,.rulings p,.edit,.trace,.evidence,aside,table';
        const problems=[...document.querySelectorAll(selector)].filter(x=>x.clientWidth+1<x.scrollWidth)
          .map(x=>x.tagName+' '+x.className+' '+x.textContent.slice(0,25));
        if(document.documentElement.scrollWidth>innerWidth)problems.push('page');
        return problems;
      });
      assert.deepEqual(issues,[],width+' px · '+issues.join(' / '));
    };
    await page.goto(url);
    assert.deepEqual(errors,[]);
    assert(await page.locator('main').isVisible());
    assert.equal(await value('evidenceTitle'),portable?'How does this preview work?':'What did we test?');
    assert.equal(await page.locator('audio,video,canvas,iframe').count(),0);
    assert.match(await value('finding'),/two missed checks/);
    assert.match(await value('reasons'),/1\.560 s old/);
    assert.match(await value('cue'),/sw_1_4/);
    assert.match(await value('cue'),morale.voices?/2\.389 s/:/length unavailable/);
    const snapshot=async(width,tag)=>{
      if(portable||!process.argv.includes('--preview'))return;
      await checkWidth(width);await page.evaluate(()=>scrollTo(0,0));
      await page.screenshot({path:path.join(folder,'calls-'+tag+'-'+width+'.png'),fullPage:width<500});
    };
    await snapshot(1440,'timing');
    assert.equal(await id('measured').isVisible(),!!data.measurement);
    assert.equal(await id('labelsBlock').isVisible(),!!data.measurement);
    if(data.measurement){
      assert.equal(data.measurement.samples,224);
      assert.match(await value('bench'),/224 warm reads/);
      for(const mode of ['leaks','hits']){
        await id('labelsMode').selectOption(mode);
        const show=await page.locator('#labels tbody tr').evaluateAll(rows=>
          rows.map(r=>[...r.querySelectorAll('td')].map(el=>el.textContent)));
        const groups=data.measurement.groups.filter(g=>g.name.endsWith('Mixed')===(mode==='leaks'));
        assert.equal(groups.length,4);
        assert.deepEqual(show,Array.from({length:7},(_,i)=>groups.map(g=>g.labels[i][mode]+'/2')));
      }
      if(process.argv.includes('--preview'))
        await page.locator('.evidence').screenshot({path:path.join(folder,'calls-reader-1440.png')});
    }
    for(const [key,scene] of Object.entries(cases)){
      await nav(key);
      const expected=analyze(scene.steps);
      const visible=await page.locator('.policy').evaluateAll(els=>els.map(x=>[...x.querySelectorAll('.jumps button')].map(b=>b.textContent)));
      assert.deepEqual(visible,expected.variants.map(v=>v.calls.map(c=>c.name+(c.ms/1000).toFixed(3)+' s')));
      assert.equal(await page.locator('tbody tr[aria-current=step]').count(),1);
      assert.equal(await id('event').inputValue(),scene.steps[scene.pick][1]);
      assert.equal(await page.locator('#sequence tbody tr').count(),scene.steps.length);
    }
    await snapshot(1440,'combined');await snapshot(390,'combined');
    for(const width of widths)await checkWidth(width);
    await checkWidth(1440);
    await nav('gap');
    await page.locator('#sequence tr[aria-current=step] button').press('ArrowDown');
    assert.equal(await value('step'),'Reading 5 of 6');
    await page.keyboard.press('Home');assert(await id('back').isDisabled());
    await page.keyboard.press('End');assert(await id('next').isDisabled());
    await id('back').click();await id('next').click();
    assert.equal(await value('step'),'Reading 6 of 6');
    await page.locator('#calls .jumps button').first().click();
    assert.equal(await value('step'),'Reading 4 of 6');
    await id('event').selectOption('blank');
    assert.match(await value('finding'),/accept the same/);
    assert.match(await value('reasons'),/Break the pair/);
    await id('reset').click();assert.equal(await id('event').inputValue(),'Steady');
    await id('add').click();assert.equal(await value('step'),'Reading 5 of 7');
    await id('remove').click();assert.equal(await value('step'),'Reading 5 of 6');
    await id('back').click();
    for(const n of [0,-1,12001,1.1]){
      await change(n);assert(await id('error').isVisible());assert.equal(await id('wait').inputValue(),'520');
    }
    await change(260);assert.equal(await id('error').isVisible(),false);
    assert.match(await value('raw'),/1\.300 s/);
    assert.match(await value('finding'),/accept the same/);
    await change(261);assert.match(await value('reasons'),/1\.301 s old/);
    await nav('jitter');
    await id('window').selectOption('1040');
    assert.match(await value('reasons'),/1\.120 s old/);
    for(const [i,age] of ages.entries()){
      await page.locator('[data-age="'+age+'"]').click();
      assert.equal(await id('window').inputValue(),String(age));
      const observed=await page.locator('#latency tbody tr').evaluateAll(rows=>
        rows.map(r=>[...r.querySelectorAll('td')].map(el=>Number(el.textContent))));
      assert.deepEqual(observed,data.result.latency.map(sets=>sets[i]));
      if(data.measurement)for(const skips of [0,1,2]){
        await id('skipped').selectOption(String(skips));
        const values=await page.locator('#accepted tbody tr').evaluateAll(rows=>
          rows.map(r=>[...r.querySelectorAll('td')].map(el=>[el.textContent,el.classList.contains('loss')])));
        const desired=data.measurement.groups.map(g=>{
          const r=g.results[i][skips];
          return r.calls.map((n,k)=>[n+'/'+r.available,!!r.wrong[k]]);
        });
        assert.deepEqual(values,desired);
        assert((await value('pairNote')).includes((age/1000).toFixed(3)+' s'));
      }
    }
    await nav('mixed');
    assert.match(await value('reasons'),/Routing appears/);
    await nav('boundary');
    assert.match(await value('reasons'),/just under 6 s/);
    await change(521);assert.match(await value('finding'),/accept the same/);
    await id('reset').click();
    // Fresh navigation tests a shared link without restoring an old scroll position.
    await page.goto('about:blank');
    await page.goto(url+'#boundary');
    assert.equal(await page.evaluate(()=>scrollY),0);
    assert.match(await value('step'),/4 of 5/);
    await nav('focus');assert.match(await value('reasons'),/last accepted/);
    await nav('decline');
    await id('event').selectOption('mixed');
    await id('event').selectOption('Wavering');
    assert.equal(await id('conflicts').isVisible(),!!data.conflicts);
    assert.equal(await id('readerJump').isVisible(),!!data.conflicts);
    if(data.conflicts){
      const tables=await page.locator('#compares table').evaluateAll(set=>set.map(t=>
        [...t.tBodies[0].rows].map(r=>[...r.querySelectorAll('td')].map(c=>c.textContent))));
      assert((await value('agreement')).includes(data.conflicts.agreement.conflicts+'/168 readings'));
      assert.deepEqual(tables,data.conflicts.results.map(({groups:[a,b,c,d]})=>
        a.correct.map((n,i)=>[n+'/'+a.n,b.correct[i]+'/'+b.n,(c.wrong[i]+d.wrong[i])+'/'+(c.n+d.n)])));
      await page.locator('#conflicts summary').click();
      assert(!await id('compares').isVisible());
      const before=await value('scene');
      await id('readerJump').click();
      assert.equal(await value('scene'),before);
      assert(await page.locator('#conflicts summary').evaluate(el=>document.activeElement===el));
      if(process.argv.includes('--preview'))
        await id('conflicts').screenshot({path:path.join(folder,'calls-conflicts-1440.png')});
    }
    await page.locator('#interpret summary').click();
    for(const width of widths)await checkWidth(width);
    await checkWidth(1440);
    for(let n=0;n<10;n++){
      assert((await page.locator('#sequence tbody tr').count())<24);
      await id('add').click();
    }
    assert.equal(await page.locator('#sequence tbody tr').count(),24);
    assert(await id('add').isDisabled());
    await id('reset').click();
    await nav('gap');
    for(let n=0;n<5;n++)await id('remove').click();
    assert(await id('remove').isDisabled());
    assert.equal(await page.locator('.quiet').count(),4);
    if(data.conflicts){
      await page.goto('about:blank');await page.goto(url+'#conflicts');
      assert(await page.locator('#conflicts summary').evaluate(el=>el.getBoundingClientRect().top<innerHeight));
      assert(await id('compares').isVisible());
    }
    await page.goto(url+'#constructor');
    await page.waitForFunction(()=>document.querySelector('#scene').textContent==='Lost readings');
    const link=page.locator('header a');
    const target=portable?path.join(__dirname,'README.md'):path.join(folder,'morale.html');
    assert.equal(fileURLToPath(await link.evaluate(el=>el.href)),target);
    assert(fs.existsSync(target));
    if(!portable){
      await link.click();
      assert.equal(await page.locator('a[href="calls.html"]').count(),1);
    }
    assert.deepEqual(errors,[]);
    console.log((portable?'Company calls source • ':'Company calls • ')+Object.keys(cases).length+' examples, '+widths.length+' widths, five windows, '+
      (data.measurement?'15 measured pair comparisons, ':'no local measurements, ')+
      'clock edges, label changes, editing, keyboard, source status and local links verified silently.');
  }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
