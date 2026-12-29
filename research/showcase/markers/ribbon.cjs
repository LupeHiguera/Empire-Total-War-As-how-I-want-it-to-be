'use strict';
// Draw at the target pixel grid. No system font, text rasterizer or resampling
// of the historical portrait. Each design uses a light/dark reversal as a
// redundant cue for the two battalions. The numeral remains the primary cue.
const assert=require('node:assert/strict');
const {engrave}=require('./engraving.cjs');
const navy=[13,37,58],metal=[228,175,71],paper=[255,238,184],ink=[7,24,36];
const letters={
  I:['11111','11111','01110','01110','01110','01110','01110','11111','11111'],
  L:['1111000','0110000','0110000','0110000','0110000','0110000','0110011','1111111','1111111'],
  C:['0111111','1111111','1100011','1100000','1100000','1100000','1100011','1111111','0111111'],
  R:['1111110','1111111','1100011','1100011','1111110','1111100','1101110','1100111','1100011']
};
const symbols={
  Muskets:[
    '0000000000011',
    '0000000000111',
    '0000000001110',
    '0000000011100',
    '0000000111000',
    '0000101110000',
    '0000111100000',
    '0000111010000',
    '0001110100000',
    '0111100000000',
    '1111000000000',
    '1110000000000',
    '0110000000000'
  ],
  Pikes:[
    '0000001000000',
    '0000011100000',
    '0000011100000',
    '0000111110000',
    '0000111110000',
    '0001111111000',
    '0000111110000',
    '0000011100000',
    '0000001000000',
    '0000111110000',
    '0000001000000',
    '0000001000000',
    '0000001000000'
  ],
  Grenadiers:[
    '0000001000100',
    '0010011001000',
    '0001011011100',
    '0001111110000',
    '0000011100000',
    '0001111111000',
    '0011100111100',
    '0111011111110',
    '0111111111110',
    '0111111111110',
    '0011111111100',
    '0001111111000',
    '0000111110000'
  ]
};
function stamp(src,card){
  if(src.kind==='info')return engrave(src,card,{ink,navy,paper,metal});
  const {w,kind}=src,pixels=Buffer.from(src.pixels);
  assert.equal(kind,'icons');
  const first=card.battalion==='I';
  const field=first?navy:paper,paint=first?paper:navy;
  const dx=10,dy=53;
  function dot(x,y,rgb){
    const i=4*(x+w*y);
    assert(x>=0&&x<w&&y>=0&&i+3<pixels.length);
    // Never change the source alpha, including the antialiased oval edge.
    if(pixels[i+3]<244)return;
    for(let c=0;c<3;c++)pixels[i+c]=rgb[c];
  }
  function fill(x,y,width,height,colour){
    for(let j=y;j<y+height;j++)for(let i=x;i<x+width;i++)dot(i,j,colour);
  }
  function symbol(pattern,x,y,colour){
    for(const [j,row] of pattern.entries()){
      for(let i=0;i<row.length;i++)if(row[i]==='1')dot(x+i,y+j,colour);
    }
  }
  const width=46,height=17;
  function plaque(edge,colour){
    // Clipped corners and two ruled lines make the mark a small nameplate.
    for(let y=edge;y<height-edge;y++){
      const clip=edge+Math.max(0,4-Math.min(y,height-1-y));
      fill(dx+clip,dy+y,width-clip*2,1,colour);
    }
  }
  plaque(0,ink);plaque(1,metal);plaque(2,field);
  const origin=(x,y)=>[dx+x,dy+y];
  for(const x of first?[6]:[3,9])symbol(letters.I,...origin(x,4),paint);
  symbol(symbols[card.role],...origin(16,2),paint);
  symbol(letters[card.position[0]],...origin(34,4),paint);
  for(const x of [15,30])fill(...origin(x,5),1,7,first?metal:navy);
  return {...src,pixels};
}
module.exports={stamp,navy,paper,metal,ink};
