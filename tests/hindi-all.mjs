// Hindi everywhere: with the language set to Hindi, open every screen a player can reach and fail on any English
// word left on it. A scanner in the page reads every visible text node (and placeholders, list options) on every
// change, so lines that only flash (toasts, hints, banners) are caught too. Words on ALLOW are names, key names and
// units that stay in Latin letters in any language. Canvases (share cards, the Village Cup pitch) cannot be read
// this way: their Hindi is checked where the text is composed.
//   node tests/hindi-all.mjs [base] [only-station]      needs tests/serve.mjs      V=1 prints every station's findings as it goes
import puppeteer from 'puppeteer';
import fs from 'fs'; import { check, finish, SW, realErrors } from './check.mjs'; fs.mkdirSync('tests/out', { recursive: true });
const TAB = id => { const p = document.getElementById(id)?.closest('#farmPanel .page[hidden]'); if (p) document.querySelectorAll('#farmPanel .ptabs button')[[...p.parentElement.querySelectorAll('.page')].indexOf(p)].click(); }; // the farm and the market show one page at a time: open the one this button is on
const BASE = process.argv[2] && /^http/.test(process.argv[2]) ? process.argv[2] : 'http://127.0.0.1:8791', ONLY = process.env.ONLY || '';
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const day = n => { const d = new Date(Date.now() - n * 864e5); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
// names and key names that are the same in every language; everything else in Latin letters is a miss
export const ALLOW = ['Sohrai', 'Khuntau', 'Johar', 'XP', 'OK', 'WASD', 'Space', 'Esc', 'Enter', 'Shift', 'English', 'WhatsApp', 'Tumdah', 'Dulor', 'Google', 'Play', 'fps', 'km', 'kg'];

function scanner(allow) { // runs in the page before anything else
  localStorage.setItem('khuntau-lang', 'hi');
  const ok = new Set(allow.map(s => s.toLowerCase())); window.__latin = new Map(); window.__station = 'boot';
  const where = e => { for (let p = e; p && p !== document.body; p = p.parentElement) { if (p.id) return '#' + p.id; } return (e.className && String(e.className).split(' ')[0]) ? '.' + String(e.className).split(' ')[0] : e.tagName.toLowerCase(); };
  const bad = s => (s.match(/[A-Za-z][A-Za-z']+/g) || []).filter(w => !ok.has(w.toLowerCase().replace(/'s$/, '')));
  const note = (e, s) => { s = s.replace(/\s+/g, ' ').trim(); if (!bad(s).length) return; const k = where(e) + ': ' + s.slice(0, 110); if (!window.__latin.has(k)) window.__latin.set(k, window.__station); };
  const seen = e => { if (e.closest('[data-names]')) return false; if (e.checkVisibility && !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  window.__scan = () => { if (!document.body) return;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) { if (!/[A-Za-z]{2}/.test(n.nodeValue)) continue; const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|NOSCRIPT|OPTION)$/.test(p.tagName)) continue; if (seen(p)) note(p, n.nodeValue); }
    for (const e of document.querySelectorAll('input[placeholder],textarea[placeholder]')) if (seen(e)) note(e, e.placeholder);
    for (const e of document.querySelectorAll('select')) if (seen(e)) for (const o of e.options) note(e, o.textContent); };
  let due = 0; const later = () => { if (!due) due = requestAnimationFrame(() => { due = 0; window.__scan(); }); };
  addEventListener('DOMContentLoaded', () => { new MutationObserver(later).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class', 'style', 'placeholder'] }); later(); });
}

const SAVE = { ch: 5, done: 1, w: 1, kh: 1, dl: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 };
async function open(w, h, { save = SAVE, url = '/?debug&q=low', store = {}, mobile = true } = {}) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), logs = []; page.on('pageerror', e => logs.push(e.message));
  if (mobile) await page.emulate({ viewport: { width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: w > h }, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' });
  else await page.setViewport({ width: w, height: h });
  if (process.env.SLOW) await page.evaluateOnNewDocument((ms) => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => raf(t => { const e = performance.now() + ms; while (performance.now() < e); cb(t); }); }, +process.env.SLOW); // SLOW=90: a runner drawing about 9 frames a second
  await page.evaluateOnNewDocument(scanner, ALLOW);
  await page.evaluateOnNewDocument((save, store) => { if (localStorage.getItem('khuntau-seen-tips')) return; localStorage.setItem('khuntau-seen-tips', '1');
    if (save) { localStorage.setItem('khuntau-story', JSON.stringify(save)); localStorage.setItem('khuntau-best', '14'); } for (const k in store) localStorage.setItem(k, typeof store[k] === 'string' ? store[k] : JSON.stringify(store[k])); }, save, store);
  await page.goto(BASE + url, { waitUntil: 'domcontentloaded' });
  const ev = (f, ...a) => page.evaluate(f, ...a), until = (f, ...a) => page.waitForFunction(f, { timeout: 60000 }, ...a);
  await until(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn) && document.documentElement.dataset.words === 'hi'); // the game and words.js are up
  const early = await page.evaluate(() => { const l = [...window.__latin.keys()]; window.__latin.clear(); window.__scan(); return l; }); // what a slow phone reads in English until then: reported, not failed
  const tap = async sel => { await page.waitForSelector(sel, { visible: true, timeout: 20000 }); await page.tap(sel); };
  const frames = n => ev(n => new Promise(r => { (function f() { n-- > 0 ? requestAnimationFrame(f) : r(); })(); }), n); // waits on drawn frames, not the wall clock
  const at = async name => { await frames(3); await ev(name => { window.__scan(); window.__station = name; }, name); };
  const village = async () => { await ev(() => document.getElementById('startBtn').click()); await until(() => __k.game.mode === 'story' && __k.story.debug.S.lock <= 0);
    await ev(() => { const c = document.getElementById('dayCard'); if (c && !c.hidden) c.click(); }); await frames(5);
    await ev(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; d.S.mode = 'walk'; }); };
  return { page, ctx, ev, until, tap, frames, at, village, logs, early, shot: n => page.screenshot({ path: `tests/out/hi-${n}.jpg`, type: 'jpeg', quality: 70 }) };
}
const found = new Map(), stations = [], early = new Set();
async function station(name, fn, opt) { if (ONLY && !name.includes(ONLY)) return; const t0 = Date.now(); let P;
  try { P = await open(...(opt || [390, 780])); await P.at(name); await fn(P); await P.at('after ' + name);
    const l = await P.ev(() => [...window.__latin]), mine = l.filter(([k]) => !found.has(k)); for (const [k, st] of mine) found.set(k, st);
    for (const k of P.early) early.add(k);
    const e = realErrors(P.logs); check(!e.length, name + ': no page errors' + (e.length ? ' ' + e.join(' | ') : '')); stations.push(name);
    check(!mine.length, `${name}: no English on screen (${((Date.now() - t0) / 1000).toFixed(0)} s)` + (mine.length ? '\n     ' + mine.map(([k, st]) => `[${st}] ${k}`).join('\n     ') : ''));
  } catch (e) { check(false, name + ': the walk itself broke: ' + String(e.message).split('\n')[0]); if (P) await P.shot('broke-' + name.replace(/\W+/g, '-')).catch(() => {}); }
  if (P) await P.ctx.close().catch(() => {}); }

