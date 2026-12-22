// The festival clock is independent. Weeks turn on Monday at 00:00 IST.
// No passive income without produce, no lost crops for missing a week.
import {crops} from './economy.js';
import {TUNE,advance} from './livestock.js';

const MIN=60000, DAY=1440*MIN, LIMIT=1e9;
export const weekAt=ms=>Math.floor((ms+330*MIN-4*DAY)/(7*DAY));
const natural=(n,max=LIMIT)=>Number.isSafeInteger(n)&&n>=0&&n<=max?n:0;
export const seasons=['Monsoon','Cool season','Hot season'];
export const seasonCrop=[0,2,1];
export const rooms=[36,84], fields=[24,72,150], shops=[30,65];
export const recipes=[
  ['Woven bench',1,4,0,6],['Storage rack',1,3,1,8],['Weaving loom',2,6,2,12]
];
const goods=[...crops.map(c=>c.price),TUNE.EGG];
export function readYear(raw,now=Date.now()){
  const week=weekAt(now), old=natural(raw?.week);
  const room=natural(raw?.room,2), land=natural(raw?.land,3), shop=natural(raw?.shop,2);
  const deadline=(n,max)=>Math.min(natural(n,Number.MAX_SAFE_INTEGER),now+max);
  const orders=[0,1].map(i=>{
    const o=raw?.orders?.[i];
    if(i>=shop||!o||!Number.isInteger(o.kind)||!goods[o.kind]||!natural(o.end,Number.MAX_SAFE_INTEGER))return null;
    return {kind:o.kind,slow:o.slow===true,end:deadline(o.end,3*MIN)};
  });
  return {room,land,shop,orders,craft:natural(raw?.craft,7)&[0,3,7][room],
    rooster:raw?.rooster===true,hatch:raw?.rooster===true?deadline(raw.hatch,5*MIN):0,
    crop:land?deadline(raw?.crop,10*MIN):0,week:old===week+1?old:week,
    score:old>=week?natural(raw?.score):0,won:old>=week&&raw?.won===true,medals:natural(raw?.medals)};
}
export const preferred=y=>seasonCrop[y.week%3];
export const takings=o=>2*goods[o.kind]+(o.slow?6:3);
export const rivals=y=>[12,22,32].map((n,i)=>n+((y.week+i*5)%7));
export const rank=y=>1+rivals(y).filter(n=>n>=y.score).length;
const add=(y,n)=>{y.score=Math.min(LIMIT,y.score+n);};
// Work on copies. Commit the basket, flock, upgrades and money in one save.
// A recipe costs paddy straw, maize stalks and a small woodworking fee.
export function change(raw,farm,stock,op,i=0,now=Date.now()){
  const y=readYear(raw,now), f={...farm,stock:farm.stock.slice()}, h={...stock};
  const pay=n=>Number.isSafeInteger(n)&&n>=0&&f.coins>=n&&(f.coins-=n,true);
  const earn=n=>f.coins+n<=LIMIT&&(f.coins+=n,true);
  const fav=preferred(y);
  switch(op){
    case 'room': if(!pay(rooms[y.room]))return;y.room++;break;
    case 'field': if(!pay(fields[y.land]))return;if(!y.land)y.crop=now+10*MIN;y.land++;break;
    case 'reap':
      if(!y.land||now<y.crop||f.stock[fav]+y.land*2>LIMIT)return;
      f.stock[fav]+=y.land*2;f.picked=true;y.crop=now+10*MIN;add(y,y.land*2);break;
    case 'craft':{
      if(!Number.isInteger(i)||!recipes[i]||(y.craft>>i&1))return;
      const [,level,rice,corn,cost]=recipes[i];
      if(y.room<level||f.stock[0]<rice||f.stock[1]<corn||!pay(cost))return;
      f.stock[0]-=rice;f.stock[1]-=corn;y.craft|=1<<i;add(y,5);break;
    }
    case 'shop': if(!pay(shops[y.shop]))return;y.shop++;break;
    case 'list':case 'premium':{
      if(!Number.isInteger(i)||i<0||i>=goods.length)return;
      const slot=y.orders.findIndex((o,j)=>j<y.shop&&!o);
      if(slot<0||(i===3?h.eggs:f.stock[i])<2)return;
      if(i===3)h.eggs-=2;else f.stock[i]-=2;
      const slow=op==='premium';
      y.orders[slot]={kind:i,slow,end:now+(slow?3:1)*MIN};break;
    }
    case 'collect':{
      const o=y.orders[i];
      if(!Number.isInteger(i)||!o||now<o.end||!earn(takings(o)))return;
      y.orders[i]=null;f.sold=true;add(y,4);break;
    }
    case 'rooster':if(y.rooster||!h.hens||!pay(16))return;y.rooster=true;break;
    case 'breed':
      if(!y.rooster||y.hatch||!h.hens||h.hens>=TUNE.HENS[h.coop]||!h.eggs||!f.stock[0])return;
      h.eggs--;f.stock[0]--;y.hatch=now+5*MIN;break;
    case 'hatch':
      if(!y.hatch||now<y.hatch||h.hens>=TUNE.HENS[h.coop])return;
      advance(h,now);h.hens++;y.hatch=0;add(y,8);break;
    case 'award':
      if(y.won||rank(y)!==1||!earn(25))return;
      y.won=true;y.medals=Math.min(LIMIT,y.medals+1);break;
    default:return;
  }
  return {y,f,h};
}

