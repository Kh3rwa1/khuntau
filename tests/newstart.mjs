// A new player's first PLAY (22 Dec: 7 of 46 new visits got as far as walking in the house): the bull comes first, the house and Gogo after
// the first round; the ring's tips stand clear of the player; "Things to do" starts with three things and grows with the days played.
//   node tests/newstart.mjs   (static server on 8791; ?debug&fest&mercy&coach&bull&few = what real players get; ONLY=dir runs the list alone)
import puppeteer from 'puppeteer';
import fs from 'fs'; fs.mkdirSync('tests/out', { recursive: true });
import { check, finish, realErrors, SW } from './check.mjs';
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const logs = [], REAL = 'http://127.0.0.1:8791/?debug&fest&mercy&coach&bull&few&q=low';
async function open({ w = 780, h = 390, pre = {}, holdStory = false } = {}) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); page.setDefaultTimeout(120000); page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: { width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: w > h }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  await page.evaluateOnNewDocument(pre => { if (sessionStorage.seeded) return; sessionStorage.seeded = 1; for (const k in pre) localStorage.setItem(k, typeof pre[k] === 'string' ? pre[k] : JSON.stringify(pre[k])); }, pre);
  let release = () => {};
  if (holdStory) { const gate = new Promise(r => release = r); await page.setRequestInterception(true); page.on('request', async r => { if (/\/story\.js/.test(r.url())) await gate; r.continue().catch(() => {}); }); }
  await page.goto(REAL, { waitUntil: 'domcontentloaded' });
  const P = { page, release, close: () => ctx.close(), ev: (f, ...a) => page.evaluate(f, ...a), until: (f, ms = 60000, ...a) => page.waitForFunction(f, { timeout: ms, polling: 80 }, ...a).then(() => true, () => false) };
  P.village = () => P.until(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), 120000);
  P.play = async () => { await P.until(() => !document.getElementById('startBtn').disabled, 120000); await page.tap('#startBtn'); };
  P.shot = n => page.screenshot({ path: `tests/out/new-${n}.jpg`, type: 'jpeg', quality: 78 });
  // the tip against the player's body, the score row and the buttons, all in screen pixels
  P.tip = () => P.ev(() => { const h = document.getElementById('hint').getBoundingClientRect(), k = __k, s = y => { const v = k.game.p.pos.clone(); v.y = y; v.project(k.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }, head = s(1.75), foot = s(0);
    const hit = r => h.left < r.right && r.left < h.right && h.top < r.bottom && r.top < h.bottom, half = (foot.y - head.y) * .3;
    const over = ['hudScore', 'pauseBtn', 'hideBtn', 'rollBtn', 'grabBtn', 'ringCue', 'rivalChip'].filter(id => { const e = document.getElementById(id); return e && e.checkVisibility() && hit(e.getBoundingClientRect()); });
    return { shown: document.getElementById('hint').classList.contains('show'), player: hit({ left: head.x - half, right: head.x + half, top: head.y, bottom: foot.y }), over, h: Math.round(h.height), top: Math.round(h.top), inside: h.left >= 0 && h.right <= innerWidth }; });
  return P;
}
const pithaThenOver = async P => { await P.ev(() => { const g = __k.game; g.b.state = 'stunned'; g.b.t = 0; g.b.dur = 9; g.p.state = 'free'; g.p.pos.set(.5, 0, .9); g.coach.dodged = true; /* the lesson wants a dodge before the pitha */ }); await P.until(() => __k.game.p.pos.length() < 1.6); await P.page.tap('#grabBtn'); const ok = await P.until(() => __k.game.pitha >= 1 && !__k.game.coach); await P.ev(() => { __k.game.lives = 0; __k.gameOver(); }); await P.until(() => !document.getElementById('overScreen').hidden); return ok; };

