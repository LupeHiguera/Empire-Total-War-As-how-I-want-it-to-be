'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {chromium}=require('playwright');
const folder=path.resolve(__dirname,'../../local/coordination');
async function landingReview(page,pair,button){
  const rest=page.locator('#settling');
  assert.equal(await rest.isVisible(),!!pair);
  assert.equal(await page.locator('#toSettling').isVisible(),!!pair);
  assert.equal(await page.locator('#watchFall').count(),Number(!!pair?.reel));
  if(!pair)return;
  await page.locator('#toSettling').click();
  assert(page.url().endsWith('#settling'));
  assert(await rest.evaluate(n=>n.getBoundingClientRect().top>=0&&n.getBoundingClientRect().top<innerHeight));
  await button('fall','DEATH_MARCH_5').press('Enter');
  assert.equal(await page.locator('#case').inputValue(),'DEATH_MARCH_5');
  await page.locator('#allFalls summary').click();
  assert.equal(await page.locator('#allRows tr').count(),9);
  await button('inspect','DEATH_RUN_TRAINED_4').click();
  assert.equal(await page.locator('#restCase').inputValue(),'DEATH_RUN_TRAINED_4');
  await page.locator('#allFalls summary').click();
  const audit=await page.evaluate(()=>{
    const pair=JSON.parse(document.getElementById('data').textContent).pair;
    const get=id=>document.getElementById(id);
    const list=selector=>Array.from(document.querySelectorAll(selector));
    const press=(name,key)=>document.querySelector('[data-'+name+'="'+key+'"]').click();
    const signed=n=>n<0?'−'+(-n):n?'+'+n:'0';
    const value=b=>b&&b.from!==null?signed(b.from)+' … '+signed(b.to):b?'From start':'Short tail';
    const problems=[];
    let cases=0,windows=0;
    for(const [i,j] of pair.jobs.entries()){
      get('restCase').value=j.slot;get('restCase').dispatchEvent(new Event('change'));
      if(get('case').value!==j.slot)problems.push('case');
      if(pair.reel){
        const link=new URL(get('watchFall').href);
        if(link.searchParams.get('shot')!==pair.reel.shots[j.slot]||link.searchParams.get('cue')!=='ground')problems.push('link');
      }
      const scores=list('#allRows tr')[i].querySelectorAll('td');
      let col=1,reference=null;
      if(!get('watchNote').textContent)problems.push('missing viewing suggestion');
      for(const axis of ['height','space'])for(const r of [0,1,2]){
        press('axis',axis);press('radius',r);
        const scale=get('plotLabel').textContent+get('jointChart').style.getPropertyValue('--cue');
        reference??=scale;if(scale!==reference)problems.push('moving axis');
        const bands=[j.stock.rest[axis][r],j.trial.rest[axis][r]];
        const expected=Array.from({length:5},(_,k)=>bands.map(b=>value(k===4?b.all:b.joints[k]))).flat();
        if(JSON.stringify(list('#jointRows .bandValue').map(n=>n.textContent))!==JSON.stringify(expected))
          problems.push('intervals');
        if(scores[col++].className!==pair.rest.counts[axis][r].scores[i])problems.push('scores');
        if(get('returnNote').hidden===bands.some(b=>b.all?.reentry>0))problems.push('reentry');
        for(const bar of list('.jointLane i')){
          const left=parseFloat(bar.style.left),width=parseFloat(bar.style.width);
          if(!(left>=0&&width>0&&left+width<=100.001))problems.push('range');
        }
        cases++;
      }
      for(const side of [0,1]){
        press('edge',side);
        const f=[j.stock.rest.follow[side],j.trial.rest.follow[side]];
        const expected=f.includes(null)?[]:['hip','shift'].flatMap(k=>f.map(v=>v[k].toFixed(3)));
        if(JSON.stringify(list('#followRows b').map(b=>b.textContent))!==JSON.stringify(expected))problems.push('travel');
        windows++;
      }
    }
    return {problems,cases,windows};
  });
  assert.deepEqual(audit,{problems:[],cases:54,windows:18});
  await button('axis','height').click();await button('radius',1).click();
  await button('fall','DEATH_CHARGE_1').click();
  if(pair.reel){
    // Open one local silent illustration at the measured marker. Stepping
    // inside the isolated tab should pause at the adjacent 50 ms sample.
    const film=await page.context().newPage();
    const errors=[];
    film.setDefaultTimeout(5000);
    film.on('pageerror',e=>errors.push(e.message));
    film.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('network');});
    try{
      const j=pair.jobs.find(x=>x.slot==='DEATH_CHARGE_1');
      await film.goto(await page.locator('#watchFall').evaluate(a=>a.href));
      const time=()=>film.locator('#time').getAttribute('aria-valuetext');
      assert.equal(await film.locator('#play').getAttribute('aria-label'),'Play');
      assert((await film.locator('#motion').textContent()).includes(j.slot));
      assert.equal(await time(),j.landing+' milliseconds');
      await film.keyboard.press('ArrowRight');
      assert.equal(await time(),(Math.round(j.landing/50)*50+50)+' milliseconds');
      assert.deepEqual(errors,[]);
    }finally{await film.close();}
  }
}
async function check(){
  const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(chrome)?chrome:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio']});
  try{
    const context=await browser.newContext({offline:true});
    const page=await context.newPage();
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
    await landingReview(page,data.pair,button);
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
      if(data.pair&&[1440,390].includes(width)&&process.argv.includes('--preview')){
        await page.locator('#settling').screenshot({path:path.join(folder,'landing-'+width+'.png')});
      }
      await page.evaluate(()=>document.querySelectorAll('details').forEach(d=>{d.open=true;}));
      for(const i of [initial,2,10]){
        await choose(i);
        const overflow=await page.evaluate(()=>{
          const nodes=[document.documentElement,...document.querySelectorAll('table,.panel,.feature,details,.jointRow,.travelRow,#allResults td,button')];
          return nodes.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>n.id||n.className||n.tagName);
        });
        assert.deepEqual(overflow,[],width+' overflow '+overflow.join(','));
      }
      await page.evaluate(()=>document.querySelectorAll('details').forEach(d=>{d.open=false;}));
      await choose(initial);
    }
    assert.deepEqual(errors,[]);
    console.log('Musket report passed '+widths.length+' viewport widths, all 11 motion choices, marker selection, keyboard and local links'+
      (data.pair?', 54 pose comparisons, 18 movement windows, six spacing conditions'+
        (data.pair.reel?' and a paused illustration.':'.'):'.'));
  } finally {await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
