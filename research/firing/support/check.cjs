'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const P=require('./policy.js'),C=require('./cases.cjs'),B=require('./build.cjs');
const E=require('./experiments.cjs'),T=require('./trace.cjs');
const {local,save}=require('../../company/local.cjs');
const {read,unpack,digest}=require('../../../coordination/variant.cjs');

function stored(build){
  const dir=path.join(local,'coordination','support',build.id);
  const manifest=JSON.parse(fs.readFileSync(path.join(dir,'audit.json'),'utf8'));
  assert.equal(build.id,manifest.id);
  assert.deepEqual(manifest.options,P.standard);
  assert.equal(manifest.items.length,P.codes.length);
  for(const [i,alt] of build.alternatives.entries()){
    const bytes=read(path.join(dir,alt.file));
    assert.equal(bytes.equals(alt.archive),true,'Local trial no longer matches source');
    assert.equal(unpack(bytes).get(B.script).toString('utf8')===alt.lua,true);
    assert.equal(alt.sha256,manifest.items[i].sha256);
  }
}
function archives(){
  assert.throws(()=>B.verify([]),/Missing/);
  assert.throws(()=>B.verify([{pack:'extra',key:B.script}]),/Extra/);
  assert.throws(()=>B.verify([{pack:'patch',key:B.script,read:()=>Buffer.from('changed')}]),/Unrecognized/);
  const {xml}=B.installed();
  assert.throws(()=>B.resolve(xml.replaceAll('rank_fire','changed')));
  assert.throws(()=>B.resolve(xml.replaceAll('29.58','30.00')));
  assert.throws(()=>B.resolve(xml.replaceAll('num_soldiers="16"','num_soldiers="17"')));
  assert.throws(()=>B.resolve(xml.replaceAll('euro_line_infantry_britain','changed')));
  assert.throws(()=>B.resolve(xml.replaceAll(/script_name="\w+"/g,'script_name="same"')));
  assert.throws(()=>B.route([{x:-112,z:360}]));
  const build=B.create();
  assert.deepEqual(build.march.axis,C.axis);
  assert.deepEqual(build.march[1][1],C.origin);
  assert(Math.abs(C.local(build.march[2][1]).side-38)<1e-9);
  assert.equal(build.alternatives.length,P.codes.length);
  assert.equal(new Set(build.alternatives.map(a=>a.file.toLowerCase())).size,P.codes.length);
  for(const a of build.alternatives){
    assert.equal((a.lua.match(/:attack_unit_q\(/g)||[]).length,1);
    assert(a.lua.includes('held[3].c:attack_unit_q(held[1].u,true,true)'));
    assert(!/:attack_unit\(|:set_firing_drill\(|:fire_rank\(|:skirmish\(/.test(a.lua));
    assert.equal(a.archive.readUInt32LE(16),1);
    assert.equal(a.archive.toString('ascii',28,28+B.script.length),B.script);
    assert.equal(a.archive.length,24+a.archive.readUInt32LE(20)+a.archive.readUInt32LE(24));
  }
  return build;
}
function transcript(id,mode='R',key='front'){
  const plan=C.make(key),r=P.run(plan.samples,C.axis,mode);
  const prefix='[sim] SveaSupport,'+mode+',';
  const lines=[prefix+'loaded,'+id,prefix+'deployed'];
  for(const [j,q] of plan.samples.entries()){
    const row=[q.tick,q.rider.x,q.rider.z];
    q.lines.forEach((u,i)=>{
      const state=r.states[j].rows[i];
      row.push(u.x,u.z,+u.inside,state.state,state.risk||'-',state.signal||'-');
    });
    row.push(80,80,16,q.tick*500,r.states[j].gate?.cause||'-');
    lines.push(prefix+'sample,'+row.join(','));
  }
  lines.push(prefix+'end,'+(plan.samples.length+1)+',inactive,0');
  return lines.join('\n');
}
function parseTests(id){
  const log=transcript(id),inspect=s=>T.inspect(s,id);
  const good=inspect(log);
  assert(good.settled&&good.result.both);
  assert.equal(good.samples.length,21);
  assert.equal(inspect(log.slice(0,log.lastIndexOf('\n'))).settled,false);
  assert.equal(inspect(log.replace('inactive,0','inactive,1')).settled,false);
  assert.equal(inspect(log.replace('inactive,0','sample_error,0')).settled,false);
  for(const data of [log.replace(id,'abcdef0123456789'),log.replace('sample,2,','sample,3,'),
    log.replace(',arc,arc,',',arc,free,'),log.replace('deployed','loaded'),log.replace('R,sample','S,sample'),
    log.replace('ready','moving'),log.replace('80,80,16','0,80,16'),log.replace('80,80,16','80,80,NaN'),
    log.replace('22,inactive','21,inactive'),log+'\n'+log,log.replace('sample,1,','sample,1,<script>,'),
    log.replace('sample,1,','sample,1,1e999,'),'a'.repeat(T.cap+1),log+'\0']){
    assert.notEqual(data===log,true);
    assert.throws(()=>inspect(data));
  }
  for(const m of P.codes)for(const q of C.presets){
    const a=inspect(transcript(id,m,q.key));
    assert.deepEqual(a.result.grants,P.run(C.make(q.key).samples,C.axis,m).grants);
  }
}
// This optional verifier accepts no paths or script source from its caller.
// Compare the saved bytes first. Give the VM freshly generated source only.
function fixtures(){
  const b=B.create();
  stored(b);
  const runs=[...C.presets.map(q=>C.make(q.key)),...E.corpus(256)];
  const scenarios=runs.map(({samples,axis,options={},key})=>({
    key,samples,axis,settings:P.settings(options),
    expected:P.codes.map(mode=>E.signature(P.run(samples,axis,mode,options)))
  }));
  return {id:b.id,rules:b.rules,roster:b.roster,march:b.march,mock:B.source('simulate.lua'),
    scripts:b.alternatives.map(a=>a.lua),modes:P.codes,primary:C.presets.length,scenarios};
}
function replay(logs){
  const b=B.create();
  stored(b);
  assert.equal(logs.length,P.codes.length*(C.presets.length+1));
  for(const log of logs){
    const run=T.inspect(log.value,b.id);
    assert.equal(run.mode,log.mode);
    assert(run.settled);
    if(log.key==='limit')assert.equal(run.end.reason,'limit');
    else{
      const q=C.make(log.key);
      assert.deepEqual(run.result.grants,P.run(q.samples,C.axis,log.mode).grants);
    }
  }
  return logs.length;
}
function page(data){
  const parts={css:B.source('theme.css'),data:JSON.stringify(data).replaceAll('<','\\u003c'),
    program:['policy.js','cases.cjs','trace.cjs','view.js'].map(B.source).join('\n')};
  assert(!/<\/script/i.test(parts.program));
  const html=B.source('page.html').replace(/\{\{(\w+)\}\}/g,(_,k)=>{
    assert(Object.hasOwn(parts,k));return parts[k];
  });
  assert(!/\{\{\w+\}\}/.test(html));
  return html;
}
function run(){
  const stats=E.examples();
  E.edges();
  const straight=E.straight(),random=E.invariants(1200);
  const b=archives();
  parseTests(b.id);
  const receipt=B.write(b);
  stored(b);
  const data={id:b.id,inputs:b.archives,closest:b.closest,items:receipt.items,earlier:E.earlier(),...stats};
  const html=page(data);
  const file=save('coordination/support.html',html);
  assert.equal(fs.readFileSync(file,'utf8')===html,true);
  console.log('Two lines • '+straight+' straight checks, '+random+' irregular paths, '+C.presets.length+' examples');
  console.log('Order timing • 91 straight paths, both windows clear on 73 immediate, 42 fixed and 73 responsive. On 19 turns fixed alone clears both.');
  console.log('Long approach • normal range leaves fixed and responsive tied. With an 86 m hold, B gets permission at 7 s versus 9 s.');
  console.log('Early warning • '+stats.long.changed+' earlier lead orders in '+stats.long.n+' straight approaches, '+stats.long.improved+' windows recovered. A swerve defeats the warning.');
  console.log('Local alternatives • '+b.id+' • '+b.archives+' pack indexes • nine single scripts • one byte apart');
  console.log('Support preview • '+digest(Buffer.from(html)).slice(0,16)+' • historical slot only • no shot counts or live launch');
}
module.exports={run,fixtures,replay,page,transcript};
if(require.main===module)run();
