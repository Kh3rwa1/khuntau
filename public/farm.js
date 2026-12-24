import {seasonAt,weekAt,inSeason,cycle,ribbonMask} from './season-cycle.js';
import {crops, buyers, CAPACITY, REGULAR, PARTNER, readMarket, advanceMarket, demand, offer, sellCrop, marketVisit} from './economy.js';
export {crops};
// Plots 4 to 6 lie in a second row on the village side of the path. Prices rise steeply: every plot is more coins a minute.
export const costs=[0,18,45,120,260,480],PLOTS=costs.length;
// Farm improvements, bought once at the market (a bit each in `tools`).
export const tools=[
  {name:'Iron hoe',cost:60,note:'Crops grow a fifth faster'},      // HOE_X
  {name:'Second bucket',cost:90,note:'One watering reaches every plot'},
  {name:'Bamboo fence',cost:150,note:'Nothing is nibbled: +1 on every harvest'}
];
export const HOE_X=.8,SHEAF_DAY=25,FLAG_FAR=26; // FLAG_FAR: from how far the field is drawn while its harvest flag is up (10 m otherwise); // SHEAF_DAY: sheaves cut in the paddy fields that go into the basket each day (the fields grow back on every load)
const valid=i=>Number.isInteger(i)&&i>=0&&i<crops.length;
const qty=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9?n:0;
const has=(f,t)=>!!(f.tools>>t&1);
// Price the time once at sowing. A Monday rollover never rewrites a plot.
export const growMs=(f,k,now=Date.now())=>Math.round(crops[k].seconds*1000*
  (has(f,0)?HOE_X:1)*(inSeason(seasonAt(now),k)?.8:1));
export const dayNo=(now=Date.now())=>Math.floor((now-new Date(now).getTimezoneOffset()*6e4)/864e5);
// The day a daily limit belongs to. A clock set back opens no new day: the latest day seen stays until the real date
// passes it. A clock that was more than a week ahead is forgiven, and the day's counts are carried over, not emptied.
export function dayOf(saved,now=Date.now()){
  const d=dayNo(now);
  return Number.isSafeInteger(saved)&&saved>d&&saved-d<=7?saved:d;
}
// A daily counter {d,n} as it stands today: kept for its own day (or carried from a far-future day), else empty.
export function daily(raw,now=Date.now()){
  const d=dayOf(raw?.d,now);
  return {d,n:Number.isSafeInteger(raw?.d)&&(raw.d===d||raw.d>d)?qty(raw.n):0};
}
export function readFarm(raw,now=Date.now()){
  const bag=key=>crops.map((_,i)=>qty(raw?.[key]?.[i]));
  const plots=[null],f={market:readMarket(raw?.market,now),coins:qty(raw?.coins),stock:bag('stock'),seeds:bag('seeds'),plots,
    tools:Number.isInteger(raw?.tools)&&raw.tools>0?raw.tools&(1<<tools.length)-1:0,reap:daily(raw?.reap,now)};
  if(Array.isArray(raw?.plots))for(let i=0;i<Math.min(PLOTS,raw.plots.length);i++){
    const p=raw.plots[i];
    plots[i]=p&&valid(p.kind)&&Number.isSafeInteger(p.end)&&p.end>0?
      {kind:p.kind,end:Math.min(p.end,now+crops[p.kind].seconds*1000),wet:p.wet===true}:null;
  }
  // Retain the first harvest and sale even after selling everything or changing days.
  if(raw?.picked===true || f.stock.some(Boolean) || qty(raw?.reap?.n))f.picked=true;
  if(raw?.sold===true)f.sold=true;
  if(raw?.gift)f.gift=daily(raw.gift,now);
  return f;
}
// Sheaves from the paddy fields: at most SHEAF_DAY a day reach the basket. Returns how many did.
export function reap(f,n,now=Date.now()){
  f.reap=daily(f.reap,now);
  const got=Math.max(0,Math.min(qty(n),SHEAF_DAY-f.reap.n,1e9-f.stock[0]));
  f.reap.n+=got;f.stock[0]+=got;if(got)f.picked=true;return got;
}
export function trade(f,action,i,k,now=Date.now(),wanted=-1){
  if(!Number.isInteger(i)||i<0)return false;
  const p=f.plots[i],crop=valid(i);
  switch(action){
    case 'sell':
    case 'sellOne':
      return crop && sellCrop(f,i,action==='sell'?f.stock[i]:1,wanted);
    case 'buy':
      if(!crop||!i||f.coins<crops[i].seed||f.seeds[i]>=1e9)return false;
      f.coins-=crops[i].seed;f.seeds[i]++;break;
    case 'expand':
      if(i!==f.plots.length||i>=PLOTS||f.coins<costs[i])return false;
      f.coins-=costs[i];f.plots.push(null);break;
    case 'tool':
      if(i>=tools.length||has(f,i)||f.coins<tools[i].cost)return false;
      f.coins-=tools[i].cost;f.tools|=1<<i;break;
    case 'plant':
      if(p!==null||!valid(k)||(k&&!f.seeds[k]))return false;
      if(k)f.seeds[k]--;
      f.plots[i]={kind:k,end:now+growMs(f,k,now),wet:false};break;
    case 'water':{
      const wet=q=>{if(!q||q.wet||now>=q.end)return false;q.wet=true;q.end-=Math.floor(crops[q.kind].seconds*1000/3);return true;};
      if(!wet(p))return false;
      if(has(f,1))f.plots.forEach(wet);   // the second bucket: the other plots get theirs on the same walk
      break;}
    case 'harvest':{
      if(!p||now<p.end)return false;
      const n=crops[p.kind].yield+(has(f,2)?1:0);
      if(f.stock[p.kind]+n>1e9)return false;
      f.stock[p.kind]+=n;f.plots[i]=null;f.picked=true;break;}
    default:return false;
  }
  return true;
}

