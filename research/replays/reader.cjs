'use strict';
// Read-only, bounded decoder for an observed two-army land replay format.
// Player names, labels, profile paths, queue contents and result statistics are never exported.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const maxBytes=16*1024*1024;
const digest=parts=>{
  const h=createHash('sha256');
  for(const part of parts)h.update(part);
  return h.digest('hex');
};
function readStable(file,limit=maxBytes){
  const outer=fs.lstatSync(file,{bigint:true});
  assert(outer.isFile()&&!outer.isSymbolicLink()&&outer.size>0&&outer.size<=limit,'Unsupported file');
  const fd=fs.openSync(file,'r');
  try{
    const same=()=>{
      for(const s of [fs.fstatSync(fd,{bigint:true}),fs.lstatSync(file,{bigint:true})]){
        assert(s.isFile()&&!s.isSymbolicLink(),'File replaced during read');
        for(const key of ['dev','ino','size','mtimeNs','ctimeNs'])assert(s[key]===outer[key],'File changed during read');
      }
    };
    same();
    const bytes=Buffer.alloc(Number(outer.size));
    assert(fs.readSync(fd,bytes,0,bytes.length,0)===bytes.length,'Incomplete file');
    same();
    return bytes;
  }finally{fs.closeSync(fd);}
}

const {statsVersion,eligibilitySlot:flagSlot,types:statTypes,drills}=require('./layout.json');
const key=/^[a-z0-9_]{1,128}$/i;
function replay(b){
  assert(Buffer.isBuffer(b)&&b.length>=32&&b.length<=maxBytes,'Unsupported size');
  const u32=i=>b.readUInt32LE(i),u16=i=>b.readUInt16LE(i);
  assert(u32(0)===0xabce,'Expected ABCE replay');
  const limit=u32(12);
  assert(limit>=24&&limit+2<=b.length,'Invalid tag table position');
  const n=u16(limit),tags=[];
  assert(n>0&&n<=512,'Unexpected tag count');
  let cursor=limit+2;
  for(let i=0;i<n;i++){
    const len=u16(cursor);cursor+=2;
    assert(len>0&&len<=128&&cursor+len<=b.length,'Invalid tag name length');
    const name=b.toString('latin1',cursor,cursor+len);cursor+=len;
    assert(/^[a-zA-Z0-9_:]+$/.test(name)&&!tags.includes(name),'Invalid or repeated tag');
    tags.push(name);
  }
  assert(cursor===b.length,'Unexpected tag table tail');
  // Child offsets are absolute. Skip opaque payloads rather than looking for signatures in them.
  function node(i,bound){
    assert(i>=16&&i<bound&&bound<=limit,'Record out of bounds');
    const type=b[i],record=type===128||type===129;
    let start=i+1,end,name,version;
    if(record){
      assert(i+8<=bound&&u16(i+1)<n,'Invalid record header');
      name=tags[u16(i+1)];version=b[i+3];end=u32(i+4);start=i+8;
      if(type===129)assert(start+4<=end,'Missing list length');
    }else if(type===14||type===15){
      assert(i+3<=bound,'Missing string length');
      start=i+3;end=start+u16(i+1)*(type===14?2:1);
    }else{
      const size={1:1,4:4,6:1,8:4,10:4,12:8}[type];
      assert(size,'Unknown primitive type');
      end=start+size;
      if(type===1)assert(b[start]<=1,'Invalid boolean');
    }
    assert(start<=end&&end<=bound,'Record crosses its parent');
    return {type,name,version,start,end};
  }
  function fields(r){
    assert(r?.type===128,'Expected a record');
    const items=[];
    for(let pos=r.start;pos<r.end;){
      assert(items.length<256,'Too many fields');
      const f=node(pos,r.end);items.push(f);pos=f.end;
    }
    return items;
  }
  function expect(r,name,version,type=128){
    assert(r?.name===name&&r.version===version&&r.type===type,'Unsupported '+name+' layout');
    return r;
  }
  function one(parent,name,version,type){
    const all=fields(parent).filter(f=>f.name===name);
    assert(all.length===1,'Missing or repeated '+name);
    return expect(all[0],name,version,type);
  }
  function list(parent,name,max,child,version){
    const r=one(parent,name,0,129),count=u32(r.start),items=[];
    assert(count<=max,'Unsupported '+name+' count');
    let pos=r.start+4;
    for(let j=0;j<count;j++){
      assert(pos+4<=r.end,'Missing list entry');
      const stop=u32(pos);
      assert(stop<=r.end&&stop>=pos+12,'Invalid entry length');
      const t=expect(node(pos+4,stop),child,version);
      assert(t.end===stop,'Unexpected entry tail');
      items.push(t);pos=stop;
    }
    assert(pos===r.end,'List count mismatch');
    return items;
  }
  function text(f,re=key){
    assert(f?.type===14&&f.end-f.start<=512,'Unsupported identifier');
    const s=b.toString('utf16le',f.start,f.end);
    assert(re.test(s),'Invalid identifier');
    return s;
  }
  const uint=f=>{assert(f?.type===8,'Expected strength');return u32(f.start);};
  const bool=f=>{assert(f?.type===1,'Expected boolean');return !!b[f.start];};
  const root=expect(node(16,limit),'root',0);
  assert(root.end===limit,'Trailing root data');
  const battle=one(root,'BATTLE_REPLAY',1);
  const history=one(battle,'EMPIRE_REPLAY',1);
  const setup=one(battle,'BATTLE_SETUP',1),info=one(setup,'BATTLE_SETUP_INFO',7);
  const terrain=text(fields(info)[0],/^BattleTerrain\/Presets\/[A-Za-z0-9_-]+\/$/);
  const map=text(fields(info).at(-1),/^[a-z0-9_]{1,120}_1v1$/i);
  const alliances=list(info,'ALLIANCES',2,'BATTLE_SETUP_ALLIANCE',2);
  const results=list(one(battle,'BATTLE_RESULTS',1),'ALLIANCES',2,'BATTLE_RESULT_ALLIANCE',3);
  const seats=list(setup,'PLAYER_SETUPS',2,'PLAYER_SETUP',2);
  assert([alliances,results,seats].every(a=>a.length===2),'Expected two alliances and players');
  const sides=alliances.map((alliance,i)=>{
    const armies=list(alliance,'ARMY_LIST',1,'BATTLE_SETUP_ARMY',4);
    const ended=list(results[i],'ARMIES',1,'BATTLE_RESULT_ARMY',2);
    assert(armies.length===1&&ended.length===1,'Missing army');
    const army=armies[0],faction=text(fields(army)[0]),result=ended[0];
    const human=bool(fields(one(army,'PLAYER_DATA',2))[0]);
    // Both result armies can have a true fourth field. Use the setup and player records only.
    assert(text(fields(result)[0])===faction&&uint(fields(seats[i])[0])===i&&
      human===bool(fields(seats[i])[2]),'Player or faction mismatch');
    list(army,'SHIP_LIST',0);list(army,'REINFORCEMENT_LIST',0);
    list(result,'SHIPS',0);list(result,'REINFORCEMENTS',0);
    const start=list(army,'UNIT_LIST',64,'BATTLE_SETUP_UNIT',2);
    const finish=list(result,'UNITS',64,'BATTLE_RESULT_UNIT',1);
    assert(start.length&&start.length===finish.length,'Unit count mismatch');
    const units=start.map((unit,j)=>{
      const f=fields(unit),id=text(f[2]);
      const tail=[8,8,1,12,10,10,8,8,14,14,6];
      expect(f[3],'COMMANDER_DETAILS',2);
      assert(f.length===4+tail.length&&tail.every((v,k)=>f[k+4].type===v),'Unexpected unit layout');
      const initial=uint(f[4]);
      assert(initial>0&&initial<=10000&&initial===uint(fields(finish[j])[1]),'Starting strength mismatch');
      const stats=expect(f[0],'LAND_UNIT_RECORD::STATS',statsVersion);
      const caps=expect(f[1],'UNIT_CAPABILITIES',1);
      const capValues=fields(caps);
      assert(capValues.length>=3&&capValues.every(f=>f.type===8),'Unexpected capabilities layout');
      const next=2+uint(capValues[1]);
      assert(next<capValues.length&&next+1+uint(capValues[next])===capValues.length,'Invalid capability count');
      const drill=drills[uint(capValues[0])];
      assert(drill,'Unrecognized configured drill');
      const values=fields(stats);
      assert(values.length===statTypes.length&&values.every((v,k)=>v.type===statTypes[k]),'Unexpected stats layout');
      const flag=values[flagSlot];
      const bits=values.flatMap((v,k)=>v.type===1?[[k,Number(bool(v))]]:[]);
      // Deliberately exclude absolute offsets, the eligibility byte and personal metadata.
      const statsRest=digest([b.subarray(stats.start,flag.start),b.subarray(flag.end,stats.end)]);
      const capabilities=digest([b.subarray(capValues[0].end,caps.end)]);
      const unitSettings=digest([b.subarray(f[5].start,f[11].end),b.subarray(f[14].start,f[14].end)]);
      return {id,initial,drill,flag:Number(bool(flag)),bits:Object.fromEntries(bits),statsRest,capabilities,unitSettings};
    });
    return {human,faction,units};
  });
  assert(sides.filter(s=>s.human).length===1,'Expected one human and one AI');
  // A different order layout must never be scored as an empty queue.
  const orders=require('./orders.cjs').readOrders(b,history,node,expect);
  return {map,terrain,sides,orders};
}

