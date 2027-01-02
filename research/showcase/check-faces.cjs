'use strict';
// Independent read-only check of the assembled pack. No wardrobe or preview code.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {read,unpack,digest}=require('../../coordination/variant.cjs');
const {game,local}=require('../company/local.cjs'),api=require('../../build.cjs');
const {catalog}=require('../animation/audit.cjs');
const roles={rank:'euro_line_infantry',gren:'euro_grenadiers',captain:'euro_officer1',
  lieutenant:'euro_officer2',ensign:'euro_officer_mid',fife:'euro_musician1',drum:'euro_musician2',pike:'euro_pikeman'};
const prefix='unitmodels\\textures\\';
const normalize=s=>s.toLowerCase().replaceAll('/','\\');
const groups=['head','hands','hat','cuffs','body','arms','other','trim'];
const clothHashes={
  captain:'02b12bfca1ad6384fafef2b7c5a2e9dffe45afe06b8e0134705b9000dccbb3a6',
  ensign:'abbcbb99e5af1ed3fbcf07b5da8d798ea8aa7fc4a4ce3451d2b776fa30a039c9',
  fife:'390dc2a86bbb749e922814baf06afb7ce3c75d749ea8f2f3b5b43b9f4cc4354e',
  drum:'ba07a3686164368e49fd350193094dc26c1f89fa8384ee98de01153eb48fe33b'
};
function parse(b){
  let i=8;
  assert.equal(b.readUInt32LE(0),0x12345678);assert.equal(b.readUInt32LE(4),1);
  const n=()=>{const v=b.readUInt32LE(i);i+=4;return v};
  const s=()=>{const len=b.readUInt16LE(i)*2;i+=2;const v=b.toString('utf16le',i,i+len);i+=len;return v};
  for(const width of [4,16])for(let j=n();j;j--){s();i+=width}
  const materialHash=digest(b.subarray(0,i));
  const parts=Array.from({length:n()},()=>({name:s(),nv:n(),ni:n()}));
  parts.materialHash=materialHash;
  for(const p of parts){
    const at=i;
    assert.equal(n(),p.nv);
    const uv=Array.from({length:p.nv},()=>{
      const pair=[b.readFloatLE(i),b.readFloatLE(i+4)];i+=32;
      const c=n();assert(c&&c<=8);i+=32*c+16;
      return pair;
    });
    p.vertices=b.subarray(at+4,i);
    assert.equal(n(),p.ni);
    p.indices=b.subarray(i,i+4*p.ni);
    p.tris=Array.from({length:p.ni/3},()=>[uv[n()],uv[n()],uv[n()]]);
    p.hash=digest(b.subarray(at,i));
    const k=p.name.toLowerCase();
    p.type=/head|teeth|eye|hair/.test(k)?1:k.includes('hand')?2:k.includes('hat')?4:
      k.includes('cuff')?8:k.includes('body')?16:k.includes('arm')?32:64;
  }
  assert.equal(n(),0);assert.equal(i,b.length);
  return parts;
}

