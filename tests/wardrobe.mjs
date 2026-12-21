// The wardrobe (public/wardrobe.js): the player's look. Opened from the home screen and the pause menu with real touches;
// the 3D character in the picture turns under a finger; a new player has real choices and sees how the rest is earned;
// the look is saved and comes back after a reload; an old save keeps its look and its shirt; one mesh and no extra draw
// call whatever is worn; phone upright, phone on its side in Hindi, laptop with keys.
//   node tests/wardrobe.mjs     (static server on 8791; SLOW=90 for a slow machine)
import puppeteer from 'puppeteer';
import fs from 'fs'; fs.mkdirSync('tests/out', { recursive: true });
import { check, finish, realErrors, SW } from './check.mjs';
const SLOW = +process.env.SLOW || 0;
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const logs = [];
const PHONE = 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile', DESK = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36';
const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
async function open({ w = 390, h = 780, story = null, meta = null, best = 0, lang = 'en', query = 'debug&fest&q=low' } = {}) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); page.setDefaultNavigationTimeout(120000); page.on('pageerror', e => logs.push(e.message));
  const phone = w < 1000; await page.emulate({ viewport: { width: w, height: h, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone }, userAgent: phone ? PHONE : DESK });
  await page.evaluateOnNewDocument((story, meta, best, lang, SLOW) => {
    if (!sessionStorage.getItem('wd-seeded')) { sessionStorage.setItem('wd-seeded', '1'); localStorage.setItem('khuntau-seen-tips', '1'); if (story) localStorage.setItem('khuntau-story', JSON.stringify(story)); if (meta) localStorage.setItem('khuntau-meta', JSON.stringify(meta)); if (best) localStorage.setItem('khuntau-best', String(best)); localStorage.setItem('khuntau-lang', lang); }
    navigator.sendBeacon = (u, b) => { (b && b.text ? b.text() : Promise.resolve(String(b))).then(t => (window.__beacons = window.__beacons || []).push(u + ' ' + t)); return true; };
    if (SLOW) { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(t => { const e = performance.now() + SLOW; while (performance.now() < e); f(t); }); } // a machine that draws about nine frames a second
    addEventListener('DOMContentLoaded', () => { const b = document.getElementById('startBtn'), mark = () => { if (!window.__playAt && !b.disabled) window.__playAt = performance.now(); }; new MutationObserver(mark).observe(b, { attributes: true }); mark(); });
  }, story, meta, best, lang, SLOW);
  const ev = (f, ...a) => page.evaluate(f, ...a), until = (f, ms = 40000, ...a) => page.waitForFunction(f, { timeout: ms * (SLOW ? 3 : 1), polling: 60 }, ...a).then(() => true, () => false);
  const ready = async () => { await page.waitForFunction(() => window.__k && document.getElementById('startBtn').dataset.village === 'ready', { timeout: 180000 }); };
  await page.goto('http://127.0.0.1:8791/?' + query, { waitUntil: 'domcontentloaded' }); await ready();
  const frames = (n = 3) => page.evaluate(n => new Promise(r => { const f0 = __k.renderer.info.render.frame; (function w() { __k.renderer.info.render.frame - f0 >= n ? r() : requestAnimationFrame(w); })(); }), n); // the game has drawn n frames
  const wframes = (n = 3) => page.evaluate(n => new Promise(r => { const u = __k.wardrobe.debug.ui, f0 = u.frames || 0; (function w() { (u.frames || 0) - f0 >= n ? r() : requestAnimationFrame(w); })(); }), n); // the wardrobe has drawn n pictures
  const shown = (sel) => ev((sel) => { const e = document.querySelector(sel); if (!e || e.hidden) return false; const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden'; }, sel);
  const inside = (sel) => ev((sel) => [...document.querySelectorAll(sel)].every(e => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.width > 10; }), sel);
  const isOpen = () => until(() => __k.wardrobe && __k.wardrobe.isOpen() && (__k.wardrobe.debug.ui.frames || 0) > 2);
  // what the picture shows: is somebody standing in the middle (the middle differs from the edge), and a number that changes when the picture does
  const pic = () => ev(() => { const c = document.querySelector('.wd-cv'), x = c.getContext('2d'), W = c.width, H = c.height, d = x.getImageData(0, 0, W, H).data; let diff = 0, n = 0, sig = 0;
    for (let y = Math.floor(H * 0.2); y < H * 0.85; y += 4) { const e = (y * W + 3) * 4; for (let xx = Math.floor(W * 0.4); xx < W * 0.6; xx += 4) { const i = (y * W + xx) * 4; diff += Math.abs(d[i] - d[e]) + Math.abs(d[i + 1] - d[e + 1]) + Math.abs(d[i + 2] - d[e + 2]); n++; } }
    for (let y = 0; y < H; y += 3) for (let xx = 0; xx < W; xx += 3) { const i = (y * W + xx) * 4; sig = (sig * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 1000003; }
    return { diff: diff / n, sig, w: W, h: H }; });
  const tab = async (i) => { const sel = `.wd-tabs button:nth-child(${i + 1})`; if (phone) await page.tap(sel); else await page.click(sel); await until((i) => __k.wardrobe.debug.ui.tab === i, 5000, i); };
  // tap one choice like a thumb would: bring it into the list's view first
  const pick = async (f, v) => { const sel = `.wd-opts button[data-f="${f}"][data-v="${v}"]`; await ev((sel) => document.querySelector(sel).scrollIntoView({ block: 'center' }), sel); if (phone) await page.tap(sel); else await page.click(sel); await wframes(2); };
  const look = () => ev(() => ({ ...__k.wardrobe.debug.ui.L }));
  const body = () => ev(() => { const p = __k.player, g = p.body.geometry; let sk = 0, m = 0; p.wrap.traverse(o => { if (o.isSkinnedMesh) sk++; if (o.isMesh && o.visible) m++; });
    const part = n => g.userData.parts.find(q => q.name === n), col = n => { const q = part(n); if (!q) return null; const c = g.attributes.color; return '#' + new __k.THREE.Color(c.getX(q.start), c.getY(q.start), c.getZ(q.start)).getHexString(); };
    return { kind: p.kind || 'man', verts: g.attributes.position.count, tris: g.index.count / 3, dressed: !!g.userData.dressed, skinned: sk, meshes: m, parts: g.userData.parts.map(q => q.name), skin: col('Skin'), shirt: col('Shirt'), hair: col('Hair'), sari: col('Sari'), border: col('SariBorder'), cloth: col('XCloth'), gamchha: col('Gamchha'), inScene: (() => { let o = p.wrap; while (o.parent) o = o.parent; return o === __k.scene; })(), vis: p.wrap.visible }; });
  const village = async () => {
    await ev(() => document.getElementById('startBtn').click());
    check(await until(() => __k.game.mode === 'story' && document.querySelector('#dayCard.show:not([hidden])'), 60000),
      'the first-day painting is ready before controlling the player');
    await page.tap('#dayCard');
    check(await until(() => document.getElementById('dayCard').hidden, 6000), 'the opening card releases the controls');
    await frames(20); await ev(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; d.S.mode = 'walk'; d.S.lock = 0; }); await frames(5); };
  const pause = async () => { await ev(() => document.getElementById('pauseBtn').click()); await until(() => !document.getElementById('pauseScreen').hidden); };
  const beacons = () => ev(() => (window.__beacons || []).join(' '));
  const asked = () => ev(() => performance.getEntriesByType('resource').filter(e => /wardrobe\.js/.test(e.name)).map(e => e.startTime));
  return { page, ctx, ev, until, ready, frames, wframes, shown, inside, isOpen, pic, tab, pick, look, body, village, pause, beacons, asked, phone };
}
const shot = (P, name) => P.page.screenshot({ path: `tests/out/wardrobe-${name}.jpg`, type: 'jpeg', quality: 80 });

