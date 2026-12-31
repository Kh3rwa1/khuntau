// West of the first bend on the River village road. All coordinates are in
// the same world as the road. Only build the clearing when it comes into view.
const lake=[-57,-111], tree=[-39,-113], hut=[-44,-123], cartHome=[-33,-107];
const plots=[[-36,-99],[-41,-99],[-46,-99]];
const items=[[-35,-115],[-42,-119],[-33,-117]];
const penRails=[-92.7,-95.35], radii=[.28,.34,.44];
// The same capsule describes the painted rail, its end posts and the
// clearance required to put a load down beside it.
const railGap=(x,z,rail)=>Math.hypot(x-clamp(x,-47,-39),z-rail);
const banks=[[-57,-101.4],[-66.6,-111]];
const dist=(p,[x,z])=>Math.hypot(p.x-x,p.z-z);
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const validPoint=q=>Array.isArray(q)&&q.length===2&&q.every(Number.isFinite)&&
  q[0]>=-70&&q[0]<=-31&&q[1]>=-131&&q[1]<=-92&&Math.hypot(q[0]+57,q[1]+111)>9.3&&
  !(Math.abs(q[0]+44)<2.65&&Math.abs(q[1]+123)<2.25)&&Math.hypot(q[0]+39,q[1]+113)>.7;
const interval=60000;
export function readClearing(raw,now=Date.now()){
  const count=(v,n)=>Number.isInteger(v)&&v>=0&&v<=n?v:0;
  const time=v=>count(v,now+interval*2);
  const size=count(raw?.size,3);
  return {size,found:count(raw?.found,15),
    beds:plots.map((_,i)=>i<size?time(raw?.beds?.[i]):0),
    flock:[0,1,2].map(i=>{
      const b=raw?.flock?.[i],stage=count(b?.stage,3);
      return {stage,next:stage?time(b.next):0};
    }),
    props:items.map((at,i)=>validPoint(raw?.props?.[i])?raw.props[i].slice():at.slice())};
}

