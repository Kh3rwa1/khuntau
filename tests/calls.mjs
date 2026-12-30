import puppeteer from 'puppeteer';
import { mountReference } from './fixtures/village-v1.mjs';
import fs from 'fs'; import { check, finish } from './check.mjs';
// Draw-call budget per view at q=low (a budget phone dies on draw calls, not triangles). Raise only on purpose.
// yard 40 -> 44, edge 64 -> 68, far 76 -> 82 on 30 Dec: the open valley beyond the home village is drawn from home too, so that it does not appear before your eyes on the way out
const BUDGET = { ring: 56, yard: 44, akhra: 80, edge: 68, gohal: 52, pond: 64, stall: 84, far: 82, river: 60, hill: 60, baha: 60, karam: 60, tusu: 60 }, TRIS = 170000; // river, hill: the two other villages, from any standing point (18 Dec: they are built from the home village's own parts); baha, karam, tusu: the three festival stages. TRIS: no view of another village may hold more triangles than the home village's busiest view // stall: the whole village seen from its outskirts, the busiest view; far: the whole village from the far edge of the land (46 m, since 25 Nov), where small far things are not drawn yard: the houses stand at random distances on every load, so the yard view is 34 to 39 calls for the same code (14 Dec: 39 on CI, 34-37 here); 40 sits above that
const within = (name, i) => check(i.calls <= BUDGET[name], `${name}: ${i.calls} draw calls (budget ${BUDGET[name]}), ${i.tris} triangles`); fs.mkdirSync('tests/out', { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...(process.env.SWGL ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []), '--no-sandbox', '--mute-audio'] });
const page = await browser.newPage(); const logs = []; page.on('pageerror', e => logs.push(e.message));
await page.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' });
await page.evaluateOnNewDocument(() => { localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); });
await page.goto('http://127.0.0.1:8791/?debug&q=low', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), { timeout: 90000 });
await page.waitForFunction(() => __k.murals, { timeout: 30000 }); // the house murals load late: count them in every view
const info = () => page.evaluate(() => ({ calls: __k.renderer.info.render.calls, tris: __k.renderer.info.render.triangles }));
await page.evaluate(() => document.getElementById('quickBtn').click()); await sleep(3000); within('ring', await info());
// the worst moment, not a quiet frame: a snatch throws sparks, a charge throws dust (each puff was its own draw)
await page.evaluate(() => { const g = __k.game; window.__peak = 0; window.__live = { dust: 0, spark: 0 };
  (function f() { window.__peak = Math.max(window.__peak, __k.renderer.info.render.calls); window.__live.dust = Math.max(window.__live.dust, __k.dustPool.live); window.__live.spark = Math.max(window.__live.spark, __k.sparkPool.live); if (g.mode === 'play') requestAnimationFrame(f); })();
  g.p.pos.set(0, 0, 1.0); g.p.state = 'free'; __k.input.grab = true; });
check(await page.waitForFunction(() => __k.game.pitha === 1, { timeout: 6000 }).then(() => true, () => false), 'peak run: the snatch happened');
await page.waitForFunction(() => __k.game.p.state === 'free', { timeout: 6000 }).catch(() => {});
await page.evaluate(() => { const g = __k.game; g.p.pos.set(3.5, 0, 3.5); g.b.pos.set(3.2, 0, -0.6); g.b.state = 'watch'; g.b.t = 0; __k.input.tease = true; });
check(await page.waitForFunction(() => __k.game.b.state === 'charge', { timeout: 15000 }).then(() => true, () => false), 'peak run: the bull charged');
await sleep(1500);
{ const peak = await page.evaluate(() => window.__peak), live = await page.evaluate(() => window.__live);
  check(live.dust > 3 && live.spark > 3, `peak run: dust (${live.dust}) and sparks (${live.spark}) were in the air`);
  check(peak <= BUDGET.ring, `ring at its busiest: ${peak} draw calls at the peak (budget ${BUDGET.ring})`); }
