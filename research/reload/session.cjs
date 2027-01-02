'use strict';
const {file,lineups}=require('./plan.cjs');
const {extension}=require('../paired/presets.cjs');
// Explicitly accept the pack alone or the pack and all five dry setups.
const targets=[file,...lineups.map(p=>p.name+extension)];
const signatures={1:'07b964c9b86fffa5a53e5d096436a69cf5bb769747b6b4e69afa8e10c2f34ef8',
  6:'e68ae45d61e0638a6376899978d1d87bd09b15083d9306e456c6faab4f64fd66'};
module.exports=require('../../display/kit.cjs')('reload',file,targets,signatures,512*1024);
