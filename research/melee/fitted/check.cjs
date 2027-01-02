'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const {digest}=require('../../../coordination/variant.cjs');
const {home}=require('./build.cjs');
const {load}=require('./fit.cjs');
const file=f=>fs.readFileSync(path.join(home,f));
function check(options={}){
  const report=JSON.parse(file('report.json')),html=file('index.html').toString('utf8');
  const {info}=load(options);
  for(const [key,value] of Object.entries(info))assert.deepEqual(report[key],value,'Refresh fitted preview from current manifest');
  assert(html.includes(info.revision));
  assert.deepEqual([report.width,report.height,report.frames,report.fps,report.leadFootCm,report.bladeAdvanceCm],[704,536,41,20,39,83]);
  assert.deepEqual(report.views,['broad','detail']);
  for(const id of report.views){
    for(let n=0;n<41;n++){
      const bytes=file(id+'-'+String(n).padStart(2,'0')+'.png');
      assert.equal(digest(bytes),report.images[id][n]);
      assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[704,536]);
      const chunks=[];
      for(let i=8;i<bytes.length;){
        const len=bytes.readUInt32BE(i),kind=bytes.toString('ascii',i+4,i+8);
        assert.equal(zlib.crc32(bytes.subarray(i+4,i+8+len)),bytes.readUInt32BE(i+8+len));
        chunks.push(kind);
        if(kind==='IDAT')assert.equal(zlib.inflateSync(bytes.subarray(i+8,i+8+len)).length,(704*3+1)*536);
        i+=len+12;
      }
      assert.deepEqual(chunks,['IHDR','IDAT','IEND']);
    }
  }
  assert.equal(digest(file('cover.png')),report.images.broad[15]);
  assert.equal(report.cover,report.images.broad[15]);
  assert(!/https?:|data:|\.dds|\.pack|\.anim\b|variant_weighted_mesh/.test(html));
  console.log('Fitted motion matches '+report.revision+'. Checked 82 rendered frames, cover, clip and materials.');
}
if(require.main===module)check({manifest:process.argv[2],data:process.argv[3]});
module.exports={check};
