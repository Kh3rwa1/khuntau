import {startSports,sportsTick,gates,colours,events} from './sports.js';
const names={football:'Football',cycle:'Bicycle race',moto:'Motorcycle race',cup:'Village Cup'};
export function villageGames($,net,send,name,village,leave,track=()=>{},tr=s=>s){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const root=document.createElement('section');
  root.id='sports'; root.hidden=true;
  root.innerHTML=`<style>
  #sports {position:fixed;inset:0;z-index:5000;background:radial-gradient(ellipse,#ffe7b8,#fff8e4);color:#4a1f0c;font:600 15px var(--font-ui);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding: max(9px,env(safe-area-inset-top)) 12px max(10px,env(safe-area-inset-bottom));touch-action:none;pointer-events:auto;text-align:center}
  #sports[hidden], #sports [hidden]{display:none!important}
  #sports button {font:700 16px var(--font-ui);color:inherit;background:#fff1d0;border:1px solid rgba(190, 92, 24, .38);border-radius:16px;padding:12px 16px;cursor:pointer;touch-action:none}
  #sports button:active {transform:scale(.96)}
  #sports .gold {background:#ffd267;color:#2a160e;box-shadow:0 4px #b66c32}
  #sports header,#sportPads {display:flex;width:min(100%,440px);align-items:center;justify-content:space-between;gap:8px}
  #sports header {color:#a63608;letter-spacing:1px}
  #sports article {width:min(100%,350px);padding:12px;overflow:auto;touch-action:pan-y}
  #sports h2 {font:400 32px var(--font-display);margin:8px auto}
  #sports article button {display:block;width:100%;margin:11px 0}
  #sports canvas {min-height:0;width:100%;flex:1;object-fit:contain}
  #sportStick,#sportFire {width:90px;height:90px;border-radius:50%!important;display:grid;place-items:center;padding:0!important}
  #sportStick {font-size:25px!important;background:radial-gradient(circle,#ffe7b8 38%,#fff8e4 40%)!important}
  #sportHelp {max-width:190px;font-size:13px}
  #sportList div {padding:9px;border-bottom:1px solid rgba(190, 92, 24, .31);display:flex;justify-content:space-between;gap:6px;text-align:left}
  #sportList b {white-space:nowrap;color:#a63608}
  @media(max-height:510px) and (orientation:landscape){#sportPads {position:absolute;bottom:12px;width:96%} #sportHelp{position:absolute;bottom:102px;width:110px} #sports header{width:97%}}
  </style>
  <header><span id="sportTitle">Village Cup</span><button id="sportExit">Back</button></header>
  <article id="sportMenu"><h2>Village Cup</h2><p id="sportIntro"></p>
  <button class="gold" id="sport-cup">Play all three events</button>
  <button id="sport-football">Football</button><button id="sport-cycle">Bicycle race</button><button id="sport-moto">Motorcycle race</button>
  <small>Football · 3 points for a win, 1 for a draw<br>Racing · 3 / 2 / 1 for the top three<br>Highest total wins the cup</small></article>
  <strong id="sportScore"></strong>
  <canvas width="720" height="1020" id="sportField" hidden></canvas>
  <div id="sportPads" hidden><button aria-label="Drag to move" id="sportStick">✥</button><span id="sportHelp"></span><button class="gold" id="sportFire">Shoot</button></div>
  <article hidden id="sportResults"><h2 id="sportWinner"></h2><div id="sportList"></div><p id="sportNext"></p><button class="gold" id="sportAgain">Play again</button></article>`;
  document.body.append(root);
  const ctx=$('sportField').getContext('2d'),keys=new Set(),stick=$('sportStick'),fire=$('sportFire');
  let online,s,last,sent,drag,pressed,x=0,y=0;
  const host=()=>net.host===net.id;
  function reset(){keys.clear();drag=pressed=null;x=y=0;}
  function close(){root.hidden=true;s=null;reset();}
  function open(room){
    online=room;root.hidden=false;s=null;reset();track('cup.open');
    $('sportTitle').textContent=room?'FRIENDS ROOM':'SOLO';
    $('sportExit').textContent='Back';$('sportScore').textContent='';
    $('sportMenu').hidden=false;
    $('sportResults').hidden=$('sportPads').hidden=$('sportField').hidden=true;
    $('sportIntro').textContent=room?'Start an event for everyone in the lobby.':'Practise against Biru or host a cup from a friends room.';
  }
  $('gamesBtn').onclick=()=>open(false);
  $('hostGamesBtn').onclick=()=>open(true);
  function start(mode){
    track('cup.'+(mode==='cup'?'all':mode));
    if(online){send({t:'games',mode});return;}
    s=startSports(mode,[{id:0,name:name(),village:village()}]);last=performance.now();reset();
  }
  for(const mode of [...events,'cup'])$('sport-'+mode).onclick=()=>start(mode);
  $('sportAgain').onclick=()=>start(s.mode);
  $('sportExit').onclick=()=>{
    if(!online||!s)close();
    else if(host())send({t:'endGames'});
    else leave();
  };
  function receive(state){
    if(root.hidden||!online)open(true);
    s=state;sent??=0;
  }
  function key(e){
    if(root.hidden)return;
    e.stopImmediatePropagation();
    if(!s||s.phase==='done')return;
    e.preventDefault();
    if(e.type==='keydown')keys.add(e.code);else keys.delete(e.code);
  }
  addEventListener('keydown',key,true);addEventListener('keyup',key,true);addEventListener('blur',reset);
  function move(e){
    if(drag!==e.pointerId)return;
    const r=stick.getBoundingClientRect();
    x=Math.max(-1,Math.min(1,(e.clientX-r.left-r.width/2)/32));
    y=Math.max(-1,Math.min(1,(e.clientY-r.top-r.height/2)/32));
  }
  stick.onpointerdown=e=>{drag=e.pointerId;stick.setPointerCapture(drag);move(e);};
  stick.onpointermove=move;
  stick.onlostpointercapture=e=>{if(e.pointerId===drag){drag=null;x=y=0;}};
  fire.onpointerdown=e=>{pressed=e.pointerId;fire.setPointerCapture(pressed);};
  fire.onlostpointercapture=()=>{pressed=null;};
  const held=(a,b)=>Number(keys.has(a)||keys.has(b));
  function frame(){
    if(root.hidden)return false;
    if(!s)return true;
    const now=performance.now(),id=online?net.id:0;
    const u={x:Math.sign(Math.abs(x)>.18?x:held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')),
      y:Math.sign(Math.abs(y)>(s.event==='football'?.18:.56)?y:held('KeyS','ArrowDown')-held('KeyW','ArrowUp')),fire:pressed!=null||keys.has('Space')};
    if(online){
      if(now-sent>=75){send({t:'controls',...u});sent=now;}
    }else{
      last=Math.max(last,now-250);
      const inputs=new Map([[id,u]]);
      while(now-last>=50){sportsTick(s,inputs);last+=50;}
    }
    const i=s.players.findIndex(p=>p.id===id),me=s.players[i],foot=s.event==='football';
    const results=s.phase==='break'||s.phase==='done';
    $('sportMenu').hidden=true;$('sportResults').hidden=!results;$('sportField').hidden=results;$('sportPads').hidden=results||!me;
    const set=(key,v)=>{const el=$('sport'+key);if(el.textContent!==v)el.textContent=v;};
    set('Title',(s.mode==='cup'?(s.round+1)+'/3 · ':'')+names[s.event]);
    set('Exit',online?(host()?'End for all':'Leave room'):'Back');
    const stats=foot?'Orange  '+s.score.join(' – ')+'  Teal':me?(me.place?'Finished #'+me.place:'Lap '+(1+Math.floor(me.dist))+'/2  ·  #'+(1+s.players.filter(p=>p.dist>me.dist).length)):'Two laps';
    set('Score',(me?'':'Watching · ')+stats+'   ·   '+Math.ceil(s.remaining/20)+'s');
    if(results){
      const final=s.phase==='done',list=$('sportList'),ranked=[...s.players].sort((a,b)=>b.points-a.points);
      const winners=ranked.filter(p=>p.points===ranked[0].points);
      set('Winner',!final?'Cup standings':winners.length>1?'Draw':winners[0].name+' wins!');
      const stamp=id+JSON.stringify(ranked);
      if(list.dataset.stamp!==stamp){
        list.dataset.stamp=stamp;list.replaceChildren();
        for(const p of ranked){
          const row=document.createElement('div'),pts=document.createElement('b');
          row.textContent=(p.place?'#'+p.place+' ':'')+p.name+(p.id===id?' (you)':'')+(p.village?' · '+p.village:'');
          pts.textContent='+'+p.gain+'   /   '+p.points+' pts';row.append(pts);list.append(row);
        }
      }
      set('Next',final?(online?'Returning to the lobby shortly':''):names[events[s.round+1]]+' in '+Math.ceil(s.t/20)+'s');
      $('sportAgain').hidden=online||!final;
    }else{
      set('Fire',foot?'Shoot':'Boost');
      set('Help',(foot?(i%2?'Teal · Attack ↓':'Orange · Attack ↑')+' · Drag to move. Hold shoot near the ball.':'← Lane → · ↓ Brake · Gold strips · Boost '+Math.round((me?.energy||0)*100)+'%')+(matchMedia('(pointer:fine)').matches?' · WASD + Space':''));
      
      draw(ctx,s,i,reduced.matches,tr);
    }
    return true;
  }
  return {frame,close,receive};
}

function draw(c,s,me,reduced,tr){
  const cream='#fff2cf',dark='#16392d',gold='#ffdc62',foot=s.event==='football';
  c.setTransform(2,0,0,2,360,510);c.clearRect(-180,-255,360,510);
  function box(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h);}
  function oval(x,y,w,h,col){c.fillStyle=col;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();}
  function label(str,x,y,size,col=cream){
    c.font='bold '+size+'px "Noto Sans Ol Chiki", system-ui';c.textAlign='center';c.fillStyle=col;c.fillText(str,x,y,140);
  }
  const angle=d=>d*2*Math.PI;
  function at(d,lane){
    const t=angle(d);
    c.translate(Math.sin(t)*(122+lane*28),-Math.cos(t)*(194+lane*28));
    c.rotate(Math.atan2(194*Math.sin(t),122*Math.cos(t)));
  }
  if(foot){
    box(-158,-246,316,492,'#346b48');
    for(let j=0;j<10;j++)box(-150,-225+j*45,300,45,j%2?'#509457':'#579f60');
    c.strokeStyle='#fff6ccbb';c.lineWidth=2;c.strokeRect(-150,-225,300,450);
    box(-150,-1,300,2,c.strokeStyle);
    c.beginPath();c.arc(0,0,43,0,Math.PI*2);c.stroke();
    for(const side of [-1,1]){
      c.strokeRect(-87,side*225,174,-side*62);
      box(-49,225*side,98,19*side,colours[side<0?1:0]);
      for(let x=-48;x<=48;x+=8)box(x,225*side,1,19*side,cream);
      for(let j=0;j<36;j++){
        oval(side*168,j*13-229,6,6,colours[(j*7+(j%5))%6]);
        oval(side*168,j*13-231,4,4,'#502f24');
      }
    }
  }else{
    oval(0,0,170,242,cream);oval(0,0,167,239,'#bf7548');
    for(const r of [108,136]){
      c.strokeStyle='#fbd696';c.setLineDash([6,7]);c.beginPath();c.ellipse(0,0,r,r+72,0,0,Math.PI*2);c.stroke();c.setLineDash([]);
    }
    oval(0,0,79,151,cream);oval(0,0,76,148,'#4a8b52');
    for(let j=0;j<14;j++)box(-5,j*6-236,10,6,j%2?dark:cream);
    for(const [d,lane] of gates)for(let l=-1;l<=1;l++){
      c.save();at(d,l);
      if(lane===l){box(-7,-12,14,24,gold);label('›',0,6,22,dark);}
      else {oval(0,0,8,13,'#764128');oval(-2,-3,3,7,'#985234');}
      c.restore();
    }
    label(tr('SOHRAI'),0,-12,18);label('↻',0,30,35,gold);
    if(me>=0){box(-50,54,100,7,dark);box(-50,54,100*s.players[me].energy,7,gold);}
  }
  const order=s.players.map((_,i)=>i).filter(i=>i!==me);
  if(me>=0)order.push(me);
  for(const i of order){
    const p=s.players[i],col=colours[foot?i%2:i];
    c.save();
    if(foot)c.translate(p.x*15,p.y*15);else at(p.dist,p.lane);
    oval(2,4,13,10,'#122c2766');
    if(i===me)oval(0,0,15,15,cream);
    // The ground marker stays at the simulation point as the rider bucks
    // over a rut or the footballer stumbles after shoulder contact.
    if(!reduced && p.jolt){
      const u=1-Math.abs(p.jolt)/(foot?8:9), side=Math.sign(p.jolt);
      const hop=4*u*(1-u);
      for(let j=-1;j<=1;j++)oval(j*(9+9*u),8+5*u,3*(1-u),2*(1-u),'#ffebb1');
      c.translate(side*3*hop,-(foot?6:10)*hop);
      c.rotate(side*.62*Math.sin(2*Math.PI*u)*(1-u));
    }
    if(!foot){
      if(!reduced) {
        if(p.slide){
          for(let j=0;j<3;j++)oval(-18-j*6,Math.sign(p.lateral)*(j*3-2),3-j*.6,2,'#ffd499aa');
        }
        c.rotate(-(p.lateral||0)*(p.slide?2.5:1.25));
      }
      const w=s.event==='moto'?7:4;
      for(const x of [-16,6])box(x,-w/2,10,w,dark);
      box(-11,-3,22,6,col);box(7,-10,3,20,dark);
    }
    oval(0,0,12,10,dark);oval(0,-1,11,9,col);oval(0,-3,6,6,'#4d2e23');
    if(foot){if(i%2)c.rotate(Math.PI);label('▴',0,-17,16,i===me?gold:cream);}
    c.restore();
  }
  if(foot){
    const {x,y,vx,vy}=s.ball;
    if(!reduced && Math.hypot(vx,vy)>10){
      for(let i=3;i>0;i--)oval(15*x-vx*i*.42,15*y-vy*i*.42,6-i,6-i,'#fff7d577');
    }
    oval(15*x+2,15*y+3,7,7,dark);oval(15*x,15*y,7,7,'white');oval(15*x,15*y,3,3,dark);
  }
  if(s.phase==='ready'||s.flash){
    box(-62,-27,124,54,dark);label(s.flash?tr('GOAL!'):String(Math.ceil(s.t/20)),0,11,30,gold);
  }
}
