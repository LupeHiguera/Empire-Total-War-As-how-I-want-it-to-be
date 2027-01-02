'use strict';
// Only the small, uncompressed PFH0 mod archives we produce locally.
// Never extract paths to disk. Index entries are views into the input buffer.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const MAX=64*1024*1024, MAX_INDEX=512*1024, LIMIT=1024;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function read(file){
  const stat=fs.lstatSync(file);
  assert(stat.isFile()&&stat.size>=24&&stat.size<=MAX,'Expected a regular, bounded local pack');
  const data=fs.readFileSync(file);
  assert.equal(data.length,stat.size);
  return data;
}
function check(name){
  assert(name.length<=255&&name.split('\\').every(s=>/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(s)&&!s.endsWith('.')),
    'Unexpected internal name');
}
function unpack(buf){
  assert(Buffer.isBuffer(buf)&&buf.length>=24&&buf.length<=MAX,'Invalid local pack size');
  assert.equal(buf.toString('latin1',0,4),'PFH0');
  assert.equal(buf.readUInt32LE(4),3,'Expected a mod pack');
  assert.equal(buf.readBigUInt64LE(8),0n,'Unexpected dependencies');
  const n=buf.readUInt32LE(16),indexSize=buf.readUInt32LE(20),end=24+indexSize;
  assert(n>0&&n<=LIMIT&&indexSize>=n*6&&indexSize<=MAX_INDEX&&end<=buf.length,'Invalid mod index size');
  const index=buf.subarray(24,end),keys=new Set(),files=new Map();
  let at=0,offset=end;
  for(let i=0;i<n;i++){
    assert(at+6<=index.length,'Truncated mod index');
    const size=index.readUInt32LE(at),zero=index.indexOf(0,at+4);
    assert(size>0&&offset+size<=buf.length&&zero>at+4&&zero-at<=259,'Invalid mod entry');
    const name=index.toString('latin1',at+4,zero);
    check(name);
    const key=name.toLowerCase();
    assert(!keys.has(key),'Duplicate mod entry');
    keys.add(key);
    files.set(name,buf.subarray(offset,offset+size));
    at=zero+1;offset+=size;
  }
  assert(at===index.length&&offset===buf.length,'Trailing or missing mod data');
  return files;
}
function pack(files){
  assert(files instanceof Map&&files.size>0&&files.size<=LIMIT);
  const header=Buffer.alloc(24),parts=[];
  header.write('PFH0');
  header.writeUInt32LE(3,4);
  header.writeUInt32LE(files.size,16);
  let total=24;
  for(const [name,bytes] of files){
    check(name);
    assert(Buffer.isBuffer(bytes)&&bytes.length>0);
    total+=5+name.length+bytes.length;
    assert(total<=MAX);
    const entry=Buffer.alloc(5+name.length);
    entry.writeUInt32LE(bytes.length);
    entry.write(name,4,'latin1');
    parts.push(entry);
  }
  const index=Buffer.concat(parts);
  header.writeUInt32LE(index.length,20);
  const data=Buffer.concat([header,index,...files.values()]);
  const parsed=unpack(data);
  for(const [name,b] of files)assert(b.equals(parsed.get(name)),name);
  return data;
}
function diff(a,b){
  const left=unpack(a),right=unpack(b);
  const changed=[],added=[],removed=[];
  for(const [name,value] of left){
    if(!right.has(name))removed.push(name);
    else if(!value.equals(right.get(name)))changed.push(name);
  }
  for(const name of right.keys())if(!left.has(name))added.push(name);
  return {changed,added,removed};
}
module.exports={read,digest,pack,unpack,diff};
