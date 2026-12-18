// Frame strips of how the ring and the rides feel, for looking at, not for asserting: a phone screen (390x780), the real
// game on a virtual clock (every frame is 1/30 s of game time however slow the software renderer is), set up through
// ?debug hooks. Each scenario is filmed twice: 'view' = the game's own camera, 'close' = a camera 5 m to the side.
//   node tools/feelstrip.mjs <outdir> [q=low|mid] [only=a,b,...]      (needs tests/serve.mjs on 8791)
// Scenarios: charge (windup, charge, hit from the front), side, behind, miss (hide, roll, near miss), last (last lamp),
// wall, fence, tree, person, pots (the motorcycle ridden into each).
import puppeteer from 'puppeteer';
import fs from 'fs';
import { execFileSync } from 'child_process';
const OUT = process.argv[2] || 'tests/out/feel', Q = (process.argv.find(a => a.startsWith('q=')) || 'q=low').slice(2);
const ONLY = (process.argv.find(a => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const RM = process.argv.includes('reduced');
fs.mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ protocolTimeout: 600000, args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function open(story) {
  const page = await browser.newPage(); page.on('pageerror', e => console.log('PAGEERROR', e.message));
  await page.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  if (RM) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.evaluateOnNewDocument(() => {
    try { localStorage.setItem('khuntau-seen-tips', '1'); localStorage.setItem('khuntau-played', '1'); localStorage.setItem('khuntau-name', 'Feel');
      localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); } catch (e) {}
    let vt = 0, virtual = false; const realNow = performance.now.bind(performance), realRAF = window.requestAnimationFrame.bind(window); let cbs = [];
    performance.now = () => (virtual ? vt : realNow());
    window.requestAnimationFrame = f => { if (virtual) { cbs.push(f); return cbs.length; } return realRAF(f); };
    window.__virt = () => { vt = realNow(); virtual = true; };
    window.__step = ms => { vt += ms; const run = cbs; cbs = []; for (const f of run) { try { f(vt); } catch (e) { console.error(e); } } };
  });
  await page.goto('http://127.0.0.1:8791/?debug&q=' + Q, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__k && document.getElementById('startBtn').dataset.village === 'ready', { timeout: 120000 });
  await page.evaluate(story => document.getElementById(story ? 'startBtn' : 'quickBtn').click(), story);
  await page.waitForFunction(story => __k.game.mode === (story ? 'story' : 'play') && (!story || __k.story.debug.S.lock <= 0), { timeout: 60000 }, story);
  await page.evaluate(() => {
    const k = __k, R = k.renderer, orig = R.render.bind(R);
    R.render = (s, c) => { if (c === k.camera && window.__cam) { window.__cam(c); c.updateMatrixWorld(); c.updateProjectionMatrix(); } return orig(s, c); };
    __virt();
  });
  return page;
}
// run a scenario: setup() in the page, then n frames; tick(i) in the page before each; keep every `every`th picture
async function film(page, name, view, o) {
  await page.evaluate('(' + o.setup + ')()');
  await page.evaluate((view) => { window.__cam = view === 'close' ? (c) => { const p = window.__on === 'b' ? __k.game.b.pos : __k.game.p.pos, f = window.__side || { x: 1, z: 0 }; c.position.set(p.x + f.x * 5, 1.7, p.z + f.z * 5); c.lookAt(p.x, 1.0, p.z); c.fov = 50; } : null; }, view);
  const files = [];
  for (let i = 0; i < o.frames; i++) {
    await page.evaluate((tick, i) => { if (tick) (0, eval)('(' + tick + ')')(i); __step(1000 / 30); }, o.tick ? o.tick.toString() : null, i);
    if (i >= (o.from || 0) && (i - (o.from || 0)) % o.every === 0) { const f = `${OUT}/_${name}-${view}-${String(i).padStart(3, '0')}.jpg`; await page.screenshot({ path: f, type: 'jpeg', quality: 80 }); files.push(f); }
  }
  const out = `${OUT}/${name}-${Q}-${view}${RM ? '-reduced' : ''}.jpg`;
  execFileSync('montage', [...files, '-tile', files.length + 'x1', '-geometry', '195x390+2+0', '-background', '#222', out]);
  for (const f of files) fs.unlinkSync(f);
  console.log('strip', out, files.length, 'frames');
}
const want = n => !ONLY.length || ONLY.includes(n);

// ---------- the ring ----------
// he stands at (4,-2) and you at (4,5): `face` is which way you look relative to him, `off` how far across his line you stand
const ringSetup = (face, off, lives, wind) => `() => { const k = __k, g = k.game, b = g.b, p = g.p; g.lives = ${lives}; g.mode = 'play'; k.hs.next = 999; g.slow = 0; if (k.cine.shot) k.cine.shot = null;
  p.state = 'free'; p.impact = null; p.invuln = 0; p.t = 0; p.pos.set(4 + ${off}, 0, 5); p.vel.set(0, 0, 0); p.yaw = Math.PI + ${face}; k.player.play('Idle');
  b.pos.set(4, 0, -1.5); b.yaw = 0; b.dir.set(0, 0, 1); b.t = 0; b.hitDone = false; b.minD = 99; b.feinted = false; g.charges = 5;
  ${wind ? "b.state = 'windup'; b.dur = 1.0;" : "b.state = 'charge'; b.dur = 3; b.speed = 11.5; b.dist = 9; b.hoof = 0;"} window.__side = { x: 1, z: 0 }; }`;
if (['wind', 'charge', 'side', 'behind', 'miss', 'last'].some(want)) {
  const page = await open(false);
  for (const view of ['view', 'close']) {
    if (want('charge')) await film(page, 'a-windup-charge-front', view, { setup: ringSetup(0, 0, 3, true), frames: 78, every: 6 });
    if (want('wind') && view === 'close') await film(page, 'a-windup-bull', view, { setup: ringSetup(0, 0, 3, true).replace('window.__side = { x: 1, z: 0 }', "window.__side = { x: 0.8, z: 0.6 }; window.__on = 'b'") , frames: 40, every: 3 });
    await page.evaluate(() => { window.__on = null; });
    if (want('side')) await film(page, 'b-hit-side', view, { setup: ringSetup(Math.PI / 2, 0.7, 3, false), frames: 46, from: 12, every: 3 });
    if (want('behind')) await film(page, 'b-hit-behind', view, { setup: ringSetup(Math.PI, 0, 3, false), frames: 46, from: 12, every: 3 });
    if (want('miss')) await film(page, 'c-near-miss-roll', view, { setup: ringSetup(0, 0, 3, false).replace('b.speed = 11.5;', 'b.speed = 11.5; b.provoked = true;').replace('window.__side = { x: 1, z: 0 }', 'window.__side = { x: 0.5, z: 0.85 }'), frames: 96, from: 8, every: 7,
      tick: (i) => { const g = __k.game; if (g.b.state === 'charge' && g.p.state === 'free' && Math.hypot(g.b.pos.x - g.p.pos.x, g.b.pos.z - g.p.pos.z) < 3.6 && !window['__r' + i]) { __k.input.x = 1; __k.input.roll = true; } else __k.input.x = 0; } });
    if (want('last')) await film(page, 'd-last-lamp', view, { setup: ringSetup(0, 0, 1, false), frames: 70, from: 10, every: 5 });
    await page.evaluate(() => { const g = __k.game; if (g.mode !== 'play') { document.getElementById('againBtn') && document.getElementById('againBtn').click(); } });
    for (let i = 0; i < 40; i++) await page.evaluate(() => __step(33));
    await page.waitForFunction(() => __k.game.mode === 'play', { timeout: 20000 }).catch(() => console.log('not back in play: mode', 0));
  }
  await page.close();
}
// ---------- the motorcycle ----------
if (['wall', 'fence', 'tree', 'person', 'pots'].some(want)) {
  const page = await open(true);
  const step = n => page.evaluate(n => { for (let i = 0; i < n; i++) __step(33); }, n);
  await step(10);
  // target = a point the bike rides at from `from` metres away, flat out
  const ride = (target, from = 9) => `() => { const k = __k, d = k.story.debug, S = d.S, W = d.W, p = k.game.p, T = (${target})(k, d);
    if (!W.rides.current) { const v = W.rides.fleet[1]; p.pos.copy(v.mesh.position); const a = W.rides.action(p.pos); a.go(); }
    const dx = T.x - T.fx, dz = T.z - T.fz, L = Math.hypot(dx, dz); p.pos.set(T.x - dx / L * ${from}, 0, T.z - dz / L * ${from}); p.yaw = Math.atan2(dx, dz); W.rides.current.speed = 0;
    S.camYaw = p.yaw + Math.PI; S.lookT = 0; d.snapCam && d.snapCam(); window.__side = { x: dz / L, z: -dx / L }; }`;
  const T = {
    wall: `(k) => { const h = k.houses[4], c = Math.cos(h.rot), s = Math.sin(h.rot); return { x: h.x, z: h.z, fx: h.x - (h.w / 2 + 8) * c, fz: h.z + (h.w / 2 + 8) * s }; }`, // square at a side wall from open ground, as tests/rides.mjs does (from the front the yard's stove and mortar stop the bike first)
    fence: `(k) => { const f = k.villageFences[1], mx = (f.ax + f.bx) / 2, mz = (f.az + f.bz) / 2, ex = f.bx - f.ax, ez = f.bz - f.az, L = Math.hypot(ex, ez); let nx = -ez / L, nz = ex / L; const h = k.houses[[1, 3, 6, 8][f.garden] ?? 1]; if ((h.x - mx) * nx + (h.z - mz) * nz < 0) { nx = -nx; nz = -nz; } return { x: mx, z: mz, fx: mx - nx, fz: mz - nz }; }`,
    tree: `(k) => { const o = k.villageProps.filter(o => o.r >= 0.4 && Math.hypot(o.x, o.z) > 20)[0] || k.villageProps[0]; return { x: o.x, z: o.z, fx: o.x * 0.6, fz: o.z * 0.6 }; }`,
    person: `(k, d) => { const m = d.W.majhi ? d.W.majhi.wrap.position : null; const q = m || { x: 0, z: 0 }; return { x: q.x, z: q.z, fx: q.x * 1.5 + 3, fz: q.z * 1.5 + 3 }; }`,
    pots: `(k, d) => { const c = d.W.court.state, a = c.origin, b = c.pots[1]; return { x: b.x, z: b.z, fx: a.x, fz: a.z }; }`,
  };
  for (const view of ['view', 'close']) for (const n of Object.keys(T)) if (want(n)) {
    await page.keyboard.down('w');
    await film(page, 'e-moto-' + n, view, { setup: ride(T[n], n === 'pots' ? 7 : n === 'wall' ? 12 : 9), frames: n === 'wall' ? 78 : 66, from: n === 'wall' ? 26 : 14, every: 4 });
    await page.keyboard.up('w');
    console.log(' ', n, await page.evaluate(() => { const r = __k.story.debug.W.rides.current, p = __k.game.p.pos; return r ? { speed: +r.speed.toFixed(2), at: [+p.x.toFixed(1), +p.z.toFixed(1)] } : 'no ride'; }));
  }
  await page.close();
}
await browser.close();
