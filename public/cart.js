// The bullock cart: two oxen in front, the cart behind them on two big wheels. You steer the team and the cart follows round
// the bend, as a real one does (until 1 Jan it spun on its own axle like a top). p.pos is the middle of the axle.
// The stick is the one of the bicycle: up goes, sideways turns, down stops and then backs up.
import { sculptor } from './sculpt.js';
import { groundAt } from './rides.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const POLE = 2.75, TURN = .62, WHEEL = .62;   // axle to yoke; how far the team can lead off; the wheel's radius

// One step of the team and the cart. Returns how far the cart turns and how far the axle goes.
export function pullCart(v, dt, go, side, top) {
  const back = go < -.25, want = go > .06 ? go * top * (1 - .38 * Math.abs(v.lead) / TURN) : back && v.speed < .35 ? go * 1.6 : 0;
  const rate = want > v.speed ? (v.speed < 1.8 ? 2.9 : 2.1) : back ? (v.speed > 0 ? 7.5 : 2.6) : go > .06 ? 3 : 2.5;
  v.speed += clamp(want - v.speed, -rate * dt, rate * dt);
  v.lead = ease(v.lead, -side * TURN, Math.abs(side) < .1 ? 5.5 : 4.2, dt);
  let turn = v.speed * Math.sin(v.lead) / POLE;
  const still = 1 - Math.min(1, Math.abs(v.speed) / 1.3);
  v.round = back ? 0 : ease(v.round, Math.abs(side) > .2 ? -side * .68 * still : 0, 6, dt);   // at a stand the oxen step round the axle, or a cart in a corner never gets out
  turn += v.round;
  return [turn * dt, v.speed * Math.cos(v.lead) * dt];
}