await station('home, new phone', async P => { await P.shot('home-new'); await P.tap('#moreBtn'); await P.at('home, More'); await P.frames(20); await P.shot('home-more'); }, [390, 780, { save: null, url: '/?debug&fest&q=low' }]);
await station('home, returning', async P => { await P.frames(20); await P.shot('home-back');
  for (const id of ['animalBtn', 'keepBtn', 'remindBtn', 'villageBtn', 'boardBtn', 'creditsBtn', 'helpBtn', 'friendsBtn', 'lookBtn']) { const had = await P.ev(id => { const b = document.getElementById(id); if (!b || !b.getBoundingClientRect().height) return false; b.click(); return true; }, id); if (had) { await P.at('home > ' + id); await P.frames(20); await P.shot('home-' + id); await P.page.keyboard.press('Escape'); await P.frames(5); await P.ev(() => { for (const x of document.querySelectorAll('.overlay:not([hidden]) .close, .overlay:not([hidden]) [data-close]')) x.click(); }); } }
}, [390, 780, { save: { ...SAVE, ch: 2, fest: { day: 1, on: day(1), sc: {} } }, url: '/?debug&fest&q=low' }]);
await station('pause card', async P => { await P.village(); await P.frames(30); await P.shot('village'); await P.tap('#pauseBtn'); await P.at('pause card'); await P.frames(10); await P.shot('pause');
  await P.tap('#howBtn'); await P.at('how to play'); await P.frames(5); await P.shot('how');
  await P.tap('#dirBtn'); await P.until(() => !document.getElementById('dirBox').hidden); await P.at('things to do'); await P.frames(5); await P.shot('dir'); });

