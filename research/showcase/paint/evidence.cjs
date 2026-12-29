'use strict';
// Read headers and XMP only. No author names, source pixels or layers leave
// the archive. A CreatorTool value describes that document alone.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const game=path.join(process.env['ProgramFiles(x86)']||'','Steam','steamapps','common','Empire Total War','data');

function header(b){
  assert.equal(b.toString('ascii',0,4),'8BPS');
  assert.equal(b.readUInt16BE(4),1);
  const mode=({1:'grayscale',3:'RGB'})[b.readUInt16BE(24)];
  assert(mode);
  return {width:b.readUInt32BE(18),height:b.readUInt32BE(14),mode,
    channels:b.readUInt16BE(12),depth:b.readUInt16BE(22)};
}
function metadata(read){
  const h=read(0,30),start=30+h.readUInt32BE(26);
  const end=start+4+read(start,4).readUInt32BE();
  for(let i=start+4;i<end;){
    const block=read(i,7);
    assert.equal(block.toString('ascii',0,4),'8BIM');
    i+=7+block[6];i+=i%2; // even-padded Pascal resource name
    const length=read(i,4).readUInt32BE();i+=4;
    assert(i+length<=end);
    if(block.readUInt16BE(4)===1060){
      const xml=read(i,length).toString('utf8');
      const tool=xml.match(/<xap:CreatorTool>([^<]+)<\/xap:CreatorTool>/)?.[1];
      const created=xml.match(/<xap:CreateDate>(\d{4}-\d\d-\d\d)T/)?.[1];
      assert.equal(tool,'Adobe Photoshop CS2 Windows');
      assert(/^200[78]-/.test(created));
      return {...header(h),tool,created};
    }
    i+=length+length%2;
  }
  assert.fail('Missing XMP resource');
}
function evidence(dir=game){
  const documents=[],maps=[];
  for(const pack of ['models','battleterrain','testdata']){
    const fd=fs.openSync(path.join(dir,pack+'.pack'),'r');
    try{
      const read=(at,n)=>{
        assert(n>0&&n<=32*1024**2);
        const b=Buffer.alloc(n);assert.equal(fs.readSync(fd,b,0,n,at),n);return b;
      };
      const h=read(0,24),start=24+h.readUInt32LE(12);
      assert.equal(h.toString('ascii',0,4),'PFH0');
      const index=read(start,h.readUInt32LE(20));
      let offset=start+index.length;
      for(let i=0;i<index.length;){
        const bytes=index.readUInt32LE(i),end=index.indexOf(0,i+4);assert(end>i+4);
        const key=index.toString('ascii',i+4,end);
        const slice=(at,n)=>{assert(at+n<=bytes);return read(offset+at,n)};
        if(/\.psd$/i.test(key))documents.push({pack,key,...metadata(slice)});
        const match=/^unitmodels\\textures\\euro_line_infantry_(sweden_diffuse|normal|gloss_map)\.dds$/.exec(key);
        if(match&&pack==='models'){
          const b=slice(0,128),type=match[1],format=b.toString('ascii',84,88);
          assert.equal(b.toString('ascii',0,4),'DDS ');
          const [width,height,mips]=[16,12,28].map(at=>b.readUInt32LE(at));
          assert.deepEqual([width,height,mips,format],[1024,1024,10,type==='sweden_diffuse'?'DXT1':'DXT5']);
          maps.push({type,width,height,mips,format});
        }
        offset+=bytes;i=end+1;
      }
      assert.equal(offset,fs.fstatSync(fd).size);
    }finally{fs.closeSync(fd)}
  }
  assert.deepEqual(maps.map(e=>e.type).sort(),['gloss_map','normal','sweden_diffuse']);
  assert.equal(documents.length,8);
  assert(documents.every(d=>/^(rigidmodels\\flags|battleterrain\\tiles|testdata\\(?:campaignterrain|fence))\\/.test(d.key)));
  assert.equal(documents.filter(d=>d.mode==='RGB'&&d.depth===8).length,6);
  assert.equal(documents.filter(d=>d.mode==='grayscale'&&d.depth===16).length,2);
  return {documents,maps};
}
module.exports={evidence,header};
if(require.main===module){
  const {documents,maps}=evidence(process.argv[2]);
  console.table(documents.map(({key,...d})=>({...d,file:path.win32.basename(key)})));
  console.table(maps);
  console.log('The bundled PSDs document a period workflow. None identifies the tools used on faces.');
}
