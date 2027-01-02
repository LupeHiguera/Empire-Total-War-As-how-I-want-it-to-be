'use strict';
// Local fitting on copies of the pinned meshes. No part, vertex, index,
// material slot, joint influence or texture is added or removed.
const assert=require('node:assert/strict');
const {parse}=require('../../showcase/native-dress.cjs');
const {digest}=require('../../../coordination/variant.cjs');
const {dot,len,sub,scale}=require('../motion.cjs');
const {position,components,label,revision,names}=require('./mesh.cjs');

// Control stations on the broad loop from the hip up the chest, over
// the shoulder and down the back. Each pair spans the width. The folded
// edges and repeated seam vertices at a station move with their parent.
const near=[
  [[45,44,47,48],[41,42,43,61,62,63]],[[49,46],[55,64]],[[51,50],[56,65]],
  [[53,52],[57,66]],[[59,54],[58,67]],[[69,60],[68,71]],[[73,70],[72,79]],
  [[75,74],[80,87]],[[77,76],[81,88]],[[82,78],[86,89]],
  [[84,83,6,14],[85,91,1,2,7,90]],[[5,13],[0,3]],[[11,12],[4,8]],
  [[17,18],[10,9]],[[20,19],[16,15]],[[23,21],[22,24]],[[26,27],[25,28]],
  [[30,31],[29,32]],[[34,35],[33,36]],[[38,39],[37,40]]
];
const middle=[
  [[0,16],[1,15]],[[3],[2]],[[5],[4]],[[7],[6]],[[9],[8]],[[10],[11]],
  [[13,25],[12,24]],[[23],[22]],[[21],[20]],[[19],[18]],[[17],[14]]
];
const far=[
  [[0,12],[1,11]],[[3],[2]],[[5],[4]],[[7],[6]],[[9,19],[8,18]],
  [[17],[16]],[[15],[14]],[[13],[10]]
];
const loop=[near,middle,middle,far];
// Two pairs around the front crossing on each alternative body. On the
// first body, distant versions duplicate the upper seam to split the atlas.
const front=[
  [[[[143],[144]],[[145],[146]]],[[[367],[368]],[[369],[370]]]],
  [[[[55],[56]],[[57,88],[58,89]]],[[[74],[75]],[[76],[77]]]],
  [[[[152],[153]],[[154,156],[155,157]]],[[[28],[29]],[[30],[31]]]],
  [[[[22],[23]],[[24,26],[25,27]]],[[[18],[21]],[[22],[23]]]]
];