const V3 = { ...SAVE, ch: 3 }, META = { farm: { coins: 400, stock: [3, 2, 1] }, house: { owned: ['indigo'] }, routes: { 3: 1 } };
const menuDir = async P => { await P.tap('#pauseBtn'); await P.tap('#dirBtn'); await P.until(() => !document.getElementById('dirBox').hidden); };
const act = P => P.tap('#actBtn');
await station('album', async P => { await P.tap('#albumBtn'); await P.until(() => document.querySelector('#album .alb-card')); await P.at('album'); await P.frames(10); await P.shot('album');
  const n = await P.ev(() => document.querySelectorAll('#album .alb-card').length);
  for (let i = 0; i < n; i++) { await P.ev(i => document.querySelectorAll('#album .alb-card')[i].click(), i); await P.frames(6); await P.ev(() => window.__scan()); await P.ev(() => { const b = document.querySelector('#albView .linkbtn'); if (b && b.getBoundingClientRect().height) b.click(); }); await P.frames(3); }
}, [390, 780, { save: { ...SAVE, seen: [1, 1, 1, 0, 0, 1, 0, 0, 0, 0], fest: { day: 3, on: day(0), sc: {} } }, url: '/?debug&fest&q=low' }]);
await station('wardrobe', async P => { await P.tap('#lookBtn'); await P.until(() => __k.wardrobe && __k.wardrobe.isOpen()); await P.at('wardrobe'); await P.frames(10); await P.shot('wardrobe');
  const tabs = await P.ev(() => document.querySelectorAll('.wd-tabs button').length);
  for (let i = 0; i < tabs; i++) { await P.ev(i => document.querySelectorAll('.wd-tabs button')[i].click(), i); await P.frames(4);
    for (const lock of await P.ev(() => [...document.querySelectorAll('.wd-opts button')].map((b, j) => j))) { await P.ev(j => { const b = document.querySelectorAll('.wd-opts button')[j]; if (b) b.click(); }, lock); await P.frames(1); } await P.ev(() => window.__scan()); }
  for (const sex of [0, 1]) { await P.ev(sex => { const b = document.querySelector(`.wd-opts button[data-f="sex"][data-v="${sex}"]`); if (b) b.click(); }, sex); await P.frames(3); }
});
await station('settings and photo', async P => { await P.village(); await P.tap('#pauseBtn'); await P.frames(5);
  await P.ev(() => { const s = document.getElementById('seenBtn'); if (s && !s.hidden) s.click(); }); await P.frames(8); await P.at('things seen'); await P.shot('seen');
  await P.ev(() => { const x = document.querySelector('#album .alb-x'); if (x) x.click(); }); await P.frames(4);
  await P.ev(() => { if (document.getElementById('pauseScreen').hidden) document.getElementById('pauseBtn').click(); }); await P.frames(4);
  await P.tap('#photoBtn'); await P.until(() => document.documentElement.classList.contains('photo-on') || document.querySelector('#photo, .ph-bar, #photoUi')); await P.at('photo'); await P.frames(20); await P.shot('photo');
  await P.ev(() => { for (const b of document.querySelectorAll('[id^=ph] button, .ph-bar button, #photo button')) if (/shot|snap|take/i.test(b.id + b.className)) b.click(); }); await P.frames(30); await P.shot('photo2'); });
