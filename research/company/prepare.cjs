'use strict';
// Optional local comparison files. This is not a launcher or installer.
const assert=require('node:assert/strict');
const {inspect}=require('./names.cjs'),party=require('./command.cjs');
const {check}=require('./check.cjs');
const verified=check();
assert(verified.command,'The exact linked Plates build is required.');
const {original}=inspect();
const result=party.build(party.source(),original,true);
assert.deepEqual(result.report,verified.command);
console.log('Both candidates retain the original catalogue and cannot auto-load with this suffix. Never put them in the active game.');