// Authored *changes* in bind-space millimetres for the two ends of each
// station. Each level ends with the four front pairs above. The same change
// applies to every pose. These values do not describe a mesh on their own.
const offsets=[
  [ // Detail 1
    [0.81,-3.33,3.24,4.22,-1.75,1.7],
    [-0.39,-6.38,6.29,-0.82,-5.93,4.45],
    [1.33,-10.87,6.87,-5.48,-10.95,8.47],
    [-1.6,-12.8,11.23,-6.94,-12.81,13.34],
    [-1.44,-11.42,13.75,-12.64,-6.82,17.2],
    [-3.3,-4.08,5.59,-9.55,0.46,4.1],
    [-12.22,5.84,7.32,-16.1,8.53,10.45],
    [-8,1.05,-0.43,-8.23,-0.29,0.58],
    [-0.16,-2.73,2.81,-11.72,-3.41,8.53],
    [9.35,-7.76,0.79,-4.07,-13.67,7.61],
    [3.34,0.49,2.7,1.65,-1.69,2.43],
    [5.23,2.69,-0.14,3.69,-0.04,0.58],
    [7.87,3.4,-2.01,4.96,-0.94,-0.64],
    [2.66,0.65,-1.04,2.23,-0.88,-1.84],
    [1.51,-0.76,-2.62,1.94,-1.74,-4.89],
    [2.62,-1.69,-10.51,0.84,-2.94,-6.63],
    [-1.9,-2.61,-8.96,-1.55,-4.29,-13.63],
    [-3.74,-5.6,-8.57,-2.13,-4.77,-8.22],
    [-2.21,-18.42,-9.45,0.81,-15.3,-10.13],
    [0.28,-8.92,1.29,7.07,-1.02,1.33],
    [5.73,9.6,14.5,3.37,6.98,9.17],
    [-6.17,4.62,21.06,-7.34,4.19,21.82],
    [0.48,2.83,15.04,-3.57,0.36,11.46],
    [-0.36,3.61,19.59,-5.52,0.73,13.89]
  ],
  [ // Detail 2
    [1.26,-0.49,3.86,-5.01,-1.14,-1.73],
    [0.29,-13.45,12.2,-3.4,-10.4,3.7],
    [2.89,-1.27,6.82,-8.91,-3.89,-2.87],
    [-12.99,5.8,12.7,-18.39,0.92,16.9],
    [3.3,2.39,-2.43,-7.35,-3.76,2.02],
    [4.25,1.51,-1.33,2.63,-0.2,6.74],
    [6.44,-2.44,-4.91,4.47,-5.42,0.07],
    [6.5,0.37,-11.04,3.99,-3.83,-2.91],
    [1.42,0.05,-8.34,-0.82,-2.6,-4.88],
    [-4.98,-0.22,-7.46,-5.74,-2.69,-13.27],
    [-6.32,0.66,-5.84,-9.08,0.1,-8.17],
    [5.15,-9.19,12.7,-1.95,-11.64,17.79],
    [-4.37,-1.74,15.24,-8.28,-7.62,16.55],
    [-0.48,3.68,8.58,-0.73,5.09,12.04],
    [-6.35,2.93,27.1,-11.9,-3.53,16.05]
  ],
  [ // Detail 3
    [3.36,-11.47,7.69,-2.08,-11.17,0.82],
    [2.62,-23.66,23.56,-0.93,-17.27,17.96],
    [-5.27,-6.13,-0.19,-7.72,1.19,-3.21],
    [-17.26,6.71,-1.51,-31.54,10.84,4.41],
    [0,1.86,-2.44,2.29,-3,-1.48],
    [3.8,2.14,-0.46,1.98,-0.5,2.92],
    [7.34,-2.89,-4.9,5.5,-5.75,-1.72],
    [5.2,-2.78,-11.43,2.9,-6.75,-3.82],
    [-0.56,-5.1,-7.37,-2.46,-7.04,-3.88],
    [-4.4,-8.16,-2.45,-4.74,-10.4,-7.52],
    [-0.31,-24.36,-4.4,-3.91,-21.75,-11.9],
    [-0.68,2.66,13.01,-1.2,2.79,16.57],
    [-1.92,1.39,5.92,-4.47,-1.85,6.4],
    [-24.57,6.83,8.61,-13.75,0.46,14.71],
    [-3.29,-0.88,1.94,-2.28,0.14,2.77]
  ],
  [ // Detail 4
    [1.73,-23.53,-4.64,-8.72,-16.52,-5.99],
    [0.35,-27.64,2.28,-7.1,-24.86,-8.24],
    [-22.45,7.69,1.8,-36.87,9.41,2.16],
    [-2.98,19.28,-0.69,-25.63,10.38,5.24],
    [14.03,-2.72,2.69,15.52,-15.62,5.04],
    [10,-3.25,-7.45,1.39,-9.85,-3.06],
    [-4.86,-2.27,-12.16,-8.04,-7.67,-9.83],
    [-15.74,-2.68,-19.7,-21.18,-8.77,-28.49],
    [1.77,10.59,3.69,3.65,12.66,5.34],
    [-23.56,-3.3,30.98,-20.21,-7.22,27.26],
    [-6.02,14.86,1.33,-10.29,6.13,1.18],
    [-11.62,-7.78,11.49,-6.16,27.91,2.24]
  ]
];

// The second mesh has a pinch point between the sleeve and a returning
// musket. Four existing two-joint vertices use different rest offsets per
// joint. With weights a and b, add b*d to the first point and -a*d to the
// second. They cancel in the bind pose. Rotation produces a small bend
// without changing either weight, the rig or the number of influences.
const flex=new Map([
  [3,[-17.32,-17.78,-2.33]],
  [2,[-2.8,-0.26,-1.09]],
  [5,[-23.41,1.02,7.49]],
  [4,[-19.21,-6.32,-14.39]]
]);

// This corner folds sharply in a kneeling reload. Two earlier points
// on the front strap follow the same spine joint as the next point to
// keep the small intervening triangle from turning over. These are the
// desired mean displacements in the bind pose, still in millimetres.
const turn=new Map([
  [141,[0.33,0.09,-0.12]],[142,[1.82,3.81,6.12]]
]);

// The corresponding pair in the second mesh has one joint each. It
// follows the lower part of the strap into the kneeling reload.
const lower=new Map([
  [53,[2.93,-11.04,0.14]],[54,[10.25,-12.03,0]]
]);

// The far mesh has a tight corner beside the shouldered musket on
// body 02. Keep the same two joint weights and cancel the additional
// offset in the bind pose, as on the second mesh.
const shoulder=new Map([
  [18,[-3.11,2.9,-3.95]],[21,[-2.87,-1.18,-2.52]]
]);

