'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {profile,run,profiles}=require('./profiles.cjs');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'svea-check-'));
const prefs=path.join(tmp,'preferences.empire_script.txt'),script=path.join(tmp,'user.empire_script.txt');
const mock=Buffer.from('\uFEFF'+Object.keys(profiles.dual).map(k=>k+' 1; # '+k).join('\r\n')+'\r\nuntouched 7; # ö','utf16le');
fs.writeFileSync(prefs,mock);
for(const name of Object.keys(profiles)){
  run(tmp,'preview',name);assert.deepEqual(fs.readFileSync(prefs),mock);
  run(tmp,'apply',name);const changed=fs.readFileSync(prefs).toString('utf16le');
  for(const [k,v] of Object.entries(profiles[name]))assert.ok(changed.includes(k+' '+v+'; # '+k));
  assert.ok(changed.endsWith('untouched 7; # ö'));
  assert.throws(()=>run(tmp,'apply',name==='dual'?'4k':'dual'));
  run(tmp,'restore',name);assert.deepEqual(fs.readFileSync(prefs),mock);
}
run(tmp,'apply','dual');
fs.appendFileSync(prefs,'\r\nother_setting 2;','utf16le');
run(tmp,'restore','dual');
assert.equal(fs.readFileSync(prefs,'utf16le'),mock.toString('utf16le')+'\r\nother_setting 2;');
for(const enc of ['utf8','utf16le']){
  const base=Buffer.from('\uFEFFmod "DME_Forts_OFF.pack";\r\nmod DME_darthmod.pack;\r\nmod DME_BSM_ON.pack;\r\n',enc);
  fs.writeFileSync(script,base);run(tmp,'apply','forts');
  assert.equal(fs.readFileSync(script).toString(enc),'\uFEFF\r\nmod DME_darthmod.pack;\r\nmod DME_BSM_ON.pack;\r\n');
  assert.throws(()=>run(tmp,'apply','forts'));
  fs.appendFileSync(script,Buffer.from('mod another.pack;',enc));
  assert.throws(()=>run(tmp,'restore','forts'));
  fs.writeFileSync(script,profile(base,'forts').bytes);
  run(tmp,'restore','forts');assert.deepEqual(fs.readFileSync(script),base);
}
assert.throws(()=>profile(Buffer.from('mod DME_Forts_OFF.pack;'),'forts'));
assert.throws(()=>profile(Buffer.from('mod DME_darthmod.pack;'),'forts'));
assert.throws(()=>profile(Buffer.from('mod DME_darthmod.pack;\nmod DME_Forts_OFF.pack;\nmod DME_Forts_OFF.pack;'),'forts'));
fs.unlinkSync(prefs);fs.unlinkSync(script);fs.rmdirSync(tmp);
for(const folder of ['Field','Sweden','prototypes']){
  const data=JSON.parse(fs.readFileSync(path.join(__dirname,folder,'manifest.json'),'utf8'));
  for(const info of data.manifest||data.tests){
    const file=fs.readFileSync(path.join(__dirname,folder,info.file));
    assert.equal(crypto.createHash('sha256').update(file).digest('hex'),info.sha256);
    assert.equal(file.toString('ascii',0,4),'PFH0');
    assert.equal(file.readUInt32LE(4),3);
    let pos=24,payload=24+file.readUInt32LE(20);
    const found={};
    for(let count=file.readUInt32LE(16);count;count--){
      const bytes=file.readUInt32LE(pos);pos+=4;
      const z=file.indexOf(0,pos);assert.ok(z>pos);
      const key=file.toString('ascii',pos,z);pos=z+1;
      assert.match(key,/^db\\\w+_tables\\000_/);
      const table=key.split('\\')[1].slice(0,-7);
      const off=payload+(file.readUInt32LE(payload)===0xfffefdfc?8:0);
      assert.equal(file[off],1);
      found[table]=file.readUInt32LE(off+1);
      payload+=bytes;
    }
    assert.equal(pos,24+file.readUInt32LE(20));
    assert.equal(payload,file.length);
    if(info.tables)assert.deepEqual(found,info.tables);
  }
}
console.log('Profiles, rollback, conflict handling, hashes and pack indices passed.');
