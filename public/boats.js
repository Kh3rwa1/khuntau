// Boats you can row (1 Jan, asked for by Dulor): three on the river, one on the lake of the farm. The stick works as on
// the bicycle and the cart: up rows, sideways steers, down backs water; HURRY is a few hard strokes. There are fish to net
// where the water boils, and crocodiles: they come low in the water, rise with their jaws open, and then snap.
// outdoors.js gets you on and off; the lamps and the fight on the bank are wild.js's.
import { sculptor } from './sculpt.js';
import { beast } from './beasts.js';
import { soundbox } from './wild.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), rnd = (a, b) => a + Math.random() * (b - a), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const LAKE = [-57, -111], HALF = 2.15;
const HOMES = [[.7, -10.9, Math.PI / 2], [-16.1, 10.5, 0], [64.6, -11.2, -Math.PI / 2], [-49.9, -111, -Math.PI / 2, 1]];   // x, z (river ones from the River village's middle), the way the bow points, on the lake?
const STONES = [[4.5, -14.6, .7], [5.6, -15.4, .4], [-19.2, -9.5, .8], [-18.2, 2.5, .5], [-12, -16.2, .6], [7.6, -16.2, 1.25], [9.5, -16.6, 1.5], [11.4, -17, 1.25]];   // what stands out of the water (routes.js): stones and the sandbar
export const CROC = { n: 3, hp: 2, swim: 3.3, cruise: .85, see: 24, tell: .85, lunge: .34, reach: 2.9, rest: 1.35, xp: 10 };

function hull(T, C) { // a plank boat, open, tarred outside, with ribs, two boards and a raised bow
  const S = sculptor(T, C.mergeGeometries), N = C.QUALITY ? 19 : 13, M = C.QUALITY ? 11 : 8, pos = [], col = [], idx = [], k = new T.Color(), tar = new T.Color(0x3d2f24), wood = new T.Color(0x8d6a45), pale = new T.Color(0xa98558), red = new T.Color(0xa2452c), rim = new T.Color(0xc39c66);
  const w = t => .6 * Math.pow(1 - Math.pow(Math.abs(t), 2.5), .62) + .025, g = t => .43 + (t > 0 ? .42 : .3) * Math.pow(Math.abs(t), 2.6), keel = t => -.09 + .5 * Math.pow(Math.abs(t), 4);
  const at = (t, a, inn) => { const W = Math.max(.008, w(t) - inn), G = g(t), K = Math.max(keel(t) + inn * 1.2, inn ? .1 : -1), s = Math.pow(Math.sin(a), .72); return [-Math.cos(a) * W * (1 - .16 * s * s), G - (G - K) * s, t * 2.35 + (Math.abs(t) > .8 ? Math.sign(t) * (1 - s) * .12 : 0)]; };
  for (const inn of [0, .045]) { const o = pos.length / 3; for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const t = i / (N - 1) * 2 - 1, a = .0001 + (Math.PI - .0002) * j / (M - 1), e = Math.sin(a), plank = .86 + .14 * Math.abs(Math.sin(j * 2.1 + i * .05)); pos.push(...at(t, a, inn)); k.copy(inn ? wood : e < .4 ? red : tar).multiplyScalar(plank * (inn ? .72 + .28 * (1 - e) : 1)); if (inn && e > .95) k.lerp(pale, .35); col.push(k.r, k.g, k.b); }
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < M - 1; j++) { const a = o + i * M + j, b = a + M; inn ? idx.push(a, b, a + 1, a + 1, b, b + 1) : idx.push(a, a + 1, b, a + 1, b + 1, b); } }
  const shell = new T.BufferGeometry(); shell.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); shell.setAttribute('color', new T.Float32BufferAttribute(col, 3)); shell.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); shell.setIndex(idx); shell.computeVertexNormals();
  const parts = [shell], box = (x, y, z, a, b, c, hex, ry = 0) => parts.push(C.kit.vc(new T.BoxGeometry(a, b, c).rotateY(ry).translate(x, y, z), hex));
  for (const s of [-1, 1]) { const r = []; for (let i = 0; i < 15; i++) { const t = i / 14 * 2 - 1; r.push([s * (w(t) - .02), g(t) + .012, t * 2.38, .038, .026]); } parts.push(S.loft(r, { seg: 6, sub: 1, color: rim })); }
  for (const t of [-.62, -.3, .02, .34, .64]) { const r = []; for (let j = 0; j < 9; j++) { const [x, y, z] = at(t, .12 + (Math.PI - .24) * j / 8, .06); r.push([x, y, z, .018, .022]); } parts.push(S.loft(r, { seg: 5, sub: 0, color: 0x6e5135 })); }
  box(0, .36, -1.3, .98, .045, .3, 0xb58d5a); box(0, .36, .62, 1.06, .045, .26, 0xb58d5a); for (const s of [-1, 1]) { box(0, .44, s * 1.98, .34, .04, .24, 0x94714a); } parts.push(C.kit.vc(new T.TorusGeometry(.15, .028, 6, 14).rotateX(Math.PI / 2).translate(.12, .15, 1.25), 0xcdb682), C.kit.vc(new T.TorusGeometry(.11, .028, 6, 12).rotateX(Math.PI / 2).translate(.13, .2, 1.24), 0xcdb682));
  return C.mergeGeometries(parts.map(p => { for (const n of Object.keys(p.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(n)) p.deleteAttribute(n); return p; }));
}

