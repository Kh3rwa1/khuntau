// Boats and crocodiles (1 Jan, Dulor: 'the river village should be interactive, boat riding + crocodile, all should be
// there'). Stepped by hand: get on at the bank and off again, row the whole river without hanging on anything, throw the
// net, and the crocodile: it comes, warns, bites one who sits still until the lamps are out, and is beaten off.
// Run: node tests/boats.mjs   (needs tests/serve.mjs)
import puppeteer from 'puppeteer'; import fs from 'node:fs'; import { SW, check, finish, realErrors } from './check.mjs';
fs.mkdirSync('tests/out', { recursive: true });
const b = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio'] }), page = await b.newPage(), logs = [];
page.on('pageerror', e => logs.push('ERR ' + e.message)); page.on('console', m => { if (m.type() === 'error') logs.push('CON ' + m.text().slice(0, 200)); });
await page.setViewport({ width: 832, height: 384, isMobile: true, hasTouch: true, isLandscape: true });
await page.evaluateOnNewDocument(() => { localStorage.setItem('khuntau-seen-tips', '1'); localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); localStorage.setItem('khuntau-meta', JSON.stringify({ xp: 50, farm: { coins: 20, stock: [2] } })); });
await page.goto(`http://127.0.0.1:${process.env.PORT || 8791}/?debug&wild&q=${process.env.Q || 'low'}`); await page.waitForFunction(() => window.__k && document.getElementById('startBtn').dataset.village === 'ready' && __k.drawn, { timeout: 60000 });
await page.evaluate(() => document.getElementById('startBtn').click());
await page.waitForFunction(() => __k.game.mode === 'story' && __k.story.debug.W.routes.landBuilt && __k.story.debug.W.wild, { timeout: 60000 });
await page.evaluate(() => { const { story, game, input, player } = __k, { S, W } = story.debug, p = game.p; S.dlg = null; document.getElementById('dlg').hidden = true; S.lock = 0;
  const step = (n = 1, dt = .05) => { while (n--) { story.restorePose(); story.update(dt); player.mixer.update(dt); story.riderPose(); story.finishPose(dt); } };
  const put = (x, z, yaw = 0) => { p.pos.set(x, 0, z - 420); p.yaw = yaw; p.vel.set(0, 0, 0); S.camYaw = yaw + Math.PI; step(2); };
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), tap = label => { step(); if (S.label !== label) throw Error(`wanted ${label}, saw ${S.label} at ${p.pos.x.toFixed(1)} ${(p.pos.z + 420).toFixed(1)}`); S.act = true; step(); };
  const B = W.outdoors.boats, calm = () => { for (const c of B.crocs) if (c.on) { c.state = 'gone'; c.t = 0; c.n = 999; } };
  // a rower on a phone: the stick goes toward where the next point lies
  const row = (x, z, most = 900) => { let n = 0, stuck = 0, back = 0, jams = 0; for (; n < most && Math.hypot(x - B.ride.at.x, z - 420 - B.ride.at.z) > 2.6; n++) { calm(); const e = wrap(Math.atan2(x - B.ride.at.x, z - 420 - B.ride.at.z) - B.ride.yaw);
      if (back > 0) { back--; input.y = 1; input.x = Math.sign(e) * .6; } else { input.x = Math.max(-1, Math.min(1, -e * 1.6)); input.y = Math.abs(e) > 1 ? -.15 : -1; stuck = B.speed < .25 ? stuck + 1 : 0; if (stuck > 40) { back = 26; stuck = 0; jams++; } } step(); } input.x = input.y = 0; return { ok: n < most, t: n * .05, jams }; };
  window.T_ = { step, put, wrap, tap, row, calm, S, W, B, p, input, story, game }; });

