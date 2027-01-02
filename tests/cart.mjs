// The bullock cart (1 Jan, Dulor: 'cart is not riding properly'). It used to spin on its axle like a top and its oxen slid
// sideways. Now the team leads and the cart follows: driven here by hand, step by step, in the open, into corners, through
// the gate and along the road through both villages.
// Run: node tests/cart.mjs   (needs tests/serve.mjs)
import puppeteer from 'puppeteer'; import fs from 'node:fs'; import { SW, check, finish, realErrors } from './check.mjs';
fs.mkdirSync('tests/out', { recursive: true });
const b = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio'] }), page = await b.newPage(), logs = [];
page.on('pageerror', e => logs.push('ERR ' + e.message)); page.on('console', m => { if (m.type() === 'error') logs.push('CON ' + m.text().slice(0, 200)); });
await page.setViewport({ width: 832, height: 384, isMobile: true, hasTouch: true, isLandscape: true });
await page.evaluateOnNewDocument(() => { localStorage.setItem('khuntau-seen-tips', '1'); localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); });
await page.goto(`http://127.0.0.1:${process.env.PORT || 8791}/?debug&q=${process.env.Q || 'low'}`); await page.waitForFunction(() => window.__k && document.getElementById('startBtn').dataset.village === 'ready' && __k.drawn, { timeout: 60000 });
await page.evaluate(() => document.getElementById('startBtn').click());
await page.waitForFunction(() => __k.game.mode === 'story' && __k.story.debug.W.routes.landBuilt, { timeout: 60000 });
await page.evaluate(() => { const { story, game, input, player, THREE: T } = __k, { S, W } = story.debug, p = game.p; S.dlg = null; document.getElementById('dlg').hidden = true; S.lock = 0;
  const step = (n = 1, dt = .05) => { while (n--) { story.restorePose(); story.update(dt); player.mixer.update(dt); story.riderPose(); story.finishPose(dt); } };
  const put = (x, z, yaw = Math.PI) => { p.pos.set(x, 0, z); p.yaw = yaw; p.vel.set(0, 0, 0); step(2); };
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), tap = label => { step(); if (S.label !== label) throw Error(`wanted ${label}, saw ${S.label} at ${p.pos.x.toFixed(1)} ${p.pos.z.toFixed(1)}`); S.act = true; step(); };
  // a driver who steers as you would on a phone: the stick goes toward where the next point lies
  const drive = (x, z, most = 700, near = 2.2) => { const c = W.outdoors.cart; let n = 0, stuck = 0, back = 0; for (; n < most && Math.hypot(x - p.pos.x, z - p.pos.z) > near; n++) { const e = wrap(Math.atan2(x - p.pos.x, z - p.pos.z) - c.yaw);
      if (back > 0) { back--; input.y = 1; input.x = Math.sign(e); } else { input.x = Math.max(-1, Math.min(1, -e * 1.8)); input.y = Math.abs(e) > .9 ? 0 : -1; stuck = Math.abs(c.v.speed) < .3 && Math.abs(c.v.turned) < .05 ? stuck + 1 : 0; if (stuck > 24) { back = 40; stuck = 0; } } step(); } input.x = input.y = 0; return n < most; };
  window.T_ = { step, put, wrap, tap, drive, S, W, p, input, T, story, game }; });