check(await page.evaluate(() => { let s = 0; __k.scene.traverse(o => { if (o.isSprite) s++; }); return s <= 3 && __k.flames.im.count === 30 && __k.dustPool.im.isInstancedMesh; }), 'diya flames, dust and sparks are batched (no per-puff sprites)');
check(await page.evaluate(() => {
  const m = __k.effects.im, sheet = m.material.uniforms.sheet.value;
  return __k.dustPool.im === m && __k.sparkPool.im === m && sheet.image?.width === 256 && !sheet.flipY;
}), 'the shared effects batch has loaded the village atlas');
await page.keyboard.press('Escape'); await sleep(300); await page.evaluate(() => document.getElementById('quitBtn').click()); await sleep(600);
await page.evaluate(() => document.getElementById('startBtn').click()); await sleep(3000); { // the three Sarpa enej singers wait before house 2 and are drawn from 24 m (story.js); the houses stand at random distances, so on about 1 load in 30 they and a drummer beside them are in the yard view (18 Dec: that was the 41, 42 and 43 that failed here and on CI). Counted in the same frame: the yard itself keeps its 40, each singer drawn is one call more
  const i = await page.evaluate(async () => { const ms = [], seen = new Set(), fr = () => new Promise(r => requestAnimationFrame(r)); __k.story.debug.W.sarpa.forEach(a => a.wrap.traverse(o => { if (o.isSkinnedMesh) ms.push(o); }));
    ms.forEach(m => m.onBeforeRender = () => seen.add(m)); await fr(); seen.clear(); await fr(); ms.forEach(m => m.onBeforeRender = () => {});
    return { calls: __k.renderer.info.render.calls, tris: __k.renderer.info.render.triangles, singers: seen.size }; });
  check(i.calls <= BUDGET.yard + i.singers, `yard: ${i.calls} draw calls (budget ${BUDGET.yard}${i.singers ? ` + ${i.singers} Sarpa enej singers in view` : ''}), ${i.tris} triangles`);
  if (i.calls > BUDGET.yard + i.singers) console.log('yard over budget, drawn people: ' + JSON.stringify(await page.evaluate(() => { const V = new __k.THREE.Vector3(), out = [];
    const sets = { crowd: __k.crowd.map(c => c.wrap), drummers: __k.drummers.map(c => c.wrap), stall: __k.market.people.map(c => c.wrap || c.root) };
    __k.scene.traverse(o => { if (!o.isSkinnedMesh) return; const chain = []; let top = o; for (let p = o; p && p !== __k.scene; p = p.parent) { if (!p.visible) return; chain.push(p); top = p; } top.getWorldPosition(V);
      let id = 'other'; for (const k in sets) if (chain.some(c => sets[k].includes(c))) id = k; const c = __k.crowd.find(c => chain.includes(c.wrap));
      out.push(`${id} ${V.x.toFixed(1)},${V.z.toFixed(1)} ${o.geometry.index.count / 3 | 0} tris ${chain.map(p => p.name).filter(Boolean).join('<')}${c ? ` busy=${c.busy} home=${c.goingHome} react=${!!c.reaction} ${c.curName}` : ''}`); });
    return { out, me: __k.game.p.pos.toArray().map(v => +v.toFixed(1)), cam: __k.camera.position.toArray().map(v => +v.toFixed(1)), mode: __k.game.mode }; }))); } await page.screenshot({ path: 'tests/out/c-yard.jpg', type: 'jpeg', quality: 70 });