// on and off, from the bank and from the planks, and it goes like a boat
const ride = await page.evaluate(() => { const { step, put, tap, calm, wrap, S, W, B, p, input } = T_, out = {}; put(.7, -8.7, Math.PI); step(4); calm(); out.three = B.boats.filter(b => !b.lake).length; tap('ROW'); const b = B.ride; out.mode = W.outdoors.mode; out.jump = document.getElementById('jumpBtn').textContent;
  input.y = -1; const sp = []; for (let i = 0; i < 80; i++) { calm(); step(); sp.push(B.speed); } out.speed = [sp[9], sp[39], sp[79]]; input.y = 0; const x0 = b.at.x; for (let i = 0; i < 80; i++) { calm(); step(); } out.glide = b.at.x - x0;
  const turn = s => { b.at.set(-20.1, 0, -394); b.yaw = 0; b.v = 0; B.debug.vel.set(0, 0, 0); S.camYaw = Math.PI; input.y = -1; for (let i = 0; i < 12; i++) { calm(); step(); } const y = b.yaw, c0 = S.camYaw; input.x = s; for (let i = 0; i < 12; i++) { calm(); step(); } const o = [wrap(b.yaw - y), wrap(S.camYaw - c0)]; input.x = input.y = 0; return o; }; out.left = turn(-1); out.right = turn(1);
  b.at.set(30, 0, -435); b.yaw = -Math.PI / 2; b.v = 0; B.debug.vel.set(0, 0, 0); input.y = -1; for (let i = 0; i < 60; i++) { calm(); step(); } const was = B.speed; S.jumpAsk = true; let top = 0; for (let i = 0; i < 34; i++) { calm(); step(); top = Math.max(top, B.speed); } S.jumpAsk = true; out.hurry = [was, top, B.tired]; input.y = 0;
  out.seat = [__k.player.wrap.position.distanceTo(b.at), document.querySelector('#jumpBtn').hidden]; return out; });
console.log(JSON.stringify(ride));
check(ride.three === 3 && ride.mode === 'boat' && ride.jump === 'HURRY', 'three boats on the river; ROW puts you in one, and JUMP is HURRY');
check(ride.speed[0] > .5 && ride.speed[0] < 2 && ride.speed[2] > 3.9 && ride.speed[2] < 4.5 && ride.glide > 3, `it gathers way (${ride.speed.map(x => x.toFixed(1)).join(', ')} m/s) and glides ${ride.glide.toFixed(1)} m when you rest`);
check(ride.left[0] > .3 && ride.right[0] < -.3 && Math.abs(ride.left[0] - ride.left[1]) < .03 && Math.abs(ride.right[0] - ride.right[1]) < .03, 'the stick steers left and right, and the camera stays behind');
check(ride.hurry[1] > ride.hurry[0] + 1.5 && ride.hurry[2] > 0, `HURRY: ${ride.hurry[0].toFixed(1)} -> ${ride.hurry[1].toFixed(1)} m/s, then you need your breath back`);
check(ride.seat[0] < 1.6 && !ride.seat[1], 'you sit in the boat, the button is there');

// the whole river, from the bridge to the western hills and back, past the planks, the stones and the sandbar
const way = await page.evaluate(() => { const { row, B, input } = T_, b = B.ride, out = []; b.at.set(62, 0, -434.9); b.yaw = -Math.PI / 2; b.v = 0; B.debug.vel.set(0, 0, 0);
  for (const [x, z] of [[38, -14.9], [16, -12.4], [7, -12.2], [-3, -15.4], [-12, -13.2], [-20.5, -5], [-21.5, 5], [-20.1, 20], [-20.1, 38], [-28, 52], [-45, 54.5], [-80, 54.5], [-45, 54.5], [-28, 52.5], [-20.1, 38], [-21.5, 5], [-20.5, -6], [-11, -13.2], [-3, -15.4], [7, -12.2], [30, -14.9]]) out.push([x, z, row(x, z), +b.at.x.toFixed(1), +(b.at.z + 420).toFixed(1)]); return out; });
const bad = way.filter(w => !w[2].ok), jams = way.reduce((a, w) => a + w[2].jams, 0); if (bad.length) console.log(JSON.stringify(bad)); console.log('row both ways', way.reduce((a, w) => a + w[2].t, 0).toFixed(0), 's, jams', jams);
check(!bad.length && jams <= 2, `the whole river can be rowed, there and back (${jams} times hung on something)`);

