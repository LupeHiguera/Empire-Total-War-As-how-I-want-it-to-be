'use strict';
// The desk can match a pair selected later without retaining filenames, dates,
// player names or replay contents. Reuse the bounded inventory read.
const {createHash}=require('node:crypto'),{isDeepStrictEqual:equal}=require('node:util');
const {replay}=require('../replays/reader.cjs');
const {sets}=require('./plan.cjs'),{summarize}=require('./compare.cjs');
function collector(){
  const samples=new Map();
  const groups=sets.map(({id})=>({id,a:[],b:[],rejected:0,pairs:[]}));
  function parse(bytes){
    const game=replay(bytes);
    const item=summarize([game]).groups[0]?.entries[0];
    if(!item)return game;
    const group=groups.find(g=>g.id===item.set);
    if(item.issues.length){group.rejected++;return game;}
    const key=createHash('sha256').update(bytes).digest('hex');
    if(!samples.has(key)){
      group[item.letter.toLowerCase()].push(key);
      samples.set(key,game);
    }
    return game;
  }
  function finish(){
    return groups.map(group=>{
      const pairs=[];
      for(const a of group.a)for(const b of group.b){
        const left=samples.get(a),right=samples.get(b);
        const row=summarize([left,right]).groups[0];
        if(!row?.match||row.id!==group.id)continue;
        const x=left.orders,y=right.orders;
        // Even identical request counts cannot establish execution or speed.
        const orders=!x||!y?'unknown':equal(x.segments,y.segments)&&x.clock===y.clock?'similar':'different';
        pairs.push({a,b,orders});
      }
      return {...group,pairs};
    });
  }
  return {parse,finish};
}
module.exports={collector};