export function bullockCart(C, { home, yaw = Math.PI, collide, surface, tr }) {
  const { THREE: T, game, input, sfx } = C, p = game.p, at = new T.Vector3(...home), probe = new T.Vector3(), q = new T.Vector3();
  const v = { speed: 0, lead: 0, round: 0, turned: 0, travel: 0, roll: 0, rollV: 0, pitch: 0, pitchV: 0, lift: 0, hurry: 0, tired: 0, bump: 0, rattle: 0, bell: 2, way: [], stuck: 0, out: 0 };
  let art = null, load = 0;
  // what the cart and its team take up on the ground: [to the left, ahead]
  const FOOT = [[-.86, -.5], [.86, -.5], [-.86, .5], [.86, .5], [0, -1.2], [-.3, 1.25], [.3, 1.25], [0, 2.05], [-.98, 1.5], [.98, 1.5], [-1.04, 2.7], [1.04, 2.7], [-.66, 3.5], [.66, 3.5], [0, 3.2]];

  function build() {
    const { loft, rod, ball, join, both } = sculptor(T, C.mergeGeometries), root = new T.Group(); root.name = 'bullock cart'; C.scene.add(root);
    const paint = C.Mat({ vertexColors: true, roughness: .95 }), mesh = (g, to) => { const m = new T.Mesh(g, paint); m.castShadow = C.QUALITY > 0; m.receiveShadow = true; to.add(m); return m; };
    const bamboo = [0xb99a58, 0xc7a966, 0xa98a4c, 0xbfa05c], wood = 0x6d4a2f, dark = 0x4a3222, iron = 0x3b3a3a, rope = 0xc9b283, R = n => bamboo[(n * 7 + (n >> 1)) % 4];
    // the bed: two long poles that run together at the yoke, bamboo across them, stakes and a rail at the sides
    const body = new T.Group(); body.position.y = WHEEL; root.add(body);
    const y = .2, top = 1.5 - WHEEL, list = [];   // top: an ox's neck, where the yoke lies
    list.push(both(s => loft([[s * .5, y, -1.42, .03, .03], [s * .5, y, -1.38, .047, .047], [s * .5, y, -.5, .05, .05], [s * .5, y, .5, .05, .05], [s * .3, y + .1, 1.25, .047, .047], [s * .14, y + .32, 2.05, .042, .042], [s * .08, top - .03, 2.76, .036, .036], [s * .08, top - .01, 2.84, .02, .02]], { seg: 8, color: 0xa8864a })));
    for (let i = 0; i < 20; i++) { const z = -1.3 + i * .1, w = .6 + .03 * Math.sin(i * 5); list.push(rod([-w, y + .066 + .005 * Math.sin(i * 3), z], [w, y + .066 - .005 * Math.sin(i * 2), z], .029, R(i), .026, 6)); }
    list.push(both(s => [-1.24, -.62, 0, .5].map((z, i) => rod([s * .54, y - .04, z], [s * .6, y + .46, z + .01 * i], .02, R(i), .016, 6))));
    list.push(both(s => [.24, .42].map((h, i) => loft([[s * (.57 + i * .025), y + h, -1.34, .012, .012], [s * (.575 + i * .025), y + h, -1.28, .018, .018], [s * (.57 + i * .025), y + h + .01, -.4, .018, .018], [s * (.565 + i * .025), y + h, .56, .016, .016], [s * (.565 + i * .025), y + h, .6, .008, .008]], { seg: 6, sub: 1, color: R(i + 1) }))));
    list.push(both(s => [-1.24, -.62, 0, .5].map(z => [.24, .42].map((h, i) => ball(s * (.575 + i * .025), y + h, z, .03, .026, .03, rope, 7, 5)))));
    list.push(C.kit.vc(new T.BoxGeometry(1.5, .11, .13), wood).translate(0, .0, 0), both(s => C.kit.vc(new T.BoxGeometry(.11, .17, .2), dark).translate(s * .5, .1, 0)));
    list.push(C.kit.vc(new T.BoxGeometry(.5, .035, .34), 0x8d6a3e).translate(0, y + .13, .5));   // the driver's board
    list.push(both(s => ball(s * .08, top - .05, 2.7, .055, .05, .085, rope, 8, 6)));
    // straw on the bed, where you would sit
    const straw = []; for (let i = 0; i < 26; i++) { const a = Math.sin(i * 12.9) * 43758.5, r = a - Math.floor(a), b = Math.sin(i * 7.3) * 9631.7, t = b - Math.floor(b); straw.push(rod([-.36 + r * .5, y + .1, -1.1 + t * 1.4], [-.2 + r * .62, y + .12 + .05 * r, -1.1 + t * 1.5 + (r - .5) * .5], .008, r > .5 ? 0xd9b964 : 0xc4a04e, .005, 4)); }
    const tidy = gs => gs.flat(9).map(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; });
    mesh(join(tidy([...list, ...straw])), body);
    // what it carries (routes.js tells it): pots in straw from the River village, folded cloth from the Hill village
    const cargo = [null, null, null]; const jar = (x, z, k, c) => loft([[x, y + .1, z, .07 * k, .07 * k], [x, y + .15, z, .15 * k, .15 * k], [x, y + .27 * k + .04, z, .19 * k, .19 * k], [x, y + .38 * k + .03, z, .13 * k, .13 * k], [x, y + .44 * k + .03, z, .08 * k, .08 * k], [x, y + .47 * k + .03, z, .11 * k, .11 * k], [x, y + .48 * k + .03, z, .03, .03]], { seg: 12, sub: 1, color: c, up: [0, 0, 1] });
    cargo[1] = mesh(join(tidy([[-.28, -.9, 1, 0xa4512c], [.2, -1, .9, 0x8f4526], [-.05, -.6, 1.1, 0xb25c33], [.3, -.5, .85, 0x9a4a28], [-.32, -.35, .9, 0xa85630], [.08, -.15, .95, 0x95482a]].map(a => jar(...a)))), body);
    cargo[2] = mesh(join(tidy([0xb8302a, 0xf1ead9, 0x2f6f8a, 0xe0b552, 0x8a2a52, 0x2f7a46, 0xf1ead9, 0xb8302a].map((c, i) => C.kit.vc(new T.BoxGeometry(.4, .085, .56), c).rotateY(.06 * Math.sin(i * 4)).translate(i % 2 ? .21 : -.21, y + .14 + .088 * (i >> 1), -.68)))), body); cargo[1].visible = cargo[2].visible = false;
    // the wheels: an iron tyre on a wooden rim, twelve spokes, a fat hub
    const ring = (r0, r1, w, c, n = 36) => { const g = new T.LatheGeometry([[r0, -w], [r1, -w], [r1, w], [r0, w], [r0, -w]].map(a => new T.Vector2(...a)), n).rotateZ(Math.PI / 2), h = g.toNonIndexed(); h.computeVertexNormals(); return C.kit.vc(h, c); };
    const wheel = []; wheel.push(ring(WHEEL - .018, WHEEL, .036, iron), ring(WHEEL - .11, WHEEL - .018, .042, wood));
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, c = Math.cos(a), s = Math.sin(a); wheel.push(rod([0, c * .08, s * .08], [0, c * (WHEEL - .1), s * (WHEEL - .1)], .027, i % 2 ? 0x7b5636 : wood, .02, 6)); }
    wheel.push(rod([-.15, 0, 0], [.15, 0, 0], .095, 0x7b5636, .095, 14), both(s => rod([s * .09, 0, 0], [s * .12, 0, 0], .104, iron, .104, 14)), rod([-.2, 0, 0], [.2, 0, 0], .035, iron, .035, 8));
    const wg = join(tidy(wheel)), wheels = both(s => { const m = mesh(wg, root); m.position.set(s * .8, WHEEL, 0); return m; });
    // the team: the yoke turns on its pin at the end of the poles, with the oxen under it
    const team = new T.Group(); team.position.set(0, 0, POLE); root.add(team); const yk = 1.5;
    mesh(join(tidy([loft([[-1.04, yk + .01, 0, .03, .03], [-1, yk + .02, 0, .05, .05], [-.62, yk + .075, 0, .055, .06], [-.3, yk + .01, 0, .055, .055], [0, yk - .01, 0, .065, .06], [.3, yk + .01, 0, .055, .055], [.62, yk + .075, 0, .055, .06], [1, yk + .02, 0, .05, .05], [1.04, yk + .01, 0, .03, .03]], { seg: 9, sub: 2, color: 0x7b5636 }),
      [-.96, -.28, .28, .96].map(x => rod([x, yk + .14, 0], [x, yk - .46, .02], .019, dark, .014, 6)), both(s => loft([[s * .96, yk - .42, .02, .014, .014], [s * .9, yk - .68, .03, .014, .014], [s * .62, yk - .92, .05, .014, .014], [s * .34, yk - .68, .03, .014, .014], [s * .28, yk - .42, .02, .014, .014]], { seg: 5, sub: 3, color: rope })), rod([0, yk + .13, 0], [0, yk - .14, 0], .026, iron, .026, 8)])), team);
    const oxen = both(s => { const ox = C.actor(C.loaded.bull || C.loaded.cow, 1.46, true); C.tint(ox, s === 1 ? { Main: 0x8a6243, Main_Light: 0xcbb69a, Horns: 0x6f5c46, Hooves: 0x2a2420, Muzzle: 0x3a2a22 } : { Main: 0xdccfb9, Main_Light: 0xf1e9db, Horns: 0x7a6650, Hooves: 0x2a2420, Muzzle: 0xa98272 });   /* not 'Skin': these animals have none, so both were one brown until now */ ox.wrap.position.set(s * .62, 0, -.86); team.add(ox.wrap); ox.blob?.scale.set(1.12, 2.35, 1); ox.play('Idle'); ox.head = ox.root.getObjectByName('Head'); return ox; });
    // the reins: from your hands along each ox's neck to its nose rope
    const reins = new T.InstancedMesh(new T.CylinderGeometry(.009, .009, 1, 4).translate(0, .5, 0), C.Mat({ color: rope }), 4); reins.frustumCulled = false; C.scene.add(reins);
    C.kit.softShadow(root, 2.1, 3);
    return art = { root, body, wheels, team, oxen, reins, cargo };
  }

  const UP = new T.Vector3(0, 1, 0), m4 = new T.Matrix4(), dir = new T.Vector3(), quat = new T.Quaternion(), one = new T.Vector3(1, 1, 1), A = new T.Vector3(), B = new T.Vector3(), M = new T.Vector3();
  function line(i, a, b) { dir.subVectors(b, a); const l = dir.length() || 1e-3; quat.setFromUnitVectors(UP, dir.divideScalar(l)); art.reins.setMatrixAt(i, m4.compose(a, quat, one.set(1, l, 1))); }
  function reins(a) {
    const on = !!a && (C.QUALITY > 0 || at.distanceToSquared(C.camera.position) < 500); art.reins.visible = on; if (!on) return;
    art.oxen.forEach((ox, i) => { const s = i ? -1 : 1, fist = a.root.getObjectByName('Fist' + (s > 0 ? 'L' : 'R')); if (!fist) return; fist.getWorldPosition(A);
      if (ox.head) ox.head.getWorldPosition(B); else ox.wrap.localToWorld(B.set(0, 1.1, .9)); ox.wrap.localToWorld(M.set(-s * .3, 1.56, .5)); line(i * 2, A, M); line(i * 2 + 1, M, B); });
    art.reins.instanceMatrix.needsUpdate = true;
  }

  function drive(dt, free) {
    if (!(dt > 0)) return 0;
    if (v.out > 0) return backOut(dt);
    const ground = surface(p.pos), road = ground === 'road' || ground === 'bridge' || ground === 'earth'; v.ground = ground;
    v.hurry = Math.max(0, v.hurry - dt); v.tired = Math.max(0, v.tired - dt);
    const top = v.hurry > 0 ? 8.8 : (road ? 6.2 : 5) * (v.tired > 6 ? .8 : 1);
    const go = free ? -input.y : 0, side = free ? input.x : 0, n = Math.max(1, Math.ceil(dt / .034)), h = dt / n; let turned = 0;
    for (let i = 0; i < n; i++) { const [turn, step] = pullCart(v, h, v.hurry > 0 && go > -.2 ? 1 : go, side, top); v.yaw += turn; turned += turn; p.pos.x += Math.sin(v.yaw) * step; p.pos.z += Math.cos(v.yaw) * step; }
    p.yaw = v.yaw; p.vel.set(Math.sin(v.yaw) * v.speed, 0, Math.cos(v.yaw) * v.speed); v.turned = turned / dt; return turned;
  }
  // A driver reversing along the hedge can cross the same stretch several
  // times. Remove loops only at matching axle AND team positions. Otherwise
  // the oxen can retrace a turn straight back into the very same corner.
  let jamX, jamZ;
  function rememberGround() {
    const x=p.pos.x, z=p.pos.z, fx=Math.sin(v.yaw), fz=Math.cos(v.yaw);
    for (let i=v.way.length-1; i>=0; i--) {
      const [u,w,y]=v.way[i];
      if ((x-u)**2+(z-w)**2>.32**2) continue;
      if (Math.hypot(x-u+POLE*(fx-Math.sin(y)), z-w+POLE*(fz-Math.cos(y)))>.36) continue;
      v.way.length=i+1;
      return;
    }
    v.way.push([x,z,v.yaw]);
    if(v.way.length>48)v.way.shift();
  }
  // Follow the actual path, up to a cart length from the jam. Rotation
  // consumes time too, so use distance to decide when there is room again.
  function backOut(dt) {
    let go = 1.7 * dt, turned = 0; v.out -= dt; v.speed = -1.2; v.lead = ease(v.lead, 0, 5, dt);
    while (go > 0 && v.way.length) { const [x, z, y] = v.way[v.way.length - 1], d = Math.hypot(x - p.pos.x, z - p.pos.z), a = Math.atan2(Math.sin(y - v.yaw), Math.cos(y - v.yaw)), need = d + Math.abs(a) * 1.4, k = need > go ? go / need : 1; p.pos.x += (x - p.pos.x) * k; p.pos.z += (z - p.pos.z) * k; v.yaw += a * k; turned += a * k; go -= need; if (k === 1) v.way.pop(); }
    if (!v.way.length || v.out <= 0 || Math.hypot(p.pos.x-jamX,p.pos.z-jamZ)>=3.6) { v.out = v.stuck = v.speed = 0; } p.yaw = v.yaw; p.vel.set(0, 0, 0); v.turned = turned / dt; return turned;
  }
  // The wheels, the poles and both oxen keep out of what is solid. What touches the team turns the cart away; the rest pushes it.
  function resolve(dt) {
    if (v.out > 0) {
      v.travel += (p.pos.x-at.x)*Math.sin(v.yaw)+(p.pos.z-at.z)*Math.cos(v.yaw);
      return 0;
    }
    let hit = 0, left0 = 0; const before = v.yaw, y0 = v.yaw - v.turned * dt;
    for (let pass = 0; pass < 4; pass++) { left0 = 0;
      for (const [left, ahead] of FOOT) {
        const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), x = p.pos.x + ahead * fx + left * fz, z = p.pos.z + ahead * fz - left * fx;
        probe.set(x, 0, z); collide(probe, undefined, 0, true); const dx = probe.x - x, dz = probe.z - z, len = Math.hypot(dx, dz); if (len < 1e-4) continue; left0 = Math.max(left0, len);
        const lat = dx * fz - dz * fx, lon = dx * fx + dz * fz, k = ahead > 1 ? .75 : 0;
        v.yaw += clamp(k * lat / Math.max(1, ahead), -.09, .09); p.pos.x += fz * lat * (1 - k) + fx * lon; p.pos.z += -fx * lat * (1 - k) + fz * lon;
        if (ahead > 1 && lon < 0 && left) v.yaw -= Math.sign(left) * Math.min(.45 * dt, -lon * .6);   // one horn against a gatepost: the oxen step aside and go through
        if (lon * v.speed < 0) hit = Math.max(hit, Math.min(1, Math.abs(lon) / (Math.abs(v.speed) * dt + .004)));
        else if (Math.abs(lat) > .002) v.speed *= Math.exp(-1.6 * dt);
      }
      if (left0 < .012) break; }
    // squeezed between two things it cannot come free of this way: it stays where it stood
    if (left0 > .05 && v.free) { p.pos.x = at.x; p.pos.z = at.z; v.yaw = y0; v.speed = v.hurry = 0; } else v.free = left0 < .05;
    p.yaw = v.yaw; const moved = (p.pos.x - at.x) * Math.sin(v.yaw) + (p.pos.z - at.z) * Math.cos(v.yaw);
    v.travel += clamp(moved, -10 * dt, 10 * dt);
    const shift = Math.hypot(p.pos.x - at.x, p.pos.z - at.z) + Math.abs(v.yaw - y0), asks = Math.abs(input.x) > .3 || Math.abs(input.y) > .3, last = v.way[v.way.length - 1];
    v.stuck = asks && shift < .35 * dt ? v.stuck + dt : Math.max(0, v.stuck - dt * 2);
    if (v.free && left0 < .012 && (!last || shift > 0)) rememberGround();
    if (v.stuck > 1.1 && v.way.length > 1) {
      jamX=p.pos.x; jamZ=p.pos.z;
      v.out=4; v.hurry=0; sfx.creak?.(.4);
    }
    if (hit > .3) { const was = Math.abs(v.speed); v.speed *= 1 - hit * .9; v.hurry = 0;
      if (was > 2.6 && v.bump <= 0) { v.bump = .9; v.pitchV -= was * .35; sfx.thud?.(Math.min(.6, was * .09)); C.buzz?.(24); for (const ox of art?.oxen || []) if (ox.actions.Idle_HitReact1) ox.play('Idle_HitReact1', { once: true, fade: .08 }); } }
    return v.yaw - before;
  }

  function update(dt, driving, a) {
    if (!art) { if (!C.loaded.bull && !C.loaded.cow) return; build(); }
    if (driving) at.copy(p.pos); else { v.speed = ease(v.speed, 0, 8, dt); v.lead = ease(v.lead, 0, 3, dt); v.round = v.turned = 0; }
    const d2 = at.distanceToSquared(p.pos), { root, body, wheels, team, oxen } = art; root.visible = d2 < 75 * 75; if (!root.visible) { art.reins.visible = false; return; }
    root.position.copy(at); root.rotation.y = v.yaw; v.bump = Math.max(0, v.bump - dt);
    // the bed rides on two wooden wheels with no springs: it rocks over every rut
    const sp = Math.abs(v.speed), fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), g = s => groundAt((at.x + s * fz * .8) * 1.7, (at.z - s * fx * .8) * 1.7, v.ground === 'road' ? 'earth' : v.ground || 'grass') * Math.min(1, sp / 3), l = C.reduceMotion ? 0 : g(1), r = C.reduceMotion ? 0 : g(-1);
    const spring = (x, u, to, k, c) => { u += ((to - x) * k - u * c) * Math.min(dt, .05); return [x + u * Math.min(dt, .05), u]; };
    [v.roll, v.rollV] = spring(v.roll, v.rollV, (l - r) * .9 - clamp(v.turned * v.speed * .012, -.07, .07), 130, 11); [v.pitch, v.pitchV] = spring(v.pitch, v.pitchV, .012 * Math.sin(v.travel * 2.1) * Math.min(1, sp / 3), 90, 9); v.lift = (l + r) * .5;
    body.rotation.set(clamp(v.pitch, -.12, .12), 0, clamp(v.roll, -.12, .12)); body.position.y = WHEEL + v.lift; team.rotation.y = v.lead * .55; team.position.y = 0;
    wheels.forEach((w, i) => { w.rotation.x = (v.travel + (i ? -1 : 1) * v.around * -.8) / WHEEL; w.position.y = WHEEL + (i ? r : l); }); v.around += v.turned * dt;
    if (load !== art.load) { art.load = load; art.cargo[1].visible = load === 1; art.cargo[2].visible = load === 2; }
    if (C.QUALITY || d2 < 30 * 30) oxen.forEach((ox, i) => { const s = i ? -1 : 1, own = v.speed + s * -v.turned * .62, step = Math.max(Math.abs(own), Math.abs(v.turned) * 1.5), clip = step < .14 ? 'Idle' : step < 3.9 || !ox.actions.Gallop ? 'Walk' : 'Gallop';
      if (v.bump > .35 && ox.curName === 'Idle_HitReact1') { ox.mixer.update(dt); return; }
      const was = ox.curName; ox.play(clip, { fade: .22, ts: clip === 'Walk' ? clamp((own < -.1 ? -1 : 1) * step / 1.62, -1.4, 2.5) : clip === 'Gallop' ? clamp(step / 6.4, .62, 1.4) : 1 }); if (was !== clip && i && ox.current) ox.current.time = .43 * ox.current.getClip().duration; ox.mixer.update(dt);
      ox.neck ??= ox.root.getObjectByName('Neck') || ox.root.getObjectByName('Neck1') || null; if (ox.neck && Math.abs(v.lead) > .03) ox.neck.rotateY?.(0); });
    if (driving && sp > .5) { if ((v.rattle -= sp * dt) < 0) { v.rattle = 1.5 + Math.random() * 1.6; sfx.creak?.(.22 + .2 * Math.random()); } if ((v.bell -= sp * dt) < 0) { v.bell = 5 + Math.random() * 6; sfx.cowbell?.(.5); }
      if (C.emit && !C.reduceMotion && sp > 3 && v.ground !== 'bridge' && !(C.weather?.wet > .5) && (v.dust = (v.dust || 0) - dt) < 0) { v.dust = .11; const s = Math.random() < .5 ? .8 : -.8; C.emit(C.dustPool, q.set(at.x + s * fz - fx * .4, .1, at.z - s * fx - fz * .4), { life: .7, size: .3, grow: 1, vel: dir.set((Math.random() - .5) * .5, .5, (Math.random() - .5) * .5).clone() }); } }
  }
  v.yaw = yaw; v.around = 0;
  const seat = new T.Vector3();
  return { at, v, drive, resolve, update, reins, build, get art() { return art; }, get yaw() { return v.yaw; }, set yaw(y) { v.yaw = y; }, get load() { return load; }, set load(n) { load = n; },
    // where the driver sits, on the board behind the oxen
    place(a) { const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw); art?.body.updateWorldMatrix(true, false); if (art) art.body.localToWorld(seat.set(0, -.44, .46)); else seat.set(at.x + fx * .46, .18, at.z + fz * .46); a.wrap.position.copy(seat); a.wrap.rotation.set(v.pitch, v.yaw, v.roll * .5); },
    // You sit on the board with your feet on the poles, a rein in each hand. They go up as you pull the team in, and you lean into the bend
    sit(a, bend, reach, t) { const idle = C.reduceMotion ? 0 : Math.sin(t * 1.7), pull = clamp(-input.y < -.2 ? 1 : 0, 0, 1), hup = v.hurry > 3.6 ? Math.sin((4.2 - v.hurry) * 21) * .12 : 0, l = v.lead / TURN;
      v.pull = (v.pull || 0) + (pull - (v.pull || 0)) * .12;
      bend(a, 'Abdomen', .1 - .22 * v.pull + .01 * idle, .1 * l, .1 * l); bend(a, 'Torso', .06 + .015 * idle, .16 * l, 0); bend(a, 'Neck', -.06, .22 * l, 0);
      for (const [side, s] of [['L', 1], ['R', -1]]) { bend(a, 'UpperLeg' + side, -1.38, 0, s * .1); bend(a, 'LowerLeg' + side, 1.12 + .03 * idle * s); bend(a, 'Foot' + side, .1); reach(a, side, s * .17 + .05 * l, 1.0 + .07 * v.pull + hup, .5 - .2 * v.pull - .09 * s * l); }
      a.fitSari?.(true); reins(a); },
    hide() { v.speed = v.lead = 0; if (art) art.root.visible = art.reins.visible = false; },
    hurry() { if (v.tired > 0 || v.speed < -.1) return false; v.hurry = 4.2; v.tired = 11; sfx.cowbell?.(.8); return true; },
    stop() { v.speed = v.hurry = v.round = v.turned = v.stuck = v.out = 0; v.way.length = 0; },
    bodies(visit) { const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw); for (const along of [-.4, 1.2, 2.75]) visit(at.x + fx * along, at.z + fz * along, 1.12); },
    avoid(o) { if (Math.abs(o.x - at.x) > 5 || Math.abs(o.z - at.z) > 5) return; const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), x = o.x - at.x, z = o.z - at.z, side = x * fz - z * fx, along = x * fx + z * fz; if (Math.abs(side) >= 1.32 || along <= -1.6 || along >= 3.95) return;
      const back = along + 1.6, front = 3.95 - along; if (1.32 - Math.abs(side) < Math.min(back, front)) { const d = Math.sign(side || 1) * 1.32 - side; o.x += fz * d; o.z -= fx * d; } else { const d = back < front ? -back : front; o.x += fx * d; o.z += fz * d; } } };
}
