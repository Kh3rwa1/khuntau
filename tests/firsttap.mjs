// The first tap on PLAY must not freeze the screen: the world is made ready in small slices behind the menu (warmStep in
// index.html), and a tap that comes too early keeps the painting up with a line of text while the rest is done.
import fs from 'node:fs';
import puppeteer from 'puppeteer';
import { SW, check, finish } from './check.mjs';
fs.mkdirSync('tests/out', { recursive: true });
const errors = [];
async function open(q, { story = null, lang = 'en' } = {}) {
  // Every case is its own phone: its own browser. (26 Dec, CI: with one browser for all, the second page never loaded, opened right after
  // the first had closed in the middle of its drawing; not reproduced in 15 runs.) A page that stays stuck still fails, and says on what.
  const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio'] }), page = await browser.newPage(), waiting = new Set();
  page.on('request', r => waiting.add(r.url())); for (const e of ['requestfinished', 'requestfailed']) page.on(e, r => waiting.delete(r.url()));
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (/Shader Error|VALIDATE_STATUS|ERROR: 0:/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await page.setViewport({ width: 780, height: 390, isMobile: true, isLandscape: true, hasTouch: true, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument((story, lang) => { localStorage.setItem('khuntau-lang', lang); if (story) { localStorage.setItem('khuntau-seen-tips', '1'); localStorage.setItem('khuntau-story', JSON.stringify(story)); } }, story, lang);
  await page.goto('http://127.0.0.1:8791/?debug&still&fest&bull&coach&mercy&test&' + q, { waitUntil: 'domcontentloaded', timeout: 120000 }).catch(e => { console.log(q + ' did not load; still waiting for: ' + ([...waiting].join(' ') || 'no file, so the page or the browser itself is stuck')); throw e; });
  const until = (f, ms = 90000) => page.waitForFunction(f, { timeout: ms, polling: 50 }).then(() => true, () => false);
  check(await until(() => window.__k && document.getElementById('startBtn').dataset.village === 'ready', 120000), q + ': the village is ready');
  return { page, until, ev: (f, ...a) => page.evaluate(f, ...a), close: () => browser.close() };
}
{ // a player who looks at the menu first
  const P = await open('q=low');
  check(await P.until(() => __k.warm.done && !__k.warm.again), 'behind the menu everything is made ready');
  check(await P.ev(() => !__k.drawn && document.getElementById('stage').classList.contains('starting')), 'the painting is still up: nothing of it was seen');
  const same = await P.ev(async () => { // go through it all once more and look after every slice
    const { warm, scene, renderer } = __k, sig = () => { let s = ''; scene.traverse(o => { s += o.layers.mask + (o.visible ? 'v' : '-') + (o.frustumCulled ? 'f' : '-') + o.children.length + ','; }); return s + Object.values(renderer.getViewport(warm.cam.isCamera ? new __k.THREE.Vector4() : 0)).join(); };
    warm.on = false; warm.done = false; warm.list = null; warm.seen = null; let bad = 0, n = 0; // the game's own frames leave it alone meanwhile
    while (!warm.done && n < 3000) { const a = sig(); warm.step(8); if (sig() !== a) bad++; n++; await new Promise(r => setTimeout(r, 4)); }
    warm.on = true; return { bad, n, done: warm.done }; });
  check(same.done && same.n > 5 && same.bad === 0, `every slice leaves the scene as it found it (${same.n} slices, ${same.bad} changed something)`);
  const before = await P.ev(() => __k.renderer.info.programs.length); await P.page.tap('#startBtn');
  check(await P.until(() => __k.drawn && __k.game.mode === 'play' && !document.documentElement.classList.contains('opening')), 'PLAY opens the round');
  const made = await P.ev(() => __k.renderer.info.programs.length) - before; check(before > 15 && made <= 3, `the shaders were there already: ${before} before the tap, ${made} new`);
  await new Promise(r => setTimeout(r, 1200)); await P.page.screenshot({ path: 'tests/out/firsttap-low.jpg', type: 'jpeg', quality: 80 });
  check(await P.ev(() => getComputedStyle(document.getElementById('hudScore')).visibility === 'visible' && !document.getElementById('openingSay')), 'the score is on the screen, the line of text has gone');
  await P.close();
}
{ // a player who taps at once, in Hindi
  const P = await open('q=low', { story: { ch: 2, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1 }, lang: 'hi' });
  const t = await P.ev(() => { __k.warm.done = __k.warm.shown = false; __k.warm.list = null; __k.warm.seen = null; document.getElementById('startBtn').click(); return new Promise(r => { const t0 = performance.now(), out = { said: '', hud: true }; (function look() { const h = document.documentElement, s = document.getElementById('openingSay');
    if (h.classList.contains('opening') && s && !out.said) { out.said = s.textContent; out.hud = [...document.querySelectorAll('.hud')].some(e => getComputedStyle(e).visibility === 'visible'); }
    if (__k.drawn || performance.now() - t0 > 60000) { out.drawn = __k.drawn; return r(out); } setTimeout(look, 10); })(); }); });
  check(/[\u0900-\u097f]/.test(t.said) && !/[A-Za-z]/.test(t.said) && !t.hud, `an early tap says so in Hindi, with no game buttons over the painting (${t.said})`);
  check(t.drawn && await P.until(() => __k.game.mode === 'story' && !document.documentElement.classList.contains('opening')), 'and then the village opens');
  await P.close();
}
{ // a better phone shows the live village behind the menu, shadows and screen effects with it
  const P = await open('q=mid');
  check(await P.until(() => __k.drawn, 60000) && await P.ev(() => __k.game.mode === 'menu' && !document.getElementById('openingArt')), 'a better phone: the live village comes up behind the menu');
  await new Promise(r => setTimeout(r, 2500)); await P.page.screenshot({ path: 'tests/out/firsttap-mid.jpg', type: 'jpeg', quality: 80 });
  await P.close();
}
check(errors.length === 0, 'no page or shader errors ' + errors.join(' | '));
await finish();
