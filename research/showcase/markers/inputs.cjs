'use strict';
const {readStable}=require('../../replays/reader.cjs');
const {local}=require('../../company/local.cjs');
const {replies}=require('../../uppland/session.cjs');
const {unpack,digest}=require('../../../coordination/variant.cjs');
const {verified}=require('./index.cjs');
const path=require('node:path'),assert=require('node:assert/strict');
// The earlier reply comparison owns the original museum plates. The current
// showcase uses distinct private paths, so it cannot serve as its own input.
function original(){
  const dir=path.join(local,'coordination/replies');
  const manifest=JSON.parse(readStable(path.join(dir,'manifest.json'),8192));
  const rev=replies.verifyList(manifest.items);
  assert.equal(rev,manifest.revision);
  const item=manifest.items[0],b=readStable(path.join(dir,rev,item.local),58*1024*1024);
  assert.equal(digest(b),item.sha256);
  const files=unpack(b);
  verified(files);
  return new Map([...files].filter(([k])=>k.startsWith('ui\\units\\')));
}
module.exports={original};
