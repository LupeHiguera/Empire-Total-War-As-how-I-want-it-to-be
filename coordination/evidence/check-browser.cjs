'use strict';
// Optional local integration with the existing browser and test film encoder.
// Fixture reports use disposable, isolated filenames. No user clip is opened.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto'),{pathToFileURL,fileURLToPath}=require('node:url');
const {chromium}=require('playwright');
const {film,finishFilm}=require('../../research/contact/test-film.cjs');
const fx=require('../../research/contact/fixture.js');
const {card,report,saved}=require('./check.cjs'),{model,page}=require('./build.cjs');
const folder=path.resolve(__dirname,'../../local/coordination');
const widths=[320,360,390,430,480,640,768,901,1024,1280,1440,1920,2560,3840];
const url=f=>pathToFileURL(f).href;
const attachment=(name,buffer)=>({name,mimeType:'application/octet-stream',buffer});
const documentFile=d=>attachment('notes.json',Buffer.from(JSON.stringify(d)));
const download=async(tab,button)=>{
  const pending=tab.waitForEvent('download');
  await tab.locator('#'+button).click();
  const file=await pending;
  const result=JSON.parse(fs.readFileSync(await file.path(),'utf8'));
  await file.delete();return result;
};
async function clips(tab){
  await tab.goto(url(path.resolve(__dirname,'../../research/contact/index.html'))+'#ranks');
  const get=id=>tab.locator('#'+id);
  for(const slot of ['a','b']){
    await get(slot).click();
    const encoded=await tab.evaluate(delay=>{
      const f=contactFixture,c=document.createElement('canvas');
      c.width=f.w;c.height=f.h;
      const ctx=c.getContext('2d');
      return Array.from({length:30},(_,i)=>{
        ctx.putImageData(new ImageData(f.field('ranks',Math.max(0,i-delay)),f.w,f.h),0,0);
        return c.toDataURL('image/webp',.93);
      });
    },Number(slot==='b'));
    const video=film(encoded,fx.w,fx.h);
    await get('file').setInputFiles({name:'fixture-'+slot+'.webm',mimeType:'video/webm',buffer:video});
    await tab.waitForFunction(()=>!document.querySelector('#file').disabled);
    await get('length').fill('1.2');await get('scan').click();
    await finishFilm(tab);
    assert.match(await get('status').textContent(),/Completed/);
    for(const [name,time] of [['In range','0.1'],['End cycle','0.85']]){
      await get('bar').fill(time);
      await tab.waitForFunction(()=>!document.querySelector('#dutyButtons button').disabled);
      await tab.locator('#marks button').filter({hasText:name}).click();
    }
    assert.equal(await tab.locator('#events button').count(),3);
    for(let i=0;i<3;i++){
      await tab.locator('#events button').nth(i).click();await get('visible').click();
    }
  }
  const doc=await download(tab,'export');
  assert.equal(doc.mediaPair,'different');
  assert(!JSON.stringify(doc).includes('fixture-'));
  return doc;
}
async function layouts(tab,live=false){
  for(const width of widths){
    await tab.setViewportSize({width,height:960});
    const overflow=await tab.evaluate(()=>{
      const out=[...document.querySelectorAll('body,article,nav,button,a,fieldset,table,td,li,p')].filter(el=>
        el.clientWidth>0&&el.scrollWidth>el.clientWidth+1).map(el=>el.id||el.tagName);
      if(document.documentElement.scrollWidth>innerWidth)out.push('root');
      return out;
    });
    assert.deepEqual(overflow,[],width+' px • '+overflow.join(', '));
    if(live&&process.argv.includes('--preview')&&[390,1440].includes(width)){
      await tab.screenshot({path:path.join(folder,'evidence-'+width+'.png'),fullPage:true});
    }
  }
  await tab.setViewportSize({width:1280,height:960});
}
async function check(){
  const executable=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(executable)?executable:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio']});
  const fixtures=[];
  try{
    const tab=await browser.newPage({offline:true,viewport:{width:1280,height:960}});
    tab.setDefaultTimeout(16000);
    const errors=[];
    tab.on('pageerror',e=>errors.push(e.message));
    tab.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,200));});
    tab.on('request',r=>{if(!/^(file|blob):/.test(r.url()))errors.push('Unexpected network request');});
    const get=id=>tab.locator('#'+id),say=id=>get(id).textContent(),read=(id,text)=>tab.waitForFunction(
      ([id,text])=>document.getElementById(id).textContent.includes(text),[id,text]);
    const go=async data=>{
      const f=path.join(folder,'desk-test-'+randomUUID()+'.html');
      fs.writeFileSync(f,page(data),{flag:'wx'});fixtures.push(f);
      await tab.goto(url(f));
    };
    await tab.goto(url(path.join(folder,'evidence.html')));
    const actual=JSON.parse(fs.readFileSync(path.join(folder,'checks.json'),'utf8'));
    assert.equal(await tab.locator('#projects button').count(),actual.queue.length);
    const links=async()=>{
      const urls=await tab.locator('a').evaluateAll(all=>all.map(a=>a.href));
      for(const href of urls)assert(fs.existsSync(fileURLToPath(href)),href);
      return urls;
    };
    const local=new Set(await links());
    await layouts(tab,true);
    for(let i=0;i<actual.queue.length;i++){
      await tab.locator('#projects button').nth(i).click();
      assert.equal(await say('request'),actual.queue[i].note);
      if(actual.queue[i].name==='models'&&await get('plate').count()){
        assert(await get('plate').isVisible());
        assert.equal(await tab.locator('#plate img').evaluate(async img=>{await img.decode();return img.naturalWidth;}),1680);
      }
      for(const href of await links())local.add(href);
    }
    const doc=await clips(tab);
    const a=card(0),b=card(1),other=card(0,p=>p.label='ALTERNATE'),receipts=report();
    const data=model(receipts,saved([a,b,other,card(3),card(4),card(5)]),()=>false);
    await go(data);
    assert.equal(await say('request'),receipts.queue[0].note);
    assert.equal(await tab.locator('#request script').count(),0);
    assert.equal(await say('tally'),'6 requests · 18 observations left');
    const tick=tab.locator('#items input').first();
    await tick.check();await get('note').fill('Private observations <img src=x>');
    await tab.locator('#projects button').nth(2).click();
    assert.match(await say('receipt'),/staging only/);
    assert.equal(await say('tally'),'6 requests · 17 observations left');
    const checklist=await download(tab,'save');
    assert.deepEqual(Object.keys(checklist),['kind','version','entries']);
    assert(!/empire_replay|mediaPair|"result"|"runs"|PRIVATE_LABEL/.test(JSON.stringify(checklist)));
    await tab.reload();await get('load').setInputFiles(documentFile(checklist));await read('feedback','6 of 6');
    assert(await tick.isChecked());assert.equal(await get('note').inputValue(),'Private observations <img src=x>');
    await get('note').fill('Keep this');await get('load').setInputFiles(documentFile(checklist));await read('feedback','5 of 6');
    assert.equal(await get('note').inputValue(),'Keep this');
    await get('load').setInputFiles(documentFile(doc));await read('feedback','No notes changed.');
    await get('clips').setInputFiles(documentFile(doc));await read('quality','3 of 3');
    assert(await get('outcome').isHidden()&&await get('runs').isDisabled());
    const pick=(...files)=>get('files').setInputFiles(files.map((b,i)=>attachment(i+'.empire_replay',b)));
    await pick(a,a);await read('verdict','copies');
    await pick(a,card(3));await read('verdict','No compatible');
    await pick(b,a);await read('verdict','selected replays');
    await get('runs').check();await get('first').check();
    assert(await get('outcome').isHidden());
    await get('conditions').check();
    assert(await get('outcome').isVisible());
    const body=tab.locator('#observations tr');
    assert.equal(await body.count(),3);
    for(const row of await body.all())assert.match(await row.locator('td').last().textContent(),/^\+50/);
    await layouts(tab);
    await get('first').uncheck();
    assert.equal(await body.count(),0);
    await get('first').check();
    await get('clips').setInputFiles(attachment('bad.json',Buffer.from('x')));
    await read('quality','earlier timing');assert.equal(await body.count(),0);
    assert(!await get('conditions').isChecked()&&await get('runs').isDisabled());
    await get('clips').setInputFiles(documentFile({...doc,mediaPair:'indistinct'}));await read('quality','copies');
    await get('clips').setInputFiles(documentFile(doc));await read('quality','3 of 3');
    await tab.locator('#sets button').nth(1).click();
    assert.match(await say('verdict'),/Still need A/);assert(await get('choose').isDisabled());
    assert.match(await say('quality'),/No clip/);
    await tab.locator('#sets button').nth(2).click();
    assert.match(await say('verdict'),/One compatible/);
    await get('clips').setInputFiles(documentFile(doc));await read('quality','3 of 3');
    await get('runs').check();await get('reset').click();
    assert(await get('runs').isDisabled()&&!await get('runs').isChecked());
    assert.equal(await get('note').inputValue(),'Keep this');
    await go(model({...receipts,queue:[],results:[]},null,()=>false));
    assert(await get('save').isDisabled()&&await get('choose').isDisabled());
    assert.match(await say('paired'),/unavailable/);
    assert.equal(await get('plate').count(),0);assert.equal((await links()).length,2);
    assert.deepEqual(errors,[]);
    console.log('Evidence page • '+widths.length+' widths in empty and scored views, '+local.size+
      ' local links, private checklist round trip, copy rejection, setup selection, two silent film scans and three +50 ms fixture deltas.');
  }finally{
    try{await browser.close();}finally{for(const file of fixtures)fs.unlinkSync(file);}
  }
}
check().catch(e=>{console.error(e);process.exitCode=1;});
