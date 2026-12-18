import { ROAD_Z } from './routes.js';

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
  return {stamps,paper};
}
export function finishGame(raw,id,paper){
  const data=awards(raw);
  if(!gatherings.some(g=>g[0]===id))return null;
  if(id==='tusu'){
    data.paper=awards({paper}).paper;
    if(!data.paper.length)return null;
  }
  const reward=data.stamps.includes(id)?0:5;
  if(reward)data.stamps.push(id);
  return {data,reward};
}
export function beat(round,prefix,side){
  const goal=rhythms[round];
  if(!goal||!['L','R'].includes(side)||!goal.startsWith(prefix))return null;
  const hits=prefix+side;
  if(!goal.startsWith(hits))return {round,prefix:'',miss:true};
  return hits===goal?{round:round+1,prefix:''}:{round,prefix:hits};
}

const trail=[[-3,3],[-6,-1],[-4,-6]];
// The camera only sees these props while the player is participating.
function makeProps(C,id){
  const T=C.THREE, root=new T.Group(), pieces=[],tiers=[],dancers=[];
  const wood=0x784127,cream=0xffefb6;
  function add(geo,color,x,y,z,parent=root){
    const m=new T.Mesh(geo,C.Mat({color,roughness:1}));
    m.position.set(x,y,z);parent.add(m);return m;
  }
  const pole=(x,y,z,r,h,parent)=>add(new T.CylinderGeometry(r,r,h,7),wood,x,y,z,parent);
  const ball=(x,y,z,r,color,parent)=>add(new T.DodecahedronGeometry(r),color,x,y,z,parent);
  function group(x,z){
    const g=new T.Group();g.position.set(x,0,z);root.add(g);return g;
  }
  // Collapse each rigid group to one draw, retaining per-vertex colours.
  function batch(g){
    const parts=g.children.map(m=>{
      m.updateMatrix();
      const geom=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
      geom.applyMatrix4(m.matrix);geom.deleteAttribute('uv');
      const rgb=new Float32Array(geom.attributes.position.count*3);
      for(let i=0;i<rgb.length;i+=3)m.material.color.toArray(rgb,i);
      geom.setAttribute('color',new T.BufferAttribute(rgb,3));
      m.geometry.dispose();m.material.dispose();return geom;
    });
    g.clear();g.add(new T.Mesh(C.mergeGeometries(parts),C.Mat({vertexColors:true})));
    parts.forEach(p=>p.dispose());
  }
  if(id==='baha'){
    for(const [x,z] of trail){
      const g=group(x,z);
      for(let j=-2;j<=2;j++){
        const y=.65+.15*Math.cos(j*2),u=j*.25,v=Math.sin(j)*.25;
        pole(u,y/2,v,.024,y,g);
        ball(u+.08,y*.52,v,.14,0x539e39,g).scale.set(1.4,.6,1);
        for(let i=0;i<5;i++){
          const a=i*Math.PI*.4;
          ball(u+.11*Math.cos(a),y+.1*Math.sin(a),v,.094,cream,g);
        }
        ball(u,y,v+.06,.08,palette[1],g);
      }
      batch(g);pieces.push(g);
    }
  }else if(id==='karam'){
    const tree=group(0,2.3);
    pole(0,1.4,0,.095,2.8,tree);
    for(let i=-2;i<=2;i++){
      pole(i*.18,2.1,0,.04,1.5,tree).rotation.z=-i*.29;
      ball(i*.37,2.95-Math.abs(i)*.23,0,.46,i%2?0x4f983f:0x88b82e,tree);
    }
    batch(tree);
    for(const side of [-1,1])for(let j=0;j<3;j++){
      const g=group(side*(1+j*.78),1.5+j*.48);
      for(const s of [-1,1]){
        pole(s*.13,.36,0,.08,.69,g);
        pole(s*.34,1.05,0,.07,.48,g).rotation.z=s*1.2;
      }
      add(new T.CylinderGeometry(.21,.35,.78,8),[cream,palette[0],palette[2]][j],0,.83,0,g);
      add(new T.CylinderGeometry(.30,.32,.11,8),palette[1],0,.67,0,g);
      ball(0,1.43,0,.24,0x995530,g);
      ball(0,1.56,-.04,.23,0x372124,g);
      batch(g);dancers.push(g);
    }
  }else{
    const frame=group(0,2.6);
    for(const s of [-1,1])pole(s*.5,1.5,0,.04,3,frame).rotation.z=s*.27;
    for(let i=0;i<=3;i++){
      const w=1.08-.21*i;
      pole(0,.48+i*.73,0,.045,2*w,frame).rotation.z=Math.PI/2;
      if(i===3)break;
      const tier=group(0,2.6);
      const wrap=add(new T.CylinderGeometry(w-.21,w,.7,6),cream,0,.85+i*.73,0,tier);
      for(let n=0;n<6;n++){
        const a=n*Math.PI/3;
        const d=add(new T.OctahedronGeometry(.17),cream,Math.sin(a)*w,.84+i*.73,Math.cos(a)*w,tier);
        d.scale.y=1.48;
      }
      tiers.push({tier,wrap});
    }
    ball(0,3,0,.21,palette[1],frame);batch(frame);
  }
  root.position.z=ROAD_Z;C.scene.add(root);
  return {root,pieces,tiers,dancers};
}

export function festivalGames(C,S,W,tr,snapCam,drumSound){
  const {meta,game,$,THREE:T}=C, cache=new Map();
  const menu=$('gatherings'),panel=$('gatherPanel'),pads=$('gatherPads');
  const stops=trail.map(([x,z])=>new T.Vector3(x,0,z+ROAD_Z));
  let id='',props,step=0,prefix='',paper=[],pulse=0,direction=1;
  let preview=0;
  $('trailEnd').onclick=()=>{stop();C.closePause();};
  function labels(){
    $('trailEnd').hidden=id!=='baha';
    $('trailEnd').textContent=tr('End trail');
    const data=awards(meta.gatherings);
    $('gatherTitle').textContent=tr('Festivals')+' · '+data.stamps.length+'/3';
    for(const [key,name,desc] of gatherings){
      const btn=$('play-'+key);
      btn.textContent=(data.stamps.includes(key)?'✓ ':'')+tr(name);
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
      id=key;step=0;prefix='';paper=[];pulse=0;C.track?.('gather.'+key);
      if(!cache.has(id))cache.set(id,makeProps(C,id));
      props=cache.get(id);props.root.visible=true;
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
      props.tiers.forEach(({tier,wrap},i)=>{
        tier.visible=i<paper.length;
        if(tier.visible)wrap.material.color.setHex(palette[paper[i]]);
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
    C.toast(tr('Festival complete')+(result.reward?' · +5 '+tr('coins'):''),2300);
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
    back:()=>!game.menuOpen&&stop(),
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
      if(id!=='karam')return;
      pulse=Math.max(0,pulse-dt);
      const k=C.reduceMotion?0:Math.sin(pulse*Math.PI/.42);
      for(const g of props.dancers){g.rotation.z=-direction*k*.18;g.position.y=k*.17;}
      C.player().wrap.rotation.y+=direction*k*.38;
      C.player().wrap.position.y+=k*.15;
    }
  };
}
