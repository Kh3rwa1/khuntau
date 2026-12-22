import {weekAt,seasonAt,seasonIndex,ribbonMask} from './season-cycle.js';
import {almanac} from './almanac.js';

// Optional festival games. The five-day Sohrai calendar lives in story.js.
export const gatherings = [
  ['baha','Baha','Follow the flower trail',3],
  ['karam','Karam','Echo the drum rhythm',4],
  ['tusu','Tusu','Decorate a paper tower',3]
];
const palette=[0xe54529,0xffc343,0x22999d];
const names=['Vermilion','Gold','Teal'];
const rhythms=['LRL','RLLR','LRRLL'];
export function awards(raw){
  const stamps=gatherings.map(([id])=>id).filter(id=>Array.isArray(raw?.stamps)&&raw.stamps.includes(id));
  const paper=Array.isArray(raw?.paper)&&raw.paper.length===3&&raw.paper.every(i=>[0,1,2].includes(i))?raw.paper.slice():[];
  const data={stamps,paper};
  if(ribbonMask(raw))data.ribbons=raw.ribbons;
  const round=raw?.round;
  if(Number.isSafeInteger(round?.week)&&Number.isInteger(round.mask)&&round.mask>0&&round.mask<8)
    data.round={week:round.week,mask:round.mask};
  return data;
}
export function finishGame(raw,id,paper,now=Date.now()){
  const data=awards(raw);
  if(!gatherings.some(g=>g[0]===id))return null;
  if(id==='tusu'){
    data.paper=awards({paper}).paper;
    if(!data.paper.length)return null;
  }
  const reward=data.stamps.includes(id)?0:5;
  if(reward)data.stamps.push(id);
  // Stamps still pay once per game. Seasonal ribbons are keepsakes, so
  // replaying a stamped game can complete a set without minting coins.
  const week=weekAt(now), season=seasonAt(now), bit=1<<seasonIndex(week);
  if(season.id==='harvest'){
    const mask=data.round?.week===week?data.round.mask:0;
    data.round={week,mask:mask|(1<<gatherings.findIndex(g=>g[0]===id))};
  }
  const ribbon=!(data.ribbons&bit) && (season.game===id ||
    (season.id==='harvest'&&data.round.mask===7));
  if(ribbon)data.ribbons=(data.ribbons||0)|bit;
  return {data,reward,ribbon};
}
export function beat(round,prefix,side){
  const goal=rhythms[round];
  if(!goal||!['L','R'].includes(side)||!goal.startsWith(prefix))return null;
  const hits=prefix+side;
  if(!goal.startsWith(hits))return {round,prefix:'',miss:true};
  return hits===goal?{round:round+1,prefix:''}:{round,prefix:hits};
}