// The farm lies behind its hedge: you come in by the trail, by the footpath through the gap, and there is a cave in the
// rocks to the west. Everything between these places and the open land is hedge or rock you can see (build() below), and
// whoever gets into it is put back on the nearer side, inside or out. LAND: x0 x1 z0 z1.
const LAND=[-69.8,-30.1,-131.5,-91.5], TRAIL=[-33,-24,-115,-109], PATH=[-31,-24,-98,-94.6], CAVE=[-83,-68,-124.32,-121.68];
const SOLID=[[-76.2,-25.9,-136.5,-86.5,2.7],[-85.3,-75,-128.9,-117.1],[-87.9,-85,-127.2,-118.8]];   // the hedge and cliff, the rocks over the cave, their western end
const within=(q,[l,r,t,b,c=1.6])=>q.x>l && q.x<r && q.z>t && q.z<b && Math.min(q.x-l,r-q.x)+Math.min(q.z-t,b-q.z)>c;   // round corners
function radial(p,[x,z],radius){
  const dx=p.x-x,dz=p.z-z,d=Math.hypot(dx,dz);
  p.x=x+(d?dx/d:1)*radius;p.z=z+(d?dz/d:0)*radius;
}
export function outdoors(C,S,W,tr,fishStart,ripple,collide){
  const {THREE:T,game}=C,p=game.p;
  const v=([x,z],y=0)=>new T.Vector3(x,y,z);
  const turn=v([-19,-112]),gate=v([-31,-112]),field=v(plots[0]);
  const place=W.farm.addPlace({title:'Lakeside farm',directory:false,pos:()=>field,near:4});
  const button=C.$('lakeGuide');
  const selected=()=>W.farm.target()?.pos===field;
  button.onclick=()=>{
    if(selected()){place.clear();labels();}
    else {place.show();C.closePause();}
  };
  function labels(ch=1){
    button.hidden=!S.on || ch<1 || W.routes.away;
    button.classList.toggle('on',selected());
    button.textContent=tr('Lakeside farm');
    button.title=tr('Swim, row and grow rice');
  }
  let state=readClearing(C.meta.clearing),art,mode='',held=-1,climb,clock=0,wake=0;
  const heading=new T.Vector3(),cartAt=v(cartHome),boatAt=v([-49.6,-111]);
  let boatYaw=-Math.PI/2,cartYaw=Math.PI,travel=0;
  const say=msg=>C.toast(tr(msg),1900);
  // Commit the inventory and its cost together. No change to scene state
  // or item ownership if the save fails or the balance has changed.
  function change(delta,edit,msg){
    const before=C.meta.clearing, next=readClearing(state);
    edit(next); C.meta.clearing=next;
    if(!(delta<0?W.farm.spend(-delta):W.farm.credit(delta))){
      C.meta.clearing=before;
      say(W.farm.balance() < -delta?'Not enough coins':'Could not save');return false;
    }
    state=next;if(msg)say(msg);return true;
  }
  function find(bit,msg){
    if(!(state.found&bit))change(2,s=>s.found|=bit,msg);
  }
  // True when q is on the farm's own ground (then nothing else has to be looked at)
  function bound(q,vehicle=false){
    const inside=SOLID.filter(r=>within(q,r)), cart=mode==='cart' && q===p.pos;
    if(!inside.length)return false;
    let best=Infinity,x,z,outside=false;
    const near=(u,v,out)=>{const d=(u-q.x)**2+(v-q.z)**2;if(d<best){best=d;x=u;z=v;outside=out;}};
    for(const r of [LAND,TRAIL,PATH,CAVE])near(clamp(q.x,r[0],r[1]),clamp(q.z,r[2],r[3]),false);
    for(const r of inside)for(const [u,v] of [[r[0],q.z],[r[1],q.z],[q.x,r[2]],[q.x,r[3]]])
      if(!SOLID.some(o=>o!==r && within({x:u,z:v},o)))near(u,v,true);
    q.x=x;q.z=z;
    if(outside)return false;
    if(held>=0 && q===p.pos && q.x>-29){held=-1;say('You leave it at the farm');}   // what you carry stays here
    if(climb)return true;
    if((vehicle || cart || held>=0) && dist(q,lake)<9.4)radial(q,lake,9.4);
    if(dist(q,tree)<.62)radial(q,tree,.62);
    for(let i=0;i<state.props.length;i++){
      if(i===held)continue;
      const point=state.props[i], radius=radii[i]+.32;
      if(dist(q,point)<radius)radial(q,point,radius);
    }
    if(vehicle || cart || !(S.jy>.9)){
      for(const z of penRails)if(railGap(q.x,q.z,z)<.39)
        radial(q,[clamp(q.x,-47,-39),z],.39);
    }
    const dx=q.x-hut[0], dz=q.z-hut[1];
    if(Math.abs(dx)<2.6 && Math.abs(dz)<2.2){
      if(2.6-Math.abs(dx)<2.2-Math.abs(dz))q.x=hut[0]+Math.sign(dx||1)*2.6;
      else q.z=hut[1]+Math.sign(dz||1)*2.2;
    }
    return true;
  }
  function guide(){
    const q=p.pos;
    if(W.routes.away || S.inside)return;
    if(mode==='cart'){
      if(q.x<-23 && q.z>=-133 && q.z<=-90)
        return {pos:q.x<-32?gate:turn,text:tr('River village')+' · '+tr('Hill village'),road:true};
      return; // let the road signs lead to the fork
    }
    const toField=selected();
    if(q.x<-23 && q.z>=-133 && q.z<=-90){
      const exit=q.x<-71;
      if(!exit && toField)return {pos:field,text:tr('Lakeside farm')};
      return {pos:exit?gate:field,text:exit?tr('Stone passage'):tr('Lakeside farm')+' · '+state.size+'/3',road:true};
    }
    if(toField)return {pos:q.z>-38?v([-7,-42]):q.z>-70?v([-13,-75]):q.z>-108 || q.z<-116?turn:gate,text:tr('Lakeside farm')};
  }
  function start(next){
    mode=next;p.vel.set(0,0,0);S.jy=S.jvy=0;S.brace=null;
    C.player().play('Idle',{fade:.13});
  }
  function mount(target,angle,next){
    p.pos.copy(target);p.yaw=angle;start(next);
  }
  function ascend(roof){
    const at=roof?hut:tree;
    climb={from:v([at[0],at[1]+(roof?2.48:.95)]),to:v([at[0],at[1]+(roof?1.52:.68)],roof?3:3.55),t:0};
    mount(climb.from,Math.PI,'up');
  }
  // The wheel rims, shafts, yoke and two oxen have a footprint much
  // wider than a rider. All probes stay in world coordinates across villages.
  const cartProbe=new T.Vector3();
  const footprint=[[-.72,-.72],[.72,-.72],[-.72,0],[.72,0],
    [0,-.72],[-.48,1.05],[.48,1.05],[-.74,2.32],[0,2.32],[.74,2.32],[-.65,3.14],[.65,3.14]];
  function resolveCart(dt){
    const q=p.pos,fx=Math.sin(cartYaw),fz=Math.cos(cartYaw);
    // Keep the axle behind the team. Slide along a wall rather than
    // driving the other ox through it. Recheck the axle after corrections.
    for(let pass=0;pass<2;pass++){
      let changed=false;
      for(const [right,ahead] of footprint){
        const x=q.x+ahead*fx+right*fz,z=q.z+ahead*fz-right*fx;
        cartProbe.set(x,0,z);
        collide(cartProbe,undefined,0,true);
        const dx=cartProbe.x-x,dz=cartProbe.z-z,len=dx*dx+dz*dz;
        if(len<1e-8)continue;
        q.x+=dx;q.z+=dz;
        const inward=(p.vel.x*dx+p.vel.z*dz)/len;
        if(inward<0){p.vel.x-=dx*inward;p.vel.z-=dz*inward;}
        changed=true;
      }
      if(!changed)break;
    }
    // Only rotate the wheels for actual travel along the cart, not for
    // an outward correction or while the stick is pressed into a wall.
    travel+=clamp((q.x-cartAt.x)*fx+(q.z-cartAt.z)*fz,-7*dt,7*dt);
  }
  // Expose only the footprint to walkers. Nobody else steers the cart.
  function cartBodies(visit){
    const fx=Math.sin(cartYaw),fz=Math.cos(cartYaw);
    for(const along of [-.25,1.22,2.64])visit(cartAt.x+fx*along,cartAt.z+fz*along,1.12);
  }
  function avoidCart(q){
    if(mode==='cart' || Math.abs(q.x-cartAt.x)>5 || Math.abs(q.z-cartAt.z)>5)return;
    const fx=Math.sin(cartYaw),fz=Math.cos(cartYaw);
    const x=q.x-cartAt.x,z=q.z-cartAt.z;
    const side=x*fz-z*fx,along=x*fx+z*fz;
    if(Math.abs(side)>=1.3 || along<=-1.32 || along>=3.75)return;
    const back=along+1.32,front=3.75-along;
    if(1.3-Math.abs(side)<Math.min(back,front)){
      const d=Math.sign(side||1)*1.3-side;
      q.x+=fz*d;q.z-=fx*d;
    }else{
      const d=back<front?-back:front;
      q.x+=fx*d;q.z+=fz*d;
    }
  }
  function drive(dt,free,mv,mag){
    if(!free)return;
    const q=p.pos;
    if(climb){
      if(mode==='perch')return;
      climb.t=clamp(climb.t+(mode==='up'?1:-1)*dt/1.55,0,1);
      const t=climb.t;
      q.lerpVectors(climb.from,climb.to,t*t*(3-2*t));
      if(t===1)start('perch');
      if(t===0){climb=null;start('');p.yaw=0;}
      return;
    }
    const cart=mode==='cart',boat=mode==='boat',speed=cart?(W.routes.surface?.(q)==='road'?6.4:4.8):boat?3.85:2.15;
    const target=Math.atan2(mv.x,mv.z);
    if(mag>.08)p.yaw=C.turnTo(p.yaw,target,cart?3.6:boat?4.3:8,dt);
    // Slow the team for tight turns, so the axle cannot skid into the hedge.
    const pace=cart?Math.max(0,Math.cos(target-p.yaw)):1;
    heading.set(Math.sin(p.yaw),0,Math.cos(p.yaw)).multiplyScalar(speed*mag*pace);
    p.vel.lerp(heading,1-Math.exp(-(boat?2.1:cart?3.4:7)*dt));
    q.addScaledVector(p.vel,dt);
    if(cart){
      cartYaw=p.yaw;
    }else{
      const d=dist(q,lake);
      if(boat){
        if(d>7.65)radial(q,lake,7.65);
        boatAt.copy(q);boatYaw=p.yaw;
      }else if(d>8.75){start('');return;}
      if(!C.reduceMotion && p.vel.lengthSq()>.1 && (wake-=dt)<=0){
        wake=.34;ripple(q.x-.5*Math.sin(p.yaw),q.z-.5*Math.cos(p.yaw),boat?1.25:.68);
      }
    }
  }
  const prompt=(label,text,go,pos)=>({label,text,go,pos});
  function action(){
    const q=p.pos;
    if(!art?.root.visible || S.jy>0)return;
    if(W.routes.away && mode!=='cart' && dist(q,[cartAt.x,cartAt.z])>2.25)return;
    if(climb)return mode==='perch'?prompt('DOWN','Climb down',()=>start('down')):null;
    if(mode==='cart')return prompt('STOP','Leave the bullock cart',()=>{
      // Step down on open ground even when parked alongside a fence.
      for(const turn of [Math.PI/2,-Math.PI/2,Math.PI]){
        const x=q.x+1.48*Math.sin(cartYaw+turn),z=q.z+1.48*Math.cos(cartYaw+turn);
        cartProbe.set(x,0,z);
        collide(cartProbe,undefined,0,true);
        if(Math.hypot(cartProbe.x-x,cartProbe.z-z)<.12){
          start('');q.copy(cartProbe);return;
        }
      }
      say('Move the cart to open ground');
    });
    if(mode==='boat')return prompt('EXIT','Step out of the boat',()=>{
      if(dist(q,lake)>6.8){radial(q,lake,9.3);start('');}
      else {q.x+=1.45*Math.cos(boatYaw);q.z-=1.45*Math.sin(boatYaw);start('swim');}
    });
    if(held>=0)return prompt('PLACE','Set it down',()=>{
      const at=[q.x+.85*Math.sin(p.yaw),q.z+.85*Math.cos(p.yaw)];
      cartProbe.set(at[0],0,at[1]);
      avoidCart(cartProbe);W.rides.avoidBikes(cartProbe);
      if(!validPoint(at) || dist(cartProbe,at)>.001 ||
         penRails.some(z=>railGap(...at,z)<radii[held]+.08) ||
         state.props.some(([x,z],i)=>i!==held&&Math.hypot(x-at[0],z-at[1])<radii[i]+radii[held]))
        return say('Find clear ground at the farm');
      if(change(0,s=>s.props[held]=at))held=-1;
    });
    if(q.distanceTo(boatAt)<2.4)return prompt('ROW','Take the boat',()=>mount(boatAt,boatYaw,'boat'),boatAt);
    if(mode==='swim')return;
    // Compare distances rather than letting a parked cart hide a harvest.
    let best=Infinity,result;
    function offer(at,r,label,text,go){
      const d=Math.hypot(q.x-at.x,q.z-at.z);
      if(d<r && d<best){best=d;result=prompt(label,text,go,at);}
    }
    offer(cartAt,2.25,'RIDE','Drive the bullock cart',()=>mount(cartAt,cartYaw,'cart'));
    offer(v(tree),2,'CLIMB','Climb the sal tree',()=>ascend(false));
    offer(v([-44,-120.6]),1.75,'CLIMB','Climb to the roof',()=>ascend(true));
    banks.forEach(at=>offer(v(at),1.7,'FISH','Fish from the bank',()=>fishStart(v(at),v(lake))));
    state.props.forEach((at,i)=>offer(v(at),1.42,'LIFT',['Carry the pot','Carry the basket','Carry the bundle'][i],()=>{held=i;}));
    const now=Date.now();
    plots.forEach((at,i)=>{
      const pos=v(at),end=state.beds[i],cost=i*4;
      if(i===state.size)offer(pos,2.28,'BUILD',tr(i?'Extend farm':'Build farm')+' · '+cost,()=>change(-cost,s=>s.size++,'Rice bed ready'));
      else if(i<state.size){
        if(!end)offer(pos,2.28,'SOW','Plant rice',()=>change(0,s=>s.beds[i]=now+interval));
        else if(now>=end)offer(pos,2.28,'REAP','Harvest rice · +3',()=>change(3,s=>s.beds[i]=0,'Harvest rice · +3'));
        else offer(pos,2.28,'CHECK',tr('Rice growing')+' · '+Math.ceil((end-now)/1000)+' s',()=>say('Rice growing'));
      }
    });
    art.birds.forEach((bird,i)=>{
      const b=state.flock[i],pos=bird.position;
      if(!b.stage)offer(pos,1.65,'CATCH','Catch the chick',()=>change(0,s=>s.flock[i].stage=1,'Chick moved to the pen'));
      else if(now<b.next)offer(pos,1.6,'CHECK',tr('Resting')+' · '+Math.ceil((b.next-now)/1000)+' s',()=>say('Resting'));
      else if(b.stage<3)offer(pos,1.6,'FEED','Feed the chick',()=>change(0,s=>{
        s.flock[i]={stage:b.stage+1,next:now+interval/2};
      },b.stage===2?'Your hen is grown':'The chick is growing'));
      else offer(pos,1.6,'EGGS','Gather eggs · +2',()=>change(2,s=>s.flock[i].next=now+interval,'Gather eggs · +2'));
    });
    return result;
  }
  function update(dt,a){
    const q=p.pos,near=!S.inside&&(mode==='cart' || dist(q,[cartAt.x,cartAt.z])<60 || q.z<-73&&q.z>-175&&q.x<25);
    if(mode==='cart')cartAt.copy(q);
    if(!near){if(art)art.root.visible=false;return;}
    if(!art)art=build(C);
    if(!W.team?.passenger && !W.rides.current && !mode && S.mode==='walk' && S.jy<=0 && dist(q,lake)<8.55){
      start('swim');C.effects.burst('splash',q);
    }
    art.root.visible=true;
    const {boat,cart,wheels,oxen,props,birds,beds,paddle}=art;
    clock+=dt;
    const bob=C.reduceMotion?0:Math.sin(clock*3)*.037;
    if(mode==='swim')a.wrap.position.y-=1.13-bob;
    if(mode==='boat')a.wrap.position.y+=.24+bob;
    if(mode==='cart')a.wrap.position.y+=.69;
    boat.position.copy(boatAt);boat.position.y=.09+bob;boat.rotation.y=boatYaw;
    paddle.rotation.x=mode==='boat' && !C.reduceMotion?Math.sin(clock*4)*.72:0;
    paddle.visible=mode==='boat';
    const delta=cartYaw-cart.rotation.y;
    const turnRate=dt>0?Math.atan2(Math.sin(delta),Math.cos(delta))/dt:0;
    cart.position.copy(cartAt);cart.rotation.y=cartYaw;
    for(const w of wheels)w.rotation.x=travel/.57;
    // A parked team can be 800 metres from the farm. Keep its bones
    // asleep when the player is back at the lake or in another village.
    const distance=cartAt.distanceToSquared(q);
    cart.visible=distance<60*60;
    if(cart.visible && (C.QUALITY || distance<28*28)){
      const walking=mode==='cart' && p.vel.lengthSq()>.08;
      const clip=walking?'Walk':'Idle', speed=walking?p.vel.length()/1.6:1;
      for(const ox of oxen){
        const change=ox.curName!==clip;
        // The outside ox has a longer path through each turn.
        const turn=walking?clamp(ox.wrap.position.x*turnRate/1.6,-.5,.5):0;
        ox.play(clip,{ts:clamp(speed-turn,.6,2.6)});
        if(change && ox===oxen[1] && ox.current)ox.current.time=.37*ox.current.getClip().duration;
        ox.mixer.update(dt);
      }
    }
    const now=Date.now();
    beds.forEach(({marker,dirt,rice},i)=>{
      marker.visible=i===state.size;dirt.visible=i<state.size;
      rice.visible=!!state.beds[i];
      rice.scale.y=clamp(1-(state.beds[i]-now)/interval,.09,1);
      rice.material.color.setHex(state.beds[i]<=now?0xe9b549:0x8eb447);
    });
    birds.forEach((b,i)=>{
      const age=state.flock[i].stage,phase=clock*(.66+i*.11)+i*2.5;
      const r=age?.39:2.6;
      b.position.set((age?-42-i*2:-37-i*5)+r*Math.sin(phase),.04+Math.abs(Math.sin(phase*7))*.052,
        (age?-94:-104)+r*.62*Math.cos(phase));
      b.rotation.y=Math.atan2(Math.cos(phase),-.62*Math.sin(phase));
      b.scale.setScalar(age===3?1:age===2?.8:.61);
    });
    props.forEach((obj,i)=>{
      const [x,z]=state.props[i];
      if(i===held)a.wrap.localToWorld(obj.position.set(0,.76,.44));
      else obj.position.set(x,.035,z);
    });
    if(!W.rides.current && !mode && S.mode==='walk'){
      if(q.x<-24 && q.x>-29 && Math.abs(q.z+96)<1.3)find(1,'Hidden path · +2');
      if(q.x<-80)find(2,'Cave spring · +2');
      banks.forEach((at,i)=>{if(dist(q,at)<1.7)find(4<<i,'Fishing spot · +2');});
    }
  }
  function pose(a,bend,reach){
    if(!mode && held<0)return false;
    const stroke=C.reduceMotion?0:Math.sin(clock*(mode==='swim'?5:4));
    for(const side of ['L','R']){
      const sign=side==='L'?1:-1,beat=sign*stroke;
      if(held>=0)reach(a,side,sign*.23,.96,.44);
      else if(mode==='swim'){
        bend(a,'UpperLeg'+side,.35*beat);
        reach(a,side,.43*sign,1.36+.14*beat,.17+.46*beat);
      }else if(climb && mode!=='perch'){
        const step=Math.sin(climb.t*16)*sign;
        reach(a,side,sign*.24,1.44+.32*step,.38);
        bend(a,'UpperLeg'+side,-.52+.47*step);bend(a,'LowerLeg'+side,.69-.58*step);
      }else if(mode==='boat' || mode==='cart'){
        const row=mode==='boat';
        reach(a,side,row?.46+sign*.22:.23*sign,row?1.15-sign*.23:1.08,.36+(row?.16*stroke:0));
        bend(a,'UpperLeg'+side,-.26);bend(a,'LowerLeg'+side,.36);
      }
    }
    if(mode==='swim'){bend(a,'Torso',.48,stroke*.29);bend(a,'Neck',-.37);}
    if(mode==='boat')bend(a,'Torso',.18+.15*stroke,.14*stroke);
    return true;
  }
  function blocked(q){
    if(!art?.root.visible)return false;
    if(q.y<3.25 && Math.abs(q.x+44)<2.85 && Math.abs(q.z+123)<2.36)return true;
    if(dist(q,tree)<(q.y>5.2?2.7:.54))return true;
    // the hedge and the rocks, by the same outlines that stop you, up to their height
    return SOLID.some((r,i)=>q.y<(i?5.6:q.x<-70?4.4:3.1) && within(q,r)) && ![LAND,TRAIL,PATH,CAVE].some(([l,r,t,b])=>q.x>l && q.x<r && q.z>t && q.z<b);
  }
  function camera(cam,look){
    const q=p.pos;
    if(!art?.root.visible)return false;
    if(climb && climb.to.y>3){
      cam.set(q.x+3.4,q.y+1.3,q.z+4.6);look.set(q.x,q.y+.9,q.z);return true;
    }
    if(q.x>-68 || Math.abs(q.z+123)>2.45)return false;
    cam.set(q.x+4.6,2.28,-123);look.set(q.x-.45,1.06,q.z);return true;
  }
  function stop(){
    if(art)art.root.visible=false;
    held=-1;mode='';climb=null;
  }
  return {action,drive,update,pose,stop,guide,bound,blocked,camera,labels,avoidCart,resolveCart,cartBodies,
    get active(){return !!mode;},get busy(){return !!mode||held>=0;},get mode(){return mode;}};
}

