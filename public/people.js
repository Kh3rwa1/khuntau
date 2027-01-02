// Cast indices follow the persistent dancer slots. A smaller crowd leaves
// the other friendships intact, ready for the next change of quality.
import { daily } from './farm.js';

const cast = [
  ['Salge','stall','Which seeds would you plant first?'],
  ['Supai','watch','I can guess which way the bull will turn. Want to see how?'],
  ['Salkhan','pump','I race the sun to the pump. The sun usually wins.'],
  ['Hisi','watch','I count the steps between the post and the edge of the ring.'],
  ['Rimil','pump','I like the sound the pot makes when it’s almost full.'],
  ['Surai','stall','I can spot a ripe pumpkin from the far end of the market.'],
  ['Marsal','watch','I come for the drums. I stay to watch the footwork.'],
  ['Salho','stall','I always stop to see what the farmers brought in.']
];
const places = {
  watch:'Watching the ring', pump:'At the pump', stall:'Produce market',
  field:'In the paddy', door:'At home', talk:'Talking together',
  sit:'Taking a rest', eave:'Sheltering from rain', visit:'Visiting a friend',
  rice:'Carrying rice', water:'Carrying water'
};
const stories = {
  water:['I saw you give that dog water!', 'I heard about the thirsty dog you helped.','pump'],
  pet:['I saw that dog lean into your hand!', 'I hear the dogs know you now.','pump'],
  grain:['I saw the chickens run to you for grain!', 'Someone told me you fed the chickens.','stall'],
  scale:['I saw you balance those scales three times!', 'Word is you have a steady hand at the scales.','stall'],
  paddy:['I saw you cutting rice. Those stalks were heavy!', 'I heard you helped with the rice harvest.','field'],
  dance:['I saw you join the dancers. You kept up!', 'I heard about your steps at the drums.','watch']
};
const plans = {
  watch:['Meet by the ring','See the bull’s ears turn? That’s the moment to watch.','We watched the bull turn.'],
  pump:['Meet at the pump','Listen. Each pot makes a different note. Try tapping out a beat!','We made a tune with the water pots.'],
  stall:['Meet at the market','Look at this tiny seed. Imagine carrying the pumpkin home!','We picked out pumpkin seeds together.']
};
const outings = ['watch','pump','stall'];
const placeBit = kind => 1 << outings.indexOf(kind);
// The return trip is the guest's choice. They know what you did together
// and try a new place before repeating a favourite.
const returnTrips = {
  watch:['You fed me. Can I show you a trick by the ring?',
    'Watch the dust by his feet. It rises just before he runs!',
    'We spotted the dust before he ran.'],
  pump:['My turn to treat you. Come hear my tune at the pump?',
    'Two quick taps and a long one. That’s the tune I made on my way home.',
    'I still tap out our tune.'],
  stall:['Thanks for supper! Can I show you something at the market?',
    'See the tiny green shoots? I saved seeds from supper for my garden.',
    'Those little shoots grew after our supper.']
};
const invitations = {
  watch:'Watch the bull with me?',
  pump:'Make a tune at the pump?',
  stall:'Pick seeds together?'
};
const answers = {
  join:'You said you’d come along. I kept a place for you.',
  later:'Busy last time? We can go another day.',
  walk:'I liked walking with you. Shall we go again?'
};
const remarks = {
  clothes:'I spotted your new colours across the square!',
  house:'Your house looks different. Come help me decorate mine sometime!',
  days:'You kept coming back for the festival. We noticed!',
  peace:'You went back to make peace. That took courage.',
  song:'Your grandmother’s song still goes round my head.'
};
// Store only bounded, local identifiers. Never save dialogue or live actors.
function notice(meta,b) {
  const clothes=(typeof meta.look==='string'?meta.look.slice(0,16):'')+'-'+(meta.shirt|0);
  const house=Array.isArray(meta.house?.active)?meta.house.active.slice(0,4).join('/').slice(0,64):'';
  const days=Math.min(5,Math.max(0,meta.days|0));
  const peace=Object.values(meta.family||{}).some(f=>f?.repaired);
  const song=meta.family?.gogo?.stage==='done';
  const changed=(b.clothes!==undefined?b.clothes!==clothes:clothes!=='-0');
  if (peace && !b.peace) return ['peace',true];
  if (song && !b.song) return ['song',true];
  if (days>=3 && days>(b.days||0)) return ['days',days];
  if (house && house!==b.house) return ['house',house];
  if (changed) return ['clothes',clothes];
}
const known = (table,k) => typeof k==='string' && Object.hasOwn(table,k);
const valid = i => Number.isInteger(i) && i>=2 && i<cast.length+2;
const key = i => 'walker'+i;
const activity = r => r.visit ? 'visit' : r.load || r.spot?.kind;
const name = i => valid(i)?cast[i-2][0]:'Neighbour';

