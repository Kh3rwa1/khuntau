// Camera transitions share one clock for framing and lens. Integrate a short
// ramp in the follow rate so starting a shot doesn't yank the camera forward.
// The integral also gives the same blend on a 30 Hz or 120 Hz display.
function travel(t, ramp) {
  return t < ramp ? t*t/(2*ramp) : t - ramp/2;
}
export function ease(t) {
  t=Math.max(0,Math.min(1,t));
  return t*t*(3-2*t);
}
export function follow(age, dt, rate, ramp=.18) {
  const elapsed=travel(age,ramp)-travel(Math.max(0,age-dt),ramp);
  return -Math.expm1(-rate*elapsed);
}
export function lens(camera, fov, k=1) {
  const next=camera.fov+(fov-camera.fov)*k;
  const value=Math.abs(next-fov)<.01 ? fov : next;
  if (camera.fov===value) return;
  camera.fov=value;
  camera.updateProjectionMatrix();
}

// Interpolate around the subject, avoiding a shortcut through the player
// when a side angle is on the opposite side of the ring. No per-frame objects.
export function orbit(camera, look, pos, target, k) {
  const c=camera.position;
  const x=c.x-look.x, z=c.z-look.z, tx=pos.x-target.x, tz=pos.z-target.z;
  const yaw=Math.atan2(x,z), turn=Math.atan2(tx*z-tz*x,tx*x+tz*z);
  const r=Math.hypot(x,z), radius=r+(Math.hypot(tx,tz)-r)*k;
  look.lerp(target,k);
  c.set(look.x+Math.sin(yaw+turn*k)*radius,c.y+(pos.y-c.y)*k,look.z+Math.cos(yaw+turn*k)*radius);
  camera.lookAt(look);
}

// Photograph a conversation from one side of the line between the actors.
// Stay on the open side of cutaway rooms. Keep the speaker above the
// dialogue and favour a single on narrow phones when the pair is far apart.
export function conversationShot(p, s, view, aspect, inside, close, pos, target) {
  const dx=s.x-p.x, dz=s.z-p.z, span=Math.hypot(dx,dz);
  const portrait=aspect<1;
  let nx=dz/(span||1), nz=span ? -dx/span : 1;
  if (inside ? nz<0 : nx*(view.x-p.x)+nz*(view.z-p.z)<0) { nx=-nx; nz=-nz; }
  const single=span>(portrait?1.85:3.1);
  if (inside) {
    nx=Math.max(-.55,Math.min(.55,single ? -.52*dx/span : nx*.76-.19*dx/(span||1)));
    nz=Math.sqrt(1-nx*nx);
  }
  const weight=single ? .945 : .53+.09*close;
  const fov=portrait?51:40;
  const tan=Math.tan(fov*Math.PI/360);
  const distance=Math.max((portrait?2.85:3.15)-.28*close,
    (single ? .68 : span*weight+.38)/(tan*aspect*.92));
  target.copy(p).lerp(s,weight);
  // Offset the sight line below the eyes to reserve the bottom for text.
  target.y=s.y+1.48-distance*tan*(portrait ? .25 : .34);
  pos.set(target.x+nx*distance, s.y+1.78+.09*distance, target.z+nz*distance);
  return fov;
}
