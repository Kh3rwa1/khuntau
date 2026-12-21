// Door order follows houses in index.html and the two plans in routes.js.
// The names and keys stay the same when the home village is scattered anew.
import { ghostGuard } from './farm.js';
import { roomArt, thresholds } from './rooms.js';

export const homes = {
  1: [
    ['Marigold house','home'], ['Drum workshop','drum'], ['Pitha kitchen','kitchen'],
    ['Red clay workshop','pots'], ['Paddy store','rice'], ['Indigo loom','loom'],
    ['Market house','home'], ['Sal tree house','home']
  ],
  3: [
    ['River pottery','pots'], ['Boatman’s house','home'], ['Net workshop','net'],
    ['Riverside kitchen','kitchen'], ['Reed house','home']
  ],
  4: [
    ['Hill loom','loom'], ['Tamak workshop','drum'], ['Weaver’s house','home'],
    ['Seed house','rice'], ['Terracotta workshop','pots'], ['Hill kitchen','kitchen'],
    ['Sunset house','home'], ['Shawl workshop','loom'], ['Summit house','home'],
    ['West granary','rice'], ['Hillside pottery','pots']
  ]
};
const activities = {
  home: ['FOLD','Change the quilt','I stitch these quilts from old saris. Try folding a different one over the bed.','I kept the quilt you picked out.'],
  drum: ['BEAT','Try the drums','Listen for the deep note of the big drum. Try the smaller one next.','I heard your rhythm all the way to the square!'],
  pots: ['PAINT','Paint a clay pot','The clay is still damp. Pick a colour for the band around the pot.','See that pot on the wheel? I kept your painted band.'],
  loom: ['WEAVE','Weave a stripe','There is a little yarn left on each spool. Weave a colour into my cloth.','Your stripe is still there on the loom.'],
  net: ['MEND','Mend the net','The river caught a corner of my net. Can you tie a new thread across it?','Your knots held through the morning catch!'],
  rice: ['SORT','Sort the grain','We keep grain for planting in separate bowls. Can you sort it for me?','I saved your seed bowls for planting.'],
  kitchen: ['SERVE','Plate the pitha','The pitha are cool enough to touch now. Set out some plates for our guests.','The plates you chose are still on the table.'],
  market: ['TRADE','Produce shop','Bring your harvest to the counter. The prices change with the weather and what we have in stock.'],
  scale: ['WEIGH','Pork shop','Try the balance on the counter. When the pans line up, the order is ready.']
};

