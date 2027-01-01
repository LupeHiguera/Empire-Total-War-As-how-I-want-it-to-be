'use strict';
// Offline headless regression test. No system input, microphone or playback.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {digest}=require('../../../coordination/variant.cjs');
const root=path.resolve(__dirname,'../../../local/melee/footwork');
const target=path.join(root,'index.html'),url=pathToFileURL(target).href;
const preview=process.argv.includes('--preview');
const sizes=[320,324,350,355,356,375,390,400,401,435,540,600,601,700,760,761,800,920,
  970,971,1000,1080,1180,1181,1230,1280,1366,1440,1600,1920,2560,3840];

function read(name,max){
  const f=path.join(root,name),s=fs.lstatSync(f);
  assert(s.isFile()&&s.nlink===1&&s.size<max&&fs.realpathSync(f)===f);
  return fs.readFileSync(f);
}
function validate(){
  const html=read('index.html',12*1024*1024);
  const {page,...report}=JSON.parse(read('report.json',1024*1024));
  assert.equal(digest(html),page);
  const data=JSON.parse(html.toString().match(/<script type="application\/json" id="evidence">([^<]+)<\/script>/)[1]);
  assert.deepEqual(data.report,report);
  assert.equal(report.fitted,data.model?.stamp??null);
  assert.equal(report.wool,data.model?.hose.sha??null);
  if(data.model){
    assert.deepEqual(data.model.torso,{first:1740,count:1386});
    assert.equal(report.wool,digest(require('node:zlib').inflateSync(
      Buffer.from(data.model.hose.height,'base64'),{maxOutputLength:2274*4})));
  }
  assert.equal(digest(read('Svea_Thrust_E_TEST.pack',200000)),report.receipts[2].pack);
  return report;
}

