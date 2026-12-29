'use strict';
const {file,lineups}=require('./plan.cjs');
const {extension}=require('../paired/presets.cjs');
const targets=[file,...lineups.map(p=>p.name+extension)];
const signatures={
  4:'bc51f0c715720a247c8e8ee6d6b6b139e44189279c529f4921255be6cc0de87b',
  5:'40bd6dcc0bd019903d64529d7ebbe8beb29f9f25f5af683fa693664695118203'
};
module.exports=require('../../display/kit.cjs')('uppland',file,targets,signatures,24*1024*1024);
module.exports.replies=require('../../display/kit.cjs')('replies',file,targets,{
  5:'3fb55b74e074377c00d2bb4e7523381aaa914f62842054077a4b00ffcd0cc90e'
},24*1024*1024);
