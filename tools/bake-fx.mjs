// Offline artwork for Sohrai. Rust Lab writes straight alpha, linear values,
// and a transparent border on each tile keeps neighbouring art out of the mip.
import {filteredPng, smooth, fbm} from './rustlab/texture.mjs';
import {TILE} from '../public/effects.js';
const size=64;
const path=new URL('../public/art/village-fx.png',import.meta.url);
filteredPng(path,size*4,size*4,(_,__,i,j)=>{
  const id=(i>>6)+4*(j>>6), x=(i%size+.5)/32-1, y=(j%size+.5)/32-1;
  const r=Math.hypot(x,y), a=Math.atan2(y,x), soft=d=>smooth(.04,-.04,d);
  const noise=fbm(x*.39,y*.39+id*.06,4,5,19);
  let alpha=0, light=1, shine=0;
  if(id<=TILE.dust+3 || id===TILE.steam){
    const f=id===TILE.steam ? .55:id/3;
    const curl=fbm(x*.45+.12*noise,y*.45+.19*f,5,4,17);
    alpha=smooth(.93,.08,r+.45*(.5-noise))*(.26+1.1*curl);
    light=.54+.63*noise-.14*y;
  }else if(id===TILE.soil){
    alpha=soft(r-.6-.1*Math.cos(5*a)-.08*Math.sin(3*a));
    light=.68+.17*Math.sin(a*3)-.26*y;
  }else if(id===TILE.drop){
    const edge=Math.hypot(x*(1.4-.46*y),y-.05);
    alpha=soft(edge-.74)*(.5+.49*smooth(.35,.72,edge));
    light=.74+.26*y; shine=smooth(.24,.06,Math.hypot(x+.22,y+.28));
  }else if(id===TILE.fibre){
    alpha=soft(Math.abs(y)-.87)*soft(Math.abs(x-.16*Math.sin(y*4))-.34*(1-y*y));
    light=.87+.13*Math.cos(x*13);
  }else if(id===TILE.firefly || id===TILE.glow){
    const point=id===TILE.firefly;
    alpha=(point ? .62:.92)*Math.exp(-(point?5:4)*r*r)+(point ? .94:.36)*Math.exp(-(point?74:18)*r*r);
    shine=point?smooth(.16,0,r):0;
  }else if(id===TILE.leaf){
    const u=x+.17*(1-y*y);
    alpha=soft(Math.abs(u)-.56*(1-(y/.88)**2));
    light=(u>0 ? .83:.59)+.11*Math.cos((y+.47*Math.abs(u))*24)+.25*soft(Math.abs(u)-.05);
  }else if(id===TILE.petal){
    alpha=soft(Math.hypot(x*(1.56+.65*y),y)-.74+.04*Math.cos(a*8));
    light=.79-.22*y+.09*Math.cos(7*x+y*2);
  }else if(id===TILE.flame){
    const u=x+.12*Math.sin(5*y), width=.38*(.95+y)*smooth(.89,.42,y);
    alpha=soft(Math.abs(u)-width)*smooth(-.89,-.45,y)*smooth(.88,.64,y);
    shine=smooth(.31,.02,Math.hypot(u,(y-.42)*.56));
  }else if(id===TILE.crown){
    const h=.42-.8*(Math.pow(.5+.5*Math.cos(20*x),3)*.7+noise*.66);
    alpha=smooth(h-.08,h+.02,y)*smooth(.8,.32,y)*smooth(.91,.64,Math.abs(x));
    light=.72+.28*noise;shine=smooth(h+.14,h,y);
  }else if(id===TILE.glint){
    alpha=Math.exp(-52*r*r)+.74*Math.exp(-25*Math.abs(x*y)-3.5*r);
  }else if(id===TILE.streak)alpha=Math.exp(-8*x*x)*smooth(.94,.55,Math.abs(y));
  return [light,shine,0,alpha*smooth(.97,.84,Math.max(Math.abs(x),Math.abs(y)))];
});
