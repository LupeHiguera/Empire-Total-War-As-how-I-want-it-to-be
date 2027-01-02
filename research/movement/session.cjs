'use strict';
const {file,lineups}=require('./plan.cjs');
const {extension}=require('../paired/presets.cjs');
const targets=[file,...lineups.map(p=>p.name+extension)];
// These two exact lists cover manual card selection and the verified dry setups.
const signatures={1:'1821098e991edf42084adf8dfb083af04f00b4b982e610be954f41c80de8033c',
  17:'4433f014f26ec6bb4996cce455a1587372d2a9b7488a0cbabf58162da25b7fb6'};
module.exports=require('../../display/kit.cjs')('movement',file,targets,signatures,1024*1024);
