// The painted textures (art/nb/ and art/chars.webp, Nano Banana): they arrive after the village is up, replace the drawn ones inside the
// same textures (no new materials, no draw calls), the sky and its far treeline fade in, ?nonb keeps the drawn ones,
// and a missing file leaves the drawn texture in place.
import puppeteer from 'puppeteer';
import fs from 'fs'; import { check, finish } from './check.mjs';
fs.mkdirSync('tests/out', { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...(process.env.SWGL ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []), '--no-sandbox', '--mute-audio'] });
const ALL = ['sky', 'treeline', 'chars', 'floor', 'plaster', 'earth', 'grass', 'fields', 'paddy', 'thatch', 'tiles', 'hills', 'leaves', 'bark'];
async function open(q, block) {
  const page = await browser.newPage(); const logs = []; page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' });
  await page.setBypassServiceWorker(true); // the offline cache would fetch a blocked file behind the test's back
  if (block) { await page.setRequestInterception(true); page.on('request', r => r.url().includes(block) ? r.abort() : r.continue()); }
  const asked = []; page.on('request', r => { if (r.url().includes('/art/nb/') || r.url().includes('/art/chars')) asked.push(r.url().split('/art/')[1]); });
  await page.evaluateOnNewDocument(() => localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1, w: 1, kh: 1 })));
  await page.goto('http://127.0.0.1:8791/?debug&test' + q, { waitUntil: 'domcontentloaded' });
  return { page, logs, asked };
}
{ // mid phone: everything swaps in
  const { page, logs, asked } = await open('&q=mid');
  await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), { timeout: 120000 });
  check(!asked.length || await page.evaluate(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn)), 'nothing of the art is asked for before the village is ready');
  const before = await page.evaluate(() => ({ early: __k.nbArt.done.slice(), grass: __k.NB_TEX.grass.image.width, paddy: __k.NB_TEX.paddy.image.width, users: (window.__users = () => { const out = {}; __k.scene.traverse(o => { for (const m of o.material ? [].concat(o.material) : []) for (const [n, t] of Object.entries(__k.NB_TEX)) if (m.map === t) (out[n] = out[n] || new Set()).add(m.uuid); }); return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v].sort().join()])); })() }));
  await page.evaluate(() => document.getElementById('startBtn').click());
  check(await page.waitForFunction(n => __k.nbArt.done.length >= n, { timeout: 90000 }, ALL.length).then(() => true, () => false), `all ${ALL.length} painted textures arrive (the people and animals too)`);
  const r = await page.evaluate(() => ({ done: __k.nbArt.done.slice().sort(), grass: __k.NB_TEX.grass.image, paddy: __k.NB_TEX.paddy.image, users: window.__users() }));
  const info = await page.evaluate(() => ({ grass: [__k.NB_TEX.grass.image.width, __k.NB_TEX.grass.image.tagName], paddy: [__k.NB_TEX.paddy.image.width, __k.NB_TEX.paddy.image.tagName], k: __k.sky.material.uniforms.panoK.value, tk: __k.sky.material.uniforms.treesK.value, pano: !!__k.sky.material.uniforms.pano.value }));
  check(JSON.stringify(r.done) === JSON.stringify(ALL.slice().sort()), 'the swapped ones: ' + r.done.join(', '));
  check(info.grass[1] === 'IMG' && info.grass[0] === 512 && before.grass === 512, `grass is the painted image now (${info.grass.join(' ')})`);
  // the art starts loading when the village is ready, the same moment this test looks: on a fast runner the paddy was already swapped (CI, 14 Dec)
  check(info.paddy[1] === 'IMG' && info.paddy[0] === 2 * 256 && (before.paddy === 128 || before.early.includes('paddy')), `paddy: two painted clumps side by side (${info.paddy.join(' ')}; drawn one was ${before.paddy} wide)`);
  await sleep(1600);
  check(await page.evaluate(() => __k.sky.material.uniforms.panoK.value === 1 && !!__k.sky.material.uniforms.pano.value && __k.sky.material.uniforms.treesK.value === 1), 'the painted sky has faded in, the far treeline is on');
  check(Object.keys(before.users).every(k => before.users[k].split(',').every(u => (r.users[k] || '').includes(u))), 'every material that used a swapped texture still uses it (the picture changed, not the material; the goda roof built later shares the thatch)');
  check(await page.evaluate(() => { const u = __k.NB_TEX.paddy; const g = __k.paddyFields.tufts.geometry.attributes.uv; let lo = 1, hi = 0; for (let i = 0; i < g.count; i++) { lo = Math.min(lo, g.getX(i)); hi = Math.max(hi, g.getX(i)); } return u && lo === 0 && hi === 1 && g.count === 8; }), 'each paddy card shows one half of the picture');
  // drawn together with the game's own marks instead of replacing them: the earth under the ring, the roads and yards and
  // the akhra; the plaster over both walls; the floor inside the house is a plain swap
  const u = await page.evaluate(() => ({ used: __k.nbArt.used, dirt: __k.nbTex.dirt.image.tagName, wall: __k.nbTex.wall.image.width, kids: __k.nbTex.wall.userData.kids.length,
    floor: (() => { let t = null; __k.story.debug.W.room.traverse(o => { if (o.material && o.material.map && o.geometry.type === 'PlaneGeometry' && o.rotation.x === 0 && o.position.y === 0 && !t) t = o.material.map; }); return t && t.image.tagName; })() }));
  check(u.used.earth === 3 && u.used.plaster === 1 && u.used.floor === 1, 'the painted earth went under the ring, the roads and yards and the akhra; plaster on the walls; the floor in the house ' + JSON.stringify(u.used));
  check(u.dirt === 'CANVAS' && u.wall === 512 && u.kids === 1 && u.floor === 'IMG', `the ring keeps its drawn marks (a canvas), the inside wall is redrawn at 512 px and its clone in the house follows, the floor is the painting (${JSON.stringify(u)})`);
  check(await page.evaluate(() => { const c = __k.nbTex.dirt.image.getContext('2d'), a = c.getImageData(512, 512, 1, 1).data[3], e = c.getImageData(2, 512, 1, 1).data[3]; return a === 255 && e < 12; }), 'the ring floor still fades into the grass at its edge');
  check(await page.evaluate(() => __k.surfaces.barkOn.value === 1 && __k.surfaces.barkTex.value.image.width === 512), 'real bark and leaves are on the trees (26 Dec)');
  await page.evaluate(() => { const d = __k.story.debug, a = 0.643; __k.game.p.pos.set(Math.cos(a) * 34, 0, Math.sin(a) * 34); d.S.camYaw = Math.atan2(Math.cos(a), Math.sin(a)) + Math.PI; d.snapCam(); });
  await sleep(1200); await page.screenshot({ path: 'tests/out/nb-fields.jpg', type: 'jpeg', quality: 75 });
  check(!logs.length, 'no page errors ' + logs.join(' | '));
  await page.close();
}
for (const [q, most] of [['low', 17], ['mid', 20]]) { // no bald trees: thrown at random, the leaf sprays left smooth green balls showing (Dulor's village until 26 Dec)
  const { page } = await open('&q=' + q);
  await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && __k.drawn, { timeout: 120000 });
  const bare = await page.evaluate(() => { let im; __k.scene.traverse(o => { if (o.userData.leaves && (!im || o.count > im.count)) im = o; });
    const T = __k.THREE, m = new T.Matrix4(), at = [], p = new T.Vector3(), s = new T.Vector3(), Q = new T.Quaternion(); for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); m.decompose(p, Q, s); at.push([p.x, p.y, p.z, s.x]); }
    let seen = 0, bald = 0; const B = im.userData.balls; // points all over the crowns that nothing hides: how many have no spray close by? (over 21 random villages: low 4 to 8%, mid 7 to 16%; the old coat 24 to 31%)
    for (const f of B) { if (f.x * f.x + f.z * f.z > 900) continue; for (let k = 0; k < 60; k++) { const y = 1 - 1.6 * (k + .5) / 60, w = Math.sqrt(1 - y * y), a = k * 2.39996, x = f.x + w * Math.cos(a) * f.r, Y = f.y + y * f.r * .9, z = f.z + w * Math.sin(a) * f.r;
      if (B.some(o => o !== f && (o.x - x) ** 2 + ((o.y - Y) / .86) ** 2 + (o.z - z) ** 2 < o.r * o.r)) continue; seen++; if (!at.some(c => (c[0] - x) ** 2 + (c[1] - Y) ** 2 + (c[2] - z) ** 2 < (c[3] * .3) ** 2)) bald++; } }
    return { seen, pct: 100 * bald / seen }; });
  check(bare.seen > 200 && bare.pct < most, `q=${q}: the crowns are covered in leaves (${bare.pct.toFixed(1)}% bare of ${bare.seen} points, at most ${most}%)`);
  await page.close();
}
{ // ?nonb: the drawn textures stay; a missing file: the drawn one stays and the rest still come
  const { page, asked } = await open('&q=mid&nonb');
  await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), { timeout: 120000 });
  await page.evaluate(() => document.getElementById('startBtn').click()); await sleep(4000);
  check(!asked.length && await page.evaluate(() => __k.nbArt.done.length === 0 && __k.sky.material.uniforms.panoK.value === 0), '?nonb: nothing painted is fetched, the drawn sky stays');
  await page.close();
}
{
  const { page, logs } = await open('&q=mid', '/art/nb/grass.webp');
  await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), { timeout: 120000 });
  await page.evaluate(() => document.getElementById('startBtn').click());
  check(await page.waitForFunction(n => __k.nbArt.done.length >= n, { timeout: 90000 }, ALL.length - 1).then(() => true, () => false), 'grass missing: the others still arrive');
  check(await page.evaluate(() => __k.NB_TEX.grass.image.tagName === 'CANVAS' && !__k.nbArt.done.includes('grass')), 'grass missing: the drawn grass stays');
  check(!logs.length, 'no page errors ' + logs.join(' | '));
  await page.close();
}
await finish(browser);
