// Personal village economy. Only harvested produce can be sold. All prices are in game coins.
export const crops = [
  {name:'Paddy',seed:0,price:3,seconds:45,yield:3,colour:0xf7c64c},
  {name:'Maize',seed:5,price:6,seconds:75,yield:4,colour:0xffda47},
  {name:'Pumpkin',seed:10,price:12,seconds:120,yield:4,colour:0xf57824}
];
const costs=[0,18,45],valid=i=>Number.isInteger(i)&&i>=0&&i<crops.length;
const qty=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9?n:0;
export function readFarm(raw,now=Date.now()){
  const bag=key=>crops.map((_,i)=>qty(raw?.[key]?.[i]));
  const plots=[null];
  if(Array.isArray(raw?.plots))for(let i=0;i<Math.min(3,raw.plots.length);i++){
    const p=raw.plots[i];
    plots[i]=p&&valid(p.kind)&&Number.isSafeInteger(p.end)&&p.end>0?
      {kind:p.kind,end:Math.min(p.end,now+crops[p.kind].seconds*1000),wet:p.wet===true}:null;
  }
  return {coins:qty(raw?.coins),stock:bag('stock'),seeds:bag('seeds'),plots};
}
export function trade(f,action,i,k,now=Date.now()){
  if(!valid(i))return false;
  const p=f.plots[i];
  switch(action){
    case 'sell':
      if(!f.stock[i]||f.coins+f.stock[i]*crops[i].price>1e9)return false;
      f.coins+=f.stock[i]*crops[i].price;f.stock[i]=0;break;
    case 'buy':
      if(!i||f.coins<crops[i].seed||f.seeds[i]>=1e9)return false;
      f.coins-=crops[i].seed;f.seeds[i]++;break;
    case 'expand':
      if(i!==f.plots.length||f.coins<costs[i])return false;
      f.coins-=costs[i];f.plots.push(null);break;
    case 'plant':
      if(p!==null||!valid(k)||(k&&!f.seeds[k]))return false;
      if(k)f.seeds[k]--;
      f.plots[i]={kind:k,end:now+crops[k].seconds*1000,wet:false};break;
    case 'water':
      if(!p||p.wet||now>=p.end)return false;
      p.wet=true;p.end-=Math.floor(crops[p.kind].seconds*1000/3);break;
    case 'harvest':
      if(!p||now<p.end||f.stock[p.kind]+crops[p.kind].yield>1e9)return false;
      f.stock[p.kind]+=crops[p.kind].yield;f.plots[i]=null;break;
    default:return false;
  }
  return true;
}

// The beds and produce counter each share one instanced draw, only near the player.
function scenery(C,pos,market){
  const T=C.THREE,mesh=new T.InstancedMesh(new T.BoxGeometry(),C.Mat({roughness:1}),240);
  const m=new T.Object3D(),colour=new T.Color();
  mesh.position.copy(pos);mesh.rotation.y=market?C.market.rot:Math.atan2(-pos.x,-pos.z);
  mesh.visible=false;mesh.frustumCulled=false;mesh.receiveShadow=true;C.scene.add(mesh);
  let n=0;
  function box(x,y,z,w,h,d,col,tilt=0){
    m.position.set(x,y,z);m.scale.set(w,h,d);m.rotation.z=tilt;m.updateMatrix();
    mesh.setMatrixAt(n,m.matrix);mesh.setColorAt(n++,colour.setHex(col));
  }
  function paint(f,now){
    n=0;
    if(market){
      for(const x of [-1.38,1.38])box(x,1.22,-.75,.095,2.44,.095,0x704025);
      for(let i=0;i<11;i++){
        const col=i%2?0xc3492b:0xffdb88,x=(i-5)*.29;
        box(x,2.35,-.75,.29,.09,1.54,col);box(x,2.2,0,.29,.26,.05,col);
      }
      box(0,.48,-.74,2.78,.95,.92,0x955633);
      box(0,.98,-.74,2.95,.1,1.08,0xe3b878);
      crops.forEach((c,i)=>{
        for(let j=0;j<9;j++)box((i-1)*.92+(j%3-1)*.24,1.13,-.73+(Math.floor(j/3)-1)*.25,.21,.19,.22,c.colour,(j%3-1)*.16);
        box((i-1)*.92,1.06,-.28,.87,.13,.06,0x603c26);
      });
    }else{
      for(let i=0;i<3;i++){
        const x=(i-1)*1.62,p=f.plots[i];
        box(x,.08,-1.4,1.53,.16,2.55,p===undefined?0x8e874c:p?.wet?0x53321f:0x97532e);
        for(const side of [-1,1])box(x+side*.72,.19,-1.4,.08,.14,2.56,0xd29d5e);
        if(p===undefined)continue;
        for(let j=0;j<4;j++)box(x,.17,-.5-j*.6,1.36,.10,.29,0x704028);
        if(!p)continue;
        const ripe=p.end<=now,h=ripe ? .9 : p.end-now<crops[p.kind].seconds*500 ? .55 : .26;
        for(let j=0;j<12;j++){
          const a=x+(j%3-1)*.43,z=-.5-Math.floor(j/3)*.6;
          box(a,.2+h/2,z,.06,h,.06,ripe&&!p.kind?0xc49436:0x5f942f);
          for(const side of [-1,1])box(a+side*.083,.2+h*.58,z,.075,h*.55,.12,0x85b443,-side*.65);
          if(ripe)box(a,p.kind===2?.39:1.12,z,p.kind===2?.36:.15,.28,p.kind===2?.36:.14,crops[p.kind].colour,.2);
        }
      }
    }
    mesh.count=n;mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;
  }
  return {mesh,paint};
}

