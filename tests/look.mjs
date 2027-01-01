// The look on a mid phone (the A34's tier): golden-hour light with shadows that follow you round the village, edge
// smoothing on, smooth trees, a rim-lit zebu bull (hump, dewlap, upswept horns) that keeps its size, and the budget
// path (q=low) still building the same bull without errors.
// Also: contact shading in the materials (step 3), screen effects on mid phones that auto-quality drops first (step 4),
// people with smaller heads and smooth shading (step 5).
//   node tests/look.mjs     (static server on 8791)
import puppeteer from 'puppeteer';
import fs from 'fs'; fs.mkdirSync('tests/out', { recursive: true });
import { check, finish, realErrors, SW } from './check.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio'] });
async function open(q) {
  const page = await browser.newPage(), logs = []; page.on('pageerror', e => logs.push(e.message)); page.on('console', m => { if (m.type() === 'error') logs.push(m.text()); });
  await page.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  await page.evaluateOnNewDocument(() => { localStorage.setItem('khuntau-name', 'Look Test'); localStorage.setItem('khuntau-animal', 'brown'); localStorage.setItem('khuntau-story', JSON.stringify({ ch: 5, done: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); });
  await page.goto(`http://127.0.0.1:8791/?debug&q=${q}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), { timeout: 120000 });
  return { page, logs };
}
// what the bull's reshaping did, read from its bind-pose geometry
const bullShape = (page) => page.evaluate(() => { let r = null; __k.bull.root.traverse(o => { if (!o.isSkinnedMesh || r) return; const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, parts = g.userData.parts;
  const main = parts.find(q => q.name === 'Main'), horns = parts.find(q => q.name === 'Horns'); let hump = -9, back = -9, tip = 0, tipY = -9, baseY = 9, low = 9;
  for (let i = main.start; i < main.start + main.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (Math.abs(x) < 0.12) { if (Math.abs(z - 0.22) < 0.06) hump = Math.max(hump, y); if (Math.abs(z + 0.4) < 0.08) back = Math.max(back, y); if (Math.abs(z - 0.45) < 0.06) low = Math.min(low, y); } }
  for (let i = horns.start; i < horns.start + horns.count; i++) { const ax = Math.abs(p.getX(i)); if (ax > tip) { tip = ax; tipY = p.getY(i); } if (ax < 0.1) baseY = Math.min(baseY, p.getY(i)); }
  // smooth shading: neighbouring corners at one point share a normal (flat shading gives each face its own)
  const seen = new Map(); let pairs = 0, same = 0;
  for (let i = main.start; i < main.start + main.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 2000)).join(','); const j = seen.get(k); if (j === undefined) { seen.set(k, i); continue; } pairs++; if (n.getX(i) * n.getX(j) + n.getY(i) * n.getY(j) + n.getZ(i) * n.getZ(j) > 0.999) same++; }
  // (since 29 Dec his faces share their corners outright, which cannot be flat: a corner used by three faces or more counts as one that agrees)
  { const used = new Uint8Array(p.count), ix = g.index.array; for (let i = 0; i < ix.length; i++) if (ix[i] >= main.start && ix[i] < main.start + main.count && used[ix[i]] < 9) used[ix[i]]++; for (const u of used) if (u) { pairs++; if (u > 2) same++; } }
  const wb = new __k.THREE.Box3().setFromObject(__k.bull.root, true), id = localStorage.getItem('khuntau-animal') || 'brown';
  r = { zebu: !!__k.loaded.bull.userData.zebu, hump, back, low, tip, tipY, baseY, smooth: pairs ? same / pairs : 0, worldH: wb.max.y - wb.min.y, h: (__k.ANIMALS.find(a => a.id === id) || __k.ANIMALS[0]).h }; }); return r; });

// ---------- mid phone ----------
{ const { page, logs } = await open('mid');
  const gl = await page.evaluate(() => ({ aa: __k.renderer.getContext().getContextAttributes().antialias, shadows: __k.renderer.shadowMap.enabled && __k.sun.castShadow, q: __k.QUALITY }));
  check(gl.q === 1 && gl.aa, `mid phones get edge smoothing (MSAA ${gl.aa}, quality ${gl.q})`);
  const sky = await page.evaluate(() => ({ clouds: !!__k.sky.material.uniforms.clouds.value, fog: __k.scene.fog.color.getHexString(), sun: __k.sun.color.getHexString(), elev: Math.asin(__k.sun.position.clone().sub(__k.sun.target.position).normalize().y) * 180 / Math.PI }));
  check(sky.clouds && sky.elev > 15 && sky.elev < 28, `a low golden-hour sun (${sky.elev.toFixed(0)} deg) and clouds in the sky`);
  { const c = sky.fog, r = parseInt(c.slice(0, 2), 16), b = parseInt(c.slice(4, 6), 16), s = sky.sun, sr = parseInt(s.slice(0, 2), 16), sb = parseInt(s.slice(4, 6), 16);
    check(r > b + 30 && sr > sb + 60, `warm haze (#${c}) and a warm sun (#${s}), not grey noon`); }
  await page.evaluate(() => document.getElementById('startBtn').click());
  await page.waitForFunction(() => __k.game.mode === 'story' && !__k.story.debug.S.inside && __k.life, { timeout: 30000 });
  await page.evaluate(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; });
  check(gl.shadows, 'real-time shadows are on at mid quality');
  // the shadow box follows the camera into the village (it used to sit on the ring, leaving the houses unshadowed)
  const far = await page.evaluate(async () => { const h = __k.houses[4], d = __k.story.debug; __k.game.p.pos.set(h.x * 0.8, 0, h.z * 0.8); d.snapCam();
    const t = __k.sun.target.position, distance = () => Math.hypot(t.x - __k.game.p.pos.x, t.z - __k.game.p.pos.z);
    const snapped = distance();
    await new Promise(r => setTimeout(r, 1500));
    return { snapped, d: distance(), fromRing: Math.hypot(t.x, t.z) }; });
  check(far.snapped < 18, `the shadow centre moves on the camera cut, before the next render (${far.snapped.toFixed(1)} m)`);
  check(far.d < 18 && far.fromRing > 5, /* the old fixed box sat at 0; how far out it lands depends on which way the camera faces */ `the shadows follow you into the village (shadow centre ${far.d.toFixed(1)} m from you, ${far.fromRing.toFixed(1)} m from the ring)`);
  await page.screenshot({ path: 'tests/out/look-village.jpg', type: 'jpeg', quality: 70 });
  check(await page.evaluate(() => { let ok = false; __k.scene.traverse(o => { if (o.isMesh && o.material && o.material.vertexColors && o.geometry.attributes.position.count > 40000 && !o.material.flatShading && o.castShadow) ok = true; }); return ok; }), 'trees are smooth-shaded and cast shadows on mid phones');
  check(await page.evaluate(() => __k.charMat.userData.fx.rim === true), 'people and animals have the warm rim light');
  // step 3: contact shading baked into the materials (works without real-time shadows)
  const ao = await page.evaluate(() => ({ wall: __k.wallMat.userData.fx, roof: __k.thatchMat.userData.fx, people: __k.charMat.userData.fx }));
  check(ao.wall.ao > 0 && ao.wall.eave && ao.roof.under && ao.people.ao > ao.wall.ao, `walls darken at the ground and under the eaves, roof undersides are shaded, feet darken less than walls (${JSON.stringify(ao)})`);
  // step 4: screen effects on a mid phone, the first thing auto-quality drops, back when it recovers
  const fx = await page.evaluate(async () => { const r = { built: !!__k.fx, on: __k.fx && __k.fx.on }; const frame = () => new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => res(__k.renderer.info.render.calls)))), calls = async () => { let m = 1e9; for (let i = 0; i < 8; i++) m = Math.min(m, await frame()); return m; }; /* the quietest of eight frames: a chicken or a dust puff coming into view moved a single reading by one and failed this on CI */
    r.callsOn = await calls(); __k.applyStage(1); r.offAt1 = !__k.fx.on; r.callsOff = await calls(); __k.applyStage(0); r.backAt0 = __k.fx.on; return r; });
  check(fx.built && fx.on, 'mid phones get the screen effects (glow, grade, vignette)');
  check(fx.offAt1 && fx.backAt0 && fx.callsOn - fx.callsOff >= 3, `auto-quality drops them first and brings them back (${fx.callsOn} draws with, ${fx.callsOff} without)`);
  // step 5: people with smaller heads and smooth shading, bodies unchanged
  const ppl = await page.evaluate(() => { const out = {}; for (const k of ['man', 'woman', 'worker']) { const g = __k.loaded[k]; let m; g.scene.traverse(o => { if (o.isSkinnedMesh && !m) m = o; });
      const geo = m.geometry, p = geo.attributes.position, n = geo.attributes.normal, bones = m.skeleton.bones, hi = bones.findIndex(b => b.name === 'Head');
      const piv = new __k.THREE.Vector3().applyMatrix4(m.skeleton.boneInverses[hi].clone().invert()); let top = -9, bot = 9; for (let i = 0; i < p.count; i++) { top = Math.max(top, p.getY(i)); bot = Math.min(bot, p.getY(i)); }
      const seen = new Map(); let pairs = 0, same = 0; for (let i = 0; i < p.count; i++) { const kk = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 2000)).join(','); const j = seen.get(kk); if (j === undefined) { seen.set(kk, i); continue; } pairs++; if (n.getX(i) * n.getX(j) + n.getY(i) * n.getY(j) + n.getZ(i) * n.getZ(j) > 0.999) same++; }
      out[k] = { person: !!g.userData.person, head: (top - piv.y) / (top - bot), smooth: same / pairs }; } return out; });
  const ppart = await page.evaluate(() => { const o = {}; for (const k of ['man', 'woman', 'worker']) { const g = __k.mkActor(__k.loaded[k], 1.7, true).src; o[k] = { eyes: (g.userData.parts.find(p => p.name === 'Face') || {}).count || 0, tris: g.userData.far.count / 3, fine: g.index.count / 3, moves: g.userData.mo.length }; } o.art = __k.skinU.peopleTex.value.image.width; return o; });
  check(ppart.art === 1024 && ['man', 'woman', 'worker'].every(k => ppart[k].eyes > 60 && ppart[k].moves > 100 && ppart[k].tris < 8000 && ppart[k].fine > ppart[k].tris * 2 && ppart[k].fine < 22000), 'people have eyeballs, faces that move and a skin picture; under 8,000 triangles from afar, more than twice that close by ' + JSON.stringify(ppart));
  // the finer body: every new point lies near the middle of its two, hangs on the same bones, and nobody's part was mixed up; far and near change over with the distance
  const fine = await page.evaluate(async () => { const out = { off: 0, w: 0, part: 0, nan: 0 }; for (const k of ['man', 'woman', 'worker']) { const g = __k.mkActor(__k.loaded[k], 1.7, true).src, P = g.attributes.position, W = g.attributes.skinWeight, l = g.userData.mids.array || g.userData.mids, parts = g.userData.parts, of = i => parts.findIndex(p => i >= p.start && i < p.start + p.count);
      for (let i = 0; i < l.length; i += 3) { const [n, a, b] = [l[i], l[i + 1], l[i + 2]], V = j => [P.getX(j), P.getY(j), P.getZ(j)], A = V(a), B = V(b), N = V(n), L = Math.hypot(...A.map((x, c) => x - B[c])); out.off = Math.max(out.off, Math.hypot(...N.map((x, c) => x - (A[c] + B[c]) / 2)) / L); if (Math.abs(W.getX(n) + W.getY(n) + W.getZ(n) + W.getW(n) - 1) > 0.001) out.w++; if (of(n) !== of(a) || of(a) !== of(b)) out.part++; }
      if (P.array.some(x => !isFinite(x)) || g.attributes.normal.array.some(x => !isFinite(x))) out.nan++; }
    const a = __k.mkActor(__k.loaded.man, 1.7, true), c = __k.camera.position; __k.scene.add(a.wrap); const at = async (d, near) => { const t = performance.now(); a.near = undefined; while (a.near !== near && performance.now() - t < 60000) { a.wrap.position.set(c.x + d, 0, c.z); __k.draw(); /* the first answer may still be for where they stood a frame ago */ await new Promise(r => setTimeout(r, 100)); } return a.body.geometry.index.count; }; out.near = await at(1, true); out.far = await at(60, false); __k.scene.remove(a.wrap); return out; });
  check(fine.off < 0.2 && !fine.w && !fine.part && !fine.nan, 'the finer body has no loose points ' + JSON.stringify(fine)); check(fine.near > fine.far * 2, `close by a person wears ${fine.near / 3} triangles, far off ${fine.far / 3}`);
  for (const [k, v] of Object.entries(ppl)) check(v.person && v.head < 0.2 && v.smooth > 0.5, `${k}: a smaller head (${Math.round(v.head * 100)}% of the height) and smooth shading (${Math.round(v.smooth * 100)}% shared normals)`);
  const b = await bullShape(page);
  check(b.zebu && b.hump > b.back + 0.1, `the bull has a zebu hump over the shoulders (top ${b.hump.toFixed(2)} vs back ${b.back.toFixed(2)})`);
  check(b.low < 0.03, `a dewlap hangs under his neck (lowest ${b.low.toFixed(2)}; the plain model's neck was at 0.09)`);
  check(b.tip > 0.36 && b.tipY > b.baseY + 0.12, `his horns sweep out and up (tip ${b.tip.toFixed(2)} out, ${(b.tipY - b.baseY).toFixed(2)} above the base)`);
  check(b.smooth > 0.6, `smooth shading on his body (${Math.round(b.smooth * 100)}% of shared corners share a normal)`);
  check(b.worldH > b.h * 1.06, `his size was measured before reshaping, so the hump and horns add to him instead of shrinking his body (${b.worldH.toFixed(2)} m tall with horns, body sized for ${b.h} m)`);
  // 29 Dec: the body is modelled finer (public/cattle.js), the garland lies on the neck and not inside it, the tail does not wind up
  { const r = await page.evaluate(async () => { const T = __k.THREE, B = __k.bull, G = __k.garland, f = G.userData.flowers, g = B.body.geometry, R = __k.renderer, was = [f.material, G.visible], next = () => new Promise(q => requestAnimationFrame(q));
      const up = B.root.getObjectByName('Tail1'), end = B.root.getObjectByName('Tail7'), a = new T.Vector3(), b = new T.Vector3(); let high = -9; for (let i = 0; i < 40; i++) { await next(); B.root.updateMatrixWorld(true); up.getWorldPosition(a); end.getWorldPosition(b); high = Math.max(high, b.y - a.y); }
      G.visible = true; const rt = new T.WebGLRenderTarget(300, 300), px = new Uint8Array(360000), c = new T.PerspectiveCamera(30, 1, 0.1, 40), P = G.position, y = B.wrap.rotation.y, seen = [], see = t => { f.material = new T.MeshBasicMaterial({ color: 0xff00ff, depthTest: t, depthWrite: t, transparent: !t }); R.setRenderTarget(rt); R.render(__k.scene, c); R.readRenderTargetPixels(rt, 0, 0, 300, 300, px); R.setRenderTarget(null); let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] > 150 && px[i + 1] < 90 && px[i + 2] > 150) n++; return n; };
      for (const s of [1, -1]) { c.position.set(P.x + Math.sin(y + s * 1.2) * 4, P.y + 0.2, P.z + Math.cos(y + s * 1.2) * 4); c.lookAt(P); c.updateMatrixWorld(true); seen.push(see(true) / Math.max(1, see(false))); }
      [f.material, G.visible] = was; const w = g.attributes.skinWeight; let bad = 0; for (let i = 0; i < w.count; i++) if (Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) > 0.02) bad++;
      const t = g.userData.tone; return { tris: g.index.count / 3, bad, nan: g.attributes.position.array.some(v => !isFinite(v)) || g.attributes.normal.array.some(v => !isFinite(v)), dark: Math.min(...t), light: Math.max(...t), seen, high }; });
    check(r.tris > 9000 && r.tris < 11000 && !r.bad && !r.nan, `his body is finer and every point still follows the bones (${r.tris} triangles, ${r.bad} loose points)`);
    check(r.dark > 0.3 && r.dark < 0.75 && r.light > 1.02, `folds and shoulders darker, the barrel paler (${r.dark.toFixed(2)} to ${r.light.toFixed(2)})`);
    check(Math.min(...r.seen) > 0.5, `the garland lies on his neck, not inside it (${r.seen.map(x => Math.round(x * 100) + '%').join(' and ')} of it seen from the two sides)`);
    check(r.high < -0.1, `his tail hangs and swings, it never winds itself up (tip ${r.high.toFixed(2)} m from its root at the highest)`); }
  // the cow: a small hump, same treatment
  await page.evaluate(() => __k.setAnimal('redcow')); await page.waitForFunction(() => __k.loaded.cow, { timeout: 30000 }).catch(() => {});
  const cow = await page.evaluate(() => { const g = __k.loaded.cow; return { has: !!g, z: !!(g && g.userData.zebu) }; });
  check(cow.has && cow.z, 'the cow is reshaped too (small hump)');
  // the camera is yours: drag the right side to swing and tilt (village), pinch/wheel to zoom
  const drag = async (x0, y0, dx, dy) => { await page.mouse.move(x0, y0); await page.mouse.down(); for (let i = 1; i <= 8; i++) await page.mouse.move(x0 + dx * i / 8, y0 + dy * i / 8); await page.mouse.up(); await sleep(400); };
  await page.evaluate(() => { const d = __k.story.debug; __k.game.p.pos.set(0, 0, 13); d.S.camYaw = 0; d.S.camPitch = undefined; d.snapCam(); }); await sleep(800);
  const v0 = await page.evaluate(() => ({ yaw: __k.story.debug.S.camYaw, cy: __k.camera.position.y }));
  await drag(320, 380, -90, 0); await drag(320, 300, 0, -120);
  const v1 = await page.evaluate(() => ({ yaw: __k.story.debug.S.camYaw, pitch: __k.story.debug.S.camPitch, cy: __k.camera.position.y }));
  check(Math.abs(v1.yaw - v0.yaw) > 0.4 && v1.pitch < 0.2 && v1.cy < v0.cy - 0.3, `village: dragging the right side swings the camera round (${(v1.yaw - v0.yaw).toFixed(2)} rad) and tilts it down to eye level (height ${v0.cy.toFixed(1)} -> ${v1.cy.toFixed(1)} m)`);
  await page.evaluate(() => { for (let i = 0; i < 4; i++) window.dispatchEvent(new WheelEvent('wheel', { deltaY: 120 })); }); await sleep(200); /* dispatched directly: an emulated touch phone may not route mouse.wheel */
  check(await page.evaluate(() => __k.story.debug.S.camZoom > 1.05), 'village: the wheel (pinch on phones) zooms out');
  { const g = await page.evaluate(() => { let r = null; __k.scene.traverse(o => { if (o.isInstancedMesh && o.userData.grass) r = { n: o.count, bump: !!__k.scene.children.find(c => c.isMesh && c.material && c.material.bumpMap) }; }); return r; });
    check(await page.evaluate(() => { let n = 0, c = 0; __k.scene.traverse(o => { if (o.isInstancedMesh && o.userData.leaves) { n++; c += o.count; } }); return n >= 1 && c > 1500; }), 'tree canopies wear leaf sprays (instanced cards), not bare green balls');
    check(g && g.n > 1800 && g.bump, `the village green has real grass blades (${g && g.n} clumps, one draw) and the ground has relief for the low sun`); }
  check(!logs.some(l => /Shader Error|Program Info Log|VALIDATE_STATUS/i.test(l)), 'every shader compiles (contact shading, rim, screen effects)');
  check(!realErrors(logs).length, 'mid: no page errors ' + realErrors(logs).join(' | ')); await page.close(); }
