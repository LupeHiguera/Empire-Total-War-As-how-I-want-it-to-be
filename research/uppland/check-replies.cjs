'use strict';
const assert=require('node:assert/strict');
const {comparison,verify}=require('./gain.cjs');
async function main(){
  const {original,out,report}=comparison();
  assert.equal(report.changedBytes,7);
  assert.throws(()=>verify(original,original));
  assert.throws(()=>verify(original,out.subarray(1)));
  const corrupted=Buffer.from(out);
  corrupted[corrupted.length-1]^=1;
  assert.throws(()=>verify(original,corrupted));
  await require('./check.cjs').check('replies');
  console.log('Seven selection and movement event references raised. All other event bytes matched, including Guard, fire commands and weapons.');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
