'use strict';
// Optional, offline checks with Playwright and an installed Chrome. Synthetic
// game-sound fixtures are passed to the file chooser in memory only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),os=require('node:os');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {chromium}=require('playwright');
const preview=process.argv.includes('--preview');
assert.deepEqual(process.argv.splice(2),preview?['--preview']:[]);
const {home,page}=require('./check.cjs');
const {readStable}=require('../../replays/reader.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const {game,save}=require('../../company/local.cjs');
const {rate}=require('./signal.js');
const widths=[320,340,360,375,390,395,396,420,480,540,600,620,621,680,760,820,860,861,880,
  920,955,980,1024,1070,1071,1152,1230,1280,1366,1440,1600,1920,2560,3840];
const views=['wings','cut','calls','clip','steps','trials'];
const index=path.join(home,'index.html'),url=pathToFileURL(index).href;
const output=[],errors=[];
function source(){
  assert.equal(fs.realpathSync(home),home);
  const b=readStable(index,512*1024),html=b.toString('utf8');
  const {page:hash,...report}=JSON.parse(readStable(path.join(home,'report.json'),512*1024));
  assert.equal(hash,digest(b));
  const patterns=JSON.parse(html.split('<script id="prints" type="application/json">')[1].split('</script>')[0]);
  assert.equal(patterns.length,(report.trial?25:0)+(report.replies?2:0));
  assert.equal(digest(page({report,patterns})),hash);
  assert(!/data:audio|data:video|audioContext\.destination|\.play\(\)|getUserMedia|localStorage|indexedDB/i.test(html));
  return {report,hash,patterns};
}
async function snap(tab,label){
  if(!preview)return;
  assert(/^[a-z]+$/.test(label));
  const file=path.join(home,label+'.png'),s=fs.lstatSync(file,{throwIfNoEntry:false});
  if(s)assert(s.isFile()&&s.nlink===1&&!s.isSymbolicLink()&&s.size<8*1024*1024);
  const png=await tab.screenshot({fullPage:true});
  assert.equal(png.toString('ascii',1,4),'PNG');
  fs.writeFileSync(file,png);
  assert(readStable(file,8*1024*1024).equals(png));
  output.push({label,sha:digest(png),width:png.readUInt32BE(16),height:png.readUInt32BE(20)});
}
async function open(browser,viewport,deviceScaleFactor=1){
  const tab=await browser.newPage({offline:true,viewport,deviceScaleFactor});
  tab.setDefaultTimeout(8000);
  tab.on('request',request=>{if(!/^(file:|blob:)/.test(request.url()))errors.push('Unexpected network request');});
  tab.on('pageerror',e=>errors.push(e.message));
  tab.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,120));});
  await tab.addInitScript(()=>{
    window.unexpectedPlayback=0;
    HTMLMediaElement.prototype.play=()=>{window.unexpectedPlayback++;throw Error('Playback attempted');};
    window.AudioContext=function(){window.unexpectedPlayback++;throw Error('Live audio context attempted');};
    window.addEventListener('play',()=>{window.unexpectedPlayback++;},true);
  });
  return tab;
}
async function go(tab,id){
  await tab.locator('nav a[href="#'+id+'"]').click();
  await tab.waitForSelector('#'+id);
  assert.equal(await tab.locator('nav [aria-current=page]').getAttribute('href'),'#'+id);
}
function layout(){
  const w=document.documentElement.clientWidth,issues=[];
  const current=document.querySelector('section:not([hidden])');
  if(!current||document.documentElement.scrollWidth>w+1)issues.push('page width');
  // The related-event list scrolls internally. A row outside its scroll
  // window has layout coordinates but cannot overlap the footer on screen.
  const visible=n=>{
    if(!n.getClientRects().length)return false;
    const list=n.closest('#siblings');
    if(!list)return true;
    const b=n.getBoundingClientRect(),v=list.getBoundingClientRect();
    return b.bottom>v.top&&b.top<v.bottom;
  };
  const controls=Array.from(document.querySelectorAll('button,input,select,canvas,a,output')).filter(visible);
  for(const [i,n] of controls.entries()){
    const box=n.getBoundingClientRect(),key=n.id||n.textContent.slice(0,40);
    if(box.left<-.5||box.right>w+.5||box.width<8||box.height<8)issues.push('outside '+key);
    if(n.tagName==='BUTTON'&&n.scrollWidth>n.clientWidth+1)issues.push('clipped '+key);
    for(const other of controls.slice(i+1)){
      const b=other.getBoundingClientRect();
      if(Math.min(box.right,b.right)-Math.max(box.left,b.left)>1&&Math.min(box.bottom,b.bottom)-Math.max(box.top,b.top)>1)
        issues.push('overlap '+key+' and '+(other.id||other.textContent.slice(0,40)));
    }
  }
  if(window.unexpectedPlayback)issues.push('audio output');
  return issues;
}
function makeWave(x,channels=2){
  const data=Buffer.alloc(44+x.length*2*channels);
  data.write('RIFF');data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);
  data.writeUInt32LE(16,16);data.writeUInt16LE(1,20);data.writeUInt16LE(channels,22);
  data.writeUInt32LE(rate,24);data.writeUInt32LE(rate*2*channels,28);
  data.writeUInt16LE(channels*2,32);data.writeUInt16LE(16,34);data.write('data',36);
  data.writeUInt32LE(data.length-44,40);
  for(let j=0;j<x.length;j++)for(let c=0;c<channels;c++){
    const scale=channels===2?(c===0 ? .9 : 1.1):1;
    data.writeInt16LE(Math.round(32767*Math.max(-1,Math.min(1,x[j]*scale))),44+2*(j*channels+c));
  }
  return data;
}
function prepare(){
  const v=require('./voices.cjs'),kit=require('./roster.cjs').exhibition();
  const handles=[];
  try{
    const packs=fs.readdirSync(game).filter(f=>/\.pack$/i.test(f)).map(f=>f.slice(0,-5));
    const table=v.review(v.original(handles),kit,packs);
    const lib=require('./library.cjs').prepare(kit,table);
    const test=require('./selection.cjs').build(kit,table);
    return {lib,test};
  }finally{handles.forEach(fd=>fs.closeSync(fd));}
}
async function sound(tab,expected){
  const count=s=>tab.locator(s).count();
  const label=s=>tab.locator(s).innerText();
  const {patterns,report}=expected;
  if(!report.trial){
    assert.equal(await tab.locator('#choose').isVisible(),false);
    assert.match(await label('#clipStatus'),/unavailable/);
    return {tests:0};
  }
  const {compressed}=require('./library.cjs'),{example,place,empty}=require('./check-signal.cjs');
  const {lib,test}=prepare();assert.deepEqual(lib.patterns.concat(test?.patterns||[]),patterns);
  assert.equal(await tab.locator('#include').isVisible(),!!test);
  const first=empty(7200),second=empty(6950),extra=empty(7150);
  for(const [x,gain,at] of [[first,.30,130],[second,.10,445]]){
    place(x,lib.tracks.get(lib.common),520+at,gain);
    place(x,lib.tracks.get(lib.common),3910+at,gain);
    place(x,lib.shots[1],4555+at,.17);
  }
  const other=lib.patterns.find(p=>p.id!==lib.common).id;
  place(extra,lib.tracks.get(other),1300,.17);
  let tests=0;
  async function choose(id,buffer,ext='wav'){
    const chooser=tab.waitForEvent('filechooser');
    await tab.locator(id===0?'#choose':'#chooseB').click();
    await (await chooser).setFiles({name:'private-'+tests+'.'+ext,mimeType:ext==='wav'?'audio/wav':'video/'+ext,buffer});
    await tab.waitForFunction(()=>!document.getElementById('choose').disabled);
    assert.equal(await tab.locator('#file').inputValue(),'');
    assert(!(await label('body')).includes('private-'));
    tests++;
  }
  await tab.locator('#forget').click();
  assert.equal(await count('.match'),0);
  const one=makeWave(first),two=makeWave(second);
  await choose(0,one);
  assert.equal(await count('.match'),2);
  await choose(1,two);
  assert.equal(await count('.match'),4);
  assert.match(await label('#pairResults'),/9\.[45] dB lower/);
  assert.equal(await count('#clipRoute a'),1);
  await snap(tab,'paired');
  await choose(1,Buffer.from(one));
  assert.match(await label('#delta'),/identical/);assert.equal(await count('#pairResults p'),0);
  await choose(1,makeWave(second,1));assert.match(await label('#delta'),/same container/);
  await choose(1,makeWave(extra));assert.match(await label('#delta'),/No complete/);
  await choose(1,makeWave(example(lib)));assert.match(await label('#pairResults'),/more than 3 dB/);
  await choose(1,makeWave(empty(3100)));assert.match(await label('#delta'),/No complete/);
  const bad=Buffer.from(one);bad.writeUInt16LE(32,34);
  await choose(1,bad);assert.match(await label('#clipStatus'),/16-bit/);assert.equal(await count('.match'),2);
  await choose(1,one.subarray(0,77));assert.match(await label('#clipStatus'),/Incomplete/);
  await choose(1,makeWave(empty(45100)));assert.match(await label('#clipStatus'),/45 seconds/);
  await choose(1,Buffer.alloc(1024));assert.match(await label('#clipStatus'),/WAV/);
  await tab.locator('#forget').click();
  await choose(0,compressed(first,true),'mp4');
  assert.equal(await count('.match'),2,await label('#clipStatus'));
  await choose(1,compressed(second,true),'mp4');
  assert.equal(await count('.match'),4,await label('#clipStatus'));
  const summary=await label('#pairResults');
  assert.match(summary,/9\.[0-9] dB lower/);
  await tab.locator('#forget').click();
  assert.equal(await count('.match'),0);
  assert.equal(await label('#delta'),'');
  if(test){
    await tab.locator('#replyExample').click();
    assert.equal(await count('.match'),3);
    assert.match(await label('#delta'),/Two musket effects/);
    assert.equal(await tab.locator('#trialMatch').isVisible(),true);
    assert.equal(await tab.locator('#include').isChecked(),false);
    await snap(tab,'trialmix');
    const x=require('./selection.cjs').scene(lib,test,'clean');
    const bytes=makeWave(x);
    assert.equal(await tab.locator('#include').isChecked(),false);
    await choose(0,bytes);
    assert.equal(await count('.match'),1);assert.equal(await tab.locator('#trialMatch').isVisible(),false);
    await tab.locator('#include').check();
    assert.equal(await count('.match'),0);
    await choose(0,bytes);
    assert.equal(await count('.match'),3);
    assert.equal(await count('#clipRoute a[href="#trials"]'),2);
    assert.equal(await tab.locator('#trialMatch').isVisible(),true);
    assert((await label('#matches')).includes(report.replies.replies[1].line));
    await snap(tab,'identified');
    await tab.locator('#clipRoute a[href="#trials"]').first().click();await tab.waitForSelector('#two');
    assert.equal(await label('#sha'),report.replies.sha);
    assert.equal(await label('#modes button[aria-pressed=true]'),'Two replies');
    await snap(tab,'voices');
    for(const view of ['trials','clip']){
      await go(tab,view);
      for(const width of [320,390,621,860,861,1071,1440]){
        await tab.setViewportSize({width,height:960});
        assert.deepEqual(await tab.evaluate(layout),[]);
      }
    }
    await tab.locator('#forget').click();
    assert.equal(await tab.locator('#trialMatch').isVisible(),false);
    await choose(0,compressed(x,true),'mp4');
    assert.equal(await count('.match'),3,await label('#clipStatus'));
    await tab.locator('#include').uncheck();
    assert.equal(await count('.match'),0);
    assert.equal(await count('#clipRoute a'),0);
    assert.equal(await tab.locator('#trialMatch').isVisible(),false);
  }
  // A result arriving after Clear must not reappear.
  const pending=await tab.evaluate(async()=>{
    const old=OrderFiles.decode;
    let release;
    OrderFiles.decode=()=>new Promise(ok=>{release=ok;});
    const file=document.getElementById('file');
    const dt=new DataTransfer();dt.items.add(new File(['stale'],'stale.wav'));
    file.files=dt.files;file.dispatchEvent(new Event('change'));
    document.getElementById('forget').click();
    release({hz:12000,mono:new Float32Array(50000),format:'test'});
    await Promise.resolve();OrderFiles.decode=old;
    return document.getElementById('clipStatus').textContent;
  });
  assert.match(pending,/Cleared/);assert.equal(await count('.match'),0);
  await tab.locator('#example').click();
  assert.equal(await count('.match'),3);
  assert.match(await label('#delta'),/9\.5 dB lower/);
  await tab.locator('#clipRoute a').click();await tab.waitForSelector('#calls');
  assert.equal(await tab.locator('#event').inputValue(),'3135');
  return {tests,mp4Delta:summary.match(/9\.[0-9] dB/)[0],cleared:true};
}
async function uniforms(tab,report){
  await go(tab,'wings');
  const active=!!(report.gallery.coats&&report.gallery.portraits&&report.gallery.details);
  assert.equal(await tab.locator('#wings .toPlate').isVisible(),active);
  if(!active){
    assert.equal(await tab.locator('#lengths img').count(),0);
    return [];
  }
  const checked=[];
  await tab.locator('#wings .toPlate').click();
  await tab.waitForSelector('#plate');
  for(const k of ['full','dress','collar','hem']){
    const view=k==='hem'?'full':k;
    await tab.locator('#scale button[data-value="'+k+'"]').click();
    await tab.waitForFunction(()=>Array.from(document.querySelectorAll('#lengths img')).every(i=>i.complete&&i.naturalHeight===960));
    const paths=await tab.locator('#lengths img').evaluateAll(a=>a.map(i=>i.src.split('/').at(-1)));
    assert.deepEqual(paths,[1,2].flatMap(n=>['a','b'].map(c=>'coat'+n+'-'+view+'-'+c+'.webp')));
    assert.equal(await tab.locator('#lengths').getAttribute('data-look'),k);
    await snap(tab,k==='full'?'uniform':k);
    for(const width of k==='full'?widths:[320,395,620,860,861,1024,1440,1920,3840]){
      await tab.setViewportSize({width,height:920});
      assert.deepEqual(await tab.evaluate(layout),[]);
      const positions=await tab.locator('#lengths figure').evaluateAll(nodes=>nodes.map(n=>{
        const f=n.getBoundingClientRect(),image=n.querySelector('img').getBoundingClientRect();
        return [f.top,Math.abs(f.left+f.width/2-image.left-image.width/2)];
      }));
      assert(positions.every(p=>p[1]<3));
      assert.equal(new Set(positions.map(p=>p[0])).size,width>860?1:2);
    }
    await tab.setViewportSize({width:1440,height:960});
    checked.push(k);
  }
  await tab.locator('#plate a[href="#cut"]').click();await tab.waitForSelector('#cut');
  return checked;
}
async function cuts(tab,report){
  const {hem,gallery}=report;
  await go(tab,'cut');
  const count=s=>tab.locator(s).count();
  const tap=q=>tab.locator(q).click();
  assert.equal(await count('#hemTable tbody tr'),3);
  assert.equal(await count('#fittings img'),gallery.coats?2:0);
  assert.equal(await tab.locator('#treatments').isVisible(),!!gallery.coats);
  if(gallery.coats){
    for(const look of ['b','a']){
      await tap('#treatments button[data-value="'+look+'"]');
      await tab.waitForFunction(()=>Array.from(document.querySelectorAll('#fittings img')).every(i=>i.complete&&i.naturalHeight===960));
      const paths=await tab.locator('#fittings img').evaluateAll(a=>a.map(i=>i.src.split('/').at(-1)));
      assert.deepEqual(paths,[1,2].map(k=>'coat'+k+'-full-'+look+'.webp'));
      if(look==='b')await snap(tab,'study');
      await tab.locator('#treatments button').last().click();
      assert.equal(await count('#fittings.close'),1);
      if(look==='b')await snap(tab,'skirts');
      for(const w of [320,390,620,861,1440]){
        await tab.setViewportSize({width:w,height:960});
        assert.deepEqual(await tab.evaluate(layout),[]);
      }
      await tab.locator('#treatments button').last().click();
      assert.equal(await count('#fittings.close'),0);
    }
  }
  const checked=await tab.evaluate(()=>{
    const data=JSON.parse(document.querySelector('#study').textContent).hem,plot=document.getElementById('skirts');
    const slider=document.getElementById('sweep'),views=[];
    function assertValue(rows,i){
      const exp=rows.map(r=>r.angles[i].toFixed(1)+'%');
      const actual=Array.from(document.querySelectorAll('#hemFacts b')).map(v=>v.textContent);
      if(exp.join()!==actual.join())throw Error('Wrong cut measurement');
    }
    for(const b of document.querySelectorAll('#levels button')){
      b.click();
      const level=Number(b.dataset.value),rows=data.records.filter(r=>r.level===level);
      const points=new Set([0,1,47,149,240,321,350,359,360,389,415,519,677,707,719]);
      for(const action of document.querySelectorAll('#where button')){
        action.click();
        if(slider.value!==action.dataset.value)throw Error('Failed to seek');
        points.add(+slider.value);
        assertValue(rows,+slider.value);
      }
      for(const n of points){
        slider.value=n;slider.dispatchEvent(new Event('input'));
        assertValue(rows,n);
      }
      const rgba=plot.getContext('2d').getImageData(0,0,plot.width,plot.height).data;
      let blue=0,warm=0;
      for(let i=0;i<rgba.length;i+=4){
        if(rgba[i]===66&&rgba[i+1]===109&&rgba[i+2]===158)blue++;
        if(rgba[i]===230&&rgba[i+1]===173&&rgba[i+2]===83)warm++;
      }
      if(blue<500||warm<200)throw Error('Missing cut data');
      views.push({level,points:points.size});
    }
    return views;
  });
  assert.equal(checked.length,4);
  assert.equal(hem.records.length,8);
  await tab.locator('#sweep').press('Home');
  assert.equal(await tab.locator('#sweep').inputValue(),'0');
  await tab.locator('#sweep').press('End');
  assert.equal(await tab.locator('#sweep').inputValue(),'719');
  await tab.locator('#skirts').click();
  const selected=Number(await tab.locator('#sweep').inputValue());
  assert(selected>300&&selected<400);
  await tap('#where button[data-value="360"]');
  assert.match(await tab.locator('#hemNote').innerText(),/centre opening/);
  return checked;
}
async function run(){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL);}catch{}
  const expected=source(),{report,hash}=expected;
  const browser=await chromium.launch({
    executablePath:process.env.CHROME_PATH||path.join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),
    headless:true,args:['--disable-background-networking','--disable-sync','--disable-component-update',
      '--disable-extensions','--disable-gpu','--mute-audio']
  });
  try{
    const tab=await open(browser,{width:1440,height:960});
    const count=s=>tab.locator(s).count(),read=s=>tab.locator(s).innerText();
    const click=s=>tab.locator(s).click();
    await tab.goto(url);await tab.waitForSelector('[data-ready=yes]');
    const links=await tab.locator('a').evaluateAll(a=>a.filter(v=>!v.hidden).map(v=>v.href));
    for(const link of links){
      assert(link.startsWith('file:'));
      assert(fs.statSync(fileURLToPath(link)).isFile());
    }
    assert.equal(await count('#paths button'),12);
    assert.equal(await count('#portraits img'),report.gallery.portraits?2:0);
    if(report.gallery.portraits)assert(await tab.locator('img').evaluateAll(list=>list.every(v=>v.complete&&v.naturalWidth===864)));
    for(const view of views){
      await go(tab,view);await snap(tab,view);
      for(const width of widths){
        await tab.setViewportSize({width,height:860});
        const issues=await tab.evaluate(layout);
        assert.deepEqual(issues,[],view+' at '+width+' px '+issues.slice(0,4).join(', '));
        if(width===390&&view==='wings')await snap(tab,'mobile');
      }
      await tab.setViewportSize({width:1440,height:960});
    }
    const plate=await uniforms(tab,report);
    const levels=await cuts(tab,report);
    await go(tab,'trials');
    if(report.revision){
      assert.equal(await count('#modes button'),report.replies?5:4);
      await click('#modes button[data-value="coat"]');
      assert.equal(await read('#sha'),report.coat.sha);
      assert.match(await read('#fileTitle'),/252 of 254/);
      assert.equal(await count('.lit'),0);
      assert.equal(await tab.locator('#testFacts b').first().innerText(),'0.1');
      await snap(tab,'coattrial');
      if(report.replies){
        await click('#modes button[data-value="replies"]');
        assert.equal(await read('#sha'),report.replies.sha);
        assert((await read('#firstLine')).includes(report.replies.replies[0].line));
        assert.equal(await tab.locator('#testFacts b').first().innerText(),'0.1');
      }
      for(const [key,countOn,gain] of [['wing',1,'0.1'],['call',0,'0.3'],['control',0,'0.1']]){
        await click('#modes button[data-value="'+key+'"]');
        assert.equal(await count('.card'),6);assert.equal(await count('.lit'),countOn);
        assert.equal(await tab.locator('#testFacts b').first().innerText(),gain);
        assert.equal(await tab.locator('#two').isVisible(),false);
        if(countOn){
          assert.match(await read('.lit'),/4 · 48/);
          await snap(tab,'flag');
        }
        if(key!=='control')assert.equal(await read('#sha'),report.alternatives.find(r=>r.kind===key).sha);
      }
    }else{
      assert.equal(await count('#modes button'),0);assert.match(await read('#fileTitle'),/controls only/);
    }
    await go(tab,'wings');
    for(let i=0;i<12;i++){
      await tab.locator('#paths button').nth(i).click();
      assert.equal(await count('#paths .related'),i%6>=2?1:0);
      assert((await read('#slotNote')).length>20);
      if(report.replies)assert.equal(await tab.locator('#quote').isVisible(),i>=2);
    }
    await click('#wings a[href="#calls"]');
    await tab.waitForSelector('#calls');
    assert.equal(await tab.locator('#event').inputValue(),'3138');
    assert.equal(await count('#event option'),report.rows.length);
    // Sweep every displayed event and every available alternative. The
    // renderer should keep identity and neighboring rows in agreement.
    const traversed=await tab.evaluate(()=>{
      const model=JSON.parse(document.querySelector('#study').textContent);
      const select=document.querySelector('#event');
      let slots=0;
      for(const r of model.rows){
        select.value=String(r.i);select.dispatchEvent(new Event('change'));
        if(document.querySelectorAll('#orderPaths button').length!==r.refs)throw Error('Slot count');
        for(const [i,id] of r.slots.entries()){
          document.querySelectorAll('#orderPaths button')[i].click();
          const list=document.querySelectorAll('#siblings button');
          const sample=model.takes.find(t=>t.id===id);
          if(list.length!==(sample?sample.rows.length-1:0))throw Error('Related rows');
          const active=document.querySelector('#orderPaths [aria-pressed=true]');
          if(!active.textContent.includes(document.querySelector('#chosenName').textContent))throw Error('Wrong selection');
          slots++;
        }
      }
      return slots;
    });
    assert.equal(traversed,report.rows.reduce((n,r)=>n+r.refs,0));
    await click('#presets button[data-value="3145"]');assert.match(await read('#catalogueNote'),/pikemen/);
    await click('#presets button[data-value="3135"]');
    if(report.revision){
      await tab.locator('#orderPaths button').nth(2).click();
      const title=await read('#chosenName');
      await tab.locator('#siblings button').first().click();
      assert.equal(await read('#chosenName'),title);
    }
    await go(tab,'steps');
    assert.equal(await read('#readout'),'4.820 s');
    assert.deepEqual(await tab.locator('#points b').allTextContents(),['0.272 m','1.044 m']);
    await click('#timeline button[data-value="1"]');
    assert.equal(await count('#cues button'),8);
    assert.deepEqual(await tab.locator('#points b').allTextContents(),['Ended','0.060 m']);
    await click('#timeline button[data-value="0"]');
    assert.equal(await count('#cues button'),7);
    for(const key of ['feet','wrist','shift']){
      await click('#metric button[data-value="'+key+'"]');
      for(const mark of report.motion.cues[0]){
        await click('#cues button[data-value="'+mark.time+'"]');
        assert.equal(await tab.locator('#clock').inputValue(),String(mark.time));
      }
      const colored=await tab.locator('#plot').evaluate(el=>{
        const p=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
        let orange=0,green=0;
        for(let i=0;i<p.length;i+=4){
          if(p[i]===247&&p[i+1]===189&&p[i+2]===86)orange++;
          if(p[i]===122&&p[i+1]===219&&p[i+2]===198)green++;
        }
        return [orange,green];
      });
      assert(colored.every(n=>n>250),'No plotted curves');
    }
    await tab.locator('#clock').press('End');
    assert.deepEqual(await tab.locator('#points b').allTextContents(),['Ended','0.000 m']);
    await tab.locator('#seek button').nth(2).click();assert.equal(await read('#readout'),'3.120 s');
    await tab.locator('#seek button').nth(3).click();assert.equal(await read('#readout'),'3.500 s');
    await click('#lastStep');assert.equal(await read('#readout'),'4.820 s');
    await go(tab,'clip');
    const clips=await sound(tab,expected);
    assert.equal(await tab.evaluate(()=>window.unexpectedPlayback),0);
    await tab.close();
    const scales=[1,1.5,2];
    for(const scale of scales){
      const desktop=await open(browser,{width:3840/scale,height:2160/scale},scale);
      for(const view of views){
        await desktop.goto(url+'#'+view);await desktop.reload();
        await desktop.waitForSelector('#'+view);
        assert.deepEqual(await desktop.evaluate(layout),[]);
        assert.equal(await desktop.evaluate(()=>devicePixelRatio*innerWidth),3840);
        assert.equal(await desktop.locator('nav a[aria-current=page]').getAttribute('href'),'#'+view);
      }
      await desktop.goto(url+'#plate');await desktop.reload();
      await desktop.waitForSelector(plate.length?'#plate':'#wings');
      assert.deepEqual(await desktop.evaluate(layout),[]);
      assert.equal(await desktop.locator('#lengths img').count(),plate.length);
      await desktop.close();
    }
    assert.deepEqual(errors,[]);
    const reportOut={page:hash,widths,scales,views,links:links.length,rows:report.rows.length,slots:traversed,
      audio:clips,levels,plate,output,errors};
    save('coordination/orders/browser.json',JSON.stringify(reportOut,null,2)+'\n');
    console.log('Orders viewer • '+hash.slice(0,16)+' • '+widths.length+' widths, '+views.length+' views, '+plate.length+' dress comparisons, '+
      scales.length+' 4K scales, '+traversed+' slots and '+clips.tests+' in-memory recordings. No playback.');
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
