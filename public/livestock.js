// Hens and eggs, the day's orders, and the long buys for the farm. Fetched after the village is up (story.js `later()`).
// Coins are the farm's own (farm.js); everything here is saved beside it in khuntau-meta as `live`, in the same write.
//
// Time is kind and cannot be milked. Hens lay while you are away, up to what the nest holds; nothing dies, spoils or is
// taken away. An unfed hen still lays (feed only makes her faster). A clock set forward fills one nest at most; a clock set
// back pauses the laying for as long as it was set back (two days at most), so the same hours are never laid twice.
// Daily things (fresh water, the three orders, sheaves into the basket) belong to the latest day this phone has seen.
import {crops,tools,trade,dayOf,daily,ghostGuard} from './farm.js';

// ---- every number in one place ----
export const TUNE={
  EGG_MIN:20,                       // minutes for one hen to lay one egg, unfed
  FED_X:2,                          // a fed flock lays this many times faster
  FEED_MIN:[30,60],                 // one paddy / one maize from your basket keeps the flock fed this long
  FEED_CAP_MIN:[120,240,480,720],   // how much feed the trough holds, by shelter level
  NEST:[3,6,10,14],                 // eggs the nest holds, by shelter level: the most that being away (or a clock jump) can give
  HENS:[1,3,5,8],                   // hens the shelter has room for, by level
  SHELTER:[0,45,160,420],           // price of each shelter level
  SHELTER_ORDERS:[0,0,4,12],        // orders you must have filled before a level can be built
  SHELTER_NAME:['Basket nest','Thatch shelter','Hen house','Hen house and run'],
  HEN:[0,20,35,50,70,90,115,140],   // price of hen number n (the first is yours for nothing)
  GIFT_EGGS:2,                      // eggs already in the nest when you first meet your hen
  EGG:8,                            // market price of an egg
  WATER_EGGS:1,                     // fresh water, once a day: this many eggs at once (if the nest has room)
  ORDERS_DAY:3,                     // orders a day
  ORDER_X:1.5, ORDER_TIP:4,         // an order pays this many times the market price, plus this
  STANDING:[0,4,12,24],             // orders filled to reach each standing; bigger orders come with it
  STANDING_NAME:['New hand','Grower','Supplier','Village provider'],
  CART:240, CART_ORDERS:6, CART_X:2,// the handcart: deliveries to the River and Hill villages pay this many times
  AWAY_MAX_H:48                     // the longest stretch of time ever counted at once
};
const MIN=60000,EGG_MS=TUNE.EGG_MIN*MIN,AWAY=TUNE.AWAY_MAX_H*3600000,EGGS=3;   // EGGS: the item number of eggs in an order (0-2 are the crops)
const int=(n,max)=>Number.isSafeInteger(n)&&n>=0?Math.min(n,max):0;
export const standing=n=>TUNE.STANDING.reduce((s,need,i)=>n>=need?i:s,0);
export const itemName=i=>i===EGGS?'Eggs':crops[i].name;
const itemPrice=i=>i===EGGS?TUNE.EGG:crops[i].price;
// Who asks: people and places the game already has. No roles, no customs: somebody wants eggs for the kitchen.
export const WHO=['Gogo','The water carrier','The drummers','A village elder','River village','Hill village'];
// [item, least, most] for the three orders, by standing. A new hand is only asked for what costs nothing to grow.
const ASK=[
  [[0,3,5],[EGGS,2,2],[0,6,8]],
  [[0,6,9],[EGGS,3,4],[1,4,8]],
  [[1,8,12],[EGGS,5,8],[2,4,8]],
  [[2,8,12],[EGGS,8,12],[1,12,16]]];
