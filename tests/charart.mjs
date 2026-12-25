// Painted detail on the people and animals (art/chars.webp, Nano Banana 3, tools/charart.py): every body knows where it
// sits in its rest-pose box, eyes and beads are left alone, people have a face box, the picture arrives after the
// village is ready and fades in, it changes how the bull and a person look up close, it adds no draw calls, the budget
// path (q=low) builds it too, and a missing file leaves everyone as before.
//   node tests/charart.mjs     (static server on 8791)
import puppeteer from 'puppeteer';
import fs from 'fs'; import { check, finish } from './check.mjs';
fs.mkdirSync('tests/out', { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...(process.env.SWGL ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []), '--no-sandbox', '--mute-audio'] });
async function open(q, block) {
  const page = await browser.newPage(); const logs = []; page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' });
  await page.setBypassServiceWorker(true);
  if (block) { await page.setRequestInterception(true); page.on('request', r => r.url().includes(block) ? r.abort() : r.continue()); }
  await page.evaluateOnNewDocument(() => { localStorage.setItem('khuntau-animal', 'white'); localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1, w: 1, kh: 1 })); });
  await page.goto('http://127.0.0.1:8791/?debug&test' + q, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), { timeout: 120000 });
  return { page, logs };
}
// one body up close from our own camera, drawn twice in the same frame (painting off, then on), so nothing moves between
const pair = (page, who, dx, dy, dz, ty) => page.evaluate((who, dx, dy, dz, ty) => {
  const o = who === 'bull' ? __k.bull.wrap : __k.player.wrap, T = __k.THREE, R = __k.renderer, cam = __k.camera.clone();
  o.updateWorldMatrix(true, true); const b = new T.Box3().setFromObject(o, true), c = b.getCenter(new T.Vector3());
  cam.position.set(c.x + dx, b.min.y + dy, c.z + dz); cam.lookAt(c.x, b.min.y + ty, c.z); cam.fov = 30; cam.updateProjectionMatrix();
  const W = R.domElement.width, H = R.domElement.height, out = [], px = [];
  for (const v of [0, 1]) { __k.skinU.skinOn.value = v; R.setRenderTarget(null); R.render(__k.scene, cam); out.push(R.domElement.toDataURL('image/jpeg', 0.85));
    const gl = R.getContext(), a = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, a); px.push(a); }
  let s = 0, n = 0; for (let i = 0; i < px[0].length; i += 4) { const d = Math.abs(px[0][i] - px[1][i]) + Math.abs(px[0][i + 1] - px[1][i + 1]) + Math.abs(px[0][i + 2] - px[1][i + 2]); if (d > 12) n++; s += d; }
  return { off: out[0], on: out[1], mean: s / (px[0].length / 4) / 3, changed: n / (px[0].length / 4) };
}, who, dx, dy, dz, ty).then(r => { for (const k of ['off', 'on']) fs.writeFileSync(`tests/out/charart-${who === 'bull' ? 'bull' : 'man'}-${k}.jpg`, Buffer.from(r[k].split(',')[1], 'base64')); return r; });