{ // ---- a new player on a phone: opens it from the home screen, has real choices, sees how the rest is earned ----
  const P = await open(), { page, ev, until } = P;
  await P.frames(30);
  check((await P.asked()).length === 0, 'a new player: wardrobe.js is not fetched until it is asked for');
  const plain = await P.body();
  check(plain.kind === 'man' && !plain.dressed && plain.skinned === 1, `before: the player as he always was (one skinned mesh, ${plain.verts} points, shirt ${plain.shirt})`);
  if (await P.shown('#moreBtn')) await page.tap('#moreBtn');
  check(await P.shown('#lookBtn') && await P.inside('#lookBtn'), 'home: the Wardrobe button is on the shirt row, on screen');
  check(await ev(() => { const a = document.getElementById('lookBtn').getBoundingClientRect(), b = document.getElementById('shirts').getBoundingClientRect(); return Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) < 6 && a.left >= b.right; }), 'it shares the row of the shirt dots: no new row on the home screen');
  await page.tap('#lookBtn');
  check(await P.isOpen(), 'a tap opens the wardrobe');
  check(await ev(() => document.getElementById('startScreen').hidden) && await P.inside('#wardrobe .wd-panel') && await P.inside('#wardrobe button'), 'the home screen is gone under it; the panel and every button are on screen');
  const p0 = await P.pic();
  check(p0.diff > 12 && p0.w > 200, `the picture shows the character (middle differs from the edge by ${p0.diff.toFixed(0)}; ${p0.w}x${p0.h})`);
  check(await ev(() => { const s = __k.wardrobe.debug.studio(); let o = __k.player.wrap; while (o.parent) o = o.parent; return o === s.s && __k.player.body.isSkinnedMesh; }), "it is the player's own 3D body in the picture, not a drawing");
  await shot(P, 'phone-open');
  // drag to turn
  { const y0 = await ev(() => __k.wardrobe.debug.ui.yaw), b = await ev(() => { const r = document.querySelector('.wd-stage').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const t = await page.touchscreen.touchStart(b.x - 60, b.y); for (let i = 1; i <= 8; i++) await t.move(b.x - 60 + i * 15, b.y + (i % 2)); await t.end(); await P.wframes(3);
    const y1 = await ev(() => __k.wardrobe.debug.ui.yaw), p1 = await P.pic(), ry = await ev(() => __k.player.wrap.rotation.y);
    check(y1 - y0 > 1 && Math.abs(ry - y1) < 1e-6 && p1.sig !== p0.sig, `a finger dragged across the picture turns the character (${y0.toFixed(2)} -> ${y1.toFixed(2)} rad) and the picture changes`);
    await shot(P, 'phone-turned'); }
  // pinch to look closer
  { const b = await ev(() => { const r = document.querySelector('.wd-stage').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const a = await page.touchscreen.touchStart(b.x - 30, b.y), c = await page.touchscreen.touchStart(b.x + 30, b.y); for (let i = 1; i <= 6; i++) { await a.move(b.x - 30 - i * 10, b.y); await c.move(b.x + 30 + i * 10, b.y); } await a.end(); await c.end(); await P.wframes(3);
    check(await ev(() => __k.wardrobe.debug.ui.zoom > 1.5), 'two fingers spread on the picture bring the face closer'); await shot(P, 'phone-close');
    await ev(() => { __k.wardrobe.debug.ui.zoom = 1; }); }
  // choices from the start, and locks that say how
  const counts = await ev(() => { const out = {}; const W = __k.wardrobe.debug, S = W.stats(); for (const f of W.FIELDS) { let free = 0; for (let v = 0; v <= W.MAX[f]; v++) if (W.earned(f, v, S)) free++; out[f] = [free, W.MAX[f] + 1]; } return out; });
  const freeN = Object.values(counts).reduce((a, c) => a + c[0], 0), allN = Object.values(counts).reduce((a, c) => a + c[1], 0);
  check(counts.m[0] === 2 && counts.sk[0] === 5 && counts.hc[0] === 4 && counts.hs[0] === 3 && counts.cp[0] >= 3 && counts.nk[0] >= 4 && freeN >= 34 && freeN < allN, `a new player may wear ${freeN} of the ${allN} things at once (body 2, skin 5, hair colours 4, hair 3, cloth worn ${counts.cp[0]} ways…); the rest is earned`);
  check(counts.top[0] === 1, 'the shirts keep their levels: a new player has the first one');
  await P.tab(2);
  check(await ev(() => document.querySelectorAll('.wd-opts button[data-f="top"]').length === 6 && document.querySelectorAll('.wd-opts button[data-f="top"].wd-lock').length === 5), 'clothes: six shirt colours, five still locked at level 1');
  await P.pick('top', 3);
  check(await ev(() => /level 5/i.test(document.querySelector('.wd-note').textContent) && document.querySelector('.wd-note').classList.contains('warn')) && (await P.look()).top === 0, `a locked colour says how it is earned ('${await ev(() => document.querySelector('.wd-note').textContent)}') and is not put on`);
  await P.tab(3); await P.pick('cp', 2);
  check(await ev(() => /festival day/i.test(document.querySelector('.wd-note').textContent)) && (await P.look()).cp === 0, 'the head cloth: earned by keeping a festival day');
  await shot(P, 'phone-locked');
  await P.pick('cp', 1); let b = await P.body();
  check(b.dressed && b.skinned === 1 && b.parts.includes('XCloth') && b.cloth === '#c8372d' && b.verts > plain.verts, `the cloth over the shoulder goes on: still one skinned mesh (${plain.verts} -> ${b.verts} points)`);
  await P.pick('cc', 1); b = await P.body(); check(b.cloth === '#f1ead9', 'and takes the colour tapped');
  await ev(() => { __k.wardrobe.debug.ui.yaw = 0.5; }); await P.wframes(3); await shot(P, 'phone-man');
  // the other body
  await P.tab(0); await P.pick('m', 1); await until(() => __k.player.kind === 'woman');
  b = await P.body();
  check(b.kind === 'woman' && b.skinned === 1 && b.parts.includes('Sari') && b.sari === '#f3ede2' && b.border === '#c8372d', `Woman: the player is the woman now, in a sari of the shirt's colour with a red border (${b.sari}, ${b.border})`);
  await P.pick('sk', 3); b = await P.body(); check(b.skin === '#5e3a22', 'skin: the tone tapped');
  await P.tab(1); await P.pick('hc', 1); await P.pick('hs', 1); await P.pick('fl', 1); b = await P.body();
  check(b.hair === '#2e1c10' && b.parts.includes('XHair') && b.parts.includes('XFlower') && b.skinned === 1, 'hair: its colour, a bun and white flowers, all in the one mesh');
  await P.pick('fl', 2); check((await P.look()).fl === 1 && await ev(() => /festival/i.test(document.querySelector('.wd-note').textContent)), 'marigolds wait for three festival days');
  await ev(() => { __k.wardrobe.debug.ui.yaw = 2.5; }); await P.wframes(3); await shot(P, 'phone-woman-back');
  await P.pick('hs', 2);
  check((await P.body()).verts > b.verts && await ev(() => __k.wardrobe.shareLook()[4] === '2'), 'the braid has its own shape and survives the room code');
  await shot(P, 'phone-braid');
  await P.pick('hs', 1);
  // the pose button
  await page.tap('.wd-pose'); await P.wframes(2); const walk = await ev(() => __k.player.curName); await page.tap('.wd-pose'); await P.wframes(8); const run = await ev(() => __k.player.curName);
  check(walk === 'Walk' && run === 'Run', 'the pose button: stand, walk, run'); await shot(P, 'phone-woman-run');
  await page.tap('.wd-done');
  check(await until(() => !__k.wardrobe.isOpen() && !document.getElementById('startScreen').hidden), 'Done: back on the home screen');
  b = await P.body();
  check(b.inScene && b.kind === 'woman' && b.dressed, 'the player stands in the world again, dressed');
  const saved = await ev(() => JSON.parse(localStorage.getItem('khuntau-meta')).look);
  check(typeof saved === 'string' && /^1[0-9a-z]{15}$/.test(saved) && saved[1] === '1' && saved[4] === '1', `saved on the phone as a short code (${saved})`);
  // The game batches events after five quiet seconds. On slow renderers the pose
  // tap and the body change can arrive in separate batches.
  const events = ['look.open', 'look.set', 'look.woman', 'look.locked', 'look.pose'];
  await until(keys => keys.every(k => (window.__beacons || []).some(body => body.includes(k))), 9000, events);
  const sent = await P.beacons(), missing = events.filter(k => !sent.includes(k));
  check(!missing.length, 'counted: ' + events.join(', ') + (missing.length ? ' (missing ' + missing.join(', ') + ')' : ''));
  // she plays: into the village, a few steps, the pause menu's Wardrobe button
  await P.village(); b = await P.body();
  check(b.kind === 'woman' && b.inScene && b.vis, 'PLAY: she walks into the village as she was dressed');
  { const p0 = await ev(() => __k.game.p.pos.toArray()), t = await page.touchscreen.touchStart(90, 600); await t.move(90, 560); await t.move(96, 520);
    await until((p0) => Math.hypot(__k.game.p.pos.x - p0[0], __k.game.p.pos.z - p0[2]) > 0.5, 20000, p0); const an = await ev(() => __k.player.curName); await t.end();
    const p1 = await ev(() => __k.game.p.pos.toArray()); check(Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) > 0.5 && /Walk|Run/.test(an), `the stick walks her (${an})`); }
  await ev(() => { const d = __k.story.debug; if (d.S.inside) { d.S.inside = false; d.W.room.visible = false; } __k.game.p.pos.set(3, 0, 17); d.snapCam && d.snapCam(); }); await P.frames(6);
  // Both real seats use the same shape for the player and for friends. The feet keep moving
  // with each pedal while no hidden knee triangles can poke through the cloth.
  for (const [i, name] of ['cycle', 'motorcycle'].entries()) {
    const before = await P.body();
    await ev(i => {
      const { W, S } = __k.story.debug, p = __k.game.p;
      p.pos.copy(W.rides.fleet[i].mesh.position);
      W.rides.action(p.pos).go();
      W.rides.current.angle = 2.86; S.camYaw = p.yaw + 1.38; S.lookT = 1e8; __k.story.debug.snapCam();
    }, i);
    await P.frames(4);
    check(await ev(() => {
      const pl = __k.player, g = pl.body.geometry, K = __k.wardrobe.debug.kits.woman;
      const border = K.part('SariBorder'), legs = new Set(['LowerLegL', 'LowerLegR'].map(K.bi));
      const ids = new Set(g.index.array);
      const knees = K.pos.map((v, j) => legs.has(K.dom[j]) && v.clone().sub(K.hips).dot(K.up) > -.5 * K.T && K.inPart(K.part('Skin'), j) ? j : -1).filter(j => j !== -1);
      if (!knees.length || knees.some(j => ids.has(j))) return false;
      for (let j = border.start; j < border.start + border.count; j++) {
        const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
        if (!legs.has(si.getZ(j)) || !legs.has(si.getW(j)) || sw.getZ(j) + sw.getW(j) < .999) return false;
      }
      const saved = g.uuid;
      __k.story.debug.W.rides.pose();
      return saved === pl.body.geometry.uuid;
    }) && (await P.body()).skinned === 1, name + ': no knee pokes through and both shins carry the border without rebuilding it each frame');
    await shot(P, 'sari-' + name);
    await ev(() => __k.story.debug.W.rides.action(__k.game.p.pos).go());
    await P.frames(3);
    check((await P.body()).tris === before.tris && await ev(() => !__k.player.onSaddle), name + ': parking restores the complete walking mesh');
  }
  await P.pause();
  // no extra draw call: the same paused view, plain and dressed
  const calls = async () => { await P.frames(3); return ev(() => ({ c: __k.renderer.info.render.calls, t: __k.renderer.info.render.triangles })); };
  const dressedCalls = await calls(), keep = await ev(() => __k.meta.look);
  await ev(() => { __k.meta.look = '1100000000001100'; __k.wardrobe.dressPlayer(); }); const plainW = await calls();
  await ev(() => { __k.meta.look = undefined; __k.wardrobe.dressPlayer(); }); const plainM = await calls();
  await ev(() => { __k.meta.look = '1000000101101100'; __k.wardrobe.dressPlayer(); }); const dressedM = await calls();
  await ev((k) => { __k.meta.look = k; __k.wardrobe.dressPlayer(); }, keep); await P.frames(2);
  check(dressedCalls.c === plainW.c && plainM.c === dressedM.c && plainM.c === plainW.c, `draw calls in the same paused village view: plain man ${plainM.c}, dressed man ${dressedM.c}, plain woman ${plainW.c}, dressed woman ${dressedCalls.c} (triangles ${plainM.t} / ${dressedM.t} / ${plainW.t} / ${dressedCalls.t})`);
  check(await P.shown('#wardBtn') && await P.inside('#wardBtn') && await P.inside('#photoBtn'), 'the pause menu has a Wardrobe button beside Photo, on screen');
  await page.tap('#wardBtn'); check(await P.isOpen() && await ev(() => document.getElementById('pauseScreen').hidden), 'it opens from the pause menu, the pause card steps aside');
  await P.tab(0); await P.pick('m', 0); await until(() => (__k.player.kind || 'man') === 'man'); b = await P.body();
  check(b.kind === 'man' && b.parts.includes('XCloth') && b.cloth === '#f1ead9', 'back to the man: he still has the cloth he was given (each body keeps its things)');
  await page.tap('.wd-done'); check(await until(() => !__k.wardrobe.isOpen() && !document.getElementById('pauseScreen').hidden && __k.game.mode === 'paused'), 'Done: the pause card is back, the game still paused');
  await ev(() => document.getElementById('resumeBtn').click()); await until(() => __k.game.mode === 'story'); await P.frames(5); b = await P.body();
  check(b.kind === 'man' && b.inScene && b.vis, 'Resume: he stands in the village');
  // saved for good: a reload
  await ev(() => { __k.meta.look = '1131100110001110'; localStorage.setItem('khuntau-meta', JSON.stringify(__k.meta)); }); // the woman of before
  await page.reload({ waitUntil: 'domcontentloaded' }); await P.ready();
  check(await until(() => __k.wardrobe && __k.player.kind === 'woman' && __k.player.body.geometry.userData.dressed, 30000), 'after a reload the look comes back by itself');
  b = await P.body(); check(b.skin === '#5e3a22' && b.hair === '#2e1c10' && b.parts.includes('XHair') && b.parts.includes('XFlower'), 'skin, hair, bun and flowers as she left them');
  { const a = await P.asked(), at = await ev(() => window.__playAt); check(a.length === 1 && a[0] > at, `wardrobe.js was fetched after PLAY was ready (asked at ${Math.round(a[0])} ms, PLAY ready at ${Math.round(at)} ms)`); }
  // a round at the khunt as her
  await ev(() => document.getElementById('quickBtn').click()); await until(() => __k.game.mode === 'play', 30000); await P.frames(10); b = await P.body();
  check(b.kind === 'woman' && b.inScene && b.vis && await ev(() => !!__k.player.hide && __k.player.hide.visible), 'a quick round at the khunt: she is in the ring with the hide in her hand');
  await ev(() => { __k.game.p.pos.set(0, 0, 6); }); await P.frames(8); await shot(P, 'phone-ring');
  await P.ctx.close();
}

{ // ---- an old save: level 3 with the green shirt, no look saved ----
  const P = await open({ meta: { pid: 'wardrobe0tester1', xp: 200, streak: 2, bestStreak: 2, lastDay: '', day: '', cnt: {}, done: {}, shirt: 2 }, story: { ch: 3, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, fest: { day: 2, on: '', fin: 0, seen: 0 }, seen: { nest: 1, cat: 1, dogs: 1 } }, best: 7 }), { page, ev, until } = P;
  await P.frames(30); let b = await P.body();
  const lvl = await ev(() => __k.wardrobe ? 0 : 1);
  check(b.kind === 'man' && !b.dressed && b.shirt === '#3f8a4f' && (await P.asked()).length === 0 && lvl === 1, `an old save loads as it was: the man, the Sal green shirt (${b.shirt}), nothing of the wardrobe fetched`);
  await page.tap('#lookBtn'); check(await P.isOpen(), 'the wardrobe opens for it');
  const L = await P.look(); check(L.m === 0 && L.top === 2 && L.cp === 0 && L.sk === 0, 'it starts from the look he has: shirt 3 of 6, cloth round the neck');
  b = await P.body(); check(!b.dressed && b.shirt === '#3f8a4f' && b.gamchha === '#c8372d', 'opening changes nothing about him');
  const st = await ev(() => __k.wardrobe.debug.stats()); check(st.days === 1 && st.finds === 3 && st.best === 7 && st.lvl >= 3, `what he has done counts: level ${st.lvl}, best ${st.best}, ${st.days} festival day kept, ${st.finds} things found`);
  await P.tab(3); await P.pick('cp', 2); b = await P.body(); check((await P.look()).cp === 2 && b.parts.includes('XCloth') && !b.gamchha === false, 'one festival day kept: the cloth may be tied round the head');
  await P.pick('ck', 1); check((await P.look()).ck === 1, 'three things found: the striped cloth');
  await P.pick('wf', 1); check((await P.look()).wf === 0 && await ev(() => /2 festival days/.test(document.querySelector('.wd-note').textContent)), 'the waist fold still waits for a second festival day');
  await P.tab(2); await P.pick('top', 1); b = await P.body(); check(b.shirt === '#ffb347' && await ev(() => __k.meta.shirt === 1), 'a shirt colour he has earned goes on, and is the shirt the game knows (meta.shirt)');
  await P.pick('top', 3); check((await P.look()).top === 1, 'level 5\'s shirt stays locked at level 3');
  await P.pick('vs', 1); await P.pick('lo', 1); await ev(() => { __k.wardrobe.debug.ui.yaw = 0.6; }); await P.wframes(3); await shot(P, 'old-save');
  await page.tap('.wd-done'); await until(() => !__k.wardrobe.isOpen());
  check(await ev(() => document.querySelectorAll('#shirts button')[1].classList.contains('on') && !document.querySelectorAll('#shirts button')[2].classList.contains('on')), 'home: the shirt dots show the new shirt');
  await ev(() => document.querySelectorAll('#shirts button')[2].click()); await P.frames(3); b = await P.body();
  check(b.shirt === '#3f8a4f' && b.parts.includes('XCloth') && b.dressed, 'a tap on a shirt dot still changes the shirt, and the rest of the look stays on');
  // a save that claims more than was earned (edited, or restored from elsewhere)
  await ev(() => { __k.meta.look = '1000064041111105'; __k.wardrobe.dressPlayer(); }); const m = await ev(() => __k.wardrobe.debug.mine());
  check(m.lo === 0 && m.ed === 0 && m.cc === 0 && m.wf === 0 && m.cp === 0 && m.ck === 1 && m.vs === 1, 'a saved look with things not earned: those go back to plain, the earned ones stay ' + JSON.stringify(m));
  await ev(() => { __k.meta.look = 'zz<script>'; __k.wardrobe.dressPlayer(); }); b = await P.body(); check(b.kind === 'man' && !b.dressed, 'a broken code is the plain look, not an error');
  await P.ctx.close();
}

{ // ---- a phone on its side, in Hindi, everything earned ----
  const P = await open({ w: 780, h: 390, lang: 'hi', meta: { pid: 'wardrobe0tester2', xp: 99999, cnt: {}, done: {}, shirt: 5, look: '1021001211101100' }, story: { ch: 5, w: 1, kh: 1, fest: { day: 5, on: today(), fin: 1, seen: 0 }, seen: { nest: 1, kite: 1, tortoise: 1, cat: 1, toy: 1, honey: 1, couple: 1, dogs: 1 } }, best: 40 }), { page, ev, until } = P;
  check(await until(() => __k.wardrobe && __k.player.body.geometry.userData.dressed, 30000), 'landscape: the saved look is on');
  await page.tap('#lookBtn'); check(await P.isOpen(), 'landscape: it opens');
  check(await P.inside('#wardrobe .wd-panel') && await P.inside('#wardrobe .wd-stage') && await P.inside('#wardrobe .wd-done, #wardrobe .wd-pose, #wardrobe .wd-tabs button'), 'the picture and the panel sit side by side, all on screen');
  const p0 = await P.pic(); check(p0.diff > 12, `the character is in the picture (${p0.diff.toFixed(0)})`);
  const latin = []; for (let i = 0; i < 4; i++) { await P.tab(i); latin.push(...await ev(() => (document.getElementById('wardrobe').innerText.match(/[A-Za-z]{3,}/g) || []).concat([...document.querySelectorAll('#wardrobe [aria-label]')].flatMap(e => e.getAttribute('aria-label').match(/[A-Za-z]{3,}/g) || [])))); if (i === 3) await shot(P, 'land-hindi'); }
  check(latin.length === 0, 'Hindi: no English word on any of the four tabs, button names included ' + latin.slice(0, 6).join(','));
  check(await ev(() => document.querySelectorAll('.wd-lock').length === 0), 'everything earned: no lock left');
  // the last row of the longest tab can be reached and tapped
  await P.tab(3); await P.pick('wf', 1); await P.pick('cc', 4); const b = await P.body();
  check((await P.look()).wf === 1 && b.parts.includes('XFold') && b.cloth === '#e8b33c', 'the last row of the longest tab is reached by scrolling and tapped (waist fold; gold cloth)');
  await P.tab(1); await P.pick('hs', 1); await ev(() => { __k.wardrobe.debug.ui.yaw = -0.7; __k.wardrobe.debug.ui.zoom = 1.5; }); await P.wframes(3); await shot(P, 'land-man');
  await P.pick('hs', 2);
  check((await P.look()).hs === 2 && (await P.body()).skinned === 1, 'new hair on the phone in Hindi, with the head cloth');
  await shot(P, 'land-swept');
  await ev(() => window.__appBack()); check(await until(() => !__k.wardrobe.isOpen() && !document.getElementById('startScreen').hidden), "the phone's back button closes it");
  await P.ctx.close();
}

{ // ---- a laptop: mouse and keys ----
  const P = await open({ w: 1280, h: 720, meta: { pid: 'wardrobe0tester3', xp: 99999, cnt: {}, done: {}, shirt: 0 }, story: { ch: 5, w: 1, kh: 1, fest: { day: 5, on: today(), fin: 1, seen: 0 }, seen: { nest: 1, kite: 1, tortoise: 1, cat: 1, toy: 1, honey: 1 } }, best: 40 }), { page, ev, until } = P;
  await P.frames(10); check(await P.shown('#lookBtn'), 'laptop: the Wardrobe button is on the home screen'); await page.click('#lookBtn'); check(await P.isOpen(), 'a click opens it');
  check(await P.inside('#wardrobe .wd-panel') && await P.inside('#wardrobe button'), 'all of it on screen');
  const y0 = await ev(() => __k.wardrobe.debug.ui.yaw); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await P.wframes(2);
  check(await ev((y0) => __k.wardrobe.debug.ui.yaw - y0 > 0.3, y0), 'the arrow keys turn the character');
  { const b = await ev(() => { const r = document.querySelector('.wd-stage').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }); await page.mouse.move(b.x, b.y); const y1 = await ev(() => __k.wardrobe.debug.ui.yaw); await page.mouse.down(); await page.mouse.move(b.x + 120, b.y, { steps: 6 }); await page.mouse.up(); await page.mouse.wheel({ deltaY: -400 }); await P.wframes(3);
    check(await ev((y1) => __k.wardrobe.debug.ui.yaw - y1 > 1 && __k.wardrobe.debug.ui.zoom > 1.05, y1), 'the mouse drags it round; the wheel comes closer'); }
  check(await ev(() => {
    const cam = __k.wardrobe.debug.studio().cam, m = cam.projectionMatrix.elements;
    return Math.abs(m[5] / m[0] - cam.aspect) < .001;
  }), 'wide screens keep the same proportions as portrait');
  await P.tab(1); await page.focus('button[data-f="hs"][data-v="2"]'); await page.keyboard.press('Space'); await P.wframes(3);
  check(await ev(() => document.activeElement.dataset.v === '2' && __k.player.look.hs === 2), 'keyboard selection keeps focus on swept hair');
  await shot(P, 'laptop-swept');
  await P.tab(2); await P.pick('vs', 1);
  check(await ev(() => {
    const pl = __k.player, K = __k.wardrobe.debug.kits.man, g = pl.body.geometry, part = K.part('Shirt');
    return K.pos.some((v, i) => K.inPart(part, i) && K.armB.has(K.dom[i]) && v.distanceTo(new __k.THREE.Vector3().fromBufferAttribute(g.attributes.position, i)) > .005 * K.T);
  }), 'the vest changes the sleeve shape as well as its colour');
  // every item on, both bodies, for the eye
  await P.tab(0); await page.keyboard.press('Tab'); // keys reach the buttons
  check(await ev(() => document.activeElement && document.getElementById('wardrobe').contains(document.activeElement)), 'Tab stays inside the wardrobe');
  await ev(() => { __k.meta.look = '1011131211111100'; __k.wardrobe.debug.ui.L = __k.wardrobe.debug.mine(); __k.wardrobe.dressPlayer(); __k.wardrobe.debug.ui.zoom = 1; __k.wardrobe.debug.ui.yaw = 0.6; }); await P.wframes(4); await shot(P, 'laptop-man');
  await ev(() => { __k.meta.look = '1122104000005333'; __k.wardrobe.debug.ui.L = __k.wardrobe.debug.mine(); __k.wardrobe.dressPlayer(); __k.wardrobe.debug.ui.yaw = 2.3; }); await until(() => __k.player.kind === 'woman'); await P.wframes(4); await shot(P, 'laptop-woman');
  const b = await P.body(); check(b.kind === 'woman' && b.skinned === 1 && b.parts.includes('XFlower') && !b.parts.includes('XCloth'), 'the woman wears no gamchha: the man\'s things do not follow onto her body');
  await page.keyboard.press('Enter'); await P.frames(2); check(await ev(() => __k.game.mode === 'menu' && __k.wardrobe.isOpen()), 'Enter does not start the game behind it');
  await page.keyboard.press('Escape'); check(await until(() => !__k.wardrobe.isOpen() && !document.getElementById('startScreen').hidden), 'Escape closes it');
  await P.ctx.close();
}

check(realErrors(logs).length === 0, 'no page errors ' + realErrors(logs).slice(0, 3).join(' | '));
await finish(browser);
