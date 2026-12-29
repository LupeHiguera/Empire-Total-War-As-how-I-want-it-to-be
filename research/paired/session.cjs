'use strict';
const {file,presets}=require('./plan.cjs'),{extension}=require('./presets.cjs');
const targets=[file,...presets.map(p=>p.name+extension)];
// A build without the exact local settings header permits manual roster selection only.
const signatures={1:'89ecf0edcc16b4b8f0654c6c60339e044e8351ee1d3cfa97dee57e9befd4f59e',
  7:'4228c210557151880a650a83a03d7f6d2633ff88c21ee2bda054c8fa8f935468'};
module.exports=require('../../display/kit.cjs')('paired',file,targets,signatures,65536);