// ?nofx turns the screen effects off on a phone where they cause trouble
{ const page = await browser.newPage(); await page.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  await page.goto('http://127.0.0.1:8791/?debug&q=mid&nofx', { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__k && __k.renderer, { timeout: 60000 });
  check(await page.evaluate(() => __k.fx === null), '?nofx turns the screen effects off'); await page.close(); }

// ---------- a real budget phone: a screen of 2340 x 1080 and a graphics chip of its own ----------
// (2 Jan) its village was drawn 707 x 326 with no edge smoothing, 457 x 211 once it had stepped down: a dotted image. The machine that runs the tests has no
// graphics chip and goes without the smoothing, so this page says it is a Mali-G52.
{ const page = await browser.newPage(); await page.setViewport({ width: 832, height: 384, deviceScaleFactor: 2.8125, isMobile: true, hasTouch: true, isLandscape: true });
  await page.evaluateOnNewDocument(() => { const g = WebGLRenderingContext.prototype.getParameter; WebGLRenderingContext.prototype.getParameter = function (k) { return k === 37446 ? 'Mali-G52' : g.call(this, k); }; });
  await page.goto('http://127.0.0.1:8791/?debug&q=low', { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__k && __k.renderer, { timeout: 60000 });
  const r = await page.evaluate(() => { const R = __k.renderer, c = R.domElement, o = { aa: R.getContext().getContextAttributes().antialias, at: c.width }; __k.applyStage(6); o.least = Math.round(innerWidth * R.getPixelRatio()); return o; });
  check(r.aa && r.at >= 940 && r.least >= 600, `a budget phone gets smoothed edges and a sharper village (${r.at} dots across, ${r.least} when it has stepped all the way down)`); await page.close(); }

// ---------- budget phone ----------
{ const { page, logs } = await open('low');
  const r = await page.evaluate(() => ({ aa: __k.renderer.getContext().getContextAttributes().antialias, shadows: __k.sun.castShadow, lambert: __k.charMat.type }));
  check(!r.aa && !r.shadows && r.lambert === 'MeshLambertMaterial' && await page.evaluate(() => __k.fx === null), `budget phones keep the cheap path (no shadows, no screen effects; no MSAA on this machine, which has no graphics chip, ${r.lambert})`);
  check(await page.evaluate(() => __k.wallMat.userData.fx.eave && __k.charMat.userData.fx.ao > 0), 'budget phones still get the contact shading (it needs no shadows)');
  check(await page.evaluate(() => { let n = -1; __k.scene.traverse(o => { if (o.isInstancedMesh && o.userData.grass) n = o.count; }); return n > 100 && n <= 560; }), 'budget phones get a thin scatter of grass, not the full field'); // 450 until the land grew to 46 m (25 Nov)
  // The shadow under everybody: an alpha map is read from its colour, and a fade to transparent white is white all over. Until 2 Jan it was a hard black disc.
  const fade = await page.evaluate(() => { const c = __k.scene.getObjectByName('contactShadows').material.alphaMap.image, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, at = k => d[((c.height >> 1) * c.width + Math.round(c.width / 2 * (1 + k))) * 4 + 1]; return [at(0), at(0.5), at(0.9)]; });
  check(fade[0] > 220 && fade[1] < 160 && fade[1] > 60 && fade[2] < 30, `the shadow under people fades out softly (${fade.join(', ')} of 255 from the middle to the edge)`);
  const b = await bullShape(page);
  check(b.zebu && b.hump > b.back + 0.1, `budget phones get the same zebu bull (${b.zebu}, hump ${b.hump.toFixed(2)} vs ${b.back.toFixed(2)})`);
  await page.evaluate(() => document.getElementById('quickBtn').click()); await sleep(3000);
  await page.screenshot({ path: 'tests/out/look-ring-low.jpg', type: 'jpeg', quality: 70 });
  // ring: drag the right side to look round; the stick still moves you camera-relative
  { await page.evaluate(() => { __k.hs.next = 999; const g = __k.game; g.p.pos.set(0, 0, 4); g.p.state = 'free'; g.b.pos.set(0, 0, -5); g.b.state = 'watch'; g.b.t = 0; g.b.dur = 99; }); await sleep(600); // he stands still: loose, he charged and threw the player back in the middle of the measurement (31 Dec)
    const drag = async (x0, y0, dx, dy) => { await page.mouse.move(x0, y0); await page.mouse.down(); for (let i = 1; i <= 8; i++) await page.mouse.move(x0 + dx * i / 8, y0 + dy * i / 8); await page.mouse.up(); await sleep(500); };
    await drag(330, 250, -110, 60);
    const r = await page.evaluate(() => ({ yaw: __k.view.yaw, pitch: __k.view.pitch }));
    check(Math.abs(r.yaw) > 0.5 && r.pitch > 0.5, `ring: dragging the right side swings (${r.yaw.toFixed(2)} rad) and tilts (${r.pitch.toFixed(2)}) the camera`);
    await sleep(1200);
    const mv = await page.evaluate(async () => { const g = __k.game, f = new __k.THREE.Vector3(); __k.camera.getWorldDirection(f); f.y = 0; f.normalize(); const p0 = g.p.pos.clone();
      // A wall-clock key press can begin and end between frames on software WebGL.
      const start = g.t, deadline = performance.now() + 15000;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
      while (g.t - start < 0.7 && performance.now() < deadline) await new Promise(requestAnimationFrame);
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
      const d = g.p.pos.clone().sub(p0); d.y = 0; return { along: d.dot(f), len: d.length(), elapsed: g.t - start }; });
    check(mv.elapsed >= 0.7 && mv.len > 0.3 && mv.along > mv.len * 0.7, `ring: forward on the stick still goes the way the camera looks (${mv.along.toFixed(2)} of ${mv.len.toFixed(2)} m in ${mv.elapsed.toFixed(2)} s)`); }
  // quality comes back: a phone that holds full speed climbs a stage; old saves (no v2) are ignored at launch
  { const q = await page.evaluate(() => { __k.applyStage(2); __k.stepUp(); const a = __k.perf.stage, saved = JSON.parse(localStorage.getItem('khuntau-perf')); __k.stepDown(); return { a, saved, noUp: __k.perf.noUp }; });
    check(q.a === 1 && q.saved.v === 2 && q.saved.stage === 1, `a phone at full speed gets a stage back and remembers it (${JSON.stringify(q.saved)})`);
    check(q.noUp, 'if it cannot hold the better stage it drops back and stays put for the session'); }
  check(!realErrors(logs).length, 'low: no page errors ' + realErrors(logs).join(' | ')); await page.close(); }
// the hills (27 Dec; round the whole valley since 30 Dec): one closed band in one draw, seen from its front, clear of the land you walk on, never a bare gap, in many random valleys;
// only the part near you is drawn, and what stops your feet (land.height) is the very ground that is drawn
{ const { page } = await open('low');
  const r = await page.evaluate(async () => { const { hillRange, VALLEY } = await import('/surfaces.js'), T = __k.THREE, V = (g, k, i) => new T.Vector3().fromBufferAttribute(g.attributes[k], i), out = [];
    let mesh = []; __k.scene.traverse(o => { if (o.name === 'hills') mesh.push(o); });
    for (let n = 0; n < 24; n++) { const g = hillRange(T, n % 3, n * 4.13), p = g.attributes.position, ix = g.index.array, per = [12, 16, 19][n % 3], land = g.userData.land; let near = 1e9, down = 0, nan = 0, low = 1e9, high = 0, off = 0, shown = 0;
      for (let i = 0; i < p.count; i += per) { let top = -9; for (let j = i; j < i + per; j++) { const v = V(g, 'position', j), d = Math.hypot(v.x, v.z - Math.min(0, Math.max(VALLEY, v.z))); if (!(d > 0 && v.y > -9)) nan++; if (v.y > -0.05) near = Math.min(near, d); top = Math.max(top, v.y); } low = Math.min(low, top); high = Math.max(high, top); }
      for (let i = 0; i < ix.length; i += 3) { const a = V(g, 'position', ix[i]), b = V(g, 'position', ix[i + 1]), c = V(g, 'position', ix[i + 2]), m = a.clone().add(b).add(c).divideScalar(3); if (m.y > 0 && m.y < 6) off = Math.max(off, Math.abs(land.height(m.x, m.z) - m.y)); if (b.sub(a).cross(c.sub(a)).y <= 0) down++; }
      for (const z of [40, 0, -200, -420, -700, -900]) { land.show(z); shown = Math.max(shown, g.drawRange.count / 3); }
      const gap = Math.max(...Array.from({ length: per }, (_, j) => V(g, 'position', j).distanceTo(V(g, 'position', p.count - per + j)) + V(g, 'normal', j).distanceTo(V(g, 'normal', p.count - per + j))));
      out.push({ near, down, nan, gap, low, high, off, shown }); }
    const most = k => Math.max(...out.map(o => o[k])), least = k => Math.min(...out.map(o => o[k]));
    return { meshes: mesh.length, near: least('near'), down: most('down'), nan: most('nan'), gap: most('gap'), low: least('low'), high: most('high'), flat: Math.min(...out.map(o => o.high - o.low)), off: most('off'), shown: out[0].shown }; });
  const t = JSON.stringify(r);
  check(r.meshes === 1 && r.shown < 6500, 'hills: one mesh, light on a budget phone wherever you stand ' + t);
  check(!r.nan && !r.down && r.gap < 1e-3, 'hills: every face looks up (not seen from behind), no seam where the band closes');
  check(r.near > 76 && r.low > 3 && r.high < 44 && r.flat > 6, 'hills: clear of the fields, hills all round the valley, high and low ones');
  check(r.off < 0.08, 'hills: the slope that stops you is the slope you see');
  await page.close(); }
// the hills close up (31 Dec: walk up to one and it was a smear, a picture of a forest from the air stretched over the slope, with a hard line where it met the grass)
for (const q of ['low', 'mid']) { const { page, logs } = await open(q); await page.waitForFunction(() => ['grass', 'hills', 'leaves'].every(n => __k.nbArt.done.includes(n)), { timeout: 60000 });
  await page.evaluate(() => __k.story.start()); await page.waitForFunction(() => __k.game.mode === 'story' && __k.story.debug.W.routes.landBuilt, { timeout: 60000 });   // the valley's ground is laid once you are in the village
  const r = await page.evaluate(() => { const { land: L, THREE: T, scene, renderer, wood: W } = __k, N = 320, cam = new T.PerspectiveCamera(34, 1, .1, 300), rt = new T.WebGLRenderTarget(N, N, { colorSpace: T.SRGBColorSpace }), hills = scene.getObjectByName('hills'), ground = scene.getObjectByName('ground'), v = new T.Vector3(); let seen = 0; __k.game.p.pos.set(0, 0, -300);
    scene.traverse(o => { if (o.isLight || o === hills || o === ground) o.layers.enable(9); }); for (const o of W ? W.meshes : []) o.layers.enable(10);
    const shot = (what, layer = 9) => { cam.layers.set(layer); scene.traverse(o => { if (o.isLight) o.layers.enable(layer); }); hills.visible = what !== 'ground'; ground.visible = what !== 'hills'; renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); const px = new Uint8Array(N * N * 4); renderer.readRenderTargetPixels(rt, 0, 0, N, N, px); renderer.setRenderTarget(null); hills.visible = ground.visible = true; return px; };
    // blurred = a pixel is like the one beside it, but not like the one eight further on
    const crisp = (px, y0, y1) => { let d1 = 0, d8 = 0; const g = i => px[i] * .3 + px[i + 1] * .6 + px[i + 2] * .1; for (let y = y0; y < y1; y++) for (let x = 0; x < N - 8; x++) { const i = (y * N + x) * 4; if (px[i + 3] < 200 || px[i + 35] < 200) continue; d1 += Math.abs(g(i) - g(i + 4)); d8 += Math.abs(g(i) - g(i + 32)); } return d1 / Math.max(1, d8); };
    const at = (px, x, y, z) => { v.set(x, y, z).project(cam); const u = Math.round((v.x + 1) / 2 * N), w = Math.round((v.y + 1) / 2 * N), c = [0, 0, 0]; let n = 0; for (let a = -14; a <= 14; a++) for (let b = -2; b <= 2; b++) { const i = ((w + b) * N + u + a) * 4; if (px[i + 3] < 200) continue; n++; for (let k = 0; k < 3; k++) c[k] += px[i + k]; } return n ? c.map(k => k / n) : null; };
    let slope = 0, flat = 0, n = 0; let step = 0, plain = 0; const trees = [], reach = []; let feet = 0, home = 0;
    for (let i = 0; i < 24; i++) { const z = -70 - i * 31, s = i % 2 ? 1 : -1; let x = 55; while (L.height(x * s, z) < .02 && x < 140) x += .1; if (x > 139) continue;
      cam.position.set((x - 5) * s, 1.6, z); cam.lookAt((x + 1) * s, .6, z); cam.updateMatrixWorld(); L.show(z);
      slope += crisp(shot('hills'), N * .5 | 0, N * .75 | 0); const g = shot('ground'); flat += crisp(g, 0, N * .25 | 0); for (let k = 3; k < N * 40 * 4; k += 4) seen += g[k] > 200; n++;
      const both = shot('both'); let far = x; while (L.height(far * s, z) < .3) far += .05; const up = at(both, (far + .1) * s, L.height((far + .1) * s, z), z), down = at(both, (x - .5) * s, 0, z); const back = at(both, (x - 1.3) * s, 0, z), off = (a, b) => Math.max(...a.map((c, k) => Math.abs(Math.log(c / b[k])))); if (up && down && back) { feet++; step += off(up, down); plain += off(down, back); }
      if (W) { W.view(cam); trees.push(W.near.filter(o => o.d < 40).length); const px = shot('none', 10); let c = 0; for (let k = 3; k < px.length; k += 4) c += px[k] > 200; reach.push(c / (N * N)); } }
    if (W) { cam.position.set(0, 3, 6); cam.lookAt(0, 1, 0); cam.updateMatrixWorld(); W.view(cam); home = W.meshes.filter(o => o.visible).length; L.show(0); }
    const S = a => a.sort((x, y) => x - y);
    return { places: n, ground: +(seen / n / N / 40).toFixed(2), slope: +(slope / n).toFixed(4), flat: +(flat / n).toFixed(4), feet, step: +(step / feet).toFixed(3), plain: +(plain / feet).toFixed(3), trees: trees.length ? [S(trees)[0], trees[trees.length >> 1]] : [0, 0], cover: reach.length ? +(reach.reduce((a, b) => a + b) / reach.length).toFixed(3) : 0, home, draws: W ? W.meshes.length : 0 }; });
  const t = JSON.stringify(r);
  check(r.places > 18 && r.ground > .9 && r.slope > r.flat * .8, `${q}: hills up close are as sharp as the ground you stand on, not a smear ` + t);
  check(r.feet > 14 && r.step < r.plain + .1, `${q}: no line where the slope meets the grass (they differ by ${Math.round(r.step * 100)}%, two spots of the grass itself by ${Math.round(r.plain * 100)}%)`);
  check(r.trees[0] > 15 && r.draws === 2 && r.cover > .03 && !r.home, `${q}: real trees on every slope beside you, two draws, none at home`);
  check(!realErrors(logs).length, `${q}: no errors by the hills ` + realErrors(logs).slice(0, 2).join(' | ')); await page.close(); }
// straw (27 Dec): stacks, shocks and sheaves are layered straw with ragged ends in one draw; every stack you can bump into has one standing on its spot; the cut sheaves use the same straw
{ const { page } = await open('low');
  const r = await page.evaluate(() => { const T = __k.THREE, list = []; __k.scene.traverse(o => { if (o.name === 'straw') list.push(o); }); const m = list[0]; if (!m) return { n: 0 };
    const p = m.geometry.attributes.position, props = __k.villageProps.filter(o => [2.9, 2.7, 1].includes(o.top) && !o.tree && !o.crow), h = props.map(() => 0), w = props.map(() => 0); let bad = 0, low = 9;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (!(y > -0.2 && y < 3.4)) bad++; low = Math.min(low, y); props.forEach((o, k) => { const d = Math.hypot(x - o.x, z - o.z); if (d < 1.9 && (o.top > 1 || d < 0.75)) { h[k] = Math.max(h[k], y); w[k] = Math.max(w[k], d); } }); }
    const c = document.createElement('canvas'), im = m.material.map.image; c.width = c.height = 256; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const a = (x, y, w2, h2) => { const d = g.getImageData(x, y, w2, h2).data; let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i] > 102; return s / (d.length / 4); };
    const S = __k.cutWorld.sheaves, before = S.count; __k.cutWorld.sheaf(0, 9, 1); S.geometry.computeBoundingBox(); const b = S.geometry.boundingBox;
    return { n: list.length, bad, low: +low.toFixed(2), stacks: props.length, bare: props.filter((o, k) => o.top > 1 ? h[k] < 2.4 : h[k] < 0.85).length, solid: a(4, 4, 120, 248), root: a(132, 232, 120, 20), tip: a(132, 132, 120, 14), same: S.material === m.material, before, after: S.count, len: +(b.max.x - b.min.x).toFixed(2), tris: m.geometry.index.count / 3 }; });
  const t = JSON.stringify(r);
  check(r.n === 1 && r.tris < 26000 && !r.bad, 'straw: one mesh, light on a budget phone ' + t);
  check(r.stacks >= 2 && !r.bare, 'straw: a stack or a shock stands wherever you bump into one');
  check(r.solid > 0.99 && r.root > 0.8 && r.tip < 0.3, 'straw: packed stalks, ends that fray out');
  check(r.same && r.before === 0 && r.after === 1 && r.len > 0.7 && r.len < 1.1, 'straw: a sheaf you cut is made of the same straw');
  await page.close(); }