function build(C){
  const {THREE:T,kit}=C,root=new T.Group();
  root.name='Lakeside farm';C.scene.add(root);
  const paint=C.Mat({vertexColors:true,roughness:1});
  const group=(parent=root)=>{const g=new T.Group();parent.add(g);return g;};
  // One draw for all the fixed landforms, masonry, signs, fences and timber.
  const pieces=[];
  function batch(parent=root,mat=paint){
    const geo=C.mergeGeometries(pieces,false);
    pieces.splice(0).forEach(g=>g.dispose());
    const mesh=new T.Mesh(geo,mat);mesh.receiveShadow=true;parent.add(mesh);return mesh;
  }
  function add(geo,col,x,y,z,angle=0){
    const g=geo.index?geo.toNonIndexed():geo;
    g.deleteAttribute('uv');pieces.push(kit.vc(g.rotateZ(angle).translate(x,y,z),col));
  }
  const block=(x,y,z,w,h,d,col,a)=>add(new T.BoxGeometry(w,h,d),col,x,y,z,a);
  const stone=(x,y,z,w,h,d,col)=>add(new T.DodecahedronGeometry(1).scale(w,h,d),col,x,y,z);
  const jar=(x,y,z,r,b,h,col)=>add(new T.CylinderGeometry(r,b,h,10),col,x,y,z);
  const wood=0x835134,reed=0xd79b4b,red=0xb84c2c,white=0xffe6af;
  const trail=new T.PlaneGeometry(4,16,1,4).rotateX(-Math.PI/2).rotateY(Math.PI/2);
  const uv=trail.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX()*.25,Math.floor(i/2)%2);
  root.add(new T.Mesh(trail.translate(-25,.054,-112),kit.road));
  // White arrow cut into a red-earth sign at the turn.
  block(-20,.89,-114,.16,1.78,.16,wood);
  block(-20,1.55,-114,1.88,.68,.15,red);
  for(const s of [-1,1])block(-20.44,1.55+s*.107,-114,.53,.095,.2,white,s*.51);
  block(-19.87,1.55,-114,1.16,.09,.19,white);
  const water=new T.Mesh(new T.CircleGeometry(9,48).rotateX(-Math.PI/2),C.scene.userData.waterMat);
  water.position.set(-57,.032,-111);root.add(water);
  for(let i=0;i<68;i++){
    const a=i*2*Math.PI/68,x=-57+9.17*Math.cos(a),z=-111+9.17*Math.sin(a);
    if(i%17<3 || i%17>14)continue;
    if(i%3)stone(x,.1,z,.51,.19+i%5*.065,.57,i%2?0x897364:0xc79e73);
    else for(let j=-1;j<=1;j++)block(x+j*.15,.3,z,.068,.85+j*.21,.09,0x859044,j*.31);
  }
  for(const [x,z] of banks){
    jar(x+.6,.24,z+.5,.29,.2,.46,reed);
    jar(x+.6,.47,z+.5,.235,.235,.01,wood);
    block(x+.6,.79,z+.5,.035,1.53,.04,white,-.27);
  }
  // Dyed mud walls, a white diamond frieze and ladder rungs.
  block(-44,1.44,-123,4.6,2.88,3.8,0xd78546);
  block(-44,.46,-123,4.65,.92,3.86,red);
  block(-44,2.9,-123,5.13,.2,4.16,wood);
  for(let i=-5;i<=5;i++)block(-44+i*.38,.57,-121.045,.23,.23,.055,white,.785);
  block(-45.32,.96,-121.04,1.03,1.92,.1,0x503833);
  for(const s of [-1,1])block(-44+s*.41,1.6,-120.86,.1,3.2,.12,wood);
  for(let i=1;i<=9;i++)block(-44,i*.32,-120.86,.84,.08,.12,reed);
  jar(-39,2.8,-113,.23,.54,5.6,wood);
  block(-39,3.45,-112.42,2.25,.2,1.38,wood);
  for(let i=0;i<8;i++)block(-39,.36*i+.42,-112.53,.82,.08,.17,reed);
  for(let i=0;i<14;i++){
    const x=-71-i*.95;
    for(const s of [-1,1])stone(x,1.24,-123+s*3.68,2,3.2,2.05,i%2?0x705c58:0x614f4b);
    stone(x,4.18,-123,2,1.38,3.58,0x655252);
    if(i%3===2)stone(x,.42,-124.4,.23,.69,.24,0xeeb464);
  }
  stone(-85.5,1,-123,2.3,4.1,4,0x483944);
  jar(-81.7,.057,-123,1.22,1.22,.06,0x389e9d);
  for(let i=0;i<19;i++){
    const z=-132+2.24*i;
    if(Math.abs(z+123)>4)stone(-73,.51,z,2.9,1.88+i%3,2.6,i%2?0x82695a:0x937567);
    for(const end of [-134,-89])stone(-70+i*2.25,.24,end,2.82,.84+i%4*.37,2.21,0x887455);
  }
  for(const z of penRails){
    for(let i=0;i<=5;i++)block(-47+1.6*i,.48,z,.11,.96,.12,wood);
    for(const y of [.29,.74])block(-43,y,z,8.24,.1,.1,reed);
  }
  batch();
  // The unmarked footpath is visible through a gap in the hedgerow.
  for(let i=0;i<12;i++){
    stone(-19.5-i,.026,-96+.28*Math.sin(i),.73,.041,.48,i%2?0xbe9053:0xc19d6f);
  }
  for(let i=0;i<24;i++){
    const z=-132+i*1.78;
    if(Math.abs(z+112)>4.8 && Math.abs(z+96)>2.58)
      stone(-28,.46,z,1.83,1.3+.48*Math.cos(i),1.81,i%2?0x6c8a3d:0x547639);
    for(const edge of [-134,-89])stone(-72+i*1.86,1.07,edge,1.91,1.2+.78*Math.sin(i),1.86,i%3?0x6f903e:0x577b31);
  }
  for(let i=0;i<8;i++)stone(-39+Math.sin(i*2.4)*1.45,6.5+i%3*.5,-113.75+Math.cos(i*2.4)*1.29,2.16,1.4,1.93,i%2?0x678e39:0x52803a);
  batch(root,kit.shade(paint.clone(),{crown:true}));
  const beds=plots.map(([x,z])=>{
    block(x,.65,z,.13,1.3,.14,wood);
    block(x+.38,1.04,z,.78,.42,.06,red);
    block(x+.38,1.04,z,.1,.34,.07,white);block(x+.38,1.04,z,.36,.1,.07,white);
    // Small-mesh culling measures the object origin on budget phones.
    const marker=batch();
    marker.geometry.translate(-x,0,-z);marker.position.set(x,0,z);
    block(x,.053,z,4.65,.09,4.52,0x784334);
    for(const s of [-1,1]){
      block(x+s*2.2,.13,z,.18,.23,4.54,0xa16943);
      block(x,.13,z+s*2.14,4.32,.23,.18,0xa16943);
    }
    const dirt=batch();
    for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)for(const s of [-1,1])
      block(x+i*.55+s*.07,.47,z+j*.54,.082,.85+.05*(j%3),.15,0xffffff,s*.18);
    return {marker,dirt,rice:batch(root,paint.clone())};
  });
  jar(0,.16,0,.28,.16,.32,red);jar(0,.39,0,.14,.28,.15,red);jar(0,.49,0,.18,.16,.08,white);
  const pot=batch();
  jar(0,.19,0,.34,.21,.38,reed);jar(0,.38,0,.28,.28,.02,wood);
  for(let j=1;j<=3;j++)jar(0,.09*j,0,.22+.03*j,.22+.03*j,.027,wood);
  const basket=batch();
  for(let j=-2;j<=2;j++)block(0,.16,j*.092,.84+.04*j,.22,.085,reed);
  for(const j of [-1,1])block(j*.18,.16,0,.07,.26,.49,red);
  const props=[pot,basket,batch()];
  stone(0,.31,0,.21,.23,.29,0xe49229);stone(0,.54,.18,.17,.17,.17,0xffc454);
  block(0,.69,.16,.067,.14,.19,red);block(0,.51,.36,.07,.06,.11,red);
  for(const s of [-1,1]){
    block(s*.076,.11,0,.043,.22,.045,wood);block(s*.12,.57,.264,.046,.046,.055,0x24160f);
    stone(s*.15,.35,-.04,.11,.13,.21,0xc77221);
  }
  const bird=batch(),birds=[bird,bird.clone(),bird.clone()];
  root.add(birds[1],birds[2]);
  for(const obj of [...birds,...props])kit.softShadow(obj,.78,.59);
  const boat=group();
  block(0,.08,0,.91,.17,2.78,wood);
  for(const s of [-1,1]){
    block(s*.485,.18,0,.12,.38,2.8,red,s*-.23);
    block(0,.19,s*1.36,1.02,.35,.12,wood);
    block(0,.32,s*.87,.97,.08,.3,reed);
  }
  batch(boat);
  block(0,0,0,.06,2.1,.055,reed);block(0,-.96,0,.095,.46,.24,wood);
  const paddle=batch(boat);paddle.position.set(.68,.95,.34);paddle.rotation.z=.35;
  const cart=group(),wheels=[],oxen=[];
  kit.softShadow(cart,2.27,2.84);
  for(let i=-4;i<=4;i++)block(i*.16,.64,0,.153,.1,2,reed);
  for(const s of [-1,1]){
    block(s*.7,.89,0,.1,.42,2.07,wood);
    block(s*.38,.75,1.77,.09,.13,2.82,wood);
    block(s*.38,.9,2.46,.11,.32,.11,wood);
  }
  block(0,1.03,2.46,2.24,.13,.18,red);batch(cart);
  for(const s of [-1,1]){
    add(new T.TorusGeometry(.545,.065,5,16).rotateY(Math.PI/2),wood,0,0,0);
    for(let j=0;j<5;j++)add(new T.BoxGeometry(.075,.075,1.04).rotateX(j*Math.PI/5),reed,0,0,0);
    const wheel=batch(cart);wheel.position.set(s*.86,.57,0);wheels.push(wheel);
    const ox=C.actor(C.loaded.bull||C.loaded.cow,1.4,true);
    C.tint(ox,{Skin:s===1?0xc5966b:0xe0c9a5});ox.wrap.position.set(s*.65,0,2.28);
    // Match each animal's footprint in the existing instanced shadow batch.
    cart.add(ox.wrap);oxen.push(ox);
    ox.blob.scale.set(1.12,2.35,1);
  }
  return {root,boat,paddle,cart,wheels,oxen,props,birds,beds};
}