export function commit(C,year,f,h){
  if(!year)return false;
  const {meta}=C, prior=[meta.farm,meta.live,meta.after];
  meta.farm=year.f;meta.live=year.h;meta.after=year.y;
  if(!C.saveMeta()){
    [meta.farm,meta.live,meta.after]=prior;
    return false;
  }
  Object.assign(f,year.f);Object.assign(h,year.h);
  meta.farm=f;meta.live=h;C.backupProgress();
  return true;
}

export const HI={
  'After Sohrai':'सोहराय के बाद','Monsoon':'बरसात','Cool season':'सर्दी','Hot season':'गर्मी',
  'Home & land':'घर और ज़मीन','My shops':'मेरी दुकानें','Flock':'मुर्गियाँ','Village cup':'गाँव की प्रतियोगिता',
  'Extra crop this week':'इस हफ़्ते अतिरिक्त उपज','Veranda':'बरामदा','Extend house':'घर बढ़ाएँ',
  'Seasonal field':'मौसमी खेत','Buy land':'ज़मीन खरीदें','Grows every 10 minutes':'हर 10 मिनट में फ़सल तैयार',
  'Woven bench':'बुनी हुई बेंच','Storage rack':'सामान की अलमारी','Weaving loom':'करघा',
  'Craft':'बनाएँ','In your house':'घर में रखा है','House level':'घर का स्तर','Open a stall':'दुकान खोलें',
  'My produce stall':'मेरी फ़सल की दुकान','My roadside stall':'मेरी सड़क किनारे की दुकान','Put two items on sale. Villagers buy them even while you are away.':'दो चीज़ें बेचने रखें। आपकी ग़ैरमौजूदगी में भी गाँव वाले खरीदेंगे।',
  'Empty counter':'खाली दुकान','Collect payment':'पैसे लें','1 min':'1 मिनट','3 min':'3 मिनट','Waiting for a buyer':'ग्राहक का इंतज़ार',
  'A rooster and a hen':'एक मुर्गा और एक मुर्गी','Get a rooster':'मुर्गा लें','Start with a hen from the hen yard.':'पहले मुर्गी के बाड़े से एक मुर्गी लें।',
  'Make room in the hen yard first.':'पहले मुर्गियों के बाड़े में जगह बनाएँ।','Raise the chick':'चूज़े को पालें',
  'Hatch an egg':'अंडा सेएँ','Egg and paddy needed. Ready in 5 minutes.':'अंडा और धान चाहिए। 5 मिनट में चूज़ा निकलेगा।',
  'The egg is warm':'अंडा गर्म है','Hens in the yard':'बाड़े में मुर्गियाँ','Weekly village cup':'साप्ताहिक ग्राम प्रतियोगिता',
  'You':'आप','Farmers':'किसान','Weavers':'बुनकर','Traders':'व्यापारी','Medals':'पदक','First prize':'पहला इनाम',
  'You won this week!':'आप इस हफ़्ते जीत गए!','Beat the three village teams before Monday at midnight (India time).':'सोमवार शुरू होने से पहले गाँव की तीन टीमों को हराएँ (भारतीय समय)।',
  'Each crop earns 1 point. A sale earns 4, crafting 5 and a new hen 8.':'हर उपज का 1 अंक। दुकान की बिक्री के 4, सामान बनाने के 5 और नई मुर्गी के 8 अंक।',
  'Back to farm':'खेत पर लौटें','Back to market':'बाज़ार लौटें','Open After Sohrai at your farm':'अपने खेत पर सोहराय के बाद खोलें',
  'Season changes on Monday':'सोमवार को मौसम बदलता है',
  'Santali voices':'संताली आवाज़ें','Instrument recordings':'वाद्य रिकॉर्डिंग'
};