await station('farm and market', async P => { await P.village(); await P.until(() => __k.story.debug.W.farm && __k.story.debug.W.stock && !__k.story.debug.W.stock.stub);
  for (const i of [0, 1]) { await P.ev(i => { const d = __k.story.debug; __k.game.p.pos.copy(d.W.farm.sites[i]); d.snapCam(); }, i); await P.frames(20); await P.at('farm site ' + i); await act(P); await P.frames(20); await P.shot('farm' + i);
    for (const id of ['plant0-0', 'water0', 'expandPlot', 'buyCart', 'buyHoe', 'buyBucket', 'buyFence', 'sell0', 'buy1', 'sellEggs']) { await P.ev(TAB, id); await P.ev(id => { const b = document.getElementById(id); if (b && b.getBoundingClientRect().height) b.click(); }, id); await P.frames(6); }
    await P.shot('farm' + i + 'b'); await P.ev(() => { __k.story.debug.W.farm.close(); __k.story.debug.W.stock.close(); }); await P.frames(5); }
  await P.ev(() => { const d = __k.story.debug; __k.game.p.pos.copy(d.W.stock.site); d.snapCam(); }); await P.frames(20); await P.at('hens'); await act(P); await P.frames(20); await P.shot('hens');
  for (const id of ['stockCollect', 'stockFeed0', 'stockWater', 'stockBuild', 'buyHen']) { await P.ev(id => { const b = document.getElementById(id); if (b && b.getBoundingClientRect().height) b.click(); }, id); await P.frames(6); } await P.shot('hens2');
}, [390, 780, { save: V3, store: { 'khuntau-meta': META } }]);
await station('house designs', async P => { await P.village(); await menuDir(P); await P.tap('#farmGo2'); await P.until(() => __k.story.debug.W.farm.target()?.pos);
  await P.ev(() => __k.game.p.pos.copy(__k.story.debug.W.farm.target().pos)); await P.frames(20); await act(P); await P.frames(30); await P.at('inside the house'); await P.tap('#decorateBtn'); await P.frames(10); await P.shot('decor');
  const tabs = await P.ev(() => document.querySelectorAll('#decorTabs button').length);
  for (let i = 1; i <= tabs; i++) { await P.tap(`#decorTabs button:nth-child(${i})`); await P.frames(4); await P.ev(() => { for (const b of document.querySelectorAll('[data-item]')) b.click(); }); await P.frames(4); await P.ev(() => { const b = document.getElementById('decorApply'); if (b) b.click(); }); await P.frames(4); }
}, [390, 780, { save: V3, store: { 'khuntau-meta': META } }]);
for (const id of [3, 4]) await station('travel to village ' + id, async P => { await P.village(); await menuDir(P); await P.shot('dir' + id); await P.tap('#travel' + id);
  await P.until(id => __k.game.mode === 'story' && __k.story.area() === id && __k.story.debug.S.lock <= 0 && __k.story.debug.W.routes.built, id); await P.at('village ' + id); await P.frames(40); await P.shot('route' + id);
  for (let k = 0; k < 4; k++) { const ok = await P.ev(() => { const r = __k.story.debug.W.routes, t = r.target(); if (!t || !t.pos) return false; __k.game.p.pos.copy(t.pos); __k.story.debug.snapCam(); return true; }); if (!ok) break; await P.frames(25); await P.ev(() => window.__scan()); await act(P).catch(() => {}); await P.frames(40); }
  await P.shot('route' + id + 'b'); await menuDir(P); await P.frames(5); await P.shot('dir-away' + id);
}, [390, 780, { save: V3, store: { 'khuntau-meta': META } }]);
for (const g of ['baha', 'karam', 'tusu']) await station('festival stage ' + g, async P => { await P.village(); await menuDir(P); await P.tap('#play-' + g); await P.until(g => __k.story.debug.W.games.active === g, g); await P.at(g); await P.frames(40); await P.shot('gather-' + g);
  for (let k = 0; k < 6; k++) { await P.ev(() => { const t = __k.story.debug.W.games.target && __k.story.debug.W.games.target(); if (t && t.pos) { __k.game.p.pos.copy(t.pos); __k.story.debug.snapCam(); } }); await P.frames(20); await P.ev(() => window.__scan()); await act(P).catch(() => {}); await P.frames(20);
    await P.ev(() => { for (const b of document.querySelectorAll('#gatherPads button')) b.click(); for (const id of ['gatherListen', 'gatherDone']) { const b = document.getElementById(id); if (b && b.getBoundingClientRect().height) b.click(); } }); await P.frames(30); }
  await P.shot('gather-' + g + 'b');
}, [390, 780, { save: V3, store: { 'khuntau-meta': META } }]);
await station('rides', async P => { await P.village(); await P.until(() => __k.story.debug.W.rides && __k.story.debug.W.rides.fleet);
  for (const i of [0, 1]) { await P.ev(i => { const d = __k.story.debug, v = d.W.rides.fleet[i], p = __k.game.p; if (d.W.rides.current) return; p.pos.copy(v.mesh.position); p.vel.set(0, 0, 0); d.snapCam(); }, i); await P.frames(25); await P.at('ride ' + i); await act(P); await P.frames(40); await P.shot('ride' + i); await act(P).catch(() => {}); await P.frames(30); } }, [390, 780, { save: V3 }]);