export function villagePeople(C,{ suppers, dancers, write, tr, hint, pop, rank, meter, recollections }) {
  // Only the most recent of each kind is kept in the existing save.
  // Older saves held just an activity string under the same key.
  function read(i) {
    const b=C.meta.bonds?.[key(i)], last=typeof b==='string'?b:b?.last;
    return {
      hearts:Number.isInteger(b?.hearts)?Math.min(5,Math.max(0,b.hearts)):0,
      day:Number.isSafeInteger(b?.day)?b.day:undefined,
      last:known(recollections,last)?last:undefined,
      saw:known(stories,b?.saw)?b.saw:undefined,
      heard:known(stories,b?.heard)?b.heard:undefined,
      pal:valid(b?.pal) && b.pal!==i?b.pal:undefined,
      met:known(plans,b?.met)?b.met:undefined,
      answer:known(answers,b?.answer)?b.answer:undefined,
      asked:Number.isSafeInteger(b?.asked)?b.asked:undefined,
      kept:Number.isInteger(b?.kept)?Math.max(0,Math.min(5,b.kept)):0,
      clothes:typeof b?.clothes==='string'?b.clothes.slice(0,32):undefined,
      house:typeof b?.house==='string'?b.house.slice(0,64):undefined,
      days:Number.isInteger(b?.days)?Math.min(5,Math.max(0,b.days)):0,
      peace:b?.peace===true, song:b?.song===true,
      outing:Number.isSafeInteger(b?.outing)?b.outing:undefined,
      places:Number.isInteger(b?.places) && b.places>=0 && b.places<8 ? b.places :
        known(plans,b?.met)?placeBit(b.met):0,
      returned:Number.isSafeInteger(b?.returned)?b.returned:undefined,
      trip:known(returnTrips,b?.trip)?b.trip:undefined
    };
  }
  function save(i,b) {
    const raw=C.meta.bonds?.[key(i)];
    return JSON.stringify(raw)===JSON.stringify(b) || write(key(i),b);
  }
  function remember(i,what) {
    if(!valid(i))return null;
    const b=read(i);
    if(known(recollections,what) && b.last!==what)save(i,{...b,last:what});
    return b.last ? recollections[b.last] : null;
  }
  const walkers = () => dancers().map(c=>c.rtRec).filter(r=>r && valid(r.i));
  function witness(action) {
    if(!known(stories,action))return;
    for(const r of walkers()){
      const p=C.game.p.pos;
      if(!r.c.rt || !r.shown || Math.hypot(p.x-r.x,p.z-r.z)>7)continue;
      const b=read(r.i);
      if(b.saw===action)continue;
      if(save(r.i,{...b,saw:action,heard:undefined}))r.interest=stories[action][2];
    }
  }
  // Only pass on first-hand news after both people stayed for the visit.
  // No background saves. A player's next conversation records the news.
  function exchange(a,b) {
    for(const [r,other] of [[a,b],[b,a]]){
      r.pal=other.i;
      const news=read(other.i).saw, own=read(r.i);
      if(news && news!==own.saw && news!==own.heard){
        r.news=news;
        r.interest=stories[news][2];
      }
    }
  }
  function available(r) {
    return valid(r.i) && r.c.rt && !r.meet && !r.follow && !r.visit && !r.want &&
      !r.talk && !r.load && !r.wetMode && !(r.rx>0) && (r.st==='go'||r.st==='do') &&
      !['field','pump','sit'].includes(r.spot?.kind);
  }
  function returnPlan(i,b,now){
    const m=suppers?.previousMeal?.(i,now);
    if(!m || (b.returned!=null && m.day<=b.returned) || daily({d:b.outing,n:1},now).n ||
       daily({d:b.asked,n:1},now).n)return;
    const preferred=cast[i-2][1];
    const choices=[m.played?'watch':m.favourite?'stall':preferred,preferred,...outings];
    const kind=choices.find(k=>!(b.places & placeBit(k))) ||
      choices.find(k=>k!==b.met) || preferred;
    return {kind,mealDay:m.day,line:returnTrips[kind][0]};
  }
  // Poll only when a walker has a free slot, never on every frame.
  function freeTrip(r,now=Date.now()){
    if(!valid(r.i) || r.meet || r.follow || r.visit || r.load || r.talk ||
       r.want || r.rx>0 || r.wetMode || r.news || r.waterRun)return;
    const b=read(r.i);
    if(b.hearts)return returnPlan(r.i,b,now);
  }
  function propose(r,now=Date.now()) {
    if (!available(r) || r.offer) return;
    const b=read(r.i);
    if (!b.hearts || r.news || daily({d:b.asked,n:1},now).n ||
        daily({d:b.outing,n:1},now).n) return;
    const trip=returnPlan(r.i,b,now);
    if(trip && !r.waterRun){
      r.offer={...trip,left:18};
      return trip.line;
    }
    const supper=suppers?.request(r.i,r.pal);
    if(supper){
      r.offer={kind:'supper',line:supper,left:18};
      return supper;
    }
    const kind=cast[r.i-2][1];
    r.offer={kind,left:18};
    return invitations[kind];
  }
  function accompany(r) {
    if (!available(r) || read(r.i).hearts<3) return false;
    for (const other of walkers()) other.follow=null;
    r.follow={replan:0};
    r.offer=null;
    r.gr=0;
    return true;
  }
  function respond(r,offer,answer,now=Date.now()) {
    if (!offer || r.offer!==offer || !known(answers,answer) || !available(r)) return false;
    if(offer.mealDay!=null && freeTrip(r,now)?.mealDay!==offer.mealDay)return false;
    const b=read(r.i);
    if (answer==='walk' && b.hearts<3) return false;
    if (offer.kind==='supper' && answer==='join') {
      if(!suppers?.invite(r.i))return false;
      r.offer=null;
      return true;
    }
    const day=daily({d:b.asked,n:1},now);
    if (day.n || !save(r.i,{...b,answer,asked:day.d})) return false;
    r.offer=null;
    if(answer==='walk') return accompany(r);
    if(answer==='join') invite(r,offer);
    return true;
  }
  function greet(r) {
    const b=read(r.i);
    if(r.meet?.waiting)return r.meet.line || 'Over here! I saved you a place.';
    if(r.news)return stories[r.news][1];
    if(r.follow)return 'I’m right here.';
    const meal=suppers?.memory(r.i);
    if(meal)return meal;
    if(b.kept>=2)return 'Same place as always? I know the way by heart.';
    if(b.hearts>=5)return 'Johar! I was hoping you’d come by.';
    if(b.hearts>=3)return 'Johar, my friend!';
    return b.last && recollections[b.last];
  }
  function conversation(r,now=Date.now()) {
    if(!valid(r.i))return {who:'Neighbour',finish(){}};
    const i=r.i, b=read(i), what=activity(r), meeting=r.meet?.waiting?r.meet:null;
    const news=r.news, pal=r.pal, first=!b.hearts;
    const detail=notice(C.meta,b), offer=available(r)?r.offer:null;
    const remembered=b.answer && daily({d:b.asked,n:1},now).d>b.asked &&
      !(b.outing>=b.asked) ? answers[b.answer] : null;
    const remark=detail && remarks[detail[0]];
    const returning=meeting?.mealDay!=null;
    const line=meeting ? (returning?returnTrips:plans)[meeting.kind][1] : news && !offer ? stories[news][1] :
      first ? cast[i-2][2] : offer ? offer.line || invitations[offer.kind] : remark || remembered ||
      (b.trip && what===b.trip ? returnTrips[b.trip][2] : null) ||
      (b.kept>=2 ? 'Same place as always? I know the way by heart.' : null) ||
      (b.met && what===b.met ? plans[b.met][2] :
      b.saw && (!b.last || what===stories[b.saw][2] || b.last===what) ? stories[b.saw][0] :
      b.heard ? stories[b.heard][1] : greet(r));
    function finish() {
      const old=read(i);
      const visit=daily({d:old.day,n:old.hearts?1:0},now);
      const outing=daily({d:old.outing,n:old.met?1:0},now);
      const hearts=Math.min(5,old.hearts+Number(!visit.n)+Number(!!meeting && !outing.n));
      const next={...old,hearts,day:visit.d};
      if(known(recollections,what))next.last=what;
      if(news)next.heard=news;
      if(valid(pal))next.pal=pal;
      if(detail && line===remark) next[detail[0]]=detail[1];
      if(meeting){
        if(meeting!==r.meet)return false;
        next.met=meeting.kind;next.outing=outing.d;
        next.places=old.places|placeBit(meeting.kind);
        if(returning){
          if(suppers?.previousMeal?.(i,now)?.day!==meeting.mealDay)return false;
          next.returned=meeting.mealDay;next.trip=meeting.kind;
        }
        if(!outing.n)next.kept=Math.min(5,old.kept+1);
      }
      if(!save(i,next))return false;
      if(news===r.news)r.news=null;
      if(meeting && meeting===r.meet){r.meet=null;r.tm=Math.min(r.tm,4);}
      if(hearts>old.hearts)pop(meter(hearts),tr(name(i))+' · '+tr(rank(hearts)));
      if(first)hint(tr('Neighbours')+' → '+tr('Around the village'),3500);
    }
    return {who:name(i),line,finish,meeting:!!meeting,offer,
      canWalk:b.hearts>=3,personal:line===remark || line===remembered};
  }
  function cards(main,add,way,showHearts,refresh) {
    suppers?.journal(main,add,way,refresh);
    const list=walkers();
    if(!list.length)add(main,'p',tr('Opening the village…'));
    for(const r of list){
      const i=r.i,b=read(i),row=add(main,'section','');
      row.dataset.walker=i;
      showHearts(add(row,'h3',tr(name(i))),b.hearts);
      const free=r.c.rt && r.c.wrap.visible && r.st!=='toLine';
      const status=!free?'At the drums':r.meet?.waiting?'Waiting for you':
        r.st==='go' && !r.load && !r.visit?'On the way':places[activity(r)] || 'Taking a rest';
      add(row,'small',tr(rank(b.hearts))+' · '+tr(status));
      const pal=r.pal || b.pal;
      if(valid(pal))add(row,'p',tr('Last visit')+' · '+tr(name(pal)));
      if(b.answer && !(b.outing>=b.asked))add(row,'p',tr(answers[b.answer]));
      if(b.kept>=2)add(row,'p',tr('Same place as always? I know the way by heart.'));
      if(b.trip)add(row,'p',tr(returnTrips[b.trip][2]));
      for(const kind of outings)if((b.places & placeBit(kind)) && kind!==b.trip)
        add(row,'p',tr(plans[kind][2]));
      if(b.saw || b.heard || b.last)add(row,'p',tr(b.saw?stories[b.saw][0]:b.heard?stories[b.heard][1]:recollections[b.last]));
      const foot=add(row,'footer','');
      if(r.follow) {
        add(foot,'button',tr('End walk')).onclick=()=>{r.follow=null; refresh();};
        continue;
      }
      if(!r.meet)suppers?.card(i,row,foot,add,way);
      if(free)way(add(foot,'button',tr('Find')), 'walker',r);
      if(free && b.hearts>=3 && available(r)) way(add(foot,'button',tr('Walk with me')),'walk',r);
      if(r.meet){
        if(r.meet.mealDay!=null)
          row.insertBefore(add(row,'p',tr(returnTrips[r.meet.kind][0])+' · '+tr(plans[r.meet.kind][0])),foot);
        add(foot,'button',tr('Cancel meeting')).onclick=()=>{
          if(r.meet.waiting)r.tm=Math.min(r.tm,4);
          r.meet=null;
          refresh();
        };
      } else if(free && b.hearts) {
        const trip=returnPlan(i,b,Date.now());
        if(trip)row.insertBefore(add(row,'p',tr(trip.line)),foot);
        way(add(foot,'button',tr(plans[trip?.kind || cast[i-2][1]][0])), 'meet',r);
      }
    }
  }
  function invite(r,offer) {
    if(r.meet || r.follow)return;
    const b=read(r.i);
    if(!b.hearts)return;
    r.offer=null;
    const trip=offer || returnPlan(r.i,b,Date.now());
    r.meet={kind:trip?.kind || cast[r.i-2][1],mealDay:trip?.mealDay,
      waiting:false,patience:b.hearts>=3 || b.kept>=2?75:45};
    if(r.st==='do' && !r.visit && !r.load && !r.wetMode && !r.talk && !r.want){
      if(r.spot?.kind===r.meet.kind){
        r.meet.waiting=true;
        r.tm=r.meet.patience;
      } else if(r.spot?.kind!=='field' && r.spot?.kind!=='pump')r.tm=Math.min(r.tm,3);
    }
    hint(r.wetMode?'I’ll come after the rain.':r.load || r.visit?'I’ll finish here and meet you.':plans[r.meet.kind][0],3000);
  }
  return { remember, witness, exchange, propose, respond, accompany, greet, conversation, cards, invite, freeTrip,
    name:r=>name(r.i), pal:i=>read(i).pal, favourite:r=>cast[r.i-2]?.[1],
    stop(){for(const r of walkers()){r.follow=r.offer=null;r.meet=null;r.news=null;r.interest=null;}} };
}
