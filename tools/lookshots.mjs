// Before/after pictures for the look work: the same cameras in the same places every time.
//   node tools/lookshots.mjs <tag> [q]      -> tests/out/look2-<place>-<q>-<tag>.jpg and the draw calls / triangles of each view
import puppeteer from 'puppeteer'; import fs from 'fs';
const tag = process.argv[2] || 'now', q = process.argv[3] || 'mid', only = process.argv[4];
fs.mkdirSync('tests/out', { recursive: true });
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage(); page.on('pageerror', e => console.log('PAGE ERROR', e.message));
await page.emulate({ viewport: { width: 780, height: 390, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' });
await page.evaluateOnNewDocument(() => { localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); });
await page.goto(`http://127.0.0.1:${process.env.PORT || 8791}/?debug&test&q=${q}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready', { timeout: 120000 });
await page.evaluate(() => document.getElementById('startBtn').click());
await page.waitForFunction(() => __k.game.mode === 'story' && __k.story.debug.S.lock <= 0, { timeout: 90000 });
await page.waitForFunction(() => __k.murals && __k.crowd.length > 0, { timeout: 90000 }).catch(() => {});
const frames = n => page.evaluate(async n => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); }, n);
const quiet = () => page.evaluate(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; const c = document.getElementById('dayCard'); if (c) c.hidden = true; });
const out = {};
const shot = async (name, x, z, yaw, rel) => {
  await page.evaluate((x, z, yaw, rel) => { const d = __k.story.debug, p = __k.game.p.pos; p.set(x, 0, (rel ? d.W.routes.gate.z - 12 : 0) + z); d.S.camYaw = yaw; d.snapCam(); }, x, z, yaw, rel); await frames(14);
  out[name] = await page.evaluate(() => ({ calls: __k.renderer.info.render.calls, tris: __k.renderer.info.render.triangles }));
  await page.screenshot({ path: `tests/out/look2-${name}-${q}-${tag}.jpg`, type: 'jpeg', quality: 80 }); };
const sky = async m => { await page.evaluate(m => { const s = document.getElementById('skyMode'); if (!s.options.length) for (const n of ['Auto','Daylight','Rain','Thunderstorm','Night']) s.add(new Option(n, n)); s.value = m; s.dispatchEvent(new Event('change', { bubbles: true })); }, m);
  if (m !== 'Daylight') await page.waitForFunction(m => __k.weather.mode === m, { timeout: 20000 }, m); await frames(20); };
const go = async id => { await page.waitForFunction(() => __k.story.debug.W.routes.canTravel(), { timeout: 30000 }); await page.evaluate(id => __k.story.debug.W.routes.travel(id), id);
  await page.waitForFunction(id => __k.story.area() === id && __k.story.debug.S.lock <= 0 && __k.story.debug.W.routes.built, { timeout: 90000 }, id); await frames(20); };
await quiet();
const sec = p => !only || p.startsWith(only) || only.startsWith(p);
const soak = () => page.evaluate(async () => { for (let i = 0; i < 400 && !(__k.weather.wet > 0.9); i++) await new Promise(requestAnimationFrame); });
if (sec('home') || sec('yard')) { await shot('home', 0, 13, 0); await shot('homepond', Math.cos(3.4916) * 20.7, Math.sin(3.4916) * 20.7, 3.4916);
  for (const m of ['Night', 'Rain', 'Thunderstorm']) { await sky(m); if (m !== 'Night') await soak(); await shot('home-' + m, 0, 13, 0); await shot('yard-' + m, 6, 20, 2.4); await shot('homepond-' + m, Math.cos(3.4916) * 20.7, Math.sin(3.4916) * 20.7, 3.4916); }
  await sky('Daylight'); await frames(10); }
if (sec('dusk')) { // the Auto sky at deep dusk: the weather's own clock is run forward (half a second a frame) to 148 s of its 360
  await sky('Auto'); await page.evaluate(async () => { const pn = performance.now.bind(performance); let off = 0; performance.now = () => pn() + off;
    for (let i = 0; i < 900 && !((__k.weather.elapsed % 360) > 146 && (__k.weather.elapsed % 360) < 150); i++) { off += 500; await new Promise(requestAnimationFrame); } performance.now = () => pn() + off; });
  await shot('dusk-home', 0, 13, 0); await shot('dusk-yard', 6, 20, 2.4); await sky('Daylight'); await frames(10); }
if (sec('river')) { await go(3); await shot('river-a', 0, 9, 0, 1); await shot('river-b', 6, 2, 0.9, 1); await shot('river-e', -4, -6.5, 0.45, 1); await shot('river-f', -11.5, -3, 1.1, 1); await shot('river-g', 5, -1, -0.5, 1); await shot('river-h', -12, 8, 1.9, 1);
  await sky('Night'); await shot('river-Night', 0, 9, 0, 1); await shot('river-Night2', 5, -1, -0.5, 1); await sky('Rain'); await soak(); await shot('river-Rain', -4, -6.5, 0.45, 1); await shot('river-Rain2', 3, 4, 2.2, 1); await sky('Daylight'); await frames(10); }
if (sec('hill')) { await go(4); await shot('hill-a', 0, 9, 0, 1); await shot('hill-b', 6, 2, 0.9, 1); await shot('hill-e', -1, -9, 0, 1); await shot('hill-f', -8, 2, 1.3, 1); await shot('hill-g', 4, -2, 0.6, 1); await shot('hill-h', 0, 4, 3.14, 1);
  await sky('Night'); await shot('hill-Night', -1, -9, 0, 1); await shot('hill-Night2', 4, -2, 0.6, 1); await sky('Rain'); await soak(); await shot('hill-Rain', 0, 9, 0, 1); await sky('Daylight'); }
console.log(JSON.stringify(out)); fs.writeFileSync(`tests/out/look2-${q}-${tag}${only ? '-' + only : ''}.json`, JSON.stringify(out, null, 1));
await browser.close();