export function initVisits(C,S,W,{ tr, say, hint, toast, fade, snapCam, drumSound, villager }) {
  const { THREE:T, game, market, meta, $ } = C;
  const center = new T.Vector3(0,-80,0), scales=market.scale.position.clone().setY(0);
  const inside = (x,z) => new T.Vector3(x,center.y,z);
  const bench = inside(-1.75,-1.18), host = inside(.91,-1.06), exit = inside(3.05,1.15);
  const villages = new Map(), guide = $('interiorGuide');
  let active, outside, art, goal, directory, leaving = false, generation = 0, used = false;
  // 0 is unseen, 1 is visited. 2–4 store the last colour or pattern used.
  function score(id) {
    const n=meta.visits?.[id];
    return Number.isInteger(n) && n>=1 && n<=4 ? n : 0;
  }
  function record(id,n) {
    const old = meta.visits;
    meta.visits = { ...old, [id]:n };
    if (!C.saveMeta()) { meta.visits=old; toast('Could not save. Try again.',2200); return false; }
    C.backupProgress();
    return true;
  }
  function places() {
    const {area,offset,houses}=W.routes;
    if (villages.has(area)) return villages.get(area);
    const list = [];
    function add(name,type,x,y,z,rot,shop=false) {
      const index = list.length;
      list.push({id:area+'-'+index, area, name, type, pos:new T.Vector3(x,y,z+offset), rot, shop, seed:area*11+index+(type==='loom'?4:0)});
    }
    homes[area].forEach(([name,type],i)=>{
      const h=houses[i+Number(area===1)], d=h.d/2+.88;
      const [x,z]=h.door || [h.x+Math.sin(h.rot)*d,h.z+Math.cos(h.rot)*d];
      add(name,type,x,h.y||0,z,h.rot);
    });
    if(area===1){
      for(const [type,lx,lb] of [['market',6.85,4.52],['scale',-4.12,3.05]]){
        const [x,z]=market.B(lx,lb);
        add(activities[type][1],type,x,0,z,market.rot,true);
      }
    }else add(area===3?'Clay pot shop':'Cloth shop',area===3?'pots':'loom',2.87,0,-1.8,0,true);
    thresholds(C,list);
    villages.set(area,list);
    return list;
  }
  function entrance(p) {
    if (S.inside || S.jy>0 || S.dayCard || W.rides.current || W.games.active || W.routes.onRoad()) return;
    for (const place of places()) {
      const d=p.distanceTo(place.pos);
      if(d>1.28) continue;
      if(place.shop && place.area===1 && (W.farm.action(p) || p.distanceToSquared(scales)<2.4**2))continue;
      return {d,place,label:'ENTER',text:place.name,go:()=>enter(place)};
    }
  }
  function transition(fn) {
    const token=++generation;
    C.sfx.door();
    fade(()=>{
      if (token!==generation || !S.on)return;
      fn();
      game.p.vel.set(0,0,0); S.act=false;
      C.player().wrap.position.copy(game.p.pos);
      snapCam();
    });
  }
  function enter(place) {
    if (active || S.inside || place.area!==W.routes.area || W.rides.current) return;
    outside = game.p.pos.clone();
    transition(()=>{
      art ??= roomArt(C,W.room,center,villager);
      const prior=score(place.id);
      art.show(place,Math.max(prior-1,0));
      active=place; goal=null; used=false;
      S.inside=true; S.camYaw=0;
      game.p.pos.copy(inside(.32,1.26)); game.p.yaw=-2.2;
      if(!prior)record(place.id,1);
      hint('Work on the left, talk to your host or leave by the door on the right.',4100);
    });
  }
  function leave() {
    if (!active || leaving)return;
    leaving=true;
    transition(()=>{
      art.hide();
      S.inside=false;
      game.p.pos.copy(outside);
      game.p.yaw=active.rot; S.camYaw=active.rot+Math.PI;
      active=null; leaving=false;
    });
  }
  function craft() {
    const {type,id}=active, before=score(id);
    const pattern=before>=4?1:Math.max(1,before);
    if(!record(id,pattern+1))return;
    art.show(active,pattern);
    if (type === 'kitchen' && active.area === 1) W.errands?.friends.event('kitchen');
    game.p.yaw=Math.atan2(bench.x-game.p.pos.x,bench.z-game.p.pos.z);
    S.lock=type==='drum'?.34:.7;
    if(type==='drum')drumSound(pattern===2?'U':'T');
    else {
      C.player().play('PickUp',{once:true,fade:.1,ts:1.6});
      C.sfx.thud(.3); C.buzz(16);
    }
  }
  function action() {
    const p=game.p.pos, {id,type,name,shop}=active;
    if(p.distanceTo(exit)<1.06)return {label:'GO OUT',text:'Go outside',go:leave};
    if(p.distanceTo(host)<1.39)return {label:'TALK',text:name,go(){
      game.p.yaw=Math.atan2(host.x-p.x,host.z-p.z);
      const [, , greeting, memory]=activities[type];
      const line=score(id)>1 && memory ? memory : greeting;
      say([[tr(name),tr(line)]]);
      if (S.dlg) S.dlg.host=host;
    }};
    if(p.distanceTo(bench)>1.66)return;
    const [label,text]=activities[type];
    const counter=shop && active.area!==1 && W.routes.counterAction();
    const task=counter || (type==='market'?W.farm.action(W.farm.sites[1]):type==='scale'?W.errands?.weigh():{label,text,go:craft});
    if(task)return {...task,go(){ used=true; task.go(); }};
  }
  // Keep clear of the work surface, storage jars, stove and the host.
  function collide(p) {
    p.set(C.clamp(p.x,-3.09,3.09),center.y,C.clamp(p.z,-2.4,2.45));
    if(p.x<-.29 && p.z<-.29) {
      if(p.x>p.z)p.x=-.29;
      else p.z=-.29;
    }
    p.z=Math.max(-1.82,p.z);
    const dx=p.x-host.x, dz=p.z-host.z, distance=Math.hypot(dx,dz);
    if (distance<.57){
      if(distance===0)p.z=host.z+.57;
      else {p.x=host.x+.57*dx/distance;p.z=host.z+.57*dz/distance;}
    }
  }
  function target() {
    if(active)return {pos:used?exit:bench,text:tr(active.name)};
    if(goal?.area!==W.routes.area)goal=null;
    if(S.inside || W.games.active || W.routes.onRoad())return;
    // Passing a door changes the action prompt only. Keep the story or
    // delivery marker unless the player chose a door in the directory.
    if(goal)return {pos:W.routes.doorGuide(goal.pos),text:tr(goal.name),atDoor:goal===S.near?.place};
  }
  function close() {
    if(!directory?.open)return false;
    directory.close();return true;
  }
  function showDirectory() {
    if(!directory){
      directory=document.createElement('dialog');
      directory.id='visitList';
      directory.setAttribute('aria-labelledby','visitTitle');
      document.body.append(directory);
      ghostGuard(directory);
      addEventListener('keydown',e=>{
        if(!directory.open)return;
        e.stopImmediatePropagation();
        if(e.code==='Escape'){ e.preventDefault(); close(); }
      },true);
    }
    directory.innerHTML='<header><strong id="visitTitle"></strong><button type="button">×</button></header><p></p><section></section>';
    const el=s=>directory.querySelector(s);
    el('strong').textContent=guide.textContent;
    el('header button').setAttribute('aria-label',tr('Close'));
    el('header button').onclick=close;
    el('p').textContent=tr('Choose a door and follow the arrow to its woven mat.');
    for(const place of places()){
      const b=document.createElement('button'), line=document.createElement('small');
      b.dataset.place=place.id;
      b.textContent=(score(place.id)?'✓ ':'')+tr(place.name);
      b.classList.toggle('on',goal===place);
      line.textContent=tr(place.shop && place.area!==1?'Collect or deliver':activities[place.type][place.shop?0:1]);
      b.append(line);
      b.onclick=()=>{goal=goal===place?null:place;close();C.closePause();};
      el('section').append(b);
    }
    directory.showModal(); directory.scrollTop=0;
  }
  guide.onclick=showDirectory;
  $('dirBox').addEventListener('click',e=>{
    if(e.target!==guide && e.target.closest('#farmGuide button,#travelBar button'))goal=null;
  });
  function labels() {
    guide.hidden=!W.routes.canTravel() || W.games.active;
    if(guide.hidden)return;
    const list=places();
    guide.textContent=tr('Explore interiors')+' · '+list.filter(p=>score(p.id)).length+'/'+list.length;
  }
  function stop(){
    close(); generation++; leaving=false; art?.hide();
    goal=null; active=null;
  }
  function guideKitchen() {
    if (W.routes.area === 1) goal = places().find(p => p.type === 'kitchen');
  }
  return {center,places,entrance,action,collide,labels,target,close,stop,guideKitchen,update:dt=>art.update(dt,game.p.pos),get active(){return active;}};
}