export const ROW2=[-5.3,-.9];
// The big button opens a panel on touch-down; the click that ends that same touch would land on whatever panel button is now
// under the thumb (with more rows in the market that was 'Give' or 'Buy'). A click is ignored until a new touch has begun.
export function ghostGuard(ui){
  let fresh=false;
  addEventListener('pointerdown',()=>{fresh=false;},true);
  ui.addEventListener('click',e=>{if(fresh&&e.detail){e.stopPropagation();e.preventDefault();}},true);
  const show=ui.showModal.bind(ui);
  ui.showModal=()=>{fresh=true;show();};
}
// How far along a crop is: 0 sprout, 1 young, 2 tall, 3 ripe.
export const stage=(p,now)=>now>=p.end?3:Math.min(2,Math.max(0,2-Math.floor((p.end-now)/(crops[p.kind].seconds*1000/3))));
// The beds and produce counter each share one instanced draw, only near the player.
// A planted border and a rail for the four festival ribbons. Share the plot
// instance buffer so there are no extra materials or draw calls on phones.
function border(box,s,ribbons){
  const x=2.67;
  for(let i=0;i<5;i++){
    const z=-.58-i*.43, h=.67+Math.sin(i*2)*.13;
    if(s.id==='harvest'){
      for(let j=-1;j<=1;j++)box(x,h/2,z+j*.04,.105,h,.11,j?0xe6ac42:0xffda70,j*.33);
      box(x,h*.47,z,.25,.084,.245,0xaa4120);
    }else{
      const reed=s.id==='monsoon', col=reed?0x268552:0x739035;
      for(const j of [-1,1])box(x+j*.07,h*.3,z,.047,h*.61,.09,col,-j*.4);
      box(x,h*.5,z,.033,h,.04,col);
      if(reed)box(x,h,z,.085,.28,.08,0x80391f);
      else {
        box(x,h,z,.24,.24,.12,s.id==='winter'?0xffdb32:0xf24a23,.785);
        box(x,h,z,.1,.1,.145,0xffef99);
      }
    }
  }
  if(!ribbons)return;
  for(const z of [-2.5,-.6])box(x,1,z,.065,2,.065,0x986232);
  box(x,1.93,-1.55,.07,.07,2.08,0xdeb473);
  cycle.forEach(({colour},i)=>{
    if(!(ribbons & (1<<i)))return;
    const z=-2.25+i*.47;
    box(x,1.63,z,.05,.57,.34,colour);
    box(x,1.48,z,.06,.05,.35,0xffefbd);
    box(x,1.29,z,.05,.15,.18,colour);
  });
}

