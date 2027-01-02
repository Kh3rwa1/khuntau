// Akhra rolling lane. Local x runs down the lane, z across it, in metres.
const start = -1.78, target = 2.45, radius = .205;
export const lanes = [-.84, 0, .84];
export const aim = z => Math.max(0, Math.min(8, Math.round(z / .28) + 4));
const endZ = lane => (lane - 4) * .28;
export function rollingBall(lane) {
  const slope = endZ(lane) / (target - start);
  const speed = 8 / Math.hypot(1, slope);
  return { x: start, z: 0, vx: speed, vz: speed * slope, travel: 0, hit: -1, t: 0 };
}
export function rollStep(b, dt, down) {
  const count = Math.ceil(dt * 120);
  for (let i = 0; i < count; i++) {
    const step = dt / count, damping = Math.exp(-.58 * step);
    const dx = b.vx * (1 - damping) / .58, dz = b.vz * (1 - damping) / .58;
    b.x += dx; b.z += dz; b.travel += Math.hypot(dx,dz);
    b.vx *= damping; b.vz *= damping;
    if (b.hit < 0) for (let j = 0; j < lanes.length; j++) {
      if (down & (1 << j)) continue;
      const x = b.x - target, z = b.z - lanes[j], d = Math.hypot(x,z);
      if (d > .45 || x * b.vx + z * b.vz >= 0) continue;
      // Transfer the normal component to the pot. A clip near its rim
      // sends it across the lane and leaves more pace in the ball.
      b.tipX = -x / d; b.tipZ = -z / d;
      b.force = -(x * b.vx + z * b.vz) / d;
      const impulse = 1.32 * (x * b.vx + z * b.vz) / (d * d);
      b.vx = .62 * (b.vx - impulse * x);
      b.vz = .62 * (b.vz - impulse * z);
      b.hit = j;
      break;
    }
    if (b.x > 3.15) { b.x = 3.15; b.vx *= -.35; }
    if (Math.abs(b.z) > 1.13) { b.z = Math.sign(b.z) * 1.13; b.vz *= -.35; }
    b.t += step;
  }
}

