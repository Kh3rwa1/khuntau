import {preparePhysics,bikeContact,tipRig,riderRig} from './ride-physics.js';

// Local village rides. Parked frames, tyres and fittings share one draw per vehicle.
// Resolve the incoming velocity along the surface normal. A shallow scrape
// keeps some forward motion and steers parallel to the wall.
export function wheelContact(speed, yaw, nx, nz) {
  const length = Math.hypot(nx,nz) || 1, way = Math.sign(speed) || 1;
  const dx = Math.sin(yaw)*way, dz = Math.cos(yaw)*way;
  const side = (dz*nx - dx*nz)/length;
  const inward = Math.max(0, -(dx*nx + dz*nz)/length);
  const scrape = inward < .76;
  // A glancing strike sheds normal speed. Keep more speed on a light brush.
  const retained = .96-.62*inward;
  return { side, force: Math.abs(speed)*inward,
    turn: scrape ? Math.sign(side)*Math.asin(inward) : 0,
    speed: scrape ? speed*Math.abs(side)*retained : -way*Math.min(1,Math.abs(speed)*inward*.12) };
}

// Signed speed is along the travel direction (yaw + slip). Grip rotates that
// direction back towards the bars without injecting energy into the slide.
const limit = (x,lo,hi) => Math.max(lo,Math.min(hi,x));
const follow = (from,to,rate,dt) => from+(to-from)*(-Math.expm1(-rate*dt));

// A clear landing alone is not enough. Test the space from saddle to
// ground in short steps. If the near side is fenced, try the other side
// or step diagonally back. Never accept a position pushed across a wall.
export function landingPath(p,side,clear){
  const sign=side<0?-1:1;
  for(const turn of [sign*.5,-sign*.5,sign*.7,-sign*.7,sign*.3,-sign*.3,1,0]){
    const a=p.yaw+Math.PI*turn;
    const dx=Math.sin(a),dz=Math.cos(a);
    const distance=turn===1 || !turn ? 1.44:1.12;
    let open=true;
    for(let j=1;j<=6;j++){
      const d=j*distance/6;
      if(!clear(p.pos.x+dx*d,p.pos.z+dz*d)){open=false;break;}
    }
    if(open)return {x:p.pos.x+dx*distance,z:p.pos.z+dz*distance};
  }
}

export function resetHandling(v) {
  Object.assign(v,{steering:0,slip:0,drifting:false,pull:0,accel:0,load:0,
    front:0,rear:0,frontRate:0,rearRate:0,frontGround:0,rearGround:0,
    yawRate:0,skidTime:0,lean:0,contact:0,bumpDelay:0});
}

// A bounded substep, shared by the ride and the frame-rate regression tests.
export function handleRide(v,dt,throttle,steer,brake,wet) {
  const old=v.speed, s=Math.abs(old), ratio=s/v.top;
  const power=Math.abs(throttle)<.045 ? 0 : limit(throttle,-1,1);
  v.pull=brake || !power || power*v.pull<0 ? 0 :
    follow(v.pull,power,v.motor?14:9,dt);
  v.steering=follow(v.steering,steer,steer*v.steering<0 || !steer?22:15,dt);
  const corner=Math.abs(v.steering);
  const slide=brake && old>(v.drifting?2.5:v.top*.54) && corner>(v.drifting ? .18:.32);
  const target=brake ? 0 : power*(power<0?2.6:v.top);
  // Strong launch, softer pull near top speed. Coasting loses more
  // speed at the top of a gear and while scrubbing sideways.
  const coast=(v.motor?2.3:1.32)+ratio*ratio*(v.motor?2.6:1.6);
  let rate;
  if(brake) rate=(slide?(v.motor?9.5:8):(v.motor?24:17))*(1-.26*wet);
  else if(old*target<0) rate=15*(1-.2*wet);
  else if(Math.abs(target)<=s) rate=power?8:coast;
  else rate=(v.motor?12.8:7.5)*(1-.61*ratio*ratio)*(.28+.72*Math.abs(v.pull))*(1-.14*wet);
  const delta=target-old;
  v.speed=Math.abs(delta)<=rate*dt ? target : old+Math.sign(delta)*rate*dt;
  v.accel=(v.speed-old)/dt;
  // Keep the low-speed pivot for tight yards and turning a parked bike.
  v.yawRate=-v.steering*(v.speed<-.2?-1:1)*(2.5-.065*s)*(slide?1.55:1);
  const turn=v.yawRate*dt;
  const grip=(slide?(v.motor?2.1:3.7):v.slip*v.yawRate>0?18:11)*(1-.36*wet);
  const lag=slide?1:ratio*ratio*.48;
  v.slip=limit(v.slip*Math.exp(-grip*dt)-v.yawRate*lag*(-Math.expm1(-grip*dt))/grip,-.73,.73);
  if (v.speed<1) v.slip=0;
  v.drifting=slide;
  return turn;
}