// more: other places the pause menu's directory can show the way to ({title,pos(),near,ok()}), after the farm, the market and the house
export function villageFarm(C,S,tr,door,more=[]){
  const {THREE:T,$,game}=C, f=readFarm(C.meta.farm);
  const [x,z]=C.market.produce,[fx,fz]=C.market.farm;
  const sites=[new T.Vector3(fx,0,fz),new T.Vector3(x,0,z)];
  const art=sites.map((p,i)=>scenery(C,p,i)),titles=['My farm','Produce market'];
  const ui=document.createElement('dialog');
  ui.id='farmPanel';
  ui.innerHTML=`<style>
  #farmPanel{box-sizing:border-box;width:min(410px,94vw);max-height:88dvh;overflow:auto;margin:auto;background:#183d32;color:#fff4d5;border:1px solid #dba660;border-radius:21px;padding:16px;pointer-events:auto;touch-action:pan-y;font:600 15px/1.35 system-ui}
  #farmPanel::backdrop{background:#0b1e19a8}
  #farmPanel header,#farmPanel section{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
  #farmPanel h2{text-shadow:none;font:bold 24px Georgia;margin:0}
  #farmPanel section{padding:12px 0;border-top:1px solid #ffffff36}
  #farmPanel section b{width:100%}
  #farmPanel button{font:700 14px system-ui;cursor:pointer;min-height:43px;border:0;padding:9px 12px;border-radius:12px;background:#ffce70;color:#183d32;flex:auto}
  #farmPanel button:disabled{background:#385c50;color:#bdd0be;cursor:default}
  #farmPanel small{color:#e5dab9;font-size:14px}
  #farmPanel footer{display:flex;gap:8px;margin-top:12px}
  #farmPanel footer button:last-child{background:#fff3d8}
  #farmPanel output{display:block;color:#ffdb89;margin-top:8px}
  </style><header><h2></h2><b></b></header><p></p><main></main><output aria-live="polite"></output><footer></footer>`;
  document.body.append(ui);
  let site=0,route=null,next=0,stamp='',timer=0;
  const el=q=>ui.querySelector(q),coins=()=>f.coins+' '+tr('coins');
  function save(){
    C.meta.farm=f;C.saveMeta();C.backupProgress();stamp='';
  }
  function sheaves(n){
    if(n>0){f.stock[0]=Math.min(1e9,f.stock[0]+n);save();}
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
      const btn=$('farmGo'+i);
      btn.hidden=i===2?!!S.inside:!!place.ok&&!place.ok();
      btn.textContent=tr(place.title);
      btn.classList.toggle('on',route===i);
      btn.onclick=()=>guide(i);
    });
  }
  function button(parent,text,fn,id,disabled=false){
    const b=document.createElement('button');b.type='button';b.textContent=text;b.id=id;
    b.onclick=fn;b.disabled=disabled;parent.append(b);
  }
  function act(op,i,k){
    const before=f.coins;
    if(!trade(f,op,i,k))return;
    save();C.sfx.thud?.(.45);C.track?.('farm.'+op);
    const delta=f.coins-before;
    el('output').textContent=delta?(delta>0?'+':'')+delta+' '+tr('coins'):tr(op==='harvest'?'Stored in your basket':op==='water'?'Watered':'Planted');
    render();
  }
  function render(){
    const now=Date.now(),main=el('main');main.replaceChildren();
    el('header b').textContent=coins();
    el('p').textContent=tr(site?'Sell your harvest or buy seed for one plot.':'Water once to grow faster. Rain waters your plots too.');
    const section=title=>{
      const row=document.createElement('section'),b=document.createElement('b');b.textContent=title;
      row.append(b);main.append(row);return row;
    };
    if(site){
      crops.forEach((c,i)=>{
        const row=section(tr(c.name)+' × '+f.stock[i]+'   ·   '+c.price+' '+tr('coins')+' / 1');
        button(row,tr('Sell all')+'  +'+f.stock[i]*c.price,()=>act('sell',i),'sell'+i,!f.stock[i]);
        if(i)button(row,tr('Buy seed')+'  −'+c.seed,()=>act('buy',i),'buy'+i,f.coins<c.seed);
      });
      const n=f.plots.length;
      if(n<3)button(main,tr('Unlock plot')+' '+(n+1)+'  −'+costs[n],()=>act('expand',n),'expandPlot',f.coins<costs[n]);
    }else{
      f.plots.forEach((p,i)=>{
        const row=section(tr('Plot')+' '+(i+1)+(p?' · '+tr(crops[p.kind].name):' · '+tr('Plant seed')));
        if(!p){
          crops.forEach((c,k)=>button(row,tr(c.name)+(k?' × '+f.seeds[k]:' · '+tr('Free'))+' · '+c.seconds+' '+tr('sec'),()=>act('plant',i,k),'plant'+i+'-'+k,!!k&&!f.seeds[k]));
        }else if(now>=p.end){
          button(row,tr('Harvest')+'  +'+crops[p.kind].yield,()=>act('harvest',i),'harvest'+i);
        }else{
          const t=document.createElement('small');t.dataset.plot=i;row.append(t);
          button(row,tr(p.wet?'Watered':'Water'),()=>act('water',i),'water'+i,p.wet);
        }
      });
    }
    const bag=section(tr('Basket'));
    bag.append(crops.map((c,i)=>tr(c.name)+' '+f.stock[i]).join(' · '));
    const seeds=document.createElement('small');
    seeds.textContent=tr('Seeds')+' · '+crops.slice(1).map((c,i)=>tr(c.name)+' '+f.seeds[i+1]).join(' · ');bag.append(seeds);
    countdown();
  }
  function countdown(){
    for(const t of ui.querySelectorAll('[data-plot]')){
      const left=Math.ceil((f.plots[t.dataset.plot].end-Date.now())/1000);
      if(left<=0){render();return;}
      t.textContent=left+' '+tr('sec');
    }
  }
  function close(){
    clearInterval(timer);ui.close();S.act=false;
    if(S.mode==='farm'){S.mode='walk';S.lock=.25;}
  }
  function open(i){
    if(ui.open)return;
    S.mode='farm';site=i;route=null;C.track?.(i?'farm.market':'farm.open');
    el('h2').textContent=tr(titles[i]);el('output').textContent='';
    const foot=el('footer');foot.replaceChildren();
    button(foot,'→ '+tr(titles[1-i]),()=>{close();guide(1-i);},'farmRoute');
    button(foot,tr('Close'),close,'farmClose');
    render();ui.showModal();$('farmClose').focus({preventScroll:true});ui.scrollTop=0;timer=setInterval(countdown,350);
  }
  ui.oncancel=e=>{e.preventDefault();close();};
  addEventListener('keydown',e=>{if(ui.open){e.stopImmediatePropagation();if(e.code==='Escape'){e.preventDefault();close();}}},true);
  function action(p){
    const i=sites.findIndex((v,i)=>p.distanceTo(v)<(i?2.25:3));
    if(i>=0)return {label:i?'TRADE':'FARM',text:titles[i],go:()=>open(i)};
  }
  function update(){
    if (route===2 && S.inside) route=null;
    const now=Date.now(),p=game.p.pos;
    if (route>2 && !S.inside && p.distanceTo(places[route].pos())<places[route].near) route=null; // arrived: the big button offers it now
    art.forEach((a,i)=>a.mesh.visible=!S.inside&&p.distanceTo(sites[i])<(i?16:10));
    if(now<next&&stamp)return;
    next=now+500;
    if(C.weather.rain>.2){
      let changed=false;
      f.plots.forEach((_,i)=>{if(trade(f,'water',i,null,now))changed=true;});
      if(changed){save();if(ui.open)render();}
    }
    const key=f.plots.map(p=>p?p.kind+':'+p.wet+':'+(now>=p.end?2:p.end-now<crops[p.kind].seconds*500?1:0):'-').join(',');
    if(key!==stamp){art[0].paint(f,now);stamp=key;}
  }
  art[1].paint(f,Date.now());
  function changeBalance(delta){
    if(!Number.isSafeInteger(delta)||f.coins+delta<0||f.coins+delta>1e9)return false;
    const prev=C.meta.farm;
    f.coins+=delta; C.meta.farm=f;
    if(!C.saveMeta()){f.coins-=delta; C.meta.farm=prev; return false;}
    C.backupProgress();return true;
  }
  return {sites,action,update,sheaves,labels,close,ui,
    balance:()=>f.coins,
    // Save the purchase and balance together with the existing farm progress.
    spend:cost=>Number.isSafeInteger(cost)&&cost>=0&&changeBalance(-cost),
    credit:amount=>Number.isSafeInteger(amount)&&amount>=0&&changeBalance(amount),
    target:()=>route===null?null:{pos:places[route].pos(),text:tr(places[route].title)},
    stop(){close();route=null;for(const a of art)a.mesh.visible=false;}
  };
}
