'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {digest}=require('../../../coordination/variant.cjs');
const folder=path.resolve(__dirname,'../../../local/melee/thrust');
const file=name=>path.join(folder,name);
const preview=process.argv.includes('--preview');
const widths=[320,360,390,430,520,620,760,761,900,1024,1100,1280,1366,1440,1920,2560,3840];

async function run(){
  assert.equal(fs.realpathSync(folder),folder);
  const proof=JSON.parse(fs.readFileSync(file('report.json'),'utf8'));
  if(!proof.studio){
    assert(!fs.readFileSync(file('index.html'),'utf8').includes('"studio":{'));
    console.log('No verified local exhibition dressing. The measured comparison stays available.');
    return;
  }
  const os=require('node:os');
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL);}catch{}
  assert.equal(proof.studio.html,digest(fs.readFileSync(file('guard.html'))));
  assert.deepEqual(proof.studio.shown,[proof.receipts[0].motion,proof.receipts[3].motion]);
  assert.deepEqual(proof.studio.crossings,[194,0]);
  const exe=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(exe)?exe:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio','--use-angle=swiftshader']});
  try{
    const errors=[],requests=[],page=await browser.newPage({offline:true,viewport:{width:1440,height:1000}});
    page.setDefaultTimeout(8500);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',req=>requests.push(req.url().split(/[?#]/)[0]));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,160));});
    const viewer=pathToFileURL(file('guard.html')).href;
    const index=pathToFileURL(file('index.html')).href;
    const el=s=>page.locator(s),click=s=>el(s).click(),text=s=>el(s).textContent();
    const press=async(key,v)=>{
      const selector='[data-'+key+'="'+v+'"]';
      await click(selector);
      if(key!=='t')assert.equal(await el(selector).getAttribute('aria-pressed'),'true');
    };
    const rest=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const ready=async()=>{
      await el('#loading').waitFor({state:'hidden'});
      await el('#view').waitFor({state:'visible'});
      await rest();
    };
    const checkTime=async t=>{
      assert.equal(+await el('#timeline').inputValue(),t);
      assert.equal(await text('#clock'),(t/1000).toFixed(3)+' s');
      assert.equal(await text('#kind'),t%50?'Interpolated':'Stored pose');
    };
    const snap=async name=>{
      if(!preview)return;
      assert(['guard-3d','guard-hip','guard-coats','guard-cap','guard-mobile'].includes(name));
      const out=file(name+'.png');
      if(fs.existsSync(out)){
        const s=fs.lstatSync(out);assert(s.isFile()&&s.nlink===1);
      }
      const shot=await page.screenshot({fullPage:true});
      assert(shot.length>25000);
      fs.writeFileSync(out,shot);
    };

    // Read only the two local model viewports. Ignore the labels, ground,
    // contact marker and text. Separate chest changes from cap changes.
    const pixels=()=>el('#view').evaluate(canvas=>{
      const gl=canvas.getContext('webgl2'),w=canvas.width,h=canvas.height;
      const values=new Uint8Array(w*h*4);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,values);
      const width=w>>1;
      let changed=0,painted=0,top=0,signature=0,upperPixels=0;
      for(let y=0;y<h;y++)for(let x=0;x<width;x++){
        const a=(y*w+x)*4,b=a+4*(w-width);
        if(!(values[a+3]||values[b+3]))continue;
        painted++;
        if(y>h/2)upperPixels++;
        const diff=Math.abs(values[a]-values[b])+Math.abs(values[a+1]-values[b+1])+
          Math.abs(values[a+2]-values[b+2])+Math.abs(values[a+3]-values[b+3]);
        if(diff>8){changed++;if(y>h/2)top++;}
        signature=(Math.imul(signature,31)+values[a]+256*values[a+1]+65536*values[b+2])>>>0;
      }
      return {painted,changed,top,signature,upperPixels};
    });
    const ring=()=>el('#rings').evaluate(c=>{
      const bytes=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      let n=0;
      for(let i=3;i<bytes.length;i+=4)if(bytes[i])n++;
      return n;
    });
    const checkLayouts=async()=>{
      for(const width of widths){
        await page.setViewportSize({width,height:width<600?844:900});
        await rest();
        const info=await page.evaluate(()=>{
          const bad=[...document.querySelectorAll('button,select,.group,.label,.info,.options')].filter(el=>
            el.clientWidth&&el.scrollWidth>el.clientWidth+1).map(el=>el.id||el.className);
          const box=id=>document.getElementById(id).getBoundingClientRect();
          const a=box('labelA'),d=box('labelD'),stage=box('stage');
          const stacked=innerWidth<=760;
          return {over:document.documentElement.scrollWidth-innerWidth,bad,
            labels:stacked?a.bottom<stage.top+stage.height/2&&d.top>stage.top+stage.height/2:
              a.right<stage.left+stage.width/2&&d.left>stage.left+stage.width/2};
        });
        assert(info.over<=0&&!info.bad.length&&info.labels,width+' '+JSON.stringify(info));
      }
    };
    await page.goto(index+'#guard');
    await click('#stageLink a');await ready();
    assert.equal(page.url(),viewer);
    await checkTime(0);
    assert.equal(await text('#statusA'),'Coat contact');
    const first=await pixels();
    assert(first.painted>15000&&first.changed>12000);
    assert(await ring()>30);
    await snap('guard-3d');
    await press('t',250);await press('focus','hip');
    const close=await pixels();
    assert(close.changed>first.changed);
    await snap('guard-hip');
    await click('#mark');assert.equal(await ring(),0);
    await click('#mark');assert(await ring()>30);
    await click('#show');assert.equal(await ring(),0);
    assert.notEqual((await pixels()).signature,close.signature);
    await click('#show');
    await press('t',730);await press('focus','full');
    await checkTime(730);
    assert.equal(await ring(),0);
    const cue=await pixels();
    assert(cue.painted>15000&&cue.changed<60,JSON.stringify(cue));
    await press('t',0);
    assert.equal((await pixels()).signature,first.signature);
    await press('focus','coat');await press('dress','compare');
    const dress=await pixels();
    assert(dress.changed>3000&&dress.painted>70000);
    assert.equal(await text('#nameA'),'Exhibition');
    assert.equal(await text('#nameD'),'1770 study');
    assert.equal(await ring(),0);
    await snap('guard-coats');
    await press('focus','cap');
    const cap=await pixels();
    assert(cap.upperPixels>10000&&cap.changed>500&&cap.top<60,JSON.stringify(cap));
    await snap('guard-cap');
    await press('dress','A');await press('focus','full');
    assert.equal((await pixels()).signature,first.signature);
    await press('dress','B');assert.notEqual((await pixels()).signature,first.signature);
    await press('dress','A');await checkTime(0);
    await press('mode','d');assert(!(await el('#labelA').isVisible()));
    await press('mode','a');assert(!(await el('#labelD').isVisible()));
    await press('mode','both');await press('focus','elbow');
    const elbow=await pixels(),stage=await el('#view').boundingBox();
    assert.notEqual(elbow.signature,first.signature);
    await page.mouse.move(stage.x+stage.width*.5,stage.y+stage.height*.55);
    await page.mouse.down();
    await page.mouse.move(stage.x+stage.width*.56,stage.y+stage.height*.51);
    await page.mouse.up();
    const turned=await pixels();
    assert.notEqual(elbow.signature,turned.signature);
    await click('#plus');assert.notEqual((await pixels()).signature,turned.signature);
    await click('#reset');assert.equal((await pixels()).signature,first.signature);
    await el('#view').press('ArrowRight');await checkTime(50);
    await el('#view').press('ArrowLeft');await checkTime(0);
    await el('#timeline').press('ArrowRight');await checkTime(5);
    await el('#timeline').press('End');await checkTime(2000);
    await click('#prev');await checkTime(1950);
    await el('#speed').selectOption('1');
    await click('#play');
    await page.waitForFunction(()=>document.getElementById('clock').textContent==='2.000 s'&&document.getElementById('play').textContent==='Play');
    await el('#speed').selectOption('.125');await click('#play');
    await page.waitForFunction(()=>+document.getElementById('timeline').value<2000&&document.getElementById('play').textContent==='Pause');
    await press('t',975);await checkTime(975);
    assert.equal(await text('#play'),'Play');
    await press('t',0);
    await checkLayouts();
    await page.setViewportSize({width:390,height:844});await rest();
    await snap('guard-mobile');
    await page.goto(index+'#guard');
    await click('#dressLink a');await ready();
    assert.equal(page.url(),viewer+'?view=coat&dress=compare');
    assert.equal(await el('[data-focus="coat"]').getAttribute('aria-pressed'),'true');
    assert.equal(await el('[data-dress="compare"]').getAttribute('aria-pressed'),'true');
    assert(await el('#locked').isVisible());
    await page.goto(viewer+'?view=hip&ms=250&take=a');await ready();await checkTime(250);
    assert.equal(await el('[data-mode="a"]').getAttribute('aria-pressed'),'true');
    assert.deepEqual(errors,[]);
    assert(requests.length>=2&&requests.every(url=>url===viewer||url===index));
    console.log('Guard in 3D • '+widths.length+' widths, 5 camera presets. Changed pixels at entry, cue, coat comparison, upper cap view',
      [first.changed,cue.changed,dress.changed,cap.top].join(', ')+'. No external requests'+(preview?', 5 private previews.':'.'));
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
