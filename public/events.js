// A personal calendar, shared by the noticeboard, the market and the walkers.
// The visited-day rotation prevents a long spell of rain from crowding out a fair.
import { dayOf, ghostGuard } from './farm.js';
import { crops, CAPACITY } from './economy.js';
import { paintEvent, eventStall } from './event-art.js';

export const events = {
  wedding: {
    title:'Wedding feast', host:'gogo', name:'Gogo', crop:0, task:'dance', spot:'door',
    story:'The wedding party is coming from across the river. Shall we welcome them with a dance or a pot of rice?',
    work:'Join the dancers by the drums', finish:'Welcome the couple',
    news:'I’m visiting the houses to call everyone to the wedding.',
    ending:'The couple danced all the way to the last house. We had to carry their supper after them!',
    memory:'I still hear the wedding drums when I put the rice on.'
  },
  fair: {
    title:'Market fair', host:'bini', name:'Maino', crop:1, task:'scale', spot:'stall',
    story:'The stalls are three people deep. Rupi needs a hand at the scales and I need maize to roast.',
    work:'Pack three orders at the pork stall', finish:'Open the fair',
    news:'I’m going to the fair before the roasted maize sells out.',
    ending:'Rupi sold the last cob before I could put down the scales. Here’s your share of the takings!',
    memory:'The children still ask when you’ll help at the fair again.'
  },
  failure: {
    title:'Rice crop failure', host:'mala', name:'Dumni', crop:0, task:'paddy', spot:'field',
    story:'The lower fields have failed. Help us cut the standing paddy or bring rice to refill the village tray.',
    work:'Cut ripe paddy in the fields', finish:'Share the rescue harvest',
    news:'We’re saving what we can from the fields before dark.',
    ending:'We divided the good sheaves between the houses and put the rest on the market tray.',
    memory:'When the lower fields failed, you made sure we all had rice.'
  },
  project: {
    title:'Community work day', host:'bini', name:'Maino', crop:2, task:'kitchen', spot:'pump',
    story:'The whole village is building at the market. Can you feed the crew?',
    work:'Serve pitha in the Pitha kitchen', finish:'Join the work crew',
    news:'The builders need water. I’m going to fill a pot at the pump.',
    ending:'Bamboo, mud and a lot of hands. Look at the new grain store behind my stall!',
    memory:'Every time I open my stall, I see what we built together.'
  }
};
const kinds=Object.keys(events);
const bit=kind=>1<<kinds.indexOf(kind);
const bound=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max?n:0;
const ready=e=>e?.day>0 && Number.isSafeInteger(e.day) && typeof e.kind==='string' &&
  Object.hasOwn(events,e.kind) && bound(e.level,3)===e.level && bound(e.taken,3)===e.taken &&
  bound(e.bag,15)===e.bag && bound(e.memories,15)===e.memories;
const hearts=(meta,id)=>bound(meta.bonds?.[id]?.hearts,5);
function conditions(weather){
  if(weather && weather.active!==false){
    if(weather.rain>.2 || weather.snow)return 'wet';
    if(weather.temp>=34)return 'hot';
  }
  return 'mild';
}

// Nothing is charged for days away. Once chosen, even the weather at the
// start of the event is saved. Changing the sky or reloading cannot reroll it.
export function nextEvent(meta,stock,weather,now=Date.now()){
  const old=ready(meta.events)?meta.events:null, day=dayOf(old?.day,now);
  if(old && old.day>=day)return old.day===day ? old : {...old,day};
  const sky=conditions(weather);
  const bag=bound(old?.bag,15)%15;
  const available=k=>!(bag&bit(k)) && k!==old?.kind;
  const close=Object.values(meta.family||{}).some(s=>s?.stage==='done') ||
    ['gogo','mala','bini'].some(id=>hearts(meta,id)>=3);
  const order=[
    (sky!=='mild'||stock[0]<3) && 'failure',
    old?.kind==='failure' && 'project',
    stock[1]>=8 && 'fair', close && 'wedding',
    'fair','project','wedding','failure'
  ];
  const kind=order.find(k=>k && available(k)) || kinds.find(k=>!(bag&bit(k)));
  const level=bound(old?.level,3);
  const pull=kind==='failure'?3-level:kind==='fair'?3:kind==='wedding'?1:2;
  return {day,kind,sky,bag:bag|bit(kind),level,
    water:old?.water===true, taken:Math.min(stock[events[kind].crop],pull), memories:bound(old?.memories,15)};
}

