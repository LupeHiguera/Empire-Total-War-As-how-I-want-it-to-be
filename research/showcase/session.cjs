'use strict';
const {file,lineups,limit}=require('./plan.cjs');
const {extension}=require('../paired/presets.cjs');
const targets=[file,...lineups.map(p=>p.name+extension)];
const signatures={3:'ff777f4044e49d23b604c6fea6d04fd2ec391e107ae27378d10f21fd28fae065'};
module.exports=require('../../display/kit.cjs')('showcase',file,targets,signatures,limit);
