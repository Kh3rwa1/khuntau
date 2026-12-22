// The counters that count a person, not a page load (12 Dec, design/numbers.md). The old ones add one for every load:
// a player who opens the game five times the day after counts five times in ret.d1. These are sent once per phone:
//   u.day (came today), u.d1 / u.d3 / u.d7 (came 1 / 3 / 7 days after the first day; u.d1p: and had done something then),
//   did (this visit finished something), did.d0 (a new phone did so on its first day), win.* (seconds from PLAY to that).
//   node tests/counts.mjs      (static server on 8791)
import puppeteer from 'puppeteer';
import { check, finish, realErrors, SW } from './check.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const logs = [], URL0 = (process.argv[2] || 'http://127.0.0.1:8791') + '/?debug&q=low';
const ist = off => new Date(Date.now() + 5.5 * 3600e3 + off * 86400e3).toISOString().slice(0, 10);

async function phone(pre = {}, block = false) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); page.setDefaultNavigationTimeout(90000); page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  await page.evaluateOnNewDocument((pre, block) => {
    if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const k in pre) localStorage.setItem(k, pre[k]); } // only the first load: later loads keep what the game wrote
    if (block) Storage.prototype.setItem = function () { throw new Error('storage is off'); };
    window.__sent = []; window.__pend = 0; navigator.sendBeacon = (u, b) => { if (!/api\/ev/.test(u)) return true; window.__pend++; b.text().then(t => { window.__sent.push(...JSON.parse(t).k); window.__pend--; }); return true; };
  }, pre, block);
  const P = { page, close: () => ctx.close(), set: kv => page.evaluate(kv => { for (const k in kv) localStorage.setItem(k, kv[k]); }, kv) };
  P.load = async () => { await page.goto(URL0, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => !document.getElementById('quickBtn').disabled && window.__k, { timeout: 120000 }); };
  // what this visit has sent, after making the page send what it holds
  P.sent = async () => { await page.evaluate(() => dispatchEvent(new Event('pagehide'))); /* a beacon's body is read asynchronously: wait for all of them (a fixed 250 ms read nothing on a slow CI runner, 15 Dec) */ await page.waitForFunction(() => !window.__pend, { timeout: 15000, polling: 50 }).catch(() => {}); return page.evaluate(() => window.__sent.slice()); };
  P.round = async () => { await page.evaluate(() => document.getElementById('quickBtn').click()); await page.waitForFunction(() => __k.game.mode === 'play', { timeout: 60000 });
    await page.evaluate(() => __k.gameOver()); await page.waitForFunction(() => __k.game.mode === 'over', { timeout: 20000 }); };
  await P.load(); return P;
}
const has = (s, ...k) => k.every(x => s.includes(x)), none = (s, ...k) => !k.some(x => s.includes(x));
const WIN = ['win.lt60', 'win.60_120', 'win.120_300', 'win.gt300'];

{ // a new phone, its first day
  const P = await phone(); let s = await P.sent();
  check(has(s, 'open', 'open.new', 'u.day', 'u.new') && none(s, 'u.d1', 'u.d1p', 'u.d3', 'u.d7', 'did', 'did.d0', ...WIN), 'a new phone: counted as come today, nothing done yet (' + s.join(' ') + ')');
  await P.round(); s = await P.sent();
  check(has(s, 'round_end', 'did', 'did.d0', 'win.lt60'), 'its first finished round: did, did.d0 and the time from PLAY (' + s.filter(k => /did|win/.test(k)).join(' ') + ')');
  check(s.filter(k => WIN.includes(k)).length === 1 && s.filter(k => k === 'did').length === 1, 'each of them once');
  await P.load(); s = await P.sent();
  check(has(s, 'open.return') && none(s, 'u.day', 'open.new', 'u.d1'), 'opened again the same day: not a second player (' + s.join(' ') + ')');
  await P.round(); s = await P.sent();
  check(has(s, 'did') && none(s, 'did.d0', ...WIN), 'a second round that day: did for the visit, no second first-day count');
  // the next day
  await P.set({ 'khuntau-first': ist(-1), 'khuntau-new': ist(-1), 'khuntau-uday': ist(-1), 'khuntau-cohort-v1':ist(-1) }); await P.load(); s = await P.sent();
  check(has(s, 'u.day', 'u.d1', 'u.d1p', 'ret.d1', 'u.back'), 'the next day: came back, and had played on the first day (' + s.join(' ') + ')');
  await P.load(); const s2 = await P.sent(); await P.load(); const s3 = await P.sent();
  check(has(s2, 'ret.d1') && has(s3, 'ret.d1') && none(s2, 'u.day', 'u.d1', 'u.d1p') && none(s3, 'u.day', 'u.d1', 'u.d1p'), 'two more loads that day: the old ret.d1 counts each, u.d1 does not');
  await P.round(); s = await P.sent(); check(has(s, 'did') && none(s, 'did.d0', ...WIN), 'a round on the second day is not a first-day win');
  await P.close(); }