// field edges and the archery target (27 Dec): the shader is told how far in from each side of its plot a point is, so the grass can eat into the
// edges; the target is one mesh with one picture, its rings where the hits are counted, no leaf over the face, nothing under the ground
{ const { page } = await open('low'); await page.waitForFunction(() => __k.story, { timeout: 60000 }); await page.evaluate(() => { __k.story.start(); }); await page.waitForFunction(() => __k.story.debug?.W?.target, { timeout: 60000 });
  const r = await page.evaluate(() => { const g = __k.paddyFields.mesh.geometry, p = g.attributes.position, s = g.attributes.sides; let off = 0;
    for (let i = 0; i < p.count; i += 4) { const at = k => [p.getX(i + k), p.getZ(i + k)], d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); off = Math.max(off, Math.abs(d(at(0), at(1)) - s.getZ(i + 1)), Math.abs(d(at(3), at(2)) - s.getW(i + 3)), Math.abs(d(at(0), at(3)) - s.getY(i))); }
    const T = __k.THREE, tg = __k.story.debug.W.target, m = tg.getObjectByName('target'), q = m.geometry.attributes.position; let under = 0; for (let i = 0; i < q.count; i++) if (q.getY(i) < -0.05) under++;
    tg.updateMatrixWorld(true); const im = m.material.map.image, c = im.getContext('2d'), ray = new T.Raycaster(), ring = []; let hid = 0;
    for (const rr of [0.05, 0.2, 0.38, 0.55]) for (let k = 0; k < 12; k++) { const a = k * 0.52 + 0.1, from = tg.localToWorld(new T.Vector3(Math.cos(a) * rr, 1.45 + Math.sin(a) * rr, 6)), dir = new T.Vector3(0, 0, -1).transformDirection(tg.matrixWorld); ray.set(from, dir); const h = ray.intersectObject(m)[0]; if (!h || Math.abs(h.distance - 5.607) > 0.02) { hid++; continue; } const px = c.getImageData(h.uv.x * im.width | 0, (1 - h.uv.y) * im.height | 0, 1, 1).data; ring.push((px[0] - px[1] > 70) === (rr === 0.05 || rr === 0.38)); }
    return { off: +off.toFixed(3), clear: __k.paddyFields.mesh.material.transparent, meshes: tg.children.length, tris: m.geometry.index.count / 3, under, hid, wrong: ring.filter(x => !x).length, seen: ring.length }; });
  check(r.off < 0.12 && r.clear, 'fields: every plot knows how far in from its sides a point is ' + JSON.stringify(r));
  check(r.meshes === 1 && r.tris < 1600 && !r.under, 'target: one mesh, light, standing on the ground');
  check(!r.hid && r.seen === 48 && !r.wrong, 'target: the face is clear of leaves and its rings are where the hits are counted');
  await page.close(); }
await finish(browser);
