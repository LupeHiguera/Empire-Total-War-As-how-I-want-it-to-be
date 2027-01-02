'use strict';
// Refresh measurements and the last verified session without writing a kit.
const {write,attach,measure}=require('./check.cjs');
const {products}=require('./build.cjs');
const {readKit}=require('../movement/receipt.cjs');
const path=require('node:path'),assert=require('node:assert/strict');
const {local}=require('../company/local.cjs');
function refresh(){
  const {input,manual,active}=products();
  const {revision}=readKit(path.join(local,'coordination'),'reload');
  const current=[manual,active].find(p=>p.manifest.revision===revision);
  assert(current,'The current study differs from both verified configurations.');
  return write(attach(measure(input),current.manifest));
}
module.exports={refresh};
if(require.main===module)console.log(refresh());
