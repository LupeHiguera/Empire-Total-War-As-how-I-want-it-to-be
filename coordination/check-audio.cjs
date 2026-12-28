// Read the local Brothers manifests and the actual packed data without rebuilding the archives.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const dir=path.resolve(__dirname,'../Sound/Brothers');
const read=name=>fs.readFileSync(path.join(dir,name));
function recordsFrom(name,count) {
  const records=read(name).toString('utf8').replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/);
  const headings=records.shift().split(',');
  assert.equal(records.length,count,name);
  return records.map(line=>{
    const matches=[...(line+',').matchAll(/(?:"((?:[^"]|"")*)"|([^,"]*)),/g)];
    assert.equal(matches.map(m=>m[0]).join(''),line+',');
    assert.equal(matches.length,headings.length);
    return Object.fromEntries(matches.map((m,i)=>[headings[i],m[2]??m[1].replaceAll('""','"')]));
  });
}
function manifest(name,count) {
  return recordsFrom(name,count).map(row=>{
    assert.match(row.cue,/^[\w-]+$/);
    const file=row.path?'Cues/'+row.cue+'.mp3':'Live/'+row.cue+'.wav';
    assert.equal(hash(read(file)),row.sha256,file);
    return row;
  });
}
const cues=manifest('Paths.csv',100), live=manifest('Live.csv',889);
assert.equal(new Set(live.map(r=>r.cue)).size,live.length);
const expected=new Map(cues.map(r=>[r.path.toLowerCase(),[r.module,r.sha256]]));
assert.equal(expected.size,cues.length);
const modules=new Set(cues.map(r=>r.module));
assert.equal(modules.size,6);
for(const mod of modules) {
  assert.match(mod,/^\w+$/);
  const b=read('Svea_'+mod+'.pack');
  assert.equal(b.toString('ascii',0,4),'PFH0');
  assert.deepEqual([4,8,12].map(i=>b.readUInt32LE(i)),[3,0,0]);
  const count=b.readUInt32LE(16), end=24+b.readUInt32LE(20);
  assert(end<=b.length && count<=cues.length);
  let i=24,data=end;
  for(let n=0;n<count;n++) {
    const size=b.readUInt32LE(i), stop=b.indexOf(0,i+4);
    assert(stop>i+4 && stop<end && data+size<=b.length);
    const p=b.toString('ascii',i+4,stop).replaceAll('\\','/').toLowerCase();
    assert.deepEqual(expected.get(p),[mod,hash(b.subarray(data,data+size))],p);
    expected.delete(p);
    data+=size;
    i=stop+1;
  }
  assert.equal(i,end);
  assert.equal(data,b.length);
}
assert.equal(expected.size,0);
console.log('Svea VIII • 100 paths in six packs and 889 live cues match the manifests.');
if(fs.existsSync(path.join(dir,'../Revoice/Decisions.csv'))){
  const slots=new Map([...cues,...live].map(row=>[row.cue,row]));
  for(const row of recordsFrom('../Revoice/Decisions.csv',989)){
    const base=slots.get(row.cue);
    assert(base && base.bank===row.bank && base.role===row.role,row.cue);
    assert.equal(base.path||'',row.path,row.cue);
    assert(Number(row.seconds)>0);
    if(row.first_frame||row.end_exclusive){
      assert(/^\d+$/.test(row.first_frame)&&/^\d+$/.test(row.end_exclusive));
      assert(Number(row.first_frame)<Number(row.end_exclusive));
    }
    slots.delete(row.cue);
  }
  assert.equal(slots.size,0);
  const events=recordsFrom('../Revoice/Events.csv',501);
  assert.equal(new Set(events.map(r=>JSON.stringify([r.bank,r.event]))).size,501);
  for(const e of events)assert(Number(e.retained)>0&&Number(e.retained)<=Number(e.paths));
  console.log('Second Cast • all 989 choices map to their source roles and 501 bank/event pairs retain coverage.');
}
