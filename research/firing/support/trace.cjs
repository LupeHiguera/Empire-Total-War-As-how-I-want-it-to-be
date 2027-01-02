// A sample reports API inputs and attempted permissions. The text is data,
// never code. A successful match cannot attest how, where or when it was made.
(function(host){
  'use strict';
  const P=typeof module==='object'?require('./policy.js'):host.Support;
  const C=typeof module==='object'?require('./cases.cjs'):host.Approaches;
  const cap=512*1024;
  function test(ok,why){if(!ok)throw Error(why);}
  function number(s){
    test(typeof s==='string'&&s.length<=28&&/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[Ee][+-]?\d+)?$/.test(s),'Invalid number');
    const n=Number(s);
    test(Number.isFinite(n)&&Math.abs(n)<=1e12,'Out of bounds');
    return n;
  }
  function integer(s,max){
    const n=number(s);
    test(Number.isInteger(n)&&n>=0&&n<=max&&String(n)===s,'Invalid counter');
    return n;
  }
  function inspect(text,id){
    test(typeof text==='string'&&text.length<=cap&&!text.includes('\0'),'Unreadable or oversized record');
    test(/^[0-9a-f]{16}$/.test(id),'Missing build identity');
    const prefix='SveaSupport,';
    const rows=[];
    for(const line of text.split(/\r?\n/)){
      const at=line.indexOf(prefix);
      if(at<0)continue;
      test(at<=192&&line.length<768&&line.indexOf(prefix,at+1)<0,'Damaged marker');
      rows.push(line.slice(at+prefix.length).trimEnd().split(','));
      test(rows.length<=483,'Too many markers');
    }
    test(rows.length>=3,'Need a load, deployment and samples');
    const [mode,opening,series]=rows[0];
    test(rows[0].length===3&&opening==='loaded'&&P.codes.includes(mode),'Expected one load marker');
    test(series===id,'Different build. Keep runs separate.');
    test(rows[1].length===2&&rows[1][0]===mode&&rows[1][1]==='deployed','No matching deployment');
    const samples=[],counts=[],clock=[],step=P.make(mode,C.axis);
    let end=null;
    for(const [m,tag,...v] of rows.slice(2)){
      test(!end&&m===mode,'Mixed or repeated runs');
      if(tag==='end'){
        test(v.length===3&&['limit','inactive','sample_error'].includes(v[1]),'Invalid ending');
        const t=integer(v[0],480),failed=integer(v[2],71);
        test(v[1]==='limit'?t===480&&samples.length===480:t===samples.length+1,'End does not follow samples');
        end={tick:t,reason:v[1],failed};
        continue;
      }
      test(tag==='sample'&&v.length===20,'Incomplete sample or duplicate run');
      const xz=k=>({x:number(v[k]),z:number(v[k+1])});
      const frame={tick:integer(v[0],480),rider:xz(1),lines:[3,9].map(k=>({...xz(k),inside:!!integer(v[k+2],1)}))};
      const result=step(frame);
      for(const [i,k] of [3,9].entries()){
        const r=result.rows[i];
        test(r.state===v[k+3]&&(r.risk||'-')===v[k+4]&&(r.signal||'-')===v[k+5],
          'Replay differs at sample '+frame.tick+'. Check precision and version.');
      }
      test((result.gate?.cause||'-')===v[19],'Hold reason differs');
      const strength=v.slice(15,18).map(n=>integer(n,10000));
      test(strength.every(n=>n>0),'Inactive unit in a sample');
      counts.push(strength);
      clock.push(v[18]==='-'?null:number(v[18]));
      samples.push(frame);
    }
    test(samples.length>0,'No complete samples');
    const result=P.run(samples,C.axis,mode);
    const settled=!!end&&end.failed===0&&end.reason!=='sample_error';
    return {mode,samples,counts,clock,end,settled,result};
  }
  const api={cap,inspect};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else host.SupportTrace=api;
})(globalThis);
