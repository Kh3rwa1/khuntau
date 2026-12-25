// Saves as older versions wrote them, and damaged ones (QA, 19 Dec). A November save (chapter 5, no festival, a streak but no
// days, perf without v:2) keeps its level, best, animal, settings and lands on festival day 4. A damaged story save
// (`painted: null`, `fest: 3`, wrong types) used to throw in story.js: PLAY never reached the village again on that phone,
// or the page never finished loading. Wrong shapes now go back to their defaults and the rest is kept.
//   node tests/savecompat.mjs      (static server on 8791)
import puppeteer from 'puppeteer';
import fs from 'fs'; fs.mkdirSync('tests/out', { recursive: true });
import { check, finish, realErrors, SW } from './check.mjs';
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const BASE = process.argv[2] || 'http://127.0.0.1:8791', sleep = ms => new Promise(r => setTimeout(r, ms));
const ist = (off = 0) => new Date(Date.now() + 5.5 * 3600e3 + off * 86400e3).toISOString().slice(0, 10);
const dk = (off = 0) => { const x = new Date(Date.now() + off * 864e5); return x.getFullYear() + '-' + (x.getMonth() + 1) + '-' + x.getDate(); };
async function play(store) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), logs = []; page.setDefaultNavigationTimeout(120000); page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  if (+process.env.SLOW) await page.evaluateOnNewDocument((ms) => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(t => { const e = performance.now() + ms; while (performance.now() < e); f(t); }); }, +process.env.SLOW); // SLOW=90: about 9 frames a second, like a busy CI runner
  await page.evaluateOnNewDocument((store) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const k in store) localStorage.setItem(k, typeof store[k] === 'string' ? store[k] : JSON.stringify(store[k])); } }, store);
  await page.goto(BASE + '/?debug&fest&q=low', { waitUntil: 'domcontentloaded' });
  const ready = await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), { timeout: 90000 }).then(() => true, () => false);
  const ev = (f, ...a) => page.evaluate(f, ...a); let inVillage = false;
  if (ready) { await ev(() => document.getElementById('startBtn').click()); inVillage = await page.waitForFunction(() => __k.game.mode === 'story' && __k.story.active(), { timeout: 60000 }).then(() => true, () => false); await sleep(1500); }
  return { ready, inVillage, ev, logs, close: () => ctx.close() };
}
{ const P = await play({ 'khuntau-best': '14', 'khuntau-animal': 'black', 'khuntau-meta': { pid: 'abcdefgh12345678', xp: 260, streak: 4, bestStreak: 6, lastDay: ist(-3), day: ist(-3), cnt: { pitha: 3 }, done: {}, shirt: 2 },
    'khuntau-story': { ch: 5, painted: [1, 1, 1], chosen: 2, oiled: 1, garland: 1, done: 1, day: dk(-3), td: { drum: 1, arch: 0, fish: 0, jale: 0 } }, 'khuntau-perf': { q: 1, stage: 2 }, 'khuntau-set': { look: 1.5, snd: 0.4, mus: 0 } });
  check(P.ready && P.inVillage, 'a November save: PLAY goes into the village');
  const s = await P.ev(() => ({ m: JSON.parse(localStorage.getItem('khuntau-meta')), st: JSON.parse(localStorage.getItem('khuntau-story')), best: localStorage.getItem('khuntau-best'), set: __k.SET, animal: localStorage.getItem('khuntau-animal') }));
  check(s.m.xp === 260 && s.m.pid === 'abcdefgh12345678' && s.m.days === 6 && s.m.shirt === 2 && s.best === '14' && s.animal === 'black', `level, player id, days played (the longest streak), shirt, best and animal kept (${JSON.stringify(s.m).slice(0, 160)})`);
  check(s.st.ch === 5 && s.st.painted.join() === '1,1,1' && s.st.fest && s.st.fest.day === 4, `the story keeps chapter 5 and lands on festival day 4 (${JSON.stringify(s.st.fest)})`);
  check(s.set.look === 1.5 && s.set.snd === 0.4 && s.set.mus === 0 && s.set.mute === false, 'the settings are kept');
  check(!realErrors(P.logs).length, 'no page errors (' + realErrors(P.logs).join(' | ') + ')'); await P.close(); }
for (const [name, story] of [['painted: null and other wrong types', { ch: 'x', painted: null, td: 'q', seen: [], fest: { day: 9, on: 4, sc: 'x' }, chosen: 99 }], ['fest: 3', { ch: 1, w: 1, fest: 3 }], ['td without jv', { ch: 2, w: 1, painted: [1, 1, 0], day: dk(), td: { drum: 1 } }]]) {
  const P = await play({ 'khuntau-story': story, 'khuntau-meta': { pid: 'zzzzzzzzzz12', xp: 90, cnt: null, done: 5 } });
  check(P.ready && P.inVillage, `a damaged story save (${name}): the page loads and PLAY still reaches the village`);
  check(await P.ev(() => JSON.parse(localStorage.getItem('khuntau-meta')).xp === 90), `(${name}) the level is not touched`);
  check(!realErrors(P.logs).length, `(${name}) no page errors (` + realErrors(P.logs).join(' | ') + ')'); await P.close(); }
await finish(browser);
