'use strict';
// Headless regression on the local file. No desktop controls or playback of audio.
const assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {digest}=require('../../../coordination/variant.cjs');
const preview=process.argv.at(-1)==='--preview';
if(preview)process.argv.pop();
const {root,read,save}=require('./build.cjs');
const url=pathToFileURL(path.join(root,'index.html')).href;
const widths=[320,343,355,356,375,390,430,488,489,540,600,680,681,720,820,
  940,941,1000,1140,1141,1280,1366,1440,1600,1699,1700,1920,2560,3840];

function verify(){
  const html=read('index.html');
  const {page,...report}=JSON.parse(read('report.json'));
  assert.equal(digest(html),page);
  const data=JSON.parse(html.toString().match(/<script type="application\/json" id="source">([^<]+)<\/script>/)[1]);
  assert.deepEqual(data.report,report);
  const {tracks,cache}=data;
  assert.equal(digest(JSON.stringify({tracks,cache})),report.cache);
  assert.deepEqual(Object.keys(tracks),Object.keys(report.series));
  assert.equal(Object.keys(tracks).length,22);
  assert.equal(cache.models.length,4);
  for(const {sets,head,props} of cache.models){
    assert.equal(sets.length,2);assert.equal(props.length,2);
    assert(['Head01','Head03'].includes(head));
    for(const part of ['belt',0,1]){
      const [old,fit]=sets.map(v=>part==='belt'?v.belt:v.bodies[part]);
      assert.equal(old.triangles,fit.triangles);
      assert.equal(old.vertices,fit.vertices);
      assert.notEqual(old.points,fit.points);
    }
  }
  return {page,report};
}