const open = await page.evaluate(() => { const { step, put, tap, wrap, S, W, p, input, T } = T_, c = W.outdoors.cart, out = {};
  put(-33, -107); tap('RIDE'); out.jump = [document.getElementById('jumpBtn').textContent, document.getElementById('jumpBtn').hidden];
  const at = (x, z, yaw) => { p.pos.set(x, 0, z); c.at.copy(p.pos); c.yaw = p.yaw = yaw; c.stop(); c.v.lead = 0; S.camYaw = yaw + Math.PI; input.x = input.y = 0; step(3); };
  // straight on, on open grass: it gathers speed like a heavy thing, runs true and does not stop dead
  at(28, -215, Math.PI); input.y = -1; const sp = []; for (let i = 0; i < 90; i++) { step(); sp.push(c.v.speed); } out.speed = [sp[9], sp[39], sp[89]]; out.straight = Math.abs(p.pos.x - 28); input.y = 0; const z0 = p.pos.z; step(50); out.roll = Math.abs(p.pos.z - z0); out.rest = Math.abs(c.v.speed);
  // left is left, the camera stays behind, and neither wheel ever slides sideways
  const turn = s => { at(28, -215, Math.PI); input.y = -1; step(40); input.x = s; let slide = 0, ang = 0; const y0 = c.yaw, xs = []; for (let i = 0; i < 90; i++) { const a = p.pos.clone(), y = c.yaw; step(); const m = (y + c.yaw) / 2, dx = p.pos.x - a.x, dz = p.pos.z - a.z; slide = Math.max(slide, Math.abs(dx * Math.cos(m) - dz * Math.sin(m))); ang += wrap(c.yaw - y); xs.push([p.pos.x, p.pos.z]); }
    let len = 0, a2 = 0; for (let i = 31; i < xs.length; i++) len += Math.hypot(xs[i][0] - xs[i - 1][0], xs[i][1] - xs[i - 1][1]); a2 = Math.abs(wrap(Math.atan2(xs.at(-1)[0] - xs.at(-2)[0], xs.at(-1)[1] - xs.at(-2)[1]) - Math.atan2(xs[31][0] - xs[30][0], xs[31][1] - xs[30][1]))); input.x = input.y = 0; return { ang, slide, wide: 2 * len / a2, cam: Math.abs(wrap(S.camYaw - c.yaw - Math.PI)) }; };
  out.left = turn(-1); out.right = turn(1);
  // pulling back stops it, then backs it up; held sideways at a stand, the oxen step round
  at(28, -215, Math.PI); input.y = -1; step(60); input.y = 1; let n = 0; while (c.v.speed > 0 && n < 60) { step(); n++; } out.brake = n * .05; step(60); out.backward = c.v.speed; input.y = 0; step(40); const y1 = c.yaw; input.x = 1; step(40); out.round = wrap(c.yaw - y1); input.x = 0;
  // The terrain seed can put a mound at (29.04, -246.61), right in
  // the oxen's path. Check the full acceleration and cooldown strip
  // before driving, including cart width and the route collision pad.
  const { trees, rocks, stacks, mounds } = W.routes.open;
  const props = [...trees, ...rocks, ...stacks, ...mounds];
  const clear = (x, from, to, skip) => !props.some(o => o !== skip &&
    o.z + o.r >= to && o.z - o.r <= from && Math.abs(o.x - x) < 1.5 + o.r);
  const lane = Array.from({ length: 38 }, (_, i) => 28 + i).find(x => clear(x, -212, -282));
  if (lane === undefined) throw Error('Missing a clear grass strip for the cart');
  out.lane = lane;
  at(lane, -215, Math.PI); input.y = -1; step(60); const was = c.v.speed; S.jumpAsk = true; step(50); out.hurry = [was, c.v.speed]; S.jumpAsk = true; step(70); out.tired = [c.v.speed, c.v.hurry]; input.y = 0; step(40);
  // Repeat against a real obstacle. Aim the leading ox straight at it.
  const obstacle = props.find(o => Math.abs(o.x) > 29 && Math.abs(o.x) < 68 &&
    o.z < -184 && o.z > -308 && clear(o.x - .66, o.z + 27, o.z - 2, o));
  if (!obstacle) throw Error('Missing a clear approach to a cart obstacle');
  at(obstacle.x - .66, obstacle.z + 24, Math.PI);
  input.y = -1; step(60); S.jumpAsk = true; step();
  const started = c.v.hurry > 0;
  let peak = 0;
  for (let i = 0; i < 50 && c.v.hurry > 0; i++) { peak = Math.max(peak, c.v.speed); step(); }
  out.impact = { started, peak, stopped: c.v.hurry === 0, speed: c.v.speed };
  input.y = 0; step(40);
  return out; });