function design(original,bind){
  const {level,belt,coats}=original;
  const rows=loop[level-1],controls=offsets[level-1];
  assert.equal(controls.length,rows.length+4);
  return [belt,...coats].map((part,j)=>{
    const groups=j===0?rows:front[level-1][j-1];
    const start=j===0?0:rows.length+2*(j-1);
    const delta=new Map();
    for(const [k,pair] of groups.entries()){
      const vectors=controls[k+start];
      assert.equal(vectors.length,6);
      for(const [side,indices] of pair.entries()){
        const value=scale(vectors.slice(3*side,3*side+3),.001);
        assert(len(value)>0&&len(value)<.04);
        const anchor=position(part.vertices[indices[0]],bind);
        for(const i of indices){
          assert(i>=0&&i<part.vertices.length&&!delta.has(i));
          const gap=len(sub(position(part.vertices[i],bind),anchor));
          assert(gap<(j===0?.0031:.00001),'Recheck the seam and edge controls');
          delta.set(i,value);
        }
      }
    }
    if(level===1&&j===1)for(const [i,v] of turn){
      assert(!delta.has(i)&&len(v)<9);
      delta.set(i,scale(v,.001));
    }
    if(level===2&&j===1)for(const [i,v] of lower){
      assert(!delta.has(i)&&len(v)<18);
      assert.deepEqual(part.vertices[i].weights.map(w=>w.id),[6]);
      delta.set(i,scale(v,.001));
    }
    if(j===0)assert.equal(delta.size,belt.vertices.length);
    else for(const [k,i] of part.indices.entries()){
      if(delta.has(i))assert.equal(label(level,j-1,Math.floor(k/3)),'front','A change reached a coat panel');
    }
    return delta;
  });
}
function fit(original,bind){
  const {raw,level}=original;
  const before=revision[level-1];
  assert.equal(digest(raw),before,'Fit only an original, verified model');
  const trial=Buffer.from(raw),{parts}=parse(raw),changes=design(original,bind);
  const rollback=[],proof=[];
  for(const [j,name] of names.entries()){
    const entry=parts.get(name);
    const lengths=[];
    for(const [i,delta] of changes[j]){
      const start=entry.offsets[i],count=raw.readUInt32LE(start+32);
      lengths.push(len(delta)*1000);
      const guide=level===1&&j===1&&turn.has(i);
      const bend=level===2&&j===0?flex.get(i):level===4&&j===2?shoulder.get(i):null;
      const weights=[original.belt,...original.coats][j].vertices[i].weights;
      if(guide){
        assert.equal(count,2);
        assert.deepEqual(weights.map(w=>w.id),[6,10]);
      }
      if(bend){
        assert.equal(count,2);
        assert.deepEqual(weights.map(w=>w.id),level===4?[6,13]:i<4?[10,6]:[13,10]);
        assert(len(bend)<25);
      }
      for(let k=0;k<count;k++){
        const base=start+36+k*32,id=raw.readUInt32LE(base);
        if(guide&&id!==10)continue;
        const origin=base+4;
        rollback.push(origin);
        // Change only the three position floats in this joint's basis.
        const offset=guide?scale(delta,1/weights[k].w):
          bend?delta.map((x,u)=>x+.001*bend[u]*(k?-weights[0].w:weights[1].w)):delta;
        assert(len(offset)<.05);
        for(const [axis,unit] of bind[id].axes.entries()){
          const slot=origin+4*axis;
          trial.writeFloatLE(raw.readFloatLE(slot)+dot(unit,offset),slot);
        }
      }
    }
    proof.push({vertices:lengths.length,peakMM:+Math.max(...lengths).toFixed(3),
      meanMM:+(lengths.reduce((sum,x)=>sum+x,0)/lengths.length).toFixed(3)});
  }
  const fitted=components(trial,level);
  const after=parse(trial).parts;
  assert.deepEqual([...parts.keys()],[...after.keys()]);
  for(const [key,v] of parts){
    assert(v.indices.equals(after.get(key).indices));
    if(!names.includes(key))assert(v.body.equals(after.get(key).body),'Unrelated change to '+key);
  }
  // Re-read using the independent fitted-actor reader, including UVs,
  // tangents, normals and weights. Verify the actual float32 result.
  let error=0;
  for(const [j,part] of [fitted.belt,...fitted.coats].entries()){
    const stock=[original.belt,...original.coats][j];
    for(const [i,v] of part.vertices.entries()){
      const q=stock.vertices[i];
      if(!changes[j].has(i)){assert.deepEqual(v,q);continue;}
      assert.deepEqual([v.uv,v.t,v.b],[q.uv,q.t,q.b]);
      assert.equal(v.weights.length,q.weights.length);
      for(const [k,{id,w,n}] of v.weights.entries()){
        const other=q.weights[k];
        assert.deepEqual([id,w,n],[other.id,other.w,other.n]);
      }
      const actual=sub(position(v,bind),position(q,bind));
      error=Math.max(error,len(sub(actual,changes[j].get(i)))*1000);
    }
  }
  assert(error<.0001,'Bind-space edit drift');
  assert.equal(digest(raw),before);
  const afterHash=digest(trial);
  assert.notEqual(afterHash,before);
  function restore(candidate){
    assert.equal(digest(candidate),afterHash);
    const undone=Buffer.from(candidate);
    for(const start of rollback)raw.copy(undone,start,start,start+12);
    assert(undone.equals(raw),'A byte outside a position changed');
    return undone;
  }
  restore(trial);
  return {fitted,restore,receipt:{level,before,after:afterHash,positions:rollback.length,
    proof,guides:level===1?turn.size:level===2?lower.size:0,flexVertices:level===2?flex.size:level===4?shoulder.size:0,heads:[...parts.keys()].filter(k=>/^head/i.test(k)).length,errorMicrons:+(error*1000).toFixed(6)}};
}
module.exports={fit,design,loop};
