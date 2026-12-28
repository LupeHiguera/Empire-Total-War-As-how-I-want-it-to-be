'use strict';
// Offline page. Accept only the aggregate produced by catalog.cjs.
const fs=require('node:fs'),path=require('node:path');
const h=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const label=text=>h(text).replaceAll('_',' ');
const countLabel=(n,noun)=>n+' '+noun+(n===1?'':'s');
const drillName={
  fire_volley:'Volley',mass_fire:'Mass fire',rank_fire:'Rank fire',
  platoon_fire_dispersed:'Dispersed platoons',platoon_fire_grouped:'Grouped platoons',platoon_fire_column:'Platoon column'
};
function army(side){
  const count=side.units.reduce((sum,u)=>sum+u.count,0);
  return '<section><small>'+(side.human?'Player':'AI')+' &nbsp; / &nbsp; '+countLabel(count,'unit')+'</small><h3>'+label(side.faction)+'</h3>'+
    '<table><thead><tr><th>Unit and strength</th><th>Assigned drill</th><th>Can Skirmish</th></tr></thead><tbody>'+
    side.units.map(u=>'<tr><td><code>'+h(u.id)+'</code><span>'+u.count+' × '+u.initial+'</span></td>'+
      '<td title="'+h(u.drill)+'">'+h(drillName[u.drill]||'Unknown')+'</td><td><b class="'+(u.canSkirmish?'on':'off')+'">'+
      (u.canSkirmish?'On':'Off')+'</b></td></tr>').join('')+'</tbody></table></section>';
}
function comparison(pair){
  const matched=pair.status==='target flag went from off to on';
  const fields=[['drills','assigned drills'],['otherStats','other land stats'],['capabilities','other capabilities'],
    ['unitSettings','other numeric settings'],['otherFlags','other Can Skirmish flags']].filter(([key])=>pair[key]>0);
  return '<p class="compare"><b>Setup '+pair.control+' off &nbsp; / &nbsp; '+pair.trial+' on</b> &nbsp; '+
    (matched?'Only the measured flag differs. '+(pair.drillBefore==='rank_fire'?'Both saved rank fire.':'The saved assignment was '+label(pair.drillBefore)+'.'):
      'Check this pair. '+h(pair.status)+(fields.length?' • '+fields.map(([k,title])=>title+' ('+pair[k]+')').join(', '):''))+'</p>';
}
function requests(rows){
  if(!rows?.length)return '';
  return '<div class="orders"><b>Recorded requests</b><ul>'+rows.map(({count,note})=>
    '<li>'+countLabel(count,'recording')+' &nbsp; · &nbsp; '+h(note)+'</li>').join('')+
    '</ul><p>The markers are end-of-phase commands. Totals do not identify an army. Check the footage for actual movement.</p></div>';
}
function page(data){
  const groups=data.groups.map(g=>'<article><h2>'+label(g.map)+'</h2>'+
    g.pairs.map(comparison).join('')+
    g.trials.map(t=>'<details'+(t.number===1?' open':'')+'><summary>Setup '+t.number+' &nbsp; · &nbsp; '+
      t.recordings+(t.recordings===1?' recording':' recordings')+'</summary>'+requests(t.orders)+'<div class="armies">'+t.seats.map(army).join('')+
      '</div></details>').join('')+'</article>').join('');
  const pairs=data.groups.flatMap(g=>g.pairs);
  const matched=pairs.filter(p=>p.status==='target flag went from off to on').length;
  const title=!data.recordings.available?'Replay folder unavailable':!data.recordings.parsed?'No supported replay yet':
    !data.target.length?'No Österbottens replay yet':!pairs.length?'No paired Österbottens setup yet':
    matched+' of '+countLabel(pairs.length,'Österbottens pair')+' with only the flag changed in the measured fields';
  const hint=data.compositions.map(p=>'<li><b>'+h(p.period)+'</b> &nbsp; '+
    p.seats.map(s=>label(s.faction)+' '+(s.single?'<code>'+h(s.single)+'</code>':'× '+s.count)).join(' vs ')+
    ' &nbsp; · &nbsp; '+p.matchingRosters+' matching '+(p.matchingRosters===1?'roster':'rosters')+'</li>').join('');
  const counts=['recordings','presets'].map(k=>{
    const c=data[k];
    return '<li>'+k+' &nbsp; · &nbsp; '+(c.available?
      c.parsed+' of '+c.seen+' read, '+c.unsupported+' unsupported, '+c.deferred+' deferred':'folder unavailable')+'</li>';
  }).join('');
  const tokens={groups,title:h(title),counts,hint:hint||'<li>No supported preset.</li>',
    notes:data.notes.map(n=>'<li>'+h(n)+'</li>').join(''),units:data.units,enabled:data.enabled,
    totals:countLabel(data.recordings.parsed,'replay')+' &nbsp; · &nbsp; '+
      countLabel(data.groups.reduce((sum,g)=>sum+g.distinctStartingStates,0),'distinct setup')+
      ' &nbsp; · &nbsp; '+countLabel(data.unique,'unit key'),
    comparison:(data.compared-data.changed)+' match the installed core, '+data.changed+' differ and '+data.unknown+' are unknown.'};
  return fs.readFileSync(path.join(__dirname,'report.html'),'utf8').replace(/\{\{(\w+)\}\}/g,(_,k)=>tokens[k]);
}
module.exports={page};
