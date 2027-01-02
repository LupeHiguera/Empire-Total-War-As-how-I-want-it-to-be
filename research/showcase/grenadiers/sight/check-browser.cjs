'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {chromium}=require('playwright');
const preview=process.argv.includes('--preview');
assert.deepEqual(process.argv.splice(2),preview?['--preview']:[]);
const {folder,location,limit,confirm,page}=require('./check.cjs');
const {decode}=require('../stance/sample.cjs');
const {digest}=require('../../../../coordination/variant.cjs');
const {save}=require('../../../company/local.cjs');
const {readStable}=require('../../../replays/reader.cjs');
const file=path.join(folder,'index.html'),url=pathToFileURL(file).href;
const widths=[320,360,375,390,410,430,480,490,491,512,540,590,640,680,710,711,745,800,
 875,960,990,991,1024,1170,1280,1366,1440,1600,1920,2560,3840];
function validate(){
 assert.equal(folder,fs.realpathSync(folder));
 const html=readStable(file,limit).toString('utf8');
 const payload=JSON.parse(html.split('<script type="application/json" id="data">')[1].split('</script>')[0]);
 const {report,images}=payload;
 const {page:sha,...details}=JSON.parse(readStable(path.join(folder,'report.json'),limit));
 assert.equal(digest(html),sha);assert.equal(digest(page(payload)),sha);
 assert.deepEqual(report,details);confirm(report);
 let tests=0;
 assert.equal(report.rows.length,images.length);
 for(const [idx,[outline,base,soft,strict]] of images.entries()){
  const row=report.rows[idx],raw=decode(outline,report.metadata.size**2);
  for(const [v,extra] of [null,soft,strict].entries()){
   const votes=new Map();
   for(const stream of [base,extra])if(stream){
    const list=Buffer.from(stream,'base64');let prev=-1;
    for(let at=0;at<list.length;at+=3){
     const i=list.readUInt16LE(at),flags=list[at+2];
     assert(i>prev&&i<raw.length&&raw[i]&&flags>0&&flags<128);prev=i;
     votes.set(i,(votes.get(i)||0)^flags);
    }
   }
   for(let m=0;m<7;m++){
    const r=v&&[4,5].includes(m)?row[v===1?'blend':'trial'][m-4]:row.levels[m];
    let exposed=0,hidden=0;
    for(const [i,v] of votes)if(v&(1<<m)){
     if(raw[i]===2)exposed++;
     if(raw[i]===1)hidden++;
    }
    assert.deepEqual([exposed,hidden],[r.thresholds[1],r.behind]);tests++;
   }
  }
 }
 return {report,sha,tests};
}
function layout(){
 const issues=[],list=[...document.querySelectorAll('button,a,select,canvas,summary')].filter(s=>s.getClientRects().length>0);
 if(document.documentElement.scrollWidth>innerWidth+1)issues.push('width');
 const boxes=list.map(e=>e.getBoundingClientRect());
 boxes.forEach((r,i)=>{
  if(r.left<-.1||r.right>innerWidth+.1||r.width<12)issues.push(list[i].id||'bounds');
  for(const s of boxes.slice(i+1))if(Math.min(r.right,s.right)>Math.max(s.left,r.left)+1&&
   Math.min(r.bottom,s.bottom)>Math.max(s.top,r.top)+1)issues.push('overlap '+list[i].id);
 });
 return issues;
}
async function main(){
 try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL);}catch{}
 const {sha,tests}=validate();
 const errors=[],captures=[],scales=[1,1.5,2];
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||
  path.join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),
  args:['--disable-background-networking','--disable-sync','--disable-component-update','--disable-extensions','--disable-gpu','--mute-audio']});
 try{
  async function open(width,height,dpr=1,query=''){
   const tab=await browser.newPage({offline:true,viewport:{width,height},deviceScaleFactor:dpr});
   tab.setDefaultTimeout(9000);tab.on('pageerror',e=>errors.push(e.message));
   tab.on('request',q=>{if(q.url()!==url+query)errors.push('External request');});
   await tab.goto(url+query);assert.deepEqual(errors,[]);
   assert.equal(await tab.locator('#steps button').count(),7);return tab;
  }
  const tab=await open(1440,1000);
  const targets=await tab.locator('a').evaluateAll(as=>as.map(a=>a.href));
  for(const href of targets)assert(fs.statSync(fileURLToPath(href)).isFile());
  async function snap(label){
   if(!preview)return;
   assert(/^[a-z]+$/.test(label));
   const output=path.join(folder,label+'.png');
   const before=fs.lstatSync(output,{throwIfNoEntry:false});
   if(before)assert(before.isFile()&&before.nlink===1&&before.size<4*1024*1024);
   const bytes=await tab.screenshot({fullPage:true});
   fs.writeFileSync(output,bytes);
   assert(readStable(output,4*1024*1024).equals(bytes));
   captures.push({label,sha:digest(bytes)});
  }
  async function count(a,b){
   const value=await tab.evaluate(()=>[document.getElementById('a'),document.getElementById('b')].map(e=>e.textContent.replaceAll(',','')));
   assert.deepEqual(value,[String(a),String(b)]);
  }
  await count(1282,960);await snap('front');
  await tab.click('#ready');await count(111,108);await snap('back');
  await tab.click('#aim');await count(238,204);
  await tab.check('#hidden');await snap('musket');
  await tab.click('#small');await count(31,0);await snap('seam');
  await tab.selectOption('#variant','1');await count(0,0);
  await tab.click('#flip');await count(0,559);await snap('midpoint');
  await tab.selectOption('#variant','2');await count(0,360);
  await tab.click('#steps button:nth-child(5)');await count(526,999);
  await tab.click('#next');await tab.click('#prev');await count(526,999);
  await tab.click('#parade');await tab.selectOption('#pose','kneel_fire_mid');await count(685,542);
  await tab.click('summary');assert(await tab.locator('details').evaluate(d=>d.open));
  for(const width of widths){
   await tab.setViewportSize({width,height:920});
   assert.deepEqual(await tab.evaluate(layout),[],'Layout '+width);
  }
  await tab.click('summary');
  await tab.setViewportSize({width:390,height:830});await snap('phone');
  const pixels=await tab.evaluate(()=>{
   let total=0;
   for(const pose of m.poses)for(const lod of [1,2,3,4])for(const pitch of m.pitches)for(const angle of m.bearings){
    const trial=total/2%3,slot=[0,5,4,3,1,6,2][total/2%7];
    const controls=[pose[0],angle,lod,pitch,m.sizes[slot],trial];
    choices.forEach((k,i)=>$(k).value=String(controls[i]));
    $('hidden').checked=true;draw();
    for(const cut of [1,2]){
     const key=[pose[0],lod,pitch,angle,cut].join('/');
     const row=rows[pages.get(key)],expect=reading(row,slot,trial);
     const area=$(cut===1?'left':'right').getContext('2d').getImageData(0,0,m.size,m.size).data;
     let shown=0,extra=0;
     for(let k=0;k<area.length;k+=4){shown+=area[k]===255;extra+=area[k]===241;}
     if(shown!==expect.thresholds[1]||extra!==expect.behind)throw Error('Canvas disagrees '+key);
     total++;
    }
   }
   return total;
  });
  assert.equal(pixels,768);await tab.close();
  for(const scale of scales){
   const page=await open(3840/scale,2160/scale,scale,'?angle=180&mip=32&variant=1');
   assert.deepEqual(await page.evaluate(layout),[]);
   assert.equal(await page.locator('#a').textContent(),'0');
   await page.close();
  }
  assert.deepEqual(errors,[]);
  const summary={page:sha,tests,pixels,widths,scales,links:targets.length,captures,errors};
  save(location+'browser.json',JSON.stringify(summary,null,2)+'\n');
  console.log(tests+' diagram checks · '+pixels+' canvas readings · '+widths.length+' widths · '+scales.length+' scales · '+captures.length+' previews');
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
