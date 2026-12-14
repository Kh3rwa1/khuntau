// Guide pictures for the character paintings (see tools/charart.py): each body in its rest pose, orthographic, on flat
// magenta, from the side, front, back and top, framed by the same box the game projects from (`skinAttrs` in
// index.html), and each person's head framed by their face box. Nano Banana 3 paints over these, keeping the outline.
//   node tests/serve.mjs &   then   node tools/charguides.mjs     -> design/chars/guide-<kind>-<view>.png
// People's skin is drawn brown here (the game colours each person's skin itself), so the painter sees arms and a face.
import puppeteer from 'puppeteer';
import fs from 'fs';
const dir = 'design/chars'; fs.mkdirSync(dir, { recursive: true });
const browser = await puppeteer.launch({ protocolTimeout: 300000, args: ['--no-sandbox', '--mute-audio'] });
const page = await browser.newPage(); page.on('pageerror', e => console.log('page error:', e.message));
await page.setViewport({ width: 600, height: 600, deviceScaleFactor: 1 }); await page.setBypassServiceWorker(true);
await page.goto('http://127.0.0.1:8791/?debug&test&q=high&nonb', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready', { timeout: 120000 });
const res = await page.evaluate(() => {
  const T = __k.THREE, S = 1024, out = {}, R = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(S, S); R.outputColorSpace = T.SRGBColorSpace;
  const body = g => { const col = g.attributes.color.array.slice(); for (const p of g.userData.parts || []) if (p.name === 'Skin') for (let i = p.start; i < p.start + p.count; i++) col.set([0.42, 0.25, 0.15], i * 3);
    const gg = new T.BufferGeometry(); gg.setAttribute('position', g.attributes.position); gg.setAttribute('normal', g.attributes.normal); gg.setAttribute('color', new T.BufferAttribute(col, 3)); gg.setIndex(g.index);
    return new T.Mesh(gg, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })); };
  const shot = (mesh, cx, cy, cz, h, d, up) => { const sc = new T.Scene(); sc.background = new T.Color(0xff00ff); sc.add(mesh, new T.HemisphereLight(0xffffff, 0x777777, 1.6));
    const dl = new T.DirectionalLight(0xffffff, 1.2); sc.add(dl); const cam = new T.OrthographicCamera(-h, h, h, -h, 0.01, 100);
    cam.position.set(cx + d[0] * 10, cy + d[1] * 10, cz + d[2] * 10); cam.up.set(...up); cam.lookAt(cx, cy, cz); cam.updateProjectionMatrix();
    dl.position.copy(cam.position).add(new T.Vector3(...up).multiplyScalar(4)); R.render(sc, cam); sc.remove(mesh); return R.domElement.toDataURL('image/png'); };
  const VIEWS = { side: [[1, 0, 0], [0, 1, 0]], front: [[0, 0, 1], [0, 1, 0]], back: [[0, 0, -1], [0, 1, 0]], top: [[0, 1, 0], [0, 0, 1]] };
  for (const [k, fi] of [['bull', 0], ['man', 1], ['woman', 2]]) /* the women's paintings serve the worker model too */ {
    let m; __k.loaded[k].scene.traverse(o => { if (o.isSkinnedMesh && !m) m = o; });
    const g = m.geometry, b = g.userData.skinBox, mesh = body(g), [cx, cy, cz] = b.c;
    for (const [v, [d, up]] of Object.entries(VIEWS)) if (k === 'bull' || v !== 'top') out[`${k}-${v}`] = shot(mesh, cx, cy, cz, b.h, d, up);
    if (fi) { const fr = __k.skinU.skinFace.value[fi]; out[`${k}-face`] = shot(mesh, cx + (fr.x - 0.5) * 2 * b.h, cy + (fr.y - 0.5) * 2 * b.h, cz, b.h * fr.z, [0, 0, 1], [0, 1, 0]); }
  }
  return out;
});
for (const [n, d] of Object.entries(res)) fs.writeFileSync(`${dir}/guide-${n}.png`, Buffer.from(d.split(',')[1], 'base64'));
console.log('wrote', Object.keys(res).length, 'guides to', dir);
await browser.close();