const waterBonus=e=>e.water && (e.kind==='wedding'||e.kind==='fair') ? 2 : 0;
const pay=(e,method)=>5+(method==='give'?crops[events[e.kind].crop].price:0)+(e.helper?2:0)+waterBonus(e);

// Resolve one exchange. The caller publishes the new event, shelf, basket,
// coins and heart in a single save. The free route is always available.
export function settleEvent(meta,farm,method,now=Date.now(),build='bin'){
  const e=meta.events;
  if(!ready(e)||e.day!==dayOf(e.day,now)||e.done)return;
  const {crop,host}=events[e.kind];
  if(method==='work' ? !e.work : method!=='give'||!(farm.stock[crop]>0))return;
  const paid=pay(e,method);
  if(farm.coins+paid>1e9)return;
  const stock=farm.stock.slice(), tray=farm.market.stock.slice();
  if(method==='give')stock[crop]--;
  const added=e.kind==='failure'?Math.min(CAPACITY-tray[0],3):0;
  tray[0]+=added;
  const project=e.kind==='project';
  const stand=project && !e.water && (build==='water'||e.level===3);
  const level=Math.min(3,e.level+Number(project && !stand));
  const previous=meta.bonds?.[host], before=hearts(meta,host);
  const bond={...previous,hearts:Math.min(5,before+1)};
  return {coins:farm.coins+paid, stock, tray, bonds:{...meta.bonds,[host]:bond},
    event:{...e,done:method,paid,added,level,water:e.water||stand,built:project?(stand?'water':'bin'):undefined,memories:e.memories|bit(e.kind)}};
}

