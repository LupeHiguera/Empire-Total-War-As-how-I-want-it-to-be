'use strict';
// Run on the local self-contained page. No profile, game window or server.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

const folder=path.resolve(__dirname,'../../../local/melee/thrust');
const file=pathToFileURL(path.join(folder,'index.html')).href;
const guide=pathToFileURL(path.join(__dirname,'README.md')).href;
const widths=[320,350,360,390,410,411,480,570,571,640,768,850,851,901,1024,1100,1240,1366,1440,1680,1800,1920,2560,3840];
const preview=process.argv.includes('--preview');
const stamp=t=>(t/1000).toFixed(Number.isInteger(t)?3:4)+' s';
const dist=x=>x.toFixed(1)+' mm';

async function run(){
  assert.equal(fs.realpathSync(folder),folder);
  const report=JSON.parse(fs.readFileSync(path.join(folder,'report.json'),'utf8'));
  const browser=await chromium.launch({
    headless:true,
    executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args:['--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio']
  });
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1440,height:1040}});
    page.setDefaultTimeout(4500);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,140));});
    page.on('request',r=>{if(r.url().split('#')[0]!==file)errors.push('Unexpected request');});
    const el=s=>page.locator(s);
    const click=s=>el(s).click();
    const read=s=>el(s).textContent();
    const selected=name=>page.waitForFunction(id=>document.getElementById(id+'Tab').getAttribute('aria-pressed')==='true',name);
    const rest=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const checkTime=async t=>{
      assert.equal(await read('#time'),stamp(t));
      assert.equal(+await el('#scrub').inputValue(),t);
      assert.equal(await el('#scrub').getAttribute('aria-valuetext'),stamp(t));
    };
    const jump=t=>click('button[data-t="'+t+'"]');
    const measure=selector=>el(selector).evaluate(canvas=>{
      // Compare pixels across states in this same browser, without a platform-specific reference image.
      const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      let signature=0,painted=0,amber=0;
      for(let i=0;i<pixels.length;i+=4){
        if(pixels[i+3]){
          painted++;
          signature=(Math.imul(signature,31)+pixels[i]+256*pixels[i+1]+65536*pixels[i+2])>>>0;
          if(pixels[i]===245&&pixels[i+1]===180&&pixels[i+2]===109&&pixels[i+3]===255)amber++;
        }
      }
      return {signature,painted,amber};
    });
    async function options(key,values,canvas){
      const prints=new Set();
      for(const val of values){
        const selector='[data-'+key+'="'+val+'"]';
        await click(selector);
        assert.equal(await el(selector).getAttribute('aria-pressed'),'true');
        assert.equal(await el('[data-'+key+'][aria-pressed="true"]').count(),1);
        const print=await measure(canvas);
        assert(print.painted>500);
        prints.add(print.signature);
      }
      assert.equal(prints.size,values.length,key+' should change the drawing');
    }
    async function layouts(name,ms){
      await page.goto(file+'#'+name);
      await selected(name);
      await checkTime(ms);
      assert.equal(await read('#play'),'Play');
      assert.equal(await el('#scrub').getAttribute('max'),name==='coat'?'500':'2000');
      assert.equal(await el('#scrub').getAttribute('step'),'2.5');
      for(const width of widths){
        await page.setViewportSize({width,height:width<600?844:1040});
        await rest();
        const stats=await page.evaluate(start=>{
          window.scrollTo(0,0);
          const slider=document.getElementById('scrub'),tops=[],bad=new Set();
          for(const t of [0,112.5,200,250,400,500,625,687.5,730,975,1252.5,2000,start]){
            if(t>+slider.max)continue;
            slider.value=String(t);
            slider.dispatchEvent(new Event('input'));
            tops.push(slider.getBoundingClientRect().top);
            for(const e of document.querySelectorAll('button,.meter,.head,.line,.metric,.note,select,.read')){
              if(e.clientWidth>0&&e.scrollWidth>e.clientWidth+1)bad.add(e.id||e.className);
            }
          }
          const sizes=['figure','scope','chart'].map(id=>document.getElementById(id).getBoundingClientRect());
          return {over:document.documentElement.scrollWidth-innerWidth,bad:[...bad],
            jump:Math.max(...tops)-Math.min(...tops),sizes:sizes.map(r=>[r.width,r.height])};
        },ms);
        const msg=name+' at '+width+' px '+JSON.stringify(stats);
        assert(stats.over<=0&&stats.jump<=1&&stats.bad.length===0,msg);
        for(const [j,[w,h]] of stats.sizes.entries())assert(w>=180&&h>=[200,145,30][j],msg);
        if(preview&&(width===1440||width===390)){
          const output=path.join(folder,name+'-'+width+'.png');
          if(fs.existsSync(output)){
            const st=fs.lstatSync(output);
            assert(st.isFile()&&st.nlink===1);
          }
          const shot=await page.screenshot({fullPage:true});
          assert(shot.length>12000);
          fs.writeFileSync(output,shot);
        }
      }
      await page.setViewportSize({width:1440,height:1040});
      await rest();
      await checkTime(ms);
    }

    await page.goto(file);
    await checkTime(975);
    assert.equal(await el('footer a').evaluate(e=>e.href),guide);
    assert(fs.statSync(path.join(__dirname,'README.md')).isFile());
    assert.deepEqual(await el('#trial').evaluate(e=>JSON.parse(e.textContent)),report);
    await layouts('arm',975);
    for(const k of ['A','B']){
      const take=report[k.toLowerCase()];
      assert.equal(await read('#grip'+k),take.grip[390].toFixed(2));
      assert.equal(await read('#angle'+k),take.summary.rotation.value.toFixed(1)+'°');
      assert.equal(await read('#slip'+k),take.summary.grip.value.toFixed(2)+' mm');
    }
    await jump(450);
    await checkTime(450);
    await options('take',['a','b','both'],'#figure');
    await options('plane',['top','side'],'#scope');
    await jump(730);
    assert.match(await read('#hint'),/impact cue/);
    await el('#scrub').press('End');
    await checkTime(2000);
    assert(await el('#next').isDisabled());
    await el('#scrub').press('Home');
    await checkTime(0);
    assert(await el('#prev').isDisabled());
    await el('#scrub').press('ArrowRight');
    await checkTime(2.5);
    await el('#scrub').blur();
    await page.keyboard.press('ArrowRight');
    await checkTime(52.5);
    await click('#prev');
    await checkTime(2.5);
    await click('#next');
    await checkTime(52.5);

    await layouts('coat',250);
    assert.equal(await read('#minCoat'),'7.62 mm');
    assert.equal(await read('#coatB'),'0.00');
    assert.equal(await read('#coatC'),'7.62');
    const collision=await measure('#scope');
    await options('stock',['b','c','both'],'#figure');
    for(const t of [0,112.5,250,400,500]){
      await jump(t);
      await checkTime(t);
      const n=report.coat.series[t/2.5].n;
      assert((await read('#coatHint')).includes('In B, '+n+' of 96 pairs touch.'));
      assert((await el('#scope').getAttribute('aria-label')).startsWith(n+' of 96 '));
      if(!n)assert(collision.amber>(await measure('#scope')).amber+96);
    }
    await el('#speed').selectOption('1');
    await jump(400);
    await click('#play');
    await page.waitForFunction(()=>document.getElementById('scrub').value==='500'&&document.getElementById('play').textContent==='Play');
    await checkTime(500);
    await el('#speed').selectOption('.125');
    await click('#play');
    await page.waitForFunction(()=>+document.getElementById('scrub').value<500&&document.getElementById('play').textContent==='Pause');
    await click('#armTab');
    await selected('arm');
    await checkTime(975);
    assert.equal(await read('#play'),'Play');
    await el('#speed').selectOption('.25');

    await layouts('guard',0);
    assert.equal(await read('#touchA'),'36');
    const uniform=path.resolve(__dirname,'../../showcase/grenadiers/README.md');
    assert(fs.statSync(uniform).isFile());
    assert.equal(await el('#guardDetail a').last().evaluate(e=>e.href),pathToFileURL(uniform).href);
    assert.equal(await el('#stageLink a').count(),Number(Boolean(report.studio)));
    if(report.studio){
      assert.equal(await el('#stageLink a').getAttribute('href'),'guard.html');
      assert.equal(await el('#dressLink a').getAttribute('href'),'guard.html?view=coat&dress=compare');
      const bytes=fs.readFileSync(path.join(folder,'guard.html'));
      assert.equal(require('../../../coordination/variant.cjs').digest(bytes),report.studio.html);
    }
    await options('guard',['a','d','both'],'#figure');
    let hit;
    for(const t of [0,250,730,1450,2000]){
      await click('[data-moment="'+t+'"]');
      await checkTime(t);
      const row=report.guard.series[t/2.5];
      assert.equal(await read('#touchA'),String(row.n));
      assert((await read('#guardHint')).includes('C touches '+row.c+' of 48.'));
      assert((await el('#scope').getAttribute('aria-label')).startsWith(row.n+' of 48 '));
      if(t===250)hit=(await measure('#scope')).amber;
      if(t===730)assert(hit>(await measure('#scope')).amber+48);
    }
    await click('#guardTab');
    await checkTime(0);

    await layouts('fit',730);
    await options('plane',['top','side'],'#scope');
    await options('blade',[1,2,3],'#figure');
    for(const [i,p] of report.points.entries()){
      if(!i)continue;
      await click('[data-blade="'+i+'"]');
      await jump(730);
      assert.equal(await read('#distance'),p.error.toFixed(1));
      await click('#closest');
      await checkTime(p.closest.ms);
      assert.equal(await read('#distance'),p.closest.value.toFixed(1));
    }
    assert.equal(await el('#aim option').count(),6);
    for(const fit of report.fits){
      await el('#aim').selectOption(fit.key);
      assert.deepEqual(await el('#bars b').allTextContents(),fit.residuals.map(dist));
      assert((await read('#shaftRoom')).includes(dist(fit.room)));
      const text=await read('#cost');
      assert(text.length>30&&!text.includes('undefined'));
      if(fit.yaw)assert(text.includes(dist(fit.pure)));
    }
    await click('#about');
    assert(await el('#method').evaluate(e=>e.open));
    for(const f of report.receipts)assert((await read('#files')).includes(f.sha256.slice(0,12)));
    assert((await read('#exhibit')).includes(report.showcase?'exhibition checked':'no exhibition manifest'));
    assert.deepEqual(errors,[]);
    console.log('Thrust viewer • '+widths.length+' widths × 4 studies, playback and keyboard, line and grenadier contact, arm and blade drawings, 6 fits, no external requests'+(preview?', 8 private previews.':'.'));
  }finally{
    await browser.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