export function courtyard(C, angle, { hint, toast, pop }) {
  const { THREE: T, game, sfx, reduceMotion } = C;
  const group = new T.Group();
  group.name = 'Akhra courtyard';
  group.position.set(Math.cos(angle) * 13.62, 0, Math.sin(angle) * 13.62);
  group.rotation.y = Math.PI / 2 - angle;
  C.scene.add(group);
  const global = (x,z) => group.localToWorld(new T.Vector3(x,0,z));
  const origin = global(start,0), local = new T.Vector3(), direction = new T.Vector3();
  const state = { origin, broken:0, pots: lanes.map(z => global(target,z)), marks: lanes.map(z => global(-3.05,z)), down: 0, ball: null };
  const clay = C.Mat({ vertexColors: true });
  function paint(g, color) {
    g.deleteAttribute('uv');
    const c = new T.Color(color), a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) c.toArray(a,i);
    g.setAttribute('color',new T.BufferAttribute(a,3));
    return g;
  }
  function mesh(parts) {
    const m = new T.Mesh(C.mergeGeometries(parts), clay);
    for (const p of parts) p.dispose();
    group.add(m);
    return m;
  }
  const band = (r,y,size,color) => paint(new T.TorusGeometry(r,size,5,18).rotateX(Math.PI / 2).translate(0,y,0),color);
  const chalk = 0xffebbf, red = 0xac391f;
  const box = (x,z,w,d,c) => paint(new T.BoxGeometry(w,.012,d).translate(x,.024,z),c);
  const marks = [band(.44,.035,.026,chalk).translate(start,0,0), box(3.18,0,.045,2.35,chalk)];
  for (const z of [-1.16,1.16]) marks.push(box(0,z,6.4,.035,chalk));
  for (const z of lanes) {
    marks.push(band(.32,.035,.018,chalk).translate(target,0,z));
    marks.push(box(-3.05,z,.33,.15,red),box(-3.05,z,.22,.065,chalk).translate(0,.006,0));
  }
  for (let i = -3; i <= 3; i++) marks.push(box(i * .5,0,.19,.025,chalk));
  mesh(marks);
  const shape = [[.12,0],[.24,.16],[.235,.28],[.13,.41],[.14,.48],[.105,.48],[.09,.38],[0,.27]];
  const pot = mesh([paint(new T.LatheGeometry(shape.map(([x,y]) => new T.Vector2(x,y)),14),0xca562b),
    band(.14,.475,.026,chalk),band(.235,.24,.018,chalk),band(.233,.18,.013,0x55271c)]);
  const pots = [pot, pot.clone(), pot.clone()];
  group.add(pots[1], pots[2]);
  const ball = mesh([paint(new T.SphereGeometry(radius,18,12),0x007a80),band(radius,0,.014,chalk),
    band(radius,0,.014,0xffb827).rotateZ(Math.PI / 2)]);
  // A dotted aiming line stays readable beyond the player's silhouette.
  const guide = mesh([
    ...Array.from({length:6},(_,i) => box(.48+i*.45,0,.32,.065,0xffc432)),
    ...[-1,1].map(sign => box(0,0,.48,.105,chalk).rotateY(sign * .72).translate(3.45,0,sign * .15))
  ]);
  const falls = [0,0,0], tips = lanes.map(() => ({ x:1, z:0, speed:1 }));
  const axis = new T.Vector3(), roll = new T.Quaternion();
  // A wheel going by fast rocks a standing pot on its foot. It never falls for that: only the ball knocks pots down.
  const rock = [0,0,0].map(() => ({ a: 0, t: 0, x: 0, z: 1 }));
  // A hard *football* strike breaks the practice pot. The scored bowling
  // game and its room packets always keep their original tipping rules.
  // Allocate once on the first break. Eight curved pieces share one draw.
  let chips;
  const shard=new T.Object3D();
  function fragments(i,f,tip){
    if(!chips){
      const piece=new T.LatheGeometry([new T.Vector2(.145,-.105),
        new T.Vector2(.23,0),new T.Vector2(.21,.105)],3,-.36,.72);
      piece.translate(0,0,-.19);
      const g=paint(piece,0xca562b);
      const colours=g.attributes.color;
      for(let j=2;j<colours.count;j+=3)colours.setXYZ(j,.9,.59,.22);
      const mat=clay.clone();mat.side=T.DoubleSide;
      chips=new T.InstancedMesh(g,mat,24);
      chips.count=0;
      chips.name='Practice pot pieces'; chips.frustumCulled=false;
      group.add(chips);
    }
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4+i*.17, dx=Math.sin(a), dz=Math.cos(a);
      // Closed-form flight from the rim, followed by one shorter bounce.
      // Scale the outward impulse with normal speed, never with frame count.
      const t=Math.min(1,f*(1+.09*(j%3))), u=Math.min(1,t/.72), h=Math.max(0,(t-.72)/.28);
      const spread=.16+(.11+.035*(j%3))*u, drift=tip.power*(.41*u+.058*h);
      shard.position.set(target+dx*spread+tip.x*drift,
        .058+(.11+.045*(j%3))*(1-u)+(.19+.04*(j%4))*4*u*(1-u)+.16*h*(1-h),
        lanes[i]+dz*spread+tip.z*drift);
      shard.rotation.set((j%2?1:-1)*Math.PI*.5*u,a+.28*j*u,.13*h,'YXZ');
      shard.updateMatrix();
      chips.setMatrixAt(chips.count++,shard.matrix);
    }
  }
  let nearby = false, reaction = 0, strike = false, introduced = false;
  function park() {
    state.ball = null;
    ball.position.set(start,radius,0);
    ball.rotation.set(0,0,0);
  }
  function arrange() {
    if(chips)chips.count=0;
    pots.forEach((m,i) => {
      const f = falls[i], tip = tips[i], r = rock[i];
      m.visible=!(state.broken & (1<<i));
      if(!m.visible){fragments(i,f,tip);return;}
      if (!f) {
        const sway = r.a * Math.sin(r.t * 15) * Math.exp(-3.2 * r.t);
        m.rotation.set(sway*r.z,0,sway*r.x);
        m.position.set(target,0,lanes[i]);
        return;
      }
      // Accelerate down onto the rim, rock back once, then settle.
      const u = Math.min(1,f/.65), v = Math.max(0,(f-.65)/.35);
      const angle = Math.PI/2*u*(.48+.52*u) - .23*Math.sin(Math.PI*v)*tip.speed;
      m.quaternion.setFromAxisAngle(axis.set(tip.z,0,-tip.x),angle);
      m.position.set(target + tip.x*u*.25,.24*Math.sin(angle),lanes[i] + tip.z*u*.25);
    });
    if(chips){
      chips.visible=chips.count>0;
      if(chips.visible)chips.instanceMatrix.needsUpdate=true;
    }
  }
  function reset() {
    state.broken=0;
    group.visible = guide.visible = false;
    state.down = reaction = 0;
    for (const r of rock) r.a = 0;
    falls.fill(0); park(); arrange();
  }
  reset();
  function stand(i) {
    state.broken &= ~(1 << i);
    state.down &= ~(1 << i); falls[i] = 0;
    arrange();
  }
  function throwBall(lane, remote) {
    if (state.ball || lane < 0 || lane > 8 || !Number.isInteger(lane)) return;
    if (state.down === 7) { state.broken = state.down = 0; falls.fill(0); arrange(); }
    state.ball = { ...rollingBall(lane), remote };
    guide.visible = false;
    if (!remote) {
      C.netVev('bowls',lane); C.track?.('yard.bowl');
      if (!reduceMotion) C.player().play('PickUp',{once:true,fade:.08,ts:2});
    }
    if (nearby) sfx.thud(.45);
  }
  function action(p) {
    if (state.ball) return null;
    if (p.distanceTo(origin) < 1.85) {
      const lane = aim(group.worldToLocal(local.copy(p)).z);
      guide.visible = true;
      guide.position.set(start,.026,0);
      guide.rotation.y = -Math.atan2(endZ(lane),target - start);
      return { label: 'BOWL', text: 'Roll the ball · step sideways to aim', go: () => throwBall(lane,false) };
    }
    let closest = -1, distance = 1.15;
    for (const [i,pos] of state.pots.entries()) {
      if (!(state.down & (1 << i))) continue;
      const d = p.distanceTo(pos);
      if (d < distance) { closest = i; distance = d; }
    }
    if (closest >= 0) {
      const bit=1<<closest, broken=!!(state.broken & bit);
      return { label: broken?'FIX':'LIFT', text: broken?'Mend the pot':'Stand the pot up', go() {
        if(state.ball || !(state.down & bit))return;
        stand(closest);
        if(!broken)C.netVev('potup',closest);
        else if(!reduceMotion)C.player().play('PickUp',{once:true,fade:.09,ts:1.5});
        sfx.thud(.35); toast('Ready for another roll',950);
      } };
    }
    return null;
  }
  // In solo play a stray football can knock a pot over too. Convert the
  // contact normal to the lane's local frame for the same falling animation.
  function football(b,v,x,z){
    if(state.ball || b.y>.7 || Math.abs(b.x-group.position.x)>4 || Math.abs(b.z-group.position.z)>4)return 0;
    for(let i=0;i<3;i++){
      if(state.broken & (1<<i))continue;
      if(state.down & (1<<i)){
        // A downed pot lies beyond its chalk mark. Test its belly, not
        // its former upright centre, so a low pass can hit it again.
        const m=pots[i];
        local.set(0,.22,0).applyQuaternion(m.quaternion).add(m.position).applyMatrix4(group.matrixWorld);
        const hit=rebound(b,v,x,z,local.x,local.z,.235,.47,.51);
        if(hit)return hit;
        continue;
      }
      const p=state.pots[i];
      const force=rebound(b,v,x,z,p.x,p.z,.235,.49,.4);
      if(force<.01)continue;
      group.worldToLocal(local.copy(p));
      group.worldToLocal(direction.copy(b)).sub(local);
      const length=Math.hypot(direction.x,direction.z) || 1;
      const dx=-direction.x/length,dz=-direction.z/length;
      if(force>=3){
        state.down|=1<<i;
        tips[i]={x:dx,z:dz,speed:.64+.36*Math.min(1,force/5),power:Math.min(1,force/13)};
        if(force>=8 && !C.shared?.()){
          state.broken|=1<<i;
          if(nearby)hint('Mend the pot',2400);
        }
        rock[i].a=0;reaction=1.15;strike=true;
        if(nearby && state.down===7){C.crowdCheer(.6);pop('3/3','All three down!');}
      }else if(!reduceMotion){
        Object.assign(rock[i],{t:0,a:force*.11,x:-dx,z:dz});
      }
      return force;
    }
    return 0;
  }
  function settle(dt){
    let moving=false;
    for(let i=0;i<3;i++)if((state.down & (1<<i)) && falls[i]<1){
      falls[i]=reduceMotion?1:Math.min(1,falls[i]+dt*((state.broken & (1<<i))?1.72:2.65*tips[i].speed));
      moving=true;
    }
    if(moving)arrange();
  }
  function update(dt, outside, free) {
    guide.visible = false;
    const p = game.p.pos;
    nearby = outside && p.distanceToSquared(group.position) < 24 * 24;
    group.visible = nearby;
    reaction = Math.max(0,reaction - dt);
    if (free && outside && !introduced && p.distanceTo(origin) < 3.4) {
      introduced = true;
      hint('Knock down three pots. Move sideways behind the ball to aim.',3800);
    }
    if (nearby && !reduceMotion) {
      const speed = game.p.vel.length(); let rocking = false;
      for (let i = 0; i < 3; i++) {
        const r = rock[i];
        if (r.a) { r.t += dt; if (r.t > 1.6) r.a = 0; rocking = true; }
        if (speed < 6.5 || (state.down & (1 << i)) || (r.a && r.t < .5)) continue;
        const d = Math.hypot(p.x - state.pots[i].x,p.z - state.pots[i].z);
        if (d > 1.15) continue;
        // rocks across the line the wheel took, harder the faster and closer it went
        group.worldToLocal(local.copy(game.p.vel).add(group.position)); const n = Math.hypot(local.x,local.z) || 1;
        r.a = Math.min(.34,.022 * speed) * (1.3 - d); r.t = 0; r.x = -local.z / n; r.z = local.x / n; rocking = true;
        if (sfx.gate('potRock',.35)) sfx.thud(.28);
      }
      if (rocking) arrange();
    }
    const b = state.ball;
    if (!b) return settle(dt);
    const before = b.hit, oldX = b.x, oldZ = b.z;
    rollStep(b,dt,state.down);
    if (before < 0 && b.hit >= 0) {
      state.down |= 1 << b.hit;
      tips[b.hit] = { x:b.tipX, z:b.tipZ, speed:.64 + .36*Math.min(1,b.force/5) };
      rock[b.hit].a = 0;
      reaction = 1.15; strike = true;
      if (nearby) {
        sfx.thud(.85);
        if (state.down === 7) C.crowdCheer(.6);
        if (!b.remote && free) {
          C.buzz(25);
          if (state.down === 7) pop('3/3', 'All three down!');
          else toast(lanes.filter((_,i) => state.down & (1 << i)).length + '/3',850);
        }
      }
    }
    settle(dt);
    ball.position.set(b.x,radius,b.z);
    if (!reduceMotion) {
      // Roll around the horizontal axis perpendicular to actual travel,
      // including sideways glances and reversals after a rebound.
      axis.set(b.z-oldZ,0,oldX-b.x);
      const distance = axis.length();
      if (distance) ball.quaternion.premultiply(roll.setFromAxisAngle(axis.normalize(),distance/radius));
    }
    if (b.t >= 1.45) {
      if (b.hit < 0) {
        reaction = .75; strike = false;
        if (nearby && free && !b.remote) { sfx.laugh(.34); toast('Try the other side',1000); }
      }
      park();
    }
  }
  function react(c, dt) {
    const p = game.p.pos, pos = c.wrap.position;
    const watch = state.ball || reaction > 0;
    if (!nearby || (!watch && pos.distanceToSquared(p) > 3.2 ** 2)) return false;
    if (watch) group.localToWorld(direction.copy(ball.position));
    else direction.copy(p);
    const yaw = Math.atan2(direction.x - pos.x,direction.z - pos.z);
    if (!reduceMotion) c.wrap.rotation.y = C.turnTo(c.yardYaw ?? c.sYaw, yaw, 6, dt);
    c.yardYaw = c.wrap.rotation.y;
    const clip = reaction ? (strike ? 'Victory' : 'Defeat') : 'Idle';
    if (c.curName !== clip) c.play(clip,{fade:.14,once:clip !== 'Idle',ts:1.5});
    return true;
  }
  function peer(key,n) {
    if (key === 'bowls') throwBall(n,true);
    if (key === 'potup' && Number.isInteger(n) && n >= 0 && n < 3 && !state.ball) stand(n);
  }
  return { action, update, reset, react, peer, football, state };
}