if (process.env.ONLY !== 'dir') {
// ---- first PLAY, held sideways ----
const A = await open(); await A.village();
check(await A.ev(() => document.getElementById('playSub').textContent === 'First the bull, then the village'), 'home: the line under Play says the bull comes first');
await A.play();
check(await A.until(() => __k.game.mode === 'play' && __k.game.coach?.step === 1), 'a new player\'s first Play opens the taught round, not the house');
await A.until(() => document.getElementById('hint').classList.contains('show')); let t = await A.tip();
check(t.shown && !t.player && !t.over.length && t.inside, '780x390: the tip stands clear of the player, the score row and the buttons ' + JSON.stringify(t)); await A.shot('ring');
for (const n of [2, 3, 4]) { await A.ev(n => __k.coachStep(n), n); t = await A.tip(); check(!t.player && !t.over.length && t.inside, `780x390: so does the tip of lesson ${n} ` + JSON.stringify(t)); }
check(await pithaThenOver(A), 'the first pitha ends the lessons'); await A.shot('over');
check(await A.ev(() => { const b = document.getElementById('menuBtn'), r = b.getBoundingClientRect(); return b.textContent === 'Go to the village' && r.height >= 44 && r.top >= 0 && r.bottom <= innerHeight; }), 'after the round the way on is a big button: Go to the village');
await A.page.tap('#menuBtn');
check(await A.until(() => __k.game.mode === 'story' && __k.story.debug.S.inside && __k.story.debug.save.ch === 0), 'it opens the first morning, in the house with Gogo');
check(await A.until(() => document.getElementById('dayCard') && !document.getElementById('dayCard').hidden), 'with the Um Hilok card, as before'); await A.shot('house');
await A.page.reload({ waitUntil: 'domcontentloaded' }); await A.village(); await A.play();
check(await A.until(() => __k.game.mode === 'story'), 'the next Play goes straight to the village'); await A.close();

// ---- upright and on a small phone ----
for (const [w, h] of [[390, 780], [360, 640], [640, 360]]) { const P = await open({ w, h }); await P.play(); await P.until(() => __k.game.coach?.step === 1); for (const n of [1, 2, 3, 4]) { await P.ev(n => __k.coachStep(n), n); t = await P.tip(); check(!t.player && !t.over.length && t.inside, `${w}x${h}: the tip of lesson ${n} is clear of the player and the buttons ` + JSON.stringify(t)); } await P.shot(`ring-${w}x${h}`); await P.close(); }

// ---- Play before the village has loaded, in Hindi ----
{ const P = await open({ holdStory: true, pre: { 'khuntau-lang': 'hi' } }); await P.play();
  check(await P.until(() => __k.game.mode === 'play' && !!__k.game.coach) && await P.ev(() => !__k.story), 'the ring opens while the village is still loading');
  P.release(); await P.village();
  check(await P.ev(() => __k.game.mode === 'play' && !/[A-Za-z]{3,}/.test(document.getElementById('hint').textContent + document.getElementById('hideBtn').textContent)), 'when the translator arrives, the lesson and the buttons turn to Hindi in the middle of the round'); await P.close(); }
{ const P = await open({ holdStory: true }); await P.play(); await P.until(() => !!__k.game.coach); await pithaThenOver(P); await P.page.tap('#menuBtn');
  check(await P.ev(() => !document.getElementById('startScreen').hidden && document.getElementById('startBtn').textContent === 'Opening the village…'), 'done before the village is in: the home screen says it is opening');
  P.release(); check(await P.until(() => __k.game.mode === 'story' && __k.story.debug.S.inside, 120000), 'and it opens by itself'); await P.close(); }
{ const P = await open(); await P.village(); await P.play(); await P.until(() => !!__k.game.coach); await P.page.tap('#pauseBtn'); await P.until(() => __k.game.menuOpen); await P.ev(() => document.getElementById('quitBtn').click());
  check(await P.until(() => __k.game.mode === 'story' && __k.story.debug.S.inside) && await P.ev(() => !__k.game.coach && !document.getElementById('joyGhost').classList.contains('show')), 'leaving the first round from the pause menu goes to the house too, with no lesson left on screen'); await P.close(); }

}
// ---- Things to do ---- (one page; the save is changed under it, as the days would)
{ const day = off => new Date(Date.now() + 5.5 * 3600e3 + off * 864e5).toISOString().slice(0, 10);
  const P = await open({ pre: { 'khuntau-coach': '1', 'khuntau-story': { ch: 3, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 }, 'khuntau-meta': { days: 1, lastDay: day(0) } } }); await P.village(); await P.play(); await P.until(() => __k.game.mode === 'story');
  const free = await P.until(() => { const c = document.getElementById('dayCard'), d = document.getElementById('dlg'); if (c && !c.hidden) c.click(); else if (!d.hidden) d.click(); return __k.story.debug.W.routes.canTravel?.() && (!c || c.hidden); }); check(free, 'in the village, free to walk');
  const list = async (m = {}, ch = 3) => { await P.ev((m, ch) => { document.getElementById('dirBack').click(); if (__k.game.menuOpen) document.getElementById('resumeBtn').click(); Object.assign(__k.meta, m); __k.story.debug.save.ch = ch; }, m, ch);
    // the day's card or a talk can come up while the village runs, and nobody travels then: put it away, then pause in the same breath
    await P.until(() => { const c = document.getElementById('dayCard'), d = document.getElementById('dlg'); if (c && !c.hidden) c.click(); if (!d.hidden) d.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); if (!__k.story.debug.W.routes.canTravel()) return false; document.getElementById('pauseBtn').click(); document.getElementById('dirBtn').click(); return true; });
    return P.ev(() => [...document.querySelectorAll('#dirBox .dir-sec button')].filter(b => b.checkVisibility()).map(b => b.id)); };
  let r = await list(); await P.shot('dir-1'); check(r.join() === 'farmGo3,farmGo4,farmGo6', 'day 1: three things to do, the khunt, the drums and fishing: ' + r);
  check(await P.ev(() => { const n = document.getElementById('dirNext'), t = document.getElementById(n.dataset.way); return !n.hidden && !!t && t.checkVisibility(); }), 'the suggestion points at something on the list');
  r = await list({}, 1); check(r.length === 3 && !r.includes('farmGo4'), 'before the drums are open there are still three: ' + r);
  r = await list({ days: 1, lastDay: day(-1) }); check(r.length === 8 && r.includes('farmGo0') && !r.includes('travel3'), 'the next day: archery, farm, hens, market and house too: ' + r);
  r = await list({ days: 2, lastDay: day(-1) }); check(r.includes('travel3') && r.includes('villageEvents') && !r.includes('play-baha') && !r.includes('interiorGuide'), 'the third day: the other villages, the neighbours and the events: ' + r); await P.shot('dir-3');
  const full = await list({ days: 3, lastDay: day(-1) }); check(full.length >= 19 && await P.ev(() => document.getElementById('dirMore').hidden), 'from the fourth day everything is there: ' + full.length);
  r = await list({ days: 1, lastDay: day(0) }, 5); check(r.length === full.length, 'a player who has finished the story sees everything'); r = await list();
  await P.page.tap('#dirAll'); r = await list(); check(r.length === full.length && await P.ev(() => document.getElementById('dirMore').hidden && JSON.parse(localStorage.getItem('khuntau-set')).all === 1), 'Show everything opens the whole list and is remembered'); await P.close(); }

check(!realErrors(logs).length, 'no page errors' + (realErrors(logs).length ? ': ' + realErrors(logs).slice(0, 3).join(' | ') : ''));
await finish(browser);
