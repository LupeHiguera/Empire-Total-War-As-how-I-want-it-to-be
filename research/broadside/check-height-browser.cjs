'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {fileURLToPath}=require('node:url');

// Called from check-browser with network disabled and page errors collected.
module.exports=async function(page,folder,preview,custom,hasRefit){
  await page.locator('a[href="gunports.html"]').first().click();
  const id=k=>page.locator('#'+k);
  const text=k=>id(k).textContent();
  const choose=(k,v)=>id(k).selectOption(String(v));
  const click=k=>id(k).click();
  const grid=page.locator('#grid [aria-pressed="true"]');
  const reading=()=>page.locator('#choice .state').allTextContents();
  const lookup=k=>page.locator('[data-key="'+k+'"]');
  const counts=k=>lookup(k).locator('../..').locator('td:not(:first-child)').allTextContents();
  const mode=k=>page.locator('[data-mode="'+k+'"]').click();
  const height=k=>page.locator('[data-height="'+k+'"]').click();
  assert.equal(await page.locator('h1').innerText(),'How high is the gun?');
  const study=await id('study').evaluate(n=>JSON.parse(n.textContent));
  for(const url of await page.locator('a').evaluateAll(ns=>ns.map(a=>a.href))){
    assert(url.startsWith('file:')&&fs.existsSync(fileURLToPath(url)),url);
  }
  const r=study.hulls;
  assert.equal(r.some(h=>h.key==='current'),custom);
  assert.equal(r.some(h=>h.key==='refit'),hasRefit);
  assert.equal(r.some(h=>h.key==='fittings'),hasRefit);
  assert.equal(await page.locator('#grid button').count(),63);
  assert.equal(await page.locator('#racks button').count(),70);
  assert.equal(await page.locator('#profiles tbody tr').count(),6);
  assert.equal(await page.locator('#hull option').count(),r.length);
  assert.match(await text('time'),/0\.30 s[\s\S]*2\.45 s[\s\S]*3\.15 s/);
  assert.match(await text('blend'),/0\.25 to 0\.5/);
  assert.equal(await id('mirror').isVisible(),custom);
  for(const k of [1,2,3]){
    await mode(k);
    for(const h of r){
      const values=h.all.map(a=>a.slice(k).reduce((x,y)=>x+y,0).toLocaleString('en-US'));
      assert.deepEqual(await counts(h.key),values);
    }
  }
  const pinned=r.some(h=>h.key==='current'&&h.stamp==='0e64e7714e2a');
  if(pinned){
    assert.deepEqual(await reading(),['Wide only','Line crosses','Rim touches']);
    assert.match(await text('blocked'),/0\.7273/);
    assert.match(await text('interval'),/^68 of 70/);
    assert.match(await text('intervalNote'),/8 and 16/);
    assert.equal(await grid.getAttribute('data-index'),'41');
    await height(0);assert.equal(await text('outcome'),'Wide only');
    await height(2);assert.equal(await text('outcome'),'Rim touches');
    await click('four');assert.equal(await text('outcome'),'Line crosses');
    await click('mirror');assert.equal(await id('port').inputValue(),'16');
    await click('level');assert.deepEqual(await reading(),['Clear','Rim touches','Rim touches']);
    await height(1);await click('two');await click('mirror');
    const cycle=await page.evaluate(()=>{
      const samples=[];
      for(let i=0;i<12;i++){
        samples.push([document.querySelector('#port').value,document.querySelector('#angle').textContent,
          document.querySelector('#outcome').textContent]);
        document.querySelector('#next').click();
      }
      return samples;
    });
    assert.equal(new Set(cycle.map(s=>s.join(' '))).size,12);
    assert(cycle.every(([id,angle,out])=>['8','16'].includes(id)&&/^\+[246]° heel · \+[24]° aim$/.test(angle)&&out==='Line crosses'));
    if(hasRefit){
      await lookup('refit').click();
      assert.equal(await id('port').inputValue(),'8');
      assert.equal(await text('outcome'),'Clear');assert(await id('next').isHidden());
      await lookup('fittings').click();assert.match(await text('interval'),/^70 of 70/);
    }
  }
  await choose('hull','empire');assert(await id('mirror').isHidden());
  await choose('port',15);await click('level');await height(1);
  if(r.some(h=>h.stamp==='794e5ba146ad')){
    assert.equal(await text('outcome'),'Line crosses');assert.match(await text('interval'),/^49 of 70/);
    assert.deepEqual(await counts('empire'),['78','180','122']);
    assert.match(await text('caution'),/15 and 43/);
  }
  await grid.press('ArrowDown');await grid.press('ArrowRight');
  assert.equal(await grid.getAttribute('data-index'),'41');
  await grid.press('Home');assert.equal(await grid.getAttribute('data-index'),'36');
  await grid.press('ArrowLeft');assert.equal(await grid.getAttribute('data-index'),'36');
  await grid.press('End');assert.equal(await grid.getAttribute('data-index'),'44');
  assert.equal(await page.locator('#grid button:focus').count(),1);
  await page.locator('#racks button[data-id="43"]').click();
  assert.equal(await id('port').inputValue(),'43');
  await page.locator('#racks button[aria-pressed="true"]').press('Home');
  assert.equal(await page.locator('#racks button:focus').count(),1);
  const sampled=await page.evaluate(()=>{
    const s=JSON.parse(document.querySelector('#study').textContent);
    const pick=(id,v)=>{const node=document.getElementById(id);node.value=v;node.dispatchEvent(new Event('change'));};
    const all=q=>Array.from(document.querySelectorAll(q));
    const ensure=(v,context)=>{if(!v)throw Error('Inconsistent instrument '+context);};
    let tests=0;
    for(const h of s.hulls){
      pick('hull',h.key);
      for(const t of h.positions){
        const i=tests%3;
        pick('port',t.id);
        document.querySelector('[data-height="'+i+'"]').click();
        const n=tests%63;
        document.querySelector('[data-index="'+n+'"]').click();
        const g=all('#grid button'),rack=all('#racks button');
        ensure(g.map(b=>b.className.at(-1)).join('')===t.grids[i],'grid');
        ensure(rack.every((b,j)=>b.className.at(-1)===h.positions[j].grids[i][n]),'station');
        ensure(rack.filter(b=>b.tabIndex===0).length===1,'rack focus');
        ensure(g.filter(b=>b.tabIndex===0).length===1,'grid focus');
        ensure(all('#strip .stop').length*2===t.windows[n].length,'height scale');
        tests++;
      }
    }
    return tests;
  });
  assert.equal(sampled,70*r.length);
  await choose('hull',custom?'current':'empire');
  await choose('port',custom?8:15);await height(1);
  await click(custom?'two':'level');
  await page.evaluate(()=>window.scrollTo(0,0));
  const widths=[320,360,390,480,540,541,740,900,925,926,1024,1100,1101,1280,1440,1920,3840];
  for(const width of widths){
    await page.setViewportSize({width,height:930});
    if(preview&&[390,1440].includes(width))
      await page.screenshot({path:path.join(folder,'gunports-'+width+'.png'),fullPage:true});
    const overflow=await page.evaluate(()=>{
      const details=document.querySelector('details');details.open=true;
      const elements=[document.documentElement,...document.querySelectorAll(
        'main,header,.plots,.controls,select,.chart,.readout,.choice,.sheet,td,th,button,.state,.axis,.line,.badge,.rack,.tools,.guard')];
      const issues=elements.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>n.id||n.className||n.tagName);
      details.open=false;return issues;
    });
    assert.deepEqual(overflow,[],width+' gun height layout');
  }
  const [review]=await Promise.all([page.waitForEvent('popup'),click('review')]);
  await review.waitForLoadState('load');
  assert.equal(await review.locator('#mode').inputValue(),'decks');
  assert(await review.locator('#scan').isDisabled());await review.close();
  console.log('Gun height report passed '+widths.length+' widths, '+sampled+' stations, all three radii, keyboard and empty deck review'+
    (pinned?', both sides and all 12 height changes.':'.'));
};