// A local kickabout. Only a completed one-two can create a neighbour memory.
// Sweep the plane of the player's goal so a fast kick cannot skip the line.
export function goalCrossing(g, x, z, ball) {
  const a = (x-g.x)*g.nx + (z-g.z)*g.nz;
  const b = (ball.x-g.x)*g.nx + (ball.z-g.z)*g.nz;
  if (a === b || a*b > 0 || ball.y > 1.35) return false;
  const t = a/(a-b);
  return Math.abs((x-g.x+(ball.x-x)*t)*g.nz - (z-g.z+(ball.z-z)*t)*g.nx) < 1.45;
}

// Sweep the centre of the ball against a round obstacle expanded by its
// radius. Keep the entry normal even on a grazing shot, or when a long
// frame would carry the centre right through a thin post.
const BALL_RADIUS=.19;
export function rebound(b,v,x,z,cx,cz,r,height,bounce=.62){
  if(b.y>height+BALL_RADIUS)return 0;
  const radius=r+BALL_RADIUS, dx=b.x-x,dz=b.z-z, ox=x-cx,oz=z-cz;
  if(Math.abs(ox)>radius+Math.abs(dx) || Math.abs(oz)>radius+Math.abs(dz))return 0;
  const start=ox*ox+oz*oz-radius*radius;
  let nx=ox,nz=oz;
  if(start>0){
    const a=dx*dx+dz*dz, approach=ox*dx+oz*dz, disc=approach*approach-a*start;
    if(approach>=0 || disc<0 || !a)return 0;
    const t=(-approach-Math.sqrt(disc))/a;
    if(t>1)return 0;
    nx+=dx*t;nz+=dz*t;
  }else if((b.x-cx)**2+(b.z-cz)**2>radius*radius && ox*dx+oz*dz>=0)return 0;
  let length=Math.hypot(nx,nz);
  if(!length){nx=-v.x;nz=-v.z;length=Math.hypot(nx,nz);}
  if(!length){nx=1;length=1;}
  nx/=length;nz/=length;
  b.x=cx+nx*(radius+.0001); b.z=cz+nz*(radius+.0001);
  const impact=Math.max(0,-v.x*nx-v.z*nz);
  v.x+=(1+bounce)*impact*nx;
  v.z+=(1+bounce)*impact*nz;
  return impact;
}

