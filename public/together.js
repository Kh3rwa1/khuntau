import {rooms,readHouse} from './house.js';

const names={rice:'Rice',fish:'Fish',flowers:'Flowers'};
const titles={field:'Shared field',pond:'Fish together',shelter:'Build a shelter',bench:'Build a bench',party:'Village celebration'};
const sites={field:[28,12],pond:[-19.44,-7.1],shelter:[27,7],bench:[27,7],party:[27,7]};

export function encodePhoto(bytes){
  let raw='';
  for(let i=0;i<bytes.length;i+=4){
    const pixel=(bytes[i]>>3)<<11 | (bytes[i+1]>>2)<<5 | (bytes[i+2]>>3);
    raw+=String.fromCharCode(pixel>>8,pixel&255);
  }
  return btoa(raw);
}
export function decodePhoto(encoded){
  const raw=atob(encoded);
  if(raw.length!==144*81*2)return;
  const data=new Uint8ClampedArray(144*81*4);
  for(let i=0,j=0;i<raw.length;i+=2,j+=4){
    const p=raw.charCodeAt(i)*256+raw.charCodeAt(i+1);
    data[j]=(p>>11)*255/31;data[j+1]=((p>>5)&63)*255/63;data[j+2]=(p&31)*255/31;data[j+3]=255;
  }
  return data;
}
function scenery(C){
  const T=C.THREE,group=new T.Group(),box=new T.BoxGeometry(1,1,1),parts=[];
  C.scene.add(group);
  const wood=C.Mat({color:0x984929}),red=C.Mat({color:0xb52a26}),gold=C.Mat({color:0xffbb53}),leaf=C.Mat({color:0x6c9b35});
  function piece(kind,stage,mat,x,y,z,w,h,d,tilt=0){
    const a=new T.Mesh(box,mat);a.position.set(x,y,z);a.scale.set(w,h,d);a.rotation.z=tilt;
    group.add(a);parts.push({kind,stage,a});
  }
  for(const sign of [-1,1]){
    piece('shelter',1,wood,27+sign*1.15,1,6,.16,2,.16);
    piece('shelter',2,wood,27+sign*1.15,1,7.8,.16,2,.16);
    piece('shelter',3,red,27+sign*.73,2.32,6.9,1.67,.16,2.55,-sign*.36);
    piece('shelter',3,gold,27+sign*1.48,2.04,6.9,.09,.11,2.55);
    piece('shelter',2,wood,27+sign*.96,1.79,7.8,.104,.66,.12,-sign*.81);
    piece('bench',1,wood,27+sign*.74,.21,6.42,.16,.42,.42);
  }
  piece('shelter',2,gold,27,2,7.8,2.7,.12,.15);
  piece('shelter',3,wood,27,2.65,6.9,.14,.14,2.55);
  for(let i=-2;i<=2;i++)piece('shelter',3,i%2?red:leaf,27+i*.42,1.88,7.81,.18,.18,.04,Math.PI/4);
  piece('bench',2,gold,27,.46,6.42,1.85,.1,.48);
  piece('bench',3,red,27,.78,6.2,1.85,.34,.09);
  piece('field',1,wood,28,.09,12,2,.18,1);
  for(let i=-1;i<=1;i++)piece('field',2,leaf,28+i*.64,.38,12,.45,.42,.62);
  // Attach a bamboo rod and float only to active anglers.
  const poles=new Map();
  function angler(a,on){
    let rod=poles.get(a);
    if(on && !rod){
      rod=new T.Group();
      const pole=new T.Mesh(box,gold),float=new T.Mesh(box,red);
      pole.scale.set(.035,1.97,.035);pole.position.set(-.28,1.25,1.12);pole.rotation.x=1.23;
      float.scale.set(.075,.13,.075);float.position.set(-.28,1.58,2.04);
      rod.add(pole,float);a.wrap.add(rod);poles.set(a,rod);
    }
    if(rod)rod.visible=on;
  }
  return {angler,hide(){
    group.visible=false;
    for(const rod of poles.values())rod.removeFromParent();
    poles.clear();
  },update(data,near){
    group.visible=near;
    if(!near)return;
    for(const {kind,stage,a} of parts)a.visible=stage<=(kind==='field'?data.garden.n:data.jobs[kind].n);
  }};
}