console.log(JSON.stringify(open));
check(open.jump[0] === 'HURRY' && !open.jump[1], 'while you drive, JUMP is HURRY');
check(open.speed[0] > .8 && open.speed[0] < 2.6 && open.speed[2] > 4.6 && open.speed[2] < 5.4 && open.straight < .05, `it gathers speed (${open.speed.map(x => x.toFixed(1)).join(', ')} m/s) and runs straight`);
check(open.roll > .8 && open.roll < 7 && open.rest < .05, `let go, it rolls on ${open.roll.toFixed(1)} m and stands`);
check(open.left.ang > 1.5 && open.right.ang < -1.5 && Math.abs(open.left.ang + open.right.ang) < .2, 'left is left and right is right, just as much');
check(open.left.slide < .01 && open.right.slide < .01, 'the wheels never slide sideways');
check(open.left.wide > 6 && open.left.wide < 14, `it goes round in a bend of ${open.left.wide.toFixed(1)} m, not on the spot`);
check(open.left.cam < .12 && open.right.cam < .12, 'the camera stays behind the cart');
check(open.brake < 1.6 && open.backward < -.9, `pulled in, it stands after ${open.brake.toFixed(1)} s and then backs up`);
check(Math.abs(open.round) > .8 && Math.abs(open.round) < 2, 'at a stand the oxen step round');
check(open.hurry[1] > open.hurry[0] + 2 && open.tired[0] < open.hurry[1] - 1.5 && open.tired[1] <= 0, 'HURRY makes them run, and then they need their breath back');

check(open.impact.started && open.impact.peak > 6 && open.impact.stopped && open.impact.speed < open.impact.peak - 2,
  'a head-on impact interrupts HURRY and slows the team');

// what is seen: hands on the reins, the driver on the board, hooves that keep step with the ground, wheels that roll
const seen = await page.evaluate(() => { const { step, W, S, p, input, T, story } = T_, c = W.outdoors.cart, a = __k.player, v = new T.Vector3(), out = {}; p.pos.set(28, 0, -215); c.at.copy(p.pos); c.yaw = p.yaw = Math.PI; c.stop(); input.y = -1; step(70); story.debug.snapCam(); step();
  c.art.root.updateWorldMatrix(true, true); a.wrap.updateMatrixWorld(true); const loc = n => c.art.body.worldToLocal(a.root.getObjectByName(n).getWorldPosition(new T.Vector3())).toArray();
  out.hand = ['FistL', 'FistR'].map(loc); out.hip = loc('UpperLegL'); out.foot = loc('FootL'); const r0 = c.art.wheels[0].rotation.x, t0 = c.v.travel; step(20); story.debug.snapCam(); step(); out.wheel = Math.abs((c.art.wheels[0].rotation.x - r0) * .62 - (c.v.travel - t0)); out.clip = c.art.oxen.map(o => o.curName); out.ts = c.art.oxen[0].current.timeScale || c.art.oxen[0].current.getEffectiveTimeScale();
  const m = new T.Matrix4(), q = new T.Vector3(); c.art.reins.getMatrixAt(0, m); q.setFromMatrixPosition(m); out.rein = q.distanceTo(a.root.getObjectByName('FistL').getWorldPosition(v)); out.colour = c.art.oxen.map(o => { const k = o.body.geometry.attributes.color, i = o.mats.Main.part.start; return [k.getX(i), k.getY(i), k.getZ(i)]; });
  out.calls = (() => { const n = new Set(); c.art.root.traverse(o => { if (o.isMesh && o.visible) n.add(o); }); return n.size; })(); input.y = 0; step(40); return out; });
console.log(JSON.stringify(seen));
check(seen.hand.every(h => h[1] > .3 && h[1] < .9 && h[2] > .6 && h[2] < 1.3) && seen.rein < .03, 'the driver holds the reins in front');
check(Math.abs(seen.hip[1] - .4) < .2 && seen.foot[1] < .2 && seen.foot[1] > -.5, 'and sits on the board, the feet hanging down in front');
check(seen.wheel < .02, 'the wheels roll as far as the cart goes');
check(Math.abs(seen.colour[0][0] - seen.colour[1][0]) > .1, 'a brown ox and a pale one');

// A load on the ground used to fit between the wheel and oxen checks,
// leaving a pole through it. Test both sides of the converging poles.
const clearPoles = await page.evaluate(() => {
  const { step, p, W, input } = T_, c = W.outdoors.cart;
  input.x = input.y = 0;
  p.pos.set(-40.527165, 0, -118.998997); c.at.copy(p.pos);
  c.yaw = p.yaw = 4.645183;
  c.stop(); c.v.free = false;
  step(3);
  return [-.3,.3].every(left => {
    const fx=Math.sin(c.yaw), fz=Math.cos(c.yaw);
    const x=p.pos.x+1.25*fx+left*fz, z=p.pos.z+1.25*fz-left*fx;
    return Math.hypot(x+42,z+119)>=.65;
  });
});
check(clearPoles, 'the cart poles clear the load by the lakeside hut');

