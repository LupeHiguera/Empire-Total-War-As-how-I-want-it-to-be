'use strict';
// Optional offline rendering and handoff test. Reads generated geometry
// and a calibration page. No playback, profile access or game automation.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL,fileURLToPath}=require('node:url'),{chromium}=require('playwright');
const api=require('./sight.js');
const folder=path.resolve(__dirname,'../../local/coordination');
const widths=[320,360,390,480,600,650,651,768,810,950,951,1024,1100,1101,1280,1440,1920,2560,3840];
async function check(){
  const chrome=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(chrome)?chrome:undefined,
    args:['--disable-background-networking','--disable-sync','--disable-component-update','--mute-audio']});
  try{
    const t=await browser.newPage({offline:true,viewport:{width:1440,height:990}});
    t.setDefaultTimeout(6000);
    const errors=[];
    t.on('pageerror',e=>errors.push(e.message));
    t.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('Network request');});
    t.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,140));});
    const get=id=>t.locator('#'+id),say=id=>get(id).innerText();
    const act=s=>get('presets').getByRole('button',{name:s,exact:true}).click();
    const methods=t.locator('#methods button'),opt=i=>methods.nth(i);
    await t.goto(pathToFileURL(path.join(folder,'deckwatch.html')).href);
    const boards=JSON.parse(await get('models').textContent()).map(api.prepare);
    assert.equal(boards.length,await t.locator('#hull option').count());
    const links=await t.locator('a').evaluateAll(ns=>ns.map(n=>n.href));
    assert(links.length>=6);
    for(const link of links)assert(link.startsWith('file:')&&fs.existsSync(fileURLToPath(link)),link);
    async function verify(board,pose,plan,mode,errors=[0,0]){
      const expected=api.score(board,pose,plan,mode,errors);
      assert.deepEqual(await t.locator('#map [data-station]').evaluateAll(ns=>ns.map(n=>n.dataset.kind)),
        expected.items.map(x=>x.kind));
      const k=api.modes.indexOf(mode);
      assert.equal(await opt(k).getAttribute('aria-pressed'),'true');
      const report=expected.counts.right+' / '+expected.counts.total+' in own box';
      assert.equal(await opt(k).locator('em').innerText(),report);
      assert.equal(await t.locator('#map .halo[opacity="1"]').count(),1);
      assert.equal(await t.locator('#table tr').count(),3);
      assert.equal(await t.locator('#tracks .track').count(),3);
      assert.match(await say('quickResult'),/169/);
    }
    async function layout(board){
      for(const width of widths){
        await t.setViewportSize({width,height:990});
        const bad=await t.evaluate(()=>{
          const overflow=[...document.querySelectorAll('main,header,article,div,button,td,th,h1,h2,label,select,p,summary')]
            .filter(n=>n.clientWidth&&n.clientWidth+1<n.scrollWidth).map(n=>n.id||n.tagName);
          if(document.documentElement.scrollWidth>innerWidth)overflow.push('page');
          for(const id of ['map','stressMap']){
            const svg=document.getElementById(id),view=svg.viewBox.baseVal;
            for(const node of svg.querySelectorAll('text,rect,g[data-station]')){
              const area=node.getBoundingClientRect(),bounds=svg.getBoundingClientRect();
              if(!view.width||area.left<bounds.left-1||area.right>bounds.right+1||
                area.top<bounds.top-1||area.bottom>bounds.bottom+1)overflow.push(id+' item');
            }
          }
          return overflow;
        });
        assert.deepEqual(bad,[],board.name+' at '+width+' px • '+bad.join(', '));
        if(process.argv.includes('--preview')&&[390,1440].includes(width)){
          const file='deckwatch-'+board.key+'-'+width+'.png';
          await t.screenshot({fullPage:true,path:path.join(folder,file)});
        }
      }
      await t.setViewportSize({width:1440,height:990});
    }
    for(const [i,b] of boards.entries()){
      await get('hull').selectOption(String(i));
      await get('reset').click();
      await verify(b,api.presets.heel,'grape','fixed');
      assert.equal(await t.locator('#station option').count(),b.guns.length);
      if(b.key==='gnw_nordstjernan'){
        assert.match(await say('answer'),/^7 lights/);
        assert.match(await say('pointDetail'),/No. 6 .*185 → 202.*Middle/);
        assert.match(await say('intro'),/14 Middle/);
        assert.match(await say('together'),/Upper \+ Middle \+ Lower/);
        assert.match(await say('separation'),/50%/);
      }
      const first=await get('station').inputValue();
      await get('next').click();assert.notEqual(await get('station').inputValue(),first);
      await t.locator('#map [data-station="0"]').click();
      assert.equal(await get('station').inputValue(),'0');
      await get('station').selectOption(first);
      await t.locator('#sensitivity summary').click();
      assert.equal(await t.locator('#stressMap rect').count(),169);
      await layout(b);
      if(b.key==='gnw_nordstjernan'){
        assert.match(await say('stressResult'),/81 kept/);
        await get('missAim').click();
        await verify(b,api.presets.heel,'grape','pair',[-2,-5]);
        assert.match(await say('pointDetail'),/Upper \+ Middle/);
      }else assert(await get('missAim').isDisabled());
      await t.locator('#stressMap [data-i="0"]').click();
      await verify(b,api.presets.heel,'grape','pair',[-6,-6]);
      await get('fore').press('ArrowRight');
      await verify(b,api.presets.heel,'grape','pair',[-6,-5]);
      await get('perfect').click();
      await verify(b,api.presets.heel,'grape','pair');
      await t.locator('#sensitivity summary').click();
      for(const [k,label] of ['Level','Heel','Drift','Tilt','Combined'].entries()){
        await act(label);
        const v=Object.values(api.presets)[k];
        for(const plan of api.plans){
          await get('plan').selectOption(plan);
          for(const [n,mode] of api.modes.entries()){
            await opt(n).click();await verify(b,v,plan,mode);
          }
        }
      }
      await get('reset').click();
      for(const sign of [-1,1]){
        for(const id of ['heel','bank','down'])await get(id).press(sign<0?'Home':'End');
        await verify(b,{heel:16*sign,bank:4*sign,down:32*sign},'grape','fixed');
      }
    }
    await t.locator('a[href$="#drift"]').click();
    await get('motionPanel').waitFor({state:'visible'});
    assert.match(await say('motionDistance'),/30 px down/);
    await t.goBack();
    await t.locator('a[href$="#decks"]').click();
    await get('deckTip').waitFor({state:'visible'});
    assert.equal(await get('mode').inputValue(),'decks');
    assert(await get('motionPanel').isHidden());
    assert.deepEqual(errors,[]);
    console.log('Deck camera viewer • '+boards.length+' hulls, '+widths.length+' widths, all 45 preset, source and alignment combinations per hull, coordinate limits, error map and clip links.');
  }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
