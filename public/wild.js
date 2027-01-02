// The hungry animals of the hills (1 Jan, asked for by Dulor): a leopard, a sloth bear and a pack of wolves live at the
// foot of the hills all round the valley. They prowl in sight, hunt whoever comes near, and can kill. Three lamps are
// your life out here: HIT with the bamboo staff, ROLL aside when one jumps. You drive them off, you never kill them.
// The crocodiles of the river (boats.js) bite through the same lamps. Bodies: beasts.js.
import { beast } from './beasts.js';
const ON = !/[?&]debug\b/.test((globalThis.location?.search || '')) || /[?&]wild\b/.test((globalThis.location?.search || ''));   // plain ?debug plays the old way, for the older tests
export const TUNE = {
  edge: 32,            // metres from the slope: closer than this and they come for you
  seen: 62,            // and from this far off you can see them prowl
  first: [2.5, 5], gap: [7, 13],       // seconds before the first hunt, and between one and the next
  heal: 9,             // seconds without danger for a lamp to come back
  roll: { t: .46, v: 7.4 }, hit: { t: .44, reach: 2.5, step: 2.3 },
  kinds: {
    leopard: { hp: 2, n: 1, walk: 1.5, run: 7.3, hold: 5.6, tell: .7, leap: .44, reach: 7.4, wide: .9, rest: 1.05, bite: 1, xp: 8 },
    bear:    { hp: 3, n: 1, walk: 1.2, run: 4.9, hold: 2.9, tell: .86, leap: .34, reach: 3.7, wide: 1.35, rest: 1.1, bite: 1, xp: 10 },
    wolf:    { hp: 1, n: 3, walk: 1.5, run: 6.3, hold: 4.6, tell: .6, leap: .38, reach: 5.6, wide: .8, rest: .85, bite: 1, xp: 8 },
  } };
const NAMES = { leopard: 'The leopard', bear: 'The bear', wolf: 'The wolves', croc: 'The crocodile' };
const CALL = { leopard: 'w-roar', bear: 'w-bear', wolf: 'w-howl' }, LOW = { leopard: 'w-growl', bear: 'w-bear', wolf: 'w-snarl' }, SNAP = { leopard: 'w-snarlcat', bear: 'w-bear', wolf: 'w-snarl' };
const LAMP = '<svg viewBox="0 0 24 24"><path d="M12 3c2 3 3 5 0 8-3-3-2-5 0-8z" fill="#ffb347"/><path d="M3 14h18c-1 4-5 6-9 6s-8-2-9-6z" fill="#b5462a"/></svg>';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), rnd = (a, b) => a + Math.random() * (b - a), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// recordings that are fetched the first time somebody goes where they are heard
export function soundbox(C, names) {
  let asked = false;
  return () => { if (asked || !C.audio.ctx) return; asked = true;
    for (const n of names) if (!C.audio.buf[n]) fetch('/audio/' + n + '.mp3').then(r => r.arrayBuffer()).then(b => C.audio.ctx.decodeAudioData(b)).then(d => { C.audio.buf[n] = d; }, () => {}); };
}

