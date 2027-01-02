'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {page,transcript}=require('./check.cjs');
const C=require('./cases.cjs'),P=require('./policy.js');
const root=path.resolve(__dirname,'../../../local/coordination'),file=path.join(root,'support.html');
const source=fs.readFileSync(file,'utf8');
const data=JSON.parse(source.match(/id="data">(.+)<\/script>/)[1]);
assert.equal(page(data)===source,true,'Regenerate support.html first');
async function check(){
  const browser=await chromium.launch({
    executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless:true,args:['--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio']
  });
  const widths=[320,360,369,370,390,412,480,570,571,695,750,821,910,911,1000,1100,1160,1161,1280,1440,1920,2560,3840];
  const errors=[];
  try{
    const tab=await browser.newPage({offline:true,viewport:{width:1440,height:980}});
    tab.setDefaultTimeout(6000);
    const address=pathToFileURL(file).href;
    tab.on('request',r=>{if(r.url()!==address)errors.push(r.url());});
    tab.on('pageerror',e=>errors.push(e.message));
    tab.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await tab.goto(address);
    const string=id=>tab.textContent('#'+id);
    const mode=key=>tab.locator('[data-mode="'+key+'"]').click();
    const set=(k,n)=>tab.locator('#'+k).evaluate((input,value)=>{
      input.value=value;input.dispatchEvent(new Event('input'));
    },n);
    const snap=async id=>{
      if(!process.argv.includes('--preview'))return;
      const target=path.join(root,'support-'+id+'.png');
      assert(fs.lstatSync(root).isDirectory()&&fs.realpathSync(root)===root);
      if(fs.existsSync(target)){
        const stat=fs.lstatSync(target);assert(stat.isFile()&&stat.nlink===1);
      }
      await tab.screenshot({fullPage:true,path:target});
    };
    const layout=async width=>{
      const issues=await tab.evaluate(()=>{
        const issues=[];
        if(document.documentElement.scrollWidth>innerWidth)issues.push('page');
        for(const el of document.querySelectorAll('button,header,select,.snapshot>div,.variables label,.table-wrap,.key,.panel,footer,.matrix,.intro,.choice,.strip')){
          if(el.scrollWidth-el.clientWidth>1)issues.push(el.tagName+' '+el.className+' '+el.id);
        }
        const art=document.querySelector('svg');
        if(/NaN|Infinity|undefined/.test(art.innerHTML)||art.clientHeight<120)issues.push('chart');
        const parent=document.querySelector('.chart').getBoundingClientRect(),box=art.getBoundingClientRect();
        if(box.bottom>parent.bottom+1||box.top<parent.top-1)issues.push('vertical clipping');
        return issues;
      });
      assert.deepEqual(issues,[],'Overflow at '+width+' '+issues);
    };
    assert.equal(await string('finding'),'Responsive · 1 s apart');
    assert.match(await string('change'),/2 s sooner/);
    assert.equal(await string('moment'),'+7 s');
    const times=()=>tab.locator('.band em').allTextContents();
    assert.deepEqual(await times(),['+6 s','+6 s','+6 s','+9 s','+6 s','+7 s']);
    assert.equal(await tab.locator('.motion').count(),data.earlier.filter(r=>r.track?.length>=5&&r.target).length);
    assert.equal(await tab.locator('#grid button').count(),91);
    for(const width of widths){
      await tab.setViewportSize({width,height:960});
      await layout(width);
      if([390,1440].includes(width))await snap(width);
    }
    await tab.setViewportSize({width:1440,height:980});
    await tab.uncheck('#hold');
    assert.match(await string('change'),/same order time/);
    assert.deepEqual(await times(),['0 s','+1 s','0 s','+3 s','0 s','+3 s']);
    await tab.check('#hold');
    await mode('S');
    assert.equal(await string('moment'),'+9 s');
    assert.match(await string('reason'),/\+10 s.+outside sector.+\+11 s/);
    await tab.locator('#tick').press('ArrowRight');
    assert.equal(await string('moment'),'+9.5 s');
    await tab.click('#next');
    assert.match(await string('nowB'),/outside sector/);
    await snap('cut');
    await tab.click('#previous');await tab.click('#jump');
    assert.equal(await string('moment'),'+9 s');
    await tab.click('#resetTime');assert.equal(await string('moment'),'-2 s');
    await tab.click('#play');
    await tab.waitForFunction(()=>Number(document.querySelector('#tick').value)>1);
    await tab.click('#play');assert.equal(await string('play'),'Play');
    await set('tick',30);await tab.click('#play');
    await tab.waitForFunction(()=>document.querySelector('#play').textContent==='Play');
    assert(await tab.isDisabled('#next'));
    let scenarios=0;
    for(const preset of C.presets){
      await tab.selectOption('#preset',preset.key);
      for(const [hold,protect] of [[false,false],[true,false],[true,true]]){
        await tab.setChecked('#hold',hold);
        assert.equal(await tab.isDisabled('#protect'),!hold);
        if(hold)await tab.setChecked('#protect',protect);
        const results=C.compare(C.make(preset.key,{hold,protect}));
        const expected=results.flatMap(r=>r.grants.map(g=>{
          if(!g.tick)return 'Held';
          const t=C.seconds(g.tick);
          return (g.status==='returned'?'Back ':'')+(t>0?'+':'')+t+' s';
        }));
        assert.deepEqual(await times(),expected);
        for(const m of P.modes){
          await mode(m);
          assert.equal(await tab.getAttribute('[data-mode="'+m+'"]','aria-pressed'),'true');
        }
        scenarios++;
      }
    }
    assert.match(await string('hazard'),/earlier on 92 paths.+recovers 6/);
    assert.match(await string('uneven'),/475.+gained 35 pairs and lost 6/);
    assert.deepEqual(await tab.locator('#openings td').allTextContents(),
      ['No hold','952','952','952','86 m hold','946','366','946','With warning','952','366','952']);
    await tab.click('#fast');
    assert.equal(await string('finding'),'Responsive · Interrupted');
    await tab.check('#protect');
    assert.equal(await string('finding'),'Responsive · Together');
    assert.match(await string('change'),/danger warning/);
    assert.equal(await string('moment'),'+3 s');
    await snap('warning');
    await tab.click('#swerve');
    assert.equal(await string('finding'),'Responsive · 1.5 s apart');
    await tab.check('#protect');
    assert.equal(await string('finding'),'Responsive · Interrupted');
    await tab.uncheck('#hold');
    assert(!(await tab.isChecked('#protect')));
    await tab.click('#turn');
    assert.equal(await string('finding'),'Responsive · Interrupted');
    await mode('S');assert.equal(await string('finding'),'Fixed wait · 3 s apart');
    await snap('turn');
    await tab.click('#front');
    assert.match(await string('pattern'),/in 73.+in 42/);
    const starts=await times();
    await set('window',6);
    assert.deepEqual(await times(),starts);
    assert.match(await string('pattern'),/in 32.+in 32/);
    await set('prepare',6);
    assert.notDeepEqual(await times(),starts);
    await set('distance',60);await set('speed',14);await set('angle',25);await set('spacing',50);
    assert.match(await string('assumption'),/Preparation/);
    await tab.click('#reset');
    assert.deepEqual(await times(),starts);
    const cells=tab.locator('#grid button');
    assert.equal(await tab.locator('#grid [tabindex="0"]').count(),1);
    await cells.first().press('ArrowRight');
    await tab.keyboard.press('ArrowDown');
    await tab.keyboard.press('Enter');
    assert.equal(await tab.inputValue('#distance'),'65');
    assert.equal(await tab.inputValue('#speed'),'4');
    await cells.last().click();
    assert.equal(await tab.inputValue('#distance'),'120');
    assert.equal(await tab.inputValue('#speed'),'14');
    await tab.locator('summary').last().click();
    const log=tab.locator('#log');
    const load=async text=>{
      await log.setInputFiles({name:'example.txt',mimeType:'text/plain',buffer:Buffer.from(text)});
      await tab.waitForFunction(()=>!!document.getElementById('record').textContent);
    };
    for(const key of P.codes){
      await load(transcript(data.id,key,'approach'));
      assert.match(await string('record'),/31 matching samples/);
      assert.equal((await string('record')).includes('with hold'),/^[usr]$/.test(key));
      assert.equal((await string('record')).includes('with warning'),/^\d$/.test(key));
      await tab.click('#clear');
      assert.equal(await string('record'),'');
    }
    const msg=transcript(data.id);
    for(const bad of [msg+'\n'+msg,msg.replace('deployed','<img src=x>'),msg.replace(',arc,arc,',',arc,free,'),
      msg.replace(data.id,'1111111111111111'),'x'.repeat(512*1024+1)]){
      await load(bad);assert.match(await string('record'),/Could not verify/);
      assert.equal(await tab.locator('img').count(),0);await tab.click('#clear');
    }
    await load(msg.slice(0,msg.lastIndexOf('\n')));
    assert.match(await string('record'),/incomplete/);
    await tab.locator('summary').first().click();
    await tab.selectOption('#preset','flank');
    for(const width of [320,390,911,1440,3840]){
      await tab.setViewportSize({width,height:980});
      await layout(width);
    }
    assert.deepEqual(errors,[]);
    console.log(widths.length+' widths, '+scenarios+' cases, nine order codes, keyboard, playback and 15 local log checks. No external requests.');
  }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