// The veranda extends the open front of the cutaway room. One draw, including
// the furniture. Reuse the mesh across upgrades and room visits.
function veranda(C,W){
  const T=C.THREE, d=new T.Object3D(), color=new T.Color();
  let mesh, key;
  return y=>{
    const next=y.room+':'+y.craft;
    if(next===key)return;
    key=next;
    if(!y.room)return;
    if(!mesh){
      mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),128);
      mesh.name='Veranda';mesh.frustumCulled=false;W.room.add(mesh);
    }
    let n=0;
    function box(x,h,z,w,b,l,col){
      d.position.set(x,h,z);d.scale.set(w,b,l);d.updateMatrix();
      mesh.setMatrixAt(n,d.matrix);mesh.setColorAt(n++,color.setHex(col));
    }
    const dark=0x703b25, cane=0xe5a660;
    W.extension=1.5*y.room;W.furnishings=[];
    for(let j=0;j<y.room*10;j++)
      box(0,-.058,2.875+j*.15,7,.115,.147,j%2?0xb76539:0xca8151);
    for(const sign of [-1,1]){
      const x=sign*3.4;
      for(let i=0;i<=y.room;i++)box(x,.57,2.8+1.5*i,.13,1.16,.13,dark);
      for(const h of [.29,.88])box(x,h,2.8+W.extension/2,.12,.09,W.extension,cane);
    }
    function legs(x,z,h){
      W.furnishings.push([x,z,.61]);
      for(const a of [-.47,.47])for(const b of [-.21,.21])box(x+a,h/2,z+b,.09,h,.09,dark);
    }
    if(y.craft&1){
      legs(-2.3,3.55,.48);
      for(let j=0;j<13;j++)box(-2.84+j*.09,.5,3.55,.088,.097,.62,j%3?cane:0x964334);
    }
    if(y.craft&2){
      legs(2.3,3.55,1.36);
      for(const h of [.17,.67,1.17]){
        box(2.3,h,3.55,1.17,.08,.54,cane);
        for(let j=0;j<3;j++)box(1.98+.32*j,h+.15,3.55,.27,.2,.35,[0x9e442b,0xffd98c,0x3e827a][j]);
      }
    }
    if(y.craft&4){
      legs(-2.3,4.98,.9);
      for(const z of [4.75,5.21])box(-2.3,.91,z,1.25,.1,.12,cane);
      for(let i=0;i<17;i++)box(-2.75+i*.055,.93,4.99,.047,.025,.46,i%4?0xede7bf:0xb11b20);
    }
    mesh.count=n;mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
  };
}

