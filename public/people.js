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
const known = (table,k) => typeof k==='string' && Object.hasOwn(table,k);
const valid = i => Number.isInteger(i) && i>=2 && i<cast.length+2;
const key = i => 'walker'+i;
const activity = r => r.visit ? 'visit' : r.load || r.spot?.kind;
const name = i => valid(i)?cast[i-2][0]:'Neighbour';

export function villagePeople(C,{ dancers, write, tr, hint, pop, rank, meter, recollections }) {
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
      outing:Number.isSafeInteger(b?.outing)?b.outing:undefined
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
  function greet(r) {
    const b=read(r.i);
    if(r.meet?.waiting)return 'Over here! I saved you a place.';
    if(r.news)return stories[r.news][1];
    if(b.hearts>=5)return 'Johar! I was hoping you’d come by.';
    if(b.hearts>=3)return 'Johar, my friend!';
    return b.last && recollections[b.last];
  }
  function conversation(r,now=Date.now()) {
    if(!valid(r.i))return {who:'Neighbour',finish(){}};
    const i=r.i, b=read(i), what=activity(r), meeting=r.meet?.waiting?r.meet:null;
    const news=r.news, pal=r.pal, first=!b.hearts;
    const line=meeting ? plans[meeting.kind][1] : news ? stories[news][1] :
      first ? cast[i-2][2] : b.met && what===b.met ? plans[b.met][2] :
      b.saw && (!b.last || what===stories[b.saw][2] || b.last===what) ? stories[b.saw][0] :
      b.heard ? stories[b.heard][1] : greet(r);
    function finish() {
      const old=read(i);
      const visit=daily({d:old.day,n:old.hearts?1:0},now);
      const outing=daily({d:old.outing,n:old.met?1:0},now);
      const hearts=Math.min(5,old.hearts+Number(!visit.n)+Number(!!meeting && !outing.n));
      const next={...old,hearts,day:visit.d};
      if(known(recollections,what))next.last=what;
      if(news)next.heard=news;
      if(valid(pal))next.pal=pal;
      if(meeting){next.met=meeting.kind;next.outing=outing.d;}
      if(!save(i,next))return;
      if(news===r.news)r.news=null;
      if(meeting && meeting===r.meet){r.meet=null;r.tm=Math.min(r.tm,4);}
      if(hearts>old.hearts)pop(meter(hearts),tr(name(i))+' · '+tr(rank(hearts)));
      if(first)hint(tr('Neighbours')+' → '+tr('Around the village'),3500);
    }
    return {who:name(i),line,finish,meeting:!!meeting};
  }
  function cards(main,add,way,showHearts,refresh) {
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
      if(b.met)add(row,'p',tr(plans[b.met][2]));
      if(b.saw || b.heard || b.last)add(row,'p',tr(b.saw?stories[b.saw][0]:b.heard?stories[b.heard][1]:recollections[b.last]));
      const foot=add(row,'footer','');
      if(free)way(add(foot,'button',tr('Find')), 'walker',r);
      if(r.meet){
        add(foot,'button',tr('Cancel meeting')).onclick=()=>{
          if(r.meet.waiting)r.tm=Math.min(r.tm,4);
          r.meet=null;
          refresh();
        };
      } else if(free && b.hearts) {
        way(add(foot,'button',tr(plans[cast[i-2][1]][0])), 'meet',r);
      }
    }
  }
  function invite(r) {
    if(r.meet)return;
    const b=read(r.i);
    if(!b.hearts)return;
    r.meet={kind:cast[r.i-2][1],waiting:false,patience:b.hearts>=3?75:45};
    if(r.st==='do' && !r.visit && !r.load && !r.wetMode && !r.talk && !r.want){
      if(r.spot?.kind===r.meet.kind){
        r.meet.waiting=true;
        r.tm=r.meet.patience;
      } else if(r.spot?.kind!=='field' && r.spot?.kind!=='pump')r.tm=Math.min(r.tm,3);
    }
    hint(r.wetMode?'I’ll come after the rain.':r.load || r.visit?'I’ll finish here and meet you.':plans[r.meet.kind][0],3000);
  }
  return { remember, witness, exchange, greet, conversation, cards, invite,
    name:r=>name(r.i), pal:i=>read(i).pal, favourite:r=>cast[r.i-2]?.[1],
    stop(){for(const r of walkers()){r.meet=null;r.news=null;r.interest=null;}} };
}
