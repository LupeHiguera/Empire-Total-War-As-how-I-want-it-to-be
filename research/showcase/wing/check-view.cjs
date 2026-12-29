'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {digest}=require('../../../coordination/variant.cjs');
const {home,save}=require('./build.cjs');
async function check(){
  const read=name=>fs.readFileSync(path.join(home,name));
  const report=JSON.parse(read('report.json'));
  assert.equal(report.page,digest(read('index.html')));
  const chrome=process.env.CHROME_PATH||process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(chrome)?chrome:undefined,
    env:{...process.env,TEMP:home,TMP:home,TMPDIR:home},
    args:['--disable-background-networking','--disable-sync','--disable-component-update','--use-angle=swiftshader','--mute-audio']});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1350,height:900}});
    page.setDefaultTimeout(14000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())});
    await page.goto(pathToFileURL(path.join(home,'index.html')).href);
    await page.waitForSelector('#view[data-rendered="48"]');
    const at=s=>page.locator(s),click=s=>at(s).click(),text=s=>at(s).textContent();
    const view=at('#view'),key=k=>page.keyboard.press(k);
    const pressed=async s=>assert.equal(await at(s).getAttribute('aria-pressed'),'true',s);
    const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    // Read the actual WebGL colour buffer so a changed label or hover state
    // cannot pass the test on its own.
    const pixels=()=>page.evaluate(()=>{
      frame();
      const buf=new Uint8Array(canvas.width*canvas.height*4);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,buf);
      if(gl.getError()!==gl.NO_ERROR)throw Error('Cannot read formation pixels');
      let sum=2166136261,blue=0;
      for(let i=0;i<buf.length;i+=4){
        sum=Math.imul(sum^((buf[i]<<16)+(buf[i+1]<<8)+buf[i+2]),16777619);
        if(buf[i+2]>buf[i]+30&&buf[i+2]>buf[i+1]+12)blue++;
      }
      if(blue<300)throw Error('Missing blue coat pixels');
      return sum;
    });
    async function photograph(name){
      await page.mouse.move(0,0);await settle();
      const style=await page.addStyleTag({content:'#tools,#zooms{display:none!important}'});
      try{save(name,await at('#stage').screenshot())}finally{await style.evaluate(el=>el.remove())}
    }
    assert.equal(await view.getAttribute('data-revision'),report.revision);
    assert.equal(await at('[data-file]').count(),16);
    assert.equal(await at('a[href="../grenadiers/index.html#caps"]').count(),1);
    assert(fs.readFileSync(path.join(home,'../grenadiers/index.html'),'utf8').includes('id="caps"'));
    assert.match(await text('#dimensions'),/12\.75 × 4\.00 game units/);
    await pressed('[data-coat=A]');await pressed('[data-camera=wing]');await pressed('[data-hat="1"]');
    await settle();save('review.png',await page.screenshot({fullPage:true}));
    await photograph('original.png');
    const whole=await pixels();
    await click('[data-camera=line]');const a=await pixels();assert.notEqual(a,whole);
    await key('b');await pressed('[data-coat=B]');assert.match(await text('#treatment'),/STUDY ONLY/);
    const b=await pixels();assert.notEqual(a,b);await photograph('cover.png');
    await key('a');assert.equal(await pixels(),a);
    await click('[data-coat=B]');assert.equal(await pixels(),b);
    await click('[data-camera=top]');await photograph('overview.png');
    await click('[data-camera=coat]');const first=await pixels();
    await click('[data-hat="2"]');assert.notEqual(await pixels(),first);
    await click('[data-hat="1"]');assert.equal(await pixels(),first);
    const ranks=new Set();
    for(let i=0;i<3;i++){
      await click('[data-row="'+i+'"]');await click('[data-file="11"]');
      ranks.add(await pixels());assert.equal(await view.getAttribute('data-rendered'),'16');
      assert.equal(await text('#count'),'File 12 · Rank '+(i+1));
      const s=report.seats[16*i+11];
      assert.equal(await text('#person'),'Original head 0'+s.head+' · Coat pattern 0'+s.coat+' · Cap 01');
    }
    assert.equal(ranks.size,3);
    await click('[data-row="-1"]');await click('[data-camera=wing]');await click('[data-coat=A]');
    assert.equal(await pixels(),whole);
    const box=await view.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+64,y+17);await page.mouse.up();
    assert.notEqual(await pixels(),whole);
    await view.focus();await key('Home');assert.equal(await pixels(),whole);
    await key('=');assert.notEqual(await pixels(),whole);
    await click('#zoomreset');assert.equal(await pixels(),whole);
    const sizes=[[3840,2160],[1920,1080],[1280,720],[980,840],[768,1024],[430,866],[390,844],[320,660]];
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height});await click('[data-camera=wing]');await settle();
      const layout=await page.evaluate(()=>({
        w:document.documentElement.scrollWidth,render:canvas.width*canvas.height,
        bad:[...document.querySelectorAll('button')].filter(el=>{
          if(!el.offsetWidth)return false;
          const box=el.getBoundingClientRect();return box.x<-.5||box.right>innerWidth+.5;
        }).map(el=>el.textContent)
      }));
      assert(layout.w<=width&&layout.render>50000&&layout.render<3404000,JSON.stringify({width,...layout}));
      assert.deepEqual(layout.bad,[]);assert.equal(await view.getAttribute('data-rendered'),'48');
      if(width===390)save('phone.png',await page.screenshot({fullPage:true}));
    }
    assert.deepEqual(errors,[]);
    console.log('Wing passed. Both coats, two caps, three ranks, file selection, rotation, reset and eight viewport sizes. No external requests.');
  }finally{await browser.close()}
}
if(require.main===module)check().catch(e=>{console.error(e);process.exitCode=1});