await page.evaluate(() => { const d = __k.story.debug; __k.game.p.pos.copy(d.W.drumStand); d.S.camYaw = Math.atan2(d.W.drumStand.x, d.W.drumStand.z); d.snapCam(); }); await sleep(1500); within('akhra', await info());
await page.evaluate(() => { const d = __k.story.debug; __k.game.p.pos.set(0, 0, 13); d.S.camYaw = 0; d.snapCam(); }); await sleep(1500); within('edge', await info());
await page.evaluate(() => { const d = __k.story.debug, g = d.W.gStand; __k.game.p.pos.copy(g); d.S.camYaw = Math.atan2(g.x, g.z); d.snapCam(); }); await sleep(1500); within('gohal', await info()); await page.screenshot({ path: 'tests/out/c-gohal.jpg', type: 'jpeg', quality: 70 });
await page.evaluate(() => { const d = __k.story.debug, a = 0.35 + 0.698132 * 4.5; __k.game.p.pos.set(Math.cos(a) * 20.7, 0, Math.sin(a) * 20.7); d.S.camYaw = a; d.snapCam(); }); await sleep(1500); within('pond', await info()); await page.screenshot({ path: 'tests/out/c-pond.jpg', type: 'jpeg', quality: 70 });
await page.evaluate(() => { const d = __k.story.debug, M = __k.market, [x, z] = M.B(0.4, 2.6 + 2.4); __k.game.p.pos.set(x, 0, z); d.S.camYaw = M.rot + Math.PI; d.snapCam(); /* behind the stall looking back at it and the house (the old spot was inside the house) */ }); await sleep(1500); within('stall', await info()); await page.screenshot({ path: 'tests/out/c-stall.jpg', type: 'jpeg', quality: 70 });
await page.evaluate(() => { const d = __k.story.debug, a = 0.643; __k.game.p.pos.set(Math.cos(a) * 45.8, 0, Math.sin(a) * 45.8); d.S.camYaw = Math.atan2(Math.cos(a), Math.sin(a)); d.snapCam(); /* at the far edge of a paddy arc, looking back at all of the village */ }); await sleep(1800); within('far', await info()); await page.screenshot({ path: 'tests/out/c-far.jpg', type: 'jpeg', quality: 70 });
// a budget phone draws the three Sarpa enej singers only from 18 m (24 m elsewhere): three people are three draw calls
{ const at = d => page.evaluate(async d => { const h = __k.houses[2], f = h.d / 2 + 1.1, sx = h.x + Math.sin(h.rot) * f, sz = h.z + Math.cos(h.rot) * f, r = Math.hypot(sx, sz), fr = () => new Promise(r => requestAnimationFrame(r));
    __k.game.p.pos.set(sx - sx / r * d, 0, sz - sz / r * d); __k.story.debug.snapCam(); await fr(); await fr(); await fr(); return __k.story.debug.W.sarpa.filter(a => a.wrap.visible).length; }, d); /* d metres from their stand, on the ring's side of it */
  const far = await at(20), near = await at(16); check(far === 0 && near === 3, `budget phone: the Sarpa enej singers are not drawn from 20 m (${far}) and are from 16 m (${near})`); }