// The second pane has its own pixel origin. Compare that same viewport
// twice to avoid counting rasterization differences on silhouette edges.
function difference(){
  const [x,,w,h]=panels()[1];
  if(x!==w||h!==canvas.height)throw Error('Expected two equal horizontal panes');
  const read=()=>{
    const out=new Uint8Array(w*h*4);
    gl.readPixels(x,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,out);
    return out;
  };
  const {sets}=assets.models[state.lod-1],trial=sets[1],study=assets.study;
  const after=read();
  let before;
  try{
    if(dress())assets.study=assets.cloth;
    else sets[1]=sets[0];
    draw();before=read();
  }finally{
    sets[1]=trial;assets.study=study;draw();
  }
  const repeated=read();
  let drawn=0,changed=0,top=h,bottom=-1;
  for(let i=0;i<after.length;i+=4){
    if(after[i+3]>0)drawn++;
    for(let k=i;k<i+4;k++)if(repeated[k]!==after[k])throw Error('Could not restore comparison');
    let diff=0;
    for(let k=i;k<i+4;k++)diff+=Math.abs(before[k]-after[k]);
    if(diff>12){
      changed++;
      const y=h-1-Math.floor(i/4/w);
      top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
  }
  return {drawn,changed,top:top/h,bottom:bottom/h};
}

function layout(){
  const bad=[];
  if(document.documentElement.scrollWidth>innerWidth)bad.push('page');
  for(const el of document.querySelectorAll('header,section,table,td,th,aside,.clock,.rail,.form,.seg,.hint,button,.options,.options label,.readings,footer')){
    if(el.clientWidth&&el.scrollWidth>el.clientWidth+2)bad.push(el.id||el.className||el.tagName);
  }
  const controls=[...document.querySelectorAll('button,select,.options label,#time,#ms,.tag')]
    .filter(v=>v.getBoundingClientRect().width>0);
  for(const [i,el] of controls.entries()){
    const r=el.getBoundingClientRect();
    const box=el.closest('.studio,aside,.shortcuts,#ledger').getBoundingClientRect();
    if(r.left<box.left-.1||r.right>box.right+.1)bad.push('Clipped '+el.id);
    for(const other of controls.slice(i+1)){
      const q=other.getBoundingClientRect();
      if(Math.min(r.right,q.right)-Math.max(r.left,q.left)>.5&&
        Math.min(r.bottom,q.bottom)-Math.max(r.top,q.top)>.5){
        bad.push('Overlap '+(el.id||el.textContent)+' and '+(other.id||other.textContent));
      }
    }
  }
  return bad;
}

async function run(){
  try{require('node:os').setPriority(0,10);}catch{}
  const {page,report}=verify(),errors=[],images=[];
  const chrome=process.env.CHROME_PATH||path.join(process.env.ProgramFiles,'Google','Chrome','Application','chrome.exe');
  const app=await chromium.launch({headless:true,executablePath:chrome,args:[
    '--disable-background-networking','--disable-sync','--disable-component-update','--disable-extensions',
    '--enable-unsafe-swiftshader','--mute-audio'
  ]});
  try{
    const tab=await app.newPage({offline:true,viewport:{width:1440,height:965}});
    tab.setDefaultTimeout(8500);
    tab.on('request',r=>{if(r.url().split(/[?#]/)[0]!==url)errors.push('Unexpected request');});
    tab.on('pageerror',e=>errors.push(e.message));
    tab.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,140));});
    const visit=async(suffix='',status='ready')=>{
      await tab.goto(url+suffix);
      await tab.waitForFunction(()=>document.body.dataset.status);
      const result=await tab.evaluate(()=>[document.body.dataset.status,$('loading').innerText]);
      assert.equal(result[0],status,result[1]);
      assert.equal(await tab.locator('script[src],audio,video,iframe').count(),0);
    };
    const sync=()=>tab.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const width=(width,height=965)=>tab.setViewportSize({width,height});
    const click=s=>tab.locator(s).click();
    const change=(name,value)=>tab.locator('#'+name).selectOption(value);
    const choose=(name,v)=>click('[data-choice='+name+'] [data-key="'+v+'"]');
    const value=id=>tab.locator('#'+id).textContent();
    const shot=async id=>{
      if(!preview)return;
      await tab.evaluate(()=>scrollTo(0,0));await sync();
      images.push([id+'.png',await tab.screenshot()]);
    };
    await visit();
    assert.equal(await value('before'),'73.5 mm');
    assert.equal(await value('after'),'0 mm');
    assert.equal(await value('ms'),'0 ms');
    assert.equal(await tab.locator('#levels tr').count(),4);
    assert.equal(await tab.locator('#clip option').count(),22);
    assert.equal(await tab.locator('#view').evaluate(c=>c.width%2),0);
    assert.deepEqual(await tab.evaluate(layout),[]);
    assert((await value('stress')).includes('6,440'));
    assert((await value('trade')).includes(String(report.guard.total.newContacts)));
    assert.match(await value('between'),/95 of 17,280 samples.*adjacent pose/);
    await shot('chest');
    const fit=await tab.evaluate(difference);
    assert(fit.changed>450&&fit.drawn>50000&&fit.changed<fit.drawn*.35,JSON.stringify(fit));
    await choose('mode','dress');
    const dress=await tab.evaluate(difference);
    assert(dress.changed>3000&&dress.top>.12&&dress.bottom<.9,JSON.stringify(dress));
    assert.equal(await value('right'),'1770 study');
    assert(await tab.locator('#point').isDisabled());
    await shot('detail');
    await choose('mode','fit');
    assert(await tab.locator('#point').isChecked());
    const orange=()=>tab.evaluate(()=>{
      const [x,y,w,h]=panels()[0],a=ctx.getImageData(x,y,w,h).data;
      let hits=0;
      for(let i=0;i<a.length;i+=4)if(a[i]>220&&a[i+1]>100&&a[i+1]<195&&a[i+2]<115&&a[i+3]>160)hits++;
      return hits;
    });
    assert(await orange()>55);
    await choose('mode','dress');assert.equal(await orange(),0);
    await choose('mode','fit');
    await choose('body','1');assert.equal(await value('before'),'34.8 mm');
    await click('#point');await click('#light');await choose('view','rear');
    assert.match(await value('coverLabel'),/back/);
    await shot('back');
    await click('#light');
    for(const l of [1,2,3,4])for(const i of [1,2]){
      await choose('lod',l);await choose('body',i);await choose('view','front');
      const r=report.series.E[2*(l-1)+i-1][0];
      assert.deepEqual(await tab.evaluate(()=>active()),r);
      assert((await value('notice')).includes(l===4?'Head 01':'Head 03'));
      assert((await tab.evaluate(difference)).changed>300);
    }
    await choose('lod',1);await choose('body',2);
    await click('#in');
    const enlarged=await tab.evaluate(()=>state.zoom);
    await click('#out');assert(await tab.evaluate(()=>state.zoom)<enlarged);
    const initial=await tab.evaluate(()=>structuredClone(state));
    const viewport=await tab.locator('#view').boundingBox();
    const x=viewport.x+125,y=viewport.y+120;
    await tab.mouse.move(x,y);await tab.mouse.down();
    await tab.mouse.move(x+65,y+5);await tab.mouse.up();
    assert.notEqual(await tab.evaluate(()=>state.yaw),initial.yaw);
    await tab.keyboard.down('Shift');await tab.mouse.down();
    await tab.mouse.move(x+20,y+45);await tab.mouse.up();await tab.keyboard.up('Shift');
    assert.notEqual(await tab.evaluate(()=>state.x),initial.x);
    await tab.mouse.wheel(0,-115);await sync();
    assert(await tab.evaluate(()=>state.zoom)>initial.zoom);
    await click('#reset');
    assert.equal(await tab.evaluate(()=>state.yaw),initial.yaw);
    assert.equal(await tab.evaluate(()=>state.x),initial.x);
    await click('#gear');await click('#bare');
    assert(await tab.locator('#gear').isDisabled());
    await click('#bare');assert(await tab.locator('#gear').isEnabled());
    for(const [key,series] of Object.entries(report.series)){
      await change('clip',key);
      assert.equal(await value('ms'),'0 ms');
      await click('#cue');
      const last=series[1].length-1;
      const at=Object.hasOwn(report.guard.clips,key)?Math.floor(last/2):({anim:63,patch:66}[key]??15);
      assert.deepEqual(await tab.evaluate(()=>active()),series[1][at]);
      assert.equal(await value('ms'),50*at+' ms');
      await click('#end');assert.equal(await value('ms'),last*50+' ms');
      await click('#prev');assert.equal(await value('ms'),(last-1)*50+' ms');
      await click('#next');assert.equal(await value('ms'),last*50+' ms');
    }
    await click('[data-shot="kreload"]');
    assert.equal(await value('ms'),'550 ms');
    assert.match(await value('detail'),/refitted strap meets/);
    assert(await tab.locator('#readings').evaluate(el=>el.classList.contains('warning')));
    await shot('kneel');
    await choose('view','side');await shot('side');
    await click('[data-shot="mpoise"]');
    assert(await tab.locator('#gear').isChecked());
    assert.equal(await tab.locator('#actions tr').count(),22);
    await choose('lod',4);
    assert(!(await value('notice')).includes('Added contact'));
    await click('#ledger summary');
    await tab.getByRole('button',{name:'Standing fire',exact:true}).click();
    assert.equal(await tab.evaluate(()=>state.clip),'fire_med');
    assert(await tab.evaluate(()=>active().added));
    assert.match(await value('notice'),/Added contact.*musket/);
    await tab.getByRole('button',{name:'High thrust · E',exact:true}).click();
    assert(await tab.evaluate(()=>!active().added&&active().coverage[0].some(x=>x>0)));
    await click('[data-shot="E"]');
    assert.equal(await value('before'),'73.5 mm');
    assert.equal(await value('ms'),'0 ms');
    await tab.evaluate(()=>document.activeElement.blur());
    await tab.keyboard.press('ArrowRight');assert.equal(await value('ms'),'50 ms');
    await tab.keyboard.press('ArrowLeft');assert.equal(await value('ms'),'0 ms');
    await change('rate','1');await click('#play');
    await tab.waitForFunction(()=>state.frame>0);
    await tab.evaluate(()=>window.dispatchEvent(new Event('blur')));
    assert(!(await tab.evaluate(()=>running)));
    await click('#end');await tab.evaluate(()=>document.activeElement.blur());
    await tab.keyboard.press('Space');
    await tab.waitForFunction(()=>!running&&state.frame===end());
    await visit('?clip=anim&frame=60&mode=dress&view=full&gear=1');
    assert.equal(await value('ms'),'3000 ms');
    assert(await tab.locator('#gear').isChecked());
    assert.equal(await value('right'),'1770 study');
    await shot('toss');
    await width(390,1090);await visit('?point=1');
    assert(await tab.evaluate(()=>panels()[1][1]===canvas.height/2));
    assert(await orange()>20);
    assert.deepEqual(await tab.evaluate(layout),[]);
    await shot('phone');
    await width(1920,1080);await sync();
    assert(await tab.evaluate(()=>panels()[1][0]===canvas.width/2));
    assert((await tab.evaluate(difference)).changed>500);
    await tab.evaluate(()=>$('view').dispatchEvent(new Event('webglcontextlost',{cancelable:true})));
    assert(await tab.locator('#loading').isVisible());
    assert.equal(await tab.evaluate(()=>document.body.dataset.status),'measurements');
    await tab.addInitScript(()=>{
      const old=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(key,...rest){
        return key==='webgl2'?null:old.call(this,key,...rest);
      };
    });
    await visit('?clip=unknown&frame=-5&body=9&mode=unknown&lod=0','measurements');
    assert.equal(await value('before'),'73.5 mm');
    assert.match(await value('loading'),/WebGL 2/);
    await tab.evaluate(()=>{document.getElementById('method').open=true;document.getElementById('ledger').open=true;});
    for(const w of widths){
      await width(w,w>3000?2160:960);
      const problems=[];
      for(const mode of ['fit','dress']){
        await tab.evaluate(m=>document.querySelector('[data-key="'+m+'"]').click(),mode);
        const bad=await tab.evaluate(layout);
        if(bad.length)problems.push([mode,bad]);
      }
      assert.deepEqual(problems,[],'Layout at '+w+' '+JSON.stringify(problems));
    }
    await visit('?clip=gkneel_to_kreload_01&frame=8000&view=side&lod=3&body=1','measurements');
    assert.equal(await value('ms'),'14500 ms');
    await click('#prev');assert.equal(await value('ms'),'14450 ms');
    assert.deepEqual(errors,[]);
    assert.equal(digest(read('index.html')),page,'Page changed while testing');
    for(const [name,data] of images)save(name,data);
    console.log('Belt viewer',page.slice(0,16),widths.length,'widths, 22 motions, eight combinations of body and detail.');
    console.log('Rendered changes',fit.changed,'belt pixels and',dress.changed,'uniform pixels. Keyboard, playback, orbit, traces, loss of 3D and offline controls passed.');
    if(preview)console.log('Saved',images.length,'review images in local/melee/belts.');
  }finally{await app.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
