'use strict';
// The two studies share the same terrain and enemy. Keep their private keys,
// launch receipts and recorded comparisons disjoint, even for the source card.
module.exports=function roster(mode='movement'){
  switch(mode){
    case 'movement':return {mode,title:'Movement',event:'movement-cards',
      plan:require('./plan.cjs'),session:require('./session.cjs')};
    case 'reload':return {mode,title:'Reload',event:'movement-reload',
      plan:require('../reload/plan.cjs'),session:require('../reload/session.cjs')};
    default:throw Error('Unknown study');
  }
};