{ // mid phone
  const { page, logs } = await open('&q=mid');
  await page.evaluate(async () => { await __k.setAnimal('redcow'); await __k.setAnimal('white'); }); // the cow is built only when picked
  const body = await page.evaluate(() => { const out = {};
    for (const k of ['bull', 'cow', 'man', 'woman', 'worker']) { let m; __k.loaded[k].scene.traverse(o => { if (o.isSkinnedMesh && !m) m = o; }); const g = m.geometry, bp = g.attributes.bp, bk = g.attributes.bk, parts = g.userData.parts;
      let lo = 9, hi = -9; for (const v of bp.array) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
      const k0 = n => { const p = parts.find(q => q.name === n); return p ? bk.getY(p.start) : null; };
      out[k] = { lo, hi, ch: bk.getX(0), face: bk.getZ(0), eye: k0('Eye_White') ?? k0('Face'), bead: k0('Necklace'), main: k0('Main') ?? k0('Shirt') }; }
    return { out, faces: __k.skinU.skinFace.value.map(v => v.toArray()) }; });
  const o = body.out;
  check(Object.values(o).every(b => b.lo > 0 && b.hi < 1), 'every body sits inside its rest-pose box (bull, cow, man, woman, worker)');
  check(o.bull.ch === 0 && o.cow.ch === 0 && o.man.ch === 1 && o.woman.ch === 2 && o.worker.ch === 2, `each kind reads its own painting (channels ${Object.values(o).map(b => b.ch).join(' ')})`);
  check(Object.values(o).every(b => b.eye === 0) && o.woman.bead === 0 && o.bull.main === 1 && o.man.main === 1, 'eyes, the stock face shapes and beads are left alone; coat and clothes get the full painting');
  check([1, 2, 3].every(i => { const f = body.faces[i]; return f[2] > 0.15 && f[2] < 0.4 && f[1] > 0.6 && f[1] < 0.95; }) && o.man.face === 2 && o.worker.face === 4, `people have a face box round the head (${body.faces.slice(1).map(f => f.slice(0, 3).map(v => v.toFixed(2)).join('/')).join(', ')})`);
  await page.evaluate(() => document.getElementById('startBtn').click());
  await page.waitForFunction(() => __k.game.mode === 'story' && !__k.story.debug.S.inside, { timeout: 60000 });
  await page.evaluate(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; });
  check(await page.waitForFunction(() => __k.skinU.skinOn.value === 1 && __k.nbArt.done.includes('chars'), { timeout: 90000 }).then(() => true, () => false), 'the painting arrives and fades in');
  const when = await page.evaluate(() => { const r = performance.getEntriesByType('resource'), e = r.find(x => x.name.includes('/art/chars.webp')), m = r.filter(x => x.name.includes('/models/') && !x.name.includes('cow')); /* the cow is fetched when picked */ return { at: e && e.startTime, models: Math.max(...m.map(x => x.responseEnd)) }; });
  check(when.at && when.at > when.models, `it is asked for only after the village is built (${Math.round(when.at)} ms; the last model arrived at ${Math.round(when.models)} ms)`);
  check(await page.evaluate(() => { const t = __k.skinU.skinTex.value; return t.image.width === 1024 && t.colorSpace === __k.THREE.NoColorSpace; }), 'one 1024 px picture, read as data (not colour-corrected)');
  await sleep(500);
  const db = await pair(page, 'bull', 3.4, 1.0, 1.6, 0.85), dm = await pair(page, 'player', 0.5, 1.45, 2.2, 1.05);
  check(db.changed > 0.01, `the bull looks different with the painting (${(db.changed * 100).toFixed(1)}% of the picture changed, mean ${db.mean.toFixed(2)})`);
  check(dm.changed > 0.005, `a person looks different with the painting (${(dm.changed * 100).toFixed(1)}% changed, mean ${dm.mean.toFixed(2)})`);
  // the same frame drawn twice (game frames in between move people across the culling line)
  const calls = await page.evaluate(() => { const R = __k.renderer, n = on => { __k.skinU.skinOn.value = on; R.info.reset(); R.render(__k.scene, __k.camera); return R.info.render.calls; };
    const r = [n(1), n(0)]; __k.skinU.skinOn.value = 1; return r; });
  check(calls[0] === calls[1], `no draw calls added (${calls[0]} with, ${calls[1]} without)`);
  check(!logs.length, 'no page errors ' + logs.join(' | '));
  await page.close();
}
{ // budget phone: Lambert materials build the same addition
  const { page, logs } = await open('&q=low');
  await page.evaluate(() => document.getElementById('startBtn').click());
  check(await page.waitForFunction(() => __k.skinU.skinOn.value === 1, { timeout: 90000 }).then(() => true, () => false) && await page.evaluate(() => __k.charMat.type === 'MeshLambertMaterial' && __k.charMat.userData.fx.skin), 'budget phones get the painting on their cheap material too');
  check(!logs.length, 'no page errors on the budget path ' + logs.join(' | '));
  await page.close();
}
{ // the file missing: everyone as before
  const { page, logs } = await open('&q=mid', '/art/chars.webp');
  await page.evaluate(() => document.getElementById('startBtn').click()); await sleep(6000);
  check(await page.evaluate(() => __k.skinU.skinOn.value === 0 && !__k.nbArt.done.includes('chars') && __k.game.mode === 'story'), 'painting missing: the game goes on, nothing painted shows');
  check(!logs.length, 'no page errors ' + logs.join(' | '));
  await page.close();
}
await finish(browser);
