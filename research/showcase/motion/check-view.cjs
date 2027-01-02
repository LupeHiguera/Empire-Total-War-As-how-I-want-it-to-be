'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {digest}=require('../../../coordination/variant.cjs');
const {home,save,readSource}=require('./build.cjs');
async function check(){
  const report=JSON.parse(fs.readFileSync(path.join(home,'report.json'),'utf8'));
  const {revision,pack}=readSource();
  assert.equal(report.revision,revision);assert.equal(report.pack,pack);
  assert.equal(report.page,digest(fs.readFileSync(path.join(home,'index.html'))));
  const exe=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(exe)?exe:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update']});
  try{
    const errors=[],requests=[];
    const tab=await browser.newPage({offline:true,viewport:{width:1320,height:870}});
    tab.on('pageerror',e=>errors.push(e.message));tab.on('request',r=>requests.push(r.url()));
    tab.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
    const $=s=>tab.locator(s),click=s=>$(s).click();
    tab.setDefaultTimeout(8500);
    const url=pathToFileURL(path.join(home,'index.html')).href;
    await tab.goto(url);
    await $('#loading').waitFor({state:'hidden'});
    assert.equal(await $('#revision').textContent(),'Build '+revision);
    const view=()=>$('#stage').screenshot();
    const frame=async()=>+(await $('#timeline').inputValue());
    save('still.png',await tab.screenshot({fullPage:true}));
    const still=await view();
    assert(still.length>45000);
    const style=await tab.addStyleTag({content:'#stage{position:fixed!important;top:0;left:0;z-index:20;width:720px!important;height:412px!important;min-height:412px!important;flex:none!important} #camera,#zoom{display:none!important}section{border-radius:0}'});
    await tab.waitForFunction(()=>document.getElementById('view').width===720);
    const cover=await view();assert.equal(cover.readUInt32BE(16),720);assert.equal(cover.readUInt32BE(20),412);
    save('cover.png',cover);await style.evaluate(node=>node.remove());
    const initial=await frame();
    await click('#next');assert.equal(await frame(),initial+1);
    await tab.keyboard.press('ArrowLeft');assert.equal(await frame(),initial);
    await click('#highlight');assert(!still.equals(await view()));
    await click('#strap');assert(await $('#highlight').isDisabled());
    const hidden=await view();assert(!still.equals(hidden));
    await click('#strap');await click('#highlight');await click('#props');
    assert(!hidden.equals(await view()));
    await click('[data-target=head]');
    await click('[data-yaw="35"]');
    save('close.png',await view());
    await click('[data-target=chest]');await click('[data-yaw="180"]');
    const back=await view();
    await click('#plus');assert(!back.equals(await view()));await click('#minus');
    const box=await $('#view').boundingBox(),x=box.x+box.width*.51,y=box.y+box.height*.45;
    await tab.mouse.move(x,y);await tab.mouse.down();await tab.mouse.move(x+80,y+35);await tab.mouse.up();
    assert.equal(await $('#camera button[aria-pressed=true]').count(),0);
    const turned=await view();assert(!back.equals(turned));
    await tab.mouse.wheel(0,-130);await tab.waitForTimeout(100);assert(!turned.equals(await view()));
    await click('#reset');await click('#props');
    for(const who of ['captain','ensign']){
      await click('[data-who='+who+']');
      assert.equal(await $('#names div:visible').count(),1);
      for(let i=0;i<6;i++){
        await click('[data-move="'+i+'"]');
        assert.equal(await frame(),0);
        const max=+(await $('#timeline').getAttribute('max'));assert(max>=10);
        await $('#timeline').fill(String(Math.floor(max/2)));assert.equal(await frame(),Math.floor(max/2));
        assert((await $('#guide').textContent()).length>30);
      }
    }
    await click('[data-who=both]');await click('[data-move="2"]');await click('#repeat');
    await $('#speed').selectOption('1');await click('#play');
    await tab.waitForFunction(()=>document.getElementById('play').textContent==='Play');
    assert.equal(await frame(),10);
    await click('[data-move="0"]');await click('#play');await tab.waitForTimeout(340);
    await tab.mouse.move(x,y);await tab.mouse.down();await tab.mouse.move(x-70,y-30);await tab.mouse.up();
    await click('#play');assert(await frame()>0);
    await click('#reset');
    for(const width of [1024,820,390,340]){
      await tab.setViewportSize({width,height:842});await tab.waitForTimeout(80);
      assert(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width);
      if(width===390)save('phone.png',await tab.screenshot({fullPage:true}));
    }
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[url]);
    console.log('Checked all 12 clips, both roles, playback, orbit, zoom, belt inspection, responsive widths and isolated local load.');
  }finally{await browser.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1});