// Keep the final approach on the open side of the new pot row by the stall.
const trail=[[-3,3],[-6,-1],[-7.8,-6]];
// The camera only sees these props while the player is participating. They are drawn with the home village's own
// materials (C.kit): each rigid group is one vertex-coloured draw, the planted branch uses the trees' material, and
// the people are the game's own villagers (routes.js villager), never stand-ins.
function makeProps(C,id,roadZ){
  const T=C.THREE, K=C.kit, root=new T.Group(), pieces=[],tiers=[],dancers=[];
  const bamboo=0x8a6a46,cream=0xf1ead9;
  const part=(list,g,hex,x,y,z,rx=0,ry=0,rz=0)=>list.push(K.vc(g,hex).rotateZ(rz).rotateY(ry).rotateX(rx).translate(x,y,z));
  function mesh(list,x,z,mat=K.houseVC){
    const m=new T.Mesh(C.mergeGeometries(list,false),mat);
    list.forEach(g=>g.dispose());
    m.position.set(x,0,z);m.castShadow=C.QUALITY>=1;root.add(m);return m;
  }
  // Stitch a strand of coloured pennants into the existing rigid meshes.
  // Recolour just those vertices on entry, even when the stage is cached.
  const cloth=[];
  function dressed(list,x,z,y,scale,tree=false){
    const start=list.reduce((n,g)=>n+g.attributes.position.count,0);
    for(let i=-2;i<=2;i++){
      let g=new T.BoxGeometry(.19*scale,.29*scale,.025);
      if(tree)g=g.toNonIndexed();
      part(list,g,cream,i*.23*scale,y+.026*i*i*scale,0,0,0,i*.12);
    }
    const m=mesh(list,x,z,tree?K.tree.mat:K.houseVC);
    cloth.push([m.geometry.attributes.color,start]);
    return m;
  }
  let lastSeason;
  function dress(season){
    if(lastSeason===season)return;
    lastSeason=season;
    const c=new T.Color(season.colour);
    for(const [attr,start] of cloth){
      for(let i=start;i<attr.count;i++){
        const k=Math.floor((i-start)*5/(attr.count-start))%2?.64:1;
        attr.setXYZ(i,c.r*k,c.g*k,c.b*k);
      }
      attr.needsUpdate=true;
    }
  }
  if(id==='baha'){
    for(const [x,z] of trail){
      const list=[];
      for(let j=-2;j<=2;j++){
        const y=.65+.15*Math.cos(j*2),u=j*.25,v=Math.sin(j)*.25;
        part(list,new T.CylinderGeometry(.012,.018,y,5),0x5f7a3a,u,y/2,v,0,0,j*.05);
        for(const s of [-1,1])part(list,new T.SphereGeometry(.13,6,4).scale(1,.16,.42),0x4f7d35,u+s*.1,y*(.42+.1*s),v,0,j,s*.5);
        for(let i=0;i<5;i++){
          const a=i*Math.PI*.4;
          part(list,new T.SphereGeometry(.07,6,4).scale(1,.3,.55).translate(.075,0,0),cream,u,y,v,0,a,.35);
        }
        part(list,new T.SphereGeometry(.04,6,4),palette[1],u,y+.012,v);
      }
      pieces.push(dressed(list,x,z,.36,.78));
    }
  }else if(id==='karam'){
    // the planted branch: the trees' own trunk and leaf shapes, small
    const list=[K.tree.trunkG(.05,.085,2.8,6).translate(0,1.4,0)];
    for(let i=-2;i<=2;i++){
      list.push(K.tree.trunkG(.022,.04,1.5,5).rotateZ(-i*.29).translate(i*.18,2.1,0));
      list.push(K.tree.leafG(.42,i+2).translate(i*.37,2.95-Math.abs(i)*.23,(i%2)*.12));
    }
    dressed(list,0,2.3,1.88,1.4,true);
  }else{
    const list=[];
    for(const s of [-1,1])part(list,new T.CylinderGeometry(.035,.045,3,6),bamboo,s*.5,1.5,0,0,0,s*.27);
    for(let i=0;i<=3;i++){
      const w=1.08-.21*i;
      part(list,new T.CylinderGeometry(.035,.035,2*w,6),bamboo,0,.48+i*.73,0,0,0,Math.PI/2);
      if(i===3)break;
      // a tier: a paper band (its colour is chosen by the player) with a cream ornament on each corner, one draw
      const band=[], y=.85+i*.73, wrap=K.vc(new T.CylinderGeometry(w-.21,w,.7,6,1,true),cream).translate(0,y,0);
      band.push(wrap);
      for(let n=0;n<6;n++){
        const a=n*Math.PI/3;
        part(band,new T.SphereGeometry(.17,4,2).scale(1,1.48,1),cream,Math.sin(a)*w,y-.01,Math.cos(a)*w,0,a);
      }
      const count=wrap.attributes.position.count, tier=mesh(band,0,2.6), col=tier.geometry.attributes.color, pos=tier.geometry.attributes.position, c=new T.Color();
      tier.material=K.houseVC;
      tiers.push({tier,paint(hex){   // folded paper: every other face a little darker, darker toward the foot
        c.set(hex);
        for(let k=0;k<count;k++){const f=(.8+.2*(pos.getY(k)>y?1:0))*(Math.floor(k/2)%2?.9:1);col.setXYZ(k,c.r*f,c.g*f,c.b*f);}
        col.needsUpdate=true;
      }});
    }
    part(list,new T.SphereGeometry(.2,8,6),palette[1],0,3.02,0);
    dressed(list,0,2.6,.31,1.74);
  }
  root.position.z=roadZ;root.name='festival '+id;C.scene.add(root);
  return {root,pieces,tiers,dancers,dress};
}
// The villagers at the planted branch, on both sides of it. Fewer on a budget phone; none until the models are in.
function gather(C,props,villager){
  if(props.dancers.length)return;
  const rows=C.QUALITY?3:2;
  for(const side of [-1,1])for(let j=0;j<rows;j++){
    const a=villager(C,props.dancers.length+(side>0?1:0),1.56+.05*((j*3+side+4)%4));
    if(!a)return;
    a.wrap.position.set(side*(1+j*.78),0,1.5+j*.48);a.wrap.rotation.y=-side*.45;
    props.root.add(a.wrap);props.dancers.push(a);
  }
}

