// One invitation per household. Slot numbers match the walkers in people.js.
// Everything here is fictional, personal progress, never a room transaction.
import { crops, daily } from './farm.js';

const favourites = [0,1,0,2,1,2,0,1];
const known = i => Number.isInteger(i) && i>=2 && i<2+favourites.length;
const crop = i => favourites[i-2];
const count = (n,max) => Number.isSafeInteger(n) ? Math.max(0,Math.min(max,n)) : 0;
const stamp = n => Number.isSafeInteger(n) ? n : undefined;
const today = (d,now) => daily({d,n:1},now);
const tier = points => Number(points>=1)+Number(points>=3)+Number(points>=6);
const stall = 'Supper stall';
const failure = 'Could not save. Try again.';

export function readSuppers(raw) {
  const guests={};
  for(let i=2;known(i);i++){
    const m=raw?.guests?.[i];
    if(!m) continue;
    const visits=count(m.visits,99), played=m.played===true;
    if(visits || played) guests[i]={played,visits,favourite:!!visits && m.favourite===true,
      mealDay:stamp(m.mealDay) ?? (raw.last===i?stamp(raw.served):undefined)};
  }
  const last=known(raw?.last) && guests[raw.last]?.visits ? raw.last : null;
  return {guest:known(raw?.guest)?raw.guest:null, guests, last,
    points:last?count(raw.points,6):0, served:stamp(raw?.served), sold:stamp(raw?.sold)};
}