// The two other villages and the three festival stages (routes.js, gatherings.js). A village is measured from eight
// standing points all over its walkable ground, looking eight ways from each: the worst view counts.
{ const routes = fn => page.evaluate(fn), arrived = id => page.waitForFunction(id => __k.game.mode === 'story' && __k.story.area() === id && __k.story.debug.S.lock <= 0 && __k.story.debug.W.routes.built, { timeout: 60000 }, id);
  const frames = n => page.evaluate(async n => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); }, n);
  const scan = async () => { let worst = { calls: 0, tris: 0, at: '' };
    for (const [x, z] of [[0, 5], [0, 0], [-12, -15], [14, 14], [-12, 14], [14, -15], [6, -8], [0, 12]]) for (let k = 0; k < 8; k++) {
      await page.evaluate((x, z, k) => { const d = __k.story.debug, p = __k.game.p.pos; p.set(x, 0, d.W.routes.gate.z - 12 + z); d.collide(p); d.S.camYaw = k * Math.PI / 4; d.snapCam(); }, x, z, k); await frames(3);
      const i = await info(); if (i.calls > worst.calls) worst = { calls: i.calls, tris: Math.max(worst.tris, i.tris), at: `${x},${z} looking ${k * 45}` }; else worst.tris = Math.max(worst.tris, i.tris); }
    return worst; };
  const village = async (name, id) => { await page.evaluate(id => __k.story.debug.W.routes.travel(id), id); await arrived(id); await frames(10);
    const w = await scan(); check(w.calls <= BUDGET[name], `${name} village, worst of 64 views: ${w.calls} draw calls (budget ${BUDGET[name]}) at ${w.at}`); check(w.tris <= TRIS, `${name} village, worst of 64 views: ${w.tris} triangles (limit ${TRIS})`);
    await page.screenshot({ path: `tests/out/c-${name}.jpg`, type: 'jpeg', quality: 70 }); };
  const stage = async (name) => { await page.waitForFunction(() => __k.story.debug.S.lock <= 0 && __k.story.debug.W.routes.canTravel(), { timeout: 30000 });
    await page.tap('#pauseBtn'); await page.waitForSelector('#dirBtn', { visible: true }); await page.tap('#dirBtn'); await page.waitForSelector('#play-' + name, { visible: true, timeout: 20000 }); await page.tap('#play-' + name);
    await page.waitForFunction(n => __k.story.debug.W.games.active === n && __k.story.debug.W.routes.built, { timeout: 60000 }, name); await frames(12);
    if (name === 'tusu') for (const i of [1, 2, 3]) { await page.tap('#gatherPads button:nth-child(' + i + ')'); await frames(3); } // the tower with all three tiers on it
    const i = name === 'baha' ? await scan() : await info(); within(name, i); check(i.tris <= TRIS, `${name}: ${i.tris} triangles (limit ${TRIS})`);
    await page.screenshot({ path: `tests/out/c-${name}.jpg`, type: 'jpeg', quality: 70 });
    await page.evaluate(() => { const d = __k.story.debug; d.W.games.stop(); d.W.routes.travel(1); }); await arrived(1); };
  await page.waitForFunction(() => __k.crowd.length > 0, { timeout: 90000 }); // the villagers' models are in: the other villages' people are counted
  await page.evaluate(() => { const d = __k.story.debug; __k.game.p.pos.set(0, 0, 13); d.S.dlg = null; document.getElementById('dlg').hidden = true; d.snapCam(); }); await frames(5);
  await page.setViewport({ width: 780, height: 390, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true }); await frames(5); // held sideways, as the app is: the wider view holds more
  await village('river', 3); await village('hill', 4); await page.evaluate(() => __k.story.debug.W.routes.travel(1)); await arrived(1);
  for (const g of ['baha', 'karam', 'tusu']) await stage(g);
  // back home, the same view as before must cost what it did: nothing of the other villages is left in it
  await page.setViewport({ width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await frames(5);
  await page.evaluate(() => { const d = __k.story.debug; __k.game.p.pos.set(0, 0, 13); d.S.camYaw = 0; d.snapCam(); }); await sleep(1500); within('edge', await info()); }
// Indoors and in the River and Hill villages nothing of the home village can be seen, and since 18 Dec none of it is drawn (awayHide in
// index.html; before: indoors 53 draws on a budget phone, 73 on a mid one with the grass's 118,800 triangles). Proof that nothing you
// could see went with it: the same frame drawn with the hiding off and on is the same picture to the pixel, looking every way.
async function away(pg, q, max) {
  // Both pictures end where the haze is complete (30 Dec: one open valley): of what stands beyond it only a pale outline was ever there to see.
  const pic = () => pg.evaluate(() => { const c = __k.awayCull, C = __k.camera, end = C.far; C.far = Math.min(end, __k.scene.fog.far); C.updateProjectionMatrix(); const r = __k.renderer, d = __k.story.debug, out = { same: 0, was: 0, now: 0, tris: 0, trisWas: 0, n: 0 };
    for (let k = 0; k < 4; k++) { d.S.camYaw = k * Math.PI / 2 + 0.3; d.snapCam(); __k.scene.updateMatrixWorld(true); __k.farCull.t = 0; __k.draw(); __k.farCull.t = performance.now() + 1e9; /* the far-things tick (every 280 ms) must not fall between the two pictures */
      c.off = true; __k.draw(); const a = r.domElement.toDataURL(), ca = r.info.render.calls, ta = r.info.render.triangles; c.off = false; c.area = 0; __k.draw(); const b = r.domElement.toDataURL();
      if (a !== b && !out.bad) { c.off = true; __k.draw(); const a2 = r.domElement.toDataURL(); c.off = false; c.area = 0; __k.draw(); out.bad = { a, b, steady: a === a2 && b === r.domElement.toDataURL() }; } /* steady = each of the two draws the same picture again: then something hidden is really missing; if not, the drawing itself is not repeatable */
      out.n++; if (a === b && a.length > 3000) out.same++; out.was = Math.max(out.was, ca); out.now = Math.max(out.now, r.info.render.calls); out.trisWas = Math.max(out.trisWas, ta); out.tris = Math.max(out.tris, r.info.render.triangles); }
    __k.farCull.t = 0; C.far = end; C.updateProjectionMatrix(); return out; });
  const there = id => pg.waitForFunction(id => __k.story.area() === id && (id < 3 || __k.story.debug.W.routes.built) && __k.story.debug.S.lock <= 0 && (id !== 2 || __k.game.p.pos.y < -10) && (id !== 1 || __k.game.p.pos.y > -10) && document.getElementById('fade').style.opacity !== '1', { timeout: 30000 }, id);
  const see = async (name, budget) => { const o = await pic();
    if (o.bad) { for (const k of ['a', 'b']) fs.writeFileSync(`tests/out/away-${q}-${name}-${k}.png`.replace(/ /g, '_'), Buffer.from(o.bad[k].split(',')[1], 'base64')); console.log(`     pictures saved; ${o.bad.steady ? 'each one repeats: something visible was left out' : 'the same draw does not repeat itself'}`); }
    check(o.same === o.n, `${q} ${name}: the picture is the same to the pixel with the home village left out (${o.same} of ${o.n} views)`);
    check(o.now <= budget && o.now < o.was, `${q} ${name}: ${o.now} draw calls (were ${o.was}; budget ${budget}), ${o.tris} triangles (were ${o.trisWas})`); };
  await pg.evaluate(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; __k.game.p.pos.set(0, 0, 13); d.snapCam(); });
  await pg.evaluate(() => __k.story.debug.enterHouse()); await there(2); await sleep(900); await see('indoors', max.indoors);
  await pg.evaluate(() => __k.story.debug.leaveHouse()); await there(1); await sleep(900);
  { const o = await pic(); check(o.now <= o.was && o.same === o.n, `${q}: at home nothing you could see is left out (${o.now} draw calls, ${o.was} with the stretches of the valley beyond the haze)`); }
  { // what fills the screen is drawn after every other solid thing (30 Dec: the valley's grass was painted under the home ground, a fifth of the frame for nothing)
    const o = await pg.evaluate(() => { const r = __k.renderer, was = r.renderBufferDirect, seen = []; r.renderBufferDirect = function (c, s, g, m, o, gr) { if (c === __k.camera && !m.transparent) seen.push(o.name); return was.call(r, c, s, g, m, o, gr); }; __k.draw(); r.renderBufferDirect = was; return seen; });
    check(o.length > 8 && o.slice(-2).join() === 'ground,sky', `${q}: the ground (home and valley in one) and the sky are drawn last of ${o.length} solid things (${o.slice(-2).join(', ')})`); }
  await pg.waitForFunction(() => __k.story.debug.W.routes.canTravel(), { timeout: 30000 });
  for (const [id, name] of [[3, 'River village'], [4, 'Hill village']]) {
    await pg.evaluate(id => __k.story.debug.W.routes.travel(id), id);
    await there(id);
    await sleep(600);
    // #17 budgets the complete, multi-material village. Compare identical frames before and after culling.
    await see(name, id === 3 ? BUDGET.river : BUDGET.hill);
    // Keep the performance branch's original workload and budgets too, with the same player, sky and camera.
    await pg.evaluate(mountReference, id);
    try { await see(name + ' (single-mesh reference)', max.away); }
    finally { await pg.evaluate(() => window.restoreVillage()); }
    await pg.evaluate(() => __k.story.debug.W.routes.travel(1));
    await there(1); await sleep(400);
  }
  { const o = await pic(); check(o.now <= o.was && o.same === o.n, `${q}: back home everything is drawn again (${o.now} draw calls)`); }
}
// `away`: 12 and 16 until 30 Dec, when a village stood alone in empty grass; now the open valley (trees, stones, fields, river, hills) lies round it and is in the picture
await away(page, 'budget', { indoors: 44, away: 30 });
{ const p2 = await browser.newPage(); p2.on('pageerror', e => logs.push(e.message)); await p2.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' });
  await p2.evaluateOnNewDocument(() => { localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); });
  await p2.goto('http://127.0.0.1:8791/?debug&q=mid', { waitUntil: 'domcontentloaded' }); await p2.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), { timeout: 90000 });
  await p2.evaluate(() => document.getElementById('startBtn').click()); await p2.waitForFunction(() => __k.game.mode === 'story' && __k.story.debug.S.lock <= 0 && !__k.story.debug.W.routes.stub, { timeout: 60000 }); await sleep(1500);
  await away(p2, 'mid phone', { indoors: 50, away: 44 }); await p2.close(); }
check(!logs.length, 'no page errors ' + logs.join(' | ')); await finish(browser);