function scenery(C,pos,market){
  const T=C.THREE,mesh=new T.InstancedMesh(new T.BoxGeometry(),C.Mat({roughness:1}),market?304:832);
  const m=new T.Object3D(),colour=new T.Color();
  mesh.position.copy(pos);mesh.rotation.y=market?C.market.rot:Math.atan2(-pos.x,-pos.z);
  mesh.visible=false;mesh.frustumCulled=false;mesh.receiveShadow=true;C.scene.add(mesh);
  let n=0;
  function box(x,y,z,w,h,d,col,tilt=0){
    m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.z=tilt;m.updateMatrix();
    mesh.setMatrixAt(n,m.matrix);mesh.setColorAt(n++,colour.setHex(col));
  }
  function paint(f,now,baskets,extras){
    n=0;
    const season=seasonAt(now);
    if(market){
      for(const x of [-1.38,1.38])box(x,1.22,-.75,.095,2.44,.095,0x704025);
      for(let i=0;i<11;i++){
        const col=i%2?season.colour:0xffedbe,x=(i-5)*.29;
        box(x,2.35,-.75,.29,.09,1.54,col);box(x,2.2,0,.29,.26,.05,col);
      }
      box(0,.48,-.74,2.78,.95,.92,0x955633);
      box(0,.98,-.74,2.95,.1,1.08,0xe3b878);
      crops.forEach((c,i)=>{
        const x=(i-1)*.9, shipped=f.market.supplied[i];
        // Fill each tray from the bottom up, lifting it into the woven
        // baskets once the village has built them. No extra draw calls.
        for(let j=0;j<f.market.stock[i];j++){
          const layer=j<9?0:1, slot=j%9;
          const dx=(slot%3-1)*.2, dz=(Math.floor(slot/3)-1)*.2;
          box(x+dx,(baskets?1.39:1.14)+layer*.17,-.72+dz,.19,.19,.2,c.colour,dx*.8);
        }
        box(x,1.06,-.28,.87,.13,.06,0x603c26);
        if(shipped>=REGULAR){
          box(x,1.98,-.08,.25,.32,.04,0x268972);
          box(x,1.87,-.08,.18,.18,.04,0x268972,.785);
          box(x,1.98,-.05,.13,.13,.03,shipped>=PARTNER?0xffcc40:0xf9edd2,.785);
        }
      });
    }else{
      border(box,season,ribbonMask(C.meta.gatherings));
      let ready=false;
      for(let i=0;i<PLOTS;i++){
        // three beds as before, three more in a second field beside them (ROW2: its middle, in the field's own metres)
        const x=(i%3-1)*1.62+(i<3?0:ROW2[0]),zc=i<3?-1.4:ROW2[1],p=f.plots[i],bz=zc;
        if(p===undefined&&i>=Math.max(3,f.plots.length+1))continue;   // the second row appears one plot at a time
        box(x,.08,bz,1.53,.16,2.55,p===undefined?0x8e874c:p?.wet?0x53321f:0x97532e);
        for(const side of [-1,1])box(x+side*.72,.19,bz,.08,.14,2.56,0xd29d5e);
        if(p===undefined)continue;
        for(let j=0;j<4;j++)box(x,.17,zc+.9-j*.6,1.36,.10,.29,p?.wet?0x4a2c1c:0x704028);
        if(!p)continue;
        // four stages you can tell apart from the path: sprout, young, tall and green, ripe in the crop's own colour
        const st=stage(p,now),k=p.kind,ripe=st===3;
        if(ripe)ready=true;
        const h=st===0?.13:k===1?[0,.42,.95,1.15][st]:k===2?[0,.2,.24,.24][st]:[0,.3,.62,.7][st];
        const stem=ripe&&!k?0xc49436:ripe&&k===2?0x7d8a3a:0x5f942f,leaf=ripe&&!k?0xd8b24a:ripe&&k===2?0x9aa544:0x85b443;
        for(let j=0;j<12;j++){
          const a=x+(j%3-1)*.43,z=zc+.9-Math.floor(j/3)*.6;
          box(a,.2+h/2,z,st?.06:.04,h,st?.06:.04,stem);
          if(k===2&&st){   // pumpkin: broad leaves low over the bed, the fruit on the ground
            for(const side of [-1,1])box(a+side*.13,.2+h,z,.24+st*.03,.03,.22+st*.03,leaf,-side*.22);
            if(st>1)box(a,ripe?.38:.29,z+.02,ripe?.36:.16,ripe?.28:.14,ripe?.36:.16,ripe?crops[2].colour:0x8fae3c,.2);
          }else{
            for(const side of [-1,1])box(a+side*(st?.083:.05),.2+h*.58,z,st?.075:.05,h*.55,st?.12:.07,leaf,-side*.65);
            if(k===1&&st>1){   // maize: a second pair of leaves, the cob at the stalk, a tassel when ripe
              for(const side of [-1,1])box(a-side*.1,.2+h*.82,z,.07,h*.3,.1,leaf,side*.8);
              box(a+.07,.2+h*.55,z,.09,ripe?.3:.18,.09,ripe?crops[1].colour:0xa9c95a,-.3);
              if(ripe)box(a,.2+h+.08,z,.05,.2,.05,0xe9d28a);
            }else if(!k&&st>1)box(a+.05,.2+h+.04,z,ripe?.15:.08,ripe?.28:.2,ripe?.14:.08,ripe?crops[0].colour:0x9dbb4f,ripe?.75:.2);   // paddy: the head fills, turns gold and bows
          }
        }
      }
      // a harvest flag at the corner of the field: up while anything is ripe, so you can tell from the village
      box(-2.75,1.1,-2.5,.07,2.2,.07,0xb98a4e);
      if(ready){box(-2.48,2.02,-2.5,.5,.3,.04,0xffd23c);box(-2.48,1.84,-2.5,.5,.06,.045,0xc8372d);}
      if(f.tools&2){box(2.62,.17,-.1,.3,.3,.3,0x8b8f96);box(2.62,.34,-.1,.34,.03,.34,0x6c7078);}   // the second bucket
      if(f.tools&4){   // the bamboo fence: posts and two rails round three sides, open toward the village path
        const rail=(x0,z0,x1,z1)=>{
          const len=Math.hypot(x1-x0,z1-z0),nn=Math.round(len/1.1);
          for(let k=0;k<=nn;k++)box(x0+(x1-x0)*k/nn,.42,z0+(z1-z0)*k/nn,.07,.84,.07,0xc9a25e);
          for(const y of [.36,.7])box((x0+x1)/2,y,(z0+z1)/2,x0===x1?.04:len,.05,z0===z1?.04:len,0xd9b574);
        };
        const x0=f.plots.length>3?ROW2[0]-3.1:-2.95;
        rail(x0,-2.95,2.95,-2.95);rail(x0,-2.95,x0,.7);rail(2.95,-2.95,2.95,.7);
      }
      mesh.userData.ready=ready;
    }
    for(const x of extras)x.art?.(market,box);
    mesh.count=n;mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;
  }
  return {mesh,paint};
}

// A sprig of paddy, a maize cob and a pumpkin on the three market trays.
const cropIcons=[
  '<path fill="none" stroke="#9ec76d" stroke-width="3" d="M7 35 Q9 15 31 5 M9 29 Q7 15 4 13 M11 24 Q18 20 29 26"/><g fill="#ffcf5c" transform="rotate(34 21 16)"><ellipse cx="15" cy="11" rx="3" ry="6"/><ellipse cx="15" cy="24" rx="3" ry="6"/><ellipse cx="24" cy="8" rx="3" ry="6"/><ellipse cx="24" cy="21" rx="3" ry="6"/><ellipse cx="31" cy="15" rx="3" ry="6"/></g>',
  '<g transform="rotate(30 20 20)"><rect x="11" y="3" width="18" height="30" rx="9" fill="#ffd660"/><path stroke="#d49028" stroke-width="1.6" d="M17 5V27 M23 5V27 M12 10H28 M11 16H29 M11 22H29"/><path fill="#97c86a" d="M21 37Q5 32 5 13Q20 20 21 37"/><path fill="#5fa46e" d="M20 37Q33 33 35 14Q19 20 20 37"/></g>',
  '<path fill="#a6ce61" d="M18 15Q18 3 13 3Q23 2 23 12Q27 3 36 7Q33 15 18 15"/><rect x="2" y="12" width="36" height="23" rx="12" fill="#ee7635"/><rect x="7" y="11" width="26" height="25" rx="12" fill="#ffa036"/><ellipse cx="20" cy="24" rx="6" ry="13" fill="#ffc253"/>'
].map(body=>'<svg viewBox="0 0 40 40" aria-hidden="true">'+body+'</svg>');

