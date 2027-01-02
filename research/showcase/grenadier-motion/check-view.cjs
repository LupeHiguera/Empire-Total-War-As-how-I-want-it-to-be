'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {home,save}=require('./build.cjs');
const {readSource}=require('../motion/build.cjs');
const {digest}=require('../../../coordination/variant.cjs');
async function check(){
  try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL)}catch{}
  const report=JSON.parse(fs.readFileSync(path.join(home,'report.json'),'utf8'));
  const html=path.join(home,'index.html');
  const {revision,pack}=readSource();
  assert.equal(report.revision,revision);assert.equal(report.pack,pack);
  assert.equal(report.page,digest(fs.readFileSync(html)));
  assert.equal(report.defaultCoat,'A');assert.equal(report.studyInPack,false);
  assert.equal(report.studyTextures[1],report.textures[1]);
  for(const [index,field] of [[0,'diffuse'],[2,'gloss_map']]){
    assert.equal(report.materials[field].source,report.textures[index]);
    assert.equal(report.materials[field].study,report.studyTextures[index]);
    assert.notEqual(report.textures[index],report.studyTextures[index]);
  }
  const exe=process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser=await chromium.launch({headless:true,executablePath:fs.existsSync(exe)?exe:undefined,
    env:{...process.env,TEMP:home,TMP:home,TMPDIR:home},
    args:['--disable-background-networking','--disable-sync','--disable-component-update','--use-angle=swiftshader']});
  try{
    const errors=[],requests=[];
    const tab=await browser.newPage({offline:true,viewport:{width:1210,height:840}});
    tab.on('pageerror',e=>errors.push(e.message));tab.on('request',r=>requests.push(r.url()));
    tab.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
    tab.setDefaultTimeout(9000);
    const url=pathToFileURL(html).href,$=s=>tab.locator(s),click=s=>$(s).click();
    const view=()=>$('#stage').screenshot(),frame=async()=>+(await $('#timeline').inputValue());
    const pose=async n=>{await click('[data-frame="'+n+'"]');assert.equal(await frame(),n)};
    await tab.goto(url);await $('#loading').waitFor({state:'hidden'});
    assert.equal(await $('#revision').textContent(),'Build '+revision);
    assert.equal(await $('header a').getAttribute('href'),'../grenadiers/index.html');
    assert.equal(await $('[data-coat="A"]').getAttribute('aria-pressed'),'true');
    assert.equal(await frame(),43);
    assert.equal(await $('#distance').textContent(),'Wrist · 132 mm');
    const still=await view();assert(still.length>34000);
    save('still.png',await tab.screenshot({fullPage:true}));
    const css=await tab.addStyleTag({content:'#stage{position:fixed!important;top:0;left:0;z-index:20;width:720px!important;height:412px!important;min-height:412px!important;flex:none!important} #camera,#zoom{display:none!important}section{border-radius:0} #caption{top:25px;left:27px;bottom:auto} #caption small{font-size:12px} #caption b{font-size:30px}'});
    await tab.waitForFunction(()=>document.getElementById('view').width===720);
    await tab.evaluate(()=>{state.zoom=2.04;state.dx=-.16;state.dy=.19;state.yaw=-25;step(43)});
    const cover=await view();assert.equal(cover.readUInt32BE(16),720);assert.equal(cover.readUInt32BE(20),412);
    save('cover.png',cover);
    await css.evaluate(node=>node.remove());await click('#reset');
    await click('[data-focus=coat]');await click('[data-angle="0"]');
    const settings=()=>tab.evaluate(()=>{const {coat,...rest}=state;return rest});
    const initial=await settings(),area=await $('#view').boundingBox();
    // Compare the chest independently of the changing caption and buttons.
    const chest=()=>tab.screenshot({clip:{x:area.x+area.width/2-120,y:area.y+area.height/2-98,width:240,height:196}});
    const base=await chest();
    await click('[data-coat=B]');assert.deepEqual(await settings(),initial);
    assert(!base.equals(await chest()));assert.match(await $('#archive').textContent(),/Gallery/);
    save('study.png',await view());
    await click('[data-coat=A]');assert.deepEqual(await settings(),initial);
    assert(base.equals(await chest()));await click('#reset');
    await click('[data-focus=hand]');save('hold.png',await view());
    await click('#mark');assert(await $('#locator').isHidden());await click('#mark');
    await click('#reset');await click('#gun');assert(!still.equals(await view()));await click('#gun');
    const box=await $('#view').boundingBox(),x=box.x+box.width*.54,y=box.y+box.height*.42;
    await tab.mouse.move(x,y);await tab.mouse.down();await tab.mouse.move(x+83,y+15);await tab.mouse.up();
    assert.equal(await $('#camera button[aria-pressed=true]').count(),0);
    const turned=await view();assert(!still.equals(turned));
    await click('#plus');assert(!turned.equals(await view()));await click('#reset');
    await click('[data-focus=head]');await click('[data-angle="180"]');await click('#reset');
    // Observe actual draw calls as well as the independent on-screen locator.
    await tab.evaluate(()=>{
      const paint=gl.drawElements.bind(gl);
      window.parts=[];
      gl.drawElements=(mode,n,type,offset)=>{window.parts.push(n);paint(mode,n,type,offset)};
    });
    for(const [track,frames] of [['anim',[0,25,26,43,59,61,62,63,108]],['patch',[0,29,43,61,66,69,70,132]]]){
      await click('[data-track='+track+']');
      assert.equal(await frame(),0);
      assert.equal(await $('#held').isVisible(),track==='anim');
      for(const f of frames){
        await tab.evaluate(()=>{window.parts.length=0});
        if(f===25)await $('#timeline').fill('25');else await pose(f);
        const visible=track==='anim'&&f>=26&&f<62;
        assert.equal(await $('#locator').isVisible(),visible||track==='patch');
        const status=await tab.evaluate(()=>({calls:window.parts.slice(),n:models.grenade.base}));
        assert(status.calls.length>=4);
        assert.equal(status.calls.includes(status.n),visible,track+' frame '+f);
      }
    }
    await tab.keyboard.press('ArrowLeft');assert.equal(await frame(),131);
    await click('#next');assert.equal(await frame(),132);
    await pose(66);assert.equal(await $('#instant').textContent(),'Hand highest');
    await click('#play');await click('[data-coat=B]');
    assert.equal(await $('#play').textContent(),'Pause');
    await tab.waitForTimeout(230);await click('#play');assert(await frame()>66);
    await click('[data-track=anim]');assert.equal(await $('[data-coat=B]').getAttribute('aria-pressed'),'true');
    await click('[data-coat=A]');await pose(108);await click('#prev');
    await click('#play');await tab.waitForFunction(()=>document.getElementById('play').textContent==='Play');
    assert.equal(await frame(),108);await pose(43);
    for(const width of [960,768,390,340]){
      await tab.setViewportSize({width,height:842});await tab.waitForTimeout(70);
      assert(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at '+width);
      if(width===390)save('phone.png',await tab.screenshot({fullPage:true}));
    }
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[url]);
    console.log('Verified '+revision+', both coats, A/B/A chest pixels, motion and camera continuity, grenade draws, playback, framing, four widths and isolated local loading.');
  }finally{await browser.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1});
