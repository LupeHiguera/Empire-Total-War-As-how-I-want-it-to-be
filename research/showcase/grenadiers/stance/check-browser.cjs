'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {chromium}=require('playwright');
const {digest}=require('../../../../coordination/variant.cjs');
const preview=process.argv.includes('--preview');
assert.deepEqual(process.argv.splice(2),preview?['--preview']:[]);
const {save}=require('../../../company/local.cjs');
const {readStable}=require('../../../replays/reader.cjs');
const {folder,location,limit,confirm,page}=require('./build.cjs');
const {decode}=require('./sample.cjs');
const file=path.join(folder,'index.html'),url=pathToFileURL(file).href;
const widths=[320,340,360,375,390,410,424,480,540,600,620,621,680,700,764,820,821,861,920,
 1000,1024,1050,1051,1120,1240,1280,1366,1440,1600,1920,2560,3840];
function validate(){
 assert.equal(fs.realpathSync(folder),folder);
 const bytes=readStable(file,limit),html=bytes.toString('utf8');
 const {report,images}=JSON.parse(html.split('<script id="test" type="application/json">')[1].split('</script>')[0]);
 const {page:sha,...other}=JSON.parse(readStable(path.join(folder,'report.json'),limit));
 assert.equal(digest(bytes),sha);assert.equal(digest(page(report,images)),sha);
 confirm(report);assert.deepEqual(report,other);
 assert.equal(images.length,report.items.length);
 for(const [i,code] of images.entries()){
  const raw=decode(code,60000);
  let seen=0;
  for(const tag of raw)if(tag===3)seen++;
  assert.equal(seen,report.items[i].red*4);
 }
 return {sha,report};
}
function fit(){
 const w=innerWidth,list=Array.from(document.querySelectorAll('button,canvas,a,select'));
 const errors=[];
 if(document.documentElement.scrollWidth>w+1)errors.push('page');
 for(let i=0;i<list.length;i++){
  const a=list[i],box=a.getBoundingClientRect();
  if(box.left<-.5||box.right>w+.5||box.width<12||box.height<18)errors.push('bounds '+i);
  if(a.tagName==='BUTTON'&&a.scrollWidth>a.clientWidth+1)errors.push('label '+i);
  for(const b of list.slice(0,i)){
   const prev=b.getBoundingClientRect();
   if(Math.min(box.right,prev.right)-Math.max(box.left,prev.left)>1&&
      Math.min(box.bottom,prev.bottom)-Math.max(box.top,prev.top)>1)errors.push('overlap '+i);
  }
 }
 return errors;
}
function drive({angles,poses,expected}){
 const el=id=>document.getElementById(id);
 const choose=(id,i)=>{const q=el(id);q.selectedIndex=i;q.dispatchEvent(new Event('change'));};
 const click=(id,i)=>el(id).children[i].click();
 let count=0,k=0;
 for(const [j,q] of poses.entries()){
  choose('move',j);
  for(const [f,t] of q.times.entries()){
   choose('frame',f);
   for(let l=0;l<4;l++){
    click('levels',l);
    for(const [i,a] of angles.entries()){
     click('angle',i);
     if(document.documentElement.dataset.view!==[q.name,t,l+1,a].join('/'))throw Error('Wrong pose');
     if(el('rows').children[i].getAttribute('aria-pressed')!=='true')throw Error('Wrong angle');
     for(const [n,id] of ['one','two'].entries()){
      const s=expected[k+i+angles.length*n]+' cm²';
      if(el(id).textContent!==s)throw Error('Area mismatch');
     }
     count++;
    }
    k+=2*angles.length;
   }
  }
 }
 return count;
}
async function main(){
 try{os.setPriority(0,os.constants.priority.PRIORITY_BELOW_NORMAL);}catch{}
 const {sha,report}=validate();
 const errors=[],captures=[],scales=[1,1.5,2];
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||
   path.join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),
  args:['--disable-background-networking','--disable-sync','--disable-component-update',
    '--disable-extensions','--disable-gpu','--mute-audio']});
 try{
  async function open(viewport,deviceScaleFactor){
   const tab=await browser.newPage({offline:true,viewport,deviceScaleFactor});
   tab.setDefaultTimeout(8000);
   tab.on('pageerror',e=>errors.push(e.message));
   tab.on('request',q=>{if(q.url()!==url)errors.push('Unexpected request');});
   await tab.goto(url);await tab.waitForSelector('[data-ready=yes]');
   return tab;
  }
  const tab=await open({width:1440,height:936},1);
  const link=await tab.locator('footer a').evaluate(a=>a.href);
  assert.equal(fileURLToPath(link),path.join(__dirname,'README.md'));
  assert(fs.statSync(fileURLToPath(link)).isFile());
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
  assert.equal(await tab.locator('#one').textContent(),'215.5 cm²');
  assert.equal(await tab.locator('#two').textContent(),'0 cm²');
  const red=await tab.locator('canvas').evaluateAll(cs=>cs.map(c=>{
   const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   let n=0;
   for(let i=0;i<pixels.length;i+=4)if(pixels[i]===252&&pixels[i+1]===95&&pixels[i+2]===85)n++;
   return n;
  }));
  assert.deepEqual(red,[215.5*16,0]);
  await snap('knee');
  await tab.locator('#rows button').nth(4).click();
  assert.equal(await tab.locator('#two').textContent(),'63.25 cm²');await snap('other');
  await tab.locator('#move').selectOption('fire_med');
  assert.equal(await tab.locator('#one').textContent(),'0 cm²');await snap('standing');
  await tab.locator('#move').selectOption('E');await tab.locator('#angle button').nth(1).click();
  await snap('thrust');
  for(const width of widths){
   await tab.setViewportSize({width,height:870});
   assert.deepEqual(await tab.evaluate(fit),[],width+' pixels');
   if(width===375)await snap('phone');
  }
  await tab.setViewportSize({width:1250,height:900});
  const views=await tab.evaluate(drive,{angles:report.angles,poses:report.poses,expected:report.items.map(r=>r.red)});
  assert.equal(views,1600);await tab.close();
  for(const ratio of scales){
   const large=await open({width:3840/ratio,height:2160/ratio},ratio);
   assert.deepEqual(await large.evaluate(fit),[]);
   assert.equal(await large.evaluate(()=>innerWidth*devicePixelRatio),3840);await large.close();
  }
  assert.deepEqual(errors,[]);
  save(location+'browser.json',JSON.stringify({sha,views,widths,scales,captures,errors},null,2)+'\n');
  console.log('Kneeling fit • '+sha.slice(0,16)+' • '+widths.length+' widths, '+scales.length+
    ' 4K scales, '+views+' paired views. Mask counts match.');
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
