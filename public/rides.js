// Local village rides. Parked frames, tyres and fittings share one draw per vehicle.
// Resolve the incoming velocity along the surface normal. A shallow scrape
// keeps some forward motion and steers parallel to the wall.
export function wheelContact(speed, yaw, nx, nz) {
  const length = Math.hypot(nx,nz) || 1, way = Math.sign(speed) || 1;
  const dx = Math.sin(yaw)*way, dz = Math.cos(yaw)*way;
  const side = (dz*nx - dx*nz)/length;
  const inward = Math.max(0, -(dx*nx + dz*nz)/length);
  const scrape = inward < .48 && Math.abs(side) > .85;
  return { side, force: Math.abs(speed)*inward,
    turn: scrape ? Math.sign(side)*Math.asin(inward) : 0,
    speed: scrape ? speed*Math.abs(side)*.76 : -way*Math.min(1,Math.abs(speed)*inward*.12) };
}

export function rides(C, S, {collide, homeW, hint, tr}) {
  const { THREE:T, game, input, scene, $ } = C, V = (x,y,z) => new T.Vector3(x,y,z);
  const H=C.houses[0], up=V(0,1,0), probe=V(), zero=V();
  const dark=0x27232b, chrome=0xdad5bc;
  function build(motor) {
    const parts=[], paint=motor?0xc43722:0x108c80, radius=motor?.355:.33;
    function add(g,color,x,y,z) {
      if(g.index) g=g.toNonIndexed();
      g.translate(x,y,z);
      const a=new Float32Array(g.attributes.position.count*3), c=new T.Color(color);
      for(let i=0;i<a.length;i+=3)c.toArray(a,i);
      g.setAttribute('color',new T.BufferAttribute(a,3)); parts.push(g);
    }
    function tube(a,b,r,col) {
      const d=V(...b).sub(V(...a)), m=V(...a).lerp(V(...b),.5);
      const g=new T.CylinderGeometry(r,r,d.length(),7);
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,d.normalize()));
      add(g,col,m.x,m.y,m.z);
    }
    const spokeParts=[];
    for(const sign of [-1,1]){
      const z=sign*.69;
      add(new T.TorusGeometry(radius-.04,motor?.077:.04,7,24).rotateY(Math.PI/2),dark,0,radius,z);
      add(new T.TorusGeometry(radius-.095,.018,5,24).rotateY(Math.PI/2),chrome,0,radius,z);
      tube([-.1,radius,z],[.1,radius,z],motor?.11:.045,dark);
      for(let n=0;n<5;n++){
        const y=Math.cos(n*Math.PI/5)*(radius-.09), f=Math.sin(n*Math.PI/5)*(radius-.09);
        tube([0,radius-y,z-f],[0,radius+y,z+f],motor?.02:.009,chrome);
        spokeParts.push([parts.at(-1),z]);
      }
    }
    for(const side of [-1,1]){
      const x=side*.095;
      tube([x,radius,.69],[x,.98,.43],.031,chrome);
      tube([x,radius,-.69],[0,.8,-.18],.023,paint);
      tube([x,radius,-.69],[0,.34,0],.025,dark);
      tube([0,.34,0],[side*.22,.34,0],.024,dark);
    }
    tube([0,.34,0],[0,.88,-.18],.034,paint);
    tube([0,.34,0],[0,.87,.46],.043,paint);
    tube([0,.8,-.18],[0,.87,.46],.037,paint);
    tube([0,.87,.46],[0,1.16,.34],.032,chrome);
    tube([-.39,1.16,.34],[.39,1.16,.34],.032,dark);
    add(new T.BoxGeometry(motor?.37:.25,.11,motor?.75:.34),dark,0,.86,motor?-.32:-.17);
    if(motor){
      add(new T.SphereGeometry(1,12,8).scale(.235,.195,.325),paint,0,.89,.18);
      add(new T.BoxGeometry(.35,.38,.52),0x42424a,0,.54,.02);
      for(let n=0;n<4;n++)add(new T.BoxGeometry(.39,.025,.3),chrome,0,.48+n*.055,.12);
      tube([.24,.34,-.2],[.24,.5,-.92],.068,chrome);
      tube([0,1,.46],[0,1,.62],.145,dark);
      tube([0,1,.62],[0,1,.64],.119,0xffefaa);
      add(new T.BoxGeometry(.23,.09,.08),0xff4925,0,.79,-.7);
    } else {
      add(new T.BoxGeometry(.35,.22,.27),0xc28844,0,1.02,.61);
      add(new T.BoxGeometry(.37,.04,.29),0xf6c966,0,1.13,.61);
    }
    const geometry=C.mergeGeometries(parts,false), pos=geometry.attributes.position;
    let offset=0;
    const spans=[];
    for(const part of parts){
      const wheel=spokeParts.find(([g])=>g===part), count=part.attributes.position.count;
      if(wheel)spans.push([offset,offset+count,wheel[1]]);
      offset+=count; part.dispose();
    }
    const rest=pos.array.slice();
    function spin(angle){
      const c=Math.cos(angle),s=Math.sin(angle);
      for(const [start,end,z] of spans)for(let i=start;i<end;i++){
        const y=rest[i*3+1]-radius,d=rest[i*3+2]-z;
        pos.setXYZ(i,rest[i*3],radius+y*c-d*s,z+y*s+d*c);
      }
      pos.needsUpdate=true;
    }
    const mesh=new T.Mesh(geometry,C.Mat({vertexColors:true,roughness:.7}));
    mesh.rotation.order='YXZ'; mesh.visible=false; scene.add(mesh);
    const side=motor?1:-1;
    mesh.position.copy(homeW(side*2.65,H.d/2+4.6));
    mesh.rotation.y=H.rot;
    mesh.castShadow=true;
    return {mesh,spin,motor,radius,top:motor?13:8,angle:0,speed:0};
  }
  const fleet=[build(false),build(true)];
  // Only the two persistent bikes park. Mounted friends already have a shadow
  // and their temporary meshes must not stay in the instanced shadow list.
  for (const v of fleet) {
    v.parked=new T.Group(); v.mesh.add(v.parked);
    C.kit.softShadow(v.parked,v.motor ? 1.12 : .86,2.46);
  }
  let ride=null, braking=false;
  // Riding into something solid. Harmless: the speed is lost in a small bounce back, the frame shudders, dust comes off
  // the wheel, and from a fast ride the rider is bucked off the saddle and drops back onto it. Nothing is taken away.
  // Others may listen: rides.onBump(fn) and the window event 'sohrai:ridebump', both with {x,z,speed,motor}.
  const listeners=[], dustV=V();
  let kick=0;
  let snd=null, sndP=null;
  const sound=()=>{if(!snd && !sndP)sndP=import('./soundscape.js').then(m=>{snd=m.rideSound(C);}).catch(()=>{sndP=null;});};
  function bump(v,speed,nx,nz){
    const p=game.p, way=Math.sign(speed)||1;
    const hit=wheelContact(speed,p.yaw,nx,nz), s=hit.force;
    v.speed=hit.speed;
    p.yaw+=hit.turn; S.camYaw+=hit.turn;
    if(s<2.2)return;
    const k=Math.min(1,s/11), x=p.pos.x+Math.sin(p.yaw)*.68*way, z=p.pos.z+Math.cos(p.yaw)*.68*way, info={x,z,speed:Math.abs(speed),motor:v.motor};
    v.lastBump=info;
    for(const f of listeners)try{f(info);}catch(e){}
    try{dispatchEvent(new CustomEvent('sohrai:ridebump',{detail:info}));}catch(e){}
    if(C.sfx.gate('rideBump',.3)){
      C.sfx.thud(.45+.5*k);
      if(C.audio.ctx && !C.audio.muted){ // the frame and the mudguard ring: short, quiet, through the small-sounds bus
        const t=C.audio.ctx.currentTime, out=C.audio.microBus||C.audio.sfxBus, f=v.motor?310:520;
        C.tone(t+.01,'square',f,f*.97,.09,.035+.03*k,out); C.tone(t+.02,'triangle',f*2.4,f*2.3,.12,.02+.02*k,out);
      }
    }
    C.buzz?.(k>.55?[25,30,35]:18);
    const n=2+Math.round(3*k);
    for(let i=0;i<n;i++)C.emit(C.dustPool,probe.set(x,.14,z),{life:.5+.3*k,size:.3+.25*k,grow:1+.6*k,
      vel:dustV.set(-Math.sin(p.yaw)*way*C.rand(.4,1.6)+C.rand(-.9,.9),C.rand(.3,.9),-Math.cos(p.yaw)*way*C.rand(.4,1.6)+C.rand(-.9,.9))});
    // The throttle recovers at the same instant with or without animation.
    if(s>=7 && !v.fall){
      v.fall={t:0,k,side:hit.side};
      if(!C.reduceMotion && C.sfx.gate('rideOops',.8))C.sfx.hop?.();
    }
    if(!C.reduceMotion)v.bump={t:0,k,way,side:hit.side};
  }
  const button=$("jumpBtn");
  button.addEventListener("pointerdown",e=>{if(ride){braking=true; if(e.isTrusted)button.setPointerCapture(e.pointerId);}});
  for(const name of ["pointerup","pointercancel","lostpointercapture"])button.addEventListener(name,()=>braking=false);
  function brakeLabel(on){
    const b=$('jumpBtn'), word=tr(on?'BRAKE':'JUMP');
    b.textContent=word; b.setAttribute('aria-label',word);
  }
  function mount(v){
    const p=game.p;
    ride=v; braking=false; v.speed=0; S.join=0; S.jumpAsk=false; C.track?.(v.motor?'ride.moto':'ride.cycle');
    sound(); snd?.mount(v);
    p.vel.set(0,0,0); p.pos.copy(v.mesh.position); p.yaw=v.mesh.rotation.y;
    collide(p.pos,zero,0);
    v.mesh.position.copy(p.pos);
    S.camYaw=p.yaw+Math.PI;
    if(C.audio.ctx && !C.audio.muted && !v.motor) {
      for(const delay of [0,.13]) C.tone(C.audio.ctx.currentTime+delay,'sine',1480,1410,.38,.075,C.audio.sfxBus);
    }
    C.player().play('Idle',{fade:.08}); brakeLabel(true);
    hint(C.isTouch?'Stick to ride · BRAKE to stop':'WASD to ride · Space to brake · E to park',3400);
  }
  function park(exit=true){
    if(!ride)return;
    const p=game.p,v=ride;
    snd?.park();
    ride=null; v.speed=0; v.mesh.rotation.z=v.mesh.rotation.x=0; v.bump=v.fall=null; v.lean=0; kick=0; p.vel.set(0,0,0);
    const pl=C.player(); pl.wrap.rotation.z=pl.wrap.rotation.x=0; pl.wrap.rotation.order="XYZ";
    brakeLabel(false); S.jumpAsk=false;
    if(exit){
      for(const turn of [Math.PI/2,-Math.PI/2,Math.PI,0]){
        const a=p.yaw+turn;
        probe.copy(p.pos); probe.x+=Math.sin(a)*1.12; probe.z+=Math.cos(a)*1.12;
        collide(probe,zero,0);
        if(probe.distanceTo(p.pos)>.8 && probe.distanceTo(p.pos)<1.25){p.pos.copy(probe);break;}
      }
      S.lock=.25;
    }
    pl.wrap.position.copy(p.pos);
    pl.fitSari?.(false);
    C.pose(pl,resetPose);
  }
  function action(p,range=1.85){
    if(ride)return {label:'PARK',text:'Get off here',go:park};
    const [a,b]=fleet;
    const v=a.mesh.position.distanceToSquared(p)<b.mesh.position.distanceToSquared(p)?a:b;
    if(v.mesh.position.distanceToSquared(p)<range**2)
      return {label:v.motor?'MOTO':'CYCLE',text:v.motor?'Ride the motorcycle':'Ride the bicycle',go:()=>mount(v)};
  }
  function drive(dt,free){
    const v=ride,p=game.p;
    // the engine and the bicycle's own noises (soundscape.js, fetched on the first ride); until it is in, the old put-put
    if(!snd && v.motor && C.audio.ctx && !C.audio.muted && C.audio.ctx.currentTime >= (v.nextBeat||0)){
      const hz=57+Math.abs(v.speed)*6;
      const t=C.audio.ctx.currentTime;
      C.tone(t,'triangle',hz*1.15,hz,.18,.085,C.audio.sfxBus);
      v.nextBeat=t+4/hz;
    }
    const brake=braking || S.jumpAsk || C.keys.Space || !free;
    S.jumpAsk=false;
    if(v.fall){v.fall.t+=dt; if(v.fall.t>=.75)v.fall=null;}
    const throttle=free && !(v.fall && v.fall.t<.45)?-input.y:0, steer=free?input.x:0; /* off the saddle: no throttle for a moment */
    const aim=brake?0:throttle*(throttle<0?2.6:v.top);
    snd?.drive(v,throttle,brake && Math.abs(v.speed)>.3,dt);
    const rate=brake?32:aim*v.speed<0?16:Math.abs(throttle)<.05?(v.motor?4:2.4):v.motor?9:5;
    v.speed+=C.clamp(aim-v.speed,-rate*dt,rate*dt);
    const turn=-steer*(v.speed<-.2?-1:1)*(2.5-.065*Math.abs(v.speed))*dt;
    p.yaw+=turn; S.camYaw+=turn;
    const dx=Math.sin(p.yaw),dz=Math.cos(p.yaw);
    // Sweep the leading tyre and the centre at short intervals. Reverse
    // checks the opposite wheel so a wall never traps the rider.
    const steps=Math.max(1,Math.ceil(Math.abs(v.speed)*dt/.14));
    let travelled=0;
    for(let i=0;i<steps;i++){
      const ds=v.speed*dt/steps;
      if (!ds) break;
      const edge=ds+Math.sign(ds)*.68;
      const fx=p.pos.x+dx*edge, fz=p.pos.z+dz*edge;
      probe.set(fx,0,fz); collide(probe,zero,0);
      if(Math.hypot(probe.x-fx,probe.z-fz)>.001){bump(v,v.speed,probe.x-fx,probe.z-fz);break;}
      probe.copy(p.pos); probe.x+=dx*ds; probe.z+=dz*ds;
      const x=probe.x,z=probe.z;
      collide(probe,zero,0);
      if(Math.hypot(probe.x-x,probe.z-z)>.001){bump(v,v.speed,probe.x-x,probe.z-z);break;}
      p.pos.copy(probe); travelled+=ds;
    }
    p.vel.set(Math.sin(p.yaw)*v.speed,0,Math.cos(p.yaw)*v.speed);
    v.mesh.position.copy(p.pos); v.mesh.rotation.y=p.yaw;
    const lean=C.reduceMotion?0:-steer*v.speed*.022;
    v.lean=(v.lean||0)+(lean-(v.lean||0))*Math.min(1,dt*8);
    let wob=0,nose=0; kick=0;
    if(v.bump){ // a shudder through the frame that dies away in under a second; the nose dips into what it hit
      const b=v.bump; b.t+=dt; const e=Math.exp(-5*b.t);
      wob=(Math.sin(b.t*26)*.2-b.side*.32)*b.k*e; nose=b.way*.17*b.k*e*Math.cos(b.t*7); kick=b.k*e*Math.cos(b.t*17);
      if(b.t>.9)v.bump=null;
    }
    v.mesh.rotation.z=v.lean+wob; v.mesh.rotation.x=nose;
    if(travelled){v.angle+=travelled/v.radius;v.spin(v.angle);}
  }
  const resetPose=['Abdomen','UpperArmR','UpperArmL','LowerArmR','LowerArmL','UpperLegL','UpperLegR','LowerLegL','LowerLegR'].map(b=>[b,'x',0]);
  // Keep one geometry per mounted friend. Position and heading come from
  // the interpolated actor. The rider offset never feeds back into physics.
  function drop(r) {
    if (!r.bike) return;
    const mesh = r.bike.mesh;
    scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose();
    r.bike = null;
    const a = r.a;
    a.wrap.rotation.z = 0;
    a.wrap.rotation.order = 'XYZ';
    a.fitSari?.(false);
    C.pose(a,resetPose);
  }
  function sync(r,kind,speed,lean,dt) {
    if (kind !== 1 && kind !== 2) { drop(r); return; }
    if (r.bike && r.bike.motor !== (kind === 2)) drop(r);
    const v = r.bike || (r.bike = build(kind === 2));
    const wrap = r.a.wrap, yaw = wrap.rotation.y;
    v.mesh.visible = wrap.visible;
    v.mesh.position.copy(wrap.position);
    v.mesh.rotation.y = yaw;
    v.mesh.rotation.z = C.reduceMotion ? 0 : lean / 100;
    if (speed) { v.angle += speed * dt / (10*v.radius); v.spin(v.angle); }
    seat(v,r.a,v.mesh.position,yaw);
  }
  function packet() {
    return ride ? { ride:ride.motor ? 2 : 1, speed:Math.round(ride.speed*10), lean:Math.round(ride.mesh.rotation.z*100) } : {};
  }
  function pose(){
    if(!ride)return;
    seat(ride,C.player(),game.p.pos,game.p.yaw);
  }
  function seat(v,pl,position,yaw){
    pl.fitSari?.(true);
    const k=v.motor?0:.38*Math.sin(v.angle*.55);
    pl.wrap.rotation.order='YXZ';pl.wrap.rotation.z=v.mesh.rotation.z;
    pl.wrap.position.copy(position);
    pl.wrap.position.y+=.345;
    pl.wrap.position.x-=Math.sin(yaw)*.2;
    pl.wrap.position.z-=Math.cos(yaw)*.2;
    // bucked off the saddle: up, a little back, arms flung out, and down onto it again. Only the drawn rider moves;
    // where you are (game.p.pos) stays with the bike, so nothing can carry you into or through what you hit.
    let up=0, scramble=0;
    if(v.fall && !C.reduceMotion){
      const {t,k:force,side}=v.fall;
      const u=Math.min(1,t/.54), v2=Math.max(0,(t-.54)/.21);
      const bounce=4*v2*(1-v2), arc=4*u*(1-u);
      up=arc-.28*bounce;
      scramble=.48*arc*Math.sin(4*Math.PI*u);
      pl.wrap.position.y+=arc*(.32+.34*force)+.085*bounce*force;
      pl.wrap.position.x+=arc*(Math.cos(yaw)*.31*side-Math.sin(yaw)*.32);
      pl.wrap.position.z-=arc*(Math.sin(yaw)*.31*side+Math.cos(yaw)*.32);
      pl.wrap.rotation.z-=.58*side*arc;
      pl.wrap.rotation.x=-.62*up;
    } else pl.wrap.rotation.x=0;
    C.pose(pl,[['Abdomen','x',.23-.3*up],['UpperArmR','z',1.27-1.9*up+scramble],['UpperArmL','z',-1.27+1.9*up+scramble],
      ['LowerArmR','z',.24],['LowerArmL','z',-.24],['UpperLegL','x',-1.14+k+.7*up+scramble],['UpperLegR','x',-1.14-k+.5*up-scramble],
      ['LowerLegL','x',1.05-k],['LowerLegR','x',1.05+k]]);
  }
  function show(outside){
    for(const v of fleet) {
      v.mesh.visible=outside && (ride===v || v.mesh.position.distanceToSquared(game.p.pos)<15**2);
      v.parked.visible=ride!==v;
    }
  }
  return {packet,sync,drop,fleet,action,drive,pose,show,brakeLabel,get current(){return ride;},get sound(){return snd?.state;},stop(){park(false);show(false);},
    onBump(f){listeners.push(f);},get kick(){return ride?kick:0;}};
}
