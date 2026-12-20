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
  const state = { origin, pots: lanes.map(z => global(target,z)), marks: lanes.map(z => global(-3.05,z)), down: 0, ball: null };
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
  let nearby = false, reaction = 0, strike = false, introduced = false;
  function park() {
    state.ball = null;
    ball.position.set(start,radius,0);
    ball.rotation.set(0,0,0);
  }
  function arrange() {
    pots.forEach((m,i) => {
      const f = falls[i], tip = tips[i], r = rock[i];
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
  }
  function reset() {
    group.visible = guide.visible = false;
    state.down = reaction = 0;
    for (const r of rock) r.a = 0;
    falls.fill(0); park(); arrange();
  }
  reset();
  function stand(i) {
    state.down &= ~(1 << i); falls[i] = 0;
    arrange();
  }
  function throwBall(lane, remote) {
    if (state.ball || lane < 0 || lane > 8 || !Number.isInteger(lane)) return;
    if (state.down === 7) { state.down = 0; falls.fill(0); arrange(); }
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
    if (closest >= 0) return { label: 'LIFT', text: 'Stand the pot up', go() {
      stand(closest); C.netVev('potup',closest); sfx.thud(.35); toast('Ready for another roll',950);
    } };
    return null;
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
    if (!b) return;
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
    let moving = false;
    for (let i = 0; i < 3; i++) if ((state.down & (1 << i)) && falls[i] < 1) {
      falls[i] = reduceMotion ? 1 : Math.min(1,falls[i] + dt * 2.65 * tips[i].speed); moving = true;
    }
    if (moving) arrange();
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
  return { action, update, reset, react, peer, state };
}