await station('weather list and village walk', async P => { await P.village(); await P.tap('#pauseBtn'); await P.frames(5);
  for (const v of await P.ev(() => [...document.getElementById('skyMode').options].map(o => o.value))) { await P.ev(v => { const s = document.getElementById('skyMode'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, v); await P.frames(10); }
  await P.ev(() => document.getElementById('resumeBtn').click()); await P.frames(10);
  for (const [x, z] of [[0, 4], [0, 30], [45.5, 0], [12, 12]]) { await P.ev((x, z) => { __k.game.p.pos.set(x, 0, z); __k.story.debug.snapCam(); }, x, z); await P.frames(40); await P.ev(() => window.__scan()); await act(P).catch(() => {}); await P.frames(30); }
  await P.ev(() => document.getElementById('jumpBtn') && document.getElementById('jumpBtn').click()); await P.frames(30); await P.shot('walk'); }, [390, 780, { save: V3 }]);
await station('ring, quick round', async P => { await P.ev(() => document.getElementById('quickBtn').click()); await P.until(() => __k.game.mode === 'play'); await P.at('ring'); await P.frames(120); await P.shot('ring');
  await P.ev(() => { __k.award && __k.award(3); }); await P.frames(60); await P.ev(() => { __k.award(6); }); await P.frames(90); await P.shot('ring-stage');
  await P.ev(() => { __k.award(8); }); await P.frames(90); await P.ev(() => { __k.award(10); }); await P.frames(90); await P.ev(() => { __k.hitPlayer && __k.hitPlayer(); }); await P.frames(60);
  await P.tap('#pauseBtn'); await P.at('ring pause'); await P.frames(10); await P.shot('ring-pause'); await P.tap('#howBtn'); await P.frames(5); await P.ev(() => document.getElementById('resumeBtn').click()); await P.frames(10);
  await P.ev(() => __k.gameOver()); await P.until(() => __k.game.mode === 'over'); await P.at('game over'); await P.frames(90); await P.shot('over');
}, [390, 780, { save: V3, url: '/?debug&coach&mercy&q=low' }]);
await station('ring from the khunt, taught round', async P => { await P.village(); await P.ev(() => { __k.game.p.pos.set(0.5, 0, 3.2); __k.story.debug.snapCam(); }); await P.frames(30); await P.at('khunt'); await act(P); await P.frames(30); await P.shot('khunt');
  await P.ev(() => { const d = __k.story.debug; if (d.villageRound) d.villageRound(); }); await P.until(() => __k.game.mode === 'play'); await P.at('village round'); await P.frames(200); await P.shot('vround');
  await P.ev(() => __k.gameOver()); await P.until(() => __k.game.mode === 'over'); await P.at('village round over'); await P.frames(90); await P.shot('vover');
}, [390, 780, { save: V3, url: '/?debug&coach&mercy&fest&q=low' }]);
await station('village cup', async P => { await P.ev(() => document.getElementById('gamesBtn').click()); await P.until(() => document.querySelector('[id^=sport-]')); await P.at('cup'); await P.frames(10); await P.shot('cup');
  for (const id of await P.ev(() => [...document.querySelectorAll('[id^=sport-]')].map(b => b.id))) { await P.tap('#' + id).catch(() => {}); await P.frames(60); await P.ev(() => window.__scan()); await P.shot('cup-' + id); await P.tap('#sportExit').catch(() => {}); await P.frames(10); await P.ev(() => { if (!document.querySelector('[id^=sport-]')?.getBoundingClientRect().height) document.getElementById('gamesBtn').click(); }); await P.frames(10); } });
await station('friends', async P => { await P.ev(() => document.getElementById('friendsBtn').click()); await P.at('friends'); await P.frames(30); await P.shot('friends');
  await P.ev(() => { for (const b of document.querySelectorAll('.overlay:not([hidden]) button')) if (/create|host|make/i.test(b.id)) b.click(); }); await P.frames(60); await P.shot('friends2'); });
await station('new player, first day', async P => { await P.ev(() => document.getElementById('startBtn').click()); await P.until(() => __k.game.mode === 'story'); await P.at('first day');
  for (let k = 0; k < 30; k++) { await P.frames(20); await P.ev(() => { window.__scan(); const c = document.getElementById('dayCard'); if (c && !c.hidden) c.click(); const d = document.getElementById('dlg'); if (d && !d.hidden) d.click(); }); }
  await P.shot('firstday'); }, [390, 780, { save: null, url: '/?debug&fest&coach&mercy&q=low' }]);
await station('laptop', async P => { await P.frames(20); await P.shot('laptop-home'); await P.village(); await P.frames(30); await P.page.keyboard.press('Escape'); await P.frames(10); await P.ev(() => document.getElementById('howBtn').click()); await P.frames(5); await P.shot('laptop-pause'); }, [1280, 720, { save: V3, mobile: false }]);

console.log(`\n${stations.length} stations walked; ${found.size} English lines found`);
if (early.size) console.log(`\nRead in English only until the story and words.js have loaded (a slow phone, the first seconds):\n  ` + [...early].join('\n  '));
await finish(browser);
