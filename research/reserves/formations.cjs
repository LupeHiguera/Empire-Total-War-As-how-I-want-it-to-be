// Empire PFH0 and groupformations.bin. No installed files are written.
'use strict';
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const hash = data => require('node:crypto').createHash('sha256').update(data).digest('hex');
const game = String.raw`C:\Program Files (x86)\Steam\steamapps\common\Empire Total War\data`;
const output = path.resolve(__dirname,'../../local/reserves');
const key = 'groupformations.bin';
const digest = '7df21b46b420cc797e5bd2ca408433f12eaaa805f0471283c2354448153b32b3';
const targets = ['Darth Attacker/Defender','Darth Attacker','Darth Defender'];

function readFormation(file) {
  const fd=fs.openSync(file,'r');
  try {
    const size=fs.fstatSync(fd).size;
    function read(at,n){
      assert(n<64*1024*1024 && at+n<=size);
      const b=Buffer.alloc(n);
      assert.equal(fs.readSync(fd,b,0,n,at),n);
      return b;
    }
    const h=read(0,24);
    assert.equal(h.toString('ascii',0,4),'PFH0');
    const start=24+h.readUInt32LE(12),idx=read(start,h.readUInt32LE(20));
    let pos=0,off=start+idx.length,found;
    for(let i=0;i<h.readUInt32LE(16);i++){
      const len=idx.readUInt32LE(pos),end=idx.indexOf(0,pos+4);
      assert(end>pos+4);
      if(idx.toString('utf8',pos+4,end).toLowerCase()===key){
        assert(!found); found=read(off,len);
      }
      pos=end+1; off+=len;
    }
    assert.equal(pos,idx.length); assert.equal(off,size);
    return found;
  } finally { fs.closeSync(fd); }
}

function decode(b){
  let p=0;
  function int(){const x=b.readInt32LE(p); p+=4; return x;}
  function flt(){const x=b.readFloatLE(p); p+=4; assert(Number.isFinite(x)); return x;}
  function str(){
    const bytes=b.readUInt16LE(p)*2; p+=2;
    assert(bytes>0 && p+bytes<=b.length);
    return b.toString('utf16le',p,p+=bytes);
  }
  function list(read){
    const n=int(); assert(n>=0 && n<=1024,'Invalid array count at '+(p-4));
    return Array.from({length:n},(_,i)=>read(i));
  }
  const forms=list(()=>{
    const name=str(), priority=flt(), purpose=int(), minimum=[int(),int(),int()], factions=list(str);
    const blocks=list(index=>{
      const id=int(),type=int();
      assert.equal(id,index,name);
      function ref(){const target=int();assert(target>=0 && target<id,name+' invalid reference');return target;}
      if(type===3) return {id,type,span:list(ref)};
      assert(type===0 || type===1,name+' unknown block type');
      const weight=flt(), relativeTo=type===1?ref():null;
      const arrangement=int(), spacing=flt(), extraA=int(), x=flt(), y=flt(), extraB=int(), threshold=int();
      const preferences=list(()=>({weight:flt(),category:int()}));
      return {id,type,weight,relativeTo,arrangement,spacing,extraA,x,y,extraB,threshold,preferences};
    });
    return {name,priority,purpose,minimum,factions,blocks};
  });
  assert.equal(p,b.length,'Trailing bytes');
  assert.equal(new Set(forms.map(f=>f.name)).size,forms.length);
  return forms;
}

function encode(forms){
  const chunks=[];
  function int(n){const b=Buffer.alloc(4);b.writeInt32LE(n);chunks.push(b);}
  function flt(n){const b=Buffer.alloc(4);b.writeFloatLE(n);chunks.push(b);}
  function str(s){const b=Buffer.alloc(2);b.writeUInt16LE(s.length);chunks.push(b,Buffer.from(s,'utf16le'));}
  function list(a,write){int(a.length);a.forEach(write);}
  list(forms,f=>{
    str(f.name);flt(f.priority);int(f.purpose);f.minimum.forEach(int);list(f.factions,str);
    list(f.blocks,b=>{
      int(b.id);int(b.type);
      if(b.type===3){list(b.span,int);return;}
      flt(b.weight);if(b.type===1)int(b.relativeTo);
      int(b.arrangement);flt(b.spacing);int(b.extraA);flt(b.x);flt(b.y);int(b.extraB);int(b.threshold);
      list(b.preferences,t=>{flt(t.weight);int(t.category);});
    });
  });
  return Buffer.concat(chunks);
}

function pack(body){
  const name=Buffer.from(key+'\0'),h=Buffer.alloc(28);
  h.write('PFH0');h.writeUInt32LE(3,4);h.writeUInt32LE(1,16);
  h.writeUInt32LE(4+name.length,20);h.writeUInt32LE(body.length,24);
  return Buffer.concat([h,name,body]);
}

function variant(forms,depth){
  const copy=structuredClone(forms);
  const changes=[];
  for(const name of targets){
    const f=copy.find(f=>f.name===name);
    for(const i of [1,2]){
      const block=f.blocks[i];
      assert.equal(block.relativeTo,0); assert.equal(block.y,0);
      assert(block.preferences.some(p=>p.category===18));
      block.y=-depth;
      changes.push({name,block:i,field:'y',from:0,to:-depth});
    }
  }
  return {copy,changes};
}

function build(dir=game){
  const inputs={},sets={};
  for(const name of ['groupformations','patch','patch5','DME_darthmod']){
    const b=readFormation(path.join(dir,name+'.pack'));
    const f=decode(b);
    assert(encode(f).equals(b),name+' failed byte round trip');
    inputs[name]={sha256:hash(b),records:f.length,bytes:b.length};
    sets[name]=f;
  }
  assert.equal(inputs.DME_darthmod.sha256,digest);
  const forms=sets.DME_darthmod, original=encode(forms);
  const comparison=forms.map(f=>{
    const base=sets.patch5.find(g=>g.name===f.name);
    return {name:f.name,priority:f.priority,prior:base?.priority??null,purpose:f.purpose,
      blocks:f.blocks.length,sameBlocks:base?JSON.stringify(f.blocks)===JSON.stringify(base.blocks):null};
  });
  fs.mkdirSync(output,{recursive:true});
  const variants={};
  for(const [name,depth] of [['deep',175],['near',70]]){
    const {copy,changes}=variant(forms,depth);
    const b=encode(copy), back=decode(b);
    assert.deepEqual(back,copy);
    for(const c of changes)back.find(f=>f.name===c.name).blocks[c.block].y=c.from;
    assert(encode(back).equals(original));
    const filename='Svea_Reserve_'+name+'_TEST.pack',file=path.join(output,filename);
    const data=pack(b);
    fs.writeFileSync(file,data);
    assert(readFormation(file).equals(b));
    variants[name]={filename,sha256:hash(data),changes};
  }
  fs.writeFileSync(path.join(output,'analysis.json'),JSON.stringify({inputs,comparison,variants,forms},null,2));
  console.log(inputs, 'Verified both variants in',output);
  return {inputs,comparison,variants};
}
module.exports={game,output,hash,decode,encode,readFormation,pack,variant,build,digest};
if(require.main===module)build(process.argv[2]);
