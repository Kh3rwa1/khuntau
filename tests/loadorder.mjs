// What is asked for, and when, on a first load (12 Dec, design/numbers.md). Before: both music tracks were asked for when the
// page started and stood in the way of the models PLAY waits for; story.js was asked for last, after the villagers and four
// other files, so a tap on PLAY waited; and if story.js could not be loaded, PLAY said 'Opening the village…' for ever.
//   node tests/loadorder.mjs      (static server on 8791)
import puppeteer from 'puppeteer';
import { check, finish, realErrors, SW } from './check.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const logs = [], BASE = process.argv[2] || 'http://127.0.0.1:8791';

// fail: how many times /story.js is refused (0, 1, or 9 = always)
async function phone({ fail = 0, q = '?q=low' } = {}) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); page.setDefaultNavigationTimeout(90000);
  page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  await page.evaluateOnNewDocument(() => { window.__sent = []; window.__pend = 0; navigator.sendBeacon = (u, b) => { if (!/api\/ev/.test(u)) return true; window.__pend++; b.text().then(t => { window.__sent.push(...JSON.parse(t).k); window.__pend--; }); return true; }; });
  const req = [], t0 = Date.now(); let refused = 0;
  await page.setRequestInterception(true);
  page.on('request', r => { const u = new URL(r.url()); req.push({ p: u.pathname, t: Date.now() - t0 });
    if (u.pathname === '/story.js' && refused < fail) { refused++; return r.abort(); } r.continue(); });
  const P = { page, req, close: () => ctx.close(), at: () => Date.now() - t0, asked: re => req.filter(r => re.test(r.p)) };
  P.sent = async () => { await page.evaluate(() => dispatchEvent(new Event('pagehide'))); /* a beacon's body is read asynchronously: wait for all of them (a fixed 250 ms read nothing on a slow CI runner, 15 Dec) */ await page.waitForFunction(() => !window.__pend, { timeout: 15000, polling: 50 }).catch(() => {}); return page.evaluate(() => window.__sent.slice()); };
  P.until = (f, ms = 90000) => page.waitForFunction(f, { timeout: ms, polling: 50 }).then(() => true, () => false);
  await page.goto(BASE + '/' + q, { waitUntil: 'domcontentloaded' }); return P;
}
const playReady = () => !document.getElementById('startBtn').disabled, villageReady = () => document.getElementById('startBtn').dataset.village === 'ready';

{ // nobody touches the screen
  const P = await phone(); check(await P.until(playReady), 'PLAY becomes ready');
  // (on this machine the village is ready a moment after PLAY, so the clock cannot tell them apart: the order of the requests can.
  // The villager models and story.js are asked for when PLAY is ready; the music must come after them)
  const idx = re => P.req.findIndex(r => re.test(r.p)), firstMp3 = idx(/\.mp3$/);
  check(firstMp3 < 0 || (firstMp3 > idx(/worker_female\.json$/) && firstMp3 > idx(/^\/story\.js$/) && idx(/worker_female\.json$/) > 0), 'no music or sound is asked for until PLAY is ready and the village files are on their way');
  check(await P.until(villageReady), 'the village becomes ready'); const tVil = P.at(); await sleep(400);
  const story = P.asked(/^\/story\.js$/)[0], late = P.asked(/^\/(talk|album|life)\.js$/)[0];
  check(!!story && !!late && story.t <= late.t, 'story.js is asked for before talk, album and life, not after them');
  check(P.asked(/^\/sw\.js$/).filter(r => r.t <= tVil).length === 0, 'the offline copy is not started while the village is still loading');
  check(P.asked(/khuntau\.mp3$/).length === 1 && P.asked(/intro\.mp3$/).length === 1, 'with the village ready both tracks are asked for, once each');
  check((await P.sent()).includes('open') && !(await P.sent()).includes('home.tap'), 'a visit nobody touched sends no home.tap');
  await P.close(); }

{ // a tap before anything is ready brings the music; PLAY tapped early waits, is counted, and opens the village by itself
  const P = await phone(); await P.until(() => !!document.getElementById('startBtn'));
  await P.until(playReady); const early = await P.page.evaluate(() => document.getElementById('startBtn').dataset.village !== 'ready');
  await P.page.tap('#startBtn'); await sleep(300);
  check(P.asked(/intro\.mp3$/).length === 1, 'the first touch asks for the music');
  check(await P.until(() => document.documentElement.classList.contains('story-on') || document.getElementById('startScreen').hidden, 120000), 'PLAY tapped' + (early ? ' before the village was ready' : '') + ': the village opens without a second tap');
  const s = await P.sent(); check(s.includes('tap.play') && s.includes('home.tap') && s.includes('village') && (!early || s.includes('play.wait')), 'the tap, the wait and the village are counted (' + s.filter(k => /tap|wait|village/.test(k)).join(' ') + ')');
  await P.close(); }

{ // a tap on something else on the home screen
  const P = await phone(); await P.until(villageReady); await P.page.tap('#moreBtn'); /* a new phone: today's panel is behind More */ await P.page.tap('#boardBtn'); await sleep(300); const s = await P.sent();
  check(s.includes('home.tap') && s.includes('home.other') && !s.includes('tap.play'), 'a tap on the board is home.other, not PLAY (' + s.filter(k => /tap|home/.test(k)).join(' ') + ')'); await P.close(); }

{ // story.js fails once: asked again, the village comes
  const P = await phone({ fail: 1 }); check(await P.until(villageReady, 120000), 'story.js refused once: asked again, and the village is ready');
  check(P.asked(/^\/story\.js$/).length === 2, 'asked for twice'); check(!(await P.sent()).includes('fail.story'), 'not counted as a failure'); await P.close(); }

{ // story.js cannot be had at all: PLAY tapped while waiting does not hang, it starts a round at the khunt
  const P = await phone({ fail: 9, q: '?debug&q=low' }); await P.until(playReady); await P.page.tap('#startBtn');
  check(await P.until(() => window.__k && __k.game.mode === 'play', 120000), 'the village cannot be loaded: the waiting PLAY starts a round at the khunt');
  const s = await P.sent(); check(s.includes('fail.story') && s.includes('play.quick'), 'counted as fail.story (' + s.filter(k => /fail|play/.test(k)).join(' ') + ')');
  await P.close();
  const Q = await phone({ fail: 9, q: '?debug&q=low' }); await Q.until(() => !document.getElementById('quickBtn').disabled, 120000); await sleep(300); await Q.page.tap('#startBtn');
  check(await Q.until(() => window.__k && __k.game.mode === 'play', 60000), 'and a PLAY tapped after the failure starts one too'); await Q.close(); }

const errs = realErrors(logs).filter(l => !/story\.js|dynamically imported module|Failed to fetch/i.test(l));
check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
await finish(browser);
