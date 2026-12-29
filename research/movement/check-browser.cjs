'use strict';
// Headless local-file test. All media is generated in memory from the
// illustration on this page. No game, desktop capture or profile is needed.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {film}=require('../contact/test-film.cjs');
const {cards,pairs,groups}=require('./plan.cjs');
const output=path.resolve(__dirname,'../../local/coordination');
const preview=process.argv.includes('--preview');
const widths=[320,360,390,640,681,768,840,930,960,1050,1280,1440,2194,3840];
const report=pathToFileURL(path.join(output,'movement.html')).href;
const tracker=pathToFileURL(path.join(__dirname,'track/index.html')).href;
async function check(){
  const exe=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(exe)?exe:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio']});
  try{
    const page=await browser.newPage({offline:true});
    page.setDefaultTimeout(5000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('requestfailed',r=>{if(!r.url().startsWith('blob:'))errors.push(r.url());});
    page.on('request',r=>{if(!/^(file|blob):/.test(r.url()))errors.push('external request');});
    const read=id=>page.locator('#'+id).innerText();
    const attr=(id,field)=>page.locator('#'+id).getAttribute(field);
    const click=id=>page.locator('#'+id).click();
    const choose=(key,name)=>page.locator('[data-'+key+'="'+name+'"]').click();
    const pick=(id,val)=>page.selectOption('#'+id,String(val));
    const visible=id=>page.locator('#'+id).isVisible();
    const wait=async()=>page.waitForFunction(()=>!document.querySelector('#open').disabled);
    async function links(){
      assert.deepEqual(errors,[]);
      for(const url of await page.locator('a').evaluateAll(nodes=>nodes.map(a=>a.href))){
        assert(url.startsWith('file:')&&fs.existsSync(fileURLToPath(url)),url);
      }
      const ids=await page.locator('[id]').evaluateAll(items=>items.map(e=>e.id));
      assert.equal(new Set(ids).size,ids.length);
    }
    async function layouts(name){
      for(const width of widths){
        await page.setViewportSize({width,height:width===390?844:982});
        await page.evaluate(()=>scrollTo(0,0));
        const problem=await page.evaluate(()=>{
          const all=[...document.querySelectorAll('body,main,button,section,.numbers,.ink,.panel,.load,.settings,.shot,.bar,.boardValues,.transport,.tools,.compare,.stamp,#marks,#crops')];
          return all.filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+2)
            .map(e=>[e.id||e.className||e.tagName,e.scrollWidth,e.clientWidth]);
        });
        assert.deepEqual(problem,[],name+' '+width+' '+JSON.stringify(problem.slice(0,3)));
        if(preview&&[390,1440].includes(width)){
          await page.screenshot({path:path.join(output,name+'-'+width+'.png')});
          if(name==='movement'){
            await page.evaluate(()=>document.querySelector('#guard').scrollIntoView());
            await page.screenshot({path:path.join(output,'movement-guard-'+width+'.png')});
          }
        }
      }
      await page.setViewportSize({width:1440,height:982});
    }
    await page.goto(report+'#guard');await links();
    assert.equal(page.url(),report+'#guard');
    assert.equal(await page.locator('#action option').count(),22);
    assert.equal(await page.locator('#cards button').count(),12);
    assert.equal(await page.locator('#pair option').count(),10);
    assert.match(await attr('plot','aria-label'),/0\.40070.+0\.31534.+0\.22793/);
    await layouts('movement');
    assert.match(await read('peaks'),/Left hand/);
    await page.locator('#peaks button').first().click();assert.equal(await read('time'),'1.10 s');
    await pick('metric',2);assert.match(await read('peaks'),/Right foot/);
    await page.locator('#peaks button').nth(1).click();assert.equal(await read('time'),'1.95 s');
    await choose('show','group');
    await layouts('movement-groups');
    for(const g of groups){
      await choose('look',g.id);
      assert.equal(page.url(),report+'#g'+(g.id+1));
      assert.equal(await page.locator('#formation strong').count(),g.ids.length);
      const rows=await read('formation');
      for(const i of g.ids)assert(rows.includes(cards[i].code));
      assert((await read('loadGroup')).includes(g.title));
    }
    await click('follow');assert.equal(page.url(),report+'#short');
    await choose('pick','steady');
    await page.focus('#phase');await page.keyboard.press('End');assert.equal(await read('time'),'2.70 s');
    for(const p of pairs){
      await pick('pair',p.key);
      const loads=await read('loads');
      for(const i of [p.a,p.b]){
        assert(loads.includes(cards[i].code));assert(loads.includes(String(cards[i].price[0])));
      }
      assert.equal(await page.locator('#cards .chosen').count(),2);
      assert((await attr('measure','href')).endsWith('#'+p.key));
      assert.equal(page.url(),report+'#'+p.key);
      if(p.key==='high')assert.match(await attr('plot','aria-label'),/40\.49.+40\.49.+49\.54/);
    }
    await choose('pick','short');await click('instead');assert.equal(page.url(),report+'#load');
    await page.locator('#cards button').nth(3).click();assert.equal(page.url(),report+'#high');
    const graphs=await page.evaluate(()=>{
      const $=k=>document.getElementById(k);
      let bars=0,lines=0;
      for(const btn of document.querySelectorAll('[data-mode]')){
        btn.click();
        for(const move of $('action').options){
          $('action').value=move.value;$('action').dispatchEvent(new Event('change'));
          for(const metric of $('metric').options){
            $('metric').value=metric.value;$('metric').dispatchEvent(new Event('change'));
            const plot=$('plot');
            if(/NaN|undefined|Infinity/.test(plot.outerHTML))throw Error('Non-numeric curve');
            if($('scrub').hidden){
              if(plot.querySelectorAll('rect').length!==6)throw Error('Missing peak bars');
              bars++;
            }else{
              const traces=[...plot.querySelectorAll('polyline')];
              if(traces.length!==3||!traces.every(p=>p.points.numberOfItems===55))throw Error('Incomplete curve');
              lines++;
            }
          }
        }
      }
      return {bars,lines};
    });
    assert.deepEqual(graphs,{bars:50,lines:170});
    await choose('pick','steady');await choose('slot','RELOAD_TO_COMBAT_READY');
    assert(!await visible('scrub'));
    await choose('slot','COMBAT_READY_TO_AIM');
    assert.match(await attr('plot','aria-label'),/0\.40335.+0\.32236.+0\.24965/);
    // Unreadable or failed history is common on new or interrupted runs.
    // The comparison must still render without inferring a completed battle.
    const html=fs.readFileSync(path.join(output,'movement.html'),'utf8');
    for(const [last,pattern] of [[{state:'unverified'},/no verified/],[{state:'unreadable'},/could not be checked/],
      [{state:'interrupted'},/did not close/],[{state:'no-recording'},/No unambiguous/],
      [{state:'observed',seen:[],previews:[{id:0,expected:true}],warnings:[],groups:[]},/identified for G1/]]){
      const substitute=html.replace(/(<script type="application\/json" id="data">)([^<]+)(<\/script>)/,(_,a,json,b)=>{
        const data=JSON.parse(json);data.status.last=last;data.status.presets=false;
        return a+JSON.stringify(data)+b;
      });
      await page.goto('about:blank');await page.setContent(substitute);
      assert.match(await read('last'),pattern);assert.match(await read('how'),/manually/);
    }
    await page.goto(report+'#g1');assert(await visible('group'));assert.match(await read('loadGroup'),/Ready/);
    await page.goto(tracker+'#steady');await links();
    assert((await attr('return','href')).endsWith('#steady'));
    assert.equal(await read('aMax'),'12 px');assert.equal(await read('bMax'),'3 px');
    assert.equal(await read('difference'),'−9 px');
    assert.match(await read('aStep'),/3 px/);assert.match(await read('bStep'),/1 px/);
    assert.match(await read('stepDifference'),/−2 px/);
    assert.equal(await page.locator('#crops canvas').count(),9);
    await layouts('movement-tracker');
    await click('before');assert.equal(await read('moment'),'+0 ms');
    await click('jump');assert.equal(await read('moment'),'+50 ms');
    await click('peak');assert.equal(await read('moment'),'+200 ms');
    if(preview){
      await page.evaluate(()=>document.getElementById('findings').scrollIntoView());
      await page.screenshot({path:path.join(output,'movement-path-1440.png')});
    }
    await page.focus('#position');await page.keyboard.press('End');assert.equal(await read('moment'),'+500 ms');
    await choose('slot','b');
    for(const radius of [5,8,11]){
      await pick('radius',radius);
      assert.equal(await read('difference'),'—');await click('scan');await wait();
      assert.equal(await read('bMax'),'3 px',await read('message'));
    }
    assert.match(await read('gate'),/matching resolution/);
    await click('reset');
    await choose('slot','a');
    await page.focus('#board');await page.keyboard.press('ArrowRight');
    assert(!await visible('findings'));assert.equal(await read('aMax'),'—');await click('reset');
    const [w,h]=[960,480];
    const frames=await page.evaluate(()=>{
      const src=document.createElement('canvas'),f=BootExample;
      return Array.from({length:18},(_,i)=>{
        f.draw(src,Math.min(i,10),10,'a');
        return src.toDataURL('image/webp',.95);
      });
    });
    const fixture={name:'private-silent-example.webm',mimeType:'video/webm',buffer:film(frames,w,h)};
    const upload=async file=>{await page.setInputFiles('#file',file);await wait();};
    await upload({...fixture,buffer:Buffer.alloc(1)});
    assert.match(await read('message'),/decode|unavailable/);assert.equal(await read('aMax'),'12 px');
    const mark=async(x,y)=>{
      await page.locator('#board').scrollIntoViewIfNeeded();
      const box=await page.locator('#board').boundingBox();
      await page.mouse.click(box.x+(x+.5)*box.width/w,box.y+(y+.5)*box.height/h);
    };
    const markAll=async()=>{await mark(490,243);await mark(202,343);await mark(763,337);};
    const scan=async()=>{
      assert(!await page.locator('#scan').isDisabled(),(await read('marks'))+' / '+(await read('message')));
      await click('scan');await wait();
    };
    await upload(fixture);
    assert.match(await read('source'),/Local recording/,await read('message'));
    assert.equal(await read('aMax'),'—');assert(await visible('transport'));
    await click('next');await wait();assert.equal(await page.inputValue('#seconds'),'0.050');
    await click('back');await wait();
    await mark(12,12);await mark(202,343);await mark(763,337);await scan();
    assert.match(await read('message'),/picture edge/);assert(!await visible('findings'));
    await choose('mark','0');await mark(490,243);
    await page.evaluate(()=>{const $=id=>document.getElementById(id);$('scan').click();$('stop').click();});
    await wait();assert.match(await read('message'),/stopped/);assert.equal(await read('aMax'),'—');
    await scan();assert.equal(await read('aMax'),'12 px',await read('message'));
    assert.match(await read('gate'),/separate/);
    await click('confirm');await choose('slot','b');await upload(fixture);await markAll();await scan();
    assert.equal(await read('bMax'),'12 px',await read('message'));
    assert.equal(await read('difference'),'—');assert.match(await read('gate'),/Review/);
    await click('confirm');assert.equal(await read('difference'),'0 px');
    const [download]=await Promise.all([page.waitForEvent('download'),click('export')]);
    assert.equal(download.suggestedFilename(),'movement-review.json');
    const encoded=fs.readFileSync(await download.path(),'utf8');await download.delete();
    assert(!/private|example|webm|blob:|data:|\.png|\.mp4|[A-Za-z]:\\|points|490|763/.test(encoded));
    const result=JSON.parse(encoded);
    assert.equal(result.comparison.delta,0);
    assert.equal(result.comparison.stepDelta,0);
    for(const detail of [result.a,result.b]){
      assert.equal(detail.checked,true);assert.equal(detail.result.samples.length,11);
      assert.equal(detail.result.maximum,12);assert.equal(detail.result.final,0);
      assert.equal(detail.result.largestStep,3);
    }
    await pick('span',1000);await scan();assert.match(await read('message'),/earlier start/);
    assert.equal(await read('bMax'),'—');assert(!await visible('findings'));
    await pick('span',250);
    await page.fill('#seconds','0.100');await page.locator('#seconds').press('Enter');await wait();
    assert(await page.locator('#scan').isDisabled());
    await click('reset');await choose('slot','a');await click('reset');
    assert.equal(await read('difference'),'−9 px');
    assert.deepEqual(errors,[]);
    console.log(widths.length+' widths, ten comparisons, '+graphs.lines+' curves, '+graphs.bars+
      ' bar charts, boot examples, two silent WebM scans, cancellation, review gates and export passed.');
  }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
