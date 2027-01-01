'use strict';
// Local, silent WebM of coloured squares. Simulate a missed presentation
// by withholding callbacks in this test page only. No frame is fabricated.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {synthetic,finishFilm}=require('./test-film.cjs');

async function check(){
  const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const app=await chromium.launch({headless:true,executablePath:fs.existsSync(chrome)?chrome:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio']});
  try{
    const tab=await app.newPage({offline:true,viewport:{width:1280,height:960}});
    tab.setDefaultTimeout(15000);
    const get=id=>tab.locator('#'+id),click=id=>get(id).click(),text=id=>get(id).textContent();
    const errors=[];
    tab.on('request',r=>{if(!/^(file|blob):/.test(r.url()))errors.push('Unexpected network request');});
    tab.on('pageerror',e=>errors.push(e.message));
    tab.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,150));});
    await tab.addInitScript(()=>{
      window.drop=true;
      window.rates=[];
      const proto=HTMLVideoElement.prototype,request=proto.requestVideoFrameCallback;
      proto.requestVideoFrameCallback=function(fn){
        const relay=(now,meta)=>{
          const ms=Math.round(meta.mediaTime*1000);
          if(!this.muted||this.volume!==0)throw Error('Fixture must be silent');
          if(!window.rates.includes(this.playbackRate))window.rates.push(this.playbackRate);
          if(window.drop&&ms>=350&&ms<=500){
            request.call(this,relay);
          }else fn(now,meta);
        };
        return request.call(this,relay);
      };
    });
    async function read(){
      const pending=tab.waitForEvent('download');
      await click('export');
      const file=await pending;
      try{return JSON.parse(fs.readFileSync(await file.path(),'utf8'));}finally{await file.delete();}
    }
    async function idle(){
      await tab.waitForFunction(()=>document.getElementById('halt').hidden);
    }
    await tab.goto(pathToFileURL(path.join(__dirname,'index.html')).href);
    assert(await get('missing').isHidden());
    const body=await synthetic(tab,'ranks');
    await get('file').setInputFiles({name:'pulses.webm',mimeType:'video/webm',buffer:body});
    await tab.waitForFunction(()=>!document.getElementById('file').disabled);
    assert(await get('recheck').isDisabled());
    await click('dutyLabel');
    await get('dutySetting').selectOption('foot');
    await get('dutyPhase').selectOption('first');
    for(const [mark,at] of [['In range','0.1'],['End cycle','1']]){
      await get('bar').fill(at);
      await tab.waitForFunction(()=>!document.querySelector('#dutyButtons button').disabled);
      await tab.locator('#marks button').filter({hasText:mark}).click();
    }
    for(let i=0;i<3;i++)await get('sight'+i).selectOption('clear');
    await tab.locator('#dutyButtons button[data-action=reload]').click();
    await get('length').fill('1.2');
    await click('scan');await idle();
    assert.match(await text('status'),/Missing samples/);
    assert.match(await text('missedAt'),/sampling gap/);
    assert.equal(await text('recoverRange'),'0.000 s – 1.200 s');
    assert(await get('recheck').isVisible());
    assert(await get('recheck').isEnabled());
    for(const width of [320,390,768,1024,1280]){
      await tab.setViewportSize({width,height:960});
      assert(await tab.evaluate(()=>{
        const el=document.getElementById('missing');
        return document.documentElement.scrollWidth<=innerWidth&&el.scrollWidth<=el.clientWidth+1;
      }));
    }
    if(await tab.locator('#events button').count()){
      await tab.locator('#events button').first().click();await click('visible');
    }
    const first=await read();
    assert.equal(first.a.cycle.state,'interrupted');
    assert(first.a.result.gaps.some(g=>g.reason==='samples'&&g.from<400&&g.to>400));
    assert(!first.a.result.events.some(e=>e.at===400));
    assert.deepEqual(first.a.result.range,{start:0,end:1200});
    assert.equal(first.a.duties.events.length,1);
    await click('b');
    assert(await get('missing').isHidden()&&await get('recheck').isDisabled());
    await click('a');
    await click('redraw');assert(await get('recheck').isDisabled());await click('redraw');
    // Unsubmitted interval edits must neither alter a recheck nor disappear.
    await get('start').fill('0.9');await get('length').fill('1.7');
    await click('recheck');
    assert(await get('recheck').isDisabled()&&await get('export').isDisabled());
    await click('halt');
    assert.match(await text('status'),/Previous completed results retained/);
    assert.deepEqual(await read(),first);
    await click('recheck');await idle();
    assert.match(await text('status'),/slower pass still missed/);
    assert.deepEqual(await read(),first);

    await tab.evaluate(()=>{window.drop=false;});
    await click('recheck');await idle();
    assert.match(await text('status'),/Interval rechecked/);
    assert(await get('missing').isHidden()&&await get('recheck').isDisabled());
    assert.equal(await get('start').inputValue(),'0.9');
    assert.equal(await get('length').inputValue(),'1.7');
    const next=await read();
    assert.equal(next.a.cycle.state,'ready');
    assert.deepEqual(next.a.marks,first.a.marks);
    assert.deepEqual(next.a.duties,first.a.duties);
    assert.deepEqual(next.a.result.range,first.a.result.range);
    assert.deepEqual(next.a.result.events.map(e=>[e.area,e.at]),[[0,400],[1,500],[2,600]]);
    assert.deepEqual(next.a.reviews,['uncertain','uncertain','uncertain']);
    assert.deepEqual(next.a.result.gaps,[]);
    assert.deepEqual(await tab.evaluate(()=>window.rates),[.5,.25]);
    assert(!JSON.stringify(next).includes('pulses.webm'));

    // A cut is still a cut. Checking the same images at a slower speed
    // cannot make the discontinuity disappear.
    await get('start').fill('1.8');await get('length').fill('1');
    await click('scan');await finishFilm(tab);
    const cut=await read();
    assert(cut.a.result.gaps.some(g=>g.reason==='motion'));
    assert(await get('missing').isHidden()&&await get('recheck').isDisabled());
    assert.deepEqual(errors,[]);
    console.log('Recheck • 5 widths, deliberate callback loss, unchanged notes on cancel or gap, '+
      '3 new undecided pulses at ¼ speed, preserved marks and duties, motion gap retained.');
  }finally{await app.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
