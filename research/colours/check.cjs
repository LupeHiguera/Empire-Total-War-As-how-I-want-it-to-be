'use strict';
// node check.cjs checks the single-file model with Node alone.
// --ui adds isolated, headless Playwright checks. --pictures DIR also saves review images there.
const fs = require('node:fs');
const path = require('node:path');
const url = require('node:url');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const file = path.resolve(__dirname, 'Under-the-Colours.html');
const html = fs.readFileSync(file, 'utf8');
const scripts = Array.from(html.matchAll(/<script id="(\w+)">([\s\S]*?)<\/script>/g));
assert.equal(scripts.length,3);
for(const [,name,js] of scripts) new vm.Script(js,{filename:name+'.js'});
const model = vm.runInNewContext(scripts.find(s=>s[1]==='model')[2]+'\n;({trial,snapshot,dispatch,debrief})');
const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g), m=>m[1]).filter(s=>!s.includes("'"));
assert.equal(new Set(ids).size,ids.length,'duplicate static ID');
for(const [,href] of html.matchAll(/\shref="([^":#?]+\.md)"/g)) {
  assert.ok(fs.existsSync(path.resolve(__dirname,href)),href);
}
const variants=['intact','captain','nco','drummer','colour'];
const runs=[];
for(const which of variants) for(const order of ['hold','wait']) for(const enemy of [9,7]){
  const run = model.trial(which,order,enemy);
  const wait = order==='wait';
  const main = wait ? (which==='captain'?10:8) : 6;
  const empty = which==='nco' && !wait;
  const lag = which==='drummer' && !wait;
  const down = which==='colour' && !wait;
  const cue = empty || lag ? 12 : 20;
  const before = main < enemy ? cue : 0;
  const morale = down?'Shaken':before===0?'Unsettled':'Steady';
  assert.equal(run.main,main);
  assert.equal(run.onCue,cue);
  assert.equal(run.before,before);
  for(let i=0;i<=120;++i){
    const t=i/10, s=model.snapshot(run,t);
    assert.equal(s.fired,t<main?0:(empty || (lag && t<10))?12:20);
    assert.equal(s.incoming,t>=enemy);
    if(which==='captain') assert.equal(s.command,t<4?'Handover':'Lieutenant');
    if(which==='colour') {
      assert.equal(s.cohesion,wait&&t>=5?'Aligned':'Loose');
      if(down) assert.equal(s.morale,t<enemy?'Uneasy':'Shaken');
    }
    if(which==='nco') assert.equal(s.cohesion,'Aligned');
    const [label,msg]=model.dispatch(run,s,t);
    assert.ok(label && msg && !msg.includes('undefined'));
  }
  assert.equal(model.snapshot(run,12).morale,morale);
  assert.equal(model.snapshot(run,enemy-.1).fired,before);
  assert.ok(model.debrief(run).every(Boolean));
  runs.push({which,order,enemy,main,cue,before,morale,final:empty?12:20});
}
console.log('Passed 20 model runs, 2420 time samples and local evidence links.');
async function ui() {
  const {chromium} = require('playwright');
  const defaultChrome=path.join(process.env.ProgramFiles || '','Google','Chrome','Application','chrome.exe');
  const chrome=process.env.CHROME_PATH || (fs.existsSync(defaultChrome)?defaultChrome:undefined);
  const picArg=process.argv.indexOf('--pictures');
  const dir=picArg===-1?null:process.argv[picArg+1];
  if(picArg>=0) assert.ok(dir && fs.statSync(dir).isDirectory(),'Supply an existing screenshot directory');
  const browser=await chromium.launch({headless:true,executablePath:chrome,args:[
    '--disable-background-networking','--disable-component-update','--disable-sync','--mute-audio','--disable-gpu','--no-first-run'
  ]});
  try {
    const page=await browser.newPage({offline:true,viewport:{width:1366,height:768}});
    const issues=[];
    page.on('console',m=>{if(m.type()==='error')issues.push(m.text());});
    page.on('pageerror',e=>issues.push(e.message));
    page.on('request',r=>{if(r.url()!==url.pathToFileURL(file).href)issues.push(r.url());});
    const pic=async(name,fullPage=false)=>{
      if(dir) await page.screenshot({path:path.resolve(dir,'colours-'+name+'.png'),fullPage});
    };
    await page.goto(url.pathToFileURL(file).href);
    const read=id=>page.locator('#'+id).textContent();
    const seek=t=>page.locator('#playhead').evaluate((el,value)=>{
      el.value=value; el.dispatchEvent(new Event('input'));
    },t);
    assert.equal(await read('incident'),'The captain falls');
    await pic('desktop');
    await page.locator('#change').click();
    await page.waitForFunction(()=>Number(document.querySelector('#playhead').value)>0.1,null,{timeout:3000});
    await page.locator('#play').click();
    assert.equal(await page.locator('#play').getAttribute('aria-label'),'Resume wait for the lieutenant');
    await page.locator('#playhead').press('End');
    assert.equal(await read('morale'),'Unsettled');
    await page.locator('#reset').click();
    assert.equal(await read('tally'),'0');
    await page.locator('#readNotes').click();
    assert.ok(await page.locator('#notes').evaluate(el=>el.open));
    await page.locator('#return').click();
    await page.locator('#notes').evaluate(el=>el.open=false);
    await page.locator('[data-replay="wait"]').click();
    assert.equal(await page.locator('#change').getAttribute('aria-pressed'),'true');
    await page.locator('#reset').click();
    for(const run of runs) {
      // Dispatch the same local controls used by the player. Pause at the firing cue and the end.
      const data=await page.evaluate(r=>{
        const get=sel=>document.querySelector(sel);
        get('[data-case="'+r.which+'"]').click();
        get('[data-threat="'+r.enemy+'"]').click();
        get('[data-order="'+r.order+'"]').click();
        const seek=t=>{get('#playhead').value=t; get('#playhead').dispatchEvent(new Event('input'));};
        seek(r.main);
        const cue=Number(get('#tally').textContent);
        const fired=()=>document.querySelectorAll('#volleyFiles .spent, #volleyFiles .late').length;
        if (fired()!==cue) throw Error('Firing strip disagreed at cue');
        if (document.querySelectorAll('#volleyFiles .missing').length!==20-cue) throw Error('Missing file markers at cue');
        const badge=get('#flagText').getBBox();
        if (badge.x<607 || badge.x+badge.width>791) throw Error('Badge overflow with '+r.which);
        seek(12);
        if(fired()!==r.final) throw Error('Firing strip disagreed at end');
        if(document.querySelectorAll('#volleyFiles .late').length!==r.final-r.cue) throw Error('Late file markers');
        return [cue,Number(get('#tally').textContent),get('#morale').textContent,
           ...Array.from(get('#compare tr.selected').cells).slice(1).map(cell=>cell.textContent)];
      },run);
      assert.deepEqual(data,[run.cue,run.final,run.morale,run.cue+'/20',run.before+'/20',run.morale],JSON.stringify(run));
    }
    await page.locator('[data-case="drummer"]').click();
    await seek(6.3);
    await pic('volley');
    await page.locator('[data-case="colour"]').click();
    await seek(4);
    await pic('colour');
    await page.locator('[data-case="captain"]').click();
    await page.locator('[data-threat="9"]').click();
    for (const width of [320,390,700,768,1001,1024,1280,1440]) {
      await page.setViewportSize({width,height:width>=1280?900:850});
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.locator('#notes').evaluate(el=>el.open=true);
      const defects=await page.evaluate(v=>{
        const $=sel=>document.querySelector(sel);
        const errs=[];
        for(const c of v){
          $('[data-case="'+c+'"]').click();
          if(document.documentElement.scrollWidth>innerWidth)errs.push([c,'page overflow']);
          for (const el of document.querySelectorAll('.status dd,.scenario button,.desk, .panel, .order, .notes, .compare')) {
            if(el.scrollWidth>el.clientWidth+1)errs.push([c,el.className || el.id,'overflow']);
          }
          if(!$('#field').getBoundingClientRect().height)errs.push([c,'missing field']);
          const label=$('#flagText').getBBox();
          if(label.x<610 || label.x+label.width>787)errs.push([c,'badge overflow']);
        }
        return errs;
      },variants);
      assert.deepEqual(defects,[],String(width));
      if(width===390) await pic('phone',true);
      if(width===1024) await pic('tablet',true);
    }
    await page.locator('[data-case="colour"]').click();
    const flagBeyond=await page.evaluate(()=>{
      const flag=document.querySelector('#rightFlag').getBoundingClientRect();
      const badge=document.querySelector('#incidentLabel').getBoundingClientRect();
      return flag.bottom>badge.top;
    });
    assert.equal(flagBeyond,false,'fallen flag hidden behind the caption');
    await page.emulateMedia({reducedMotion:'reduce'});
    await seek(6.1);
    assert.equal(await page.locator('#flashsmokeLeft').getAttribute('opacity'),'0');
    await seek(11.8);
    await page.locator('#play').click();
    await page.waitForFunction(()=>document.querySelector('#play').getAttribute('aria-label').startsWith('Replay'),null,{timeout:3000});
    assert.equal(await read('elapsed'),'12.0');
    assert.deepEqual(issues,[]);
    console.log('Passed 20 browser runs, layout at 8 widths, timeline, replay, keyboard, reduced motion and offline checks.');
  } finally { await browser.close(); }
}
if(process.argv.includes('--ui') || process.argv.includes('--pictures')) {
  ui().catch(error=>{console.error(error);process.exitCode=1;});
}
