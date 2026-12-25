// The home screen's main button and the pause menu's directory ("Things to do"), with real taps.
// Home: a phone that has never played gets PLAY, the language and "More" (upright); one that has played gets "Continue"
// with the festival day under it and today's panel; Hindi; a phone held sideways keeps the panel beside PLAY.
// Directory: one page of the pause card that fits the screen, every place with a line saying what it is; a tap shows
// the way with the objective beam (and lets go on arrival) or travels; Back and the back key; Hindi; sideways.
//   node tests/menu.mjs        needs tests/serve.mjs
import puppeteer from 'puppeteer';
import fs from 'fs'; import { check, finish, SW, realErrors } from './check.mjs'; fs.mkdirSync('tests/out', { recursive: true });
const BASE = process.argv[2] || 'http://127.0.0.1:8791';
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const yesterday = (() => { const d = new Date(Date.now() - 864e5); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); })();
const SAVE = { ch: 3, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 };

async function open(w, h, { save = null, lang = '', url = '/?debug&q=low', nav = '' } = {}) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), logs = []; page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: { width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: w > h }, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' });
  if (nav) await page.evaluateOnNewDocument(nav => Object.defineProperty(navigator, 'language', { get: () => nav }), nav); // the phone's own language
  await page.evaluateOnNewDocument((save, lang) => {
    // The inline translation has run at interactive. Preloaded models can
    // already have enabled Play by DOMContentLoaded, after the module runs.
    document.addEventListener('readystatechange', () => {
      if (document.readyState !== 'interactive') return;
      window.__first = ['startBtn', 'tagLine', 'quickBtn'].map(id => document.getElementById(id).textContent);
      const b = document.getElementById('startBtn'); window.__said = [b.textContent]; new MutationObserver(() => { if (window.__said.at(-1) !== b.textContent) window.__said.push(b.textContent); }).observe(b, { childList: true, characterData: true, subtree: true }); }); // and every word the main button ever shows
    if (localStorage.getItem('khuntau-seen-tips')) return; localStorage.setItem('khuntau-seen-tips', '1');
    if (save) { localStorage.setItem('khuntau-story', JSON.stringify(save)); localStorage.setItem('khuntau-best', '14'); } if (lang) localStorage.setItem('khuntau-lang', lang); }, save, lang);
  await page.goto(BASE + url, { waitUntil: 'domcontentloaded' });
  const ev = (f, ...a) => page.evaluate(f, ...a), until = (f, ...a) => page.waitForFunction(f, { timeout: 90000 }, ...a);
  await until(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn));
  const tap = async sel => { await page.waitForSelector(sel, { visible: true, timeout: 25000 }); await page.tap(sel); };
  const seen = ids => ev(ids => Object.fromEntries(ids.map(id => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return [id, r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' ? Math.round(r.top) : null]; })), ids);
  return { page, ctx, ev, until, tap, seen, logs };
}
const HOME = ['startBtn', 'langRow', 'moreBtn', 'quickBtn', 'friendsBtn', 'todayTile', 'animalBtn', 'albumBtn', 'keepBtn'];

{ // ---- home: a phone that has never played ----
  const P = await open(390, 780, { url: '/?debug&fest&q=low' }), a = await P.seen(HOME);
  check(await P.ev(() => document.getElementById('startBtn').textContent) === 'Play', 'new phone: the main button says Play');
  check(a.startBtn !== null && a.langRow !== null && a.moreBtn !== null && a.quickBtn !== null && a.friendsBtn !== null && a.todayTile === null && a.animalBtn === null && a.keepBtn === null, 'new phone: PLAY, the language and three small buttons; no tiles, no links');
  check(await P.ev(() => /^Into the village · Day 1 of Sohrai: Um Hilok$/.test(document.getElementById('playSub').textContent)), 'the line under PLAY names the festival day: ' + await P.ev(() => document.getElementById('playSub').textContent));
  await P.page.screenshot({ path: 'tests/out/menu-home-new.jpg', type: 'jpeg', quality: 80 });
  await P.tap('#moreBtn'); const b = await P.seen(HOME);
  check(b.keepBtn !== null, 'a tap on More: its sheet opens with Keep my progress and the rest');
  check(b.quickBtn === a.quickBtn && b.startBtn === a.startBtn && b.langRow === a.langRow, `nothing behind the sheet moved (PLAY ${a.startBtn} -> ${b.startBtn})`);
  await P.page.screenshot({ path: 'tests/out/menu-home-more.jpg', type: 'jpeg', quality: 80 });
  await P.tap('#moreX'); check((await P.seen(HOME)).keepBtn === null, 'its cross closes it');
  await P.tap('#startBtn'); await P.until(() => document.documentElement.classList.contains('story-on'));
  check(true, 'PLAY opens the village'); check(!realErrors(P.logs).length, 'no page errors ' + realErrors(P.logs).join(' | ')); await P.ctx.close(); }

{ // ---- home: a phone held sideways keeps the panel beside PLAY ----
  const P = await open(780, 390, { url: '/?debug&fest&q=low' }), a = await P.seen(HOME);
  check(a.startBtn !== null && a.quickBtn !== null && a.moreBtn !== null && a.todayTile === null, 'new phone held sideways: PLAY and three small buttons, no tiles'); await P.ctx.close(); }

for (const lang of ['', 'hi']) { // ---- home: a player who has been in the village ----
  const P = await open(390, 780, { save: { ...SAVE, ch: 2, fest: { day: 1, on: yesterday, sc: {} } }, lang, url: '/?debug&fest&q=low' }), a = await P.seen(HOME);
  const t = await P.ev(() => ['startBtn', 'playSub', 'tagLine', 'quickBtn'].map(id => document.getElementById(id).textContent));
  check(a.todayTile !== null && a.animalBtn !== null && a.albumBtn !== null && a.quickBtn !== null && a.moreBtn !== null && a.keepBtn === null, (lang || 'en') + ': a returning player has the tiles too; the small links wait behind More');
  if (!lang) check(t[0] === 'Continue' && t[1] === 'Day 2 of Sohrai: Dakay Din', `returning: the button says Continue, the day is under it ("${t[0]}", "${t[1]}")`);
  else check(t[0] === 'आगे खेलो' && t.every(s => s && !/[A-Za-z]{3,}/.test(s)), 'Hindi: the button, the day, the tag line and the quick round are in Hindi: ' + t.join(' | '));
  const f = await P.ev(() => window.__first);
  if (lang) check(f[0] === 'खुल रहा है…' && f.every(x => !/[A-Za-z]{3,}/.test(x)), 'Hindi: the page is in Hindi before the game is up, the loading button too: ' + f.join(' | '));
  else check(f[0] === 'Loading…' && f[1] === 'Snatch the pitha. Dodge the bull.', 'English: the page starts in English');
  await P.page.screenshot({ path: `tests/out/menu-home-back${lang ? '-hi' : ''}.jpg`, type: 'jpeg', quality: 80 }); await P.ctx.close(); }

{ // ---- home: a phone set to Hindi that has never chosen a language ----
  const P = await open(390, 780, { nav: 'hi-IN', url: '/?debug&fest&q=low' }), said = await P.ev(() => window.__said);
  check(said[0] === 'खुल रहा है…' && said.at(-1) === 'खेलो' && said.every(x => !/[A-Za-z]{3,}/.test(x)), 'a phone set to Hindi, nothing saved: the main button never shows an English word while the page loads: ' + said.join(' -> ')); await P.ctx.close(); }

{ // ---- the directory ----
  const P = await open(390, 780, { save: SAVE }), { page, ev, until, tap } = P;
  await tap('#startBtn'); await until(() => __k.game.mode === 'story' && __k.story.debug.S.lock <= 0);
  await ev(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; d.S.mode = 'walk'; });
  const free = () => until(() => __k.game.mode === 'story' && !__k.game.menuOpen);
  const card = () => ev(() => { const r = document.querySelector('.pcard').getBoundingClientRect(), o = document.getElementById('pauseScreen'); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: innerHeight, scroll: o.scrollHeight > o.clientHeight + 1 || o.querySelector('.pcard').scrollWidth > o.querySelector('.pcard').clientWidth + 1 }; });
  const rows = () => ev(() => [...document.querySelectorAll('#dirBox button:not(.btn)')].filter(b => b.getBoundingClientRect().height > 0).map(b => ({ id: b.id, name: b.textContent, d: b.dataset.d || '', h: Math.round(b.getBoundingClientRect().height), cut: b.scrollWidth > b.clientWidth + 1, on: b.classList.contains('on') })));
  const dir = async () => { await tap('#pauseBtn'); await tap('#dirBtn'); await until(() => !document.getElementById('dirBox').hidden); };
  const fits = c => c.top >= 0 && c.bottom <= c.h && !c.scroll;

  async function targets() {
    const sizes = await ev(() => ['howBtn','quitBtn','fsBtn2','langBtn','skyMode'].map(id => {
      const b = document.getElementById(id), r = b.getBoundingClientRect();
      return [id, r.height, b.hidden || b.closest('[hidden]') !== null,
        b.contains(document.elementFromPoint(r.left + r.width/2, r.top + r.height/2))];
    }));
    check(sizes.filter(x => !x[2]).length >= 4 && sizes.every(([,h,hidden,hit]) => hidden || (h >= 44 && hit)),
      'pause links and settings have 44px touch targets with clear centres ' + JSON.stringify(sizes));
  }
  await tap('#pauseBtn'); let c = await card(); await targets();
  check(fits(c), `390x780: the pause card fits the screen (${c.top} to ${c.bottom} of ${c.h})`);
  check(await ev(() => !document.getElementById('dirBtn').hidden && ['farmGo0', 'travel3', 'play-baha'].every(id => document.getElementById(id).getBoundingClientRect().height === 0)), 'the pause card has one "Things to do" button and no loose rows of places');
  await page.screenshot({ path: 'tests/out/menu-pause.jpg', type: 'jpeg', quality: 80 });
  await tap('#dirBtn'); await until(() => !document.getElementById('dirBox').hidden); c = await card(); let r = await rows();
  check(fits(c), `390x780: the directory fits the screen (${c.top} to ${c.bottom} of ${c.h})`);
  const want = ['farmGo3', 'farmGo4', 'farmGo5', 'farmGo6', 'farmGo0', 'farmGo7', 'farmGo1', 'farmGo2', 'farmGo8', 'farmGo9', 'farmGo10', 'lakeGuide', 'neighbourBook', 'villageEvents', 'travel3', 'travel4', 'play-baha', 'play-karam', 'play-tusu'];
  check(want.every(id => r.some(x => x.id === id)) && r.length === want.length, 'it lists the khunt, drums, archery, fishing, farm, hens, market, house, three errands, lakeside farm, neighbours, village events, two villages and three festival games: ' + r.map(x => x.name).join(', '));
  check(r.every(x => x.name && x.d && !x.cut && x.h >= 40), 'every one has a name and a line saying what it is, none cut off, each at least 40 px tall' + r.filter(x => !x.d || x.cut || x.h < 40).map(x => ' ' + x.id + (x.cut ? ' cut' : !x.d ? ' no line' : ' ' + x.h + ' px')).join(','));
  check(await ev(() => document.getElementById('pauseTitle').textContent === 'Things to do' && document.getElementById('resumeBtn').getBoundingClientRect().height === 0), 'the card has turned its page: the title says so, Resume and the settings are away');
  await page.screenshot({ path: 'tests/out/menu-dir.jpg', type: 'jpeg', quality: 80 });

  // a tap shows the way: the menu closes, the objective names the place, the beam stands on it
  await tap('#farmGo4'); await free(); await until(() => document.getElementById('objText').textContent === 'The drums');
  check(await ev(() => { const W = __k.story.debug.W; return W.marker.visible && W.marker.position.distanceTo(W.drumStand) < 0.1; }), 'tap The drums: the menu closes, the objective says The drums, the beam stands at the drummer\'s place');
  await ev(() => { const d = __k.story.debug; __k.game.p.pos.copy(d.W.drumStand); d.snapCam(); });
  await until(() => !__k.story.debug.W.farm.target() && __k.story.debug.S.near && __k.story.debug.S.near.label === 'BEAT');
  check(true, 'arriving lets the guide go: the big button offers BEAT, the objective is the story\'s again (' + await ev(() => document.getElementById('objText').textContent) + ')');
  await dir(); await tap('#farmGo3'); await free(); await until(() => document.getElementById('objText').textContent === 'The khunt');
  check(await ev(() => { const m = __k.story.debug.W.marker; return m.visible && Math.hypot(m.position.x, m.position.z) < 0.1; }), 'tap The khunt: the beam stands on the post');
  await dir(); r = await rows(); check(r.find(x => x.id === 'farmGo3').on && r.filter(x => x.on).length === 1, 'the place you are being shown is marked in the list');
  await tap('#farmGo3'); await until(() => !document.getElementById('farmGo3').classList.contains('on'));
  check(await ev(() => __k.game.menuOpen && !__k.story.debug.W.farm.target()), 'a second tap on it stops the guiding, the list stays open');
  await tap('#dirBack'); check(await ev(() => document.getElementById('dirBox').hidden && document.getElementById('resumeBtn').getBoundingClientRect().height > 0 && document.getElementById('pauseTitle').textContent === 'Paused'), 'Back turns the page back to the pause card');
  await tap('#dirBtn'); await ev(() => window.__appBack()); check(await ev(() => document.getElementById('dirBox').hidden && __k.game.menuOpen), 'the phone\'s back key closes the list first, not the whole menu');
  await ev(() => window.__appBack()); await free();

  // travel from the list, and the list in the other village
  await dir(); await tap('#travel3'); await until(() => __k.story.area() === 3 && !__k.game.menuOpen && __k.story.debug.S.lock <= 0);
  await dir(); r = await rows(); c = await card();
  check(r.some(x => x.id === 'travel1') && !r.some(x => /^farmGo/.test(x.id)) && r.some(x => x.id === 'play-karam') && fits(c), 'in River village the list offers the way home, Hill village and the festival games, not the home village\'s places: ' + r.map(x => x.name).join(', '));
  await page.screenshot({ path: 'tests/out/menu-dir-river.jpg', type: 'jpeg', quality: 80 });
  await tap('#travel1'); await until(() => __k.story.area() === 1 && !__k.game.menuOpen && __k.story.debug.S.lock <= 0);
  check(true, 'and takes you home');

  // when you cannot travel (here: the moment after arriving), the list says why the rows are missing
  await ev(() => { __k.story.debug.S.lock = 9; }); await dir(); r = await rows();
  check(!r.some(x => /^travel|^play-/.test(x.id)) && r.some(x => x.id === 'farmGo0') && await ev(() => { const n = document.getElementById('dirNote'); return n.getBoundingClientRect().height > 0 && n.textContent.length > 20; }), 'no travel just now: the places of the village stay, a line says when travel and the festival games open');
  await ev(() => { __k.story.debug.S.lock = 0; window.__appBack(); window.__appBack(); }); await free();

  // Hindi
  await ev(() => __k.story.setLang('hi')); await dir();
  check(await ev(async () => {
    const label = document.getElementById('farmGo9').textContent;
    const faces = await document.fonts.load('800 14px "Baloo 2"', label);
    return faces.some(face => face.status === 'loaded' && /U\+900-97F/i.test(face.unicodeRange));
  }), 'the bundled Devanagari font loads for the Hindi pork stall label');
  r = await rows();
  const latin = await ev(() => [...document.querySelectorAll('#dirBox *')].filter(e => e.getBoundingClientRect().height > 0 && !e.children.length).map(e => e.textContent + ' ' + (e.dataset.d || '')).filter(s => /[A-Za-z]{3,}/.test(s)));
  check(r.length === want.length && want.every(id => r.some(x => x.id === id)) && !latin.length && r.every(x => x.name && x.d && !x.cut), 'Hindi: every name and line in the list is in Hindi, none cut off' + (latin.length ? ': ' + latin.join(' | ') : '') + r.filter(x => x.cut).map(x => ' ' + x.id).join(''));
  check(await ev(() => !/[A-Za-z]{3,}/.test(document.getElementById('pauseTitle').textContent + document.getElementById('dirBack').textContent)), 'Hindi: the title and Back too');
  await page.screenshot({ path: 'tests/out/menu-dir-hi.jpg', type: 'jpeg', quality: 80 });
  await tap('#dirBack'); check(await ev(() => !/[A-Za-z]{3,}/.test(document.getElementById('dirBtn').textContent)), 'Hindi: the button on the pause card');
  await ev(() => { window.__appBack(); __k.story.setLang('en'); }); await free();

  // sideways and on a small phone
  for (const [w, h] of [[780, 390], [360, 640]]) { await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: w > h }); await ev(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    await tap('#pauseBtn'); const c0 = await card(); await targets(); await tap('#dirBtn'); await until(() => !document.getElementById('dirBox').hidden); c = await card(); r = await rows();
    check(fits(c0) && fits(c), `${w}x${h}: the pause card (${c0.top} to ${c0.bottom}) and the directory (${c.top} to ${c.bottom}) fit the screen (${c.h})`);
    check(r.length === want.length && want.every(id => r.some(x => x.id === id)) && r.every(x => x.name && x.d && !x.cut && x.h >= 38), `${w}x${h}: all ${want.length} rows, none cut off` + r.filter(x => x.cut).map(x => ' ' + x.id).join(','));
    await page.screenshot({ path: `tests/out/menu-dir-${w}x${h}.jpg`, type: 'jpeg', quality: 80 });
    await ev(() => { window.__appBack(); window.__appBack(); }); await free(); }
  check(!realErrors(P.logs).length, 'no page errors ' + realErrors(P.logs).join(' | ')); await P.ctx.close(); }
await finish(browser);