// Use the field and market's existing instance buffers for the outdoor upgrades.
export function scenery(y,market,box){
  if(market){
    for(let i=0;i<y.shop;i++){
      const x=i?-2.5:2.5, col=i?0xc25d2b:0x197468;
      for(const s of [-1,1])box(x+.73*s,1,-.87,.08,2,.08,0x6b3521);
      for(let k=-3;k<=3;k++){
        box(x+k*.225,1.98,-.73,.225,.09,1.32,k%2?col:0xffdf97);
        box(x+k*.225,1.85,-.09,.225,.2,.08,k%2?col:0xffdf97);
      }
      box(x,.44,-.66,1.5,.88,.69,0x894427);box(x,.86,-.66,1.62,.09,.78,0xf3b873);
      const o=y.orders[i];
      if(o)for(let k=-2;k<=2;k++)box(x+k*.22,1.03,-.6,.18,.23,.21,crops[o.kind]?.colour||0xffefd6,k*.18);
    }
  }else for(let i=0;i<y.land;i++){
    const x=(i-1)*1.65;
    box(x,.06,-3.45,1.56,.15,1.52,0x70412c);
    for(let n=0;n<9;n++){
      const u=x+(n%3-1)*.42,z=-3.45+(Math.floor(n/3)-1)*.42;
      box(u,.32,z,.12,.4,.16,0x739733,Math.sin(n)*.31);
      box(u,.5,z,.19,.2,.19,crops[preferred(y)].colour);
    }
  }
}

