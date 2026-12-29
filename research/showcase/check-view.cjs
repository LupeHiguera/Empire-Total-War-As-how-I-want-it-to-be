'use strict';
// All audio playback tests are muted inside an isolated, offline headless browser.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {fileURLToPath,pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {build,room,workshops}=require('./gallery.cjs');
async function check(){
  const template=fs.readFileSync(path.join(__dirname,'view.html'),'utf8');
  const standalone=workshops(template,()=>false);
  assert(!standalone.includes('../naval/')&&!standalone.includes('../sound/')&&!standalone.includes('../animation/under-fire/'));
  assert(standalone.includes('grenadiers/index.html')&&standalone.includes('../melee/pair/index.html'));
  const missingArt=workshops(template,k=>!k.endsWith('Under-fire.png'));
  assert(!missingArt.includes('Under-fire.html')&&missingArt.includes('Gunnery.html'));
  assert.throws(()=>workshops('<a data-workshop href="../../outside">X</a>',()=>true));
  const result=build();
  const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(chrome)?chrome:undefined,
    args:['--disable-gpu','--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio']});
  const errors=[];
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1440,height:900},reducedMotion:'reduce'});
    const $=s=>page.locator(s);
    page.setDefaultTimeout(7000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    page.on('requestfailed',r=>{if(!r.url().includes('/audio/')||!r.failure()?.errorText?.includes('ABORTED'))errors.push(r.url())});
    const url=pathToFileURL(path.join(room,'index.html')).href;
    await page.goto(url);
    const snap=async(name)=>{
      await page.waitForTimeout(75);
      await page.screenshot({path:path.join(room,name+'.png')});
    };
    const scroll=id=>page.evaluate(id=>document.getElementById(id).scrollIntoView(),id);
    const src=async(id,end)=>{
      await $(id).evaluate(img=>img.decode());
      assert((await $(id).getAttribute('src')).endsWith(end),end);
    };
    const numbers=async id=>$(id).evaluate(el=>{const r=el.getBoundingClientRect();return [r.left,r.right,r.width,r.height]});
    const trigger=async(id,n)=>$(id).evaluate((x,n)=>{x.value=n;x.dispatchEvent(new Event('input',{bubbles:true}))},n);
    await snap('preview');
    const links=await page.locator('a').evaluateAll(nodes=>nodes.map(n=>n.href));
    for(const link of links){
      const u=new URL(link);
      if(u.protocol==='https:')continue;
      assert.equal(u.protocol,'file:');
      assert(fs.statSync(fileURLToPath(u)).isFile(),link);
      if(link.startsWith(url+'#'))assert.equal(await $(u.hash).count(),1,link);
    }
    assert(await $('#audio').evaluate(a=>a.paused&&a.volume===.35));
    await $('#full').click();assert(await $('#plateView').isVisible());
    await page.keyboard.press('Escape');assert(!await $('#plateView').isVisible());
    await $('#call').click();await page.waitForFunction(()=>!document.getElementById('audio').paused);
    await $('#call').click();assert(await $('#audio').evaluate(a=>a.paused));
    assert.equal(await $('#soundName').textContent(),'Advance');
    await $('a[href="#muster"].button').click();
    assert.equal(await $('#name').textContent(),'Corporal');
    await snap('muster');
    for(const {id,start} of result.roles){
      await $('[data-id="'+id+'"]').click();
      await src('#body',id+'-spin-'+String(start).padStart(2,'0')+'.webp');
      assert.equal(await $('#coatLink').isVisible(),id==='gren');
      assert.equal(await $('#headLink').isVisible(),id!=='gren');
      await $('[data-view="kit"]').click();await src('#body',id+'-kit.webp');
      await $('[data-view="detail"]').click();await src('#body',id+'-detail.webp');
      await $('[data-view="spin"]').click();
      await $('#left').click();
      assert.equal(+await $('#angle').inputValue(),(start+23)%24);
      await $('#right').click();
      assert.equal(+await $('#angle').inputValue(),start);
      await trigger('#angle',0);await src('#body',id+'-spin-00.webp');
      const box=await $('#stage').boundingBox();
      if(id==='captain'){
        const x=box.x+box.width*.3,y=box.y+box.height*.6;
        await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+120,y,{steps:4});await page.mouse.up();
        assert(+await $('#angle').inputValue()!==0);
      }
    }
    const spins=await page.evaluate(async()=>{
      const data=JSON.parse(document.getElementById('data').textContent);
      let tested=0;
      for(const r of data.roles)for(let n=0;n<data.steps;n+=6){
        const batch=Array.from({length:6},async(_,i)=>{
          const im=new Image();im.src='studio/'+r.id+'-spin-'+String(i+n).padStart(2,'0')+'.webp';
          await im.decode();
          if(im.naturalWidth!==624||im.naturalHeight!==976)throw Error(im.src);
          tested++;
        });
        await Promise.all(batch);
      }
      return tested;
    });
    assert.equal(spins,216);
    await scroll('field');await snap('field');
    for(const {year,cards} of result.formations){
      await $('[data-year="'+year+'"]').click();
      assert.equal(await $('#cards button').count(),6);
      for(const [i,c] of cards.entries()){
        const button=$('#cards button').nth(i);
        await button.click();
        const card=button.locator('img');
        assert.equal(await card.getAttribute('src'),'studio/card-'+year+'-'+(i+1)+'.png');
        assert.deepEqual(await card.evaluate(async im=>{await im.decode();return [im.naturalWidth,im.naturalHeight]}),[280,300]);
        assert.equal(await $('#cardName').textContent(),c.role);
        assert((await $('#strength').textContent()).includes(c.men+' men in '+c.files+' files'));
        assert((await $('#drill').getAttribute('href')).includes('year='+year));
        assert((await $('#tactics').getAttribute('href')).includes('year='+year));
        assert.equal(await $('#files span.here').count(),1);
        assert.equal(await $('#cards button[aria-pressed=true]').count(),1);
      }
      await $('#toMember').click();assert.equal(await $('#name').textContent(),year===1712?'Musketeer':'Grenadier');
    }
    await scroll('motion');await snap('motion');
    for(const cam of ['broad','detail']){
      await $('[data-camera="'+cam+'"]').click();
      for(const n of [0,15,40]){
        await $('[data-frame="'+n+'"]').click();
        await src('#pose',cam+'-'+String(n).padStart(2,'0')+'.png');
      }
    }
    await trigger('#seek',23);await src('#pose','detail-23.png');
    await $('#speed').selectOption('1');await $('#animate').click();
    await page.waitForFunction(()=>document.getElementById('seek').value==='40');
    await $('#filmToggle').click();await page.waitForTimeout(165);await $('#filmToggle').click();
    assert(+await $('#seek').inputValue()<40);
    await scroll('sound');await snap('sound');
    for(const family of ['Orders','Gunfire','Steel']){
      await $('[data-family="'+family+'"]').click();
      const groups=result.sound.filter(t=>t.section===family);
      assert.equal(await $('#tracks button').count(),groups.length);
      for(const group of groups){
        await $('[data-track="'+group.label+'"]').click();assert.equal(await $('#takes button').count(),group.clips.length);
        assert.equal(await $('#audio').getAttribute('src'),group.clips[0].src);
        await $('#takes button').last().click();
        await page.waitForFunction(()=>document.getElementById('audio').readyState>=2);
        assert.equal(await $('#audio').getAttribute('src'),group.clips.at(-1).src);
        await $('#audio').evaluate(a=>a.pause());
      }
    }
    await trigger('#volume',19);assert(await $('#audio').evaluate(a=>a.volume===.19));
    const count=await page.evaluate(async()=>{
      const choices=JSON.parse(document.getElementById('data').textContent).sound.flatMap(t=>t.clips);
      for(const {src} of choices){
        const a=new Audio();a.muted=true;
        await new Promise((resolve,reject)=>{
          const timeout=setTimeout(()=>reject(new Error('Audio timeout '+src)),5000);
          a.oncanplay=()=>{clearTimeout(timeout);resolve()};
          a.onerror=()=>{clearTimeout(timeout);reject(new Error(src))};a.src=src;
        });
        if(!Number.isFinite(a.duration)||a.duration<=0)throw new Error(src);
        a.removeAttribute('src');a.load();
      }
      return choices.length;
    });
    assert.equal(count,141);
    await scroll('workshop');await snap('workshop');
    await page.evaluate(async()=>{for(const img of document.images){img.loading='eager';await img.decode()}});
    for(const width of [3840,1920,1440,1170,1024,931,810,724,720,520,390,360,320]){
      await page.setViewportSize({width,height:width<800?844:940});
      await page.evaluate(()=>window.scrollTo(0,0));await page.waitForTimeout(50);
      assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1),'Page overflow '+width);
      for(const id of ['header .brand','#picker','#muster .tabs','#cards','#tracks','.player','.studies','#filmToggle','#field .tabs','#turnbar','.edition','nav']){
        const [l,r]=await numbers(id);
        assert(l>=-1&&r<=width+1,id+' exceeds bounds at '+width+'px by '+[l,r]);
      }
      if(width===390){
        await snap('mobile');await scroll('muster');await snap('muster-phone');
        await scroll('field');await snap('field-phone');await scroll('sound');await snap('sound-phone');
      }
    }
    assert.deepEqual(errors,[]);
    console.log('Gallery passed • 216 rotation views, 12 battle cards, 141 audio clips, two motion cameras, all local links and 13 viewport widths.');
  }finally{await browser.close()}
}
if(require.main===module)check().catch(e=>{console.error(e);process.exitCode=1});
module.exports={check};
