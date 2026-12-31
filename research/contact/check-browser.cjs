'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {synthetic}=require('./test-film.cjs');
const out=path.resolve(__dirname,'../../local/coordination');
const widths=[320,360,390,480,640,768,960,1024,1440,2194,3840];
// Measure the browser's downsampling with a chart of coloured squares.
// One source draw per screen size. Feed isolated tiles through the same
// detector so a brighter neighbour cannot rescue a missed small square.
async function resolutionTest(page){
  return page.evaluate(()=>{
    const sides=[3,5,8,10,12,15,20],offsets=[[0,0],[.5,0],[0,.5],[.5,.5]];
    const cases=sides.flatMap(side=>offsets.map(([x,y])=>({side,x,y})));
    const measurements=[];
    const c=document.createElement('canvas'),s=document.createElement('canvas');
    const source=c.getContext('2d',{willReadFrequently:true});
    const scaled=s.getContext('2d',{willReadFrequently:true});
    const w=128,h=86;
    for(const width of [1280,1920,2560,3840]){
      c.width=width;c.height=width*9/16;
      [s.width,s.height]=reviewSignals.dimensions(c.width,c.height);
      const zoom=width/s.width;
      source.fillStyle='#314f45';source.fillRect(0,0,c.width,c.height);
      scaled.drawImage(c,0,0,s.width,s.height);
      const base=scaled.getImageData(0,0,w,h).data;
      source.fillStyle='#ffbb2b';
      for(const [i,{side,x,y}] of cases.entries()){
        const cx=(i%6+.5)*w,cy=(Math.floor(i/6)+.5)*h;
        source.fillRect(Math.round((cx+x)*zoom-side/2),Math.round((cy+y)*zoom-side/2),side,side);
      }
      scaled.drawImage(c,0,0,s.width,s.height);
      const passed=sides.map(()=>0);
      for(let i=0;i<cases.length;i++){
        const image=scaled.getImageData((i%6)*w,Math.floor(i/6)*h,w,h).data;
        const scan=reviewSignals.scan({mode:'ranks',width:w,height:h,zones:reviewSignals.presets('ranks')});
        scan.push(0,base);scan.push(33,base);scan.push(67,image);scan.push(100,base);
        const events=scan.finish().events;
        if(events.length>1||events.some(e=>e.area!==1||e.at!==67))throw Error('Unexpected tile signal');
        passed[Math.floor(i/offsets.length)]+=events.length;
      }
      measurements.push({width,height:c.height,passed});
    }
    const areas=[.46,.5,.54].map(x=>({x:x-.0125,y:.475,w:.025,h:.05}));
    const closeup=[];
    for(const focus of [false,true]){
      const view=reviewSignals.layout(c.width,c.height,areas,focus);
      const {x,y,w:sw,h:sh,width,height,zones}=view;
      s.width=width;s.height=height;
      const scan=reviewSignals.scan({mode:'ranks',width,height,zones});
      for(const t of [0,33,67,100]){
        source.fillStyle='#314f45';source.fillRect(0,0,c.width,c.height);
        if(t===67){
          source.fillStyle='#ffbb2b';
          for(const a of areas)source.fillRect(Math.round((a.x+a.w/2)*c.width)-1,c.height/2-1,3,3);
        }
        scaled.drawImage(c,x,y,sw,sh,0,0,width,height);
        scan.push(t,scaled.getImageData(0,0,width,height).data);
      }
      closeup.push({focus,source:[sw,sh],hits:scan.finish().events.length});
    }
    c.width=s.width=0;
    return {kind:'Synthetic solid warm squares, one 33 ms pulse, no footage or compression',
      sample:[768,432],sides,positions:offsets.length,measurements,closeup};
  });
}
async function run(){
  const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(chrome)?chrome:undefined,
    args:['--disable-background-networking','--disable-component-update','--disable-sync','--mute-audio']});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1280,height:960}});
    const errors=[];
    page.setDefaultTimeout(4500);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!/^(?:file|blob):/.test(r.url()))errors.push('Nonlocal resource');});
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.goto(pathToFileURL(path.join(__dirname,'index.html')).href);
    const chart=await resolutionTest(page);
    for(const m of chart.measurements)assert.equal(m.passed.at(-1),4,JSON.stringify(m));
    assert.equal(chart.closeup[1].hits,3);
    console.log('Sample chart • '+chart.sides.join('/')+' px squares, hits per four positions. '+
      chart.measurements.map(r=>r.width+'px '+r.passed.join('/')).join(' | '));
    console.log('4K chart • three 3px squares, full and cropped '+chart.closeup.map(v=>v.hits).join(' → '));
    const get=id=>page.locator('#'+id),read=id=>get(id).innerText();
    const click=id=>get(id).click();
    const pick=async i=>page.locator('#events button').nth(i).click();
    const confirm=async i=>{await pick(i);await click('visible');};
    const exportNotes=async()=>{
      const wait=page.waitForEvent('download');await click('export');
      const download=await wait;
      const data=fs.readFileSync(await download.path(),'utf8');
      assert(!/personal-name|data:image|blob:|file:|http|\.mp4|\.webm|"url"|"data"|"thumbs"|"pixels"/i.test(data));
      return JSON.parse(data);
    };
    async function checkCrops(){
      const crops=page.locator('#stills canvas');
      assert(await get('stills').isVisible());
      assert.equal(await crops.count(),3);
      assert.deepEqual(await crops.evaluateAll(rows=>rows.map(c=>{
        if(c.width>160||c.height>96)throw Error('Oversize retained crop');
        const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        return pixels.some((v,i)=>i%4===0&&v>=195&&v-pixels[i+2]>=60);
      })),[false,true,false]);
    }
    assert.deepEqual(errors,[]);
    assert.equal(await page.locator('#events button').count(),6);
    assert.match(await read('status'),/Synthetic/);
    assert(await get('deckTip').isHidden());
    await checkCrops();
    assert.equal(await get('step').inputValue(),'50');
    await click('next');assert.equal(await read('time'),'0.450 s');
    assert(await get('visible').isDisabled());
    assert(await get('stills').isHidden());
    await click('back');assert.equal(await read('time'),'0.400 s');
    await click('another');assert.match(await read('eventTitle'),/Second/);
    for(const i of [0,1,2])await confirm(i);
    assert.match(await read('spread'),/200 ms.*150–250 ms/);
    await click('exclude');assert.match(await read('spread'),/Confirm/);
    await click('uncertain');await click('visible');
    const mark=s=>page.locator('#marks button').filter({hasText:s}).click();
    await pick(0);await mark('Halt');
    await pick(2);await mark('Contact');await mark('Line formed');
    await pick(1);await mark('First aim');
    await get('bar').fill('0.3');await mark('In range');
    assert(await get('oneCycle').isVisible());
    assert.match(await read('cycleSummary'),/In range → Contact.*300 ms/);
    assert.equal(await get('cycleBand').count(),1);
    const sample=await exportNotes();
    assert.equal(sample.a.source,'sample');assert.equal(sample.a.marks.Contact,600);
    assert.equal(sample.a.summary.events[2].relation,'overlap');
    assert.equal(sample.a.summary.rows[0].before,true);
    assert.deepEqual(sample.a.cycle.rows.map(r=>r.at),[400,500,null]);
    assert.equal(sample.a.cycle.rows[2].edges,1);assert.equal(sample.cycleComparison,null);
    assert.match(await read('relative'),/Third \+200 ms/);
    await click('b');
    assert(await get('scan').isDisabled());await click('demo');
    await click('reverse');await click('scan');
    assert.match(await read('eventTitle'),/Third/);
    await click('copy');await click('scan');
    assert.match(await read('eventTitle'),/Front/);
    await pick(1);await mark('Halt');await confirm(0);
    await mark('First aim');
    assert(await get('elapsed').isVisible());
    assert.match(await read('waits'),/Halt → First aim.*-200 ms/);
    assert.match(await read('compare'),/-100 ms/);
    assert.match(await read('comparison'),/-150 ms to -50 ms/);
    await get('light').selectOption('both');
    assert.match(await read('comparison'),/same light filter/);
    assert.equal(await page.locator('#events button').count(),7);
    assert.equal((await exportNotes()).comparison,null);
    await get('light').selectOption('warm');
    await get('anchor').selectOption('1');
    assert.match(await read('comparison'),/Line formed/);
    await get('mode').selectOption('decks');
    assert(await get('copy').isDisabled());
    assert.equal(await page.locator('#events button').count(),5);
    assert.match(await read('comparison'),/same study/);
    await click('overlay');await click('overlay');
    await get('zone').selectOption('2');await page.locator('#edit summary').click();
    await get('x').fill('98');await click('apply');
    assert.match(await read('areaNote'),/inside/);
    await get('x').fill('15');await get('y').fill('40');await click('apply');
    assert.match(await read('areaNote'),/separate/);
    await click('redraw');
    assert(await get('scan').isDisabled());assert(await get('a').isDisabled());
    await click('apply');await click('redraw');
    assert.equal(await page.locator('#events button').count(),5);
    await click('redraw');
    // First area overlaps a former area. Only the three new areas matter.
    await get('y').fill('65');await click('apply');
    await get('y').fill('65');await click('apply');
    assert.match(await read('areaNote'),/separate/);
    await get('y').fill('40');await click('apply');
    await get('y').fill('15');await click('apply');
    assert.equal(await page.locator('#events button').count(),0);
    await click('scan');
    assert.match(await read('eventTitle'),/Lower/);
    await click('defaults');await click('scan');
    const rect=await get('field').boundingBox();
    await page.mouse.move(rect.x+rect.width*.18,rect.y+rect.height*.17);
    await page.mouse.down();
    await page.mouse.move(rect.x+rect.width*.82,rect.y+rect.height*.33,{steps:4});
    await page.mouse.up();
    assert.equal(await get('zone').inputValue(),'1');
    assert.equal(await page.locator('#events button').count(),0);
    await click('scan');
    assert.equal(await page.locator('#events button').count(),5);
    await click('a');await click('clearMarks');await get('anchor').selectOption('0');
    await click('demo');
    const testFile={name:'personal-name.webm',mimeType:'video/webm',buffer:await synthetic(page,'ranks')};
    await get('file').setInputFiles({...testFile,buffer:Buffer.from('bad')});
    assert.match(await read('status'),/Choose an MP4/);
    assert.equal(await page.locator('#events button').count(),6);
    await get('file').setInputFiles({...testFile,buffer:Buffer.alloc(2048)});
    await page.waitForFunction(()=>!document.querySelector('#file').disabled,null,{timeout:14000});
    assert.match(await read('status'),/No usable video/);
    for(const id of ['step','start','length','here'])assert(await get(id).isDisabled());
    await checkCrops();
    await get('file').setInputFiles(testFile);
    await page.waitForFunction(()=>!document.querySelector('#file').disabled,null,{timeout:14000});
    assert.match(await read('status'),/Local recording/,JSON.stringify(errors));
    await get('focus').selectOption('detail');
    assert.match(await read('resolution'),/No extra detail/);
    await get('focus').selectOption('full');
    await mark('Halt');
    const manual=await exportNotes();
    assert.equal(manual.a.marks.Halt,0);
    assert.equal(manual.a.result,null);
    assert.equal(manual.a.summary,null);
    assert.equal(manual.comparison,null);
    await click('clearMarks');
    await get('length').fill('31');await click('scan');
    assert.match(await read('status'),/30 seconds/);
    await get('length').fill('3');
    await click('scan');
    assert(await get('mode').isDisabled());assert(await get('file').isDisabled());
    await click('halt');assert.match(await read('status'),/stopped/);
    await click('scan');
    await page.waitForFunction(()=>document.querySelector('#halt').hidden,null,{timeout:19000});
    assert.match(await read('status'),/Completed/);
    const video=await exportNotes();
    assert.equal(video.a.source,'video');
    assert.equal(video.a.result.view.sourceWidth,240);
    assert.deepEqual(video.a.result.range,{start:0,end:2800});
    await checkCrops();
    assert.deepEqual(video.a.result.events.map(x=>[x.area,x.at]),[[0,400],[1,500],[2,600],[0,1700],[1,1700],[2,1700]]);
    assert(video.a.result.gaps.filter(g=>g.reason==='motion').length>=2);
    await confirm(2);await click('jump');await click('here');
    assert.equal(await get('start').inputValue(),'0.6');
    await click('scan');await click('halt');
    const kept=await exportNotes();
    assert.equal(kept.a.reviews[2],'visible');
    await checkCrops();
    await click('b');
    await get('file').setInputFiles({...testFile,buffer:await synthetic(page,'decks',true)});
    await page.waitForFunction(()=>!document.querySelector('#file').disabled,null,{timeout:14000});
    assert.match(await read('status'),/1280 × 720/);
    assert.equal(await get('mode').inputValue(),'decks');
    if(!await get('x').isVisible())await page.locator('#edit summary').click();
    await click('redraw');
    for(const top of [44,48.5,53]){
      await get('x').fill('45');await get('y').fill(String(top));
      await get('w').fill('12');await get('h').fill('3.5');
      await click('apply');
    }
    await get('focus').selectOption('detail');
    assert.match(await read('resolution'),/Tight view.*768 × 432/);
    await click('scan');
    await page.waitForFunction(()=>document.querySelector('#halt').hidden,null,{timeout:16000});
    assert.match(await read('status'),/Completed/);
    await checkCrops();
    const cropped=await exportNotes();
    assert.equal(cropped.b.result.view.w,768);
    assert.equal(cropped.b.result.view.sourceWidth,1280);
    assert.equal(cropped.comparison,null);
    assert.deepEqual(cropped.b.result.events.map(x=>[x.area,x.at]),[[0,400],[2,500]]);
    await click('a');
    await click('demo');
    await page.evaluate(()=>{for(const d of document.querySelectorAll('details'))d.open=true;});
    if(process.argv.includes('--preview')){
      fs.mkdirSync(out,{recursive:true});
      fs.writeFileSync(path.join(out,'contact-resolution.json'),JSON.stringify(chart,null,2)+'\n');
    }
    for(const width of widths){
      await page.setViewportSize({width,height:1050});
      const wide=await page.evaluate(()=>[...document.querySelectorAll('article,section,th,td,button,label,.box')]
        .filter(el=>el.scrollWidth-el.clientWidth>2).map(el=>el.tagName+' '+el.id+' '+el.textContent.slice(0,32)));
      assert.deepEqual(wide,[],width+'px '+wide.join(' | '));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(process.argv.includes('--preview')&&[390,1440].includes(width)){
        await page.evaluate(()=>window.scrollTo(0,0));
        await page.screenshot({path:path.join(out,'contact-'+width+'.png')});
        await get('review').evaluate(el=>el.scrollIntoView({block:'start'}));
        await page.screenshot({path:path.join(out,'contact-review-'+width+'.png')});
      }
    }
    // Only navigation to a new desk should initialize the naval comparison.
    await page.goto('about:blank');
    await page.goto(pathToFileURL(path.join(__dirname,'index.html')).href+'#decks');
    await page.setViewportSize({width:320,height:880});
    for(const k of ['a','b']){
      await click(k);assert.equal(await get('mode').inputValue(),'decks');
      assert.equal(await page.locator('#events button').count(),0);
      assert(await get('export').isDisabled());assert(await get('scan').isDisabled());
      assert(await get('deckTip').isVisible());assert.match(await read('deckTip'),/Middle for the 14/);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await click('demo');assert.equal(await page.locator('#events button').count(),5);
    await page.evaluate(()=>{location.hash='review';});
    assert.equal(await page.locator('#events button').count(),5);
    const markAt=async(label,t)=>{await get('bar').fill(t);await mark(label);};
    await markAt('Order','1.6');await markAt('End cycle','2.2');
    for(const i of [2,3,4])await confirm(i);
    assert.match(await read('cycleSummary'),/Order → End cycle.*600 ms/);
    await click('a');assert.equal(await page.locator('#events button').count(),0);
    await click('demo');await markAt('Order','0.3');await markAt('End cycle','1');
    for(const i of [0,1,3])await confirm(i);
    assert.match(await read('cycleSummary'),/shorter interval/);
    assert.match(await read('cycleType'),/Synthetic.*Matched/i);
    const limited=await exportNotes();
    assert.equal(limited.a.cycle.duration,700);
    assert.equal(limited.a.summary.rows[1].visible,1900);
    assert.deepEqual(limited.cycleComparison.rows.map(r=>r.offsets),[[100,100],[null,300],[200,500]]);
    assert.equal(limited.cycleComparison.source,'sample');
    assert.equal(await page.locator('#cycleRows tbody tr').nth(1).locator('td').first().innerText(),'—');
    for(const width of widths){
      await page.setViewportSize({width,height:900});
      assert.deepEqual(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('#oneCycle,#oneCycle th,#oneCycle td')]
        .filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.tagName)),[],width+'px cycle overflow');
      if(process.argv.includes('--preview')&&[390,1440].includes(width)){
        await get('oneCycle').screenshot({path:path.join(out,'contact-cycle-'+width+'.png')});
      }
    }
    await markAt('Turn','0.5');
    assert.match(await read('cycleSummary'),/Order → Turn/);
    assert.equal((await exportNotes()).cycleComparison,null);
    await markAt('Order','2.1');assert.match(await read('cycleSummary'),/must come after/);
    assert(await get('cycleRows').isHidden());assert.equal(await get('cycleBand').count(),0);
    await click('clearMarks');assert(await get('oneCycle').isHidden());
    await get('mode').selectOption('ranks');assert(await get('deckTip').isHidden());
    // New tab state only. Opening a recording must discard all planted
    // marks, reviews and candidate identities from its previous sample.
    await page.goto('about:blank');
    await page.goto(pathToFileURL(path.join(__dirname,'index.html')).href+'#rally');
    assert(await get('rallyTip').isVisible());
    assert.equal(await get('b').getAttribute('aria-pressed'),'true');
    assert.match(await read('eventTitle'),/Front.*7.100 s.*Visible/);
    await checkCrops();
    const sequence=page.locator('#runs button'),repeated=page.locator('#runs .later');
    assert.equal(await sequence.count(),5);
    assert.equal(await repeated.count(),1);
    assert.equal(await repeated.textContent(),'+7100 ms');
    assert.equal(await page.locator('#runs .rail i:not(.gap)').count(),5);
    assert.equal(await page.locator('#runs .rail .gap').count(),0);
    assert.equal(await page.locator('#runs .rail .again').count(),1);
    const positions=await page.locator('#runs .rail i').evaluateAll(nodes=>nodes.map(el=>{
      const end=el.getBoundingClientRect().right,rail=el.parentElement.getBoundingClientRect();
      return Math.round((end-rail.left)/(rail.width-1)*9000/100)*100;
    }));
    assert.deepEqual(positions,[3000,3000,7100,7100,7100]);
    assert.equal(await repeated.getAttribute('aria-current'),'true');
    const rally=await exportNotes();
    for(const record of [rally.a,rally.b]){
      assert.equal(record.source,'sample');assert.equal(record.example,'rally');
      assert.equal(record.result.frames,181);
    }
    assert.deepEqual(rally.cycleComparison.rows.map(r=>r.delta),[0,0,null]);
    const secondFront=rally.cycleComparison.b.rows[0].flashes[1];
    assert.deepEqual(secondFront,{index:1,at:7100,offset:7100,interval:[7050,7100]});
    for(const width of widths){
      await page.setViewportSize({width,height:900});
      assert.deepEqual(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('#oneCycle,#runs,#runs div,#rallyTip')]
        .filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.id||n.tagName)),[],width+'px signal overflow');
      if(process.argv.includes('--preview')&&[390,1440].includes(width)){
        await get('oneCycle').screenshot({path:path.join(out,'contact-rally-'+width+'.png')});
      }
    }
    await sequence.first().click();
    assert.equal(await get('a').getAttribute('aria-pressed'),'true');
    assert.match(await read('eventTitle'),/Front.*3.000 s/);await checkCrops();
    await repeated.click();
    assert.equal(await get('b').getAttribute('aria-pressed'),'true');
    assert.match(await read('eventTitle'),/Front.*7.100 s/);
    await click('exclude');
    assert.equal(await repeated.count(),0);assert.equal(await sequence.count(),4);
    await click('uncertain');
    assert.equal(await repeated.count(),0);
    assert.match(await read('runNote'),/unresolved/);
    await click('visible');assert.equal(await repeated.count(),1);
    await markAt('Contact','7.1');
    assert.equal(await sequence.count(),2);
    assert.equal(await repeated.count(),0);
    assert.equal((await exportNotes()).cycleComparison.b.rows[0].edges,1);
    await markAt('Contact','9');
    assert.equal(await repeated.count(),1);
    await click('redraw');assert(await repeated.isDisabled());await click('redraw');
    await get('light').selectOption('both');
    assert.equal(await sequence.count(),0);
    assert.equal(await page.locator('#events .yes').count(),0);
    await click('demo');
    assert(await get('rallyTip').isHidden());
    assert.equal(await page.locator('#events button').count(),7);
    assert.equal((await exportNotes()).cycleComparison,null);
    await click('a');await get('file').setInputFiles(testFile);
    await page.waitForFunction(()=>!document.querySelector('#file').disabled,null,{timeout:14000});
    assert.match(await read('status'),/Local recording/);
    assert.equal(await page.locator('#events button').count(),0);
    assert.equal(await page.locator('#marks [aria-pressed=true]').count(),0);
    assert(await get('sequence').isHidden());
    assert.equal((await exportNotes()).a,null);
    await page.goto('about:blank');
    await page.goto(pathToFileURL(path.join(__dirname,'index.html')).href+'#ranks');
    const choose=async file=>{
      await get('file').setInputFiles(file);
      await page.waitForFunction(()=>!document.querySelector('#file').disabled,null,{timeout:14000});
      assert.match(await read('status'),/Local recording/);
      await mark('Halt');
    };
    for(const k of ['a','b']){
      await click(k);assert(await get('export').isDisabled());
      assert.equal(await get('mode').inputValue(),'ranks');
      assert.match(await read('status'),/Choose a clip/);
    }
    await click('a');await choose(testFile);
    assert.equal((await exportNotes()).mediaPair,'unknown');
    await click('b');await choose({...testFile,name:'another-name.webm'});
    assert.equal((await exportNotes()).mediaPair,'indistinct');
    await choose({...testFile,buffer:await synthetic(page,'decks',true)});
    assert.equal((await exportNotes()).mediaPair,'different');
    assert.deepEqual(errors,[]);
    console.log('Frame review • 11 widths, matched repeat signals, both layouts, empty deck slots, local A/B notes, cancellation and silent video. '+
      video.a.result.frames+' rank and '+cropped.b.result.frames+' deck samples, eight expected signals.');
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