// Damped sprung mass at each axle. Integrate in closed form under the
// current load, so a missed frame cannot launch the suspension.
function spring(v,side,rate,target,dt) {
  const k=v.motor?17:22, x=v[side]-target, u=v[rate]+k*x;
  const e=Math.exp(-k*dt);
  v[side]=target+(x+u*dt)*e;
  v[rate]=(v[rate]-k*u*dt)*e;
}
export function suspension(v,dt,front,rear) {
  const transfer=limit(v.accel/18,-1,1)*(v.motor ? .071:.045);
  v.frontGround=front; v.rearGround=rear;
  spring(v,'front','frontRate',front+transfer,dt);
  spring(v,'rear','rearRate',rear-transfer*.65,dt);
  v.load=(v.rear-v.front)/1.38;
}

// Surface displacement in metres relative to the flat riding plane. The
// repeating joints on the bridge are spaced like the half-metre planks.
export function groundAt(x,z,surface) {
  if(surface==='bridge')return .04-.006*Math.cos(z*4*Math.PI);
  const rough=surface==='grass' ? .039:surface==='road' ? .012:.019;
  return rough*(.65*Math.sin(x*1.46+z*1.8)+.35*Math.sin(z*4.1-x*2.7));
}

export function rides(C, S, {collide, homeW, hint, tr, road}) {
  const { THREE:T, game, input, scene, $ } = C, V = (x,y,z) => new T.Vector3(x,y,z);
  const H=C.houses[0], up=V(0,1,0), probe=V(), zero=V();
  const dark=0x27232b, chrome=0xdad5bc;
  const HEAD=.44, CRANK=.1, BB=.39, GEAR=.55, PEG=[0,.35,.05]; // the steering head's place, the crank's length and height, turns of the crank for one of the wheel, the motorcycle's footpegs
  function build(motor) {
    const parts=[], paint=motor?0xc43722:0x108c80, radius=motor ? .355:.33;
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
    const wheelParts=new Map(), front=new Set(), pedals=new Map(); // front = what turns with the handlebar; pedals = what goes round
    const mark=(set,f,v)=>{const n=parts.length;f();for(let i=n;i<parts.length;i++)set.set?set.set(parts[i],v):set.add(parts[i]);};
    for(const sign of [-1,1]){
      const z=sign*.69, first=parts.length;
      add(new T.TorusGeometry(radius-.04,motor ? .077:.04,7,24).rotateY(Math.PI/2),dark,0,radius,z);
      add(new T.TorusGeometry(radius-.095,.018,5,24).rotateY(Math.PI/2),chrome,0,radius,z);
      tube([-.1,radius,z],[.1,radius,z],motor ? .11:.045,dark);
      for(let n=0;n<5;n++){
        const y=Math.cos(n*Math.PI/5)*(radius-.09), f=Math.sin(n*Math.PI/5)*(radius-.09);
        tube([0,radius-y,z-f],[0,radius+y,z+f],motor ? .02:.009,chrome);

      }
      for(let i=first;i<parts.length;i++) wheelParts.set(parts[i],{z,spoke:i>=first+3});
    }
    for(const side of [-1,1]){
      const x=side*.095;
      mark(front,()=>tube([x,radius,.69],[x,.98,.43],.031,chrome));
      tube([x,radius,-.69],[0,.8,-.18],.023,paint);
      tube([x,radius,-.69],[0,BB,0],.025,dark);
      if(motor)tube([side*.12,PEG[1],PEG[2]],[side*.31,PEG[1],PEG[2]],.026,dark); // a footpeg
      else {
        tube([0,BB,0],[side*.11,BB,0],.024,dark);
        mark(pedals,()=>tube([side*.11,BB,0],[side*.11,BB,side*CRANK],.016,chrome),{side,arm:true});
        mark(pedals,()=>{add(new T.BoxGeometry(.12,.026,.085),dark,side*.175,BB,side*CRANK);},{side});
      }
    }
    tube([0,BB,0],[0,.88,-.18],.034,paint);
    tube([0,BB,0],[0,.87,.46],.043,paint);
    tube([0,.8,-.18],[0,.87,.46],.037,paint);
    mark(front,()=>{
      tube([0,.87,.46],[0,1.16,.34],.032,chrome);
      tube([-.26,1.16,.34],[.26,1.16,.34],.02,chrome);
      for(const side of [-1,1])tube([side*.22,1.16,.34],[side*.4,1.16,.34],.031,dark);
    });
    add(new T.BoxGeometry(motor ? .37:.25,.11,motor ? .75:.34),dark,0,.86,motor?-.32:-.17);
    if(motor){
      add(new T.SphereGeometry(1,12,8).scale(.235,.195,.325),paint,0,.89,.18);
      add(new T.BoxGeometry(.35,.38,.52),0x42424a,0,.54,.02);
      for(let n=0;n<4;n++)add(new T.BoxGeometry(.39,.025,.3),chrome,0,.48+n*.055,.12);
      tube([.24,.34,-.2],[.24,.5,-.92],.068,chrome);
      mark(front,()=>{tube([0,1,.46],[0,1,.62],.145,dark); tube([0,1,.62],[0,1,.64],.119,0xffefaa);});
      add(new T.BoxGeometry(.23,.09,.08),0xff4925,0,.79,-.7);
    } else {
      mark(front,()=>{add(new T.BoxGeometry(.35,.22,.27),0xc28844,0,1.02,.61); add(new T.BoxGeometry(.37,.04,.29),0xf6c966,0,1.13,.61);});
    }
    const geometry=C.mergeGeometries(parts,false), pos=geometry.attributes.position;
    let offset=0, wheelEnd=0;
    const spans=[], turns=new Uint8Array(pos.count), goes=[];
    for(const part of parts){
      const wheel=wheelParts.get(part), count=part.attributes.position.count;
      if(wheel){wheelEnd=offset+count;spans.push([offset,wheelEnd,wheel.z,wheel.spoke]);}
      if(front.has(part))turns.fill(1,offset,offset+count);
      if(pedals.has(part))goes.push([offset,offset+count,pedals.get(part)]);
      offset+=count; part.dispose();
    }
    // Keep the merged bike. The hubs stay on the road while the frame
    // moves on the springs. Fork dropouts stay attached to the wheels.
    const rest=pos.array.slice(), normals=geometry.attributes.normal;
    const baseNormals=normals.array.slice(), chassisStart=wheelEnd;
    const weights=new Float32Array(pos.count);
    for(let i=chassisStart;i<pos.count;i++){
      const atAxle=Math.abs(Math.abs(rest[i*3+2])-.69)<.09;
      weights[i]=atAxle && rest[i*3+1]<radius+.09 ? 0 : 1;
    }
    function spin(angle,v) {
      const c=Math.cos(angle),s=Math.sin(angle);
      const steer=v ? -v.steering*.34/(1+Math.abs(v.speed)*.14) : 0;
      const ca=Math.cos(steer),sa=Math.sin(steer);
      if(v)v.turned=steer;
      const front=v?.frontGround||0, rear=v?.rearGround||0;
      for(const [start,end,z,spoke] of spans) {
        const high=z>0?front:rear;
        for(let i=start;i<end;i++) {
          const j=i*3, x=rest[j], y=rest[j+1]-radius, d=rest[j+2]-z;
          const dz=spoke?y*s+d*c:d;
          const nx=baseNormals[j],ny=baseNormals[j+1],nz=baseNormals[j+2];
          const rz=spoke?ny*s+nz*c:nz;
          const ahead=z-HEAD+dz; // the front wheel swings round the steering head with its fork, not round its own hub
          pos.setXYZ(i,z>0?x*ca+ahead*sa:x,radius+high+(spoke?y*c-d*s:y),z>0?HEAD+ahead*ca-x*sa:z+dz);
          normals.setXYZ(i,z>0?nx*ca+rz*sa:nx,spoke?ny*c-nz*s:ny,z>0?rz*ca-nx*sa:rz);
        }
      }
      if(v) {
        const lift=(v.front+v.rear)*.5;
        for(let i=chassisStart;i<pos.count;i++){
          const j=i*3,y=rest[j+1];
          let x=rest[j],z=rest[j+2];
          if(turns[i]){
            const d=z-HEAD,nx=baseNormals[j],nz=baseNormals[j+2];
            z=HEAD+d*ca-x*sa; x=x*ca+d*sa;
            normals.setXYZ(i,nx*ca+nz*sa,baseNormals[j+1],nz*ca-nx*sa);
          }
          if(weights[i]) pos.setXYZ(i,x,y+lift-z*v.load,z+(y-.65)*v.load);
          else pos.setXYZ(i,x,y+(rest[j+2]>0?front:rear),z);
        }
        // The crank goes round, the pedals stay level on its ends. The one in front goes down when you ride forward.
        const pc=Math.cos(angle*GEAR),ps=Math.sin(angle*GEAR);
        for(const [start,end,{side,arm}] of goes) for(let i=start;i<end;i++) {
          const j=i*3, y0=rest[j+1]-BB, z0=rest[j+2];
          const y=BB+(arm?y0*pc-z0*ps:y0-side*CRANK*ps), z=arm?z0*pc+y0*ps:z0-side*CRANK+side*CRANK*pc;
          pos.setXYZ(i,rest[j],y+lift-z*v.load,z+(y-.65)*v.load);
          if(arm){const ny=baseNormals[j+1],nz=baseNormals[j+2];normals.setXYZ(i,baseNormals[j],ny*pc-nz*ps,nz*pc+ny*ps);}
        }
      }
      pos.needsUpdate=normals.needsUpdate=true;
    }
    const mesh=new T.Mesh(geometry,C.Mat({vertexColors:true,roughness:.7}));
    mesh.rotation.order='YXZ'; mesh.visible=false; scene.add(mesh);
    const side=motor?1:-1;
    mesh.position.copy(homeW(side*2.65,H.d/2+4.6));
    mesh.rotation.y=H.rot;
    mesh.castShadow=true;
    const bike={mesh,spin,motor,radius,top:motor?13:8,angle:0,speed:0};
    resetHandling(bike); return bike;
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
  // Parked frames are part of the village. A peer owns their own bike and
  // crash animation. Never move, tip or send packets on their behalf.
  const peers=new Set();
  function upright(v){
    v.down?.rig?.free();
    v.down=null;
    v.parked.rotation.z=0;
    v.parked.position.set(0,0,0);
    v.mesh.rotation.z=0;
    v.mesh.position.y=0;
  }
  function topple(v,side,force){
    if(v.down)return;
    const rig=C.reduceMotion?null:tipRig(side,force);
    v.down={side,t:0,rig};
    if(C.reduceMotion)settle(v,.75);
  }
  function settle(v,dt){
    const d=v.down;
    if(!d || d.t>=.75)return;
    d.t=Math.min(.75,d.t+dt);
    d.rig?.sample(d.t);
    const u=Math.min(1,d.t/.42);
    const roll=d.rig?d.rig.angles[0]||0:d.side*1.29*u*(2-u);
    v.mesh.rotation.z=roll;
    const height=.08*Math.abs(Math.sin(roll));
    v.mesh.position.y=height;
    // Keep the contact shadow flat under the fallen frame.
    const x=-.5*Math.sin(roll), c=Math.cos(roll), s=Math.sin(roll);
    v.parked.rotation.z=-roll;
    v.parked.position.set(c*x-s*height,-s*x-c*height,0);
    if(d.t>=.75){d.rig?.free();d.rig=null;}
  }
  // Include the width of a fallen bike, from tyres to handlebars.
  function frameAt(x,z,yaw,v){
    const {position:q,rotation:r}=v.mesh;
    if(Math.abs(x-q.x)>3.5||Math.abs(z-q.z)>3.5)return null;
    let hit=bikeContact(x,z,yaw,q.x,q.z,r.y);
    if(!v.down)return hit;
    const reach=-Math.sin(r.z);
    for(const k of [.5,1]){
      const edge=bikeContact(x,z,yaw,q.x+k*reach*Math.cos(r.y),q.z-k*reach*Math.sin(r.y),r.y);
      if(edge && (!hit || edge.depth>hit.depth))hit=edge;
    }
    return hit;
  }
  function strike(v,other,x,z,vx,vz){
    const hit=frameAt(x,z,game.p.yaw,other);
    if(!hit)return false;
    const force=-(vx*hit.x+vz*hit.z)*v.speed;
    if(force<=.001)return false; // reversing away or already sharing a spawn
    const yaw=other.mesh.rotation.y;
    const side=Math.sign(hit.x*Math.cos(yaw)-hit.z*Math.sin(yaw))||1;
    bump(v,v.speed,hit.x,hit.z);
    if(fleet.includes(other) && force>=2.2)topple(other,side,force);
    if(force>=7 && v.fall){
      v.speed=0;
      v.fall.crash=true;
      v.fall.side=Math.sign(v.fall.side)||side;
      // Choose the landing before the body leaves the saddle. Tip the
      // frame away from that side, including beside a wall.
      const landing=stepOff(v.fall.side);
      if(landing){
        v.fall.landing=landing;
        const p=game.p;
        v.fall.side=Math.sign((landing.x-p.pos.x)*Math.cos(p.yaw)-(landing.z-p.pos.z)*Math.sin(p.yaw))||v.fall.side;
      }
    }
    return true;
  }
  function traffic(v,x,z,vx,vz){
    for(const other of fleet)if(other!==v && strike(v,other,x,z,vx,vz))return true;
    for(const other of peers)if(other.mesh.visible && strike(v,other,x,z,vx,vz))return true;
    return false;
  }
  // Point probes for walking and for both sides of the cart. A probe should
  // never move the real bike (camera probes and route checks share collide).
  function avoidBikes(q){
    for(const v of fleet)if(v!==ride)avoidFrame(q,v);
    for(const v of peers)if(v.mesh.visible)avoidFrame(q,v);
  }
  function avoidFrame(q,v){
      const {position:a,rotation:r}=v.mesh;
      if(Math.abs(q.x-a.x)>3||Math.abs(q.z-a.z)>3)return;
      const fx=Math.sin(r.y),fz=Math.cos(r.y),x=q.x-a.x,z=q.z-a.z;
      const along=limit(x*fx+z*fz,-.69,.69);
      const width=v.down?-.5*Math.sin(r.z):0;
      const dx=x-fx*along-fz*width,dz=z-fz*along+fx*width;
      const length=Math.hypot(dx,dz),min=.65+Math.abs(width);
      if(length<min){
        q.x+=length?dx*(min/length-1):min*fz;
        q.z+=length?dz*(min/length-1):-min*fx;
      }
  }
  // A wheel touching a wall can still roll along it or reverse away.
  function contact(v,x,z,vx,vz,centre){
    probe.set(x,0,z); collide(probe,zero,0,true);
    const nx=probe.x-x,nz=probe.z-z,len=Math.hypot(nx,nz);
    if(len<=.001)return false;
    if((nx*vx+nz*vz)*Math.sign(v.speed)>=-len*.001){
      if(centre && len>.15){v.speed=0;v.slip=0;return true;}
      return false;
    }
    bump(v,v.speed,nx,nz);
    return true;
  }
  function bump(v,speed,nx,nz){
    const p=game.p, way=Math.sign(speed)||1;
    const hit=wheelContact(speed,p.yaw+v.slip,nx,nz), s=hit.force;
    if(hit.speed*speed>0)hit.turn+=v.slip;
    v.slip=0;v.drifting=false;v.contact=.16;
    if(hit.speed*speed<=0)v.pull=0;
    v.speed=hit.speed;
    p.yaw+=hit.turn; S.camYaw+=hit.turn;
    if(s<2.2 || v.bumpDelay || v.fall)return;
    v.bumpDelay=.24;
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
      v.fall={t:0,k,side:hit.side,rig:C.reduceMotion?null:riderRig(s,hit.side)};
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
  let rideHint='';
  function mount(v){
    const p=game.p;
    preparePhysics();
    upright(v);
    resetHandling(v); ride=v; braking=false; v.speed=0; S.join=0; S.jumpAsk=false; C.track?.(v.motor?'ride.moto':'ride.cycle');
    sound(); snd?.mount(v);
    p.vel.set(0,0,0); p.pos.copy(v.mesh.position); p.yaw=v.mesh.rotation.y;
    collide(p.pos,zero,0);
    v.mesh.position.copy(p.pos);
    S.camYaw=p.yaw+Math.PI;
    if(C.audio.ctx && !C.audio.muted && !v.motor) {
      for(const delay of [0,.13]) C.tone(C.audio.ctx.currentTime+delay,'sine',1480,1410,.38,.075,C.audio.sfxBus);
    }
    C.player().play('Idle',{fade:.08}); brakeLabel(true);
    hint(C.isTouch?'Stick to ride · Brake in a turn to drift':'WASD to ride · Space in a turn to drift · E to park',4000);
    rideHint=$('hint').textContent;
  }
  function stepOff(side){
    const p=game.p;
    const dest=landingPath(p,side,(x,z)=>{
      probe.set(x,p.pos.y,z);
      collide(probe,zero,0,true);
      avoidBikes(probe);
      return Math.hypot(probe.x-x,probe.z-z)<.012;
    });
    if(dest)return probe.clone().set(dest.x,p.pos.y,dest.z);
  }
  function park(exit=true,side=1,landing){
    if(!ride)return;
    const p=game.p,v=ride;
    // Check before clearing ride so the saddle itself is not a wall.
    const dest=exit && (landing || stepOff(side));
    snd?.park();
    lights(false);
    if($('hint').textContent===rideHint)C.hintOff?.();
    v.fall?.rig?.free();
    resetHandling(v); v.spin(v.angle,v);
    button.classList.remove('skidding'); braking=false;
    ride=null; v.speed=0; v.mesh.rotation.z=v.mesh.rotation.x=0; v.bump=v.fall=null; v.lean=0; kick=0; p.vel.set(0,0,0);
    const pl=C.player(); pl.wrap.rotation.z=pl.wrap.rotation.x=0; pl.wrap.rotation.order="XYZ";
    brakeLabel(false); S.jumpAsk=false;
    if(exit){
      if(dest)p.pos.copy(dest);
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
    if(v.fall){
      const f=v.fall;
      f.t+=dt;
      f.rig?.sample(Math.min(.75,f.t));
      if(f.t>=.75){
        f.rig?.free();
        v.fall=null;
        if(f.crash){
          park(true,f.side,f.landing);
          topple(v,f.side,10*f.k);
          return;
        }
      }
    }
    // No steering through another bike during the dismount.
    if(v.fall?.crash){p.vel.set(0,0,0);return;}
    const throttle=free && !(v.fall && v.fall.t<.45)?-input.y:0, steer=free?input.x:0; /* off the saddle: no throttle for a moment */
    if (!(dt>0)) return;
    const wet=limit(C.weather?.wet||0,0,1);
    const surface=road(p.pos);
    const grip=limit(wet+(surface==='grass' ? .24:0),0,1);
    const skidBefore=v.drifting, steeringBefore=v.steering;
    v.contact=Math.max(0,v.contact-dt);
    v.bumpDelay=Math.max(0,v.bumpDelay-dt);
    // No step travels more than a tyre's width, even across a dropped frame.
    // The axles follow the frame. Motion follows momentum during a slide.
    const steps=Math.ceil(dt*Math.max(60,(Math.abs(v.speed)+13*dt)/.13));
    const h=dt/steps;
    let travelled=0;
    for(let i=0;i<steps;i++){
      const turn=handleRide(v,h,throttle,steer,brake,grip);
      p.yaw+=turn; S.camYaw+=turn;
      const ds=v.speed*h;
      if(!ds)continue;
      const vx=Math.sin(p.yaw+v.slip),vz=Math.cos(p.yaw+v.slip);
      const x=p.pos.x+vx*ds,z=p.pos.z+vz*ds;
      const ax=Math.sin(p.yaw)*.68*Math.sign(ds),az=Math.cos(p.yaw)*.68*Math.sign(ds);
      if(traffic(v,x,z,vx,vz) || contact(v,x+ax,z+az,vx,vz,false) ||
         (Math.abs(v.slip)>.08 && contact(v,x-ax,z-az,vx,vz,false)) ||
         contact(v,x,z,vx,vz,true)) break;
      p.pos.copy(probe); travelled+=ds;
    }
    const dx=Math.sin(p.yaw),dz=Math.cos(p.yaw);
    p.vel.set(Math.sin(p.yaw+v.slip)*v.speed,0,Math.cos(p.yaw+v.slip)*v.speed);
    v.mesh.position.copy(p.pos); v.mesh.rotation.y=p.yaw;
    snd?.drive(v,brake?0:throttle,brake && Math.abs(v.speed)>.3,dt);
    if(skidBefore!==v.drifting){
      button.classList.toggle('skidding',v.drifting);
      if(v.drifting && C.sfx.gate('driftPulse',.65))C.buzz?.(16);
    }
    if(v.drifting && !C.reduceMotion && (v.skidTime-=dt)<=0) {
      v.skidTime=.08;
      if(wet<.6 && surface!=='bridge')C.emit(C.dustPool,probe.set(p.pos.x-dx*.68,.08,p.pos.z-dz*.68),
        {life:.38,size:.26,grow:.85,vel:dustV.set(-dx+dz*v.slip*2,.45,-dz-dx*v.slip*2)});
    }
    const lean=C.reduceMotion?0:limit(-v.yawRate*v.speed*.017,-.43,.43);
    v.lean=follow(v.lean,lean,9,dt);
    // Follow the two tyre contact patches, sampling the same ground at
    // different times. Impact animation takes over while against a wall.
    const sprung=!C.reduceMotion && !v.contact && !v.fall;
    const wasMoving=v.front!==0 || v.rear!==0 || v.frontGround!==0 || v.rearGround!==0;
    if(sprung && Math.abs(v.speed)>.45) {
      const amount=Math.min(1,Math.abs(v.speed)/4);
      const front=groundAt(p.pos.x+dx*.69,p.pos.z+dz*.69,surface)*amount;
      const rear=groundAt(p.pos.x-dx*.69,p.pos.z-dz*.69,surface)*amount;
      suspension(v,dt,front,rear);
    } else if(sprung && Math.max(Math.abs(v.front),Math.abs(v.rear))>.0001) {
      v.accel=0;
      suspension(v,dt,0,0);
    } else {
      v.front=v.rear=v.frontRate=v.rearRate=v.frontGround=v.rearGround=v.load=0;
    }
    let wob=0,nose=0; kick=0;
    if(v.bump){ // a shudder through the frame that dies away in under a second; the nose dips into what it hit
      const b=v.bump; b.t+=dt; const e=Math.exp(-5*b.t);
      wob=(Math.sin(b.t*26)*.2-b.side*.32)*b.k*e; nose=b.way*.17*b.k*e*Math.cos(b.t*7); kick=b.k*e*Math.cos(b.t*17);
      if(b.t>.9)v.bump=null;
    }
    v.mesh.rotation.z=v.lean+wob; v.mesh.rotation.x=nose;
    v.angle+=travelled/v.radius;
    if(travelled || wasMoving || Math.abs(steeringBefore-v.steering)>.0001)v.spin(v.angle,v);
  }
  const resetPose=['Abdomen','UpperArmR','UpperArmL','LowerArmR','LowerArmL','UpperLegL','UpperLegR','LowerLegL','LowerLegR'].map(b=>[b,'x',0]);
  // Keep one geometry per mounted friend. Position and heading come from
  // the interpolated actor. The rider offset never feeds back into physics.
  function drop(r) {
    if (!r.bike) return;
    peers.delete(r.bike);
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
    peers.add(v);
    const wrap = r.a.wrap, yaw = wrap.rotation.y;
    v.mesh.visible = wrap.visible;
    v.mesh.position.copy(wrap.position);
    v.mesh.rotation.y = yaw;
    v.mesh.rotation.z = C.reduceMotion ? 0 : lean / 100;
    if (speed) { v.angle += speed * dt / (10*v.radius); v.spin(v.angle,v); }
    seat(v,r.a,v.mesh.position,yaw);
  }
  function packet() {
    return ride ? { ride:ride.motor ? 2 : 1, speed:Math.round(ride.speed*10), lean:Math.round(ride.mesh.rotation.z*100) } : {};
  }
  function pose(){
    if(!ride)return;
    seat(ride,C.player(),game.p.pos,game.p.yaw);
  }
  const tip=new T.Vector3(), pole=new T.Vector3(), along=new T.Vector3(), face=new T.Vector3();
  function seat(v,pl,position,yaw){
    pl.fitSari?.(true);
    const k=v.motor?0:.38*Math.sin(v.angle*.55);
    pl.wrap.rotation.order='YXZ';pl.wrap.rotation.z=v.mesh.rotation.z;
    pl.wrap.position.copy(position);
    pl.wrap.position.y+=.31+(v.front+v.rear)*.5+.2*v.load;
    pl.wrap.position.x-=Math.sin(yaw)*.2;
    pl.wrap.position.z-=Math.cos(yaw)*.2;
    // bucked off the saddle: up, a little back, arms flung out, and down onto it again. Only the drawn rider moves;
    // where you are (game.p.pos) stays with the bike, so nothing can carry you into or through what you hit.
    let up=0, scramble=0, landed=0, brace=0;
    if(v.fall && !C.reduceMotion){
      const {t,k:force,side}=v.fall;
      const u=Math.min(1,t/.54), v2=limit((t-.54)/.21,0,1);
      const bounce=4*v2*(1-v2), arc=4*u*(1-u);
      up=arc-.28*bounce;
      scramble=.48*arc*Math.sin(4*Math.PI*u);
      pl.wrap.position.y+=arc*(.32+.34*force)+.085*bounce*force;
      // During a dismount keep the arc over the collision-tested route.
      // A sideways kick here used to send the shoulder through a fence.
      if(!v.fall.landing){
        pl.wrap.position.x+=arc*(Math.cos(yaw)*.31*side-Math.sin(yaw)*.32);
        pl.wrap.position.z-=arc*(Math.sin(yaw)*.31*side+Math.cos(yaw)*.32);
      }
      pl.wrap.rotation.z-=.58*side*arc;
      pl.wrap.rotation.x=-.62*up;
      if(v.fall.landing){
        // Carry the arc all the way to the dismount. Flex on contact,
        // then blend into standing so the final physics handoff is quiet.
        const u=limit(t/.56,0,1), a=u*u*(3-2*u);
        landed=a;
        const b=limit((t-.43)/.32,0,1);
        brace=Math.sin(Math.PI*b)**2;
        const q=pl.wrap.position, dest=v.fall.landing;
        q.x+=(dest.x-q.x)*a; q.z+=(dest.z-q.z)*a;
        q.y-=(.31+(v.front+v.rear)*.5+.2*v.load)*a+.115*brace;
        pl.wrap.rotation.z*=1-a;
      }
    } else pl.wrap.rotation.x=v.load;
    const bar=v.fall?0:v.turned||0; // the shoulders turn with the handlebar and lean after it, or the outer hand cannot reach its grip
    const joints=v.fall?.rig?.angles;
    const relax=joints?.length?limit((.75-v.fall.t)/.23,0,1):0;
    if(relax)scramble=0;
    const angle=i=>relax?joints[i]*relax:0;
    const seated=1-landed;
    C.pose(pl,[['Abdomen','y',bar*.85],['Abdomen','x',.23*seated-.3*up+.3*Math.abs(bar)+angle(0)+.28*brace],
      ['UpperArmL','z',-1.27*seated+1.9*up+scramble+angle(1)],['LowerArmL','z',-.24*seated+angle(2)],
      ['UpperLegL','x',(-1.14+k)*seated-.45*brace+.7*up+scramble+angle(3)],['LowerLegL','x',(1.05-k)*seated+.9*brace+angle(4)],
      ['UpperArmR','z',1.27*seated-1.9*up+scramble+angle(5)],['LowerArmR','z',.24*seated+angle(6)],
      ['UpperLegR','x',(-1.14-k)*seated-.45*brace+.5*up-scramble+angle(7)],['LowerLegR','x',(1.05+k)*seated+.9*brace+angle(8)]]);
    if(v.fall)return;
    // Hands close on the grips and feet stay on the pedals, whatever the length of the rider's arms and legs.
    const B=pl.rideB || (pl.rideB=Object.fromEntries(['UpperArm','LowerArm','Fist','UpperLeg','LowerLeg','Foot'].flatMap(n=>['L','R'].map(s=>[n+s,pl.root.getObjectByName(n+s)]))));
    if(!B.FistL || !B.FootL)return;
    pl.wrap.updateMatrixWorld(true); v.mesh.updateMatrixWorld(true);
    // a place on the bike as it is drawn now: turned with the handlebar, and carried by the springs
    const steer=v.turned||0, lift=(v.front+v.rear)*.5;
    const at=(x,y,z,bar)=>{
      if(bar){const d=z-HEAD,c=Math.cos(steer),s=Math.sin(steer);z=HEAD+d*c-x*s;x=x*c+d*s;}
      return v.mesh.localToWorld(tip.set(x,y+lift-z*v.load,z+(y-.65)*v.load));
    };
    const way=(o,x,y,z)=>o.set(x,y,z).applyQuaternion(v.mesh.quaternion), k2=B.FistL.getWorldScale(along).x;
    for(const [s,side] of [['L',1],['R',-1]]){
      // the grip lies across the palm and the fingers close over it from above
      way(along,Math.sin(steer),-.34,Math.cos(steer)); way(face,-.34*Math.sin(steer),-1,-.34*Math.cos(steer));
      at(side*.31,1.16,.34,true).addScaledVector(along,-.075*k2).addScaledVector(face,-.05*k2);
      C.reach(B['UpperArm'+s],B['LowerArm'+s],B['Fist'+s],tip,way(pole,side*.75,-.65,-.2));
      C.lay(B['Fist'+s],along,face);
      // the ball of the foot on the pedal (on the peg of the motorcycle), the sole down
      const q=v.angle*GEAR, y=v.motor?PEG[1]:BB-side*CRANK*Math.sin(q), z=v.motor?PEG[2]:side*CRANK*Math.cos(q);
      const toe=v.motor?-.12:-.2-.16*side*Math.sin(q); // the toe points down at the bottom of the stroke
      way(along,side*.08,toe,1); way(face,0,-1,toe);
      at(side*(v.motor?.25:.175),y+.02,z).addScaledVector(along,-.11*k2).addScaledVector(face,-.062*k2);
      C.reach(B['UpperLeg'+s],B['LowerLeg'+s],B['Foot'+s],tip,way(pole,side*.12,.3,1));
      C.lay(B['Foot'+s],way(along,side*.08,toe,1),face);
    }
  }
  // Two unlit quads at most. No extra light pass or asset request.
  // The cone stays on the road even when the frame leans into a turn.
  const glow={map:C.glowTex,transparent:true,depthWrite:false,blending:T.AdditiveBlending};
  let beam,tail;
  function lights(outside){
    const on=outside && ride?.motor && !ride.fall;
    const night=on ? C.weather?.night||0 : 0;
    const slowing=on && (braking || C.keys.Space);
    if(beam)beam.visible=false;
    if(tail)tail.visible=false;
    if(!slowing && night<.08)return;
    if(!tail){
      tail=new T.Sprite(new T.SpriteMaterial({...glow,color:0xff3216}));
      tail.name='Motorcycle tail light';
      ride.mesh.add(tail);
    }
    tail.visible=true;
    tail.material.opacity=slowing?.96:night*.55;
    tail.scale.set(slowing?.64:.42,slowing?.46:.28,1);
    tail.position.set(0,.79+(ride.front+ride.rear)*.5+.7*ride.load,-.76);
    if(night<.08)return;
    const p=game.p.pos,yaw=game.p.yaw+(ride.turned||0),fx=Math.sin(yaw),fz=Math.cos(yaw);
    let length=0;
    // The same tyre probes stop the beam at a house, rock or parked cycle.
    for(let i=1;i<=7;i++){
      const d=.65+.72*i, x=p.x+fx*d,z=p.z+fz*d;
      probe.set(x,0,z); collide(probe,zero,0,true); avoidBikes(probe);
      if(Math.abs(probe.x-x)+Math.abs(probe.z-z)>.015)break;
      length=d-.65;
    }
    if(length<.8)return;
    if(!beam){
      beam=new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
        new T.MeshBasicMaterial({...glow,color:0xffecb3}));
      beam.name='Motorcycle headlight';scene.add(beam);
    }
    beam.visible=true;
    beam.material.opacity=.46*night;
    beam.rotation.y=yaw;
    beam.scale.set(.85+.34*length,1,length);
    beam.position.set(p.x+fx*(.65+length/2),p.y+.083,p.z+fz*(.65+length/2));
  }
  function show(outside,dt=0){
    lights(outside);
    for(const v of fleet) {
      settle(v,dt);
      v.mesh.visible=outside && (ride===v || v.mesh.position.distanceToSquared(game.p.pos)<15**2);
      v.parked.visible=ride!==v;
    }
  }
  return {packet,sync,drop,fleet,action,drive,pose,show,avoidBikes,brakeLabel,get current(){return ride;},get sound(){return snd?.state;},stop(){park(false);show(false,.75);},
    onBump(f){listeners.push(f);},get kick(){return ride?kick:0;}};
}
