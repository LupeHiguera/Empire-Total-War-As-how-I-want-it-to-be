'use strict';
// Optional end-to-end test. Both video files are silent geometric fixtures
// made here. The evidence documents are generated with synthetic setups.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {film}=require('./test-film.cjs'),fx=require('./fixture.js');
const {card,report,saved}=require('../../coordination/evidence/check.cjs');
const {model,page}=require('../../coordination/evidence/build.cjs');
const out=path.resolve(__dirname,'../../local/coordination');
const widths=[320,390,600,768,901,1024,1280,1440,1920,3840];
const link=file=>pathToFileURL(file).href;
const index=link(path.join(__dirname,'index.html'));
async function test(){
  const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(chrome)?chrome:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio']});
  const files=[],errors=[];
  try{
    fs.mkdirSync(out,{recursive:true});
    const tab=await browser.newPage({offline:true,viewport:{width:1440,height:990}});
    tab.setDefaultTimeout(10000);
    tab.on('pageerror',e=>errors.push(e.message));
    tab.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,140));});
    tab.on('request',req=>{if(!/^(file|blob):/.test(req.url()))errors.push('Unexpected network request');});
    const at=s=>tab.locator(s),get=id=>at('#'+id),text=id=>get(id).innerText();
    const button=kind=>at('#dutyButtons button[data-action="'+kind+'"]');
    async function seek(time){
      await get('bar').fill(String(time));
      await tab.waitForFunction(()=>!document.querySelector('#dutyButtons button').disabled);
    }
    async function mark(name,time){
      await seek(time);await at('#marks button').filter({hasText:name}).click();
    }
    async function read(){
      const ready=tab.waitForEvent('download');
      await get('export').click();
      const file=await ready;
      try{return JSON.parse(fs.readFileSync(await file.path(),'utf8'));}finally{await file.delete();}
    }
    async function layouts(name,region){
      for(const width of widths){
        await tab.setViewportSize({width,height:990});
        const overflow=await tab.evaluate(()=>{
          const elements=document.querySelectorAll('.duty-report,.duty-card,.duty-strip,.duty-point,.duty-head,'+
            '#dutyBox,#dutyBox label,#dutyBox button,.duty-note,.duty-line,.duty-points,.duty-detail,#observations td');
          const bad=Array.from(elements).filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1)
            .map(n=>n.id||n.className||n.tagName);
          if(document.documentElement.scrollWidth>innerWidth)bad.push('page');
          return bad;
        });
        assert.deepEqual(overflow,[],name+' at '+width+' px • '+overflow.join(', '));
        if([390,1440].includes(width)&&process.argv.includes('--preview')){
          await get(region).screenshot({path:path.join(out,'duties-'+name+'-'+width+'.png')});
        }
      }
      await tab.setViewportSize({width:1440,height:990});
    }
    await tab.goto(index+'#duties');
    assert.equal(await at('#dutyCards .duty-card').count(),2);
    assert.match(await text('dutyCards'),/650 to under 700 ms/);
    assert.match(await text('cycleQuality'),/same setting/);
    assert.equal(await at('#dutyCards .detected').count(),2);
    await layouts('practice','dutyReport');
    const example=await read();
    assert.equal(example.a.example,'duties');
    assert(example.cycleComparison.rows.every(r=>r.delta===null&&r.bounds===null));
    assert(example.comparison.rows.every(r=>r.delta===null&&r.bounds===null));
    assert.deepEqual(example.manualComparison,[]);
    await at('#dutyCards button').filter({hasText:'Pass to Third'}).click();
    assert.equal(await get('b').getAttribute('aria-pressed'),'true');
    assert.equal(await text('dutyTime'),'1.050 s');
    assert.equal(await get('dutySetting').inputValue(),'works');
    await get('dutyArea').selectOption('1');
    assert.equal(await button('pass').count(),2);
    await button('pass').last().click();
    assert.match(await text('dutyStatus'),/Already/);
    await button('kneel').click();
    assert.equal(await at('#dutyEvents .duty-note').count(),4);
    await at('#dutyEvents button[aria-label*="Kneel"]').click();
    assert.equal(await at('#dutyEvents .duty-note').count(),3);
    await get('dutySetting').selectOption('charge');
    assert.deepEqual((await read()).cycleComparison.rows.map(r=>r.delta),[0,null,null]);
    await mark('First aim',.3);
    assert.equal(await get('sight0').inputValue(),'clear');
    await mark('End cycle',.8);
    assert.equal(await get('sight0').inputValue(),'unknown');
    assert.match(await text('dutyStatus'),/Check visibility again/);
    assert.equal(await at('#dutyEvents span').count(),2);
    await at('#dutyReport .duty-excluded summary').click();
    await at('#dutyReport .duty-excluded button').last().click();
    assert.equal(await text('dutyTime'),'1.500 s');
    await get('sight0').selectOption('partial');
    assert.match(await text('cycleQuality'),/Partly hidden/);
    await get('clearMarks').click();assert(await get('sight0').isDisabled());
    await get('redraw').click();
    assert(await get('dutySetting').isDisabled()&&await button('aim').isDisabled());
    await get('redraw').click();
    await get('reverse').click();
    assert.equal(await at('#dutyEvents .duty-note').count(),0);
    assert.equal(await get('dutySetting').inputValue(),'unknown');
    assert.equal(await text('dutyStatus'),'');
    await get('mode').selectOption('decks');
    assert.equal(await button('pass').count(),0);
    await get('dutySetting').selectOption('port');await get('dutyPhase').selectOption('first');
    await mark('Order',.05);await mark('Turn',.8);
    await get('sight0').selectOption('clear');
    await at('#events button').first().click();await get('visible').click();
    await seek(.5);await button('recoil').click();
    await seek(.55);await button('runout').click();
    assert.match(await text('dutyCards'),/100 to under 150 ms/);
    const decks=await read();
    assert.equal(decks.b.mode,'decks');
    assert.equal(decks.b.duties.events[1].kind,'runout');
    assert.equal(decks.cycleComparison,null);
    await layouts('editor','dutyBox');

    // Use a fresh document so a practice slot cannot satisfy any of the
    // checks below. Give B one additional dark frame before the flashes.
    await tab.goto('about:blank');
    await tab.goto(index+'#ranks');
    await get('dutyLabel').click();
    assert(await get('dutySetting').isDisabled());
    let alone;
    for(const id of ['a','b']){
      await get(id).click();
      const encoded=await tab.evaluate(shift=>{
        const f=contactFixture,c=document.createElement('canvas');
        c.width=f.w;c.height=f.h;
        const ctx=c.getContext('2d');
        return Array.from({length:30},(_,i)=>{
          ctx.putImageData(new ImageData(f.field('ranks',Math.max(0,i-shift)),f.w,f.h),0,0);
          return c.toDataURL('image/webp',.93);
        });
      },Number(id==='b'));
      const video=film(encoded,fx.w,fx.h);
      await get('file').setInputFiles({name:'private-'+id+'.webm',mimeType:'video/webm',buffer:video});
      await tab.waitForFunction(()=>!document.querySelector('#file').disabled);
      assert.equal(await at('#dutyEvents .duty-note').count(),0);
      await get('dutySetting').selectOption('foot');await get('dutyPhase').selectOption('first');
      await mark('In range',.1);await mark('End cycle',.95);
      for(let i=0;i<3;i++)await get('sight'+i).selectOption(id==='b'&&i===1?'partial':'clear');
      await seek(.75);await button('reload').click();
      await get('dutyArea').selectOption('1');await seek(.8);await button('pass').last().click();
      if(id==='a'){
        alone=await read();
        assert.equal(alone.b,null);assert.equal(alone.a.result,null);
        assert.equal(alone.a.duties.events[1].to,2);
      }
      await get('length').fill('1.2');await get('scan').click();
      assert(await get('dutySetting').isDisabled());
      await tab.waitForFunction(()=>document.querySelector('#halt').hidden);
      assert.match(await text('status'),/Completed/);
      assert.equal(await at('#events button').count(),3);
      for(let i=0;i<3;i++){
        await at('#events button').nth(i).click();await get('visible').click();
      }
      assert.equal(await at('#dutyEvents .duty-note').count(),2);
    }
    assert.match(await text('cycleQuality'),/Partly hidden/);
    const pair=await read();
    assert.equal(pair.mediaPair,'different');
    assert.deepEqual(pair.cycleComparison.rows.map(r=>r.delta),[50,null,50]);
    assert(!JSON.stringify(pair).includes('private-'));
    await get('dutyPhase').selectOption('later');
    assert.match(await text('cycleQuality'),/same cycle/);
    await get('dutyPhase').selectOption('first');
    await get('dutySetting').selectOption('works');
    await get('a').click();await get('dutySetting').selectOption('works');
    const wall=await read();
    await get('demo').click();
    assert.equal(await get('dutySetting').inputValue(),'unknown');
    assert.equal(await at('#dutyEvents .duty-note').count(),0);

    async function desk(data){
      const fixture=path.join(out,'duties-test-'+randomUUID()+'.html');
      fs.writeFileSync(fixture,page(model(report(),data,()=>false)),{flag:'wx'});
      files.push(fixture);await tab.goto(link(fixture));
    }
    async function load(doc,hint){
      const buffer=Buffer.from(typeof doc==='string'?doc:JSON.stringify(doc));
      await get('clips').setInputFiles({name:'test.json',mimeType:'application/json',buffer});
      await tab.waitForFunction(s=>document.getElementById('quality').textContent.includes(s),hint);
    }
    await desk(null);
    await load(alone,'Export A and B');
    assert.equal(await at('#actionCards .duty-card').count(),1);
    assert.match(await text('actionCards'),/Unscored/);
    assert.match(await text('actionCards'),/Pass to Third/);
    assert(await get('runs').isDisabled());
    await load(pair,'2 of 3');
    assert.equal(await at('#actionCards .detected').count(),6);
    assert(await get('runs').isDisabled()&&await get('outcome').isHidden());
    await load(example,'Practice examples');
    assert(await get('dutiesRead').isHidden());
    await load(wall,'Cover and fieldworks');
    assert.equal(await at('#actionCards .duty-card').count(),2);
    assert(await get('outcome').isHidden());
    await load('bad data','earlier timing');
    assert.equal(await at('#actionCards .duty-card').count(),0);

    await desk(saved([card(0),card(1)]));
    await load(pair,'2 of 3');
    for(const id of ['runs','first','conditions'])await get(id).check();
    assert(await get('outcome').isVisible());
    const rows=at('#observations tr');
    assert.equal(await rows.count(),3);
    for(const i of [0,2])assert.match(await rows.nth(i).locator('td').last().textContent(),/^\+50/);
    assert.match(await rows.nth(1).innerText(),/Partly hidden/);
    assert.equal(await at('#actionCards button').count(),0);
    await layouts('evidence','dutiesRead');
    await load(wall,'Cover and fieldworks');
    assert(await get('runs').isDisabled()&&!await get('first').isChecked()&&await get('outcome').isHidden());
    await at('#sets button').nth(1).click();
    assert(await get('dutiesRead').isHidden());
    await load(pair,'marked target');
    assert.match(await text('actionCards'),/Pass to Third/);
    await get('reset').click();
    assert.equal(await at('#actionCards .duty-card').count(),0);
    const invalid=structuredClone(pair);
    invalid.b.duties.sight.views[1]='<img src=x>';
    await load(invalid,'invalid scan');
    assert(await get('dutiesRead').isHidden());
    assert.deepEqual(errors,[]);
    console.log('Action review • '+widths.length+' widths, practice and deck controls, two silent films, single unscanned '+
      'recording, masked second rank, unmatched setups, cover and stale import cleanup.');
  }finally{
    try{await browser.close();}finally{for(const file of files)fs.unlinkSync(file);}
  }
}
test().catch(e=>{console.error(e);process.exitCode=1;});
