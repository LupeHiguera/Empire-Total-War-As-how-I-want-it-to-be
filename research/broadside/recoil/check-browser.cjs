'use strict';
// The study is one private file. Exercise the local UI with networking
// disabled. Only the explicit preview option saves window images.
const assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {gunzipSync}=require('node:zlib');
const {chromium}=require('playwright');
const {digest}=require('../../../coordination/variant.cjs');
const {root,read,save}=require('./build.cjs');
const url=pathToFileURL(path.join(root,'index.html')).href;
const preview=process.argv.includes('--preview');
const widths=[320,340,360,375,390,400,401,420,480,540,599,660,680,681,720,800,
  920,930,931,958,980,1000,1024,1080,1100,1101,1144,1280,1366,1440,1600,1920,2560,3840];
function verify(){
  const report=JSON.parse(read('report.json')),html=read('index.html');
  assert.equal(digest(html),report.page);
  const match=html.toString().match(/data-digest="([a-f0-9]{64})" data-bytes="([0-9]+)">([A-Za-z0-9+/=]+)<\/script>/);
  assert(match&&Number(match[2])===report.raw&&report.raw<48*1024*1024);
  const compressed=Buffer.from(match[3],'base64');
  assert.equal(report.payload,digest(compressed));
  assert.equal(report.payload,match[1]);
  const raw=gunzipSync(compressed,{maxOutputLength:report.raw});
  assert.equal(raw.length,report.raw);
  assert.equal(digest(raw),report.study);
  return report;
}
function layout(){
  const problems=[];
  const w=document.documentElement.clientWidth;
  if(document.documentElement.scrollWidth>w+1)problems.push('Horizontal scroll');
  const surface=document.querySelector('dialog[open]')||document;
  if(surface!==document&&surface.scrollWidth>surface.clientWidth+1)problems.push('Dialog scroll');
  const all=[...surface.querySelectorAll('select,button,canvas,input,summary,a,output')];
  const visible=all.filter(o=>o.getClientRects().length);
  for(const [i,el] of visible.entries()){
    const b=el.getBoundingClientRect(),name=el.id||el.textContent;
    if(b.left<-.1||b.right>w+.1||b.width<10||b.height<10)problems.push(name+' outside');
    if(el.scrollWidth>el.clientWidth+1&&!['INPUT','SELECT','CANVAS','A'].includes(el.tagName))problems.push(name+' clipped');
    for(let j=i+1;j<visible.length;j++){
      const next=visible[j],d=next.getBoundingClientRect();
      if(Math.min(b.right,d.right)-Math.max(b.left,d.left)>.5&&Math.min(b.bottom,d.bottom)-Math.max(b.top,d.top)>.5)
        problems.push(name+' overlaps '+(next.id||next.textContent));
    }
  }
  return problems;
}
async function run(){
  try{require('node:os').setPriority(0,10);}catch{}
  const report=verify(),swedish=!!report.change;
  const chrome=process.env.CHROME_PATH||path.join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe');
  const app=await chromium.launch({headless:true,executablePath:chrome,args:[
    '--disable-background-networking','--disable-sync','--disable-component-update','--disable-extensions',
    '--disable-gpu','--mute-audio'
  ]});
  try{
    const errors=[],images={};
    const tab=await app.newPage({offline:true,viewport:{width:1440,height:1000}});
    tab.setDefaultTimeout(12000);
    tab.on('request',r=>{if(r.url().split(/[?#]/)[0]!==url)errors.push('Unexpected request');});
    tab.on('pageerror',e=>errors.push(e.message));
    tab.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180));});
    await tab.goto(url);
    await tab.waitForFunction(()=>document.documentElement.dataset.ready==='true'||
      document.querySelector('#waiting').textContent.startsWith('Unable'));
    const item=id=>tab.locator('#'+id);
    const label=id=>item(id).innerText(),click=id=>item(id).click();
    const pick=(id,x)=>item(id).selectOption({value:String(x)});
    const value=id=>item(id).inputValue();
    const view=i=>tab.locator('#examples button').nth(i).click();
    const active=()=>label('condition');
    const check=async(width,height=906)=>{
      await tab.setViewportSize({width,height});
      const issues=await tab.evaluate(layout);
      assert.deepEqual(issues,[],'Layout at '+width+' px. '+issues.join(' '));
    };
    const sample=async(name,selector='.maincard')=>{
      if(!preview)return;
      const bytes=await tab.locator(selector).screenshot({animations:'disabled'});
      save(name,bytes);images[name]=digest(bytes);
    };
    const range=async(id,v)=>item(id).evaluate((e,n)=>{
      e.value=n;e.dispatchEvent(new Event('input',{bubbles:true}));
    },v);
    const drawing=()=>tab.evaluate(()=>{
      const canvas=document.querySelector('#section'),ctx=canvas.getContext('2d');
      const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      let h=0;
      for(let i=0;i<data.length;i+=12)h=(Math.imul(h,31)+data[i])|0;
      return h;
    });
    assert(await item('content').isVisible(),await label('waiting'));
    assert.equal(await tab.locator('script[src],audio,video,iframe').count(),0);
    assert.equal(await tab.locator('#hull option').count(),report.keys.length);
    assert.equal(await tab.locator('#angles button').count(),63);
    for(const w of widths)await check(w);
    await check(390,850);
    await sample('phone.png','.maincard');
    await check(1440,1000);
    const buttons=await tab.locator('#examples button').count();
    const refit=report.keys.includes('refit');
    assert.equal(buttons,swedish?(refit?6:5):4);
    if(swedish){
      assert.equal(await value('hull'),'current');
      assert.equal(await value('gun'),'57');
      assert.match(await label('finding'),/screen/);
      assert.match(await label('seconds'),/0\.65/);
      assert.match(await label('carriageNote'),/body and rear wheels/);
      assert.match(await label('mapCount'),/^4 stations .*136 \/ 4410/);
      assert.equal(await active(),'Metal contact');
      assert.equal(await tab.locator('#layout button').count(),70);
      await sample('breech.png');
      await sample('fleet.png','.locator');
      assert(await item('wheelStudy').isVisible());
      const gaps=key=>tab.locator('#'+key+'Gaps b').allTextContents();
      await click('toWheels');await click('wheelFire');
      assert.equal(await value('pose'),'0');
      assert.deepEqual(await gaps('table'),['+0.03120','+0.10427']);
      assert.deepEqual(await gaps('centre'),['−0.04101','+0.03205']);
      assert.deepEqual(await gaps('slope'),['0.00000','+0.00009']);
      assert.match(await label('wheelNote'),/140 of 280/);
      assert.equal(await tab.locator('#wheelStudy b.low').count(),1);
      await sample('wheels.png','#wheelStudy');
      await click('aft');
      assert.deepEqual(await gaps('slope'),['+0.00066','+0.00076']);
      await click('fore');await pick('detail',3);
      assert.match(await label('wheelNote'),/104 of 280/);
      assert.deepEqual(await gaps('slope'),['+0.00895','+0.00904']);
      await pick('detail',0);await click('wheelReturn');
      assert.deepEqual(await gaps('slope'),['−0.00100','−0.00090']);
      assert.equal(await tab.locator('#wheelStudy b.low').count(),3);
      await click('wheelNext');assert.equal(await value('pose'),'1');
      await click('wheelPrev');assert.equal(await value('wheelFrame'),'0');
      await click('wheelFire');await range('wheelFrame',3);
      assert.deepEqual(await gaps('slope'),['+0.03963','+0.05165']);
      assert.equal(await label('seconds'),'0.15 s');
      await click('wheelPlay');
      await tab.waitForFunction(()=>Number(document.querySelector('#wheelFrame').value)>4);
      await click('wheelPlay');assert.match(await label('play'),/Play/);
      await click('toSection');await view(0);
      const before=await drawing();
      await click('swap');
      assert.equal(await active(),'Metal clear');
      assert.equal(await value('hull'),'room');
      assert.equal(await value('pose'),'13');
      assert.notEqual(await drawing(),before);
      assert.match(await label('slice'),/Dashed/);
      assert.match(await label('mapCount'),/^0 stations/);
      assert.match(await label('band'),/^0\.000 to \+0\.327/);
      await sample('clearance.png');
      await click('swap');
      assert.equal(await drawing(),before);
      await click('prev');
      assert.equal(await active(),'Metal clear');
      await click('jump');
      assert.equal(await value('pose'),'13');
      await click('back');
      assert.equal(await value('pose'),'0');
      await range('pose',52);
      assert.equal(await active(),'Metal contact');
      await click('next');
      assert.equal(await active(),'Metal clear');
      await click('other');
      assert.equal(await value('gun'),'70');
      assert.equal(await value('pose'),'53');
      await click('fire');
      await click('marker');
      assert.equal(await value('shift'),'370');
      assert.match(await label('mapCount'),/127 \/ 4410/);
      await click('travel');assert.equal(await value('shift'),'1000');
      await click('zero');assert.equal(await value('shift'),'0');
      await view(1);
      assert.match(await label('finding'),/stair/);
      assert.match(await label('slice'),/0\.051 left/);
      await sample('steps.png');
      const step=await drawing();
      await click('follow');assert.notEqual(await drawing(),step);
      await click('follow');assert.equal(await drawing(),step);
      await click('plan');assert.notEqual(await drawing(),step);
      await click('side');assert.equal(await drawing(),step);
      await click('swap');assert.equal(await active(),'Metal clear');
      await view(2);
      assert.equal(await value('gun'),'30');
      assert.equal(await active(),'Metal contact');
      await pick('detail',1);assert.equal(await active(),'Metal clear');
      await pick('detail',0);assert.equal(await active(),'Metal contact');
      await click('swap');
      assert.equal(await value('hull'),'deck');
      assert.equal(await active(),'Metal clear');
      assert.match(await label('slice'),/0\.0708/);
      assert.equal(await value('shift'),'370');
      await view(3);
      assert.equal(await active(),'Metal contact');
      await click('swap');
      assert.equal(await value('hull'),refit?'refit':'deck');
      assert.equal(await value('gun'),'8');
      assert.equal(await active(),'Metal clear');
      if(refit){
        await view(4);assert.equal(await active(),'Metal contact');
        await click('swap');assert.equal(await value('hull'),'fittings');
        assert.equal(await active(),'Metal clear');
      }
      await view(0);
      await tab.locator('#layout button[data-id="44"]').click();
      assert.equal(await value('gun'),'44');
      await tab.locator('#angles button[data-heel="6"][data-aim="6"]').click();
      await click('marker');await click('jump');
      assert.equal(await value('pose'),'2');
      await click('level');
      assert.match(await label('poseLabel'),/0° .* 0°/);
    }
    await view(0);
    await click('both');
    assert(await item('duet').evaluate(el=>el.open));
    assert.equal(await label('leftState'),swedish?'Metal contact':'Metal clear');
    assert.equal(await label('rightState'),'Metal clear');
    assert.equal(await tab.locator('#duet .strip').count(),swedish?8:2);
    for(const w of [320,390,480,680,760,761,920,1080,1440,1920,3840])await check(w);
    await check(1640,1000);
    await sample('pair.png','#duet');
    if(swedish){
      await click('duetPrev');assert.equal(await label('leftState'),'Metal clear');
      await click('duetNext');assert.equal(await label('leftState'),'Metal contact');
    }
    await click('duetView');
    assert.equal(await label('duetView'),'Side');
    await click('duetReturn');
    assert.equal(await value('duetFrame'),'0');
    await range('duetFrame',52);
    assert.equal(await label('duetTime'),'2.60 s');
    assert.equal(await value('pose'),'52');
    await click('duetNext');
    assert.equal(await label('leftState'),'Metal clear');
    await click('duetFire');
    await click('duetPlay');
    await tab.waitForFunction(()=>Number(document.querySelector('#duetFrame').value)>1);
    await click('duetPlay');assert.match(await label('duetPlay'),/Play/);
    await click('closePair');
    await item('duet').waitFor({state:'hidden'});
    if(swedish){
      await view(1);
      await click('both');
      await sample('pair-steps.png','#duet');
      await tab.keyboard.press('Escape');
      await item('duet').waitFor({state:'hidden'});
    }
    await view(swedish?buttons-1:0);
    assert.equal(await value('hull'),'empire');
    assert(!await item('wheelStudy').isVisible());
    assert(!await item('toWheels').isVisible());
    assert.equal(await value('gun'),'15');
    assert.equal(await active(),'Metal clear');
    assert.match(await label('first'),/\+1\.374/);
    assert.equal(await tab.locator('#layout button').count(),4);
    assert.match(await label('band'),/^0\.000 to \+0\.349/);
    await sample('sight.png');
    await click('swap');assert.equal(await value('hull'),'navy');
    await click('marker');assert.equal(await value('shift'),'371');
    assert.equal(await active(),'Metal contact');
    await click('other');assert.equal(await value('gun'),'43');
    await click('marker');assert.equal(await value('shift'),'370');
    assert.equal(await active(),'Metal clear');
    await click('travel');await click('jump');
    assert.equal(await value('pose'),'0');
    await pick('gun',60);await click('other');
    assert.equal(await value('gun'),'63');
    const trace=await drawing();
    for(const id of ['line','truck','ghost'])await click(id);
    assert.notEqual(await drawing(),trace);
    await click('plan');await pick('detail',3);
    const rect=await item('plot').boundingBox();
    await item('plot').click({position:{x:rect.width*.72,y:rect.height*.5}});
    assert.equal(await item('back').getAttribute('aria-pressed'),'true');
    assert(Math.abs(Number(await value('shift'))-500)<15);
    await click('fire');await pick('speed',1);
    await click('play');
    await tab.waitForFunction(()=>document.querySelector('#pose').value==='20');
    assert.match(await label('play'),/Play/);
    assert.equal(await value('pose'),'20');
    await click('back');await click('play');
    await tab.waitForFunction(()=>Number(document.querySelector('#pose').value)>1);
    await click('play');assert.match(await label('play'),/Play/);
    await click('about');assert(await item('method').evaluate(el=>el.open));
    for(const w of [320,430,680,681,930,931,1440,3840])await check(w);
    for(const key of report.keys){
      await pick('hull',key);
      assert.equal(Number(await tab.locator('#layout button').count()),report.hulls[key].stations);
    }
    if(swedish){
      await tab.goto(url+'#wheels');await tab.reload();
      await tab.waitForFunction(()=>document.documentElement.dataset.ready==='true');
      assert.equal(await value('gun'),'57');
      assert.equal(await value('pose'),'0');
      assert.equal(await label('wheelTime'),'0.00 s');
      assert(Math.abs((await item('wheelStudy').boundingBox()).y)<30);
    }
    await tab.goto(url+'#'+(swedish?'stair':'sight'));
    await tab.reload();
    await tab.waitForFunction(()=>document.querySelector('#duet').open&&document.documentElement.dataset.ready==='true');
    assert.equal(await value('gun'),swedish?'7':'15');
    assert.deepEqual(errors,[]);
    const detail={page:report.page,widths,pairedWidths:11,wheelView:swedish,hulls:report.keys,examples:buttons,errors,images};
    save('browser.json',Buffer.from(JSON.stringify(detail,null,2)+'\n'));
    console.log('Recoil viewer • '+report.page.slice(0,16)+' • '+widths.length+' widths • '+
      report.keys.length+' hulls • '+buttons+' views • playback, map, comparison and offline checks passed.');
  }finally{await app.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