export function villageEvents(C,S,farm,{tr,guide,say,pop,hint,walker}){
  const {meta,game}=C;
  let ui, stand, nextCheck=0, following=false;
  const current=()=>ready(meta.events)?meta.events:null;
  const today=()=>{
    const e=current();
    return e && dayOf(e.day)===e.day ? e : null;
  };
  function commit(e,changes={}){
    const f=farm.state(), old={events:meta.events, farm:meta.farm, bonds:meta.bonds};
    const {coins,stock}=f, tray=f.market.stock;
    meta.events=e;
    meta.farm=f;
    if(changes.bonds)meta.bonds=changes.bonds;
    if(changes.stock)f.stock=changes.stock;
    if(changes.tray)f.market.stock=changes.tray;
    if(changes.coins!==undefined)f.coins=changes.coins;
    if(!C.saveMeta()){
      Object.assign(meta,old);
      Object.assign(f,{coins,stock});
      f.market.stock=tray;
      return false;
    }
    if(changes.tray)farm.paintMarket();
    C.backupProgress();
    return true;
  }
  // Never change a quote underneath an open farm panel. Returning players
  // see events automatically after meeting a host or reading the first notice.
  function start(){
    const old=current();
    if(farm.ui.open)return;
    const stock=farm.state().market.stock;
    const e=nextEvent(meta,stock,C.weather);
    if(e===old)return e;
    if(old && e.day<old.day)return commit(e) ? e : null;
    const tray=stock.slice();
    tray[events[e.kind].crop]-=e.taken;
    following=false;
    return commit(e,{tray})?e:null;
  }
  function update(away){
    const outside=!S.inside&&!away;
    const now=Date.now();
    if(outside && !game.menuOpen && !S.dlg && !S.dayCard && S.mode==='walk' &&
        (now>=nextCheck || now<nextCheck-3000)){
      nextCheck=now+2000;
      if(!C.weather?.checking && !today() && (current()||['gogo','mala','bini'].some(id=>hearts(meta,id)))){
        const e=start();
        if(e)hint(tr('Village events')+' · '+tr(events[e.kind].title),3700);
      }
    }
    const e=current();
    if(e && outside && game.p.pos.distanceToSquared(farm.sites[1])<16**2){
      stand??=eventStall(C,farm.sites[1]);
      stand.show(e);
    }else stand?.hide();
  }
  function deed(action){
    const e=today();
    if(!e||e.done||e.work||events[e.kind].task!==action)return;
    if(!commit({...e,work:true}))return hint('Could not save. Try again.',3000);
    if(following)farm.way(1);
    following=false;
    hint(tr(events[e.kind].title)+' · '+tr('Return to the produce market'),4200);
  }
  function line(id){
    const e=today();
    if(!e)return;
    const item=events[e.kind];
    if(!id)return !e.done && item.news;
    if(item.host===id)return e.done?item.memory:item.story;
    const past=kinds.find(k=>events[k].host===id && (e.memories&bit(k)));
    return past && events[past].memory;
  }
  function shift(daytime){
    const e=today();
    if(!e||e.done||e.helper)return;
    const spot=events[e.kind].spot;
    return spot==='field'&&!daytime ? 'stall' : spot;
  }
  function arrive(r,daytime){
    const e=today();
    if(!e||e.done||e.helper||!r.spot||shift(daytime)!==r.spot.kind||r.meet||r.load||r.visit)return;
    if(!Number.isInteger(r.i)||r.i<2||r.i>9||ui?.open||farm.ui.open)return;
    commit({...e,helper:r.i});
  }
  function close(){
    if(!ui?.open)return false;
    ui.close();
    if(S.mode==='event'){S.mode='walk';S.act=false;S.lock=.25;}
    return true;
  }
  function labels(){
    let button=C.$('villageEvents');
    if(!button){
      button=document.createElement('button');
      button.id='villageEvents';
      button.type='button';
      C.$('neighbourBook').after(button);
      button.onclick=()=>open(false);
    }
    const e=today();
    // The directory renders each button's title on a separate line.
    button.textContent=tr('Village events');
    button.title=e?tr(events[e.kind].title):tr('Help once before midnight.');
    button.hidden=!!S.inside;
  }
  farm.extend({ notice(main,button){
    const e=today();
    const label=tr('Village events')+(e?' · '+tr(events[e.kind].title):'');
    button(main,label+' →',()=>{ farm.close();open(true); },'marketEvent');
  } });
  function open(atMarket){
    if(!ui){
      ui=document.createElement('dialog');
      ui.id='eventNotice';
      ui.setAttribute('aria-labelledby','eventTitle');
      document.body.append(ui);
      ghostGuard(ui);
      ui.oncancel=evt=>{evt.preventDefault();close();};
      addEventListener('keydown',evt=>{
        if(!ui.open)return;
        evt.stopImmediatePropagation();
        if(evt.code==='Escape'){evt.preventDefault();close();}
      },true);
    }
    if(!today() && C.weather?.checking){
      if(atMarket)hint('Checking weather…',2400);
      else C.$('villageEvents').textContent=tr('Checking weather…');
      return;
    }
    const e=start();
    if(!e){
      if(atMarket)hint('Could not save. Try again.',3000);
      else C.$('villageEvents').textContent=tr('Could not save. Try again.');
      return;
    }
    if(atMarket)S.mode='event';
    const item=events[e.kind], f=farm.state();
    const go=to=>{
      close();
      if(game.menuOpen)C.closePause();
      following=to===item.task;
      if(following)guide(to);else farm.way(1);
    };
    const finish=method=>{
      if(today()?.day!==e.day){close();open(atMarket);return;}
      const choice=ui.querySelector('input:checked')?.value;
      const result=settleEvent(meta,f,method,Date.now(),choice);
      if(!result){status.textContent=tr('Check your basket and coin balance.');return;}
      if(!commit(result.event,result)){status.textContent=tr('Could not save. Try again.');return;}
      close();
      following=false;
      if(e.kind==='failure')C.sfx.clink(.65);else C.play('bells',{vol:.5});
      if(['wedding','fair'].includes(e.kind))C.crowdCheer(.4);
      say([[tr(item.name),tr(outcome(result.event))]],()=>pop('+'+result.event.paid+' '+tr('coins'),tr(item.title)));
    };
    ui.replaceChildren();
    const status=notice(ui,e,item,{atMarket,go,finish,close,f,tr,walker,meta});
    if(!ui.open)ui.showModal();
    ui.scrollTop=0;
  }
  return {labels,update,close,line,deed,shift,arrive,stop(){close();following=false;stand?.hide();}};
}

function outcome(e){
  if(e.built==='water')return 'The new water stand is open! With cool water for the guests, they’ll stay for a second round at the stalls.';
  return e.kind==='project' && e.level===3 ? 'The roof is tight and all three bins are dry. Even a failed harvest won’t empty them.' : events[e.kind].ending;
}