export function busyWithWork(r){
  return !!(r && (r.load || r.pumping || r.visit || r.wetMode || r.talk || r.rx ||
    r.meet?.waiting || r.speaking || r.listening || r.st==='toLine' ||
    (r.st==='do' && ['field','pump','sit'].includes(r.spot?.kind))));
}

export function kickabout(C, S, W, { tr, toast, hint, people, constrain }) {
  const { THREE:T, game, scene, sfx, $ } = C;
  const kick = $('kickBtn'), flags = $('flagsBtn'), p = game.p;
  const b = new T.Vector3(), v = new T.Vector3(), q = new T.Vector3();
  const axis = new T.Vector3(), roll = new T.Quaternion();
  const state = { b, v, area:0, goal:null, goals:0, passes:0 };
  const R = BALL_RADIUS;
  let sender=null, flight=0, recoil=0;
  let ball, shade, line, aim, press, lastLabel, armed, cooldown, swing, bank, intro = false;
  let receiver = null, returnTime = 0;
  const kickText = kick.querySelector('span'), flagsText = flags.querySelector('span');
  // Build once, on demand. All of a goal's bamboo, paint and pennants share a draw.
  function build() {
    const paint = (g, color) => {
      if (g.index) g = g.toNonIndexed();
      g.deleteAttribute('uv');
      const a = new Float32Array(3*g.attributes.position.count), c = new T.Color(color);
      for (let i=0;i<a.length;i+=3) c.toArray(a,i);
      return g.setAttribute('color', new T.BufferAttribute(a,3));
    };
    const mat = C.Mat({vertexColors:true, roughness:1});
    const mesh = parts => {
      const m = new T.Mesh(C.mergeGeometries(parts),mat);
      for (const g of parts) g.dispose();
      scene.add(m); m.visible = false;
      return m;
    };
    const ivory = 0xffedbb, red = 0xc03923, green = 0x096053;
    const panels = [paint(new T.IcosahedronGeometry(R,2),ivory)];
    // Twelve stitched patches, centred on the vertices of an icosahedron.
    const phi = (1+Math.sqrt(5))/2;
    for (const i of [-1,1]) for (const j of [-phi,phi]) {
      for (const xyz of [[0,i,j],[j,0,i],[i,j,0]]) {
        const d = new T.Vector3(...xyz).normalize();
        const patch = new T.CircleGeometry(.076,5).translate(0,0,R+.001);
        const a = patch.attributes.position;
        for(let k=0;k<a.count;k++) {
          q.fromBufferAttribute(a,k).setLength(R+.002);
          a.setXYZ(k,q.x,q.y,q.z);
        }
        panels.push(paint(patch.lookAt(d), j<0 ? green : red));
      }
    }
    ball = mesh(panels);
    shade = new T.Mesh(new T.CircleGeometry(.21,12).rotateX(-Math.PI/2),
      new T.MeshBasicMaterial({color:0x301804,transparent:true,opacity:.36,depthWrite:false}));
    shade.visible = false; scene.add(shade);
    const box = (x,y,z,w,h,d,c) => paint(new T.BoxGeometry(w,h,d).translate(x,y,z),c);
    const posts = [box(0,.035,0,3.2,.02,.065,ivory)];
    for (const i of [-1,1]) {
      posts.push(box(i*1.6,.69,0,.065,1.38,.065,0xc28b43),
        box(i*1.6,.24,0,.085,.21,.085,ivory), box(i*1.6,.47,0,.085,.21,.085,red),
        box(i*1.82,1.2,0,.43,.29,.04,red), box(i*1.82,1.21,0,.43,.06,.05,ivory));
    }
    line = mesh(posts);
    aim = mesh([.85,1.25,1.65].map(z=>box(0,.045,z,.095,.025,.23,ivory)));
  }
  function outside() {
    // The ball and goal posts use the flat playing field below the terrace stairs.
    return S.on && game.mode==='story' && !S.inside && game.p.pos.y===0 && !W.routes.onRoad?.() &&
      !W.games.active && !W.rides.current && !W.outdoors?.active && !C.shared();
  }
  function ready() {
    return outside() && !game.menuOpen && !S.dayCard && S.mode==='walk' &&
      !S.dlg && !S.rest && !S.join && S.lock<=0 && !S.jy && !kick.hidden;
  }
  function cancel() {
    if (press) press.el.classList.remove('windup');
    press = null;
  }
  function reset() {
    cancel();
    if (ball) ball.visible = line.visible = shade.visible = aim.visible = false;
    document.documentElement.classList.remove('kicking');
    state.area = state.goals = state.passes = 0; state.goal = null;
    kick.hidden = flags.hidden = true;
    swing = returnTime = recoil = 0; receiver = sender = null;
    const life = C.life(); if (life) life.looseBall = null;
  }
  function clear(x,z) {
    q.set(x,0,z); constrain(q,0);
    return Math.hypot(q.x-x,q.z-z)<.05;
  }
  function startBall() {
    if (!ball) build();
    document.documentElement.classList.add('kicking');
    state.area = W.routes.area;
    const nx = Math.sin(p.yaw), nz = Math.cos(p.yaw);
    b.set(p.pos.x+.65*nx-.41*nz,R,p.pos.z+.65*nz+.41*nx);
    constrain(b,0);
    sender=receiver=null;recoil=returnTime=0;
    v.set(0,0,0); cooldown = swing = state.passes = 0; bank = armed = false;
    obstacles(b.x,b.z);
    if (!intro) {
      intro = true;
      hint(C.isTouch ? 'Walk to dribble. Tap to kick, hold to lob. Tap the flags to set a goal.'
        : 'Walk to dribble. B kicks, hold B to lob. G sets a goal.',4600);
    }
  }
  function use(el, held) {
    if (!ready()) return;
    const nx = Math.sin(p.yaw), nz = Math.cos(p.yaw);
    if (el === flags) {
      if (!state.area) return;
      if (held) { reset(); kick.hidden = false; hint('Ball packed away',1300); return; }
      const {x,z} = p.pos;
      for (let i=-2;i<=2;i+=.4) if (!clear(x+i*nz,z-i*nx)) {
        hint('Find a wider space for the goal',1700); return;
      }
      state.goal = {x,z,nx,nz};
      line.position.set(x,0,z); line.rotation.y = p.yaw;
      armed = false;
      hint(C.isTouch ? 'Score from either side. Hold the flags to pack up.' :
        'Score from either side. Hold G to pack up.',2800);
      return;
    }
    if (!state.area || !inReach()) { startBall(); return; }
    if (swing > .17) return;
    receive();
    // A grounded pass can be returned. A lifted shot can clear a low fence.
    const speed = (held ? 13 : 9) + Math.min(3,p.vel.length()*.5);
    v.set(nx*speed,held ? 5.7 : 1.25,nz*speed);
    cooldown = .24; swing = .32; bank = false;
    sfx.thud(held ? .68 : .46);
  }
  const inReach = () => b.y<1.15 && Math.hypot(b.x-p.pos.x,b.z-p.pos.z)<1.55;
  function begin(el,id,time) {
    if (!press && ready() && !el.hidden) {
      press = {el,id,t:time}; el.classList.add('windup');
    }
  }
  function release(id,time) {
    if (!press || press.id !== id) return;
    const {el,t} = press; cancel();
    use(el, time-t >= (el===flags ? 650 : 350));
  }
  for (const el of [kick,flags]) {
    el.addEventListener('pointerdown',e=>{
      if (e.button !== 0) return;
      e.preventDefault(); el.setPointerCapture(e.pointerId); begin(el,e.pointerId,e.timeStamp);
    });
    el.addEventListener('pointerup',e=>release(e.pointerId,e.timeStamp));
    el.addEventListener('lostpointercapture',e=>{ if (press?.id===e.pointerId) cancel(); });
    el.addEventListener('contextmenu',e=>e.preventDefault());
    el.addEventListener('click',e=>{ if (!e.pointerType && !e.detail && !press && !el.hidden) use(el,false); });
  }
  function key(e) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target?.matches?.('input,textarea,[contenteditable]')) return;
    if (e.code==='KeyB' || e.code==='KeyG') begin(e.code==='KeyB'?kick:flags,e.code,e.timeStamp);
  }
  addEventListener('keyup',e=>release(e.code,e.timeStamp));
  addEventListener('blur',cancel);
  document.addEventListener('visibilitychange',cancel);

  // A pass only becomes a memory on reaching the player's feet. Losing
  // possession, resetting the ball or banking off an obstacle breaks the link.
  function receive(){
    if(sender!==null && inReach()){
      W.errands?.suppers?.played(sender);
      sender=null;
    }
  }
  function passBack(x,z) {
    if (state.area!==1 || b.y>1) return;
    for (const a of people()) {
      if (!a.wrap.visible || a.rtRec?.budgetHidden)continue;
      const pos=a.wrap.position, dx=pos.x-b.x,dz=pos.z-b.z;
      if(dx*dx+dz*dz>.92)continue;
      const r=a.rt && a.rtRec;
      if(busyWithWork(r)){
        if(rebound(b,v,x,z,pos.x,pos.z,.25,1,.32))sender=null;
        continue;
      }
      if(cooldown>0 || dx*v.x+dz*v.z<=0 || v.x*v.x+v.z*v.z<1.21)continue;
      const tx=p.pos.x-b.x, tz=p.pos.z-b.z, d=Math.hypot(tx,tz);
      if (d<1.6 || d>17)continue;
      const peopleBook=W.errands?.friends.people;
      const style=r && peopleBook?.favourite(r);
      // Ring regulars drive a fast ball, water carriers keep it low and
      // market regulars leave a gentle, lofted first touch.
      const pace=style==='watch'?1.13:style==='stall' ? .91 : 1;
      const lead=Math.min(.55,d/14)/pace;
      v.set(tx+p.vel.x*lead,0,tz+p.vel.z*lead).setLength((5+d*.65)*pace);
      v.y=style==='pump' ? .88 : style==='stall'?2.14:1.7;
      cooldown=.38;state.passes++;
      receiver=a;returnTime=.36;
      sender=r ? r.i : null; flight=2.5;
      if(r)r.gr=.38;
      sfx.thud(.42);
      hint(tr('Return pass · '+state.passes)+(r && peopleBook?' · '+tr(peopleBook.name(r)):''),1050);
      break;
    }
  }
  let fromX,fromZ,impact;
  function solid(x,z,r,h=1.5){
    impact=Math.max(impact,rebound(b,v,fromX,fromZ,x,z,r,h));
  }
  function obstacles(x,z){
    fromX=x;fromZ=z;impact=0;
    const g=state.goal;
    if(g){
      solid(g.x+1.6*g.nz,g.z-1.6*g.nx,.04,1.38);
      solid(g.x-1.6*g.nz,g.z+1.6*g.nx,.04,1.38);
      if(impact>1)recoil=.32;
    }
    for(const bike of W.rides.fleet){
      const {position:p,rotation:r}=bike.mesh;
      if(Math.abs(b.x-p.x)>2 || Math.abs(b.z-p.z)>2)continue;
      // Closest point on the long axis of the frame. A tipped bike
      // spreads sideways and can be cleared with a much lower lob.
      const fx=Math.sin(r.y),fz=Math.cos(r.y);
      const along=Math.max(-.78,Math.min(.78,(b.x-p.x)*fx+(b.z-p.z)*fz));
      const reach=bike.down?-.45*Math.sin(r.z):0;
      solid(p.x+fx*along+fz*reach,p.z+fz*along-fx*reach,
        .19+Math.abs(reach),bike.down ? .35 : .94);
    }
    W.outdoors?.cartBodies(solid);
    if(state.area===1)impact=Math.max(impact,W.court.football(b,v,x,z));
    if(impact){
      sender=null;
      if(impact>2){bank=true;if(sfx.gate('bank',.13))sfx.thud(.4);}
    }
    return impact;
  }
  function advance(dt) {
    cooldown -= dt;
    if((flight-=dt)<=0)sender=null;
    receive();
    const dx = b.x-p.pos.x, dz = b.z-p.pos.z, speed = p.vel.length();
    if (cooldown<=0 && speed>.6 && b.y<.55 && dx*dx+dz*dz<.82 &&
        dx*p.vel.x+dz*p.vel.z>=-.15) {
      v.set(p.vel.x*1.18,.75,p.vel.z*1.18);
      cooldown = .18;
    }
    if (v.lengthSq()<.0001 && b.y===R) return;
    const count = Math.max(1,Math.ceil(dt*90)), step = dt/count;
    for (let i=0;i<count;i++) {
      const x = b.x, z = b.z;
      b.addScaledVector(v,step); v.y -= 14*step;
      if (b.y<=R) {
        b.y=R;
        if (v.y < -2.4) sfx.thud(.19);
        v.y = v.y < -1 ? -v.y*.43 : 0;
      }
      const drag = Math.exp(-(b.y>R ? .18 : 1.04)*step);
      v.x*=drag; v.z*=drag;
      q.copy(b); constrain(q,b.y-R);
      const cx=q.x-b.x, cz=q.z-b.z, len=Math.hypot(cx,cz);
      if (len>.00001) {
        const dot=(v.x*cx+v.z*cz)/len;
        if (dot<0) {
          sender=null;
          v.x-=1.68*dot*cx/len; v.z-=1.68*dot*cz/len;
          if (dot < -2) { bank=true; if (sfx.gate('bank',.13)) sfx.thud(.4); }
        }
        b.x=q.x; b.z=q.z;
      }
      const struck=obstacles(x,z);
      passBack(x,z);
      receive();
      const g = state.goal;
      if (g) {
        if (Math.abs((x-g.x)*g.nx+(z-g.z)*g.nz)>2) armed = true;
        if (!struck && armed && goalCrossing(g,x,z,b)) {
          armed = false; state.goals++;
          hint((bank ? 'Bank shot · ' : 'Goal · ')+state.goals,1600);
          sfx.clapHand(.7); C.buzz(35);
        }
      }
    }
    if (b.y===R && v.lengthSq()<.025) v.set(0,0,0);
  }
  function update(dt,free) {
    if (!outside() || (state.area && state.area!==W.routes.area)) {
      if (state.area || !kick.hidden) reset();
      return;
    }
    const visible = free && !S.dayCard && !S.rest && !S.join && !S.jy;
    if (kick.hidden===visible) kick.hidden=!visible;
    if (!visible || game.menuOpen) cancel();
    if (flags.hidden!==(!visible || !state.area)) flags.hidden=!visible || !state.area;
    const label = !state.area ? 'BALL' : inReach() ? 'KICK' : 'RESET';
    const key = label+state.goals;
    if (key!==lastLabel) {
      lastLabel=key;
      kickText.textContent=tr(label);
      flagsText.textContent=tr('GOAL')+(state.goals ? ' '+state.goals : '');
      kick.title=tr('Tap to kick, hold to lob');
      flags.title=tr('Set a goal, hold to pack up');
    }
    if (!state.area) return;
    swing = Math.max(0,swing-dt);
    if (receiver && (returnTime -= dt) <= 0) receiver = null;
    const x=b.x,z=b.z;
    if (free && !game.menuOpen) advance(dt);
    const life=C.life();
    if (life) life.looseBall = free && state.area===1 && b.y<1 && v.lengthSq()>4 ? b : null;
    ball.visible=shade.visible=true; line.visible=!!state.goal;
    recoil=Math.max(0,recoil-dt);
    line.rotation.x=C.reduceMotion?0:.055*recoil/.32*Math.sin(44*(.32-recoil));
    ball.position.copy(b); shade.position.set(b.x,.044,b.z);
    shade.scale.setScalar(1/(1+.45*(b.y-R)));
    if (!C.reduceMotion && (x!==b.x || z!==b.z)) {
      axis.set(b.z-z,0,x-b.x);
      const angle=axis.length()/R;
      ball.quaternion.premultiply(roll.setFromAxisAngle(axis.normalize(),angle));
    }
    aim.visible=visible && inReach() && swing<=0;
    aim.position.set(b.x,0,b.z); aim.rotation.y=p.yaw;
  }
  function pose() {
    if (receiver && !C.reduceMotion) {
      const k = Math.sin(Math.PI*returnTime/.36);
      C.pose(receiver,[['UpperLegR','x',-.94*k],['LowerLegR','x',.31*k],['Abdomen','y',-.27*k],['UpperArmL','z',-.54*k],['Neck','x',.18*k]]);
    }
    if (swing>0 && !C.reduceMotion && !S.jy && !S.brace) {
      const k=Math.sin(Math.PI*swing/.32);
      C.pose(C.player(),[['UpperLegR','x',-1.05*k],['LowerLegR','x',.35*k],['UpperArmL','z',-.62*k],['Abdomen','x',.16*k]]);
    }
  }
  return { update, reset, pose, key, state, labels() { lastLabel = null; } };
}
