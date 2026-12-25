// The home screen on a phone held sideways (the app's default) and its two corner buttons (QA, 19 Dec).
// - The today panel's grid track grew to its unwrapped lines (485 px) and ran 40-140 px off the right edge on every landscape
//   phone; 'Keep my progress' and Credits ran under the bottom edge. Now the panel keeps to its column and the three small
//   links sit in one row.
// - The speaker and full-screen buttons were drawn under the home card: they showed, but a tap went to the card.
// - Mute was not kept: a phone muted on the bus played the music again on the next open.
//   node tests/homefit.mjs      (static server on 8791)
import puppeteer from 'puppeteer';
import fs from 'fs'; fs.mkdirSync('tests/out', { recursive: true });
import { check, finish, realErrors, SW } from './check.mjs';
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const logs = [], BASE = process.argv[2] || 'http://127.0.0.1:8791';
async function open(w, h, store = { 'khuntau-story': JSON.stringify({ ch: 1, w: 1, kh: 1 }), 'khuntau-best': '14' }) { // somebody who has played: the tiles are there
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); page.setDefaultNavigationTimeout(120000); page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: { width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: w > h }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  if (+process.env.SLOW) await page.evaluateOnNewDocument((ms) => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(t => { const e = performance.now() + ms; while (performance.now() < e); f(t); }); }, +process.env.SLOW); // SLOW=90: about 9 frames a second, like a busy CI runner
  await page.evaluateOnNewDocument((store) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const k in store) localStorage.setItem(k, store[k]); } }, store);
  const load = async () => { await page.goto(BASE + '/?debug&fest&q=low', { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), { timeout: 120000 }); };
  await load(); return { page, ctx, load, ev: (f, ...a) => page.evaluate(f, ...a) };
}
const box = () => { const s = document.getElementById('startScreen'), r = id => { const e = document.getElementById(id); if (!e || e.hidden || !e.offsetParent) return null; const q = e.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.top), Math.round(q.right), Math.round(q.bottom)]; };
  return { W: innerWidth, H: innerHeight, sw: s.scrollWidth, sh: s.scrollHeight, today: r('today'), keep: r('keepBtn'), credits: r('creditsBtn'), invite: r('inviteBtn'), play: r('startBtn'), quick: r('quickBtn'), more: r('moreBtn'), friends: r('friendsBtn'), tile: r('todayTile'), talk: r('talkBtn'), album: r('albumBtn') }; };
const hits = (id) => { const b = document.getElementById(id); if (!b || b.hidden) return null; const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); };
for (const [w, h] of [[640, 360], [780, 390], [800, 360], [915, 412]]) {
  const P = await open(w, h), b = await P.ev(box);
  check(b.sw <= b.W && b.album && b.album[2] <= b.W, `${w}x${h}: the tiles keep inside the screen, nothing scrolls sideways (tile right ${b.album && b.album[2]}, page ${b.sw} of ${b.W})`);
  check(b.sh <= b.H && ['play', 'quick', 'friends', 'more', 'tile', 'album'].every(k => b[k] && b[k][3] <= b.H), `${w}x${h}: Play, the three small buttons and the tiles are all on screen (${JSON.stringify(b)})`);
  await P.page.tap('#moreBtn'); const m = await P.ev(box); check(m.sh <= m.H && ['keep', 'credits', 'invite'].every(k => m[k] && m[k][1] >= 0 && m[k][3] <= m.H), `${w}x${h}: More opens a sheet that is all on screen (${JSON.stringify([m.keep, m.credits, m.invite])})`); await P.page.tap('#moreX');
  check(await P.ev(hits, 'muteBtn') && (await P.ev(hits, 'fsBtn')) !== false, `${w}x${h}: a tap on the speaker (and full-screen) button reaches it, not the card under it`);
  check(await P.ev(() => { const a = document.getElementById('streakLine').getBoundingClientRect(), m = document.getElementById('muteBtn').getBoundingClientRect(), f = document.getElementById('fsBtn'), o = (p, q) => p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom; return !o(a, m) && (f.hidden || !o(a, f.getBoundingClientRect())); }), `${w}x${h}: the 'days played' line is not under those buttons`);
  if (w === 780) await P.page.screenshot({ path: 'tests/out/homefit-780.jpg', type: 'jpeg', quality: 72 });
  await P.ctx.close();
}
{ // portrait: the buttons answer; mute is kept across a reload
  const P = await open(390, 780);
  check(await P.ev(hits, 'muteBtn'), 'portrait: the speaker button answers a tap on the home screen');
  await P.page.tap('#muteBtn');
  check(await P.ev(() => __k.audio.muted && JSON.parse(localStorage.getItem('khuntau-set')).mute === true), 'a real tap mutes, and it is saved');
  await P.load(); await P.page.tap('#tagLine'); await P.page.waitForFunction(() => __k.audio.master, { timeout: 10000 }).catch(() => {});
  check(await P.ev(() => __k.audio.muted && (!__k.audio.master || __k.audio.master.gain.value === 0) && document.getElementById('muteBtn').getAttribute('aria-label') === 'Unmute sound' && document.getElementById('waves').style.opacity === '0'), 'opened again: still muted (no sound after the first touch, the button shows it)');
  await P.page.tap('#muteBtn');
  check(await P.ev(() => !__k.audio.muted && __k.audio.master.gain.value > 0 && JSON.parse(localStorage.getItem('khuntau-set')).mute === false), 'a tap brings the sound back, and that is saved too');
  await P.ctx.close();
}
{
  const P = await open(360, 640);
  const flat = await P.ev(() => { const s = document.getElementById('startScreen'); s.scrollTop = 999; return s.scrollTop === 0; });
  check(flat && await P.ev(() => { const r = document.getElementById('startBtn').getBoundingClientRect(); return ['muteBtn', 'fsBtn'].every(id => { const b = document.getElementById(id), q = b.getBoundingClientRect(); return b.hidden || r.right < q.left - 5 || r.top > q.bottom + 5 || r.bottom < q.top - 5; }); }), '360px portrait: the home screen does not scroll, and the speaker and full-screen buttons are clear of Play');
  await P.ctx.close();
}
check(!realErrors(logs).length, 'no page errors (' + realErrors(logs).join(' | ') + ')');
await finish(browser);
