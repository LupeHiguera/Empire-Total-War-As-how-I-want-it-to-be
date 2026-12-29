'use strict';
// A folded broadcloth band on the outside of the existing neckline.
// Trace the upper row of trim on the two 1024 px costume pieces. The dark
// neck stock sits above it. The second shoulder has a loop below the fold.
const edge=[[17,78],[35,73],[55,68],[61,65],[74,52],[80,50],[93,45],[125,37],[145,32],[177,25.4],[192,22.5],[204,20],[225,18]];
const skirt=[[17,79],[34,80],[43,82],[53,89],[63,95],[67,95],[76,86],[96,71],[113,61],[127,52],[139,47],[152,45],[170,45],[192,44],[215,44],[225,43]];
function cut(nodes,u){
  const j=nodes.findIndex(([x])=>x>=u);
  if(j<1)return nodes[0][1];
  const [x,a]=nodes[j-1],[y,b]=nodes[j];
  return a+(b-a)*(u-x)/(y-x);
}
function collar(x,y){
  if(x>465||y<15||y>99)return null;
  const second=x>=240,u=x-(second?240:0);
  if(u<17||u>225)return null;
  const offset=second?Math.min(2,Math.max(0,(80-u)/10)):0;
  const top=cut(edge,u)+offset;
  const hem=cut(skirt,u)+offset;
  const d=y-top,k=hem-y;
  if(d<-.6||k< -3.5)return null;
  return {u,d,k};
}
function fold({u,d,k},r,g,b){
  const yarn=((((u*87+d*173+k*71)>>>0)&255)/127.5-1)*.034;
  const fleck=.027*Math.sin(u*1.48+d*.23)+.018*Math.cos(k*1.23-u*.87)+yarn;
  const dye=.85+.06*Math.cos(u*.14)+.032*Math.cos(k*.4+u*.05)+fleck;
  const ridge=1-.34*Math.exp(-Math.max(0,d)*.5)+.095*Math.exp(-((d-3)**2)/2.3);
  const seam=k<.8 ? .53 : k<1.7 ? 1.08 : k<2.8&&Math.round(u)%3===1 ? .82 : 1;
  const tone=dye*ridge*seam;
  const w=Math.max(0,Math.min(1,d+.6,k+.8));
  const shade=k<0?Math.min(1,.5-k*.14):.75;
  return [r,g,b].map((v,i)=>v*shade*(1-w)+[204,157,68][i]*tone*w);
}
module.exports={collar,fold};