// corners: put against everything solid round the farm and along the road, it gets out again with the stick alone
const jam = await page.evaluate(() => { const { step, wrap, W, S, p, input } = T_, c = W.outdoors.cart, bad = []; let seed = 11, n = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const spots = []; for (let i = 0; i < 160; i++) spots.push(i % 2 ? [-34 - rnd() * 30, -94 - rnd() * 34] : [-60 + rnd() * 110, -150 - rnd() * 120]);
  // Keep the hedge regression independent of how many random starts landed in scenery.
  const hedge = [-35.20110509973071, -124.56986599721473, 1.2727860809465805, .395404255667424];
  let escapedHedge = false;
  for (const [x, z, heading, steer] of [...spots, hedge]) {
    p.pos.set(x, 0, z); c.at.copy(p.pos);
    const yaw = c.yaw = p.yaw = heading ?? rnd() * 6.283;
    c.stop(); c.v.lead = 0; c.v.free = false; input.x = input.y = 0; step(1);
    if (Math.hypot(p.pos.x - x, p.pos.z - z) > .01 || Math.abs(wrap(c.yaw - yaw)) > .005) continue; // it would begin inside something
    // into something, hard, with the stick held
    input.y = -1; input.x = steer ?? rnd() * 2 - 1; step(70); const ax = p.pos.x, az = p.pos.z; if (Math.hypot(ax - x, az - z) < .6) continue; /* set down already wedged, where no driver could have got it */ n++; let out = false; // then back out of it and away the other way
    let far = 0; const go = (x, y, k) => { input.x = x; input.y = y; while (k--) { step(); far = Math.max(far, Math.hypot(p.pos.x - ax, p.pos.z - az)); } };
    for (const s of [1, -1, 1]) { go(0, 1, 50); go(s, 0, 50); go(0, -1, 60); if (far > 2.5) { out = true; break; } }
    if (heading !== undefined) escapedHedge = out;
    if (!out) bad.push([x, z, ax, az, c.yaw, far].map(v => +v.toFixed(1))); }
  input.x = input.y = 0; return { n, bad, escapedHedge }; });
console.log(JSON.stringify(jam));
check(jam.escapedHedge, 'reversing and turning beside the lake hedge does not trap the team in a loop');
check(jam.n > 40 && !jam.bad.length, `driven into ${jam.n} places, it always gets out again`);

// the journey: out of the gate, along the road, over the bridge, to both villages
const trip = await page.evaluate(async () => { const { step, put, drive, tap, W, S, p } = T_, c = W.outdoors.cart, { roads } = await import('/routes.js'), out = []; if (W.outdoors.mode !== 'cart') { put(-33, -107); tap('RIDE'); } p.pos.set(-33, 0, -107); c.at.copy(p.pos); c.yaw = p.yaw = Math.PI; c.stop(); step(4);
  const go = way => { for (const [x, z] of way) if (!drive(x, z)) return [x, z, +p.pos.x.toFixed(1), +p.pos.z.toFixed(1)]; };
  let lost = go([[-33, -111.5], [-22, -112], ...roads[0].slice(4), ...roads[1].slice(1), [0, -416]]); if (lost) return { lost }; out.push(W.routes.area);
  tap('STOP'); step(6); out.push(W.outdoors.mode); const d = Math.hypot(p.pos.x - c.at.x, p.pos.z - c.at.z); tap('RIDE'); out.push(W.outdoors.mode, d > 1.2);
  lost = go([...roads[1].slice(0, 3).reverse(), ...roads[2].slice(1), [0, -836]]); out.push(W.routes.area); return { out, lost }; });
console.log(JSON.stringify(trip));
check(trip.out?.[0] === 3 && trip.out[1] === '' && trip.out[2] === 'cart' && trip.out[3], 'steered with the stick it goes from the farm to the River village; you get off there and on again');
check(!trip.lost && trip.out?.[4] === 4, 'and over the bridge to the Hill village');
await page.evaluate(() => { const { story } = __k; story.debug.snapCam?.(); }); await new Promise(r => setTimeout(r, 900)); await page.screenshot({ path: 'tests/out/cart-road.jpg', type: 'jpeg', quality: 80 });
check(!realErrors(logs).length, 'no page errors ' + realErrors(logs).slice(0, 3).join(' | '));
await finish(b);
