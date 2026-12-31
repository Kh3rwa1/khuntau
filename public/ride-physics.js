// The village is metres in XZ. Keep the heavy engine out of the opening ring.
// A slow download or a WebView without Wasm must still stop a wheel.
let engine, loading, tyre;
export function preparePhysics() {
  return loading ||= import('./vendor/rapier/rapier-0.19.3.js').then(async ({default:R}) => {
    await R.init();
    tyre = new R.Ball(.35);
    engine = R;
    return true;
  }).catch(() => false);
}

const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
const identity = {x:0,y:0,z:0,w:1};

// Contact normal points out of the struck vehicle. Test a complete frame
// between the axles, including the middle of a bicycle seen broadside.
export function bikeContact(x,z,yaw,bx,bz,otherYaw) {
  const dx=x-bx, dz=z-bz;
  if (dx*dx+dz*dz > 4.4) return null;
  // Closest points on two finite axle segments, including parallel frames.
  const ax=Math.sin(yaw), az=Math.cos(yaw), ux=Math.sin(otherYaw), uz=Math.cos(otherYaw);
  const a=ax*dx+az*dz, b=ux*dx+uz*dz, dot=ax*ux+az*uz;
  const end=t=>clamp(t,-.69,.69);
  let s=1-dot*dot>1e-8 ? end((dot*b-a)/(1-dot*dot)) : 0;
  const t=end(b+dot*s);
  s=end(dot*t-a);
  const nx=dx+ax*s-ux*t,nz=dz+az*s-uz*t,d=Math.hypot(nx,nz);
  // Two coplanar 3D capsules can return a perpendicular contact normal
  // end to end. Query their spherical sections at the closest points.
  if(tyre && d>1e-6){
    const c=tyre.contactShape({x:nx,y:0,z:nz},identity,tyre,origin,identity,0);
    if(c)return {x:c.normal2.x,z:c.normal2.z,depth:-c.distance};
  }
  if(d>=.7)return null;
  return d>1e-6 ? {x:nx/d,z:nz/d,depth:.7-d} : {x:-ax,z:-az,depth:.7};
}

// A small isolated Rapier world per impact. No village-size simulation,
// networking of limbs or idle cost. The world is released at rest or on exit.
const step=1/120, Z={x:0,y:0,z:1}, X={x:1,y:0,z:0}, origin={x:0,y:0,z:0};
function rig(gravity) {
  const R=engine, world=new R.World({x:0,y:gravity,z:0});
  world.timestep=step;
  const base=world.createRigidBody(R.RigidBodyDesc.fixed());
  const links=[];
  function link(parent,at,length,width,axis,rate,limit,spring) {
    const a=parent.translation();
    const body=world.createRigidBody(R.RigidBodyDesc.dynamic()
      .setTranslation(a.x+at.x,a.y+at.y+length/2,a.z+at.z)
      .setAngularDamping(spring ? 2 : .8).setCanSleep(false));
    const shape=R.ColliderDesc.cuboid(width,spring?length/2:length/2-.14,width);
    if(spring)shape.setCollisionGroups(0); // adjacent limbs meet at their joints
    world.createCollider(shape,body);
    const joint=world.createImpulseJoint(R.JointData.revolute(at,{x:0,y:-length/2,z:0},axis),parent,body,true);
    joint.setLimits(-limit,limit);
    if(spring)joint.configureMotorPosition(0,spring,8);
    body.setAngvel({x:axis.x*rate,y:0,z:axis.z*rate},true);
    links.push({body,parent,axis,limit});
    return body;
  }
  let elapsed=0,disposed=false;
  const angles=[];
  return {base,link,world,angles,
    sample(t) {
      if(disposed)return;
      while(elapsed+step<=t+1e-7){world.step();elapsed+=step;}
      for(let i=0;i<links.length;i++){
        const {body,parent,axis,limit}=links[i], p=parent.rotation(), b=body.rotation();
        // Relative quaternion in joint coordinates, independent of the parent's lean.
        const w=p.w*b.w+p.x*b.x+p.y*b.y+p.z*b.z;
        const sin=axis.x ? p.w*b.x-p.x*b.w-p.y*b.z+p.z*b.y : p.w*b.z-p.z*b.w-p.x*b.y+p.y*b.x;
        angles[i]=clamp(2*Math.atan2(sin*Math.sign(w),Math.abs(w)),-limit,limit);
      }
    },
    free(){if(!disposed)world.free();disposed=true;}
  };
}

// The tyres pivot about the contact line, the handlebar catches the ground.
export function tipRig(side,force) {
  if(!engine)return null;
  const r=rig(-9.81);
  r.world.createCollider(engine.ColliderDesc.cuboid(2,.1,2).setTranslation(0,-.1,0).setRestitution(.08));
  const bike=r.link(r.base,origin,1.13,.028,Z,side*(6+force*.5),1.37,0);
  bike.setLinvel({x:-side*(6+force*.5)*.565,y:0,z:0},true);
  r.world.createCollider(engine.ColliderDesc.cuboid(.31,.04,.04).setTranslation(0,.56,0),bike);
  return r;
}

// Active rider ragdoll. The saddle supplies the pelvis trajectory, with a
// hinged trunk and two-link arms and legs responding to the same impulse.
export function riderRig(force,side) {
  if(!engine)return null;
  const r=rig(0),kick=clamp(force/10,.5,1.3);
  const trunk=r.link(r.base,origin,.48,.105,X,5*kick,.42,85);
  for(const sign of [-1,1]){
    const arm=r.link(trunk,{x:sign*.18,y:.2,z:0},.28,.05,Z,sign*14*kick+side*3,.85,48);
    r.link(arm,{x:0,y:.14,z:0},.25,.045,Z,-sign*10*kick,.72,60);
    const leg=r.link(r.base,{x:sign*.11,y:0,z:0},.39,.075,X,(-6+side*sign*2)*kick,.5,65);
    r.link(leg,{x:0,y:.195,z:0},.4,.06,X,7*kick,.63,75);
  }
  return r;
}