// A room is deliberately independent of a player's solo save. Synchronise
// after the first outdoor position packet and again after a socket resumes.
export function initTogether(C,S,W,{tr,hint,enterHouse,leaveHouse,snapCam,net,send,nameOf,photo}){
  const {$,game,THREE:T}=C,p=game.p,ui=document.createElement('dialog');
  // All labels use tr() here. Keep names and captions out of the global translator.
  ui.dataset.own='';ui.id='teamMenu';ui.setAttribute('aria-labelledby','teamTitle');
  ui.innerHTML='<header><h2 id="teamTitle"></h2><button id="teamClose"></button></header><p role="status"></p><main></main>';
  document.body.append(ui);
  const main=ui.querySelector('main'),status=ui.querySelector('p');
  const find=id=>data?.people.find(person=>person.id===id);
  const me=()=>find(net.id), now=()=>Date.now()+offset;
  const art=scenery(C);
  let data=null,ws=null,offset=0,seq=0,retry=0,goal=null,guest=0,photoId=0,preview=null,beat=0;
  const action=(k,extra={})=>send({t:'work',k,seq:++seq,...extra});
  const close=()=>{if(!ui.open)return false;ui.close();preview=null;return true;};
  $('teamClose').onclick=close;
  ui.oncancel=e=>{e.preventDefault();close();};
  const resume=()=>{close();C.closePause();};
  function sync(){
    if(!net.ws || !net.id || net.ws.readyState!==1)return;
    if(ws!==net.ws){ws=net.ws;retry=0;data=null;}
    if(!data && Date.now()>=retry){retry=Date.now()+1800;send({t:'work',k:'sync'});}
  }
  function stop(){
    close();goal=null;ws=data=null;art.hide();preview=null;photoId=0;
    if(guest){guest=0;W.house?.guest?.(null);}
    C.player()?.fitSari?.(false);
  }
  function guestExit(){
    if(!guest)return;
    guest=0;W.house.guest(null);action('exit');
  }
  function receive(m){
    if(!net.village || ws!==net.ws)return;
    if(m.t==='received'){
      const s=nameOf(m.from)+' · '+tr(names[m.item]);
      if(ui.open)status.textContent=s;else hint(s,3000);
      return;
    }
    if(m.t==='picture'){
      if(!ui.open || photoId!==m.id || !data?.album.some(i=>i.id===m.id))return;
      preview=decodePhoto(m.pixels);render();return;
    }
    const previous=me(),before=data;
    data=m;offset=m.now-Date.now();
    if(!me())return;
    if(guest && me().visiting!==guest){
      guestExit();if(S.inside)leaveHouse();
    }
    if(!guest && me().visiting && find(me().visiting)?.home){
      if(S.inside || S.dlg || W.rides.current || !W.routes.canTravel() || W.routes.away){
        action('exit');
      }else{
        guest=me().visiting;resume();goal=null;
        W.house.guest(find(guest).home);enterHouse();
      }
    }else if(guest)W.house.guest(find(guest)?.home);
    if(!previous?.driver && me().driver){resume();goal=null;S.act=false;S.jumpAsk=false;}
    if(previous?.driver && !me().driver){
      p.vel.set(0,0,0);C.player().fitSari?.(false);S.lock=.2;
    }
    const joining=m.party>now() && before?.party!==m.party && near('party');
    if(!data.album.some(i=>i.id===photoId)){preview=null;photoId=0;}
    if(ui.open){status.textContent=m.note?tr('Check your distance and whose turn it is.'):'';render();}
    else if(m.note)hint('Check your distance and whose turn it is.',2200);
    if(joining){
      if(ui.open)resume();
      hint('The celebration has started!',2400);
    }
  }
  function go(site){
    const [x,z]=sites[site];goal={pos:new T.Vector3(x,0,z),text:tr(titles[site]),site};
    resume();hint(goal.text,2000);
  }
  function near(site){
    const [x,z]=sites[site];
    return !S.inside && !W.routes.away && !W.rides.current && !me()?.driver && Math.hypot(p.pos.x-x,p.pos.z-z)<3.85;
  }
  function task(site){
    if(site==='field'){
      const g=data.garden;
      if(!g.n)return ['Sow rice','plant'];
      if(g.n===1)return g.by===net.id?['A friend must water']:['Water the rice','water'];
      if(g.ripe>now())return ['Growing · wait ten seconds'];
      return [g.by,g.help].includes(net.id)?['Harvest together','reap']:['Waiting for both growers'];
    }
    if(site==='bench'||site==='shelter'){
      const j=data.jobs[site];
      if(j.n===3)return ['Completed'];
      if(j.last===net.id)return ['A friend takes the next turn'];
      return [['Lay the supports','Fit the boards','Finish building'][j.n],'build',{project:site}];
    }
    if(site==='pond'){
      const casts=data.casts.filter(c=>c.until>now());
      if(!casts.some(c=>c.id===net.id))return ['Cast together','cast'];
      if(casts.length<2)return ['A friend must cast too'];
      if(casts.some(c=>c.bite>now()))return ['Wait for a bite'];
      return ['Pull the net','pull'];
    }
    return data.party>now()?['Dancing together']:data.celebrate.some(c=>c.id===net.id && c.until>now())?
      ['Waiting for a friend']:['Join the dance','party'];
  }
  function interact(){
    if(me()?.driver)return {label:'EXIT',text:'Get off here',go:()=>action('off')};
    if(!goal || !data || !near(goal.site) || S.jy>0)return;
    const [text,k,extra]=task(goal.site);
    return {label:k?'HELP':'BACK',text,go(){
      if(k)action(k,extra);
      else goal=null;
    }};
  }
  function render(){
    const focused=document.activeElement?.dataset.work,top=ui.scrollTop;
    main.replaceChildren();
    function element(type,text,parent=main){
      const node=document.createElement(type);if(text!=null)node.textContent=text;parent.append(node);return node;
    }
    function button(id,title,fn,disabled=false){
      const b=element('button',title);b.type='button';b.dataset.work=id;b.disabled=disabled;b.onclick=fn;return b;
    }
    function heading(text){element('h3',tr(text));}
    if(!me()){element('p',tr('Connecting to friends…'));return;}
    const others=data.people.filter(r=>r.id!==net.id);
    const foot=!S.inside&&!W.outdoors?.busy&&!W.rides.current&&!me().driver && S.mode==='walk' && !S.dlg && !W.games.active;
    const local=foot&&!W.routes.away&&!W.routes.onRoad?.();
    const bag=Object.keys(names).map(k=>tr(names[k])+' '+data.bag[k]).join(' · ');
    element('p',tr('Room basket')+' · '+bag);
    element('small',tr(data.kept?'Buildings and photos stay for 30 days after the last change. Gifts reset.':'Shared projects, gifts and photos last for this room only.'));
    if(!others.length)element('p',tr('Invite a friend to walk in this room.'));
    heading('Home and motorcycle');
    if(!guest){
      const home=readHouse(C.meta.house).active.map((v,i)=>rooms[i].slice(1).findIndex(e=>e[1]===v));
      button('home',tr(me().home?'Close my house':'Open my house'),()=>action(me().home?'close':'share',{home}));
    }
    if(guest)button('exit',tr('Go outside'),()=>{resume();leaveHouse();});
    if(W.rides.current?.motor)button('seat',tr(me().seat?'Close passenger seat':'Offer passenger seat'),()=>action('seat'));
    else if(me().driver)button('off',tr('Get off here'),()=>action('off'));
    else element('small',tr('Park beside a friend while on the motorcycle to offer a seat.'));
    for(const o of others){
      const who=nameOf(o.id);
      if(o.home)button('visit'+o.id,tr('Visit')+' · '+who,()=>action('visit',{to:o.id}),!local);
      if(o.seat)button('ride'+o.id,tr('Ride with')+' '+who,()=>action('board',{to:o.id}),!foot);
    }
    heading('Work and play');
    if(goal)button('clear',tr('Stop guiding'),()=>{goal=null;resume();});
    if(!local)element('small',tr('Meet outside on foot in the home village.'));
    for(const [site,title] of Object.entries(titles)){
      const [text,k,extra]=task(site),job=data.jobs[site];
      const at=near(site),suffix=job?' · '+job.n+'/3':'';
      const label=at?tr(text):tr('Show the way');
      const b=button(site,tr(title)+suffix,()=>at?action(k,extra):go(site),!local || (at&&!k));
      element('span',label,b);
    }
    heading('Give a gift');
    element('small',tr('Stand together on foot. Both growers must be at the field to harvest.'));
    for(const o of others)for(const key of Object.keys(names)){
      if(data.bag[key])button('gift'+key+o.id,tr(names[key])+' → '+nameOf(o.id),()=>action('gift',{to:o.id,item:key}),!local);
    }
    heading('Room album');
    element('small',tr(data.kept?'Share your name and game view with everyone who has the link. Only eight photos are kept.':'Share the game view with everyone in this room. The latest eight photos are kept.'));
    button('photo',tr('Share game photo'),()=>action('photo',{pixels:photo(encodePhoto)}));
    for(const i of data.album){
      button('view'+i.id,tr('View photo')+' · '+(data.kept?i.caption:nameOf(i.by)),()=>{photoId=i.id;preview=null;action('view',{id:i.id});});
      if(data.kept?i.mine:i.by===net.id)button('remove'+i.id,tr('Remove photo'),()=>action('remove',{id:i.id}));
      if(photoId===i.id && preview){
        const cv=element('canvas');cv.width=144;cv.height=81;cv.setAttribute('aria-label',tr('Room album'));
        cv.getContext('2d').putImageData(new ImageData(preview,144,81),0,0);
      }
    }
    ui.scrollTop=top;
    if(focused)[...main.querySelectorAll('button')].find(b=>b.dataset.work===focused)?.focus({preventScroll:true});
  }
  function open(){
    $('teamTitle').textContent=tr('Together');$('teamClose').textContent=tr('Back');status.textContent='';
    render();if(!ui.open)ui.showModal();ui.scrollTop=0;
  }
  // No interval survives closing a panel or disconnecting.
  let timer;
  ui.addEventListener('close',()=>clearInterval(timer));
  ui.addEventListener('keydown',e=>{if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();e.stopPropagation();close();}});
  function show(){
    open();clearInterval(timer);
    // Keep touch targets and keyboard focus stable while a timer runs.
    const labels=()=>data?['field','pond','party'].map(k=>task(k)[0]).join('|'):'';
    let previous=labels();
    timer=setInterval(()=>{
      if(!ui.open){clearInterval(timer);return;}
      const next=labels();
      if(previous!==next){previous=next;render();}
    },500);
  }
  function seated(a){
    const yaw=a.wrap.rotation.y;
    a.wrap.position.x-=Math.sin(yaw)*.79;a.wrap.position.z-=Math.cos(yaw)*.79;
    a.wrap.position.y+=.37;
    a.fitSari?.(true);
    C.pose(a,[['Abdomen','x',.18],['UpperLegL','x',-1.15],['UpperLegR','x',-1.15],
      ['LowerLegL','x',1.15],['LowerLegR','x',1.15],
      ['UpperArmR','z',1.1],['UpperArmL','z',-1.1]]);
  }
  function pose(a,id){
    if(!data)return;
    const cast=data.casts.some(c=>c.id===id && c.until>now());
    art.angler(a,cast);
    const driver=find(id)?.driver;
    if(driver){
      // Both seats use the same interpolated frame. A fresh network sample
      // can be over a metre ahead of the vehicle drawn on a fast road.
      const mesh=driver===net.id?W.rides.current?.mesh:net.remotes.get(driver)?.bike?.mesh;
      if(mesh?.visible){
        a.wrap.position.copy(mesh.position);
        a.wrap.rotation.y=mesh.rotation.y;
      }
      seated(a);return;
    }
    const at=a.wrap.position;
    if(data.party>now() && Math.hypot(at.x-27,at.z-7)<5 && !find(id)?.ride){
      const u=C.reduceMotion?0:Math.sin(now()*.007);
      C.pose(a,[['UpperArmR','z',1.52+.6*u],['UpperArmL','z',-1.52+.6*u],['Abdomen','z',.12*u]]);
      if(!C.reduceMotion)at.y+=Math.abs(u)*.12;
    }
    if(cast&&Math.hypot(at.x+19.44,at.z+7.1)<4){
      C.pose(a,[['UpperArmR','z',1.2],['UpperArmL','z',-1.2],['Abdomen','x',.23]]);
    }
  }
  function update(dt){
    if(!data)return;
    const home=!S.inside&&!W.routes.away;
    art.update(data,home && Math.hypot(p.pos.x-27,p.pos.z-9)<19);
    if(!home || W.rides.current || S.mode!=='walk')goal=null;
    if(near('party') && data.party>now() && (beat-=dt)<=0){
      beat=.53;C.sfx.clapHand?.(.55);if(!C.reduceMotion)C.effects.burst('beat',p.pos);
    }
    if(me()?.driver){
      const r=net.snaps.at(-1)?.ps.find(row=>row[0]===me().driver);
      if(!r || r[10]!==2)return;
      const area=r[9]===5?1:r[9];
      const changed=area!==W.routes.area;
      if(changed)W.routes.passenger(area);
      p.pos.set(r[1],0,r[2]+W.routes.offset);p.yaw=r[3];p.vel.set(0,0,0);
      if(changed)snapCam();
    }
  }
  function sameHouse(id){
    if(!S.inside || W.visits?.active || !data)return false;
    const host=guest||net.id;
    return !!find(host)?.home && (find(id)?.visiting||id)===host;
  }
  return {open:show,close,stop,receive,sync,guestExit,update,interact,sameHouse,
    target:()=>goal,pose:()=>pose(C.player(),net.id),peer:pose,
    get guest(){return guest;},get passenger(){return !!me()?.driver;}};
}