// more: other places the pause menu's directory can show the way to ({title,pos(),near,ok()}), after the farm, the market and the house
export function villageFarm(C,S,tr,door,more=[]){
  const {THREE:T,$,game}=C, f=readFarm(C.meta.farm);
  const [x,z]=C.market.produce,[fx,fz]=C.market.farm;
  const sites=[new T.Vector3(fx,0,fz),new T.Vector3(x,0,z)];
  const art=sites.map((p,i)=>scenery(C,p,i)),titles=['My farm','Produce market'];
  const ui=document.createElement('dialog');
  ui.id='farmPanel';
  ui.innerHTML=`<style>
  #farmPanel{box-sizing:border-box;width:min(410px,94vw);max-height:88dvh;overflow:auto;margin:auto;background:#fff1d0;color:#4a1f0c;border:1px solid #dba660;border-radius:21px;padding:16px;pointer-events:auto;touch-action:pan-y;font:600 15px/1.35 var(--font-ui)}
  #farmPanel::backdrop{background:rgba(255, 205, 96, .55)}
  #farmPanel header,#farmPanel section{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
  #farmPanel h2{text-shadow:none;font:400 24px var(--font-display);margin:0}
  #farmPanel section{padding:12px 0;border-top:1px solid rgba(190, 92, 24, .3)}
  #farmPanel section b{width:100%}
  #farmPanel button{font:700 14px var(--font-ui);cursor:pointer;min-height:43px;border:0;padding:9px 12px;border-radius:12px;background:#ffce70;color:#2a160e;flex:auto}
  #farmPanel #marketEvent{width:100%;margin-bottom:10px;color:#4a1f0c;background:#ffc2d4;border:2px solid #ff7fa6}
  #farmPanel button:disabled{background:#ffe7b8;color:#4a1f0c;cursor:default}
  #farmPanel small{color:#4a1f0c;font-size:14px}
  #farmPanel footer{display:flex;gap:8px;margin-top:12px}
  #farmPanel footer button:last-child{background:#fff3d8}
  #farmPanel output{display:block;color:#a63608;margin-top:8px}
  #farmPanel{scroll-padding-top:72px}
  #farmPanel .farmTop{position:sticky;top:-16px;background:#fff1d0;padding:12px 0 6px;z-index:1;margin-top:-12px}
  #farmPanel header b{color:#741a05;font-size:17px}
  #farmPanel p{margin:3px 0 10px;color:#4a1f0c;font-size:14px}
  #farmPanel output:empty{display:none}
  #farmPanel .marketCard{display:grid;grid-template-columns:auto 1fr auto;gap:6px 10px;background:#fff1d0;border:1px solid rgba(190, 92, 24, .25);padding:10px 11px;border-radius:14px;margin:8px 0}
  #farmPanel .marketCard svg{height:36px;width:36px;display:block}
  #farmPanel .marketCard b{font-size:17px;line-height:1.2}
  #farmPanel .quote{font-size:14px;text-align:right;line-height:1.2}
  #farmPanel .quote.up{color:#1f6b2e}
  #farmPanel .quote.down{color:#a63608}
  #farmPanel .marketCard small{display:block;font-size:13px}
  #farmPanel .shelf{grid-column:1/-1;display:flex;gap:9px;align-items:center}
  #farmPanel .marketCard .tray{height:6px;background:#fff8e4;border-radius:8px;overflow:hidden;flex:1}
  #farmPanel .tray i{display:block;height:100%;background:#f1c066;border-radius:8px}
  #farmPanel .marketCard .buyer,#farmPanel .saleBtns{grid-column:1/-1}
  #farmPanel .saleBtns{display:flex;gap:6px;flex-wrap:wrap}
  #farmPanel .saleBtns button{padding:7px;white-space:nowrap}
  #farmPanel .saleBtns .secondary:not(:disabled){background:#ffefc9}
  #farmPanel details{margin:8px 0 12px;font-size:14px;color:#4a1f0c}
  #farmPanel summary{cursor:pointer;padding:7px 0;color:#a63608;font-weight:700}
  #farmPanel .rates{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:2px 0 10px}
  #farmPanel .rates small{grid-column:1/-1}
  #farmPanel .rates span{padding:4px;border-radius:8px;color:#4a1f0c;background:rgba(214, 104, 24, .09);font-size:14px;text-align:center}
  #farmPanel .rates .up{color:#1f6b2e}
  @media(min-width:660px) and (max-height:520px){
    #farmPanel{width:min(850px,96vw);padding:12px 16px;max-height:94dvh}
    #farmPanel .farmTop{top:-12px}
    #farmPanel .trays{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}
    #farmPanel .marketCard{align-content:start;margin:0;gap:6px;padding:8px}
    #farmPanel .marketCard svg{height:26px;width:26px}
    #farmPanel .marketCard b{font-size:15px}
    #farmPanel .marketCard .quote{font-size:13px}
    #farmPanel .saleBtns button{padding:6px;font-size:13px}
  }
  #farmPanel .page[hidden]{display:none} #farmPanel .ptabs{margin:2px 0 8px} #farmPanel .ptabs button{flex:0 1 auto;background:rgba(214,104,24,.13);box-shadow:none} #farmPanel .ptabs button.on{background:#ffb347} #farmPanel summary{display:none} #farmPanel details p{margin:0 0 8px}
  @media(orientation:landscape) and (max-height:540px){
    #farmPanel header{flex-wrap:nowrap} #farmPanel header h2{flex:1;white-space:nowrap} #farmPanel header b{white-space:nowrap} #farmPanel header footer{margin:0;flex:none} #farmPanel header footer button{padding:7px 12px;min-height:40px;white-space:nowrap}
    #farmPanel p{margin:0 0 6px} #farmPanel .ptabs{flex-wrap:nowrap;margin-bottom:6px} #farmPanel .ptabs button{min-height:40px;padding:5px 12px;white-space:nowrap} #farmPanel .ptabs #marketEvent{width:auto;margin:0 0 0 auto;flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;background:#ffc2d4} #farmPanel:is([data-page=m1],[data-page=m2],[data-page=m3])>p{display:none} #farmPanel section{border:0;padding:8px 0;align-content:start}
    #farmPanel .pplots{display:grid;grid-template-columns:repeat(3,1fr);gap:8px} #farmPanel .pplots section{display:grid;gap:6px;padding:10px;border-radius:14px;background:rgba(214,104,24,.08)}
    #farmPanel .p1{display:grid;grid-template-columns:1fr 1.15fr;gap:0 18px} #farmPanel{max-height:97dvh} #farmPanel .marketCard{gap:4px 6px} #farmPanel .p1 section{padding:4px 0} #farmPanel .p1 section:last-child{display:none} #farmPanel .p1 section:has(#order0){grid-column:2;grid-row:1/9;display:grid;grid-template-columns:1fr auto;gap:7px 10px} #farmPanel .p1 section:has(#order0)>b{grid-column:1/-1} #farmPanel .p1 button{padding:6px 10px;min-height:40px} #farmPanel .p2 section{display:grid;grid-template-columns:1fr minmax(118px,auto) 1fr minmax(118px,auto);gap:7px 10px} #farmPanel .p2 section>b{grid-column:1/-1} #farmPanel .p2 section b+button,#farmPanel .p2 #expandPlot{grid-column:span 2} #farmPanel .p2 button{padding:6px 8px;min-height:40px}
    #farmPanel .page small{font-size:13px;line-height:1.25}
  }
  #farmPanel #yearTabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:12px}
  #farmPanel #yearOpen{background:linear-gradient(115deg,#ffde94,#efac53);width:100%;margin:0 0 12px}
  #farmPanel #yearBack{width:100%;margin-top:10px}
  #farmPanel #yearTabs~section{display:flex;gap:8px;background:rgba(214, 104, 24, .04);padding:12px;border:1px solid #dba66048;border-radius:14px;margin:8px 0}
  #farmPanel #yearTabs~section small{display:block;width:100%;font-size:14px;line-height:1.45}
  #farmPanel .yearMe,#farmPanel .yearTeam{background:#fff8e4;padding:7px 12px;border-radius:8px}
  #farmPanel .yearMe{background:#ffce70;color:#2a160e}
  #farmPanel #yearTabs button.secondary{background:#ffe7b8;color:#4a1f0c}
  </style><div class="farmTop"><header><h2></h2><b></b></header><output aria-live="polite"></output></div><p></p><main></main><footer></footer>`;
  document.body.append(ui);
  let site=0,route=null,next=0,stamp='',timer=0,shownWeek;
  const extras=[];   // livestock.js adds rows to the two panels: {market(ctx),field(ctx)}
  const el=q=>ui.querySelector(q),coins=()=>f.coins+' '+tr('coins');
  // Hold the displayed terms while a panel is open. Background events are
  // applied at close, so a moving price never changes a tap in flight.
  let wanted=-1,baskets=false,lastTrade=null;
  const waiting=[];
  // Another tab may have sold crops since we loaded. Do not let an NPC
  // transaction in this tab write an older player balance over that save.
  let otherTab=false;
  addEventListener('storage',e=>{if(e.key==='khuntau-meta'||e.key===null)otherTab=true;});
  let marketWeek;
  function paintMarket(){
    const now=Date.now();
    marketWeek=weekAt(now);
    art[1].paint(f,now,baskets,extras);
  }
  function setBaskets(on){
    if(baskets!==on){baskets=on;paintMarket();}
  }
  function settleMarket(now){
    if(ui.open)return;
    let changed=advanceMarket(f.market,now);
    for(const delivery of waiting){
      const receipt=marketVisit(f.market,delivery);
      if(receipt){lastTrade=receipt;changed=true;}
    }
    waiting.length=0;
    if(!changed)return;
    paintMarket();
    // No network backup per shopper. Normal player saves include this stock.
    if(!otherTab){C.meta.farm=f;C.saveMeta();}
  }
  function visitMarket(delivery){
    waiting.push(delivery);
    settleMarket(Date.now());
  }
  const demandNotes=['Families are buying rice for supper.','Hot days bring more buyers for maize.','The kitchen needs pumpkin for soup.'];
  function marketNote(){
    if(wanted!==-1 && offer(f.market,wanted,1,wanted).high)return tr(demandNotes[wanted]);
    if(lastTrade)return tr(lastTrade.amount>0?'Rice delivery':'A neighbour bought')+' · '+tr(crops[lastTrade.item].name)+' × '+Math.abs(lastTrade.amount);
    return tr('Prices fall as the trays fill. Sell one or see the total for the whole basket.');
  }
  function part(row,tag,text,cls){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text)node.textContent=text;
    row.append(node);
    return node;
  }
  function marketRows(main){
    const trays=part(main,'div','','trays'),m=f.market;
    crops.forEach((c,i)=>{
      const n=f.stock[i],sold=m.supplied[i],stock=m.stock[i];
      const {unit,total,base}=offer(m,i,n,wanted);
      const row=part(trays,'div','','marketCard');
      row.id='cropQuote'+i;
      row.innerHTML=cropIcons[i];
      const name=part(row,'div');
      part(name,'b',tr(c.name));part(name,'small',tr('Basket')+' × '+n);
      const quote=part(row,'div',tr('Next item')+' · '+unit+' '+tr('coins'),'quote'+(unit>base?' up':unit<base?' down':''));
      part(quote,'div',unit>base?'↑ '+tr('High demand'):unit<base?'↓ '+tr('Surplus'):tr('Normal price'));
      const shelf=part(row,'div','','shelf');
      part(shelf,'small',tr('Market stock')+' '+stock+'/'+CAPACITY);
      const bar=part(shelf,'div','','tray');
      part(bar,'i').style.width=stock/CAPACITY*100+'%';
      const tier=sold>=PARTNER?tr('Partner'):sold>=REGULAR?tr('Regular buyer'):tr('Supplied');
      part(row,'small',tr(buyers[i])+' · '+tier+(sold>=PARTNER?'':' '+sold+'/'+(sold>=REGULAR?PARTNER:REGULAR)),'buyer');
      const actions=part(row,'div','','saleBtns');
      button(actions,tr('Sell one')+' +'+unit,()=>act('sellOne',i),'sellOne'+i,!n||f.coins+unit>1e9,'secondary');
      button(actions,tr('Sell all')+' +'+total,()=>act('sell',i),'sell'+i,!n||f.coins+total>1e9);
      if(i)button(actions,tr('Buy seed')+' −'+c.seed,()=>act('buy',i),'buy'+i,f.coins<c.seed||f.seeds[i]>=1e9,'secondary');
    });
    const help=part(main,'details');
    part(help,'summary',tr('How prices and buyers change'));
    part(help,'p',tr('The bars show market stock. Villagers shop here and bring in rice. Each sale fills a tray. Later units can earn less.'));
    part(help,'p',tr('Buyers take one item every two minutes. Supply 8 to double their demand. At 20 they pay at least the normal price, even in a surplus.'));
    part(help,'p',tr('Normal prices')+' · '+crops.map(c=>tr(c.name)+' '+c.price).join(' · '));
    part(help,'p',tr('Wet weather favours pumpkin, heat favours maize and nights favour paddy. Orders keep their promised price.'));
  }
  function farmRates(main){
    const row=part(main,'div','','rates');
    part(row,'small',tr('Market now'));
    crops.forEach((c,i)=>{
      const {unit}=offer(f.market,i,1,wanted);
      part(row,'span',tr(c.name)+' '+unit+(unit>c.price?' ↑':unit<c.price?' ↓':''),unit>c.price?'up':'');
    });
  }
  function save(){
    const previous=C.meta.farm;
    C.meta.farm=f;
    if(!C.saveMeta()){C.meta.farm=previous;return false;}
    C.backupProgress();stamp='';
    for(const x of extras)x.saved?.();
    return true;
  }
  function sheaves(n){
    const before={...f,stock:f.stock.slice()};
    const got=n>0?reap(f,n):0;
    if(got&&!save()){restore(before);return -1;}
    return got;
  }
  const places=[...sites.map((p,i)=>({title:titles[i],pos:()=>p})),{title:'My house',pos:()=>door},...more];
  function guide(i){
    route=route===i?null:i;
    if(route!==null)C.track?.('dir.way');
    if(route!==null&&game.menuOpen)C.closePause();
    else if(game.menuOpen)labels();
  }
  function labels(){
    $('farmGuide').hidden=!S.on;
    $('farmBalance').textContent=coins();
    places.forEach((place,i)=>{
      if(place.directory===false)return; // a destination chosen inside the neighbours book
      const btn=$('farmGo'+i);
      if(place.note)btn.title=tr(place.note);
      btn.hidden=i===2?!!S.inside:!!place.ok&&!place.ok();
      btn.textContent=tr(place.title)+(!i&&f.plots.some(p=>p&&Date.now()>=p.end)?' · '+tr('Ready'):'');
      btn.classList.toggle('on',route===i);
      btn.onclick=()=>guide(i);
    });
  }
  function button(parent,text,fn,id,disabled=false,cls=''){
    const b=document.createElement('button');b.type='button';b.textContent=text;b.id=id;
    b.onclick=fn;b.disabled=disabled;b.className=cls;parent.append(b);
  }
  function restore(before){
    for(const key of Object.keys(f))if(!(key in before))delete f[key];
    Object.assign(f,before);
  }
  const bonus=k=>extras.reduce((n,x)=>n+(x.bonus?.(k)||0),0);
  function act(op,i,k){
    const before=JSON.parse(JSON.stringify(f));
    if(!trade(f,op,i,k,Date.now(),wanted))return;
    const year=C.meta.after;
    if(op==='harvest'){
      const kind=before.plots[i].kind;
      f.stock[kind]+=bonus(kind);
      if(f.stock[kind]>1e9){restore(before);return;}
      for(const x of extras)x.harvest?.(f.stock[kind]-before.stock[kind]);
    }
    if(!save()){C.meta.after=year;restore(before);el('output').textContent=tr('Could not save. Try again.');return;}
    C.sfx.thud?.(.45);C.track?.('farm.'+(op==='sellOne'?'sell':op));
    const delta=f.coins-before.coins;
    el('output').textContent=delta?(delta>0?'+':'')+delta+' '+tr('coins'):tr(op==='harvest'?'Stored in your basket':op==='water'?'Watered':'Planted');
    if(op==='sell'||op==='sellOne'){
      lastTrade=null;
      paintMarket();
      const from=before.market.supplied[i],to=f.market.supplied[i];
      if(from<PARTNER&&to>=PARTNER)el('output').textContent+=' · '+tr(buyers[i])+' · '+tr('Partner');
      else if(from<REGULAR&&to>=REGULAR)el('output').textContent+=' · '+tr(buyers[i])+' · '+tr('Regular buyer');
    }
    render();
  }
  function render(){
    const now=Date.now(),main=el('main');main.replaceChildren();
    const season=seasonAt(now);
    shownWeek=weekAt(now);
    el('header b').textContent=coins();
    el('p').textContent=site?marketNote():tr('Water once to grow faster. Rain waters your plots too.');
    const section=title=>{
      const row=document.createElement('section'),b=document.createElement('b');b.textContent=title;
      row.append(b);main.append(row);return row;
    };
    for(const x of extras)if(x.render?.({main,site,section,button,render,el}))return;
    if(site){
      for(const x of extras)x.notice?.(main,button);
      marketRows(main);
      const n=f.plots.length;
      if(n<PLOTS)button(main,tr('Unlock plot')+' '+(n+1)+'  −'+costs[n],()=>act('expand',n),'expandPlot',f.coins<costs[n]);
    }else{
      const fast=season.id==='harvest'?tr('All crops'):tr(crops[season.crop].name);
      const title=tr(season.name)+' · '+fast+' · '+tr('20% less growing time');
      const book=extras.find(x=>x.calendar);
      if(book)button(main,title+'  →',book.calendar,'farmCalendar',false,'secondary');
      else part(main,'p',title);
      farmRates(main);
      f.plots.forEach((p,i)=>{
        const row=section(tr('Plot')+' '+(i+1)+(p?' · '+tr(crops[p.kind].name):' · '+tr('Plant seed')));row.dataset.plots=1;
        if(!p){
          crops.forEach((c,k)=>button(row,(inSeason(season,k)?'★ ':'')+tr(c.name)+(k?' × '+f.seeds[k]:' · '+tr('Free'))+' · '+Math.round(growMs(f,k,now)/1000)+' '+tr('sec'),()=>act('plant',i,k),'plant'+i+'-'+k,!!k&&!f.seeds[k]));
        }else if(now>=p.end){
          button(row,tr('Harvest')+'  +'+(crops[p.kind].yield+(f.tools&4?1:0)+bonus(p.kind)),()=>act('harvest',i),'harvest'+i);
        }else{
          const t=document.createElement('small');t.dataset.plot=i;row.append(t);
          button(row,tr(p.wet?'Watered':'Water'),()=>act('water',i),'water'+i,p.wet);
        }
      });
    }
    for(const x of extras)x[site?'market':'field']?.({f,section,button,main,tr,render,say:t=>{el('output').textContent=t;}});
    const bag=section(tr('Basket'));
    bag.append(crops.map((c,i)=>tr(c.name)+' '+f.stock[i]).join(' · '));
    const seeds=document.createElement('small');
    seeds.textContent=tr('Seeds')+' · '+crops.slice(1).map((c,i)=>tr(c.name)+' '+f.seeds[i+1]).join(' · ');bag.append(seeds);
    paging(main);
    countdown();
  }
  // One page at a time with tabs: the market was three screens of scrolling on a phone held sideways.
  let page=0;
  function paging(main){
    const all=[...main.children],own=q=>all.find(n=>n.matches(q)||n.querySelector(q)),buys=site?own('#tool0'):null,help=own('details'),pages=[];
    if(help)help.open=true;
    if(site){
      const plot=own('#expandPlot'),i=all.indexOf(own('.trays'));
      if(buys&&plot)buys.append(plot);
      pages.push(['Crops',[own('.trays')]],['Orders today',all.filter((n,k)=>k>i&&![buys,help,plot].includes(n))],['For the farm',[buys||plot]],['?',[help]]);
    }else{
      const plots=all.filter(n=>n.dataset.plots),rest=all.filter(n=>!n.dataset.plots);
      for(let i=0;i<plots.length;i+=3)pages.push([tr('Plot')+' '+(i+1)+(plots.length>i+1?'–'+Math.min(i+3,plots.length):''),plots.slice(i,i+3)]);
      pages.push(['Market now',rest]);
    }
    const tabs=document.createElement('div');tabs.className='ptabs';main.prepend(tabs);
    const boxes=pages.map(([name,nodes],i)=>{
      const box=part(main,'div','','page p'+(site?i:nodes[0]?.dataset.plots?'plots':'now')),b=document.createElement('button');
      box.append(...nodes.filter(Boolean));b.type='button';b.textContent=tr(name);if(name==='?')b.ariaLabel=tr('How prices and buyers change');
      b.onclick=()=>show(i);tabs.append(b);return box;
    });
    const news=own('#marketEvent');if(news)tabs.append(news);
    const show=i=>{page=i;ui.dataset.page=(site?'m':'f')+i;boxes.forEach((n,k)=>{n.hidden=k!==i;tabs.children[k].className=k===i?'on':'';});};
    show(page<boxes.length?page:0);
  }
  function countdown(){
    if(shownWeek!==weekAt()){render();return;}
    for(const x of extras)x.tick?.(ui,render);
    for(const t of ui.querySelectorAll('[data-plot]')){
      const left=Math.ceil((f.plots[t.dataset.plot].end-Date.now())/1000);
      if(left<=0){render();return;}
      t.textContent=left+' '+tr('sec');
    }
  }
  function close(){
    clearInterval(timer);ui.close();S.act=false;settleMarket(Date.now());
    if(S.mode==='farm'){S.mode='walk';S.lock=.25;}
  }
  function open(i){
    if(ui.open)return;
    settleMarket(Date.now());wanted=demand(C.weather);
    for(const x of extras)x.reset?.();
    S.mode='farm';site=i;page=0;route=null;C.track?.(i?'farm.market':'farm.open');
    el('h2').textContent=tr(titles[i]);el('output').textContent='';
    const foot=el('footer');foot.replaceChildren();
    if(innerHeight<=540&&innerWidth>innerHeight)el('header').append(foot);else ui.append(foot);   // sideways the two buttons sit in the head
    button(foot,'→ '+tr(titles[1-i]),()=>{close();guide(1-i);},'farmRoute');
    button(foot,tr('Close'),close,'farmClose');
    render();ui.showModal();$('farmClose').focus({preventScroll:true});ui.scrollTop=0;timer=setInterval(countdown,350);
  }
  ui.oncancel=e=>{e.preventDefault();close();};
  ghostGuard(ui);
  addEventListener('keydown',e=>{if(ui.open&&ui.contains(e.target)){e.stopImmediatePropagation();if(e.code==='Escape'){e.preventDefault();close();}}},true);
  function action(p){
    const i=sites.findIndex((v,i)=>p.distanceTo(v)<(i?2.25:3));
    if(i>=0)return {label:i?'TRADE':'FARM',text:titles[i],go:()=>open(i)};
  }
  function update(){
    if (route===2 && S.inside) route=null;
    const now=Date.now(),p=game.p.pos;
    if (route>2 && !S.inside && p.distanceTo(places[route].pos())<places[route].near) route=null; // arrived: the big button offers it now
    art.forEach((a,i)=>a.mesh.visible=!S.inside&&p.distanceTo(sites[i])<(i?16:a.mesh.userData.ready?FLAG_FAR:10));
    if(marketWeek!==weekAt(now)){next=now;paintMarket();}
    if(now<next&&stamp)return;
    next=now+500;
    settleMarket(now);
    if(C.weather.rain>.2){
      let changed=false;
      f.plots.forEach((_,i)=>{if(trade(f,'water',i,null,now))changed=true;});
      if(changed){save();if(ui.open)render();}
    }
    // a clock set back while the game is open: no crop waits longer than its own growing time
    for(const q of f.plots)if(q&&q.end>now+crops[q.kind].seconds*1000)q.end=now+crops[q.kind].seconds*1000;
    const key=f.tools+'|'+f.plots.map(p=>p?p.kind+':'+p.wet+':'+stage(p,now):'-').join(',');
    const view=marketWeek+'|'+key+'|'+extras.map(x=>x.artKey?.(now)).join();
    if(view!==stamp){art[0].paint(f,now,false,extras);stamp=view;}
  }
  paintMarket();
  function changeBalance(delta){
    if(!Number.isSafeInteger(delta)||f.coins+delta<0||f.coins+delta>1e9)return false;
    const prev=C.meta.farm;
    f.coins+=delta; C.meta.farm=f;
    if(!C.saveMeta()){f.coins-=delta; C.meta.farm=prev; return false;}
    C.backupProgress();return true;
  }
  return {sites,action,update,sheaves,labels,close,ui,visitMarket,setBaskets,paintMarket,
    // livestock.js: the farm's own state (coins, basket), rows in the two panels, a repaint after a change, the way to a place
    state:()=>f,extend:x=>{extras.push(x);if(x.art){stamp='';paintMarket();}if(ui.open)render();},redraw:()=>{stamp='';if(ui.open)render();},way:i=>{route=i;C.track?.('dir.way');},
    // Moving destinations can change as the player picks up a supply or finishes a job.
    addPlace(place){
      const i=places.push(place)-1;
      return {show:()=>{route=i;},clear:()=>{if(route===i)route=null;}};
    },
    balance:()=>f.coins,
    // Save the purchase and balance together with the existing farm progress.
    spend:cost=>Number.isSafeInteger(cost)&&cost>=0&&changeBalance(-cost),
    credit:amount=>Number.isSafeInteger(amount)&&amount>=0&&changeBalance(amount),
    target:()=>route===null?null:{pos:places[route].pos(),text:tr(places[route].title)},
    stop(){close();route=null;for(const a of art)a.mesh.visible=false;}
  };
}