export function festivalGames(C,S,W,tr,snapCam,drumSound,{ROAD_Z,villager},lang){
  const {meta,game,$,THREE:T}=C, cache=new Map();
  const menu=$('gatherings'),panel=$('gatherPanel'),pads=$('gatherPads');
  const stops=trail.map(([x,z])=>new T.Vector3(x,0,z+ROAD_Z));
  let id='',props,step=0,prefix='',paper=[],pulse=0,direction=1;
  let preview=0;
  const book=almanac(C,W,tr,gatherings,()=>awards(meta.gatherings),lang);
  W.farm.extend({calendar:book.open});
  $('trailEnd').onclick=()=>{stop();C.closePause();};
  function labels(){
    $('trailEnd').hidden=id!=='baha';
    $('trailEnd').textContent=tr('End trail');
    const data=awards(meta.gatherings);
    $('gatherTitle').textContent=tr('Festivals')+' · '+data.stamps.length+'/3';
    book.labels();
    const focus=seasonAt().game;
    for(const [key,name,desc] of gatherings){
      const btn=$('play-'+key);
      btn.textContent=(data.stamps.includes(key)?'✓ ':'')+tr(name)+(!focus||focus===key?' ★':'');
      btn.title=tr(desc);
    }
  }
  for(const [key,name,desc,area] of gatherings){
    const b=document.createElement('button');
    b.type='button';b.id='play-'+key;b.className='linkbtn';menu.append(b);
    b.onclick=()=>{
      if(!game.menuOpen||!W.routes.canTravel())return;
      stop();
      if(W.routes.area!==area)W.routes.travel(area);else C.closePause();
      const ROAD_Z=W.routes.offset;
      stops.forEach((p,i)=>p.z=ROAD_Z+trail[i][1]);
      id=key;step=0;prefix='';paper=[];pulse=0;C.track?.('gather.'+key);
      if(!cache.has(id))cache.set(id,makeProps(C,id,ROAD_Z));
      props=cache.get(id);props.dress(seasonAt());props.root.visible=true;
      if(id==='karam')gather(C,props,villager);
      const p=game.p;
      p.vel.set(0,0,0);p.pos.set(0,0,ROAD_Z+5);p.yaw=Math.PI;S.camYaw=0;S.act=false;
      C.player().wrap.position.copy(p.pos);C.player().play('Idle');
      S.lock=.28;
      if(id==='baha'){
        props.pieces.forEach(g=>g.visible=true);
        C.toast(tr(desc),1600);
      }else{
        S.mode='gathering';
        p.pos.x=-1.45;p.pos.z=ROAD_Z+4;p.yaw=2.35;
        S.focus={pos:new T.Vector3(0,2.4,ROAD_Z+9.3),look:new T.Vector3(0,.95,ROAD_Z+2.6)};
        document.documentElement.classList.add('gathering');
        panel.hidden=false;
        $('gatherExit').textContent=tr('Close');
        $('gatherName').textContent=tr(name)+' · '+tr(desc);
        pads.replaceChildren();
        const choices=id==='karam'?['Left','Right']:names;
        choices.forEach((label,i)=>{
          const pad=document.createElement('button');
          pad.textContent=(id==='karam'?(i?'→ ':'← '):'')+tr(label);
          pad.style.borderBottomColor='#'+palette[i].toString(16).padStart(6,'0');
          pad.onclick=()=>play(i);pads.append(pad);
        });
        $('gatherLast').textContent=tr('Last design');
        $('gatherListen').textContent=tr('Listen');
        render();
      }
      snapCam();
    };
  }
  function render(miss=false){
    const line=$('gatherCue');
    $('gatherLast').hidden=id!=='tusu'||!!paper.length||!awards(meta.gatherings).paper.length;
    $('gatherListen').hidden=id!=='karam';
    if(id==='karam'){
      line.textContent=(miss?tr('Try again')+' · ':'')+(step+1)+'/3  '+
        [...rhythms[step]].map((s,i)=>i<prefix.length?'✓':s==='L'?'←':'→').join(' ');
    }else{
      props.tiers.forEach(({tier,paint},i)=>{
        tier.visible=i<paper.length;
        if(tier.visible)paint(palette[paper[i]]);
      });
      line.textContent=paper.length===3?tr('Finish'):tr('Choose a colour')+' · '+(paper.length+1)+'/3';
      pads.hidden=paper.length===3;
    }
    $('gatherDone').hidden=id!=='tusu'||paper.length!==3;
    $('gatherDone').textContent=tr('Finish');
    $('gatherUndo').hidden=id!=='tusu'||!paper.length;
    $('gatherUndo').textContent=tr('Undo');
  }
  function finish(){
    const old=meta.gatherings,result=finishGame(old,id,paper);
    meta.gatherings=result.data;
    if(!W.farm.credit(result.reward)){
      meta.gatherings=old;C.toast(tr('Could not save. Try again.'),2200);return false;
    }
    stop();C.track?.('gather.done');
    if(result.ribbon)W.farm.redraw();
    C.toast(tr(result.ribbon?'New ribbon at your farm!':'Festival complete')+(result.reward?' · +5 '+tr('coins'):''),2300);
    C.player().play('Victory',{once:true,fade:.15});
    return true;
  }
  $('gatherLast').onclick=()=>{
    if(id==='tusu'){paper=awards(meta.gatherings).paper;render();}
  };
  $('gatherListen').onclick=()=>{
    if(id!=='karam')return;
    const token=++preview;
    prefix='';render();
    [...rhythms[step]].forEach((side,i)=>setTimeout(()=>{
      if(token!==preview||game.menuOpen||id!=='karam')return;
      direction=side==='L'?-1:1;pulse=.42;drumSound(direction<0?'T':'U',true);
    },i*480));
  };
  function play(i){
    preview++;
    if(!id||game.menuOpen||game.mode!=='story')return;
    if(id==='tusu'){
      if(paper.length<3){paper.push(i);C.sfx.thud?.(.3);render();}
      return;
    }
    if(id!=='karam')return;
    const next=beat(step,prefix,i?'R':'L');
    drumSound(i?'U':'T',true);direction=i?1:-1;pulse=.42;
    if(next.round===3){if(!finish()){prefix='';render();}return;}
    step=next.round;prefix=next.prefix;render(next.miss);
  }
  function stop(){
    book.close();
    if(!id)return false;
    preview++;props.root.visible=false;
    if(id!=='baha'){
      S.focus=null;S.mode='walk';panel.hidden=true;pads.hidden=false;
      document.documentElement.classList.remove('gathering');
      snapCam();
    }
    id='';S.act=false;return true;
  }
  $('gatherExit').onclick=stop;
  $('gatherDone').onclick=()=>{if(id==='tusu'&&paper.length===3)finish();};
  $('gatherUndo').onclick=()=>{if(id==='tusu'){paper.pop();render();}};
  addEventListener('keydown',e=>{
    if(!id||game.menuOpen||game.mode!=='story')return;
    if(e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();stop();return;}
    if(id==='baha')return;
    const i=id==='karam'?['ArrowLeft','ArrowRight'].indexOf(e.code):['Digit1','Digit2','Digit3'].indexOf(e.code);
    if(i>=0){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)play(i);}
  },true);
  return {labels,stop,get active(){return id;},
    back:()=>book.close()||(!game.menuOpen&&stop()),
    target:()=>id==='baha'?{pos:stops[step],text:tr('Baha')+' · '+tr('Flowers')+' '+step+'/3'}:null,
    action(){
      if(id!=='baha'||S.jy>0||game.p.pos.distanceTo(stops[step])>1.85)return null;
      return {label:'GATHER',text:'Flowers',go:()=>{
        if(step===2){finish();return;}
        props.pieces[step++].visible=false;S.lock=.35;
        C.player().play('PickUp',{once:true,fade:.12,ts:1.6});
      }};
    },
    update(dt){
      W.routes.update?.(dt);   // this runs every frame while the player is away: the village's own people are kept alive from here
      if(id)props.dress(seasonAt());
      if(id!=='karam')return;
      pulse=Math.max(0,pulse-dt);
      const k=C.reduceMotion?0:Math.sin(pulse*Math.PI/.42);
      for(const a of props.dancers){a.mixer.update(dt);a.wrap.rotation.z=-direction*k*.18;a.wrap.position.y=k*.17;}
      C.player().wrap.rotation.y+=direction*k*.38;
      C.player().wrap.position.y+=k*.15;
    }
  };
}