// Sweep the entire unwrapped triangle through horizontal DXT rows. Expand by
// half a texel for bilinear filtering, wrap only when indexing the repeated map.
function sweep(mask,w,tri,flag,centres=false){
  const x=tri.map(t=>t[0]*w),y=tri.map(t=>t[1]*w);
  const pad=centres?-.5:.125;
  const last=Math.floor(Math.max(...y)+pad);
  const first=centres?Math.ceil(Math.min(...y)-.5):Math.floor(Math.min(...y)-pad);
  for(let row=first;row<=last;row++){
    const lo=row-pad,hi=row+1+pad;
    let left=Infinity,right=-Infinity;
    for(let j=0;j<3;j++){
      const k=(j+1)%3;
      if(y[j]>=lo&&y[j]<=hi){left=Math.min(left,x[j]);right=Math.max(right,x[j])}
      if(y[j]===y[k])continue;
      for(const boundary of [lo,hi]){
        const t=(boundary-y[j])/(y[k]-y[j]);
        if(t>=0&&t<=1){
          const p=x[j]+t*(x[k]-x[j]);left=Math.min(left,p);right=Math.max(right,p);
        }
      }
    }
    if(centres&&!Number.isFinite(left))continue;
    assert(Number.isFinite(left));
    for(let col=centres?Math.ceil(left-.5):Math.floor(left-pad);col<=Math.floor(right+pad);col++)
      mask[(row&(w-1))*w+(col&(w-1))]|=flag;
  }
}
// Compare diffuse discontinuities on the two sides of every source transition
// at mip zero. Only keep pairs of texel centres actually inside the same family
// of garment UVs. Results flag possible visible seams, not engine screenshots.
function diffuse(dds){
  const stride=dds.toString('ascii',84,88)==='DXT1'?8:16;
  const colour=c=>[255*(c>>11)/31,255*((c>>5)&63)/63,255*(c&31)/31];
  return (x,y)=>{
    const offset=128+stride*((y>>2)*256+(x>>2))+stride-8;
    const a=dds.readUInt16LE(offset),b=dds.readUInt16LE(offset+2);
    const pick=dds.readUInt32LE(offset+4)>>(2*((y&3)*4+(x&3)))&3;
    if(pick<2)return colour(pick?b:a);
    const half=stride===8&&a<=b;
    if(half&&pick===3)return null; // cutout
    const t=half ? .5 : (pick-1)/3,other=colour(b);
    return colour(a).map((v,i)=>v+t*(other[i]-v));
  };
}
function seams(stock,donor,out,centres,edited){
  const readers=[stock,donor,out].map(diffuse),byPart={};
  function edge(x,y,dx,dy){
    const usage=centres[y*1024+x]&centres[(y-dy)*1024+x-dx];
    if(!(usage&126))return;
    const delta=readers.map(read=>{
      const a=read(x,y),b=read(x-dx,y-dy);
      return a&&b?Math.max(...a.map((v,j)=>Math.abs(v-b[j]))):NaN;
    });
    const jump=Math.round(delta[2]-Math.max(delta[0],delta[1]));
    if(!(jump>=60))return;
    for(let j=1;j<=6;j++)if(usage&(1<<j)){
      const kind=groups[j],entry=byPart[kind]??={pixels:0,peak:0};
      entry.pixels++;
      if(jump>entry.peak)Object.assign(entry,{peak:jump,x,y});
    }
  }
  for(let i=0;i<edited.length;i++){
    const x=(i%256)*4,y=(i>>8)*4;
    if(x&&edited[i]!==edited[i-1])for(let j=0;j<4;j++)edge(x,y+j,1,0);
    if(y&&edited[i]!==edited[i-256])for(let j=0;j<4;j++)edge(x+j,y,0,1);
  }
  return byPart;
}
function audit(){
  const base=path.join(local,'coordination/showcase');
  const manifest=JSON.parse(fs.readFileSync(path.join(base,'manifest.json'),'utf8'));
  assert.match(manifest.revision,/^[a-f0-9]{16}$/);
  const item=manifest.items.find(x=>x.local==='Svea_Uppland_Showcase_TEST.pack');
  const bytes=read(path.join(base,manifest.revision,item.local));assert.equal(digest(bytes),item.sha256);
  const files=unpack(bytes),db=[...files].filter(([k])=>k.startsWith('db\\')).map(([name,data])=>({name,data}));
  const table=(name,fmt,where=db)=>api.fragments(name,where,fmt).map(e=>e.row);
  const entries=table('warscape_animated','sss'),lods=table('warscape_animated_lod','ssfs');
  assert.equal(entries.length,7);assert.equal(lods.length,28);
  assert.equal([...files.keys()].filter(k=>k.startsWith('unitmodels\\')).length,33);
  const people=table('battle_personalities','sssss');assert.equal(people.length,5);
  for(const [k,v] of people)assert.equal(v,k.replace('svea_upl_cmd_','svea_upl_'));
  const units=table('unit_stats_land',api.formats.unit_stats_land);assert.equal(units.length,12);
  const abilities=table('unit_to_unit_abilities_junctions','ss');
  assert.equal(new Set(units.map(r=>r[0])).size,12);
  for(const r of units){
    const [,year,number]=r[0].match(/^svea_u(1712|1775)_([1-6])$/),centre=number%3===2;
    assert.equal(r[7],year==='1712'||centre?'svea_upl_rank':'svea_upl_gren');
    if(year==='1712'&&centre){
      // Private line outfit, original DME pike controller, gear and abilities.
      const ref=api.unique(api.land,'euro_pikemen').row;
      assert.deepEqual(r.slice(8,43),ref.slice(8,43));
      assert.deepEqual(r.slice(44),ref.slice(44));
      assert.deepEqual(abilities.filter(a=>a[0]===r[0]).map(a=>a[1]),
        api.abilityLinks.filter(a=>a[0]==='euro_pikemen').map(a=>a[1]));
    }
    assert.deepEqual(r.slice(4,7),[centre?'captain':'lieutenant',number%3===1?'fife':'drum','ensign'].map(k=>'svea_upl_cmd_'+k));
  }
  const required=new Set();
  for(const stem of Object.values(roles)){
    for(let i=1;i<=4;i++)required.add('unitmodels\\'+stem+'_lod'+i+'.variant_weighted_mesh');
    for(const tag of ['','_sweden'])for(const m of ['diffuse','normal','gloss_map'])required.add(prefix+stem+tag+'_'+m+'.dds');
  }
  const mod=['campaign','BSM_ON','Navy','Forts_OFF','darthmod','Custom','SkinPack','UnitsPack','AUM','HUDTRANS',
    'DFMGEN','Sounds','Music_ON','Fonts1step'].map(n=>'DME_'+n);
  const handles=[];
  try{
    const records=catalog(api,game,['models','patch','patch2','patch3','patch4','patch5',...mod],handles,k=>required.has(k));
    const stock=k=>records.find(e=>e.pack==='models'&&e.key===k);
    const same=(k,b)=>{for(const e of records.filter(e=>e.key===k))assert(e.read().equals(b),e.pack+' overrides '+k)};
    const installed=[...api.patch5,...api.db],results=[];
    for(const [role,stem] of Object.entries(roles)){
      // Stock pikeman data remains a read-only control, not a private outfit.
      const pike=role==='pike',model=pike?stem:'svea_upl_'+role;
      const belt=role==='captain'||role==='ensign';
      const linked=(pike?table('warscape_animated','sss',installed):entries).filter(r=>r[0]===model);
      assert.equal(linked.length,1);assert.equal(normalize(linked[0][1]),prefix+model);
      const levels=(pike?table('warscape_animated_lod','ssfs',installed):lods).filter(r=>r[3]===model);
      assert.equal(levels.length,4);
      const masks=Array.from({length:11},(_,i)=>new Uint8Array(Math.max(1,256>>i)**2));
      const centres=new Uint8Array(1024**2),edited=new Uint8Array(256**2);
      let seamCandidates={};
      let heads=0,triangles=0;
      for(const [i,dist] of [5,10,15,0].entries()){
        const tail='_lod'+(i+1)+'.variant_weighted_mesh',native='unitmodels\\'+stem+tail;
        const ref=stock(native).read(),parts=parse(ref);
        const k=normalize(levels.find(r=>r[2]===dist)[1]);
        assert.equal(k,'unitmodels\\'+(belt||role==='rank'?model:stem)+tail);
        if(k===native){assert(!files.has(k));same(k,ref)}
        const chosen=k===native?parts:parse(files.get(k));
        assert.equal(chosen.materialHash,parts.materialHash);
        assert.equal(parts.filter(p=>p.type===1).length,chosen.filter(p=>p.type===1).length);
        assert.deepEqual(chosen.map(p=>p.name),parts.map(p=>p.name));
        for(const part of parts){
          const next=chosen.find(p=>p.name===part.name);
          if((belt&&part.type===16)||(role==='rank'&&i<3&&part.name==='euro_tricorne_hat01')){
            assert(next.nv>part.nv&&next.ni>part.ni);
            assert(next.vertices.subarray(0,part.vertices.length).equals(part.vertices));
            assert(next.indices.subarray(0,part.indices.length).equals(part.indices));
            for(let j=part.ni;j<next.ni;j++){
              const index=next.indices.readUInt32LE(j*4);assert(index>=part.nv&&index<next.nv);
            }
          }else assert.equal(next?.hash,part.hash,part.name);
        }
        const cap=parts.find(p=>p.name==='euro_tricorne_hat01');
        if(role==='rank'){
          const hats=chosen.filter(p=>p.type===4);
          assert.equal(hats.length,i===3?1:5);
          if(i===3)assert(files.get(k).equals(ref));
        }
        for(const part of chosen){
          const isTrim=role==='rank'&&i<3&&part.name==='euro_tricorne_hat01';
          const baseCount=belt&&part.type===16?parts.find(p=>p.name===part.name).ni/3:Infinity;
          if(part.type===1){heads++;triangles+=part.tris.length}
          for(const [idx,tri] of part.tris.entries()){
            const type=(isTrim&&idx>=cap.tris.length)||idx>=baseCount?128:part.type;
            sweep(centres,1024,tri,type,true);
            for(let m=0;m<11;m++)sweep(masks[m],Math.max(1,256>>m),tri,type);
          }
        }
      }
      const changed=groups.map(()=>0);
      for(const type of ['diffuse','normal','gloss_map']){
        const stemFor=tag=>prefix+stem+tag+'_'+type+'.dds';
        const ref=stock(stemFor('_sweden'))||stock(stemFor('')),original=ref.read();
        if(pike){same(ref.key,original);same(stemFor('_sweden'),original)}
        const test=pike?original:files.get(prefix+model+'_'+type+'.dds');
        assert.equal(test.length,original.length);assert(test.subarray(0,128).equals(original.subarray(0,128)));
        const fitted=type==='diffuse'&&Object.hasOwn(clothHashes,role);
        if(fitted)assert.equal(digest(test),clothHashes[role],role+' command cloth changed');
        const match=pack=>records.find(e=>e.pack===pack&&e.key===stemFor('_sweden'));
        const cloth=pike?original:(match('DME_SkinPack')||match('DME_UnitsPack')||ref).read();
        const stride=test.toString('ascii',84,88)==='DXT1'?8:16;
        const sourceStride=cloth.toString('ascii',84,88)==='DXT1'?8:16;
        let at=128;
        for(let m=0;m<test.readUInt32LE(28);m++){
          for(const usage of masks[m]){
            if(!original.subarray(at,at+stride).equals(test.subarray(at,at+stride))){
              assert(!(usage&1),role+' face changed in '+type+' mip '+m+' offset '+at);
              assert(!(usage&2),role+' hands changed in '+type+' mip '+m+' offset '+at);
              // Every foreign block must come from the same position in the
              // installed donor or one of the four reviewed garment overlays.
              const end=128+((at-128)/stride+1)*sourceStride;
              assert(m<=5,role+' modified the native mip tail');
              const skip=type==='diffuse'&&stride===16?8:0;
              if(skip)assert(original.subarray(at,at+skip).equals(test.subarray(at,at+skip)),role+' altered BC3 opacity');
              if(!cloth.subarray(end-stride+skip,end).equals(test.subarray(at+skip,at+stride))){
                assert(fitted&&m<=5&&!(usage&7),role+' unknown colour block');
                if(belt)assert(m<=3&&!(usage&127),'Belt intersects native UVs');
              }
              if(sourceStride>stride)assert(test.readUInt16LE(at)>test.readUInt16LE(at+2),'Ambiguous DXT1 endpoints');
              if(!m&&type==='diffuse')edited[(at-128)/stride]=1;
              for(let j=0;j<groups.length;j++)if(usage&(1<<j))changed[j]++;
            }
            at+=stride;
          }
        }
        assert.equal(at,test.length);
        if(type==='diffuse'&&!pike)seamCandidates=seams(original,cloth,test,centres,edited);
      }
      results.push({role:pike?'pike control':role,heads,triangles,changed:Object.fromEntries(groups.map((k,i)=>[k,changed[i]])),seamCandidates});
    }
    return {revision:manifest.revision,results};
  }finally{for(const fd of handles)fs.closeSync(fd)}
}
module.exports={audit};
if(require.main===module){
  const report=audit();
  console.log(report.revision,'• changed sampled DXT blocks across all maps and mips');
  console.table(report.results.map(({role,heads,triangles,changed})=>({role,heads,triangles,...changed})));
  console.log('Diffuse seam candidates (≥60/255 extra channel jump above both source sheets, mip zero)');
  for(const {role,seamCandidates} of report.results)console.log(role,JSON.stringify(seamCandidates));
}