// pushed against everything from everywhere: never in a bank, the planks, a stone or under the bridge, never stuck for good
const jam = await page.evaluate(() => { const { step, calm, W, B, p, input } = T_, b = B.ride, R = W.routes.water; let n = 0, land = 0, planks = 0, stuck = [], under = 0; let seed = 5; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 150; i++) { let x, z; do { x = -90 + r() * 155; z = -20 + r() * 78; } while (R.at(x, z - 420)[0] > 3.6 || R.jetties.some(([a, c, d, e]) => x > a - 2.5 && x < d + 2.5 && z > c - 2.5 && z < e + 2.5)); b.at.set(x, 0, z - 420); b.yaw = r() * 6.28; b.v = 0; B.debug.vel.set(0, 0, 0); input.y = -1; input.x = r() * 2 - 1; for (let k = 0; k < 44; k++) { calm(); step(); }
    n++; if (R.at(b.at.x, b.at.z)[0] > R.half - .3) land++; if (R.jetties.some(([a, c, d, e]) => b.at.x > a && b.at.x < d && b.at.z + 420 > c && b.at.z + 420 < e)) planks++; if (b.at.x > R.bridge - R.rail) under++;
    // and out again: back off, then row for the middle of the river
    let free = false; for (let k = 0; k < 130 && !free; k++) { calm(); input.y = k < 34 ? 1 : -1; const [, nx, nz] = R.at(b.at.x, b.at.z), e = Math.atan2(Math.sin(Math.atan2(nz, -nx) - b.yaw), Math.cos(Math.atan2(nz, -nx) - b.yaw)); input.x = k < 34 ? 0 : Math.max(-1, Math.min(1, -e)); step(); free = B.speed > 1.1; } if (!free) stuck.push([+b.at.x.toFixed(1), +(b.at.z + 420).toFixed(1), +b.yaw.toFixed(1)]); }
  input.x = input.y = 0; return { n, land, planks, under, stuck }; });
console.log(JSON.stringify(jam)); check(!jam.land && !jam.planks && !jam.under, `${jam.n} times rowed into something: never on the bank, through the planks or under the bridge`); check(!jam.stuck.length, 'and always out again');

// stepping out: always onto dry ground or the planks, never into a wall; no EXIT in the middle of the water
const out = await page.evaluate(() => { const { step, calm, W, B, S, p, tap } = T_, R = W.routes.water; let n = 0, wet = [], none = 0, mid = 0; if (!B.ride) throw Error('not rowing'); const b = B.ride;
  b.at.set(-20.1, 0, -392); b.yaw = 0; b.v = 0; B.debug.vel.set(0, 0, 0); calm(); step(2); mid = S.label === 'EXIT' ? 1 : 0; let seed = 9; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 130; i++) { const x = -80 + r() * 140, z = -19 + r() * 76, [d, nx, nz] = R.at(x, z - 420); if (d > 9 || R.jetties.some(([a, c, e, f]) => x > a - 3 && x < e + 3 && z > c - 3 && z < f + 3)) continue; const s = r() < .5 ? 1 : -1; b.at.set(x + nx * (4.4 - d), 0, z - 420 + nz * (4.4 - d)); b.yaw = Math.atan2(nz, -nx) + (s > 0 ? 0 : Math.PI); b.v = 0; B.debug.vel.set(0, 0, 0); for (let k = 0; k < 3; k++) { calm(); step(); } const q = B.debug.landing(); if (!q) { none++; continue; } n++; if (R.at(q.x, q.z)[0] < R.half + .35 && !R.jetties.some(([a, c, e, f]) => q.x > a - .2 && q.x < e + .2 && q.z + 420 > c - .2 && q.z + 420 < f + .2)) wet.push([q.x, q.z + 420]); }
  // really get out and in again at the west planks
  b.at.set(-16.1, 0, -411.2); b.yaw = -Math.PI / 2; b.v = 0; for (let k = 0; k < 4; k++) { calm(); step(); } tap('EXIT'); const a = [W.outdoors.mode, +p.pos.x.toFixed(1), +(p.pos.z + 420).toFixed(1), document.getElementById('jumpBtn').textContent]; calm(); step(20); const s0 = [p.pos.x, p.pos.z + 420]; calm(); tap('ROW'); return { n, wet, none, mid, a, s0, again: W.outdoors.mode }; });