export function wildlife(C, S, W, tr, { fade, snapCam, shot = () => false }) {
  const { THREE: T, game, $ } = C, me = game.p, land = C.kit.land, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const load = soundbox(C, ['w-roar', 'w-snarlcat', 'w-growl', 'w-bear', 'w-snarl', 'w-howl', 'w-yelp']);
  const call = (name, at, vol = 1, far = 60, rate = 1) => { const d = Math.hypot(at.x - me.pos.x, at.z - me.pos.z), v = vol * Math.max(0, 1 - d / far); if (v > .02) C.play(name, { vol: v, rate: rate * rnd(.94, 1.06) }); };

  /* ---------- lamps, warnings ---------- */
  document.head.append(Object.assign(document.createElement('style'), { textContent: `
#wildHud { position: fixed; z-index: 5; left: 50%; top: calc(10px + env(safe-area-inset-top, 0px)); transform: translateX(-50%); display: flex; align-items: center; gap: 4px; padding: 5px 11px; border-radius: 999px; background: var(--glass, #fff6e2); box-shadow: 0 3px 0 rgba(90,50,20,.22); pointer-events: none; }
#wildHud[hidden] { display: none; } #wildHud svg { width: 22px; height: 22px; transition: opacity .25s; } #wildHud svg.out { opacity: .26; filter: grayscale(1); }
#wildHud.bit { animation: wildbit .4s ease-out; } #wildHud.last svg:not(.out) { animation: wildlast .9s ease-in-out infinite; }
@keyframes wildbit { 0% { transform: translateX(-50%) scale(1.45); } 100% { transform: translateX(-50%); } } @keyframes wildlast { 50% { transform: scale(1.22); } }
#wildWarn { position: fixed; z-index: 5; left: 0; top: 0; width: 46px; height: 46px; margin: -23px 0 0 -23px; pointer-events: none; } #wildWarn[hidden] { display: none; }
html.glare #hint { opacity: 0 !important; }
#wildBite { position: fixed; inset: 0; z-index: 4; pointer-events: none; opacity: 0; box-shadow: inset 0 0 90px 26px rgba(214,52,20,.8); transition: opacity .5s; } #wildBite.on { opacity: 1; transition: none; }
#actBtn.fight { background: #c8401d; color: #fff; }
html.reins #hint, body:has(#wildHud:not([hidden])) #hint { top: calc(56px + env(safe-area-inset-top, 0px)); bottom: auto; border-radius: 14px; max-width: min(460px, calc(100vw - 270px)); } body:has(#wildHud:not([hidden])):has(#toast.show) #hint { opacity: 0; }
@media (orientation: portrait) { html.reins #hint, body:has(#wildHud:not([hidden])) #hint { top: calc(150px + env(safe-area-inset-top, 0px)); max-width: min(88vw, 460px); } }
@media (max-width: 760px) and (orientation: portrait) { #wildHud { top: calc(106px + env(safe-area-inset-top, 0px)); } }
@media (prefers-reduced-motion: reduce) { #wildHud, #wildHud svg, #wildBite { animation: none !important; transition: none !important; } }` }));
  const el = (id, html = '') => { const d = document.createElement('div'); d.id = id; d.hidden = true; d.innerHTML = html; document.body.append(d); return d; };
  const hud = el('wildHud', LAMP.repeat(3)), warn = el('wildWarn', '<svg viewBox="0 0 46 46"><path d="M23 3l12 15H11z" fill="#e2502b" stroke="#fff6e2" stroke-width="2.5" stroke-linejoin="round"/><circle cx="23" cy="29" r="12" fill="#e2502b" stroke="#fff6e2" stroke-width="2.5"/><path d="M23 22v8M23 34.2v.2" stroke="#fff6e2" stroke-width="3.4" stroke-linecap="round"/></svg>'), red = el('wildBite'); red.hidden = false; hud.setAttribute('role', 'status');
  let lamps = 3, calm = 99, dead = null, act = null, cool = 0, safeFor = 0, fighting = false, told = false, lastBite = -9, clock = 0;
  const show = () => { hud.hidden = !S.on || S.inside || (lamps === 3 && calm > 4) || !!dead; [...hud.children].forEach((s, i) => s.classList.toggle('out', i >= lamps)); hud.classList.toggle('last', lamps === 1); hud.setAttribute('aria-label', tr('Lives') + ' ' + lamps); };

  /* ---------- the staff, the strike and the roll ---------- */
  // Held in both hands. A stance: the middle of the staff, which way it points, where along it the hands lie (his left is +x)
  const HOLD = { guard: [[-.04, 1.13, .36], [.62, .7, .34], -.24, .2], up: [[-.3, 1.62, -.06], [-.12, .62, -.78], -.52, -.2], down: [[.02, .98, .74], [.3, -.16, .94], -.56, -.22] };
  let staff, hold = [...HOLD.guard.slice(0, 2).map(a => a.slice()), ...HOLD.guard.slice(2)]; const sd = V(), up = V(0, 1, 0);
  function arm(on) {
    const a = C.player(); if (!staff) { if (!on) return; const g = C.mergeGeometries([C.kit.vc(new T.CylinderGeometry(.017, .022, 1.7, 8), 0xe0b862), ...[-.66, -.34, 0, .32, .64].map(y => C.kit.vc(new T.CylinderGeometry(.0245, .0245, .02, 8).translate(0, y, 0), 0x8f6a2e))]); staff = new T.Mesh(g, C.Mat({ vertexColors: true })); staff.castShadow = C.QUALITY > 0; staff.name = 'staff'; }
    if (staff.parent !== a.wrap) a.wrap.add(staff); staff.visible = on;
  }
  // the stance eases from one to the next; the strike goes up, comes down hard and returns
  function pose(a, bend, reach, dt = .016) {
    if (!staff?.visible) return false;
    if (dead || (act && act.k !== 'hit')) { const F = a.root.getObjectByName('FistR'); if (F) { a.wrap.updateWorldMatrix(true, true); a.wrap.worldToLocal(F.getWorldPosition(staff.position)); staff.quaternion.setFromUnitVectors(up, sd.set(.55, .12, .82).normalize()); } return false; } // rolling or knocked over: it stays in the right hand
    const hit = act?.k === 'hit', t = hit ? act.t : 0, to = !hit || t > .34 ? HOLD.guard : t < .11 ? HOLD.up : HOLD.down, k = 1 - Math.exp(-(!hit ? 12 : t < .11 ? 30 : t < .34 ? 34 : 11) * Math.min(.05, dt || .016));
    for (const n of [0, 1]) for (let i = 0; i < 3; i++) hold[n][i] += (to[n][i] - hold[n][i]) * k; for (const n of [2, 3]) hold[n] += (to[n] - hold[n]) * k;
    sd.set(...hold[1]).normalize(); const [c, , r, l] = hold; staff.position.set(...c); staff.quaternion.setFromUnitVectors(up, sd);
    const swing = clamp((hold[0][2] - .36) / .38, -1, 1); bend(a, 'Torso', .12 + .3 * Math.max(0, swing) - .1 * Math.max(0, -swing), -.34 * swing); if (hit) { bend(a, 'UpperLegL', -.55 * Math.max(0, swing)); bend(a, 'LowerLegL', .5 * Math.max(0, swing)); bend(a, 'UpperLegR', .3 * Math.max(0, swing)); }
    reach(a, 'R', c[0] + sd.x * r, c[1] + sd.y * r, c[2] + sd.z * r); reach(a, 'L', c[0] + sd.x * l, c[1] + sd.y * l, c[2] + sd.z * l); return true;
  }
  const riding = () => W.rides?.current || (W.outdoors?.active && W.outdoors.mode) || W.team?.passenger;
  function strike() {
    if (act || cool > 0 || dead) return; const a = C.player(); arm(true);
    let best, d0 = 5.2; for (const b of pack) if (b.on && b.state !== 'flee') { const d = Math.hypot(b.at.x - me.pos.x, b.at.z - me.pos.z); if (d < d0) { d0 = d; best = b; } }
    const c = foe(); if (c && c.d < d0) { best = c; d0 = Math.min(c.d, 2); }
    if (best) me.yaw = Math.atan2(best.at.x - me.pos.x, best.at.z - me.pos.z);
    act = { k: 'hit', t: 0, step: best ? clamp(d0 - 1.35, 0, TUNE.hit.step) : .5, done: false }; if (a.curName !== 'Idle') a.play('Idle', { fade: .08 }); C.sfx.whoosh?.();
  }
  function roll(mv, mag) {
    if (act || dead || cool > .18) return false; let x, z;
    if (mag > .25) { const l = Math.hypot(mv.x, mv.z) || 1; x = mv.x / l; z = mv.z / l; }
    else { const b = pack.find(b => b.on && (b.state === 'tell' || b.state === 'leap')) || foe() || pack.find(b => b.on); // across its line, on the side with open ground
      if (b) { const dx = me.pos.x - b.at.x, dz = me.pos.z - b.at.z, l = Math.hypot(dx, dz) || 1; x = -dz / l; z = dx / l; if (land.height(me.pos.x + x * 3.4, me.pos.z + z * 3.4) > land.height(me.pos.x - x * 3.4, me.pos.z - z * 3.4)) { x = -x; z = -z; } } else { x = Math.sin(me.yaw); z = Math.cos(me.yaw); } }
    act = { k: 'roll', t: 0, x, z }; me.yaw = Math.atan2(x, z); C.player().play('Roll', { once: true, fade: .05, ts: 1.9 }); C.sfx.roll?.(); C.track?.('wild.roll'); return true;
  }
  function drive(dt) { // moves you while you strike, roll, lie knocked over or are dead; story.js keeps you out of things afterwards
    const a = act; me.vel.set(0, 0, 0); if (dead) return; if (!a) return; a.t += dt;
    if (a.k === 'hit') { const k = clamp(a.t / .2, 0, 1); if (a.t < .2) { const v = a.step / .2 * (1.5 - k); me.pos.x += Math.sin(me.yaw) * v * dt; me.pos.z += Math.cos(me.yaw) * v * dt; }
      if (!a.done && a.t > .15) { a.done = true; land_hit(); } if (a.t > TUNE.hit.t) { act = null; cool = .08; } }
    else if (a.k === 'roll') { const v = TUNE.roll.v * (1 - .55 * clamp(a.t / TUNE.roll.t, 0, 1)) * 1.3; me.pos.x += a.x * v * dt; me.pos.z += a.z * v * dt; if (a.t > TUNE.roll.t) { act = null; cool = .22; C.player().play('Idle', { fade: .12 }); } }
    else if (a.k === 'down') { const v = Math.max(0, 5 * (1 - a.t / .42)); me.pos.x += a.x * v * dt; me.pos.z += a.z * v * dt; if (a.t > .72) { act = null; cool = 0; C.player().play('Idle', { fade: .15 }); } }
  }
  const foe = () => W.outdoors?.boats?.threat(); // a crocodile at the water's edge (boats.js) counts as one of them
  function land_hit() {
    let any = false; const f = V(Math.sin(me.yaw), 0, Math.cos(me.yaw));
    for (const b of pack) { if (!b.on || b.state === 'flee') continue; const dx = b.at.x - me.pos.x, dz = b.at.z - me.pos.z, d = Math.hypot(dx, dz); if (d > TUNE.hit.reach || (dx * f.x + dz * f.z) / (d || 1) < .1) continue; any = true; wound(b, f); }
    any = W.outdoors?.boats?.struck(TUNE.hit.reach, f) || any;
    if (any) { C.buzz?.(35); game.slow = 0; }
  }
  function wound(b, f) {
    b.hp--; C.sfx.thud?.(1); C.effects.burst('hit', V(b.at.x, b.at.y + .62, b.at.z), f, 1); call(b.kind === 'wolf' ? 'w-yelp' : SNAP[b.kind], b.at, .9); C.track?.('wild.hit');
    b.push = { x: f.x * 5.5, z: f.z * 5.5 }; go(b, b.hp > 0 ? 'hurt' : 'flee');
    if (b.hp <= 0 && pack.filter(o => o.on && o.state !== 'flee').length <= (b.kind === 'wolf' ? 1 : 0)) { for (const o of pack) if (o.on) go(o, 'flee'); won(b.kind); }
  }
  function won(kind) {
    hunt.on = false; hunt.next = rnd(...TUNE.gap); const day = today(), w = C.meta.wild && C.meta.wild.d === day ? C.meta.wild : { d: day, n: 0, all: C.meta.wild?.all || 0 }; w.n++; w.all++; C.meta.wild = w;
    const xp = w.n <= 12 ? TUNE.kinds[kind].xp : 0; if (xp) C.addXp(xp); else C.saveMeta();
    C.toast(tr(kind === 'wolf' ? 'You drove off the wolves!' : kind === 'bear' ? 'You drove off the bear!' : 'You drove off the leopard!') + (xp ? ' +' + xp + ' XP' : ''), 2200); C.sfx.good?.(); C.buzz?.([25, 40, 60]); C.track?.('wild.won');
  }
  // anything that bites comes through here: who, where from. True when it cost a lamp.
  function bite(kind, from, power = 1) {
    if (dead || clock - lastBite < 1.1 || S.inside || S.dlg) return false; if (act?.k === 'roll') return false;
    lastBite = clock; lamps = Math.max(0, lamps - 1); calm = 0; C.track?.('wild.bite'); C.buzz?.([60, 30, 90]); C.sfx.hit ? C.sfx.hit() : C.sfx.thud?.(1); red.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => red.classList.remove('on'))); hud.classList.remove('bit'); void hud.offsetWidth; hud.classList.add('bit'); if (!C.reduceMotion) game.shake = .4;
    const dx = me.pos.x - from.x, dz = me.pos.z - from.z, l = Math.hypot(dx, dz) || 1, on = riding();
    if (!on) { act = { k: 'down', t: 0, x: dx / l * power, z: dz / l * power }; C.player().play('RecieveHit', { once: true, fade: .05, ts: 1.15 }); }
    if (!lamps) die(kind); show(); return true;
  }
  function die(kind) {
    dead = { t: 0, kind, woke: false }; act = null; hunt.on = false; arm(false); C.track?.('wild.dead');
    if (W.rides?.current) W.rides.stop(); if (W.outdoors?.mode === 'cart') W.outdoors.leave(); const boat = W.outdoors?.active; C.player().play('Death', { once: true, fade: .08, ts: 1.1 }); S.lock = 9; label(false);
    const line = { leopard: 'The leopard got you!', bear: 'The bear got you!', wolf: 'The wolves got you!', croc: 'The crocodile got you!' }[kind];
    C.toast(tr(line), 2600); call(CALL[kind] || 'w-hiss', me.pos, .9);
    dead.boat = boat;
  }
  function wake(boat) { // carried home to the nearest village, whole again, a few coins lighter
    if (!S.on) { dead = null; lamps = 3; return; } if (boat) W.outdoors?.leave?.();
    for (const b of pack) put(b, false); const id = W.routes.carry(), coins = W.farm.balance() || 0, lost = coins > 11 ? Math.min(5, coins >> 2) : 0; if (lost) W.farm.spend(lost);
    dead = null; lamps = 3; calm = 99; hunt.on = false; hunt.next = rnd(8, 12); S.lock = .5; C.player().play('Idle', { fade: 0 }); snapCam();
    C.hint(tr('Villagers found you and carried you home') + (lost > 0 ? ' · −' + lost + ' ' + tr('coins') : ''), 4200); show(); return id;
  }

  /* ---------- the animals ---------- */
  const pack = [], hunt = { on: false, kind: '', next: rnd(...TUNE.first), last: '', token: 0 }; let root, line, scan = 0, slope = 99, toSlope = { x: 0, z: -1 }, party = '', ready = false;
  function build() { root = new T.Group(); root.name = 'wild animals'; root.userData.everywhere = 1; C.scene.add(root);
    // the red line on the ground: where it will jump
    const g = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, .5), m = new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 u; uniform float k; void main(){ float x = abs(u.x - .5) * 2., z = 1. - u.y; float a = smoothstep(1., .72, x) * smoothstep(0., .1, z) * smoothstep(1., .86, z); float e = smoothstep(.62, .8, x); float s = .55 + .45 * step(fract(z * 7. - k * 3.), .55); gl_FragColor = vec4(mix(vec3(.95,.27,.1), vec3(1.,.85,.6), e * .6), a * (.3 + .45 * k) * max(s, e)); }' });
    line = new T.Mesh(g, m); line.name = 'jump line'; line.visible = false; line.renderOrder = 3; root.add(line); }
  const kindsMade = new Map();
  function cast(kind) { // the animals of one kind: built on first need, one body a step
    let L = kindsMade.get(kind); if (!L) kindsMade.set(kind, L = []); const n = kind === 'wolf' && C.QUALITY === 0 ? 2 : TUNE.kinds[kind].n;
    if (L.length < n) { const body = beast(C, kind), b = { kind, body, at: V(), yaw: 0, v: 0, on: false, state: 'off', t: 0, hp: 1, i: L.length, push: null, K: TUNE.kinds[kind], a: 0 }; const big = body.K.big || 1; C.kit.softShadow(body.root, (kind === 'bear' ? 1.1 : .75) * big, (kind === 'bear' ? 1.9 : 1.7) * big); body.root.visible = false; root.add(body.root); if (!L.length) { L.by = clock + 2; C.kit.prepare?.(body.root).then(() => { L.by = 0; }); } L.push(b); return null; }
    return clock < L.by ? null : L; // not before its skin is ready to draw, or the phone stops for a moment as it steps out
  }
  // the more of them you have driven off today, the hungrier the next ones are
  const today = () => new Date().toDateString(), fierce = () => Math.min(1, (C.meta.wild?.d === today() ? C.meta.wild.n || 0 : 0) / 6);
  function put(b, on, x, z) { b.on = on; b.body.root.visible = on; if (on) { b.at.set(x, Math.max(0, land.height(x, z)), z); b.v = 0; b.push = null; b.held = null; b.hard = fierce(); b.hp = b.K.hp + (b.hard >= .5 && b.kind !== 'wolf' ? 1 : 0); b.yaw = rnd(-3, 3); b.home = { x, z }; go(b, 'prowl'); } else b.state = 'off'; }
  function go(b, state) { b.state = state; b.t = 0; b.hit = false; b.was = b.by = null; if (state === 'prowl') b.goal = null; if (state === 'flee') { b.goal = null; if (b.kind !== 'bear') call('w-yelp', b.at, b.kind === 'wolf' ? .8 : 0); } }
  const homeR = 57; // nobody hunts in the home village, its fields' edge, the lakeside farm or the other villages
  const sheltered = (x, z, m = 0) => Math.hypot(x, z) < homeR + m || (x > -72 - m && x < -26 + m && z > -134 - m && z < -88 + m) || [[3, 19, 17], [4, 21, 21]].some(([id, a, r]) => Math.abs(x) < a + m && Math.abs(z - W.routes.centre(id) + 1) < r + m);
  function look() { // how far is the nearest slope, and which way
    slope = 99; const p = me.pos; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); for (let r = 4; r < TUNE.seen; r += r < 28 ? 5 : 10) if (r < slope && land.height(p.x + x * r, p.z + z * r) > .25) { slope = r; toSlope = { x, z }; break; } } }
  // a way to you from there: no river in between, no spur of the hill
  const open = (x, z) => { const p = me.pos, d = Math.hypot(x - p.x, z - p.z), n = Math.ceil(d / 1.5); for (let i = 1; i < n; i++) { const k = i / n, u = p.x + (x - p.x) * k, v = p.z + (z - p.z) * k; if (W.routes.inRiver(u, v, .5) || land.height(u, v) > 8.5) return false; } return true; };
  // a place for them to come out: on the lower slope, out of reach, among the trees
  function lair(near, far) { const p = me.pos, a0 = Math.atan2(toSlope.x, toSlope.z); for (let n = 0; n < 40; n++) { const a = a0 + rnd(-1.15, 1.15), r = rnd(near, far), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, h = land.height(x, z); if (h > .1 && h < 5.5 && !sheltered(x, z, 4) && open(x, z)) return { x, z }; }
    for (let n = 0; n < 20; n++) { const a = a0 + rnd(-1.6, 1.6), r = rnd(near, far), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, h = land.height(x, z); if (h < 7 && !sheltered(x, z, 6) && !W.routes.inRiver(x, z, 3) && open(x, z)) return { x, z }; } return null; }
  function gather(kind, near, far) { const L = cast(kind); if (!L) return false; const at = lair(near, far); if (!at) return false; for (const b of pack) put(b, false); pack.length = 0; pack.push(...L); L.forEach((b, i) => put(b, true, at.x + (i ? rnd(-3, 3) : 0), at.z + (i ? rnd(-3, 3) : 0))); party = kind; return true; }
  const pickKind = () => { const o = ['leopard', 'wolf', 'bear'].filter(k => k !== hunt.last); return o[Math.random() * o.length | 0]; };

  const q = V(), push = (b, x, z, r) => { const dx = b.at.x - x, dz = b.at.z - z, d = Math.hypot(dx, dz); if (d < r) { b.at.x = x + (d ? dx / d : 1) * r; b.at.z = z + (d ? dz / d : 0) * r; } };
  // out of a village, the home fields and the farm by the shortest way: they go round these places, never through
  const SAFE = [[-49, -111, 23, 23], ...[[3, 19, 17], [4, 21, 21]].map(([id, a, r]) => [0, W.routes.centre(id) - 1, a, r])];
  function keepOut(at) { const d = Math.hypot(at.x, at.z); if (d < homeR) { at.x *= homeR / (d || 1); at.z *= homeR / (d || 1); return; }
    for (const [x, z, a, r] of SAFE) { const dx = at.x - x, dz = at.z - z, ex = a - Math.abs(dx), ez = r - Math.abs(dz); if (ex > 0 && ez > 0) { if (ex < ez) at.x = x + Math.sign(dx || 1) * a; else at.z = z + Math.sign(dz || 1) * r; } } }
  // Is it getting anywhere? A trunk or two rocks side by side can hold it for ever, and you are hunted by nobody (2 Jan: 2 hunts in 100).
  // Then it goes off to one side for a moment, to the other the next time, wider and longer as long as it is the same place that holds it.
  function round(b, dt, speed) { // the angle to add to its way
    if (b.by) { if ((b.by.t -= dt) > 0) return b.by.a; b.by = null; b.was = null; }
    const w = b.was ||= { x: b.at.x, z: b.at.z, t: 0 }; if ((w.t += dt) < .8) return 0;
    const went = Math.hypot(b.at.x - w.x, b.at.z - w.z); b.was = null; if (went > speed * .8 * .22) return 0;
    const h = b.held = b.held && Math.hypot(b.held.x - b.at.x, b.held.z - b.at.z) < 7 ? b.held : { x: b.at.x, z: b.at.z, n: 0, s: Math.random() < .5 ? 1 : -1 }; h.n++; h.at = clock; h.s = -h.s; b.by = { a: h.s * Math.min(2.5, .6 + .35 * h.n), t: Math.min(2.6, .45 + .3 * h.n) }; return b.by.a; }
  function settle(b) { // trunks, rocks, water, villages and one another are in the way for them too
    W.routes.open.around(b.at.x, b.at.z, o => push(b, o.x, o.z, o.r + .36)); W.routes.ashore(b.at, 1); if (b.state !== 'leap') keepOut(b.at); for (const o of pack) if (o !== b && o.on) push(b, o.at.x, o.at.z, 1.05);
    if (b.state !== 'leap') push(b, me.pos.x, me.pos.z, b.kind === 'leopard' ? 1.45 : b.kind === 'bear' ? 1.15 : 1.0); const h = land.height(b.at.x, b.at.z); if (h > 11) { const e = .6, gx = land.height(b.at.x + e, b.at.z) - h, gz = land.height(b.at.x, b.at.z + e) - h, l = Math.hypot(gx, gz) || 1; b.at.x -= gx / l * .3; b.at.z -= gz / l * .3; } b.at.y = Math.max(0, h) * .985; }
  const steer = (b, x, z, speed, dt, rate = 5) => { const a = Math.atan2(x - b.at.x, z - b.at.z), d = wrap(a - b.yaw); b.turn = clamp(d * rate, -rate, rate); b.yaw += clamp(d, -rate * dt, rate * dt); const v = speed * clamp(1.15 - Math.abs(d) * .75, .12, 1); b.v += (v - b.v) * Math.min(1, dt * 6); b.at.x += Math.sin(b.yaw) * b.v * dt; b.at.z += Math.cos(b.yaw) * b.v * dt; };

  function think(b, dt, free) {
    const K = b.K, p = me.pos, dx = p.x - b.at.x, dz = p.z - b.at.z, d = Math.hypot(dx, dz), want = { v: b.v, turn: 0, look: wrap(Math.atan2(dx, dz) - b.yaw) }; b.t += dt; b.turn = 0;
    const ride = riding(), fast = ride ? Math.abs(W.rides?.current?.speed ?? W.outdoors?.speed ?? 0) : me.vel.length();
    if (b.push) { const k = Math.exp(-7 * dt); b.at.x += b.push.x * dt; b.at.z += b.push.z * dt; b.push.x *= k; b.push.z *= k; if (Math.abs(b.push.x) + Math.abs(b.push.z) < .2) b.push = null; }
    switch (b.state) {
      case 'prowl': { // its own business, in sight, until the hunt starts
        if (!b.goal || b.t > b.goal.t) { const a = rnd(0, 6.28), r = rnd(3, 9); b.goal = { x: b.home.x + Math.sin(a) * r, z: b.home.z + Math.cos(a) * r, t: b.t + rnd(3, 7), rest: Math.random() < .35 }; if (land.height(b.goal.x, b.goal.z) > 6) b.goal = null; }
        if (b.goal && !b.goal.rest && Math.hypot(b.goal.x - b.at.x, b.goal.z - b.at.z) > .6) steer(b, b.goal.x, b.goal.z, K.walk, dt, 2.2); else { b.v *= Math.exp(-5 * dt); want.sniff = b.kind === 'leopard' ? 0 : .5 + .5 * Math.sin(b.t); }
        want.look *= d < 40 ? 1 : 0; if (hunt.on) go(b, 'come'); break; }
      case 'come': { // it has seen you: fast while far, low and slow when near, then round you until it is its turn
        if (b.glare > 0) { b.glare -= dt; b.v = 0; want.v = 0; want.crouch = .7; want.jaw = b.glare < 1.05 && b.glare > .2 ? 1 : .1; break; }
        const lead = b.i * 2.1 + (b.side ||= Math.random() < .5 ? 1 : -1) * (b.t * .32), hold = K.hold + (b.kind === 'wolf' ? .6 : 0), a = Math.atan2(-dx, -dz) + (d < hold + 5 ? lead * .5 : 0), gx = p.x + Math.sin(a) * hold, gz = p.z + Math.cos(a) * hold;
        const far = d > hold + 6, speed = ride && fast > 2 ? K.run * 1.06 : far ? K.run : fast > 3 ? Math.min(K.run, fast + 1.4) : K.walk * 1.35; const gd = Math.hypot(gx - b.at.x, gz - b.at.z); if (gd > .5) { const by = round(b, dt, speed), ga = Math.atan2(gx - b.at.x, gz - b.at.z) + by, gr = by ? 4 : gd; steer(b, b.at.x + Math.sin(ga) * gr, b.at.z + Math.cos(ga) * gr, speed, dt, far ? 4 : 6); } else { b.v *= Math.exp(-6 * dt); b.was = b.by = null; }
        want.crouch = !far && b.kind === 'leopard' && b.v < 3 ? .75 : 0; if (d < 15 && C.sfx.gate('wildLow', 2.6)) call(LOW[b.kind], b.at, .55);
        if (!hunt.on) { if (dead) { b.v *= .8; want.crouch = 0; want.sniff = .6; } else go(b, 'flee'); break; }
        if (free && d < hold + 1.8 && d < K.reach && b.t > (d < hold - 1.7 ? 2 : .7) && hunt.token <= 0 && !dead && act?.k !== 'down') { hunt.token = K.tell + K.leap + (b.kind === 'wolf' ? .1 : .5); go(b, 'tell'); call(b.kind === 'bear' ? 'w-bear' : SNAP[b.kind], b.at, 1); C.sfx.duck?.(); } break; }
      case 'tell': { // it gathers itself: the time you have. The line is where it will jump
        b.v *= Math.exp(-9 * dt); const tell = K.tell * (hunt.taught ? 1 - .2 * b.hard : 1.5), k = b.t / tell, vx = ride ? me.vel.x : 0, vz = ride ? me.vel.z : 0; if (k < .72) { const a = Math.atan2(dx + vx * (K.leap + tell * (1 - k)), dz + vz * (K.leap + tell * (1 - k))); b.yaw += clamp(wrap(a - b.yaw), -7 * dt, 7 * dt); b.len = Math.min(K.reach, Math.max(d + 1.1, 2.6)); }
        want.crouch = b.kind === 'bear' ? 0 : 1; want.rear = b.kind === 'bear' ? 1 : 0; want.jaw = .75; want.look = 0; b.mark = k; if (k >= 1) { b.from = { x: b.at.x, z: b.at.z }; go(b, 'leap'); } break; }
      case 'leap': { const k = clamp(b.t / K.leap, 0, 1); b.at.x = b.from.x + Math.sin(b.yaw) * b.len * k; b.at.z = b.from.z + Math.cos(b.yaw) * b.len * k; b.v = b.len / K.leap; want.v = 0; want.leap = b.kind === 'bear' ? .35 : 1; want.jaw = 1; want.look = 0; want.y = (b.kind === 'bear' ? .12 : .62) * Math.sin(Math.PI * k); want.swipe = k;
        if (!b.hit && k > .25) { const ex = p.x - b.at.x, ez = p.z - b.at.z, on = ex * Math.sin(b.yaw) + ez * Math.cos(b.yaw), off = Math.abs(ex * Math.cos(b.yaw) - ez * Math.sin(b.yaw)); if (on < .95 && on > -.7 && off < K.wide + (ride ? .35 : 0)) { b.hit = true; if (bite(b.kind, b.at)) b.bit = true; } }
        if (k >= 1) { if (!b.bit && !dead) { if (act?.k === 'roll' || !b.hit) { C.sfx.whoosh?.(); if (!hunt.taught) { hunt.taught = true; C.hint(tr('Now! HIT it while it turns'), 2200); } C.track?.('wild.dodge'); } } go(b, 'rest'); if (b.bit) { b.bit = false; b.push = { x: -Math.sin(b.yaw) * 6, z: -Math.cos(b.yaw) * 6 }; } if (!C.reduceMotion) C.effects.burst('hoof', b.at, V(Math.sin(b.yaw), 0, Math.cos(b.yaw))); } break; }
      case 'rest': b.v *= Math.exp(-6 * dt); want.jaw = .3; if (b.t > .45) { const a = Math.atan2(dx, dz); b.yaw += clamp(wrap(a - b.yaw), -3.2 * dt, 3.2 * dt); } if (b.t > K.rest * (1 - .2 * b.hard)) go(b, 'come'); break;
      case 'hurt': b.v *= Math.exp(-8 * dt); want.hurt = 1 - b.t / .6; if (b.t > .62) go(b, 'come'); break;
      case 'flee': { // up into the trees, and gone
        const a = Math.atan2(-dx, -dz), x = b.at.x + Math.sin(a) * 6 + toSlope.x * 5, z = b.at.z + Math.cos(a) * 6 + toSlope.z * 5; steer(b, x, z, K.run * 1.12, dt, 5); want.look = 0; if (d > 46 || b.t > 11) put(b, false); break; }
    }
    settle(b); want.v = b.state === 'leap' ? 0 : b.v; want.turn = b.turn;
    const R = b.body.root, fx = Math.sin(b.yaw) * .6, fz = Math.cos(b.yaw) * .6, up = b.state === 'leap' ? 0 : Math.atan2(Math.max(0, land.height(b.at.x + fx, b.at.z + fz)) - Math.max(0, land.height(b.at.x - fx, b.at.z - fz)), 1.2);
    b.tilt = (b.tilt || 0) + (up - (b.tilt || 0)) * Math.min(1, dt * 7); R.position.copy(b.at); R.rotation.set(-b.tilt, b.yaw, 0, 'YXZ'); b.body.pose(dt, want);
  }

  /* ---------- who hunts when ---------- */
  function label(on) { if (on === fighting) return; fighting = on; const b = $('jumpBtn'), word = tr(on ? 'ROLL' : 'JUMP'); if (b && !riding()) { b.textContent = word; b.setAttribute('aria-label', word); } if (!on) { arm(false); S.label = null; } }
  const stalked = () => W.outdoors?.boats?.hunted() && (W.outdoors.mode === 'boat' || !sheltered(me.pos.x, me.pos.z));   // a crocodile; on foot in a village you are out of its reach
  const engaged = () => pack.some(b => b.on && ['come', 'tell', 'leap', 'rest', 'hurt'].includes(b.state) && Math.hypot(b.at.x - me.pos.x, b.at.z - me.pos.z) < 13);
  function update(dt, free) {
    clock += dt; cool -= dt; calm += dt; hunt.token -= dt; if (dead && (dead.t += dt) > 1.9 && !dead.woke) { dead.woke = true; const d = dead; fade(() => { if (dead === d) wake(d.boat); }, 620); }
    const away = !S.on || S.inside || C.meta && !ready && !(ready = !!W.routes.open) || W.games?.active || W.visits?.active, p = me.pos;
    if (away) { if (root) { root.visible = false; line.visible = false; } label(false); warn.hidden = true; if (lamps < 3 && calm > 5) lamps = 3; show(); return; }
    const safe = sheltered(p.x, p.z); safeFor = safe ? safeFor + dt : 0;
    if (lamps < 3 && !dead && calm > TUNE.heal) { lamps++; calm = TUNE.heal * .25; C.sfx.chime?.(1); } if (safe && safeFor > 1.5 && lamps < 3 && !dead && !stalked()) { lamps = 3; calm = 99; }
    if (!ON) { show(); return; }
    const croc = foe();
    if ((scan -= dt) < 0) { scan = .35; if (safe) slope = 99; else look(); if (slope < 99) { if (!root) build(); load(); const k = Object.keys(TUNE.kinds).find(k => !kindsMade.get(k)?.length); if (k) cast(k); /* all three in good time, one a step */ } }
    if (!root) { finish(null, free, croc, dt); return; }
    root.visible = true;
    // they can be seen from far; near the slope they come. One party at a time, another kind each time.
    const live = pack.some(b => b.on), motor = W.rides?.current?.motor && Math.abs(W.rides.current.speed) > 3;
    if (!live && slope < TUNE.seen && !dead && !hunt.on) { const k = hunt.kind || (hunt.kind = pickKind()); if (hunt.next < 4 || hunt.next > 400) gather(k, slope < 22 ? 24 : slope + 2, slope < 22 ? 40 : slope + 12); }
    if (slope < TUNE.edge && free && !dead) { hunt.next -= dt; if (hunt.next <= 0 && live && !hunt.on && !pack.some(b => b.state === 'flee') && !motor) { hunt.on = true; hunt.t = 0; hunt.last = hunt.kind; C.track?.('wild.' + hunt.kind); call(CALL[hunt.kind], pack[0].at, 1, 110); for (const b of pack) b.side = 0; glare(pack[0]);
      if (!told) { told = true; tip = (pack[0].glare || 0) + .01; } else C.toast(tr({ leopard: 'A leopard is hunting you!', bear: 'A hungry bear!', wolf: 'Wolves!' }[hunt.kind]), 1700); } }
    if (hunt.on) { hunt.t += dt; const d = Math.min(...pack.filter(b => b.on).map(b => Math.hypot(b.at.x - p.x, b.at.z - p.z)), 999);
      const cut = d > 9 && pack.every(b => !b.on || b.held && b.held.n > 5 && clock - b.held.at < 4); // the river between you, say: then it gives up
      if (safe || cut || d > 62 || hunt.t > 75 || (motor && d < 9)) { hunt.on = false; hunt.next = rnd(...TUNE.gap); hunt.kind = ''; for (const b of pack) if (b.on) go(b, 'flee'); if (!safe && !motor && d < 999 && hunt.t > 6) C.toast(tr('You got away!'), 1500); } }
    else if (live && !pack.some(b => b.state === 'flee')) { const d = Math.hypot(pack[0].at.x - p.x, pack[0].at.z - p.z); if (d > 95 || safe) for (const b of pack) put(b, false); }
    if (!hunt.on && !live && hunt.kind && hunt.kind === hunt.last) hunt.kind = '';
    if (tip > 0 && (tip -= dt) <= 0) C.hint(tr('A wild animal is hunting you! HIT it, or ROLL when it jumps'), 4200); // never over its face
    let mark = null; for (const b of pack) if (b.on) { think(b, dt, free); if (b.on && b.state === 'tell') mark = b; }
    line.visible = !!mark; if (mark) { const w = mark.K.wide * 2 + .25; line.position.set(mark.at.x, mark.at.y + .07, mark.at.z); const up = Math.atan2(Math.max(0, me.pos.y) + .02 - mark.at.y, Math.max(1, Math.hypot(p.x - mark.at.x, p.z - mark.at.z))); line.rotation.set(-up, mark.yaw, 0, 'YXZ'); line.scale.set(w, 1, mark.len); line.material.uniforms.k.value = mark.mark; }
    finish(mark, free, croc, dt);
  }
  // A second of its face, the first time each kind comes for you. It is still far off and stands while you see it; your stick goes on working.
  const met = new Set(); let tip = 0;
  function glare(b) { const d = Math.hypot(b.at.x - me.pos.x, b.at.z - me.pos.z); if (met.has(b.kind) || C.reduceMotion || riding() || d < 15) return; met.add(b.kind); b.yaw = Math.atan2(me.pos.x - b.at.x, me.pos.z - b.at.z); const k = b.body.K.big || 1, low = q => land.height(b.at.x + Math.sin(b.yaw + q * .5) * 2.6 * k, b.at.z + Math.cos(b.yaw + q * .5) * 2.6 * k), s = low(1) < low(-1) ? 1 : -1, head = V(); // from the lower side of the slope, its real head in the middle, whatever it stands on
    if (shot({ dur: 1.4, keep: true, end: snapCam, at(t, P, L) { b.body.bone[4].getWorldPosition(head); const yw = b.yaw + s * (.5 - .14 * t), r = (2.05 - .3 * t) * k; P.set(head.x + Math.sin(yw) * r, 0, head.z + Math.cos(yw) * r); P.y = Math.max(head.y - .1, land.height(P.x, P.z) + .3); L.set(head.x - Math.sin(b.yaw) * .12 * k, head.y + .1 * k, head.z - Math.cos(b.yaw) * .12 * k); return { snap: 1e-12, zoom: .8 }; } })) b.glare = 1.3; }
  function finish(mark, free, croc, dt) { // lamps, buttons, the warning arrow
    if (free && !act && !riding() && me.vel.lengthSq() < .3) { const b = watched(); if (b && Math.hypot(b.at.x - me.pos.x, b.at.z - me.pos.z) < 11) me.yaw += wrap(Math.atan2(b.at.x - me.pos.x, b.at.z - me.pos.z) - me.yaw) * (1 - Math.exp(-7 * dt)); } // standing still you turn to face it
    document.documentElement.classList.toggle('glare', pack.some(b => b.on && b.glare > 0));
    const hot = !!croc || engaged(); if (hot || stalked()) calm = Math.min(calm, TUNE.heal * .4); label(hot && free && !riding() || (fighting && !!act)); if (fighting && !riding()) arm(true);
    $('actBtn').classList.toggle('fight', S.label === 'HIT');
    pointer(mark || croc || (hot && pack.filter(b => b.on).sort((a, b) => a.at.distanceToSquared(me.pos) - b.at.distanceToSquared(me.pos))[0]) || (W.outdoors?.mode === 'boat' && W.outdoors.boats.crocs.find(c => c.on && ['stalk', 'tell', 'lunge'].includes(c.state)))); show();
  }
  // the one the camera should keep in the picture with you (story.js): the one about to jump, or the nearest that is after you
  let eyed = null; function watched() {
    if (!hunt.on || dead || riding() || S.inside) return eyed = null; let best = null, d0 = 15;
    for (const b of pack) if (b.on && b.state !== 'flee' && b.state !== 'prowl') { const d = Math.hypot(b.at.x - me.pos.x, b.at.z - me.pos.z) - (b.state === 'tell' || b.state === 'leap' ? 20 : b === eyed ? 1.5 : 0); if (d < d0) { d0 = d; best = b; } }
    return eyed = best; }
  // an arrow at the edge of the screen for the one you cannot see
  function pointer(b) { if (!b || dead) { warn.hidden = true; return; } q.copy(b.at); q.y += .6; q.project(C.camera); const out = q.z > 1 || Math.abs(q.x) > .96 || Math.abs(q.y) > .96; warn.hidden = !out; if (!out) return; let x = q.x, y = q.y; if (q.z > 1) { x = -x; y = -Math.abs(y) - .2; } const k = 1 / Math.max(Math.abs(x) / .86, Math.abs(y) / .74, .01), a = Math.atan2(x * innerWidth, y * innerHeight); warn.style.left = (x * k + 1) / 2 * innerWidth + 'px'; warn.style.top = (1 - y * k) / 2 * innerHeight + 'px'; warn.firstChild.style.transform = `rotate(${a}rad)`; }
  function action() { return fighting && !riding() && !dead ? { label: 'HIT', text: 'Hit with the staff', go: strike } : null; }
  return { update, action, pose, drive, roll, bite, strike, call, on: ON, arm, sheltered,
    get busy() { return !!dead || !!act; }, get dead() { return !!dead; }, get fighting() { return fighting; }, get lamps() { return lamps; }, get rolling() { return act?.k === 'roll'; }, get watched() { return watched(); }, calmDown() { calm = 0; },
    stop() { for (const b of pack) put(b, false); if (root) root.visible = false; if (line) line.visible = false; hunt.on = false; hunt.kind = ''; dead = null; act = null; lamps = 3; calm = 99; label(false); warn.hidden = hud.hidden = true; },
    debug: { pack, hunt, TUNE, get slope() { return slope; }, set lamps(n) { lamps = n; }, gather, go, look, die, forget: () => met.clear(), get act() { return act; } } };
}
