// Fictional drill clock. All times are fractions of the scrub bar.
// Counts describe only the pictured detachment, never combat outcomes.
'use strict';
const Drill=(()=>{
  const modes=['threat','front','ranks','volley','manual'];
  const names={threat:'Read the threat',front:'Front only',ranks:'By rank',volley:'One volley',manual:'Your call'};
  const clamp=v=>Math.max(0,Math.min(1,v));
  function ease(t,start,end){
    const v=clamp((t-start)/(end-start));return v*v*(3-2*v);
  }
  function noise(i){
    const n=Math.sin(4.518+i*17.713)*6271.31;
    return n-Math.floor(n);
  }
  function plan(year=1775,pace='rush',mode='threat',trigger=null){
    if(![1712,1775].includes(year)||!['rush','steady'].includes(pace)||!modes.includes(mode))throw Error('Unknown exercise');
    if(trigger!==null&&(!Number.isFinite(trigger)||trigger<0||trigger>1))throw Error('Invalid command');
    const early=year===1712,ranks=early?4:3,files=early?18:25;
    const contact=pace==='rush' ? .69 : .87,entry=.39,cutoff=contact-.037;
    // A finite ordered sequence, with no second shot. In the early example,
    // the two back ranks enter the gaps before the forward pair discharges.
    const waves=early?[[.455,[2,3]],[.69,[0,1]]]:[[.455,[0]],[.596,[1]],[.737,[2]]];
    const enoughTime=waves.at(-1)[0]<cutoff;
    const order=mode==='threat'?(enoughTime?'ranks':'volley'):mode;
    const signal=order==='manual'?trigger:order==='volley'?(mode==='threat'?cutoff-.045:.505):waves[0][0];
    const men=[];
    for(let rank=0;rank<ranks;rank++){
      for(let file=0;file<files;file++){
        const id=men.length,wing=file<files/2?-1:1;
        const pike=early&&file>=6&&file<12;
        const gren=!early&&(file<2||file>=files-2);
        const role=pike?'Pikeman':gren?'Grenadier':'Musketeer';
        const late=id%13===3;
        const formed=late ? .405+.144*noise(id*3) : .18+.139*noise(id);
        const loaded=pike?0:id%9===4 ? .478+.25*noise(id+21):id%8===1 ? .405 : 0;
        const ready=Math.max(formed+.04,loaded+.023);
        const due=order==='ranks'?waves.find(([,group])=>group.includes(rank))[0]:
          order==='front'&&rank>0?null:signal;
        men.push({id,role,file,rank,pike,gren,wing,formed,loaded,ready,due,shot:null});
      }
    }
    // A file must be settled ahead of the shooter. The graphics use schematic
    // kneeling and staggered lanes. This is no 3D obstruction calculation.
    for(const man of men){
      for(let r=0;r<man.rank;r++){
        const ahead=men[r*files+man.file];
        man.ready=Math.max(man.ready,ahead.formed+.039);
      }
      if(!man.pike&&man.due!==null&&man.due>=Math.max(entry,man.ready)&&man.due<cutoff)man.shot=man.due;
    }
    const armed=men.filter(m=>!m.pike);
    const subtitle=early?'Four ranks · 48 muskets · 24 pikes':'Three ranks · 63 musketeers · 12 grenadiers';
    return {year,pace,mode,order,signal,trigger,contact,cutoff,end:contact+.052,entry,ranks,files,men,armed,early,subtitle,
      total:armed.filter(m=>m.shot!==null).length};
  }
  function state(p,m,t){
    if(t>=p.contact)return m.pike?'Pike braced':'In contact';
    if(t>=p.cutoff)return m.pike?'Pike braced':'Preparing for contact';
    if(t<m.formed)return 'Forming';
    if(m.pike)return 'Holding the centre';
    if(m.shot!==null&&m.shot<=t)return t-m.shot<.031?'Firing':'Reloading';
    if(t<m.loaded)return 'Still loading';
    if(t<m.ready)return 'Getting set';
    if(t<p.entry)return 'Waiting for range';
    if(m.due!==null&&t>=m.due)return 'Missed the signal';
    if(p.order==='front'&&m.rank>0)return 'Holding fire';
    return 'Ready';
  }
  function frame(p,t){
    const rows=Array.from({length:p.ranks},()=>({fired:0,ready:0,count:0}));
    for(const m of p.armed){
      const r=rows[m.rank];r.count++;
      if(m.shot!==null&&m.shot<=t)r.fired++;
      if(state(p,m,t)==='Ready')r.ready++;
    }
    const fired=rows.reduce((sum,r)=>sum+r.fired,0);
    const ready=rows.reduce((sum,r)=>sum+r.ready,0);
    const phase=t>=p.contact?'Contact':t>=p.cutoff?'Brace':p.armed.some(m=>m.shot!==null&&m.shot<=t&&t-m.shot<.055)?'Fire!':
      fired?'Regroup':t>=p.entry?'In range':t>.285?'Hold fire':'Form up';
    return {rows,fired,ready,phase};
  }
  function pose(p,m,t){
    const move=ease(t,noise(m.id+51)*.04,m.formed),step=(1-move);
    const fold=p.early&&!m.pike&&p.order!=='front'?ease(t,.26,.435):0;
    const rush=ease(t,p.cutoff-.022,p.contact+.026);
    const base=(m.file-(p.files-1)/2)*39;
    const kneel=!p.early&&p.order!=='front'&&m.rank===0&&t>.356&&t<p.cutoff&&t>m.formed;
    const x=588+base+step*(m.wing*44+(noise(m.id+81)-.5)*32)+
      (p.early?fold*(m.rank<2?-9.5:9.5):ease(t,.26,.41)*(m.rank-1)*6);
    const y=415+(m.rank-(m.rank>1?2*fold:0))*36+step*(69+noise(m.id+5)*40)-
      rush*(m.pike?0:19)+Math.sin(t*149+m.id*4.1)*step*3;
    const shot=m.shot===null?-1:t-m.shot;
    const ready=m.pike||state(p,m,t)==='Ready';
    return {x,y,move,step,rush,fold,kneel,ready,shot};
  }
  return {plan,state,frame,pose,clamp,ease,noise,modes,names};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Drill;