export function orderList(d,seed,tier){
  const rnd=k=>{let h=(Math.imul(d,2654435761)^Math.imul(seed+1,40503)^Math.imul(k+1,97))>>>0;h^=h>>>15;h=Math.imul(h,2246822519)>>>0;h=(h^h>>>13)>>>0;return h/4294967296;};
  const first=Math.floor(rnd(9)*WHO.length);
  return ASK[tier].map(([item,lo,hi],i)=>{
    const n=lo+Math.floor(rnd(i)*(hi-lo+1));
    return {who:WHO[(first+i*2+(i===2?1:0))%WHO.length],item,n,pay:Math.ceil(n*itemPrice(item)*TUNE.ORDER_X)+TUNE.ORDER_TIP};
  });
}
export function readLive(raw,now=Date.now()){
  const coop=int(raw?.coop,3),filled=int(raw?.filled,1e9);
  const y={v:1,coop,hens:int(raw?.hens,TUNE.HENS[coop]),feed:int(raw?.feed,TUNE.FEED_CAP_MIN[coop]*MIN),
    t:Number.isSafeInteger(raw?.t)&&raw.t>0?raw.t:now,acc:int(raw?.acc,EGG_MS-1),owe:int(raw?.owe,AWAY),
    nest:int(raw?.nest,TUNE.NEST[coop]),eggs:int(raw?.eggs,1e9),cart:raw?.cart===1?1:0,filled,seed:int(raw?.seed,2147483647),
    water:daily(raw?.water,now),ord:null};
  y.water.n=Math.min(y.water.n,1);
  const o=raw?.ord,d=dayOf(o?.d,now),same=Number.isSafeInteger(o?.d)&&o.d>=d;
  y.ord={d,tier:same?int(o.tier,3):standing(filled),done:[0,1,2].map(i=>same&&o.done?.[i]===1?1:0)};
  return y;
}
// A new day (by the rule in farm.js `dayOf`): fresh water again, three new orders at today's standing.
export function today(y,now=Date.now()){
  y.water=daily(y.water,now);
  const d=dayOf(y.ord.d,now);
  if(d!==y.ord.d)y.ord=y.ord.d>d?{...y.ord,d}:{d,tier:standing(y.filled),done:[0,0,0]};
  return orderList(y.ord.d,y.seed,y.ord.tier);
}
// Eggs laid since the last look. Returns how many came.
export function advance(y,now=Date.now()){
  if(!y.hens){y.t=now;return 0;}
  let dt=now-y.t;
  if(dt<0){y.owe=Math.min(AWAY,y.owe-dt);y.t=now;return 0;}
  y.t=now;dt=Math.min(dt,AWAY);
  const pay=Math.min(dt,y.owe);y.owe-=pay;dt-=pay;
  const cap=TUNE.NEST[y.coop];let laid=0;
  while(dt>0&&y.nest<cap){
    const fed=y.feed>0,speed=y.hens*(fed?TUNE.FED_X:1),span=fed?Math.min(dt,y.feed):dt,need=(EGG_MS-y.acc)/speed;
    if(need<=span){const used=Math.ceil(need);dt-=used;if(fed)y.feed=Math.max(0,y.feed-used);y.acc=0;y.nest++;laid++;}
    else{y.acc+=Math.floor(span*speed);dt-=span;if(fed)y.feed-=span;}
  }
  return laid;
}
// Every change goes through here: y is the livestock, f the farm (coins, basket). False = refused, nothing changed.
export function deal(y,f,op,i,now=Date.now()){
  advance(y,now);
  const list=today(y,now),pay=n=>f.coins>=n&&(f.coins-=n,true),room=n=>f.coins+n<=1e9;
  switch(op){
    case 'hello':
      if(y.hens)return false;
      y.hens=1;y.nest=Math.min(TUNE.GIFT_EGGS,TUNE.NEST[y.coop]);y.t=now;y.acc=0;
      if(!y.seed)y.seed=1+Math.floor(Math.random()*2147483646);break;
    case 'collect':
      if(!y.nest||y.eggs+y.nest>1e9)return false;
      y.eggs+=y.nest;y.nest=0;break;
    case 'feed':{
      const cap=TUNE.FEED_CAP_MIN[y.coop]*MIN;
      if(!y.hens||!(i===0||i===1)||!f.stock[i]||y.feed>=cap)return false;
      f.stock[i]--;y.feed=Math.min(cap,y.feed+TUNE.FEED_MIN[i]*MIN);break;}
    case 'water':
      if(!y.hens||y.water.n||y.nest>=TUNE.NEST[y.coop])return false;
      y.water.n=1;y.nest=Math.min(TUNE.NEST[y.coop],y.nest+TUNE.WATER_EGGS);break;
    case 'build':
      if(!y.hens||y.coop>=3||y.filled<TUNE.SHELTER_ORDERS[y.coop+1]||!pay(TUNE.SHELTER[y.coop+1]))return false;
      y.coop++;break;
    case 'hen':
      if(!y.hens||y.hens>=TUNE.HENS[y.coop]||!pay(TUNE.HEN[y.hens]))return false;
      y.hens++;break;
    case 'cart':
      if(y.cart||y.filled<TUNE.CART_ORDERS||!pay(TUNE.CART))return false;
      y.cart=1;break;
    case 'sell':
      if(!y.eggs||!room(y.eggs*TUNE.EGG))return false;
      f.coins+=y.eggs*TUNE.EGG;y.eggs=0;break;
    case 'order':{
      const o=list[i];
      if(!o||y.ord.done[i]||!room(o.pay))return false;
      if(o.item===EGGS){if(y.eggs<o.n)return false;y.eggs-=o.n;}
      else{if(f.stock[o.item]<o.n)return false;f.stock[o.item]-=o.n;}
      f.coins+=o.pay;y.ord.done[i]=1;y.filled++;break;}
    case 'tool':return trade(f,'tool',i,null,now);
    default:return false;
  }
  return true;
}