console.log(JSON.stringify(out)); check(!out.mid && out.n > 25 && !out.wet.length && out.none <= out.n * .12, `EXIT near the bank only (${out.n} landings, all dry, ${out.none} without room)`); check(out.a[0] === '' && out.a[3] === 'JUMP' && out.again === 'boat', 'out at the planks, and back in');

// the net
const net = await page.evaluate(() => { const { step, calm, W, B, S, tap } = T_, b = B.ride, s = B.debug.shoals[1]; const c0 = W.farm.balance(); s.rest = -1; b.at.set(s.x - 1, 0, s.z); b.v = 0; B.debug.vel.set(0, 0, 0); calm(); step(1); calm(); tap('NET'); let k = 0; for (; k < 80 && B.debug.cast; k++) { calm(); step(); } return { gain: W.farm.balance() - c0, t: k * .05, moved: Math.hypot(s.x - b.at.x, s.z - b.at.z) }; });
console.log(JSON.stringify(net)); check(net.gain >= 2 && net.gain <= 4 && net.t < 2.6 && net.moved > 8, `the net brings ${net.gain} coins of fish, and the shoal moves on`);

// the crocodile: one who sits still is bitten down, warned each time; the paddle drives it off; a boat at speed gets away
const bite = await page.evaluate(() => { const { step, W, B, S, p, game } = T_, b = B.ride, wild = W.wild, c = B.crocs[0]; for (const o of B.crocs) if (o !== c && o.on) { o.state = 'gone'; o.t = 0; o.n = 9999; }
  const meet = d => { b.at.set(30, 0, -434.9); b.yaw = -Math.PI / 2; b.v = 0; B.debug.vel.set(0, 0, 0); B.debug.set(c, 'cruise'); c.hp = 2; c.at.set(30 - d, 0, -435.5); c.cool = -1; c.goal = null; wild.debug.lamps = 3; };
  meet(12); let t = 0, tells = [], t0 = 0, last = '', low = 9; for (; t < 70 && !wild.dead; t += .05) { step(); if (c.state !== last) { if (c.state === 'tell') t0 = t; if (c.state === 'lunge') tells.push(+(t - t0).toFixed(2)); last = c.state; } if (c.state === 'stalk' && c.t > 1.2) low = c.y; } const sat = { dead: wild.dead, t: +t.toFixed(1), tells, low }; for (let i = 0; i < 20; i++) step(); return sat; });