function layout(){
  const bad=[];
  const outer=document.querySelector('.pair').getBoundingClientRect();
  const buttons=[...document.querySelectorAll('.pair button,.pair select,.pair label,.pair output,.bar .over')]
    .filter(b=>b.getBoundingClientRect().width);
  for(const [i,btn] of buttons.entries()){
    const r=btn.getBoundingClientRect(),name=btn.id||btn.textContent.trim();
    if(r.left<outer.left||r.right>outer.right)bad.push('Clipped '+name);
    if(btn.tagName!=='SELECT'&&btn.scrollWidth>btn.clientWidth+1)bad.push('Overflow '+name);
    for(const peer of buttons.slice(i+1)){
      const b=peer.getBoundingClientRect();
      if(Math.min(r.right,b.right)-Math.max(r.left,b.left)>.3&&
        Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)>.3)bad.push('Overlap '+name+' and '+peer.id);
    }
  }
  for(const el of document.querySelectorAll('table,td,th,nav,.bar,.transport,.stage,.facts,.context,.soundPick')){
    if(el.clientWidth&&el.scrollWidth>el.clientWidth+2)bad.push(el.tagName+' '+el.className);
  }
  if(document.documentElement.scrollWidth>innerWidth)bad.push('Page overflow');
  return bad;
}
function pixels(action){
  const before=panels();
  if(before.length!==2||before[1][1]===0)throw Error('Use the two horizontal views');
  const [,,,w,h]=before[0];
  const read=i=>{
    const b=new Uint8Array(w*h*4);
    gl.readPixels(before[i][1],0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b);
    return b;
  };
  const diff=(a,b)=>{
    let pixels=0,min=h,max=-1,peak=0;
    for(let j=0;j<a.length;j+=4){
      const d=Math.abs(a[j]-b[j])+Math.abs(a[j+1]-b[j+1])+Math.abs(a[j+2]-b[j+2]);
      if(d>6){
        pixels++;
        const y=h-1-Math.floor(j/(4*w));
        min=Math.min(min,y);max=Math.max(max,y);
        peak=Math.max(peak,d);
      }
    }
    return [pixels,min/h,max/h,peak];
  };
  const A=read(0),B=read(1);
  if(action==='pose')return diff(A,B);
  // The two screen origins can give slightly different coverage at
  // polygon edges. Change just the material in the RIGHT viewport.
  if(!comparing()||state.mode!=='both'||$('wool').checked)throw Error('Select the two coats first');
  state.dress='A';draw();
  const src=read(1);
  state.dress='compare';draw();
  const base=diff(src,B),same=diff(A,src),stability=diff(B,read(1));
  if(action==='wool'){
    $('wool').click();
    return {base,same,stability,left:diff(A,read(0)),right:diff(B,read(1))};
  }
  return base;
}
async function test(){
  const report=validate(),fitted=!!report.fitted;
  const chrome=process.env.CHROME_PATH||path.join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe');
  const app=await chromium.launch({headless:true,executablePath:chrome,args:[
    '--disable-background-networking','--disable-sync','--disable-component-update','--disable-extensions',
    '--enable-unsafe-swiftshader','--mute-audio'
  ]});
  try{
    const tab=await app.newPage({offline:true,viewport:{width:1440,height:1010}});
    tab.setDefaultTimeout(6500);
    const errors=[],images=[];
    tab.on('pageerror',e=>errors.push(e.message));
    tab.on('request',r=>{if(r.url().split(/[?#]/)[0]!==url)errors.push('Unexpected request');});
    tab.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,140));});
    const click=s=>tab.locator(s).click();
    const select=(s,v)=>tab.locator(s).selectOption(v);
    const readText=sel=>tab.locator(sel).textContent();
    const size=(width,height=1010)=>tab.setViewportSize({width,height});
    const sync=()=>tab.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const jump=async(suffix='')=>{
      await tab.goto(url+suffix);
      await tab.locator('#loading').waitFor({state:'hidden'});
      await sync();
      assert.equal(await tab.locator('audio,video,iframe,script[src]').count(),0);
    };
    async function screenshot(id){
      if(!preview)return;
      assert(/^[a-z]+$/.test(id));
      await sync();
      const b=await tab.screenshot(),f=path.join(root,id+'.png');
      if(fs.existsSync(f)){
        const info=fs.lstatSync(f);
        assert(info.isFile()&&info.nlink===1&&fs.realpathSync(f)===f);
      }
      fs.writeFileSync(f,b);
      assert(read(id+'.png',8*1024*1024).equals(b));
      images.push(id);
    }
    async function widths(name,list){
      for(const width of list){
        await size(width,915);
        const failures=await tab.evaluate(layout);
        assert.deepEqual(failures,[],name+' at '+width+' px, '+failures.join(', '));
      }
    }

    await jump();
    assert.equal(await tab.evaluate(()=>canFit),fitted);
    assert.equal(await readText('#clock'),'1.700 s');
    assert.match(await readText('#liftD'),/^L 0/);
    assert.match(await readText('#liftE'),/^L 73/);
    assert.equal(await tab.locator('#matches tr').count(),4);
    assert.equal(await tab.locator('#matches tr.feature button').count(),3);
    assert.equal(await tab.locator('#triggerRows tr').count(),4);
    assert.equal(await tab.locator('#poolChoice option').count(),18);
    assert.equal(await tab.locator('#prior').isVisible(),report.previous);
    assert.equal(await tab.locator('#wardrobe').isVisible(),fitted);
    assert.equal(await tab.locator('#flat').isChecked(),!fitted);
    if(fitted)assert((await tab.evaluate(pixels,'pose'))[0]>15000);
    await screenshot('footwork');
    for(const ms of [716,730,770,1519,1913]){
      await click('[data-t="'+ms+'"]');
      assert.equal(await readText('#clock'),(ms/1000).toFixed(3)+' s');
      assert.equal(await tab.locator('#timeline').inputValue(),String(ms));
      assert.equal(await tab.locator('[aria-current=true]').count(),1);
    }
    assert.match(await readText('#context'),/13 ms/);
    await click('#prev');assert.equal(await readText('#clock'),'1.900 s');
    await tab.locator('#timeline').press('ArrowLeft');
    assert.equal(await readText('#clock'),'1.850 s');
    await click('#next');assert.equal(await readText('#clock'),'1.900 s');
    await click('#play');
    await tab.waitForFunction(()=>document.getElementById('play').textContent==='Play');
    assert.equal(await readText('#clock'),'2.000 s');
    await select('#speed','.5');
    await click('#play');await tab.waitForFunction(()=>state.ms<1950);
    await click('#play');
    assert.equal(await readText('#play'),'Play');
    await click('[data-mode=e]');assert(!await tab.locator('#tagD').isVisible());
    await click('[data-mode=d]');assert(!await tab.locator('#tagE').isVisible());
    await click('[data-mode=both]');
    await click('[data-focus=boots]');
    await click('[data-t="1519"]');await click('#moment');
    assert.equal(await readText('#clock'),'0.900 s');
    assert.match(await readText('#liftE'),/R 37/);
    await click('#plus');assert(await tab.evaluate(()=>state.zoom>1));
    await click('#minus');assert(await tab.evaluate(()=>Math.abs(state.zoom-1)<.0001));
    await click('#mark');await click('#show');
    await click('#reset');
    assert.equal(await tab.evaluate(()=>state.focus),'full');
    await click('#mark');await click('#show');
    await widths('motion',sizes);
    await size(1280,942);
    for(const [h,tally] of [[3,'20  /  20  /  20'],[10,'24  /  20  /  24'],[6,'20  /  20  /  24']]){
      await click('[data-limit="'+h+'"]');
      assert.equal(await readText('#counts'),tally);
    }
    await click('#matches tr.feature button:last-of-type[aria-label="See E at 1,900 ms"]');
    assert.equal(await readText('#clock'),'1.900 s');
    await click('[data-section=events]');
    assert.equal(await readText('#triggerRows .feature td:nth-child(3)'),'31');
    assert.equal(await readText('#triggerRows .feature td:nth-child(4)'),'29');
    await click('#triggerRows .feature button');
    assert.equal(await readText('#clock'),'0.770 s');
    await click('[data-section=samples]');
    await select('#poolChoice','3');
    if(report.sound.pools[0]){
      assert.match(await readText('#reading'),/median of 15 ms/);
      await select('#level','firm');
      assert.match(await readText('#reading'),/median of 20 ms/);
    }else assert.match(await readText('#reading'),/optional project module is absent/);
    for(let i=0;i<18;i++){
      await select('#poolChoice',String(i));
      await sync();
      assert((await readText('#reading')).length>30);
    }
    await widths('recordings',[320,375,620,768,1280]);
    await size(1280,860);
    await tab.evaluate(()=>document.querySelector('.book').scrollIntoView());
    await screenshot('recordings');

    await size(1400,990);
    await jump('?view=boots&ms=900');
    assert.equal(await readText('#clock'),'0.900 s');
    assert.equal(await tab.evaluate(()=>state.focus),'boots');
    await screenshot('third');
    if(fitted){
      const dressing='?dress=compare&ms=0';
      await size(1440,1010);
      await jump(dressing);
      assert.equal(await readText('#clock'),'0.000 s');
      assert.equal(await readText('#title'),'Uppland’s grenadiers');
      assert.equal(await readText('#tagD b'),'Exhibition');
      assert.equal(await readText('#tagE b'),'Uniform study');
      assert.match(await readText('#outfit'),/1775/);
      assert(!await tab.locator('#modes').isVisible());
      const measure=async()=>{
        await sync();
        const r=await tab.evaluate(pixels,'wool');
        assert.equal(r.left[0],0,'The exhibition changed');
        assert.equal(r.stability[0],0,'Study redraw was unstable');
        assert(r.same[0]<20,'The controls started with different poses');
        await click('#wool');
        return r;
      };
      const body=await measure();
      assert(body.base[0]>1300&&body.base[1]>.19&&body.base[2]<.54);
      assert(body.right[0]>2100&&body.right[1]>.65&&body.right[2]<.96);
      await click('[data-focus=coat]');
      const coat=await measure();
      assert(coat.base[0]>4500&&coat.right[0]===0);
      await click('#mark');
      await screenshot('collar');
      await click('[data-focus=boots]');
      const boots=await measure();
      assert.equal(boots.base[0],0);
      assert(boots.right[0]>7000);
      await click('#wool');
      assert.match(await readText('#outfit'),/issue .*uncertain/);
      await click('#standing');
      assert.equal(await tab.evaluate(()=>state.focus),'full');
      await size(1500,1130);
      await screenshot('uniform');
      await widths('dress',sizes);
      await size(390,844);
      await screenshot('mobile');
      await size(1440,1010);
      await jump('?view=boots&dress=compare&wool=1&ms=900#events');
      assert.equal(await tab.evaluate(()=>current),'events');
      assert(await tab.locator('#wool').isChecked());
      assert.equal(await readText('#clock'),'0.900 s');
      await click('#mark');
      await screenshot('stockings');
      await click('#flat');
      assert(!await tab.locator('#wardrobe').isVisible());
      assert.equal(await tab.evaluate(()=>comparing()),false);
      await click('#flat');
      assert.equal(await tab.evaluate(()=>comparing()),true);
      await click('#reset');
      assert(!await tab.locator('#wool').isChecked());
      assert.equal(await tab.evaluate(()=>comparing()),false);
      assert.equal(await tab.evaluate(()=>state.focus),'full');
      await tab.evaluate(()=>{document.getElementById('view').dispatchEvent(new Event('webglcontextlost',{cancelable:true}));});
      assert(await tab.locator('#flat').isDisabled());
      assert(await tab.locator('#flat').isChecked());
      console.log('Coat and stocking pixels at rest • '+body.base[0]+' and '+body.right[0]+
        ' in the right view, unchanged exhibition, separate close-ups.');
    }
    await tab.addInitScript(()=>{
      const initial=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return type==='webgl2'?null:initial.call(this,type,...args);
      };
    });
    await size(1380,990);
    await jump('?view=coat&dress=compare&wool=1&ms=1913#samples');
    assert.equal(await tab.evaluate(()=>current),'samples');
    assert.equal(await readText('#clock'),'1.913 s');
    assert(await tab.locator('#flat').isDisabled());
    assert(!await tab.locator('#wardrobe').isVisible());
    assert.equal(await tab.evaluate(()=>!canFit&&state.focus==='full'&&!!state.diagram),true);
    assert(await tab.evaluate(()=>{
      const {width:w,height:h}=$('ground');
      const pixels=floor.getImageData(0,0,w,h).data;
      return pixels.some((byte,i)=>i%4===3&&byte>100);
    }));
    await screenshot('diagram');
    await click('[data-section=feet]');
    await tab.evaluate(()=>document.body.scrollIntoView());
    await widths('diagram',[320,375,600,970,1181,1366]);
    await size(390,844);
    if(!fitted)await screenshot('mobile');
    assert.deepEqual(errors,[]);
    console.log('Offline footwork • '+sizes.length+' widths, 5 markers, 18 sound groups, 3 return limits, '+
      (fitted?'fitted dress and motion, ':'')+'diagram fallback. '+images.length+' previews.');
  }finally{await app.close();}
}
test().catch(e=>{console.error(e);process.exitCode=1;});