export function villageSuppers(C,S,W,farm,{tr,say,hint,name,unlocked,eat}){
  let data=readSuppers(C.meta.suppers), actor, slot, staying=false, hello=0;
  const solo=()=>S.on && unlocked() && !C.shared?.() && !W.team?.guest && !W.visits?.active;
  function commit(next,k=-1,coins=0){
    const before=C.meta.suppers, f=farm.state();
    if(k>=0 && !f.stock[k])return false;
    if(k>=0)f.stock[k]--;
    C.meta.suppers=next;
    // The basket, coins, daily limits and memory must reach disk together.
    if(!farm.credit(coins)){
      if(k>=0)f.stock[k]++;
      if(before===undefined)delete C.meta.suppers;
      else C.meta.suppers=before;
      hint(failure,2600);
      return false;
    }
    data=next;
    return true;
  }
  function played(i){
    if(!solo() || !known(i) || data.guests[i]?.played)return false;
    const m={...data.guests[i],played:true};
    if(!commit({...data,guests:{...data.guests,[i]:m}}))return false;
    hint(tr(name(i))+' · '+tr(memory(i)),3200);
    return true;
  }
  function canInvite(i){
    return known(i) && solo() && !data.guest && !today(data.served).n &&
      (C.meta.bonds?.['walker'+i]?.hearts>0 || data.guests[i]?.played);
  }
  // A friend of a previous guest can also ask after a doorstep visit.
  // An old save only knows when the most recent guest ate. Never
  // invent a date for the others or offer an outing in a shared room.
  function previousMeal(i,now){
    const m=data.guests[i];
    if(solo() && data.guest!==i && m?.visits && m.mealDay!=null && !today(m.mealDay,now).n)
      return {day:m.mealDay, favourite:m.favourite, played:m.played};
  }
  function request(i,pal){
    if(!canInvite(i) || data.guests[i]?.visits)return;
    if(data.guests[i]?.played)return 'We earned a break. Supper at yours?';
    if(known(pal) && data.guests[pal]?.visits)return 'I heard about your cooking. Can I come tonight?';
  }
  function invite(i){
    if(!canInvite(i) || !commit({...data,guest:i}))return false;
    home();
    return true;
  }
  function home(){
    if(!solo() || !data.guest)return;
    if(!S.inside)farm.way(2);
    hint('Meet me by the plate at home.',3300);
  }
  function journal(main,add,way,refresh){
    if(!solo())return;
    const i=data.guest;
    if(!i){
      if(today(data.served).n)add(main,'small',tr('Invite someone else tomorrow.'));
      return;
    }
    const row=add(main,'section','');
    add(row,'h3',tr('Supper guest')+' · '+tr(name(i)));
    add(row,'p',tr('Meet me by the plate at home.'));
    const foot=add(row,'footer','');
    way(add(foot,'button',tr('Go home')),'supperHome');
    add(foot,'button',tr('Cancel invitation')).onclick=()=>{
      if(solo() && data.guest===i && commit({...data,guest:null}))refresh();
    };
  }
  function memory(i){
    const m=data.guests[i];
    if(data.guest===i)return 'Meet me by the plate at home.';
    if(m?.visits)return m.favourite?'You remembered my favourite!':'I still remember that pitha.';
    if(m?.played)return canInvite(i)?'One-two! Invite me for supper.':'We played a one-two.';
  }
  function card(i,row,foot,add,way){
    if(!known(i) || !solo())return;
    const line=memory(i), m=data.guests[i];
    if(line)add(row,'small',tr(line)+(m?.visits?' × '+m.visits:''));
    if(canInvite(i))way(add(foot,'button',tr('Invite for supper')),'supper',i);
  }

  // The same costume and face as the dancer, even after a change of crowd
  // budget. Keep a single guest, without moving an outdoor actor off a job.
  function stop(){
    if(actor){
      actor.wrap.visible=false;
      C.$('hint').classList.remove('at-supper');
    }
    staying=false;
  }
  function update(dt){
    if(!S.inside || !W.room?.visible || !solo() || (!data.guest && !staying)){
      if(staying || actor?.wrap.visible)stop();
      return;
    }
    if(!actor || (data.guest && slot!==data.guest)){
      if(!C.loaded?.man || !C.loaded.woman || !C.loaded.worker)return;
      actor?.wrap.removeFromParent();
      slot=data.guest;
      actor=C.makeNeighbour(slot+2,1.64,C.crowd[slot+2]?.face ?? slot);
      W.room.add(actor.wrap);
      actor.wrap.position.set(-.45,0,.2);
      actor.play('Idle');
      actor.mixer.update(.35); // settle the pose even when motion is reduced
    }
    const arriving=!actor.wrap.visible || !actor.greeted;
    if(arriving){
      C.$('hint').classList.add('at-supper');
      hello=1.55;actor.greeted=true;
    }
    actor.wrap.visible=true;
    const p=C.game.p.pos, q=actor.wrap.position;
    const yaw=Math.atan2(p.x-W.room.position.x-q.x,p.z-W.room.position.z-q.z);
    actor.wrap.rotation.y=C.reduceMotion || arriving ? yaw : C.turnTo(actor.wrap.rotation.y,yaw,3,dt);
    if(C.reduceMotion)return;
    actor.mixer.update(dt);
    hello=Math.max(0,hello-dt);
    actor.express?.(staying ? .82 : .52,S.dlg?.speaker===actor ? .26 : 0);
    if(hello>0 && !staying){
      const wave=Math.sin(Math.PI*hello/1.55);
      C.pose(actor,[['UpperArmR','z',1.17*wave],['LowerArmR','x',-(1.4+.3*Math.sin(hello*14))*wave],['Neck','x',.16*wave]]);
    }
  }
  function ready(){
    return S.inside && solo() && !!data.guest && !today(data.served).n;
  }
  function serve(){
    if(!ready())return;
    const i=data.guest,k=crop(i),dish=tr(crops[k].name), stock=farm.state().stock[k];
    function share(favourite){
      if(!ready() || data.guest!==i)return;
      const m=data.guests[i], visits=Math.min(99,(m?.visits||0)+1);
      const points=Math.min(6,data.points+(favourite?2:1));
      const served=today(data.served).d;
      const next={...data,points,last:i,guest:null,served,
        guests:{...data.guests,[i]:{...m,visits,favourite,mealDay:served}}};
      if(!commit(next,favourite?k:-1))return;
      staying=!!actor?.wrap.visible && slot===i;
      eat();
      farm.paintMarket();
      const thanks=tr(favourite?'You remembered my favourite!':'Thanks for sharing!');
      hint(thanks+' '+tr(stall)+' · '+points+'/6',3800);
    }
    const options=[{label:tr('Share pitha')+' · '+tr('Free'),choose:()=>share(false)}];
    if(stock)options.push({label:tr('Cook')+' · '+dish+' −1',choose:()=>share(true)});
    say([[tr(name(i)),tr('My favourite')+' · '+dish+'   ('+tr('Basket')+' × '+stock+')']],null,null,{options,direct:true});
    if(actor?.wrap.visible && slot===i)S.dlg.speaker=actor;
  }
  farm.extend({
    art(market,box){
      if(!market)return;
      // Striped hanging lunch tins, one per tier, under the market awning.
      for(let i=0;i<tier(data.points);i++){
        const x=.6+i*.29,y=1.76-.11*(i%2);
        box(x,(2.3+y)/2,-.33,.017,2.3-y,.017,0x674627);
        box(x,y,-.33,.22,.22,.22,[0x308579,0xbd3c40,0xeaa928][i]);
        box(x,y+.06,-.33,.23,.04,.23,0xffedbe);
      }
    },
    market({section,button,render}){
      const level=tier(data.points);
      if(!solo() || !level)return;
      const order=data, k=crop(data.last), price=crops[k].price+level*2;
      const sold=today(data.sold).n;
      const row=section(tr(stall)+' · '+data.points+'/6 · '+tr(crops[k].name)+' × 1');
      button(row,sold?'✓ '+tr('Done'):tr('Sell')+'  +'+price,()=>{
        if(!solo() || data!==order || today(data.sold).n)return;
        if(commit({...data,sold:today(data.sold).d},k,price))render();
      },'supperSell',!!sold || !farm.state().stock[k]);
    }
  });
  return {request,previousMeal,invite,home,played,journal,memory,card,ready,serve,update,stop,
    get guest(){return actor?.wrap.visible ? actor : null;}};
}