export const HI={   // Hindi for every line here and for the new rows in the farm panels; English + Hindi are in design/santali-strings.csv (Santali waits for a speaker)
  'My hens':'मेरी मुर्गियाँ','HENS':'मुर्गियाँ','COLLECT':'उठाओ','Collect the eggs':'अंडे उठाओ','Feed them, collect the eggs':'दाना दो, अंडे उठाओ',
  'Eggs':'अंडे','eggs':'अंडे','Hens':'मुर्गियाँ','Nest':'घोंसला','Collect':'उठाओ','Feed':'दाना','Fed for':'दाना बचा है','min':'मिनट','Not fed: they still lay, only slower':'दाना नहीं: फिर भी अंडे देंगी, बस धीरे',
  'Feed paddy':'धान खिलाओ','Feed maize':'मक्का खिलाओ','Fresh water':'ताज़ा पानी','Fresh water given today':'आज ताज़ा पानी दे दिया','The trough is full':'नाँद भरी है',
  'This hen is yours. She lays now and then, and twice as often when fed.':'यह मुर्गी तुम्हारी है। वह बीच-बीच में अंडे देती है, दाना मिले तो दुगुनी जल्दी।',
  'Shelter':'दड़बा','Basket nest':'टोकरी का घोंसला','Thatch shelter':'फूस का दड़बा','Hen house':'मुर्गी घर','Hen house and run':'मुर्गी घर और बाड़ा',
  'Build':'बनाओ','room for':'जगह','hens':'मुर्गियाँ','nest holds':'घोंसले में','Fill':'पूरे करो','orders first':'ऑर्डर पहले','orders filled':'ऑर्डर पूरे',
  'In your basket':'तुम्हारी टोकरी में','Sell eggs at the produce market, or fill an order there.':'अंडे फ़सल बाज़ार में बेचो, या वहाँ कोई ऑर्डर पूरा करो।',
  'The nest is full. Collect the eggs.':'घोंसला भरा है। अंडे उठा लो।','The nest is empty':'घोंसला खाली है','Next egg in about':'अगला अंडा लगभग','Could not save. Try again.':'सहेजा नहीं जा सका। फिर कोशिश करो।',
  'Orders today':'आज के ऑर्डर','Give':'दे दो','Done':'हो गया','You have':'तुम्हारे पास',
  'Gogo':'गोगो','The water carrier':'पानी वाली','The drummers':'ढोल वाले','A village elder':'गाँव के बुज़ुर्ग','River village':'नदी गाँव','Hill village':'पहाड़ी गाँव',
  'New hand':'नया हाथ','Grower':'किसान','Supplier':'सप्लायर','Village provider':'गाँव का भंडारी','Standing':'साख',
  'For the farm':'खेत के लिए','Buy a hen':'मुर्गी खरीदो','No room: build a bigger shelter':'जगह नहीं: बड़ा दड़बा बनाओ','Meet your hen first':'पहले अपनी मुर्गी से मिलो',
  'Iron hoe':'लोहे की कुदाल','Second bucket':'दूसरी बाल्टी','Bamboo fence':'बाँस की बाड़','Handcart':'ठेला','Owned':'ख़रीद लिया',
  'Crops grow a fifth faster':'फ़सल पाँचवाँ हिस्सा जल्दी उगती है','One watering reaches every plot':'एक बार पानी, हर क्यारी में','Nothing is nibbled: +1 on every harvest':'कुछ नहीं चरा जाता: हर कटाई पर +1',
  'Deliveries to the other villages pay double':'दूसरे गाँवों की ढुलाई पर दुगुने सिक्के','Ready':'तैयार','Your basket has paddy enough for today':'आज के लिए टोकरी में धान काफ़ी है',
  'Tomorrow brings new orders.':'कल नए ऑर्डर आएँगे।','→ Produce market':'→ फ़सल बाज़ार'
};