export function fleet(C, S, W, tr, collide) {
  const { THREE: T, game, input } = C, me = game.p, R = W.routes.water, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), up = V(0, 1, 0), load = soundbox(C, ['w-paddle', 'w-bigsplash', 'w-hiss', 'w-snarl']);
  const sound = (n, at, vol, far = 34) => { const v = vol * Math.max(0, 1 - Math.hypot(at.x - me.pos.x, at.z - me.pos.z) / far); if (v > .02) C.play(n, { vol: v, rate: rnd(.93, 1.07) }); };
  const boats = HOMES.map(([x, z, yaw, lake]) => ({ at: V(x, 0, lake ? z : z + R.z), yaw, lake: !!lake, v: 0, bob: Math.random() * 9, rock: 0, rockV: 0, home: [x, lake ? z : z + R.z, yaw] }));
  let ride = null, hurry = 0, tired = 0, stroke = 0, side = -1, swat = null, root, hulls, paddle, rings, fish, net, spare = null, clock = 0, told = false, wake = 0, cast = null, shake = 0;
  const near = () => { const p = me.pos; return Math.hypot(p.x - LAKE[0], p.z - LAKE[1]) < 75 || Math.abs(p.z - R.z) < 130; };
  const O = new T.Object3D();
  function build() {
    root = new T.Group(); root.name = 'boats'; C.scene.add(root); const lit = C.Mat({ vertexColors: true, roughness: .9 });
    hulls = new T.InstancedMesh(hull(T, C), lit, boats.length); hulls.name = 'hulls'; hulls.castShadow = C.QUALITY > 0; hulls.receiveShadow = true;
    const S2 = sculptor(T, C.mergeGeometries); paddle = new T.Mesh(C.mergeGeometries([S2.loft([[0, .85, 0, .018, .018], [0, 0, 0, .021, .021], [0, -.62, 0, .02, .02]], { seg: 7, sub: 1, color: 0xcaa267, up: [0, 0, 1] }), S2.loft([[0, -.52, 0, .02, .02], [0, -.66, 0, .085, .016], [0, -.9, 0, .1, .014], [0, -1.08, 0, .07, .012], [0, -1.13, 0, .01, .006]], { seg: 9, sub: 1, color: 0x9a7145, up: [0, 0, 1] }), S2.rod ? S2.ball(0, .86, 0, .045, .02, .02, 0x9a7145, 7, 5) : null].filter(Boolean).map(g => { for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(n)) g.deleteAttribute(n); return g; })), lit); paddle.visible = false; paddle.name = 'paddle';
    rings = new T.InstancedMesh(new T.RingGeometry(.925, 1, 36).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -5 }), 20); rings.frustumCulled = false; rings.name = 'wakes'; rings.userData.list = Array.from({ length: 20 }, () => ({ t: 9, x: 0, z: 0, s: 1 })); rings.visible = false; for (let i = 0; i < 20; i++) rings.setColorAt(i, new T.Color(0)); rings.renderOrder = 2;
    fish = new T.InstancedMesh(C.mergeGeometries([S2.loft([[0, 0, .17, .004, .006], [0, 0, .12, .022, .036], [0, 0, .02, .03, .052], [0, 0, -.09, .016, .028], [0, 0, -.14, .006, .012]], { seg: 7, sub: 1, color: 0xb9c6c4, tone: t => Math.sin(t) > .3 ? [0x5f7f86, .7] : 1 }), C.kit.vc(new T.ConeGeometry(.055, .09, 4).scale(.25, 1, 1).rotateX(Math.PI / 2).translate(0, 0, -.17), 0x8ba0a0)].map(g => { for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(n)) g.deleteAttribute(n); return g; })), lit, 9); fish.frustumCulled = false; fish.name = 'shoal';
    const ng = new T.ConeGeometry(1.25, .5, 18, 4, true), n = C.canvasTex(64, 64, (c, w) => { c.clearRect(0, 0, w, w); c.strokeStyle = 'rgba(240,230,205,.95)'; c.lineWidth = 3; for (let i = 0; i <= 64; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 64); c.moveTo(0, i); c.lineTo(64, i); c.stroke(); } }); n.wrapS = n.wrapT = T.RepeatWrapping; n.repeat.set(9, 3); net = new T.Mesh(ng, new T.MeshBasicMaterial({ map: n, transparent: true, side: T.DoubleSide, depthWrite: false })); net.visible = false; net.name = 'net';
    root.add(hulls, paddle, rings, fish, net); load(); spare = beast(C, 'croc'); spare.root.visible = false; root.add(spare.root); C.kit.prepare?.(root); // ready to draw before they are seen
  }
  const ring = (x, z, s = 1) => { const r = rings?.userData.list.find(r => r.t > 1.7); if (r) Object.assign(r, { t: 0, x, z, s }); };
  const splash = (at, power = 1) => { C.effects.burst('splash', V(at.x, .08, at.z), null, power); ring(at.x, at.z, 1.5 * power); };

  /* ---------- rowing ---------- */
  // everything a hull can touch: banks, planks, stones, the low bridge, the hills at both ends, the other boats. Two tries a frame.
  function fit(b) {
    let hit = 0; const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    for (let n = 0; n < 2; n++) for (const k of [1, 0, -1]) { const x = b.at.x + fx * HALF * k, z = b.at.z + fz * HALF * k, pad = k ? .22 : .62; let mx = 0, mz = 0; const shove = (u, v) => { mx += u; mz += v; };
      if (b.lake) { const d = Math.hypot(x - LAKE[0], z - LAKE[1]), m = d - (8.55 - pad); if (m > 0) shove(-(x - LAKE[0]) / d * m, -(z - LAKE[1]) / d * m); }
      else { const [d, nx, nz] = R.at(x, z), m = d - (R.half - .1 - pad); if (m > 0) shove(-nx * m, -nz * m); const rz = z - R.z;
        for (const [x0, z0, x1, z1] of R.jetties) { const cx = clamp(x, x0, x1), cz = clamp(rz, z0, z1), dx = x - cx, dz = rz - cz, l = Math.hypot(dx, dz); if (l < pad + .12) { if (l > 1e-4) shove(dx / l * (pad + .12 - l), dz / l * (pad + .12 - l)); else { const o = [[x0 - x, 0], [x1 - x, 0], [0, z0 - rz], [0, z1 - rz]].sort((p, q) => Math.hypot(...p) - Math.hypot(...q))[0]; shove(o[0] * 1.2, o[1] * 1.2); } } }
        for (const [u, v, r] of STONES) { const dx = x - u, dz = rz - v, l = Math.hypot(dx, dz) || 1, q = r * .9 + pad - l; if (q > 0) shove(dx / l * q, dz / l * q); }
        if (x > R.bridge - R.rail - 1.1) { shove(R.bridge - R.rail - 1.1 - x, 0); if (b === ride && C.sfx.gate('lowBridge', 6)) C.hint(tr('The bridge is too low for the boat'), 2400); }
        const h = C.kit.land.height(x, z); if (h > -.2) shove(x < 0 ? .25 : -.25, 0); if (x < -96) shove(-96 - x, 0);
        for (const o of boats) if (o !== b && !o.lake) for (const j of [1, 0, -1]) { const dx = x - o.at.x - Math.sin(o.yaw) * 1.5 * j, dz = z - o.at.z - Math.cos(o.yaw) * 1.5 * j, l = Math.hypot(dx, dz) || 1, q = pad + .5 - l; if (q > 0) { shove(dx / l * q * .6, dz / l * q * .6); if (b === ride) { o.at.x -= dx / l * q * .4; o.at.z -= dz / l * q * .4; } } } }
      if (mx || mz) { hit = Math.max(hit, Math.hypot(mx, mz)); const off = (mx * fz - mz * fx) * k; b.yaw += clamp(off * .34, -.05, .05); b.at.x += mx * .9; b.at.z += mz * .9; } }
    return hit;
  }
  const vel = V();
  // returns how far it turned, for the camera
  function drive(dt, free) {
    const b = ride, go = free ? -input.y : 0, st = free ? input.x : 0, yaw0 = b.yaw; hurry = Math.max(0, hurry - dt); tired = Math.max(0, tired - dt); shake = Math.max(0, shake - dt);
    const top = hurry > 0 ? 7 : 4.3, want = cast ? 0 : hurry > 0 ? top * Math.max(.8, go) : go > .06 ? go * top : go < -.25 ? go * 1.5 : 0; b.v += clamp(want - b.v, -(want < b.v ? (go < -.1 ? 3.4 : .9) : 9) * dt, (hurry > 0 ? 6.5 : 2.4) * dt);
    b.turn = (b.turn || 0) + (-st * (.72 + .5 * Math.min(1, Math.abs(b.v) / 3)) * (b.v < -.2 ? -1 : 1) - (b.turn || 0)) * (1 - Math.exp(-4 * dt)); b.yaw += b.turn * dt;
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw); vel.x += (fx * b.v - vel.x) * (1 - Math.exp(-2.8 * dt)); vel.z += (fz * b.v - vel.z) * (1 - Math.exp(-2.8 * dt)); b.at.x += vel.x * dt; b.at.z += vel.z * dt;
    const sp = Math.hypot(vel.x, vel.z), x = b.at.x, z = b.at.z, hit = fit(b); if (hit > .012) { const mx = b.at.x - x, mz = b.at.z - z, l = Math.hypot(mx, mz) || 1, into = -(vel.x * mx + vel.z * mz) / l; if (into > 0) { vel.x += mx / l * into; vel.z += mz / l * into; b.v = Math.min(b.v, Math.max(.6, vel.x * fx + vel.z * fz + .15)); if (into > 1.4 && C.sfx.gate('hull', .5)) { C.sfx.thud(.5); b.rockV += into * .5; C.buzz?.(20); } } }
    if (Math.abs(st) > .2) side = st > 0 ? 1 : -1; const pull = Math.max(Math.abs(go), Math.abs(st) * .7, hurry > 0 ? 1 : 0), s0 = Math.sin(stroke); if (pull > .08 && !cast) stroke += dt * (hurry > 0 ? 9.5 : 3.6 + 2 * pull); if (s0 <= 0 && Math.sin(stroke) > 0) { sound('w-paddle', b.at, hurry > 0 ? .62 : .4); b.rockV += side * .16; if (!C.reduceMotion) ring(b.at.x - fx * .6 + fz * side * .95, b.at.z - fz * .6 - fx * side * .95, .5); }
    if (sp > 1.2 && (wake -= dt) < 0) { wake = .36; ring(b.at.x - fx * 1.9, b.at.z - fz * 1.9, .5 + sp * .2); }
    me.pos.set(b.at.x - fx * .95, 0, b.at.z - fz * .95); me.yaw = b.yaw; me.vel.copy(vel); if (swat && (swat.t += dt) > .46) swat = null;
    if (swat && !swat.done && swat.t > .16) { swat.done = true; for (const c of crocs) if (c.on && Math.hypot(c.at.x + Math.sin(c.yaw) * .9 - me.pos.x, c.at.z + Math.cos(c.yaw) * .9 - me.pos.z) < 3.9 && ['tell', 'lunge', 'rest', 'stalk'].includes(c.state)) { wound(c); break; } }
    if (cast) { cast.t += dt; if (cast.t > 1.9) haul(); } return wrap(b.yaw - yaw0);
  }
  const quick = () => { if (!ride || cast) return true; if (tired > 0) return false; hurry = 2.6; tired = 7.5; C.track?.('boat.hurry'); return true; };
  function mount(b) { ride = b; b.v = 0; vel.set(0, 0, 0); hurry = tired = 0; cast = swat = null; stroke = 0; b.rockV += .8; for (const c of crocs) c.cool = Math.max(c.cool || 0, 3.5); sound('w-paddle', b.at, .6); C.track?.('boat.row'); S.camYaw = b.yaw + Math.PI; drive(0, false); }
  // onto the bank or the planks beside the boat; null when neither is near
  const probe = V();
  function landing() { const b = ride, fx = Math.sin(b.yaw), fz = Math.cos(b.yaw); let best = null, d0 = 9;
    for (const k of [-.95, 1.6, 0, -2.1, 2.3]) for (const s of [1, -1, 0]) for (const r of [1.25, 2.0, 2.7]) { const x = b.at.x + fx * (k + (s ? 0 : Math.sign(k || 1) * r)) + fz * s * r, z = b.at.z + fz * (k + (s ? 0 : Math.sign(k || 1) * r)) - fx * s * r; probe.set(x, 0, z); if (b.lake) { if (Math.hypot(x - LAKE[0], z - LAKE[1]) < 9) continue; } collide(probe, undefined, 0, false); if (!b.lake && !dry(probe)) continue; const d = Math.hypot(probe.x - x, probe.z - z); if (d > .5) continue; const c = d * 2 + r + Math.abs(k + .95) * .3; if (c < d0) { d0 = c; best = probe.clone(); } }
    return best; }
  const dry = q => R.at(q.x, q.z)[0] > R.half + .5 || R.jetties.some(([a, b, c, d]) => q.x > a - .1 && q.x < c + .1 && q.z - R.z > b - .1 && q.z - R.z < d + .1);
  function leave() { ride = null; cast = swat = null; if (paddle) paddle.visible = false; if (net) net.visible = false; vel.set(0, 0, 0); }

  /* ---------- netting ---------- */
  const shoals = [[-14, 14.6 * -.62], [30, -14.9], [-20.1, 26]].map(([x, z]) => ({ x, z: z + R.z, t: Math.random() * 9, rest: 0 }));
  const spot = () => { for (let i = 0; i < 60; i++) { const x = me.pos.x + rnd(-46, 46), z = R.z + rnd(-20, 58); if (x < R.bridge - 8 && x > -92 && R.at(x, z)[0] < 2.6 && Math.hypot(x - me.pos.x, z - me.pos.z) > 15 && STONES.every(([u, v, r]) => Math.hypot(x - u, z - R.z - v) > r + 2)) return [x, z]; } return [-20.1, R.z + rnd(5, 35)]; };
  const day = () => new Date().toDateString(), nets = () => C.meta.nets?.d === day() ? C.meta.nets.n || 0 : 0;
  function haul() { const n = cast.n; C.meta.nets = { d: day(), n: nets() + 1 }; cast.s.rest = 14; [cast.s.x, cast.s.z] = spot(); cast = null; net.visible = false; W.farm.credit(n); C.toast(tr('A full net!') + ' +' + n + ' ' + tr('coins'), 1800); C.sfx.flop?.(); C.track?.('boat.net'); for (const c of crocs) if (c.on && c.state === 'cruise') c.cool = Math.min(c.cool, .4); }

  /* ---------- crocodiles ---------- */
  const crocs = []; let hunting = 0, alarm = 0;
  const STAY = [[9.3, -16.5, 1.4], [-20.1, 20, 0], [40, -14.9, 1.57]];
  function wound(c) { c.hp--; C.sfx.thud(1); sound('w-snarl', c.at, .9); splash(c.at, 1.1); C.buzz?.(35); C.track?.('croc.hit'); const a = Math.atan2(c.at.x - me.pos.x, c.at.z - me.pos.z); c.push = { x: Math.sin(a) * 4, z: Math.cos(a) * 4 }; if (c.hp > 0) set(c, 'dive', rnd(4, 6)); else { set(c, 'gone', 30); const w = C.meta.wild?.d === day() ? C.meta.wild : { d: day(), n: 0, all: C.meta.wild?.all || 0 }, xp = w.n < 12 ? CROC.xp : 0; w.n++; w.all++; C.meta.wild = w; if (xp) C.addXp(xp); else C.saveMeta(); C.toast(tr('You drove off the crocodile!') + (xp ? ' +' + xp + ' XP' : ''), 2200); C.sfx.good?.(); C.track?.('croc.won'); } return true; }
  const set = (c, state, n = 0) => { c.state = state; c.t = 0; c.n = n; c.hit = false; };
  const inside = (c, pad = .7) => { const [d, nx, nz] = R.at(c.at.x, c.at.z), m = d - (R.half - pad); if (m > 0) { c.at.x -= nx * m; c.at.z -= nz * m; } if (c.at.x < -95) c.at.x = -95; for (const [u, v, r] of STONES.slice(0, 5)) { const dx = c.at.x - u, dz = c.at.z - R.z - v, l = Math.hypot(dx, dz) || 1; if (l < r + .5) { c.at.x = u + dx / l * (r + .5); c.at.z = R.z + v + dz / l * (r + .5); } } };
  const swim = (c, x, z, speed, dt, rate = 2.4) => { const d = wrap(Math.atan2(x - c.at.x, z - c.at.z) - c.yaw); c.turn = clamp(d * 2, -1.5, 1.5); c.yaw += clamp(d, -rate * dt, rate * dt); c.v += (speed * clamp(1.2 - Math.abs(d) * .6, .2, 1) - c.v) * Math.min(1, dt * 3); c.at.x += Math.sin(c.yaw) * c.v * dt; c.at.z += Math.cos(c.yaw) * c.v * dt; };
  function crocThink(c, dt, free) {
    const p = me.pos, K = CROC; c.t += dt; c.cool -= dt; c.turn = 0; let y = -.2; const want = { swim: 1, jaw: 0, rise: 0 };
    if (c.push) { const k = Math.exp(-6 * dt); c.at.x += c.push.x * dt; c.at.z += c.push.z * dt; c.push.x *= k; c.push.z *= k; if (Math.hypot(c.push.x, c.push.z) < .2) c.push = null; }
    const rowing = ride && !ride.lake, edge = R.at(p.x, p.z)[0] - R.half, foot = !ride && !S.inside && !W.rides?.current && !W.outdoors?.active && edge < 3.1 && p.x < R.bridge - 5 && !W.wild.sheltered(p.x, p.z), prey = free && !W.wild.dead && (rowing || foot);
    const tx = rowing ? ride.at.x - Math.sin(ride.yaw) * .5 : p.x, tz = rowing ? ride.at.z - Math.cos(ride.yaw) * .5 : p.z, dx = tx - c.at.x, dz = tz - c.at.z, d = Math.hypot(dx, dz); c.d = d;
    switch (c.state) {
      case 'bask': y = .1; want.swim = 0; want.jaw = .45 + .1 * Math.sin(c.t * .7); c.v = 0; if (prey && (d < 13 || rowing && c.t > 9 && d < 70) || d < 7) { set(c, 'cruise'); c.cool = .5; c.goal = null; splash(c.at, 1); sound('w-bigsplash', c.at, .6); } break;
      case 'cruise': if (!c.goal || Math.hypot(c.goal[0] - c.at.x, c.goal[1] - c.at.z) < 1.5 || c.t > 26) { c.t = 0; for (let i = 0; i < 20; i++) { const x = c.at.x + rnd(-16, 16), z = c.at.z + rnd(-16, 16); if (R.at(x, z)[0] < 3.4 && x < R.bridge - 6) { c.goal = [x, z]; break; } } } if (rowing && prey && c.cool < 0 && d > K.see - 2 && !hunting) swim(c, tx, tz, 2.3, dt, 1.4); /* they have heard the oars */ else if (c.goal) swim(c, ...c.goal, K.cruise, dt, 1.1); y = -.19 + .02 * Math.sin(c.t * 1.3); if (prey && d < K.see && c.cool < 0 && hunting < 2) { set(c, 'stalk'); if (!told) { told = true; C.hint(tr(rowing ? 'A crocodile! HIT it when it rises, or row away' : 'A crocodile! Keep away from the water'), 4200); } } break;
      case 'stalk': { // low in the water, straight for you; a boat at full speed outruns it
        const lead = rowing ? Math.min(1, d / 9) : 0; swim(c, tx + vel.x * lead, tz + vel.z * lead, K.swim * (d > 10 ? 1.15 : 1), dt, 2.6); y = -.235; if (C.sfx.gate('crocV', .5) && !C.reduceMotion) ring(c.at.x + Math.sin(c.yaw) * .8, c.at.z + Math.cos(c.yaw) * .8, .45); if (!prey || d > K.see + 9 || c.t > 20) { set(c, 'cruise'); c.cool = 4; } else if (d < (rowing ? K.reach : 4.1) && hunting <= 1 + (c.busy ? 1 : 0)) { set(c, 'tell'); sound('w-hiss', c.at, 1); splash(c.at, .8); } break; }
      case 'tell': { const k = c.t / (K.tell * (c.first ? 1 : 1.35)), a = Math.atan2(dx + vel.x * .25, dz + vel.z * .25); c.v *= Math.exp(-4 * dt); if (k < .78) c.yaw += clamp(wrap(a - c.yaw), -4.5 * dt, 4.5 * dt); want.rise = 1; want.jaw = 1; y = .02 * Math.sin(c.t * 20); if (k >= 1) { c.first = true; set(c, 'lunge'); c.from = [c.at.x, c.at.z]; c.len = rowing ? clamp(d - 1.25, .5, 2.2) : clamp(d + .4, 2, 3.9); sound('w-bigsplash', c.at, .9); splash({ x: c.at.x + Math.sin(c.yaw), z: c.at.z + Math.cos(c.yaw) }, 1.3); } break; }
      case 'lunge': { const k = clamp(c.t / K.lunge, 0, 1); c.at.x = c.from[0] + Math.sin(c.yaw) * c.len * k; c.at.z = c.from[1] + Math.cos(c.yaw) * c.len * k; want.rise = 1.25; want.jaw = k < .7 ? 1 : .1; y = .22 * Math.sin(Math.PI * k); const jx = c.at.x + Math.sin(c.yaw) * 1.15, jz = c.at.z + Math.cos(c.yaw) * 1.15;
        if (!c.hit && k > .35) { const near = rowing ? Math.min(Math.hypot(jx - p.x, jz - p.z), Math.hypot(jx - ride.at.x, jz - ride.at.z), Math.hypot(jx - ride.at.x - Math.sin(ride.yaw), jz - ride.at.z - Math.cos(ride.yaw))) : Math.hypot(jx - p.x, jz - p.z); if (near < (rowing ? 1.15 : 1.05)) { c.hit = true; if (W.wild.bite('croc', c.at, 1.2)) { if (rowing) { vel.x += Math.sin(c.yaw) * 3.4; vel.z += Math.cos(c.yaw) * 3.4; ride.rockV += 3.2; ride.turn = (ride.turn || 0) + rnd(-1.2, 1.2); cast = null; if (net) net.visible = false; } C.track?.('croc.bite'); } } }
        if (k >= 1) set(c, 'rest'); break; }
      case 'rest': c.v *= Math.exp(-3 * dt); want.jaw = .35; want.rise = .35; y = -.06; if (c.t > K.rest) set(c, 'dive', rnd(4, 7)); break;
      case 'dive': y = -.75; c.v += (1.6 - c.v) * Math.min(1, dt * 2); { const a = Math.atan2(-dx, -dz); c.yaw += clamp(wrap(a - c.yaw), -1.6 * dt, 1.6 * dt); } c.at.x += Math.sin(c.yaw) * c.v * dt; c.at.z += Math.cos(c.yaw) * c.v * dt; if (c.t > c.n) { set(c, 'cruise'); c.cool = .8; c.goal = null; } break;
      case 'gone': y = -1; c.v = 2.4; c.at.x += Math.sin(c.yaw) * c.v * dt; c.at.z += Math.cos(c.yaw) * c.v * dt; if (c.t > c.n) { c.hp = K.hp; set(c, 'cruise'); place(c); } break;
    }
    if (ride && !ride.lake && c.state !== 'dive' && c.state !== 'gone') { // beside the boat, never up through its floor
      const fx = Math.sin(ride.yaw), fz = Math.cos(ride.yaw), ux = c.at.x - ride.at.x, uz = c.at.z - ride.at.z, k = clamp(ux * fx + uz * fz, -1.8, 1.8), qx = ux - fx * k, qz = uz - fz * k, l = Math.hypot(qx, qz), m = 1.15 - l; if (m > 0) { const s = l > .01 ? 1 / l : 0; c.at.x += (s ? qx * s : fz) * m; c.at.z += (s ? qz * s : -fx) * m; } }
    if (c.state !== 'bask' && !(c.state === 'lunge' || (c.state === 'rest' && !rowing && c.t < .9))) inside(c); else if (c.state === 'rest') want.swim = .2;
    c.y += (y - c.y) * Math.min(1, dt * (c.state === 'lunge' ? 20 : c.state === 'tell' ? 9 : 2.6)); const shown = c.y > -.5; c.body.root.visible = shown; if (!shown) return; const B = c.body.root; B.position.set(c.at.x, c.y, c.at.z); B.rotation.y = c.yaw; want.v = c.v; want.turn = c.turn; c.body.pose(dt, want);
  }
  function place(c) { // somewhere along the river, not under your nose
    for (let i = 0; i < 50; i++) { const x = clamp(me.pos.x + rnd(-44, 44), -88, R.bridge - 9), z = R.z + rnd(-19, 58); if (R.at(x, z)[0] < 3 && Math.hypot(x - me.pos.x, z - me.pos.z) > 22) { c.at.set(x, 0, z); c.y = -.6; c.goal = null; return; } } }
  const risky = () => crocs.find(c => c.on && ['tell', 'lunge', 'rest'].includes(c.state) && c.d < 4.6);

  function update(dt, free, a) {
    clock += dt; alarm -= dt; const on = near() && !S.inside && S.on; if (!on) { if (root) root.visible = false; return; } if (!root) build(); root.visible = true; load();
    let n = 0; for (const b of boats) { b.rockV += (-b.rock * 15 - b.rockV * 2.6) * dt; b.rock = clamp(b.rock + b.rockV * dt, -.3, .3); if (Math.hypot(b.at.x - me.pos.x, b.at.z - me.pos.z) > 130) { if (!ride) { [b.at.x, , b.at.z] = [b.home[0], 0, b.home[1]]; b.yaw = b.home[2]; } continue; } const t = C.reduceMotion ? 0 : clock + b.bob, lift = .035 * Math.sin(t * 1.6) + (b === ride ? .015 * Math.min(4, Math.abs(b.v)) : 0); b.y = .02 + lift; b.pitch = .018 * Math.sin(t * 1.1) - (b === ride ? .012 * Math.max(0, b.v) : 0); O.position.set(b.at.x, b.y, b.at.z); O.rotation.set(b.pitch, b.yaw, b.rock + .025 * Math.sin(t * 1.35) - (b === ride ? (b.turn || 0) * .05 : 0), 'YXZ'); b.roll = O.rotation.z; O.scale.set(1, 1, 1); O.updateMatrix(); hulls.setMatrixAt(n++, O.matrix); }
    hulls.count = n; hulls.visible = n > 0; hulls.instanceMatrix.needsUpdate = true; if (n) hulls.computeBoundingSphere();
    const list = rings.userData.list; let live = 0; const tint = new T.Color(); list.forEach((r, i) => { if (r.t < 1.7) { r.t += dt; live++; const s = r.s * (.35 + 1.15 * r.t); O.position.set(r.x, .062, r.z); O.rotation.set(0, 0, 0); O.scale.set(s, 1, s); O.updateMatrix(); rings.setMatrixAt(i, O.matrix); rings.setColorAt(i, tint.setScalar(.2 * Math.max(0, 1 - r.t / 1.7))); } else { O.scale.set(0, 0, 0); O.updateMatrix(); rings.setMatrixAt(i, O.matrix); } }); rings.visible = live > 0; if (live) rings.instanceMatrix.needsUpdate = rings.instanceColor.needsUpdate = true;
    // fish jump where the net is worth throwing
    const river = Math.abs(me.pos.z - R.z) < 90; fish.visible = river; if (river) { shoals.forEach((s, j) => { s.t += dt; s.rest -= dt; for (let i = 0; i < 3; i++) { const q = (s.t * .55 + i * .37) % 1.6, k = q / .62, a = i * 2.3 + Math.floor((s.t * .55 + i * .37) / 1.6) * 1.7, r = .55; if (k < 1 && s.rest < 0) { O.position.set(s.x + Math.sin(a) * (k - .5) * r * 2, .02 + .62 * Math.sin(Math.PI * k), s.z + Math.cos(a) * (k - .5) * r * 2); O.rotation.set((k - .5) * 2.3, a, 0, 'YXZ'); O.scale.setScalar(1.35); if (k > .9 && C.sfx.gate('shoal' + j + i, .7)) ring(s.x + Math.sin(a) * .5, s.z + Math.cos(a) * .5, .4); } else { O.scale.set(0, 0, 0); } O.updateMatrix(); fish.setMatrixAt(j * 3 + i, O.matrix); } }); fish.instanceMatrix.needsUpdate = true; }
    if (cast) { const k = clamp(cast.t / .55, 0, 1), s = cast.s; net.visible = true; net.position.set(me.pos.x + (s.x - me.pos.x) * k, .12 + 1.9 * Math.sin(Math.PI * k) * (1 - k * .3) + (k < 1 ? .5 * (1 - k) : 0), me.pos.z + (s.z - me.pos.z) * k); const w = k < 1 ? .25 + .75 * k : 1 - .55 * clamp((cast.t - 1.1) / .8, 0, 1); net.scale.set(w, k < 1 ? 1 : .4, w); if (k >= 1 && !cast.wet) { cast.wet = true; splash(s, 1.2); sound('w-bigsplash', s, .5); } }
    if (ride && a) { const b = ride, fx = Math.sin(b.yaw), fz = Math.cos(b.yaw); const down = W.wild?.dead, k = down ? .2 : 1.3; a.wrap.position.set(b.at.x - fx * k, b.y - (down ? -.13 : .44), b.at.z - fz * k); a.wrap.rotation.set(b.pitch, b.yaw, b.roll || 0); }
    else if (!told && !ride && boats.some(b => Math.hypot(b.at.x - me.pos.x, b.at.z - me.pos.z) < 9) && free && C.sfx.gate('boatHint', 240)) C.hint(tr('A boat! Walk up to it and row'), 3000);
    if (!W.wild?.on) return; if (river && !crocs.length) { const q = C.QUALITY === 0 ? 2 : CROC.n; for (let i = 0; i < q; i++) crocs.push({ wait: i }); }
    if (hunting) alarm = 10;
    hunting = crocs.filter(c => c.on && ['stalk', 'tell', 'lunge', 'rest'].includes(c.state)).length;
    for (const c of crocs) { if (!c.on) { if (river && (c.wait -= dt * 3) < 0) { const [x, z, yaw] = STAY[crocs.indexOf(c)]; Object.assign(c, { on: true, body: spare || beast(C, 'croc'), at: V(x, 0, z + R.z), yaw, y: 0, v: 0, hp: CROC.hp, cool: 1, state: crocs.indexOf(c) ? 'cruise' : 'bask', t: 0 }); spare = null; root.add(c.body.root); } continue; }
      if (!river) { c.body.root.visible = false; continue; } if (Math.hypot(c.at.x - me.pos.x, c.at.z - me.pos.z) > 72 && c.state !== 'gone') { if (ride || Math.abs(R.at(me.pos.x, me.pos.z)[0]) < 14) { set(c, 'cruise'); place(c); } else c.body.root.visible = false; } crocThink(c, dt, free); }
  }
  function pose(a, bend, reach) { // sitting on the stern board; the paddle goes in on the side you turn away from
    const b = ride; if (!b || W.wild?.dead) return false; const s = -side * 1, k = Math.sin(stroke), go = Math.cos(stroke), busy = Math.abs(b.v) > .1 || Math.abs(input.y) + Math.abs(input.x) > .1; bend(a, 'Abdomen', .12 + .1 * go * (busy ? 1 : 0), .1 * s * (busy ? go : 0)); bend(a, 'Torso', .1, -.2 * s * (busy ? go : .2)); bend(a, 'Neck', -.12, 0);
    for (const [n, q] of [['L', 1], ['R', -1]]) { bend(a, 'UpperLeg' + n, -1.4, 0, q * .16); bend(a, 'LowerLeg' + n, 1.05); bend(a, 'Foot' + n, .1); }
    if (paddle) { if (paddle.parent !== a.wrap) a.wrap.add(paddle); paddle.visible = !cast; }
    const top = V(), low = V(); if (swat) { const t = swat.t, q = t < .13 ? t / .13 : t < .24 ? 1 - (t - .13) / .11 : 0, e = V(swat.x, 0, swat.z); top.set(e.x * .12, 1.3 + .25 * q, .22 + e.z * .1); low.set(e.x * (1.35 - .9 * q), .62 + 1.5 * q, e.z * (1.35 - 1.3 * q) + .1); }
    else if (busy) { top.set(s * .1, 1.5 - .05 * k, .36 + .2 * go); low.set(s * .74, k > 0 ? .3 : .62 + .1 * -k, .42 + .62 * go); } else { top.set(-.34, 1.0, .42); low.set(.5, .9, .5); }
    const dir = low.clone().sub(top).normalize(), mid = top.clone().addScaledVector(dir, .8); if (!cast) { paddle.position.copy(mid); paddle.quaternion.setFromUnitVectors(up, dir.clone().negate()); const A = s > 0 || swat ? ['R', 'L'] : ['L', 'R'], h1 = top, h2 = top.clone().addScaledVector(dir, .52); reach(a, A[0], h1.x, h1.y, h1.z); reach(a, A[1], h2.x, h2.y, h2.z); } else { const t = clamp(cast.t / .3, 0, 1); for (const [n, q] of [['L', 1], ['R', -1]]) reach(a, n, q * .2 * (1.6 - t), 1.15 + .35 * Math.sin(Math.PI * t), .25 + .3 * t); }
    a.fitSari?.(true); return true;
  }
  const P = (label, text, go, pos) => ({ label, text, go, pos });
  function action(on, off) {
    const p = me.pos; if (ride) { if (W.wild?.dead) return null; const c = risky(); if (c && !cast) return P('HIT', 'Hit it with the paddle', () => { if (swat) return; const a = wrap(Math.atan2(c.at.x + Math.sin(c.yaw) * .8 - p.x, c.at.z + Math.cos(c.yaw) * .8 - p.z) - ride.yaw); swat = { t: 0, x: Math.sin(a), z: Math.cos(a), done: false }; C.sfx.whoosh?.(); }); if (cast) return null;
      if (!ride.lake) { const s = shoals.find(s => s.rest < 0 && Math.hypot(s.x - ride.at.x, s.z - ride.at.z) < 3.1); if (s && nets() < 12) return P('NET', 'Throw the net', () => { cast = { s, t: 0, n: 2 + (Math.random() * 3 | 0) }; C.sfx.whoosh?.(); }); }
      const q = landing(); return q ? P('EXIT', 'Step out of the boat', () => { const yaw = Math.atan2(q.x - p.x, q.z - p.z); leave(); p.copy(q); me.yaw = yaw; off(); }) : null; }
    let best = null, d0 = 2.75; for (const b of boats) for (const k of [-1.4, 0, 1.4]) { const d = Math.hypot(b.at.x + Math.sin(b.yaw) * k - p.x, b.at.z + Math.cos(b.yaw) * k - p.z); if (d < d0) { d0 = d; best = b; } }
    return best ? P('ROW', 'Take the boat', () => { mount(best); on(); }, best.at) : null;
  }
  return { action, drive, update, pose, leave, hurry: quick, boats, crocs, get ride() { return ride; }, get tired() { return tired; }, get speed() { return ride ? Math.hypot(vel.x, vel.z) : 0; },
    // for the fight on the bank: wild.js asks who is near, and tells when the staff comes down
    hunted: () => alarm > 0,   // no lamp comes back while one is after you, nor in the ten seconds after
    threat() { return !ride && crocs.find(c => c.on && ['tell', 'lunge', 'rest'].includes(c.state) && c.d < 6.5); },
    struck(reach, f) { if (ride) return false; for (const c of crocs) { if (!c.on || !['tell', 'lunge', 'rest'].includes(c.state)) continue; const x = c.at.x + Math.sin(c.yaw) * .9 - me.pos.x, z = c.at.z + Math.cos(c.yaw) * .9 - me.pos.z, d = Math.hypot(x, z); if (d < reach + .4 && (x * f.x + z * f.z) / (d || 1) > .1) return wound(c); } return false; },
    stop() { alarm = 0; leave(); if (root) root.visible = false; for (const c of crocs) if (c.on) { c.state = 'cruise'; c.cool = 3; } }, debug: { shoals, set, place, fit, landing, vel, get cast() { return cast; } } };
}
