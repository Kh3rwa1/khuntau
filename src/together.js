// Authoritative room activities. The only transferable inventory
// is grown or caught in this room. Never accept prices, quantities or rewards.
const sites={field:[28,12], shelter:[27,7], bench:[27,7], pond:[-19.44,-7.1], party:[27,7]};
const live=p=>p && !p.away && p.v>0;
const foot=p=>live(p) && p.v===1 && !p.ride && !p.driver;
const near=(p,[x,z],r=4)=>foot(p) && Math.hypot(p.x-x,p.z-z)<=r;
const outside=p=>live(p) && [1,3,4,5].includes(p.v);
const accepted=['rice','fish','flowers'];
const stock=p=>p.bag??={rice:0,fish:0,flowers:1};
const give=(p,key)=>{const b=stock(p);b[key]=Math.min(99,b[key]+1);};
export const validPhoto=s=>typeof s==='string' && s.length===31104 && /^[A-Za-z0-9+/]+$/.test(s);
export const validRoom=a=>Array.isArray(a)&&a.length===4&&a.every(n=>Number.isInteger(n)&&n>=0&&n<=2);

export function together(room){
  const find=id=>room.players.get(id),players=()=>[...room.players.values()].filter(live);
  const jobs={shelter:{n:0},bench:{n:0}};
  let garden={n:0},casts=[],celebrate=[],party=0,album=[],serial=0;
  const book=room.book,authors={};
  if(book){
    book.expire();
    album=book.photos();
    for(const {id,stage,author} of book.buildings()){
      jobs[id].n=stage;authors[id]=author;
    }
  }
  function expired(){
    album=[];
    for(const k of ['shelter','bench']){jobs[k]={n:0};delete authors[k];}
    emit();
  }
  function state(now){
    return {t:'work',now,garden,jobs,casts,celebrate,party,
      album:album.map(({id,by})=>({id,by})),
      people:players().filter(p=>p.work).map(p=>({id:p.id,v:p.v,home:p.home,visiting:p.visiting,
        seat:!!p.seat,driver:p.driver,ride:p.ride||0}))};
  }
  function emit(to,now=Date.now(),note){
    if(book?.expire(now))return expired();
    const view=state(now);
    for(const q of to?[to]:players())if(q.work){
      const result={...view,bag:stock(q),note};
      if(book){
        result.kept=true;
        result.album=album.map(i=>({id:i.id,caption:i.caption,mine:i.author===q.member}));
        result.jobs=Object.fromEntries(Object.entries(jobs).map(([k,j])=>[k,{n:j.n,last:authors[k]===q.member?q.id:0}]));
      }
      room.send(q,result);
    }
  }
  function unpair(p){
    p.driver=0;p.seat=false;
    for(const q of room.players.values())if(q.driver===p.id)q.driver=0;
  }
  function closeHouse(p){
    p.home=null;
    for(const q of room.players.values())if(q.visiting===p.id)q.visiting=0;
  }
  function remove(p,final=false){
    if(!p.work && !final)return;
    unpair(p);closeHouse(p);p.work=false;
    // Drawing the first indoor frame can silence a phone past QUIET_MS.
    // An existing guest on the same socket can resume inside. closeHouse
    // still revokes the visit while the guest is quiet, even on a re-open.
    if(final || !p.away || p.gone || p.v!==2)p.visiting=0;
    casts=casts.filter(c=>c.id!==p.id);
    celebrate=celebrate.filter(c=>c.id!==p.id);
    if(final){
      if(!book)album=album.filter(i=>i.by!==p.id);
      if(garden.by===p.id || garden.help===p.id)garden={n:0};
    }
    emit();
  }
  // Snapshots use the driver's real coordinates, even while a passenger
  // loads another village. A passenger never contributes a second vehicle.
  function passenger(p){
    const d=find(p.driver);
    return outside(d) && d.ride===2 && d.seat?d:null;
  }
  function moved(p,oldArea,oldRide){
    if(!p.work)return;
    if(!p.v)return remove(p);
    if(p.v===oldArea && p.ride===oldRide)return;
    if(p.seat && p.ride!==2 || p.driver && (p.ride || !outside(p)))unpair(p);
    if(p.visiting && oldArea===2 && p.v!==2)p.visiting=0;
    if(!foot(p)){
      casts=casts.filter(c=>c.id!==p.id);
      celebrate=celebrate.filter(c=>c.id!==p.id);
    }
    emit();
  }
  function handle(p,m,now=Date.now()){
    if(!live(p) || room.phase==='play' || room.games)return;
    // Permit a short burst of separate actions. Limit sustained broadcasts.
    p.workBudget=Math.min(5,(p.workBudget??5)+(now-(p.workAt??now))/160);
    p.workAt=now;
    if(p.workBudget<1)return;
    p.workBudget--;
    if(book?.expire(now))expired();
    if(m.k==='sync'){
      const first=!p.work;p.work=true;
      return emit(first?null:p,now);
    }
    if(!p.work || !Number.isSafeInteger(m.seq) || m.seq<1 || m.seq<=(p.workSeq||0))return;
    p.workSeq=m.seq;
    const deny=()=>emit(p,now,'retry');
    const q=find(m.to),other=live(q) && q.work && q!==p;
    switch(m.k){
      case 'share':
        if(!validRoom(m.home)||p.visiting)return deny();
        p.home=m.home.slice();break;
      case 'close':closeHouse(p);break;
      case 'visit':
        if(!other||!q.home||!foot(p))return deny();
        p.visiting=q.id;break;
      case 'exit':p.visiting=0;break;
      case 'seat':
        if(!outside(p)||p.ride!==2||p.driver)return deny();
        if(p.seat)unpair(p);else p.seat=true;
        break;
      case 'board':
        if(!other || !outside(p)||p.ride||p.driver||!q.seat||q.v!==p.v||q.ride!==2||
          Math.abs(q.speed)>15||Math.hypot(p.x-q.x,p.z-q.z)>4 ||
          players().some(r=>r.driver===q.id))return deny();
        p.driver=q.id;break;
      case 'off':unpair(p);break;
      case 'plant':
        if(!near(p,sites.field)||garden.n!==0)return deny();
        garden={n:1,by:p.id};break;
      case 'water':
        if(!near(p,sites.field)||garden.n!==1||garden.by===p.id)return deny();
        garden={...garden,n:2,help:p.id,ripe:now+10000};break;
      case 'reap':{
        if(!near(p,sites.field)||garden.n!==2||now<garden.ripe)return deny();
        const a=find(garden.by),b=find(garden.help);
        if(![a,b].includes(p)||!near(a,sites.field)||!near(b,sites.field))return deny();
        give(a,'rice');give(b,'rice');garden={n:0};break;
      }
      case 'gift':{
        const key=m.item;
        if(!other||!near(p,[q.x,q.z])||!foot(q)||!accepted.includes(key)||
          !stock(p)[key]||stock(q)[key]>=99)return deny();
        stock(p)[key]--;give(q,key);
        room.send(q,{t:'received',from:p.id,item:key});break;
      }
      case 'build':{
        const k=m.project;
        if(!['shelter','bench'].includes(k)||!near(p,sites[k]))return deny();
        const j=jobs[k];
        if(j.n>=3 || j.last===p.id || (book && authors[k]===p.member))return deny();
        if(book){
          book.build(k,j.n+1,p.member);
          authors[k]=p.member;
        }
        j.n++;j.last=p.id;break;
      }
      case 'cast':case 'pull':{
        if(!near(p,sites.pond))return deny();
        casts=casts.filter(c=>now<c.until&&near(find(c.id),sites.pond));
        if(m.k==='cast'){
          if(casts.some(c=>c.id===p.id))return deny();
          casts.push({id:p.id,bite:now+2000,until:now+20000});
        }else{
          if(casts.length<2 || !casts.some(c=>c.id===p.id) || casts.some(c=>c.bite>now))return deny();
          for(const c of casts)give(find(c.id),'fish');
          casts=[];
        }
        break;
      }
      case 'party':
        if(!near(p,sites.party)||now<party)return deny();
        celebrate=celebrate.filter(c=>now<c.until&&near(find(c.id),sites.party)&&c.id!==p.id);
        if(celebrate.length){party=now+9000;celebrate=[];}
        else celebrate.push({id:p.id,until:now+30000});
        break;
      case 'photo':
        // Fixed-size RGB565 only. No HTML, external URLs, or image decoders.
        if(!validPhoto(m.pixels)||now-(p.photoAt||0)<5000)return deny();
        p.photoAt=now;
        if(book){
          const id=book.add(p.member,p.name,m.pixels);
          album.unshift({id,author:p.member,caption:p.name,pixels:m.pixels});
        }else album.unshift({id:++serial,by:p.id,pixels:m.pixels});
        album.length=Math.min(8,album.length);
        break;
      case 'view':{
        const shot=album.find(i=>i.id===m.id);
        if(shot)room.send(p,{t:'picture',id:shot.id,pixels:shot.pixels});
        return;
      }
      case 'remove':{
        const owned=album.find(i=>i.id===m.id && (book?i.author===p.member:i.by===p.id));
        if(!owned)return deny();
        if(book)book.remove(owned.id,p.member);
        album=album.filter(i=>i!==owned);break;
      }
      default:return;
    }
    emit(null,now);
  }
  return {handle,moved,remove,passenger,state,expired};
}