export function villageStock(C,S,W,tr,{words,toast}){
  const {THREE:T,$,game}=C,farm=W.farm,f=farm.state();
  words(HI);
  let y=readLive(C.meta.live);
  const [cx,cz]=C.market.coop,site=new T.Vector3(cx,0,cz);
  // ---- saving: the farm and the livestock go into khuntau-meta in one write; a failed write takes the change back ----
  function act(op,i){
    const before=JSON.stringify([f,y]),coins=f.coins;
    if(!deal(y,f,op,i))return false;
    C.meta.farm=f;C.meta.live=y;
    if(!C.saveMeta()){
      const [f0,y0]=JSON.parse(before);Object.assign(f,f0);y=y0;C.meta.live=y;
      note(tr('Could not save. Try again.'));return false;
    }
    C.backupProgress();C.track?.('stock.'+op);C.sfx.thud?.(.4);
    const d=f.coins-coins;
    if(d)note((d>0?'+':'')+d+' '+tr('coins'));
    key='';render();farm.redraw();return true;
  }
  const note=t=>{if(ui.open)el('output').textContent=t;else toast(t,1600);};

  // ---- the shelter: one baked mesh (rebuilt when what it shows changes) and the hens (one instanced draw); only near you ----
  const group=new T.Group(),mat=C.Mat({vertexColors:true,roughness:1});
  group.position.copy(site);group.rotation.y=Math.atan2(-cx,-cz);group.visible=false;C.scene.add(group);
  const col=(g,hex)=>{
    const c=new T.Color(hex),a=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<a.length;i+=3)c.toArray(a,i);
    g.setAttribute('color',new T.BufferAttribute(a,3));g.deleteAttribute('uv');return g;
  };
  let parts=[];
  const box=(w,h,d,x,y,z,hex,ry=0,rx=0,rz=0)=>parts.push(col(new T.BoxGeometry(w,h,d).rotateX(rx).rotateZ(rz).rotateY(ry).translate(x,y,z),hex));
  const cyl=(r0,r1,h,x,y,z,hex,rx=0,rz=0,seg=9)=>parts.push(col(new T.CylinderGeometry(r0,r1,h,seg).rotateX(rx).rotateZ(rz).translate(x,y,z),hex));
  const ball=(r,x,y,z,hex,sy=1)=>parts.push(col(new T.SphereGeometry(r,7,5).scale(1,sy,1).translate(x,y,z),hex));
  const WOOD=0x6a5541,BAMBOO=0xc9a25e,THATCH=0xcaa858,THATCH2=0xb08e45,CLAY=0xa4552c,STRAW=0xe0c46c,EGG=0xf6ecd8;
  let hut=null,key='';
  function nestAt(x,z,y0,eggs){
    cyl(.27,.21,.17,x,y0+.085,z,0xb48a4a);cyl(.23,.23,.02,x,y0+.165,z,STRAW);
    for(let k=0;k<eggs;k++)ball(.062,x+Math.cos(k*2.1)*.1,y0+.2,z+Math.sin(k*2.1)*.1,EGG,1.25);
  }
  function build(){
    parts=[];
    const L=y.coop,wet=y.water.n>0,fed=y.feed>0,nests=[1,2,3,4][L];
    let left=y.hens?y.nest:0;
    const eggsFor=k=>{const n=Math.min(left,Math.ceil(left/(nests-k)),4);left-=n;return n;};
    cyl(1.9+L*.25,1.9+L*.25,.02,0,.012,-.1,0xa87f52,0,0,18);                       // trodden earth
    if(!L){
      // a basket under a little lean-to of sticks and straw
      cyl(.55,.6,.05,0,.03,-1.15,STRAW);nestAt(0,-1.15,.05,eggsFor(0));
      for(const s of [-1,1])box(.05,.95,.05,s*.62,.47,-1.5,WOOD,0,.25);
      box(1.5,.05,.9,0,.82,-1.25,THATCH,0,.55);box(1.5,.04,.3,0,.6,-.86,THATCH2,0,.55);
    }else{
      const w=[0,2.2,3,3.6][L],hw=w/2,hy=1.25;
      for(const sx of [-1,1])for(const z of [-1.95,-.95])box(.09,hy,.09,sx*hw,hy/2,z,WOOD);
      for(const s of [-1,1]){box(w+.5,.07,.82,0,hy+.24,-1.45+s*.33,s<0?THATCH2:THATCH,0,s*.62);box(w+.5,.03,.2,0,hy+.02,-1.45+s*.68,THATCH2,0,s*.62);}
      box(w+.56,.09,.12,0,hy+.47,-1.45,0x9a7a3a);
      box(w-.1,.07,.7,0,.42,-1.5,BAMBOO);for(const sx of [-1,1])box(.07,.42,.07,sx*(hw-.15),.21,-1.5,WOOD);   // the nest shelf
      for(let k=0;k<nests;k++)nestAt((k-(nests-1)/2)*(w-.7)/Math.max(1,nests-1),-1.5,.455,eggsFor(k));
      if(L>=2){   // a woven back wall and a ladder for the hens
        box(w,1.05,.05,0,.56,-2,0xb99556);for(let k=0;k<5;k++)box(w,.035,.07,0,.16+k*.22,-2,0x8f6f3a);
        for(const sx of [-.16,.16])box(.04,1,.04,hw-.5+sx,.33,-.85,WOOD,0,-.95);
        for(let k=0;k<4;k++)box(.4,.035,.05,hw-.5,.1+k*.14,-.5-k*.19,BAMBOO);
      }
      if(L>=3){   // the run: palings round the front, open at the middle where you stand
        for(let k=0;k<=18;k++){
          const a=-.25+k/18*(Math.PI+.5);if(Math.abs(a-Math.PI/2)<.33)continue;
          box(.06,.72,.06,Math.cos(a)*2.45,.36,-.1+Math.sin(a)*2.25,BAMBOO);
          if(k<18&&Math.abs(a+.19-Math.PI/2)>.5){const b=a+(Math.PI+.5)/36;for(const hy2 of [.3,.6])box(.48,.04,.035,Math.cos(b)*2.45,hy2,-.1+Math.sin(b)*2.25,0xd9b574,-b+Math.PI/2);}
        }
      }
    }
    // the trough and the water bowl
    box(.95,.12,.3,-.75,.1,.35,WOOD);box(.85,.03,.2,-.75,.165,.35,fed?crops[0].colour:0x4e3c2c);
    cyl(.24,.17,.13,.85,.065,.45,CLAY);cyl(.2,.2,.02,.85,.125,.45,wet?0x5fa8c8:0x6e3d22);
    if(y.cart){   // the handcart, beside the shelter
      const x=2.55+L*.2,z=-1.2;
      box(1.5,.07,.85,x,.52,z,0x8a6238,Math.PI/2);for(const s of [-1,1])box(1.5,.26,.05,x+s*.42,.68,z,0x9c7242,Math.PI/2);
      box(.85,.26,.05,x,.68,z-.74,0x9c7242);
      for(const s of [-1,1]){cyl(.4,.4,.06,x+s*.5,.4,z-.1,0x4e3c2c,0,Math.PI/2,12);cyl(.07,.07,.09,x+s*.5,.4,z-.1,BAMBOO,0,Math.PI/2,6);box(.05,.05,1.1,x+s*.34,.6,z+1.15,WOOD,0,.12);}
      box(.06,.5,.06,x,.25,z+.62,WOOD);
    }
    const g=C.mergeGeometries(parts,false);parts.forEach(p=>p.dispose());parts=[];
    if(hut){hut.geometry.dispose();hut.geometry=g;}
    else{hut=new T.Mesh(g,mat);hut.receiveShadow=true;hut.castShadow=C.QUALITY>=1;group.add(hut);}
    solid.r=y.coop?[0,1.25,1.6,1.85][y.coop]:.55;
  }
  // you cannot walk through the hut (the camera keeps out of it too)
  const back=new T.Vector3(0,0,-1.45).applyAxisAngle(new T.Vector3(0,1,0),group.rotation.y).add(site);
  const solid={x:back.x,z:back.z,r:.55,top:1.7};
  C.props?.push(solid);
  const henGeo=(()=>{
    const P=(g,hex)=>col(g.index?g:g,hex);
    const list=[
      P(new T.SphereGeometry(.16,7,5).scale(1,.85,1.25).translate(0,.2,0),0xffffff),
      P(new T.ConeGeometry(.09,.2,5).rotateX(-.9).translate(0,.3,-.2),0xffffff),
      P(new T.SphereGeometry(.075,6,5).translate(0,.36,.17),0xffffff),
      P(new T.BoxGeometry(.025,.06,.08).translate(0,.44,.17),0xd8352a),
      P(new T.ConeGeometry(.025,.07,4).rotateX(Math.PI/2).translate(0,.35,.26),0xf2b134),
      P(new T.CylinderGeometry(.012,.012,.12,4).translate(-.05,.06,.02),0xf2b134),
      P(new T.CylinderGeometry(.012,.012,.12,4).translate(.05,.06,.02),0xf2b134)];
    const g=C.mergeGeometries(list,false);list.forEach(p=>p.dispose());return g;
  })();
  const MAXH=TUNE.HENS[3],hens=new T.InstancedMesh(henGeo,mat,MAXH),flock=[];
  hens.frustumCulled=false;group.add(hens);
  [0xa0522d,0xf4efe4,0x6b3a1e,0xd39b5a,0x2b2420,0xf4efe4,0xa0522d,0xd39b5a].forEach((c,i)=>hens.setColorAt(i,new T.Color(c)));
  for(let i=0;i<MAXH;i++)flock.push({x:Math.cos(i*2.4)*(.5+i*.14),z:.2+Math.sin(i*2.4)*(.5+i*.12),tx:0,tz:.3,yaw:i,wait:i*.7,peck:0,hop:0});
  const M=new T.Matrix4(),Q=new T.Quaternion(),E=new T.Euler(),P3=new T.Vector3(),S3=new T.Vector3(1.25,1.25,1.25),me=new T.Vector3();
  function henStep(dt){
    const R=1.55+y.coop*.22;
    me.copy(game.p.pos);group.worldToLocal(me);
    for(let i=0;i<y.hens;i++){
      const h=flock[i],dx=h.x-me.x,dz=h.z-me.z,dm=Math.hypot(dx,dz);
      if(dm<.75&&h.hop<=0){   // you stepped in: she hops aside
        const a=Math.atan2(dz,dx)+(i%2?.6:-.6);h.tx=h.x+Math.cos(a)*.9;h.tz=h.z+Math.sin(a)*.9;h.hop=.35;h.wait=0;
        const r=Math.hypot(h.tx,h.tz-.1);if(r>R){h.tx*=R/r;h.tz=.1+(h.tz-.1)*R/r;}
        if(C.sfx.cluck&&C.sfx.gate?.('myhen',.5))C.sfx.cluck(.5);
      }
      h.hop=Math.max(0,h.hop-dt);
      const ex=h.tx-h.x,ez=h.tz-h.z,d=Math.hypot(ex,ez);
      if(d>.05){
        const v=(h.hop>0?2.4:.55)*dt/d;h.x+=ex*Math.min(1,v);h.z+=ez*Math.min(1,v);
        const want=Math.atan2(ex,ez);let da=want-h.yaw;da=Math.atan2(Math.sin(da),Math.cos(da));h.yaw+=da*Math.min(1,dt*8);h.peck=0;
      }else{
        h.wait-=dt;h.peck+=dt;
        if(h.wait<=0){const a=Math.random()*6.28,r=Math.sqrt(Math.random())*R;h.tx=Math.cos(a)*r;h.tz=.1+Math.sin(a)*r*.8;if(h.tz<-.75)h.tz=-.75;h.wait=1.5+Math.random()*3.5;}
      }
      const peck=d>.05?0:Math.max(0,Math.sin(h.peck*7))*.55*(Math.sin(h.peck*1.3)>0?1:0);
      E.set(peck,h.yaw,0);Q.setFromEuler(E);M.compose(P3.set(h.x,h.hop>0?Math.sin(h.hop/.35*Math.PI)*.16:0,h.z),Q,S3);hens.setMatrixAt(i,M);
    }
    hens.count=y.hens;hens.instanceMatrix.needsUpdate=true;
  }

  // ---- the sheet at the shelter ----
  const ui=document.createElement('dialog');
  ui.id='stockPanel';
  ui.innerHTML=`<style>
  #stockPanel{box-sizing:border-box;scroll-padding-top:64px;width:min(440px,100vw);max-width:100vw;max-height:84dvh;overflow:auto;margin:auto auto 0;background:#fff1d0;color:#4a1f0c;border:1px solid #dba660;border-bottom:0;border-radius:21px 21px 0 0;padding:0 16px;pointer-events:auto;touch-action:pan-y;font:600 15px/1.35 var(--font-ui)}
  #stockPanel::backdrop{background:rgba(255, 205, 96, .55)}
  #stockPanel header,#stockPanel section{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
  #stockPanel h2{text-shadow:none;font:400 22px var(--font-display);margin:0}
  #stockPanel p{margin:6px 0 2px;color:#4a1f0c;font-size:14px}
  #stockPanel section{padding:10px 0;border-top:1px solid rgba(190, 92, 24, .3)}
  #stockPanel section b{width:100%}
  #stockPanel button{font:700 14px var(--font-ui);cursor:pointer;min-height:44px;border:0;padding:9px 12px;border-radius:12px;background:#ffce70;color:#2a160e;flex:auto}
  #stockPanel button:disabled{background:#ffe7b8;color:#4a1f0c;cursor:default}
  #stockPanel small{color:#4a1f0c;font-size:13.5px;width:100%}
  #stockPanel meter{width:100%;height:9px}
  #stockPanel footer{display:flex;gap:8px;margin-top:6px;padding:0 0 calc(14px + env(safe-area-inset-bottom))}
  #stockPanel header{position:sticky;top:0;z-index:1;background:#fff1d0;padding:12px 0 4px;flex-wrap:nowrap}
  #stockPanel header b{margin-left:auto;white-space:nowrap}
  #stockPanel #stockX{flex:none;width:44px;min-height:44px;padding:0;background:#fff3d8;font-size:18px}
  #stockPanel footer button:last-child{background:#fff3d8}
  #stockPanel output{display:block;color:#a63608;min-height:20px;margin-top:6px}
  @media (orientation:landscape) and (max-height:520px){
    #stockPanel{width:min(700px,96vw);max-height:94dvh;margin:auto;border-bottom:1px solid #dba660;border-radius:18px;padding:0 14px}
    #stockPanel main{display:grid;grid-template-columns:1fr 1fr;gap:0 18px}
    #stockPanel section:nth-child(2){grid-column:2;grid-row:1/3} #stockPanel section:nth-child(3){grid-row:2/4} #stockPanel section:nth-child(4){grid-column:2} #stockPanel section:nth-child(4) small{display:none} #stockPanel section{padding:3px 0;border:0;align-content:start} #stockPanel{max-height:97dvh} #stockPanel p{margin:0;line-height:1.2} #stockPanel meter{height:6px} #stockPanel section b{line-height:1.2} #stockPanel header{padding-top:7px} #stockPanel output{min-height:0;margin:2px 0 6px} #stockPanel small{font-size:13px;line-height:1.25} #stockPanel button{min-height:40px;padding:7px 12px}
    #stockPanel header footer{margin:0 0 0 auto;padding:0;order:0} #stockPanel header b{margin:0 4px} #stockPanel #stockClose{display:none}
  }
  @media (min-width:760px) and (min-height:521px){#stockPanel{margin:auto;border-bottom:1px solid #dba660;border-radius:21px}}
  </style><header><h2></h2><b></b><button type="button" id="stockX" aria-label="Close">✕</button></header><p></p><main></main><output aria-live="polite"></output><footer></footer>`;
  document.body.append(ui);
  const el=q=>ui.querySelector(q);
  let timer=0,drawn='';
  const face=()=>[y.nest,y.feed>0,y.water.n,y.ord.d].join();
  function button(parent,text,fn,id,disabled=false){
    const b=document.createElement('button');b.type='button';b.textContent=text;b.id=id;b.onclick=fn;b.disabled=disabled;parent.append(b);return b;
  }
  const mins=ms=>Math.max(1,Math.ceil(ms/MIN))+' '+tr('min');
  const nextEgg=()=>(EGG_MS-y.acc)/(y.hens*(y.feed>0?TUNE.FED_X:1));
  function render(){
    if(!ui.open)return;
    advance(y);today(y);drawn=face();
    const main=el('main'),L=y.coop;main.replaceChildren();
    el('h2').textContent=tr('My hens');el('header b').textContent=f.coins+' '+tr('coins');
    el('p').textContent=tr('Hens')+' '+y.hens+' / '+TUNE.HENS[L]+' · '+tr(TUNE.SHELTER_NAME[L]);
    const section=title=>{const row=document.createElement('section'),b=document.createElement('b');b.textContent=title;row.append(b);main.append(row);return row;};
    const small=(row,text,id)=>{const s=document.createElement('small');s.textContent=text;if(id)s.id=id;row.append(s);return s;};
    { const row=section(tr('Nest')+' · '+tr('Eggs')+' '+y.nest+' / '+TUNE.NEST[L]);
      small(row,y.nest>=TUNE.NEST[L]?tr('The nest is full. Collect the eggs.'):tr('Next egg in about')+' '+mins(nextEgg()),'stockNext');
      button(row,tr('Collect')+'  +'+y.nest,()=>{const n=y.nest;if(act('collect'))pop(n);},'stockCollect',!y.nest); }
    { const cap=TUNE.FEED_CAP_MIN[L]*MIN,row=section(tr('Feed'));
      small(row,y.feed>0?tr('Fed for')+' '+mins(y.feed):tr('Not fed: they still lay, only slower'),'stockFed');
      const m=document.createElement('meter');m.max=cap;m.value=y.feed;row.append(m);
      button(row,tr('Feed paddy')+' ('+f.stock[0]+')',()=>act('feed',0)&&C.sfx.cluck?.(.6),'stockFeed0',!f.stock[0]||y.feed>=cap);
      if(f.stock[1]||f.seeds[1])button(row,tr('Feed maize')+' ('+f.stock[1]+')',()=>act('feed',1)&&C.sfx.cluck?.(.6),'stockFeed1',!f.stock[1]||y.feed>=cap);
      button(row,tr(y.water.n?'Fresh water given today':'Fresh water')+(y.water.n?'':'  +'+TUNE.WATER_EGGS),()=>act('water'),'stockWater',!!y.water.n||y.nest>=TUNE.NEST[L]); }
    if(L<3){
      const need=TUNE.SHELTER_ORDERS[L+1],row=section(tr('Shelter')+' → '+tr(TUNE.SHELTER_NAME[L+1]));
      small(row,tr('room for')+' '+TUNE.HENS[L+1]+' '+tr('hens')+' · '+tr('nest holds')+' '+TUNE.NEST[L+1]+(y.filled<need?' · '+tr('Fill')+' '+need+' '+tr('orders first')+' ('+y.filled+')':''));
      button(row,tr('Build')+'  −'+TUNE.SHELTER[L+1],()=>act('build'),'stockBuild',y.filled<need||f.coins<TUNE.SHELTER[L+1]);
    }
    { const row=section(tr('In your basket')+' · '+tr('Eggs')+' '+y.eggs);
      small(row,tr('Sell eggs at the produce market, or fill an order there.')); }
  }
  function tick(){
    if(!ui.open)return;
    advance(y);
    if(drawn!==face())return render();   // an egg came, the feed ran out, a new day began
    const a=$('stockNext'),b=$('stockFed');
    if(a&&y.nest<TUNE.NEST[y.coop])a.textContent=tr('Next egg in about')+' '+mins(nextEgg());
    if(b&&y.feed>0)b.textContent=tr('Fed for')+' '+mins(y.feed);
  }
  function pop(n){C.sfx.cluck?.(.8);note('+'+n+' '+tr('eggs'));}
  function close(){
    if(!ui.open)return false;
    clearInterval(timer);ui.close();S.act=false;
    if(S.mode==='stock'){S.mode='walk';S.lock=.25;}
    return true;
  }
  function open(){
    if(ui.open)return;
    S.mode='stock';C.track?.('stock.open');
    el('output').textContent='';
    const foot=el('footer');foot.replaceChildren();
    if(innerHeight<=540&&innerWidth>innerHeight)el('h2').after(foot);else ui.append(foot);
    button(foot,tr('→ Produce market'),()=>{close();farm.way(1);},'stockRoute');
    button(foot,tr('Close'),close,'stockClose');
    $('stockX').onclick=close;$('stockX').ariaLabel=tr('Close');ui.showModal();
    if(!y.hens&&act('hello'))note(tr('This hen is yours. She lays now and then, and twice as often when fed.'));else render();
    $($('stockClose').offsetParent?'stockClose':'stockX').focus({preventScroll:true});ui.scrollTop=0;timer=setInterval(tick,1000);
  }
  ui.oncancel=e=>{e.preventDefault();close();};
  ghostGuard(ui);
  addEventListener('keydown',e=>{if(ui.open){e.stopImmediatePropagation();if(e.code==='Escape'){e.preventDefault();close();}}},true);
  function collectNow(){
    const n=y.nest;
    S.lock=.5;C.player().play('PickUp',{once:true,fade:.1,ts:1.6});
    if(act('collect')){C.sfx.cluck?.(.8);toast('+'+n+' '+tr('eggs'),1600);}
  }
  function action(p){
    if(p.distanceTo(site)>=2.5)return null;
    if(y.hens&&y.nest>0)return {label:'COLLECT',text:'Collect the eggs',go:collectNow};
    return {label:'HENS',text:'My hens',go:open};
  }

  // ---- rows in the farm's two panels: eggs, the day's orders and the long buys at the market ----
  farm.extend({market({section,button,tr}){
    advance(y);const list=today(y),tier=standing(y.filled);
    { const row=section(tr('Eggs')+' × '+y.eggs+'   ·   '+TUNE.EGG+' '+tr('coins')+' / 1');
      button(row,tr('Sell all')+'  +'+y.eggs*TUNE.EGG,()=>act('sell'),'sellEggs',!y.eggs); }
    { const row=section(tr('Orders today')+' · '+tr('Standing')+': '+tr(TUNE.STANDING_NAME[tier])+' ('+y.filled+')');
      list.forEach((o,i)=>{
        const have=o.item===EGGS?y.eggs:f.stock[o.item],done=!!y.ord.done[i],s=document.createElement('small');
        s.textContent=tr(o.who)+': '+o.n+' '+tr(itemName(o.item))+(done?'':' · '+tr('You have')+' '+have);s.id='orderLine'+i;row.append(s);
        button(row,done?'✓ '+tr('Done'):tr('Give')+'  +'+o.pay,()=>act('order',i),'order'+i,done||have<o.n);
      });
      if(y.ord.done.every(Boolean)){const s=document.createElement('small');s.textContent=tr('Tomorrow brings new orders.');row.append(s);} }
    { const row=section(tr('For the farm'));
      const full=y.hens+(W.year?.active()&&C.meta.after?.hatch?1:0)>=TUNE.HENS[y.coop],price=TUNE.HEN[Math.min(y.hens,MAXH-1)];
      if(y.hens<MAXH){
        if(!y.hens||full){const s=document.createElement('small');s.textContent=tr(y.hens?'No room: build a bigger shelter':'Meet your hen first');row.append(s);}
        button(row,tr('Buy a hen')+'  −'+price,()=>act('hen')&&C.sfx.cluck?.(.8),'buyHen',!y.hens||full||f.coins<price);
      }
      tools.forEach((t,i)=>{
        const own=!!(f.tools>>i&1),s=document.createElement('small');s.textContent=tr(t.name)+': '+tr(t.note);row.append(s);
        button(row,own?'✓ '+tr('Owned'):tr(t.name)+'  −'+t.cost,()=>act('tool',i),'tool'+i,own||f.coins<t.cost);
      });
      { const s=document.createElement('small'),need=TUNE.CART_ORDERS;
        s.textContent=tr('Handcart')+': '+tr('Deliveries to the other villages pay double')+(!y.cart&&y.filled<need?' · '+tr('Fill')+' '+need+' '+tr('orders first')+' ('+y.filled+')':'');row.append(s);
        button(row,y.cart?'✓ '+tr('Owned'):tr('Handcart')+'  −'+TUNE.CART,()=>act('cart'),'buyCart',!!y.cart||y.filled<need||f.coins<TUNE.CART); }
    }
  }});

  let next=0,shown=false;
  function update(dt,show){
    const near=show&&game.p.pos.distanceToSquared(site)<DRAW*DRAW;
    if(near!==shown){shown=group.visible=near;}
    const now=performance.now();
    if(now>=next){
      next=now+1000;advance(y);today(y);
      const k=[y.coop,y.hens?Math.min(y.nest,16):0,y.feed>0,y.water.n,y.cart,y.hens].join();
      if(k!==key){key=k;if(shown||!hut)build();else key='';}
    }
    if(shown&&y.hens)henStep(Math.min(dt,.1));else if(shown)hens.count=0;
  }
  const DRAW=11;   // metres: the shelter and the hens are two draws, and only this close
  build();
  return {site,action,update,close,ui,open,draw:DRAW,
    state:()=>y,cartX:()=>y.cart?TUNE.CART_X:1,ready:()=>y.hens>0&&y.nest>0,
    stop(){close();group.visible=shown=false;}};
}