function notice(ui,e,item,{atMarket,go,finish,close,f,tr,walker,meta}){
  function add(parent,tag,text,cls){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text)node.textContent=text;
    parent.append(node);
    return node;
  }
  function button(parent,id,label,click){
    const b=add(parent,'button',label);
    b.id=id;
    b.onclick=click;
    return b;
  }
  ui.dataset.kind=e.kind;
  const top=add(ui,'header');
  add(top,'b',tr('Village events')+'  /  '+tr('Today'));
  button(top,'eventBack',tr('Back'),close);
  const banner=add(ui,'canvas');
  banner.width=720;banner.height=204;
  banner.setAttribute('aria-hidden','true');
  paintEvent(banner.getContext('2d'),e.kind);
  const body=add(ui,'section');
  add(body,'h2',tr(item.title)).id='eventTitle';
  const host=tr(item.name), crop=tr(crops[item.crop].name);
  const failure=e.kind==='failure', project=e.kind==='project';
  const weather=failure ?
    {wet:'The lower fields flooded.',hot:'The rice dried up in the heat.',mild:'Pests took the first crop.'} :
    {wet:'Under the market awning',hot:'In the shade of the stalls',mild:'At the produce market'};
  add(body,'b',host+' · '+tr(weather[e.sky]||weather.mild),'by');
  add(body,'p',tr(e.done?outcome(e):item.story));
  const panel=add(body,'div','','ledger');
  add(panel,'b',tr(failure?'Crop lost':'Set aside at the market')+' · '+crop+(e.taken?' −'+e.taken:' × 0'));
  if(failure||project)
    add(panel,'span',tr('Granary protection')+' · '+e.level+'/3');
  if(project && !e.done){
    if(atMarket && !e.water && e.level<3){
      const options=add(panel,'fieldset');
      add(options,'legend',tr('Choose what to build'));
      for(const [id,title] of [['bin','Grain bin'],['water','Water stand']]){
        const label=add(options,'label');
        const input=add(label,'input');
        input.type='radio';input.name='build';input.value=id;input.checked=id==='bin';
        add(label,'span',tr(title));
      }
    }
    if(e.level<3)add(panel,'span',tr('Grain bin · Protect one more rice supply.'));
    if(!e.water)add(panel,'span',tr('Water stand · Earn 2 more coins at weddings and fairs.'));
    if(e.level===3 && e.water)add(panel,'span',tr('Help maintain the roof and keep all three bins safe.'));
  }
  if(waterBonus(e))add(panel,'span',tr('Water stand')+' +2 '+tr('coins'));
  if(failure && e.done)add(panel,'span',tr('Rice returned to the market')+' +'+e.added);
  if(e.helper)add(panel,'span',walker(e.helper)+' · '+tr('Neighbour helped')+' +2 '+tr('coins'));
  const actions=add(body,'footer');
  const status=add(body,'output');
  status.setAttribute('aria-live','polite');
  const prize=method=>'+'+pay(e,method)+' '+tr('coins');
  if(e.done){
    add(actions,'strong','✓ '+tr('Completed')+' · +'+e.paid+' '+tr('coins'));
    add(actions,'small',tr('Come back tomorrow for another event.'));
  }else{
    add(actions,'small',tr('Help once before midnight.')+' '+host+' · '+hearts(meta,item.host)+'/5 ♥');
    if(!atMarket){
      button(actions,'eventVisit',tr('Visit the produce market')+' →',()=>go('market'));
      add(actions,'small',tr('Bring one from your basket')+' · '+crop+'  /  '+prize('give'));
    }else if(!e.work){
      const give=button(actions,'eventGive',tr('Give')+' 1 '+crop+' · '+prize('give'),()=>finish('give'));
      give.disabled=f.stock[item.crop]<1;
      add(actions,'small',tr('Basket')+' · '+crop+' × '+f.stock[item.crop]);
    }
    if(e.work){
      if(atMarket)button(actions,'eventFinish',tr(item.finish)+' · '+prize('work'),()=>finish('work'));
      else add(actions,'strong','✓ '+tr('Work complete'));
    }else{
      button(actions,'eventTask',tr(item.work)+' →',()=>go(item.task));
      add(actions,'small',tr('Work instead of giving a crop')+' · '+prize('work'));
    }
  }
  return status;
}
