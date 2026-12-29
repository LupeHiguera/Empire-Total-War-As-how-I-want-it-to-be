'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {chromium}=require('playwright');
const {dir,views,write}=require('./build.cjs');
const {digest}=require('../../../coordination/variant.cjs');
async function inspect(){
  const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(chrome)?chrome:undefined,
    args:['--disable-gpu','--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio']});
  const errors=[],requests=[];
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1440,height:940},reducedMotion:'reduce'});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',x=>{if(x.type()==='error')errors.push(x.text())});
    page.on('requestfailed',r=>errors.push(r.url()));
    page.on('request',r=>requests.push(r.url()));
    page.setDefaultTimeout(5000);
    const url=pathToFileURL(path.join(dir,'index.html')).href;
    const r=JSON.parse(fs.readFileSync(path.join(dir,'report.json')));
    assert.equal(r.page,digest(fs.readFileSync(path.join(dir,'index.html'))));
    assert.equal(r.cover,digest(fs.readFileSync(path.join(dir,'comparison.png'))));
    assert.equal(r.caps,digest(fs.readFileSync(path.join(dir,'caps.png'))));
    assert.equal(r.inPack,false);
    await page.goto(url);
    const $$=s=>page.locator(s);
    const decode=()=>$$('figure img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())));
    await decode();
    assert.deepEqual(await $$('#caps img').evaluate(async img=>{
      await img.decode();return [img.naturalWidth,img.naturalHeight];
    }),[1680,1210]);
    const snapshot=async name=>{
      const raw=await page.screenshot();
      write(name,raw);
    };
    await snapshot('proof.png');
    const links=await $$('a').evaluateAll(list=>list.map(a=>a.href));
    for(const link of links){
      const u=new URL(link);
      if(u.protocol==='file:')assert(fs.statSync(fileURLToPath(u)).isFile());
      else assert(u.protocol==='https:'&&['commons.wikimedia.org','www.hhogman.se','sv.wikisource.org','sfhm.se'].includes(u.hostname),link);
    }
    let count=0;
    for(const coat of [1,2]){
      await $$('[data-coat="'+coat+'"]').click();
      for(const view of Object.keys(views)){
        await $$('[data-view="'+view+'"]').click();await decode();
        assert.equal(await $$('button[aria-pressed=true]').count(),3);
        for(const variant of ['a','b']){
          const name='coat'+coat+'-'+view+'-'+variant+'.webp';
          assert.equal(await $$('#'+variant).getAttribute('src'),name);
          assert.equal(r.files[name],digest(fs.readFileSync(path.join(dir,name))));
          count++;
        }
        assert.notEqual(r.files['coat'+coat+'-'+view+'-a.webp'],r.files['coat'+coat+'-'+view+'-b.webp']);
      }
    }
    assert.equal(Object.keys(r.files).length,count);
    for(const w of [3840,1600,1280,1024,1001,912,769,690,540,390,350,320]){
      await page.setViewportSize({width:w,height:w<600?820:970});
      for(const mode of ['pair','split']){
        await $$('[data-mode="'+mode+'"]').click();
        const info=await page.evaluate(()=>{
          const box=s=>document.querySelector(s).getBoundingClientRect(),a=box('#a'),b=box('#b');
          return {overflow:document.documentElement.scrollWidth-innerWidth,align:a.y-b.y,offset:b.x-a.x,width:a.width,slider:!document.getElementById('slide').hidden};
        });
        assert(info.overflow<=0&&Math.abs(info.align)<1,w+' '+JSON.stringify(info));
        assert.equal(info.slider,mode==='split');
        if(mode==='pair')assert(info.offset>=info.width);else assert.equal(info.offset,0);
      }
    }
    for(const [key,value] of [['Home',0],['ArrowRight',1],['End',100],['ArrowLeft',99]]){
      await $$('#slider').press(key);
      assert.equal(await $$('#pair').evaluate(el=>el.style.getPropertyValue('--wipe')),value+'%');
    }
    await page.setViewportSize({width:390,height:844});
    await page.reload();await decode();
    await page.evaluate(()=>window.scrollTo(0,0));
    await snapshot('mobile.png');
    assert.deepEqual(errors,[]);
    assert(requests.every(s=>s.startsWith('file:')));
    assert.equal(count,24);
    console.log(r.revision,'• 24 coat views, 6 cap views, two layouts at 12 widths, keyboard wipe and offline links passed.');
  }finally{await browser.close()}
}
if(require.main===module)inspect().catch(e=>{console.error(e);process.exitCode=1});
module.exports={inspect};