export function homestead(C,W,tr,finished){
  const farm=W.farm, f=farm.state(), build=veranda(C,W);
  const active=()=>!!finished()&&!W.stock.stub;
  const state=()=>readYear(C.meta.after);
  const tabs=['Home & land','My shops','Flock','Village cup'];
  let page=-1,shownWeek;
  if(active()){
    if(C.meta.after)C.meta.after=state();
    build(state());
  }

  function render({main,site,section,button,render,el}){
    if(!active())return false;
    const y=state(), h=W.stock.state(), fav=preferred(y), now=Date.now();
    const coin=n=>n+' '+tr('coins'), season=tr(seasons[y.week%3]);
    const crop=i=>tr(i===3?'Eggs':crops[i].name);
    const switchTo=i=>{page=i;el('output').textContent='';render();farm.ui.scrollTop=0;};
    shownWeek=y.week;
    el('h2').textContent=tr(page<0?(site?'Produce market':'My farm'):'After Sohrai');
    if(page<0){
      button(main,tr('After Sohrai')+' · '+season+'  →',()=>switchTo(0),'yearOpen');
      return false;
    }
    el('p').textContent=season+' · '+tr('Extra crop this week')+' +1 '+crop(fav);
    const tabsEl=document.createElement('nav');tabsEl.id='yearTabs';main.append(tabsEl);
    tabs.forEach((t,i)=>button(tabsEl,tr(t),()=>switchTo(i),'yearTab'+i,false,i===page?'':'secondary'));
    const info=(row,text)=>{const e=document.createElement('small');e.textContent=text;row.append(e);return e;};
    const wait=(row,end,title)=>{
      const e=info(row,title+' · '), count=document.createElement('span');
      count.dataset.until=end;count.textContent=Math.ceil((end-now)/1000)+' '+tr('sec');e.append(count);
    };
    const action=(row,op,i,label,disabled=false)=>{
      button(row,label,()=>{
        const next=change(C.meta.after,f,h,op,i);
        if(!next){render();return;}
        const diff=next.f.coins-f.coins;
        if(!commit(C,next,f,h)){el('output').textContent=tr('Could not save. Try again.');return;}
        build(next.y);farm.paintMarket();farm.redraw();
        C.sfx.thud?.(.45);
        el('output').textContent='✓ '+(diff?(diff>0?'+':'')+coin(diff):tr('Saved'));
      },'year-'+op+i,disabled);
    };
    function upgrade(row,op,title,cost,blocked=false){
      if(cost!==undefined)action(row,op,0,tr(title)+'  −'+coin(cost),blocked||f.coins<cost);
    }
    if(page===0){
      const field=section(tr('Seasonal field')+' · '+y.land+'/3');
      info(field,tr('Grows every 10 minutes')+' · '+tr('Season changes on Monday'));
      if(y.land){
        if(y.crop>now)wait(field,y.crop,crop(fav)+' × '+y.land*2);
        else action(field,'reap',0,tr('Harvest')+' +'+y.land*2+' '+crop(fav));
      }
      upgrade(field,'field','Buy land',fields[y.land]);
      const home=section(tr('Veranda')+' · '+y.room+'/2');
      upgrade(home,'room','Extend house',rooms[y.room]);
      for(const [i,[name,level,rice,corn,cost]] of recipes.entries()){
        const row=section(tr(name));
        if(y.craft>>i&1){info(row,'✓ '+tr('In your house'));continue;}
        info(row,tr('House level')+' '+level+' · '+crop(0)+' '+f.stock[0]+'/'+rice+(corn?' · '+crop(1)+' '+f.stock[1]+'/'+corn:''));
        action(row,'craft',i,tr('Craft')+' −'+coin(cost),y.room<level||f.coins<cost||f.stock[0]<rice||f.stock[1]<corn);
      }
    }else if(page===1){
      const stalls=section(tr('My shops')+' · '+y.shop+'/2');
      info(stalls,tr('Put two items on sale. Villagers buy them even while you are away.'));
      upgrade(stalls,'shop','Open a stall',shops[y.shop]);
      y.orders.slice(0,y.shop).forEach((o,i)=>{
        const row=section(tr(i?'My roadside stall':'My produce stall')+' · '+(o?crop(o.kind)+' × 2':tr('Empty counter')));
        if(!o)return;
        if(o.end>now)wait(row,o.end,tr('Waiting for a buyer'));
        else action(row,'collect',i,tr('Collect payment')+' +'+coin(takings(o)));
      });
      if(y.orders.slice(0,y.shop).includes(null))goods.forEach((price,i)=>{
        const count=i===3?h.eggs:f.stock[i],row=section(crop(i)+' × '+count);
        action(row,'list',i,tr('1 min')+' · +'+coin(price*2+3),count<2);
        action(row,'premium',i,tr('3 min')+' · +'+coin(price*2+6),count<2);
      });
    }else if(page===2){
      const row=section(tr('A rooster and a hen'));
      info(row,tr('Hens in the yard')+' '+h.hens+'/'+TUNE.HENS[h.coop]);
      info(row,crop(3)+' × '+h.eggs+' · '+crop(0)+' × '+f.stock[0]);
      if(!h.hens)info(row,tr('Start with a hen from the hen yard.'));
      else if(h.hens>=TUNE.HENS[h.coop])info(row,tr('Make room in the hen yard first.'));
      else if(!y.rooster)upgrade(row,'rooster','Get a rooster',16);
      else if(y.hatch>now)wait(row,y.hatch,tr('The egg is warm'));
      else if(y.hatch)action(row,'hatch',0,tr('Raise the chick'));
      else{
        info(row,tr('Egg and paddy needed. Ready in 5 minutes.'));
        action(row,'breed',0,tr('Hatch an egg'),!h.eggs||!f.stock[0]);
      }
    }else{
      const row=section(tr('Weekly village cup')+' · '+tr('Medals')+' '+y.medals);
      info(row,tr('Beat the three village teams before Monday at midnight (India time).'));
      const standings=rivals(y).map((score,i)=>[score,['Farmers','Weavers','Traders'][(i+y.week)%3]]);
      standings.push([y.score,'You']);
      standings.sort((a,b)=>b[0]-a[0]).forEach(([score,name],i)=>{
        const line=info(row,(i+1)+'   '+tr(name)+'  ·  '+score);
        line.className=name==='You'?'yearMe':'yearTeam';
      });
      info(row,tr('Each crop earns 1 point. A sale earns 4, crafting 5 and a new hen 8.'));
      if(y.won)info(row,'✓ '+tr('You won this week!'));
      else action(row,'award',0,tr('First prize')+' +'+coin(25),rank(y)!==1);
    }
    button(main,'← '+tr(site?'Back to market':'Back to farm'),()=>switchTo(-1),'yearBack',false,'secondary');
    return true;
  }
  farm.extend({render,reset(){page=-1;},bonus:k=>active()&&preferred(state())===k?1:0,
    harvest(n){if(active()){const y=state();add(y,n);C.meta.after=y;}},
    artKey:now=>active()?weekAt(now):0,
    art(market,box){if(active())scenery(state(),market,box);},
    tick(ui,render){
      if(!active())return;
      if(shownWeek!==state().week){render();return;}
      for(const e of ui.querySelectorAll('[data-until]')){
        const left=Math.ceil((Number(e.dataset.until)-Date.now())/1000);
        if(left<=0){render();return;}
        e.textContent=left+' '+tr('sec');
      }
    }});
  return {state,active};
}