// Only saved composition. A preset may be old or reused without its timestamp changing.
function preset(b){
  assert(Buffer.isBuffer(b)&&b.length<=65536,'Unsupported preset size');
  let pos=0;
  function take(n){
    assert(pos+n<=b.length,'Truncated preset');
    const start=pos;pos+=n;return b.subarray(start,pos);
  }
  const number=()=>take(4).readUInt32LE();
  const bytes=(wide=false)=>take(take(2).readUInt16LE()*(wide?2:1));
  function id(wide=false){
    const s=bytes(wide).toString(wide?'utf16le':'utf8');
    assert(key.test(s),'Unexpected preset identifier');return s;
  }
  assert(number()===186&&number()===7&&id()==='classic','Expected a classic battle preset');
  bytes();bytes(true);take(38);
  const period=id(true);
  assert(['Early','Late'].includes(period),'Unrecognized preset period');
  bytes(true);bytes(true);take(4);bytes(true);
  bytes();bytes();take(4);
  const map=id();
  assert(map.endsWith('_1v1'),'Expected a 1v1 map');
  const sides=[true,false].map(human=>{
    take(21);
    const faction=id();
    assert(take(1)[0]===Number(human),'Expected one human and one AI');
    bytes(true); // Never decode the display name.
    const count=number();assert(count>0&&count<=64,'Unsupported preset army');
    const units=Array.from({length:count},()=>{
      const name=id(true);take(7);return {id:name};
    });
    take(3);
    return {human,faction,units};
  });
  assert(take(1)[0]===0&&pos===b.length,'Unsupported preset tail');
  return {period,map,sides};
}
function shape(setup){
  return {map:setup.map,sides:setup.sides.map(({human,faction,units})=>({human,faction,units:units.map(u=>u.id)}))};
}
module.exports={flagSlot,readStable,replay,preset,shape};