console.log(JSON.stringify(bite)); check(bite.dead && bite.t > 6 && bite.tells.length >= 3 && Math.min(...bite.tells) >= .8, `who sits still is bitten down in ${bite.t} s, each bite announced ${Math.min(...bite.tells)} s before`); check(bite.low < -.2 && bite.low > -.3, 'it comes low in the water, only eyes and back showing');
await page.waitForFunction(() => !__k.story.debug.W.wild.dead, { timeout: 40000, polling: 200 }).catch(() => {}); // the fade runs on the page's own clock
const woke = await page.evaluate(() => { const { W, S, p } = T_; return { lamps: W.wild.lamps, mode: W.outdoors.mode, x: p.pos.x, z: p.pos.z + 420, dead: W.wild.dead }; }); console.log(JSON.stringify(woke)); check(!woke.dead && woke.lamps === 3 && woke.mode === '' && Math.hypot(woke.x, woke.z - 5) < 3, 'and wakes in the River village, whole');
// the same beside the village's own planks: there the lamps used to come back between two bites
const dock = await page.evaluate(() => { const { step, put, tap, W, B, S } = T_, wild = W.wild; wild.stop(); S.on = true; S.lock = 0; B.boats[0].at.set(.7, 0, -430.9); B.boats[0].yaw = Math.PI / 2; put(.7, -8.7, Math.PI); step(4); tap('ROW'); const c = B.crocs[0]; for (const o of B.crocs) if (o !== c && o.on) { o.state = 'gone'; o.t = 0; o.n = 9999; } B.debug.set(c, 'cruise'); c.hp = 2; c.at.set(9, 0, -434.5); c.cool = -1; c.goal = null; wild.debug.lamps = 3; let t = 0, under = 0; for (; t < 90 && !wild.dead; t += .05) { step(); if (B.ride && ['stalk', 'tell', 'lunge', 'rest'].includes(c.state)) { const b = B.ride, x = c.at.x - b.at.x, z = c.at.z - b.at.z; if (Math.abs(x * Math.cos(b.yaw) - z * Math.sin(b.yaw)) < .8 && Math.abs(x * Math.sin(b.yaw) + z * Math.cos(b.yaw)) < 1.6) under++; } } return { dead: wild.dead, t: +t.toFixed(1), under }; });
console.log(JSON.stringify(dock)); check(dock.dead && dock.under < 4, `beside the village planks it bites just as well (${dock.t} s), from beside the boat and never up through its floor (${dock.under})`);
await page.waitForFunction(() => !__k.story.debug.W.wild.dead, { timeout: 40000, polling: 200 }).catch(() => {});
const fight = await page.evaluate(() => { const { step, put, tap, W, B, S, p, game, input } = T_, wild = W.wild; S.lock = 0; put(-15.4, 9.6, -Math.PI / 2); const c = B.crocs[0]; B.boats[1].at.set(-16.1, 0, -409.5); B.boats[1].yaw = 0; for (const o of B.crocs) if (o.on) { o.state = 'gone'; o.t = 0; o.n = 9999; } p.pos.set(-14.2, 0, -410); step(2); tap('ROW'); const b = B.ride, xp0 = __k.meta?.xp; let hits = 0, t = 0;
  const meet = (x, z, d) => { b.at.set(x, 0, z - 420); b.yaw = -Math.PI / 2; b.v = 0; B.debug.vel.set(0, 0, 0); B.debug.set(c, 'cruise'); c.hp = 2; c.at.set(x - d, 0, z - 420.5); c.cool = -1; c.goal = null; wild.debug.lamps = 3; };
  meet(30, -14.9, 9); let wait = 0; for (; t < 60 && c.state !== 'gone'; t += .05) { if (S.label === 'HIT' && (wait += .05) > .3) { S.act = true; hits++; wait = 0; } step(); } const won = { hits, t: +t.toFixed(1), lamps: wild.lamps, hp: c.hp };
  // at speed: it comes from behind and never reaches you
  b.at.set(50, 0, -434.9); b.yaw = -Math.PI / 2; b.v = 4.2; B.debug.vel.set(-4.2, 0, 0); B.debug.set(c, 'stalk'); c.hp = 2; c.at.set(61, 0, -435.2); wild.debug.lamps = 3; let min = 99; for (let i = 0; i < 220; i++) { input.y = -1; step(); min = Math.min(min, c.d); } input.y = 0; return { won, away: [min, wild.lamps] }; });
console.log(JSON.stringify(fight)); check(fight.won.hp <= 0 && fight.won.lamps >= 1, `two strokes of the paddle drive it off (${fight.won.t} s, ${fight.won.lamps} lamps left)`); check(fight.away[0] > 4 && fight.away[1] === 3, 'a boat at full speed leaves it behind');
// on the bank outside the village it comes for walkers too; inside the village it does not
const bank = await page.evaluate(() => { const { step, put, W, B, S, p } = T_, wild = W.wild, c = B.crocs[0]; W.outdoors.leave(); const stand = (x, z, n) => { put(x, z); wild.debug.lamps = 3; B.debug.set(c, 'cruise'); c.hp = 2; const [d, nx, nz] = W.routes.water.at(p.pos.x, p.pos.z); c.at.set(p.pos.x - nx * 6, 0, p.pos.z - nz * 6); c.cool = -1; let low = 3, hit = ''; for (let i = 0; i < n; i++) { step(); wild.debug.hunt.next = 9; if (S.label === 'HIT') hit = document.getElementById('jumpBtn').textContent; low = Math.min(low, wild.lamps); } return [low, hit, d]; }; return { out: stand(40, -8.6, 420), village: stand(4, -8.4, 420) }; });
console.log(JSON.stringify(bank)); check(bank.out[0] < 3 && bank.out[1] === 'ROLL', 'at the water\'s edge it snaps at walkers, who can HIT and ROLL'); check(bank.village[0] === 3, 'inside the village it leaves people alone');
const real = realErrors(logs); check(!real.length, 'no page errors' + (real.length ? ': ' + real.slice(0, 3).join(' | ') : ''));
await finish(b);