{ // came back the next day without having done anything on the first
  const P = await phone({ 'khuntau-first': ist(-1), 'khuntau-new': ist(-1) }), s = await P.sent();
  check(has(s, 'u.day', 'u.d1') && none(s, 'u.d1p', 'open.new'), 'back the next day, nothing done on the first: u.d1 without u.d1p (' + s.join(' ') + ')'); await P.close(); }

for (const [off, want] of [[-3, 'u.d3'], [-7, 'u.d7'], [-2, ''], [-8, ''], [-30, '']]) {
  const P = await phone({ 'khuntau-first': ist(off), 'khuntau-new': ist(off), 'khuntau-did0': '1' }), s = await P.sent(), got = s.filter(k => /^u\.d\d/.test(k));
  check(has(s, 'u.day') && got.join() === (want ? [want].join() : ''), `first came ${-off} days ago: ${want || 'no return bucket'} (${got.join(' ') || 'none'})`); await P.close(); }

{ // a player from before these counters: has played, no first day written
  const P = await phone({ 'khuntau-played': '1' }); let s = await P.sent();
  check(has(s, 'open.return', 'u.day') && none(s, 'open.new', 'u.d1'), 'a player from before: come today, not new');
  await P.round(); s = await P.sent(); check(has(s, 'did') && none(s, 'did.d0', ...WIN), 'their round is not a new phone\'s first win');
  await P.load(); await P.round(); s = await P.sent(); check(has(s, 'did') && none(s, 'did.d0', 'u.day', ...WIN), 'nor on a second load that day (the first load wrote their first day)');
  await P.set({ 'khuntau-first': ist(-1), 'khuntau-uday': ist(-1) }); await P.load(); s = await P.sent();
  check(has(s, 'u.day', 'ret.d1') && none(s, 'u.d1', 'u.d1p'), 'and the day after they are not a new phone come back (' + s.join(' ') + ')'); await P.close(); }

{ // the clock for the first win starts at the phone's first PLAY, not at this visit's
  const P = await phone(); await P.page.evaluate(() => document.getElementById('quickBtn').click()); await P.page.waitForFunction(() => __k.game.mode === 'play', { timeout: 60000 });
  await P.page.evaluate(() => localStorage.setItem('khuntau-play0', Date.now() - 200000)); // that first tap was 200 s ago, and nothing came of it
  await P.load(); await P.round(); const s = await P.sent();
  check(has(s, 'did.d0', 'win.120_300') && none(s, 'win.lt60'), 'gave up, came back the same day and won in seconds: timed from the first PLAY (' + s.filter(k => /win/.test(k)).join(' ') + ')'); await P.close(); }

{ // a phone that keeps nothing (storage refused): the game runs, and it is not counted as a new person on every load
  const P = await phone({}, true); let s = await P.sent();
  check(has(s, 'open') && none(s, 'u.day', 'u.d1'), 'storage refused: the game starts, and no per-phone count is sent (' + s.join(' ') + ')');
  await P.round(); s = await P.sent(); check(has(s, 'round_end', 'did') && none(s, 'did.d0', ...WIN), 'storage refused: the round counts for the visit only'); await P.close(); }

{ // a machine's visit (the app build's emulator opens the page with &test): nothing is counted
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); page.on('pageerror', e => logs.push(e.message)); let here = 0;
  await page.setRequestInterception(true); page.on('request', r => { if (/\/api\/here/.test(r.url())) here++; r.continue(); });
  await page.evaluateOnNewDocument(() => { window.__sent = []; window.__pend = 0; navigator.sendBeacon = (u, b) => { if (!/api\/ev/.test(u)) return true; window.__pend++; b.text().then(t => { window.__sent.push(...JSON.parse(t).k); window.__pend--; }); return true; }; });
  await page.goto(URL0.replace('?debug', '?src=app&test&debug'), { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => !document.getElementById('quickBtn').disabled && window.__k, { timeout: 120000 });
  await page.evaluate(() => document.getElementById('quickBtn').click()); await page.waitForFunction(() => __k.game.mode === 'play', { timeout: 60000 }); await page.evaluate(() => __k.gameOver());
  await sleep(1500); await page.evaluate(() => dispatchEvent(new Event('pagehide'))); await sleep(300);
  const s = await page.evaluate(() => window.__sent.slice());
  check(s.length === 0 && here === 0, '?test (the emulator of the app build): no step is sent and it is not counted as here (' + (s.join(' ') || 'nothing') + ', ' + here + ' heartbeats)'); await ctx.close(); }

check(realErrors(logs).filter(l => !/storage is off/.test(l)).length === 0, 'no page errors' + (realErrors(logs).length ? ': ' + realErrors(logs).slice(0, 3).join(' | ') : ''));
await finish(browser);
