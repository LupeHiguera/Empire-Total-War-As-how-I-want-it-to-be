'use strict';
// Local only. Draw and encode a geometric target here, then open that one
// in-memory film through the viewer. No recorded battle or user file.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const {film}=require('./test-film.cjs'),fx=require('./fixture.js');
const root=path.resolve(__dirname,'../../local/coordination');
const page=pathToFileURL(path.join(__dirname,'index.html')).href;
const widths=[320,360,390,430,600,768,810,811,940,1024,1280,1440,1920,3840];
async function run(){
  const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(chrome)?chrome:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio']});
  const preview=process.argv.includes('--preview');
  if(preview)fs.mkdirSync(root,{recursive:true});
  try{
    const tab=await browser.newPage({offline:true,viewport:{width:1440,height:960}});
    tab.setDefaultTimeout(10000);
    const errors=[];
    tab.on('pageerror',e=>errors.push(e.message));
    tab.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,140));});
    tab.on('request',r=>{if(!/^(file|blob):/.test(r.url()))errors.push('Unexpected network request');});
    const get=id=>tab.locator('#'+id),say=id=>get(id).innerText();
    const panel=get('motionPanel'),status=()=>say('motionStatus');
    async function read(){
      const ready=tab.waitForEvent('download');
      await get('export').click();
      const file=await ready;
      try{return JSON.parse(fs.readFileSync(await file.path(),'utf8'));}finally{await file.delete();}
    }
    async function layout(name){
      for(const width of widths){
        await tab.setViewportSize({width,height:960});
        const bad=await tab.evaluate(()=>{
          const nodes=document.querySelectorAll('#motionPanel,#motionPanel button,.motion-grid,.motion-pair,figcaption,.motion-copy,#motionReading');
          const overflow=[...nodes].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1)
            .map(n=>n.id||n.tagName);
          if(document.documentElement.scrollWidth>innerWidth)overflow.push('page');
          return overflow;
        });
        assert.deepEqual(bad,[],name+' • '+width+' px • '+bad.join(', '));
        if(preview&&[390,1440].includes(width))await panel.screenshot({path:path.join(root,'deck-'+name+'-'+width+'.png')});
      }
      await tab.setViewportSize({width:1440,height:960});
    }
    await tab.goto(page+'#drift');
    assert(await panel.isVisible());
    assert.equal(await get('b').getAttribute('aria-pressed'),'true');
    assert.match(await status(),/Middle box · check Upper/);
    assert.match(await say('motionDistance'),/30 px down/);
    await layout('motion');
    await get('motionGuides').click();
    assert.equal(await get('motionGuides').getAttribute('aria-pressed'),'false');
    // Removing all indicators must show exactly the sampled pixels, even
    // where the box lines and labels covered a fitting.
    assert(await tab.evaluate(()=>{
      const fx=contactFixture;
      return ['motionStart','motionNow'].every((id,i)=>{
        const c=document.getElementById(id),ctx=c.getContext('2d'),data=ctx.getImageData(0,0,c.width,c.height).data;
        const original=fx.field('decks',i?fx.drift.last:0,'drift');
        for(let y=0;y<112;y++)for(let x=0;x<96;x++){
          const a=4*(fx.w*(8+y)+71+x),b=4*((4*y+1)*c.width+x*4+1);
          for(let k=0;k<4;k++)if(data[b+k]!==original[a+k])return false;
        }
        return true;
      });
    }));
    const untouched=await read();
    assert.deepEqual(untouched.b.reviews,['uncertain','uncertain']);
    assert.equal(untouched.b.example,'drift');
    assert(!JSON.stringify(untouched).match(/landmark|motionStart|pins|plate\.webm|data:image|auto":/));
    await get('motionEarly').click();assert.match(await status(),/Still inside Upper/);
    assert.equal(await get('motionGuides').getAttribute('aria-pressed'),'true');
    await get('motionLate').click();assert.match(await status(),/check Upper/);
    await get('a').click();assert.match(await status(),/Still inside Upper/);
    await get('b').click();
    await get('motionStart').press('Enter');
    assert.match(await status(),/other image/);
    await get('motionNow').press('Enter');
    assert.match(await say('motionDistance'),/Your markers · 30 px down/);
    await get('motionNow').press('ArrowUp');
    assert.match(await say('motionDistance'),/29 px down/);
    await get('motionStart').press('ArrowRight');
    assert.match(await say('motionDistance'),/1 px left/);
    assert.deepEqual(await read(),untouched);
    await get('motionReset').click();
    assert(await get('motionReset').isDisabled());
    for(const id of ['motionStart','motionNow']){
      await get(id).scrollIntoViewIfNeeded();
      const rect=await get(id).boundingBox();
      await get(id).click({position:{x:rect.width*.4,y:rect.height*.6}});
    }
    assert.match(await status(),/Still inside Middle/);
    assert.match(await say('motionDistance'),/Your markers/);
    await get('motionReset').click();assert.match(await status(),/check Upper/);
    await get('reverse').click();assert(await panel.isHidden());
    assert.equal(await get('motionStart').evaluate(c=>c.width),1);
    await get('mode').selectOption('ranks');assert(await panel.isHidden());

    await tab.goto('about:blank');
    await tab.goto(page+'#decks');
    const encoded=await tab.evaluate(()=>{
      const f=contactFixture,canvas=document.createElement('canvas');
      canvas.width=f.w;canvas.height=f.h;
      const ctx=canvas.getContext('2d');
      return Array.from({length:f.drift.frames},(_,i)=>{
        ctx.putImageData(new ImageData(f.field('decks',i,'drift'),f.w,f.h),0,0);
        return canvas.toDataURL('image/webp',.95);
      });
    });
    const body=film(encoded,fx.w,fx.h);
    await get('file').setInputFiles({name:'plate.webm',mimeType:'video/webm',buffer:body});
    await tab.waitForFunction(()=>!document.querySelector('#file').disabled);
    await get('length').fill('1.55');await get('scan').click();
    await tab.waitForFunction(()=>document.querySelector('#halt').hidden);
    assert.match(await say('status'),/Completed/);
    assert.equal(await tab.locator('#events button').count(),2);
    await tab.locator('#events button').last().click();
    assert(await get('motionSteps').isHidden());
    assert.match(await status(),/Middle box · check Upper/);
    assert.match(await say('motionDistance'),/30 px down/);
    await layout('film');
    await get('motionNow').press('Enter');
    const exported=await read();
    assert.equal(exported.a.source,'video');
    assert.equal(exported.a.result.gaps.length,0);
    assert.deepEqual(exported.a.result.events.map(e=>[e.area,e.at]),[[0,300],[1,1300]]);
    assert.deepEqual(exported.a.reviews,['uncertain','uncertain']);
    assert(!JSON.stringify(exported).match(/landmark|motionStart|pins|plate\.webm|data:image|auto":/));
    await get('scan').click();assert(await panel.evaluate(p=>p.inert));
    await get('halt').click();
    assert.match(await status(),/other image/);
    await get('b').click();assert(await panel.isHidden());
    await get('a').click();assert.match(await status(),/other image/);
    await get('motionReset').click();
    await get('light').selectOption('both');
    assert(await panel.isHidden());
    assert.deepEqual(errors,[]);
    console.log('Deck viewer • '+widths.length+' widths in practice and with a silent WebM, 30 px recovered, '+
      'manual and keyboard checks, cancellation, replacement, private crops and unchanged evidence.');
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
