// Hands and feet where they belong (Dulor, 27 Dec: 'glitches while riding', 'huge hands on the tumdak player'): on the grips and the
// pedals through a whole turn, with the bar turned both ways, for the man, the woman and the dhoti; pedals that go round the right way;
// drummers whose hands lie on the leather, are not outsized, and whom nobody rides through; a scarecrow that costs no draw call.
import puppeteer from 'puppeteer'; import { check, finish, SW } from './check.mjs';
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio'] });
async function open(look) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), logs = []; page.on('pageerror', e => logs.push(e.message));
  await page.setViewport({ width: 780, height: 390 });
  await page.evaluateOnNewDocument(l => { localStorage.setItem('khuntau-story', JSON.stringify({ ch: 5, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); localStorage.setItem('khuntau-seen-tips', '1');
    if (l) localStorage.setItem('khuntau-meta', JSON.stringify({ pid: 'grip0grip0grip', xp: 9999, cnt: {}, done: {}, shirt: 0, look: l })); }, look);
  await page.goto('http://127.0.0.1:8791/?debug&q=low&test', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__k?.life && document.getElementById('startBtn').dataset.village === 'ready' && __k.drawn, { timeout: 120000 });
  await page.evaluate(() => document.getElementById('startBtn').click());
  await page.waitForFunction(l => __k.game.mode === 'story' && __k.story.debug.S.lock <= 0 && (!l || __k.wardrobe), { timeout: 60000 }, look);
  return { ctx, page, logs };
}
const ride = page => page.evaluate(() => { const k = __k, T = k.THREE, d = k.story.debug, out = [];
  for (const [i, name] of ['bicycle', 'motorcycle'].entries()) { const v = d.W.rides.fleet[i]; k.game.p.pos.copy(v.mesh.position); d.W.rides.action(k.game.p.pos).go(); const pl = k.player, b = n => pl.root.getObjectByName(n), P = v.mesh.geometry.attributes.position, w = new T.Vector3();
    const r = { name, hand: 0, foot: 0, bar: 0, down: 0 }, far = (bone, l, to) => v.mesh.worldToLocal(b(bone).localToWorld(w.set(...l))).distanceTo(to);
    // the grips and pedals are found in the drawn mesh itself, at rest: whatever is out by the bar's ends, and what the crank carries
    const rest = pl.body.skeleton.bones.map(o => [o, o.quaternion.clone()]); // the clip writes the body afresh every frame; here nothing does
    v.steering = 0; v.angle = 0; v.spin(0, v); const near = (x, y, z, r) => { const l = []; for (let j = 0; j < P.count; j++) if (Math.hypot(P.getX(j) - x, P.getY(j) - y, P.getZ(j) - z) < r) l.push(j); return l; }, mid = l => { const m = new T.Vector3(); for (const j of l) m.add(w.fromBufferAttribute(P, j)); return m.divideScalar(l.length); };
    const grip = [1, -1].map(s => near(s * .31, 1.16, .34, .1)), ped = [1, -1].map(s => i ? near(s * .31, .35, .05, .03) : near(s * .175, .39, s * .1, .08)); r.found = [...grip, ...ped].every(l => l.length > 5);
    for (const st of [-1, 0, 1]) for (let a = 0; a < 8; a++) { v.steering = st; v.angle = a / 8 * Math.PI * 2 / .55; v.spin(v.angle, v); for (const [o, q] of rest) o.quaternion.copy(q); d.W.rides.pose(); pl.wrap.updateMatrixWorld(true);
      [['L', 0], ['R', 1]].forEach(([s, n]) => { if (!st) r.straight = Math.max(r.straight || 0, far('Fist' + s, [0, .083, -.055], mid(grip[n]))); r.hand = Math.max(r.hand, far('Fist' + s, [0, .083, -.055], mid(grip[n]))); const p = mid(ped[n]); p.x = Math.sign(p.x) * (i ? .25 : .175); /* sideways it never moves; the end of the crank was found with it */ r.foot = Math.max(r.foot, far('Foot' + s, [0, .11, -.062], p)); }); if (st) r.bar = Math.max(r.bar, Math.abs(mid(grip[0]).z - mid(grip[1]).z)); }
    if (!i) { v.steering = 0; v.angle = 0; v.spin(0, v); const y0 = mid(ped[0]).y; v.angle = .5; v.spin(.5, v); r.down = y0 - mid(ped[0]).y; } // ridden forward, the pedal in front (the left one here) goes down
    v.angle = v.steering = 0; v.spin(0, v); d.W.rides.stop(); out.push(r); } return out; });
// look codes: the plain man, a woman, a man in the dhoti
const runs = [[null, 'man'], ['1000000000000000', 'woman'], ['0000070000000000', 'dhoti']]; let first;
for (const [look, who] of runs) { const A = await open(look); const R = await ride(A.page).catch(e => { console.log(e.message); return []; }); if (!first) first = A;
  for (const r of R) { check(r.found && r.hand < .03 && r.foot < .035, `${who}, ${r.name}: hands on the grips and feet on the pedals in every position ${JSON.stringify(r)}`); check(r.bar > .1, `${who}, ${r.name}: the handlebar turns with the wheel`); if (r.name === 'bicycle') check(r.down > .02, 'the front pedal goes down when you ride forward'); }
  check(R.length === 2 && !A.logs.length, `${who}: both ridden, no errors ${A.logs.join(' | ')}`); if (A !== first) await A.ctx.close(); }
const D = await first.page.evaluate(() => { const k = __k, T = k.THREE, out = { hands: [], gap: 9, dev: 0, tip: [9, 0], solid: [] }, w = new T.Vector3(), size = a => { const m = a.body, i = m.skeleton.bones.findIndex(b => b.name === 'FistR'), g = m.geometry.attributes, o = m.skeleton.bones[i].getWorldPosition(new T.Vector3()), l = m.skeleton.bones.find(b => b.name === 'LowerArmR').getWorldPosition(new T.Vector3()); let far = 0; for (let n = 0; n < g.position.count; n++) { let q = 0; for (let j = 0; j < 4; j++) if (g.skinIndex.getComponent(n, j) === i) q += g.skinWeight.getComponent(n, j); if (q < .5) continue; m.getVertexPosition(n, w); far = Math.max(far, w.applyMatrix4(m.matrixWorld).distanceTo(o)); } return far / o.distanceTo(l); };
  for (const d of k.drummers) { d.root.visible = true; d.wrap.updateMatrixWorld(true); d.body.skeleton.update();
    if (d.drum) { d.beat = 0; k.tumdakHands(d); for (const [s, side] of [['L', 1], ['R', -1]]) { const t = d.wrap.worldToLocal(d.root.getObjectByName('Fist' + s).localToWorld(w.set(0, .13, -.07))); out.dev = Math.max(out.dev, Math.hypot(t.y - .75, t.z - .25)); out.gap = Math.min(out.gap, side * t.x - .265); out.far = Math.max(out.far || 0, side * t.x - .265); } }
    else for (let a = 0; a < 20; a++) { d.beat = a / 20 * Math.PI * 2; k.tamakHands(d); d.wrap.updateMatrixWorld(true); for (const s of ['L', 'R']) { const y = d.root.getObjectByName('Fist' + s).children.find(c => c.isMesh).localToWorld(w.set(0, .2, 0)).y; out.tip[0] = Math.min(out.tip[0], y); out.tip[1] = Math.max(out.tip[1], y); } }
    out.hands.push(size(d)); const p = d.wrap.position, q = p.clone(); k.story.debug.collide(q, undefined, 0, true); out.solid.push(Math.hypot(q.x - p.x, q.z - p.z)); }
  // the drummers' heights are drawn by lot: the shortest and the tallest must land the stick on the skin as well (27 Dec, CI: one drove it 2 cm into the drum), at every moment of his breath (31 Dec: a short man's stopped 5 cm above it when he breathed in)
  { const d = k.drummers.find(d => !d.drum), h = d.root.scale.clone(); for (const m of [1.62, 1.68, 1.74]) { d.root.scale.copy(k.mkActor(k.loaded.man, m, true).root.scale); for (let b = 0; b < 12; b++) { d.mixer.update(.31); let low = 9, off = 0; for (let a = 0; a < 20; a++) { d.beat = a / 20 * Math.PI * 2; k.tamakHands(d); d.wrap.updateMatrixWorld(true); for (const s of ['L', 'R']) { const t = d.root.getObjectByName('Fist' + s).children.find(c => c.isMesh).localToWorld(w.set(0, .2, 0)); if (t.y < low) { low = t.y; d.wrap.worldToLocal(t); off = Math.hypot(t.x, t.z - .62); } } } (out.sizes ||= []).push(low); (out.off ||= []).push(off); } } d.root.scale.copy(h); }
  out.caps = k.drummers.filter(d => d.drum).map(d => { let n = 0; d.drum.traverse(o => { if (o.isMesh) n++; }); return n; }); return out; });
check(D.hands.every(h => h < .7), 'no outsized hands: hand to forearm ' + D.hands.map(h => h.toFixed(2)));
check(D.dev < .1 && D.gap > -.03 && D.far < .06, `the tumdak players' fingers lie on the leather (off its middle ${D.dev.toFixed(3)}, from its face ${D.gap.toFixed(3)} to ${D.far.toFixed(3)})`);
check(D.tip[0] > .54 && D.tip[0] < .61 && D.tip[1] > 1, 'the tamak sticks come down on the skin and up again ' + D.tip.map(t => t.toFixed(2)));
check(D.sizes.every(y => y > .555 && y < .605) && D.off.every(o => o < .39), `short or tall, breathing in or out, the stick lands on the skin and not in it (${D.sizes.length} looks, ${Math.min(...D.sizes).toFixed(3)} to ${Math.max(...D.sizes).toFixed(3)}, at most ${Math.max(...D.off).toFixed(2)} off its middle, the skin is .42 wide)`);
check(D.solid.every(s => s > .3), 'nobody rides or walks through the drummers ' + D.solid.map(s => s.toFixed(2))); check(D.caps.every(n => n === 2), 'a tumdak is two meshes: body and both its heads');
const C = await first.page.evaluate(() => { const s = __k.villageProps.filter(o => o.crow), m = []; __k.scene.traverse(o => { if (o.isMesh && /straw/.test(o.name)) m.push(o); }); const P = m[0].geometry.attributes.position; return { n: s.length, meshes: m.length, clad: s.every(o => { let c = 0, top = 0; for (let i = 0; i < P.count; i++) if (Math.hypot(P.getX(i) - o.x, P.getZ(i) - o.z) < .9) { c++; top = Math.max(top, P.getY(i)); } return c > 250 && top > 2.2; }) }; });
check(C.n === 3 && C.clad && C.meshes === 1, 'three scarecrows with pot, shirt and straw, all in the one straw mesh ' + JSON.stringify(C));
await browser.close(); finish();
