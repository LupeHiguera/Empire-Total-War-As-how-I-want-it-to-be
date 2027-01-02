'use strict';
function hullStudy({$,text,ship,press,group,drawHull}){
  const r=JSON.parse($('refitSource').textContent);
  const title={base:'Current hull',refit:'Refit',fittings:'Raised fittings'};
  let current='base';
  const whole=number=>number.toLocaleString('en-US');
  function frame(parts,h,b){
    const H=h*Math.PI/180,B=b*Math.PI/180,side=parts[0].side;
    // Project both assemblies onto the same pair of transverse axes.
    // The bow stays on the right when moving to the other side.
    function axes([x,y,z]){
      const out=side*x,radial=out*Math.cos(H)+y*Math.sin(H);
      return [z*Math.cos(B)-radial*Math.sin(B),y*Math.cos(H)-out*Math.sin(H)];
    }
    // Keep the barrel and the forward pin in frame on both drawings.
    const arc=r.fittings.radii[3];
    const points=parts.flatMap(part=>part.surfaces.pin.flat().map(axes));
    const bounds=i=>[Math.min(-arc,...points.map(p=>p[i])),Math.max(arc,...points.map(p=>p[i]))];
    const [l,u]=bounds(0),[bottom,top]=bounds(1);
    const scale=Math.min(275,316/(u-l),165/(top-bottom));
    const ox=Math.min(342-u*scale,Math.max(180,18-l*scale));
    const oy=Math.min(181+bottom*scale,Math.max(130,10+top*scale));
    return {axes,scale,ox,oy};
  }
  function draw(svg,part,h,b,gap,{axes,scale,ox,oy}){
    svg.replaceChildren();
    const el=(tag,attrs,value='')=>{
      const item=document.createElementNS('http://www.w3.org/2000/svg',tag);
      for(const [k,v] of Object.entries(attrs))item.setAttribute(k,v);
      if(value)item.textContent=value;
      svg.appendChild(item);return item;
    };
    function project(point){
      const [u,v]=axes(point);
      return [Number((ox+u*scale).toFixed(2)),Number((oy-v*scale).toFixed(2))];
    }
    const limit=Math.ceil(360/(scale*.1));
    for(let i=-limit;i<=limit;i++){
      const line={stroke:'#cedbd8','stroke-width':.75};
      const x=ox+scale*.10*i,y=oy+scale*.10*i;
      el('path',{...line,d:'M'+x+' 0V210 M0 '+y+'H360'});
    }
    const colors={lip:'#957247',strap:'#567986',pin:'#253f50',studs:'#151f2d'};
    for(const name of ['lip','strap','pin','studs']){
      // Draw individual faces in their original silhouette, without a
      // convex hull that might hide a recess. Paint order identifies parts.
      const path=part.surfaces[name].map(t=>{
        // Opposite sides of a solid otherwise cancel under nonzero winding.
        const [a,b,c]=t.map(project);
        const det=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
        return 'M'+(det<0?[a,c,b]:[a,b,c]).join('L')+'Z';
      }).join('');
      el('path',{d:path,fill:colors[name],stroke:colors[name],'stroke-width':.7,'stroke-linejoin':'round'});
    }
    const ink=gap<=0?'#aa3422':'#00655d';
    const ring={cx:ox,cy:oy,r:scale*r.fittings.radii[3]};
    el('circle',{...ring,fill:'#fffef9','fill-opacity':.37,stroke:'#fffef9','stroke-width':4});
    el('circle',{...ring,fill:'none',stroke:ink,'stroke-width':2.1});
    el('path',{d:'M173 137h14 M180 130v14',stroke:ink,'stroke-width':1.8});
    el('rect',{x:0,y:185,width:360,height:25,fill:'#e0e9e5','fill-opacity':.93});
    el('path',{d:'M13 195h'+(.1*scale)+' M13 192v6 M'+(13+.1*scale)+' 192v6',stroke:'#213c46','stroke-width':1.4});
    const label={fill:'#213c46','font-size':11,'font-family':'Segoe UI, sans-serif'};
    el('text',{...label,x:20+.1*scale,y:199},'0.10');
    el('text',{...label,x:347,y:199,'text-anchor':'end','letter-spacing':1.4},'BOW →');
    svg.setAttribute('aria-label','Mount '+part.id+' at '+h+' degrees heel and '+b+
      ' degrees aim. Gap between the swept barrel and selected fittings '+signed(gap)+' model units.');
  }
  const signed=n=>(n>0?'+':n<0?'−':'')+(Math.abs(n)/10000).toFixed(4);
  function zoom(h,b,side){
    const {angles}=r.refit,index=angles.indexOf(h)*angles.length+angles.indexOf(b);
    const parts=['refit','fittings'].map(k=>r.details[k].find(p=>p.side===side));
    const projection=frame(parts,h,b);
    const show=(part,suffix)=>{
      const value=part.gap[index];
      draw($('pin'+suffix),part,h,b,value,projection);
      const out=$('gap'+suffix);
      out.textContent=signed(value)+' gap';
      out.dataset.touch=String(value<=0);
      return {id:part.id,gap:value};
    };
    const a=show(parts[0],'Before'),c=show(parts[1],'After');
    text('mountNumber','Mount '+a.id+' · lower deck · '+(side===1?'+X':'−X'));
    const note=a.gap<=0&&c.gap>0?'The raised parts clear the barrel here.':
      a.gap>0&&c.gap>0?'The original and raised parts both clear the barrel here.':
      c.gap<=0&&a.gap<=0?'These parts touch the barrel in both versions.':
      'Only the raised parts touch the barrel here.';
    text('pinReading',note+' Gaps are in model units. Other surfaces may still touch.');
  }
  function link(href,name){
    const a=document.createElement('a');
    a.href=href;a.textContent=name;a.target='_blank';a.rel='noopener noreferrer';
    $('refitLinks').appendChild(a);
  }
  if(r){
    if(r.parent!==ship?.digest)throw Error('Unmatched refit');
    $('layers').hidden=false;$('metal').hidden=false;
    for(const btn of group('hull'))btn.addEventListener('click',()=>{current=btn.dataset.hull;drawHull();});
    for(const [id,h,b,k] of [['twoDip',2,0,'base'],['sixDip',6,8,'refit'],['wideDip',12,8,'fittings']]){
      $(id).addEventListener('click',()=>{
        $('heel').value=h;$('bearing').value=b;current=k;drawHull();
      });
    }
    for(const [k,stats] of Object.entries(r.stats)){
      const tr=$('studyData').tBodies[0].insertRow();
      tr.insertCell().textContent=title[k];
      for(const counts of Object.values(stats))tr.insertCell().textContent=whole(counts[0])+' / '+whole(counts.reduce((s,t)=>s+t,0));
    }
    text('alteration','The trial raises the forward hinge assembly and top lip by '+r.rise+
      ' units. The hinge moves '+r.aft+' toward the stern. The matching reflections move too. '+
      'The two ports are damage panels 14 and 01, serving mounts 57 and 70. All carriages, ammunition and unit records stay fixed.');
    const n=r.changes.filter(c=>c.to===0).length;
    text('extraMargin','Compared with the refit, '+n+' outer contacts clear and '+(r.changes.length-n)+
      ' centre contacts become outer contacts. No sampled class gets worse. A separate check subdivides the angles between samples. '+
      'All '+r.bound.clear+' trial paths clear through ±'+r.bound.heel+'° heel and ±'+r.bound.bearing+
      '° aim with '+r.bound.slack+' extra radius. This only applies to the assumed static geometry.');
    text('refitIdentity','Refit '+r.digest.slice(0,12)+' · Fittings '+r.sha256.slice(0,12)+
      (r.local.built?' · Verified local folder '+r.local.version+'.':' · Checked in memory.')+
      ' Separate alternatives to the current hull. The optional 3D views show the refit before the lift.');
    if(r.previews.ports)link('../naval/Sweden/Refit/Nordstjernan.html#ports','Inspect original refit in 3D');
    if(r.previews.damage)link('../naval/Sweden/Refit/Third-rate.html#damage','Inspect damage panels');
    if(r.local.built)link('../broadside/'+r.local.version+'/manifest.json','Fittings checksums');
  }
  return {
    reset(){current='base';},
    render(h,b,side){
      const base=Study.sample(ship,h,b,side);
      if(!r)return base;
      const rows={base};
      for(const key of ['refit','fittings'])rows[key]=Study.sample({active:ship.active,geometry:r[key]},h,b,side);
      for(const [k,row] of Object.entries(rows))text(k+'Count',row.states[0]+' / '+row.ports.length);
      press('hull',current);
      text('geometryTitle',title[current]+' · '+(side===1?'+X':'−X'));
      const geometry=current==='base'?ship.geometry:r[current];
      text('portLabels','Hull mesh with '+whole(geometry.faces)+' triangles'+
        (current==='base'?'.':', including damage panels.')+
        ' Counts cover this side only. Contact may mean clipping. It cannot tell us whether a gun fires.');
      zoom(h,b,side);
      return rows[current];
    }
  };
}
