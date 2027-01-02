'use strict';
// Synthetic inputs for the reader and recovery tests. These omit gameplay data.
// Nothing here can launch a game or produce a playable battle.
const {types}=require('./layout.json');
const player='PRIVATE_LABEL';
const defaults=[
  {human:true,faction:'sweden',units:[{id:'Osterbottens',strength:300,drill:5}]},
  {human:false,faction:'russia',units:[{id:'horse_test',strength:120,flag:1}]}
];
const defaultMap='example_1v1';
function fixture({sides=defaults,map=defaultMap,terrain='flat',label=player,
  seatMismatch=false,extraShip=false,version=1,repeated=false,invalidList=false,history}={}){
  const b=Buffer.alloc(64*1024),tags=[],marks={};
  let at=0;
  function u8(n){at=b.writeUInt8(n,at);}
  function u16(n){at=b.writeUInt16LE(n,at);}
  function u32(n){at=b.writeUInt32LE(n,at);}
  function str(s){u8(14);u16(s.length);at+=b.write(s,at,'utf16le');}
  function uint(n){u8(8);u32(n);}
  function bool(n){u8(1);u8(Number(n));}
  function section(emit){const endAt=at;u32(0);emit();b.writeUInt32LE(at,endAt);}
  function tag(name,version,emit,list=false){
    if(!tags.includes(name))tags.push(name);
    marks[name]??=at;
    u8(list?129:128);u16(tags.indexOf(name));u8(version);section(emit);
  }
  function list(name,items=[],emit){
    tag(name,0,()=>{
      u32(items.length+(invalidList&&name==='UNIT_LIST'?1:0));
      items.forEach((item,i)=>section(()=>emit(item,i)));
    },true);
  }
  // Optional synthetic records for the order reader, kept deliberately
  // unrelated to any actual scenario or playable recording.
  function tickList(){
    if(!history)return;
    str(label);
    let frames=0;
    tag('SAVED_TICK',1,()=>{
      u32(history.length);
      history.forEach((t,i)=>section(()=>{
        marks['tick'+i]=at;
        u8(6);u8(t.repeat||0);u8(6);u8(t.rate??100);
        frames+=t.repeat||1;
        if(t.repeat)return;
        bool(!!t.queues);
        if(t.queues)list('QUEUES',t.queues,(packets,k)=>{
          u8(70);section(()=>{
            for(const [j,data] of packets.entries()){
              marks['packet'+i+'_'+k+'_'+j]=at;
              data.copy(b,at);at+=data.length;
            }
          });
        });
      }));
    },true);
    marks.tail=at;u8(72);section(()=>{for(let n=0;n<=frames;n++)u32(0);});
  }
  function unit(u){
    tag('BATTLE_SETUP_UNIT',2,()=>{
      tag('LAND_UNIT_RECORD::STATS',2,()=>{
        types.forEach((t,i)=>{
          marks['stat'+i]??=at;
          u8(t);
          const v=u.values?.[i]??(i===27?u.flag??0:0);
          if(t===1)u8(v);else u32(v);
        });
      });
      tag('UNIT_CAPABILITIES',1,()=>{
        uint(u.drill??0);(u.caps??[0,0]).forEach(uint);
      });
      str(u.id);tag('COMMANDER_DETAILS',2,()=>str(label));uint(u.strength);uint(u.strength);
      bool(0);u8(12);u32(0);u32(0);u8(10);u32(0);u8(10);u32(0);
      uint(u.setting??0);uint(0);str(label);str('');u8(6);u8(0);
    });
  }
  u32(0xabce);u32(0);u32(0);u32(0);
  tag('root',0,()=>tag('BATTLE_REPLAY',version,()=>{
    tag('EMPIRE_REPLAY',1,tickList);
    if(repeated)tag('EMPIRE_REPLAY',1,()=>{});
    tag('BATTLE_SETUP',1,()=>{
      tag('BATTLE_SETUP_INFO',7,()=>{
        str('BattleTerrain/Presets/'+terrain+'/');
        list('ALLIANCES',sides,s=>tag('BATTLE_SETUP_ALLIANCE',2,()=>{
          list('ARMY_LIST',[s],()=>tag('BATTLE_SETUP_ARMY',4,()=>{
            str(s.faction);
            tag('PLAYER_DATA',2,()=>{bool(s.human);str(label);});
            list('UNIT_LIST',s.units,unit);
            list('SHIP_LIST',extraShip?[1]:[],()=>tag('SHIP',1,()=>{}));
            list('REINFORCEMENT_LIST');
          }));
        }));
        str(map);
      });
      list('PLAYER_SETUPS',sides,(s,i)=>tag('PLAYER_SETUP',2,()=>{
        uint(i);uint(0);bool(seatMismatch?!s.human:s.human);str(label);
      }));
    });
    tag('BATTLE_RESULTS',1,()=>{
      list('ALLIANCES',sides,s=>tag('BATTLE_RESULT_ALLIANCE',3,()=>{
        list('ARMIES',[s],()=>tag('BATTLE_RESULT_ARMY',2,()=>{
          str(s.resultFaction??s.faction);
          list('UNITS',s.units,u=>tag('BATTLE_RESULT_UNIT',1,()=>{str(label);uint(u.resultStrength??u.strength);}));
          list('SHIPS');list('REINFORCEMENTS');
        }));
      }));
    });
  }));
  b.writeUInt32LE(at,12);u16(tags.length);
  for(const name of tags){u16(name.length);at+=b.write(name,at,'ascii');}
  return {bytes:b.subarray(0,at),marks};
}
function preference({sides=defaults,map=defaultMap,period='Late'}={}){
  const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b;};
  const str=(s,wide=false)=>Buffer.concat([u32(s.length).subarray(0,2),Buffer.from(s,wide?'utf16le':'ascii')]);
  const army=s=>[Buffer.alloc(21),str(s.faction),Buffer.from([Number(s.human)]),str(player,true),u32(s.units.length),
    ...s.units.flatMap(u=>[str(u.id,true),Buffer.alloc(7)]),Buffer.alloc(3)];
  return Buffer.concat([u32(186),u32(7),str('classic'),str('folder'),str('Map',true),Buffer.alloc(38),
    str(period,true),str('weather',true),str('time',true),u32(5000),str('description',true),
    str('x'),str('y'),u32(0),str(map),...sides.flatMap(army),Buffer.alloc(1)]);
}
module.exports={fixture,preference,player,defaults};
