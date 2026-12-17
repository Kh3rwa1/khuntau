// Fixed 20 Hz simulation shared by local practice and the room Worker.
// Clients send controls only. Distances along the track are measured in laps.
export const events = ['football','cycle','moto'];
export const gates = [[.1,-1],[.21,1],[.32,0],[.46,-1],[.58,1],[.71,0],[.84,1],[.94,-1]];
export const colours = ['#ff673c','#23bdb4','#ffc83c','#84adff','#ed83b6','#b9ef6d'];
const clamp = (x,a,b)=>Math.min(b,Math.max(a,x));
export function startSports(mode,players){
  if (![...events,'cup'].includes(mode) || !players.length || players.length>6) return null;
  const racers=players.map(({id,name,village})=>({id,name,village,points:0}));
  if(racers.length===1) racers.push({id:-1,name:'Biru',bot:true,points:0});
  const s={mode,round:0,players:racers};
  begin(s); return s;
}
function kickoff(s){
  s.ball={x:0,y:0,vx:0,vy:0};
  s.players.forEach((p,i)=>{
    const count=Math.floor((s.players.length+1-i%2)/2);
    Object.assign(p,{x:(Math.floor(i/2)-(count-1)/2)*5,y:i%2?-5:5,vx:0,vy:0,cd:0});
  });
}
function begin(s){
  s.event=s.mode==='cup'?events[s.round]:s.mode;
  s.phase='ready';s.t=60;s.remaining=s.event==='football'?1200:900;
  s.score=[0,0];s.flash=0;s.finished=0;
  kickoff(s);
  s.players.forEach((p,i)=>Object.assign(p,{lane:(i%3)-1,dist:0,speed:0,boost:0,energy:1,place:0,gain:0}));
}
export function inputFor(s,id,raw){
  if(!s.players.some(p=>p.id===id && !p.bot))return;
  const axis=x=>Number.isFinite(x)?clamp(x,-1,1):0;
  return {x:axis(raw.x),y:axis(raw.y),fire:raw.fire===true};
}
function football(s,inputs){
  if(s.flash>0){s.flash--;return;}
  const b=s.ball;
  for(const [i,p] of s.players.entries()){
    const dir=i%2?1:-1;
    const u=p.bot?{x:b.x-p.x,y:b.y-dir*.35-p.y,fire:true}:inputs.get(p.id)||{};
    const norm=Math.max(1,Math.hypot(u.x||0,u.y||0)),speed=p.bot?5.1:6.6;
    p.vx+=((u.x||0)/norm*speed-p.vx)*.42;p.vy+=((u.y||0)/norm*speed-p.vy)*.42;
    p.x=clamp(p.x+p.vx*.05,-9.3,9.3);p.y=clamp(p.y+p.vy*.05,-14.25,14.25);
    p.cd=Math.max(0,p.cd-1);
    const dx=b.x-p.x,dy=b.y-p.y,d=Math.hypot(dx,dy);
    if(d<1.7 && u.fire && !p.cd){
      // Automatic goal aim with lateral adjustment from the stick.
      const ax=-b.x+(p.bot?Math.sin(s.remaining)*2.8:(u.x||0)*2.5),ay=dir*15.8-b.y;
      const k=(p.bot?13:18)/Math.hypot(ax,ay);
      b.vx=ax*k;b.vy=ay*k;p.cd=9;
    } else if(d<1.04 && d>.001 && !p.cd){
      b.x=p.x+dx/d*1.04;b.y=p.y+dy/d*1.04;
      const impulse=((p.vx-b.vx)*dx+(p.vy-b.vy)*dy)/d;
      if(impulse>0){b.vx+=1.15*impulse*dx/d;b.vy+=1.15*impulse*dy/d;}
    }
  }
  b.x+=b.vx*.05;b.y+=b.vy*.05;b.vx*=.976;b.vy*=.976;
  if(Math.abs(b.x)>9.7){b.x=Math.sign(b.x)*9.7;b.vx*=-.8;}
  if(Math.abs(b.y)>=15){
    if(Math.abs(b.x)<3.25){s.score[b.y<0?0:1]++;kickoff(s);s.flash=22;}
    else {b.y=Math.sign(b.y)*14.95;b.vy*=-.82;}
  }
}
function race(s,inputs){
  const finishers=[];
  for(const [i,p] of s.players.entries()){
    if(p.place)continue;
    const u=inputs.get(p.id)||{}, motor=s.event==='moto';
    const lane=p.bot?Math.sin(p.dist*17+i):p.lane+(u.x||0)*.16;
    p.lane=clamp(lane,-1,1);
    const push=p.bot?p.energy>.55:u.fire;
    if(push && p.energy>.015){p.energy-=.015;p.boost=2;}
    else if(!push)p.energy=Math.min(1,p.energy+.007);
    const top=(motor?.151:.113)*(p.bot?.91:1)*(p.boost>0?1.38:1);
    p.speed+=(top-p.speed)*(motor?.083:.064);
    if(p.boost>0)p.boost--;
    const old=p.dist;
    p.dist+=p.speed*.05;
    for(const [at,clear] of gates){
      const line=Math.floor(old)+at;
      if(old<line && p.dist>=line){
        if(Math.abs(p.lane-clear)<.48){p.energy=Math.min(1,p.energy+.24);p.boost=10;}
        else p.speed*=.47;
      }
    }
    if(p.dist>=2)finishers.push([p,(2-old)/(p.dist-old)]);
  }
  finishers.sort((a,b)=>a[1]-b[1]);
  for(const [p] of finishers){p.place=++s.finished;p.dist=2;if(s.finished===1)s.remaining=Math.min(s.remaining,121);}
}
function award(s){
  if(s.event!=='football'){
    for(const p of [...s.players].sort((a,b)=>b.dist-a.dist))if(!p.place)p.place=++s.finished;
  }
  s.players.forEach((p,i)=>{
    const margin=s.score[i%2]-s.score[1-i%2];
    p.gain=s.event==='football'?(margin>0?3:margin===0?1:0):Math.max(0,4-p.place);
    p.points+=p.gain;
  });
  s.phase=s.mode==='cup' && s.round<2?'break':'done';s.t=100;
}
export function sportsTick(s,inputs){
  if(s.phase==='done')return;
  if(s.phase==='ready'){if(--s.t<=0)s.phase='live';return;}
  if(s.phase==='break'){if(--s.t<=0){s.round++;begin(s);}return;}
  if(s.event==='football')football(s,inputs);else race(s,inputs);
  if(--s.remaining<=0 || s.score.some(n=>n>=3) || s.finished===s.players.length)award(s);
}
