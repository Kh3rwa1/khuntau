// Reasons to come back (public/today.js): today's list on the home screen and in the pause menu, days played in place of
// a streak, the stamp card and the album card, the invitation link, and the counters that say whether any of it is used.
// A new player, a player who comes back the next day (the saved dates are set back, as festival.mjs does), a player who has
// done everything; phone, sideways, laptop, Hindi; real taps and keys; every share path's file, text and link.
//   node tests/return.mjs     (static server on 8791)        SLOW=90 node tests/return.mjs   (about 9 frames a second)
import puppeteer from 'puppeteer';
import fs from 'fs'; fs.mkdirSync('tests/out', { recursive: true });
import { check, finish, realErrors, SW } from './check.mjs';
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const logs = [], SLOW = +process.env.SLOW || 0, BASE = process.argv[2] || 'http://127.0.0.1:8791';
const PHONE = 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile', DESK = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36';
const dkey = (off = 0) => { const d = new Date(Date.now() + off * 864e5); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };   // the story's day key
const ist = (off = 0) => new Date(Date.now() + 5.5 * 3600e3 + off * 86400e3).toISOString().slice(0, 10);                                            // the missions' day key
const ALL_SEEN = { nest: 1, kite: 1, tortoise: 1, cat: 1, toy: 1, hive: 1, couple: 1, dogs: 1, carrier: 1, stall: 1 };

async function open({ w = 390, h = 780, store = {}, lang = 'en', query = 'debug&fest&q=low', share = 'file', wait = true } = {}) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); page.setDefaultNavigationTimeout(90000); page.on('pageerror', e => logs.push(e.message));
  const phone = w < 1000; await page.emulate({ viewport: { width: w, height: h, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone }, userAgent: phone ? PHONE : DESK });
  await page.evaluateOnNewDocument((store, lang, share, SLOW) => {
    if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('khuntau-seen-tips', '1'); if (lang) localStorage.setItem('khuntau-lang', lang);
      for (const k in store) localStorage.setItem(k, typeof store[k] === 'string' ? store[k] : JSON.stringify(store[k])); }
    if (SLOW) { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(t => { const e = performance.now() + SLOW; while (performance.now() < e); f(t); }); } // a busy runner: every frame takes this much longer
    // the share sheet, WhatsApp's window, the clipboard and the step counter, caught for the checks below
    window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; };
    if (share === 'file') { navigator.canShare = () => true; navigator.share = async (d) => { window.__shared = { files: (d.files || []).map(f => ({ name: f.name, type: f.type, size: f.size })), text: d.text || '' }; }; }
    else { try { delete Navigator.prototype.share; delete Navigator.prototype.canShare; } catch (e) {} if (share === 'app') window.SohraiApp = { share: (t) => { window.__app = String(t); }, ready() {}, info: () => '' }; }
    try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__clip = t; } }, configurable: true }); } catch (e) {}
    window.__sent = []; window.__pend = 0; navigator.sendBeacon = (u, b) => { if (!/api\/ev/.test(u)) return true; window.__pend++; b.text().then(t => { window.__sent.push(...JSON.parse(t).k); window.__pend--; }); return true; };
  }, store, lang, share, SLOW);
  const ev = (f, ...a) => page.evaluate(f, ...a), until = (f, ms = 45000, ...a) => page.waitForFunction(f, { timeout: ms, polling: 60 }, ...a).then(() => true, () => false);
  const P = { page, ctx, ev, until };
  P.load = async (q = query) => { await page.goto(BASE + '/?' + q, { waitUntil: 'domcontentloaded' }); if (wait) await page.waitForFunction(() => window.__k && __k.album && __k.today && document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn) && document.querySelector('#missions.td-home'), { timeout: 120000 }); };
  P.frames = (n = 3) => ev(n => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
  P.shown = (sel) => ev((sel) => { const e = document.querySelector(sel); if (!e || e.hidden) return false; const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden'; }, sel);
  P.inside = (sel) => ev((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.width > 20; }, sel);
  P.tap = (sel) => phone ? page.tap(sel) : page.click(sel);
  P.sent = async () => { await ev(() => dispatchEvent(new Event('pagehide'))); await page.waitForFunction(() => !window.__pend, { timeout: 15000, polling: 50 }).catch(() => {}); return ev(() => window.__sent.slice()); };
  P.lines = () => ev(() => [...document.querySelectorAll('#missions li')].map(l => [l.firstChild.textContent, l.lastChild.textContent, l.className]));
  P.tops = () => ev(() => ['lvlLine', 'missions', 'animalBtn', 'boardBtn', 'villageBtn', 'albumBtn', 'startBtn'].map(id => { const e = document.getElementById(id); return e ? Math.round(e.getBoundingClientRect().top * 10) / 10 : null; }).join(','));
  P.village = async () => { await ev(() => document.getElementById('startBtn').click()); await until(() => __k.game.mode === 'story');
    if (await until(() => { const c = document.getElementById('dayCard'); return c && !c.hidden && c.classList.contains('show'); }, 6000)) { await ev(() => document.getElementById('dayCard').click()); await until(() => document.getElementById('dayCard').hidden || !document.getElementById('dayCard').classList.contains('show'), 5000); }
    await until(() => __k.story.debug.S.lock <= 0, 8000); await ev(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; d.S.mode = 'walk'; d.S.lock = 0; }); };
  await P.load(); return P;
}
const shot = (P, name) => P.page.screenshot({ path: `tests/out/return-${name}.jpg`, type: 'jpeg', quality: 78 });
const NEWK = /^(mark\.|today\.|card\.|inv\.|dir\.next|open\.(card|inv)|album\.ring)/;
const BACK = { 'khuntau-name': 'Asha', 'khuntau-best': '9', 'khuntau-first': ist(-1), 'khuntau-played': '1',
  'khuntau-story': { ch: 2, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, seen: { tortoise: 1, kite: 1 }, fest: { day: 1, on: dkey(-1), fin: 0, seen: 1 } },
  'khuntau-meta': { pid: 'returntester0001', xp: 130, streak: 4, bestStreak: 6, lastDay: ist(-9), day: '', cnt: {}, done: {}, shirt: 0, ringMarks: { black: { bits: 1, best: 4 } } } };

{ // ---- a new player on a phone: PLAY and little else; behind More the list says what day 1 is; nothing threatens ----
  const P = await open({ lang: '' }), { ev } = P;
  check(await ev(() => document.documentElement.classList.contains('hs-new')) && !(await P.shown('#today')) && !(await P.shown('#inviteBtn')), 'a new phone: one PLAY button, today\'s list and the invitation are not on it');
  const L = await P.lines();
  check(L.length === 3 && /Day 1: Um Hilok/.test(L[0][0]) && L[0][1] === '+20 XP', 'the list: the first line is festival day 1 with its honest reward (' + L.map(l => l[0] + ' ' + l[1]).join(' | ') + ')');
  check(await ev(() => document.getElementById('streakLine').textContent === 'Johar!' && !/streak|keep it/i.test(document.getElementById('startScreen').innerText)), 'no streak, nothing to lose: a greeting where the streak stood');
  await P.tap('#moreBtn'); check(await P.shown('#inviteBtn'), 'the invitation is behind More'); await P.tap('#moreX');
  const s = await P.sent(); check(!s.some(k => NEWK.test(k)), 'looking at the home screen sends none of the new step names (' + s.join(' ') + ')');
  await shot(P, 'new-phone'); await P.ctx.close();
}

{ // ---- the next day: what is new today, what waits, days played; the whole list; the invitation ----
  const store = JSON.parse(JSON.stringify(BACK)); store['khuntau-meta'].farm = { coins: 12, stock: [0, 0, 0], seeds: [0, 0, 0], plots: [{ kind: 0, end: 1000, wet: false }, null], tools: 0 };
  store['khuntau-meta'].live = { coop: 0, hens: 1, feed: 0, t: Date.now(), acc: 0, owe: 0, nest: 2, eggs: 0, cart: 0, filled: 0, seed: 7 };
  const P = await open({ store }), { ev, page } = P;
  check(await P.until(() => /crop/.test(document.getElementById('missions').textContent), 15000), 'the farm\'s own rules are read once its module is in');
  const L = await P.lines();
  check(/^Day 2: Dakay Din$/.test(L[0][0]) && L[0][1] === '+20 XP', 'a day later: the first line is the day that opened today (' + L[0][0] + ')');
  check(await ev(() => { const s = document.querySelector('#missions li span'); return s.scrollWidth <= s.clientWidth && /Draw the alpana/.test(s.parentNode.title); }), 'and it fits the tile; what to do is in the whole line behind it'); // 2 Jan: 'The story of the da…'
  check(/1 crop is ready to harvest/.test(L[1][0]), 'the second line is what waits: the crop that ripened while away (' + L[1][0] + ')');
  check(/^Not tried yet: archery/.test(L[2][0]), 'the third line is something not tried yet (' + L[2][0] + ')');
  check(await ev(() => document.getElementById('streakLine').textContent === '6 days played' && __k.meta.days === 6 && __k.meta.streak === 4), 'nine days away: "6 days played" (the longest streak the old save had), nothing set back to zero');
  check(await ev(() => !/streak|keep it|lose|hurry|left today/i.test(document.getElementById('startScreen').innerText)), 'no threat and no countdown anywhere on the home screen');
  const box = await ev(() => { const u = document.getElementById('missions'), r = u.getBoundingClientRect(); return { n: u.children.length, h: Math.round(r.height), min: Math.round(parseFloat(getComputedStyle(u).minHeight)), li: [...u.children].map(li => Math.round(li.getBoundingClientRect().height)), ws: getComputedStyle(u.children[0]).whiteSpace }; });
  check(box.n === 3 && box.li[0] > 8 && box.li[0] <= 23 && box.li[1] === 0 && box.li[2] === 0 && box.ws === 'nowrap', 'the Today tile shows the first line, one line high, cut not wrapped ' + JSON.stringify(box));
  const t0 = await P.tops(); await shot(P, 'day2-phone');
  await P.tap('#todayTile'); check(await P.shown('#tdSheet') && await P.inside('#tdSheet .td-top h2') && await P.inside('.td-x'), 'a tap on the list opens the whole of it');
  const txt = await ev(() => [...document.querySelectorAll('#tdSheet .td-col')].map((e, i) => { const h = e.hidden; e.hidden = false; const t = document.querySelectorAll('#tdSheet .ptabs button')[i].textContent + '\n' + e.innerText; e.hidden = h; return t; }).join('\n'));
  check(/Day 2 of Sohrai: Dakay Din/.test(txt) && /Archery at the banana trunk[\s\S]*\+15 XP/.test(txt) && /Snatch|Dodge|Play|Score|Reach|Drink/.test(txt) && /\+20 XP/.test(txt), 'today: the festival day, the village round and the ring\'s three missions, each with what it gives');
  check(/WAITING FOR YOU[\s\S]*1 crop is ready to harvest[\s\S]*2 eggs wait in the nest/i.test(txt) && /Orders at the hens[\s\S]*0\/3/.test(txt), 'what waits: the crop, the eggs, the day\'s three orders');
  check(/Album: 3 of 16[\s\S]*Still to find:/.test(txt) && /Brown bull: 0 of 3 stamps[\s\S]*Next stamp: Snatch a pitha/.test(txt) && /Wardrobe: a new piece at/.test(txt) && /Level 3[\s\S]*6 days played/.test(txt), 'what is kept: album with a clue, the ring stamps with the next one, the wardrobe\'s next piece, level and days');
  check(/NOT TRIED YET/i.test(txt) && !/A round at the khunt/.test(txt.split(/NOT TRIED YET/i)[1]), 'not tried yet: without the khunt round (a best score proves it was played)');
  check(!/Archery|Fishing/.test(txt.split(/NOT TRIED YET/i)[1] || ''), 'not tried yet: nothing that is already on today\'s list above (archery and fishing are there with +15 XP)');
  await shot(P, 'day2-sheet');
  await P.tap('#tdInvite');
  const wa = await ev(() => decodeURIComponent(window.__opened.at(-1) || ''));
  check(/^https:\/\/wa\.me\/\?text=/.test(wa) && /first minute/.test(wa) && /handi/.test(wa) && /khunt/.test(wa) && /\/\?src=inv&from=Asha/.test(wa), 'Invite: WhatsApp opens with what the first minute is and a link that carries src=inv and the name');
  await P.tap('#tdCopy'); check(await P.until(() => /\/\?src=inv&from=Asha$/.test(window.__clip || '') && /copied/i.test(document.querySelector('#tdSheet .td-foot .fine').textContent), 5000), 'Copy the link: the same link, and it says so');
  await ev(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press('Enter'); await P.frames(4);
  check(await P.shown('#tdSheet') && await ev(() => __k.game.mode !== 'story' && !document.getElementById('startScreen').hidden), 'Enter does not start the game behind the list');
  await page.keyboard.press('Escape'); await P.frames(); check(!(await P.shown('#tdSheet')), 'Escape closes it');
  check((await P.tops()) === t0, 'no row of the home screen moved by opening and closing it');
  await P.tap('#todayTile'); await P.tap('.td-x'); check(!(await P.shown('#tdSheet')), 'the cross closes it');
  let s = await P.sent(); check(['today.open', 'today.home', 'inv.share', 'inv.copy'].every(k => s.includes(k)), 'counted: today.open, today.home, inv.share, inv.copy (' + s.filter(k => NEWK.test(k)).join(' ') + ')');
  // into the village: the pause menu's list of places carries the same progress and one suggestion
  await P.village();
  check(await P.until(() => /^Welcome back! 1 crop is ready/.test(document.querySelector('#hint.show')?.textContent || ''), 10000), 'after the day painting, the village welcomes a returning player with the crop ready to harvest');
  await shot(P, 'welcome');
  await P.tap('#pauseBtn'); await P.until(() => !document.getElementById('pauseScreen').hidden); await P.tap('#dirBtn'); await P.until(() => !document.getElementById('dirBox').hidden);
  const D = await ev(() => ({ next: document.getElementById('dirNext').hidden ? '' : document.getElementById('dirNext').textContent, today: !document.getElementById('dirToday').hidden, rows: [...document.querySelectorAll('#dirBox button:not(.btn)')].filter(b => b.getBoundingClientRect().height > 0).map(b => [b.id, b.dataset.p || '', b.classList.contains('td-next') ? 1 : 0]) }));
  const row = id => D.rows.find(r => r[0] === id) || [];
  check(/^Next: 1 crop is ready to harvest/.test(D.next) && row('farmGo0')[2] === 1, 'Things to do: one suggestion on top, the crop that waits, and its row is marked (' + D.next + ')');
  check(row('farmGo5')[1] === '+15 XP' && row('farmGo3')[1] === '0/3' && row('farmGo7')[1] === '0/3' && row('farmGo2')[1] === 'Not tried yet' && row('farmGo0')[1] === '•', 'each place says where it stands: archery +15 XP, the khunt 0/3 missions, the hens 0/3 orders, the house not tried (' + D.rows.map(r => r[0] + ':' + r[1]).join(' ') + ')');
  check(await P.inside('#dirNext') && await P.inside('#dirToday'), 'both fit the card'); await shot(P, 'day2-dir');
  await P.tap('#dirToday'); check(await P.shown('#tdSheet') && /Day 2 of Sohrai/.test(await ev(() => [...document.querySelectorAll('#tdSheet .td-col')].map((e, i) => { const h = e.hidden; e.hidden = false; const t = document.querySelectorAll('#tdSheet .ptabs button')[i].textContent + '\n' + e.innerText; e.hidden = h; return t; }).join('\n'))), 'the whole list opens over the pause menu');
  await ev(() => [...document.querySelectorAll('#tdSheet .td-col')].forEach((c, i) => c.querySelector('[data-k="crops"]') && document.querySelectorAll('#tdSheet .ptabs button')[i].click()));
  check(await P.shown('button[data-k="crops"]') && !await P.shown('[data-k="river"]'), 'the crop has directions and solo players see no multiplayer errands');
  await P.tap('.td-x'); check(!(await P.shown('#tdSheet')) && await ev(() => !document.getElementById('pauseScreen').hidden), 'closing it leaves the pause menu as it was');
  await P.tap('#dirNext');
  check(await P.until(() => !__k.game.menuOpen && __k.story.debug.W.farm.target(), 8000), 'a tap on the suggestion shows the way to the field');
  s = await P.sent(); check(['today.dir', 'dir.next', 'dir.open'].every(k => s.includes(k)), 'counted: today.dir, dir.next');
  await P.tap('#pauseBtn'); await P.tap('#dirBtn'); await P.tap('#dirToday');
  await ev(() => [...document.querySelectorAll('#tdSheet .td-col')].forEach((c, i) => c.querySelector('[data-k="crops"]') && document.querySelectorAll('#tdSheet .ptabs button')[i].click()));
  await ev(() => document.querySelector('button[data-k="crops"]').focus());
  await page.keyboard.press('Enter');
  check(await P.until(() => !__k.game.menuOpen && __k.story.debug.W.farm.target() && document.getElementById('tdSheet').hidden, 8000), 'Enter on an active task resumes the marker instead of clearing it');
  check(await ev(() => { __k.story.setLang('hi'); return /^फिर से स्वागत है! 1 फ़सल/.test(__k.today.welcome()); }), 'return advice also follows Hindi');
  // the first thing done today: one more day played, the same 10 XP as any day
  const xp0 = await ev(() => __k.meta.xp); await ev(() => { const d = __k.story.debug; d.save.alpana = 1; d.festCheck(); });
  check(await ev((xp0) => __k.meta.days === 7 && __k.meta.xp >= xp0 + 10, xp0), 'keeping today\'s part: 7 days played');
  await P.ctx.close();
}

{ // ---- the stamp card: three stamps with one animal, from the result screen, shared as a picture with a counted link ----
  const P = await open({ store: BACK }), { ev, page } = P;
  await ev(() => document.getElementById('quickBtn').click()); await P.until(() => __k.game.mode === 'play');
  await ev(() => { __k.game.runMarks = 7; __k.game.score = 6; __k.gameOver(); }); await P.until(() => __k.game.mode === 'over' && !document.getElementById('ringMarks').hidden && !document.getElementById('overScreen').hidden && document.getElementById('markShare').getBoundingClientRect().width > 0, 30000);
  const mk = await ev(() => { const r = id => { const q = document.getElementById(id).getBoundingClientRect(); return [Math.round(q.left), Math.round(q.right), Math.round(q.top), Math.round(q.bottom)]; }; return { share: r('markShare'), count: r('markCount'), name: r('markAnimal'), hidden: document.getElementById('markShare').hidden, w: innerWidth, h: innerHeight }; });
  check(!mk.hidden && mk.share[0] >= mk.name[1] && mk.share[1] <= mk.count[0] && mk.share[1] - mk.share[0] > 40 && mk.share[3] <= mk.h && mk.share[2] >= 0, 'all three stamps with the brown bull: a Share button between the animal\'s name and the count ' + JSON.stringify(mk));
  let s = await P.sent(); check(['mark.pitha', 'mark.dodge', 'mark.combo', 'mark.all'].every(k => s.includes(k)) && !s.includes('mark.book'), 'counted: each stamp and the full set for one animal, not the whole book');
  await P.tap('#markShare'); check(await P.until(() => { const i = document.querySelector('#tdCard img'); return !document.getElementById('tdCard').hidden && i.naturalWidth === 1080 && i.naturalHeight === 1350; }, 20000), 'the card comes up: 1080 x 1350');
  check(await ev(async () => (await __k.today.compose('ring', 'brown')).painted) && await P.inside('#tdShare'), 'drawn on the Khuntau wall painting the game already carries; Share is on screen');
  await shot(P, 'card-ring');
  fs.writeFileSync('tests/out/return-card-ring-full.jpg', Buffer.from(await ev(async () => { const m = await __k.today.compose('ring', 'brown'), b = new Uint8Array(await m.blob.arrayBuffer()); let o = ''; for (const c of b) o += String.fromCharCode(c); return btoa(o); }), 'base64'));
  await P.tap('#tdShare'); await P.until(() => window.__shared, 15000);
  const sh = await ev(() => window.__shared);
  check(sh && sh.files.length === 1 && sh.files[0].name === 'sohrai-stamps.jpg' && sh.files[0].type === 'image/jpeg' && sh.files[0].size > 40000, 'Share hands the phone a JPEG of it (' + (sh && sh.files[0] ? sh.files[0].size : 0) + ' bytes)');
  check(sh && /all three ring stamps with the Brown bull/.test(sh.text) && /My best round: 6/.test(sh.text) && /\/\?src=card$/.test(sh.text), 'with a text that names the animal and the best round, and a link that carries src=card');
  await page.keyboard.press('Escape'); await P.frames(); check(!(await P.shown('#tdCard')) && await ev(() => __k.game.mode === 'over'), 'Escape closes the card; the result screen is still there');
  s = await P.sent(); check(s.includes('card.ring') && s.includes('card.share'), 'counted: card.ring, card.share');
  check(await ev(() => (JSON.parse(localStorage.getItem('khuntau-tried') || '{}')).ring === 1), 'the round is remembered as tried');
  await P.ctx.close();
}

{ // ---- everything done, in Hindi, sideways: nothing nags; the album shows the ring stamps and shares itself ----
  const marks = {}; for (const a of ['brown', 'white', 'black', 'redcow', 'whitecow']) marks[a] = { bits: 7, best: 20 };
  const store = { 'khuntau-name': 'Asha', 'khuntau-best': '31', 'khuntau-tried': Object.fromEntries('ring arch fish drum hens farm cut photo look house ride river hill talk friends'.split(' ').map(k => [k, 1])),
    'khuntau-story': { ch: 5, done: 1, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, alpana: 1, garland: 1, seen: ALL_SEEN, day: dkey(), td: { drum: 1, arch: 1, fish: 1, jale: 1, jv: [1, 1, 1] }, fest: { day: 5, on: dkey(-3), fin: 1, seen: 5 } },
    'khuntau-meta': { pid: 'returntester0002', xp: 2400, streak: 1, bestStreak: 9, lastDay: ist(-1), day: '', cnt: {}, done: {}, shirt: 0, ringMarks: marks } };
  const P = await open({ w: 780, h: 390, lang: 'hi', store }), { ev, page } = P;
  const L = await P.lines();
  check(/^आज का सब पूरा$/.test(L[0][0]) && L[0][1] === '✓', 'festival kept, village round done: the first line says so with a tick (' + L[0][0] + ')');
  check(L.every(l => !/[A-Za-z]{3,}/.test(l[0])) && await ev(() => /^\d+ दिन खेले$/.test(document.getElementById('streakLine').textContent)), 'Hindi: no English word in the three lines or the days played (' + L.map(l => l[0]).join(' | ') + ')');
  await P.tap('#todayTile'); const txt = await ev(() => [...document.querySelectorAll('#tdSheet .td-col')].map((e, i) => { const h = e.hidden; e.hidden = false; const t = document.querySelectorAll('#tdSheet .ptabs button')[i].textContent + '\n' + e.innerText; e.hidden = h; return t; }).join('\n'));
  check(/सोहराय पूरा/.test(txt) && /तुमने यहाँ सब आज़मा लिया/.test(txt) && /15 में से 15/.test(txt), 'the list: Sohrai complete, all fifteen stamps, everything tried');
  const latin = (txt.match(/[A-Za-z]{3,}/g) || []).filter(w => !/^(WhatsApp|Johar|Sohrai)$/.test(w));
  check(!latin.length, 'Hindi: no English word in the whole list' + (latin.length ? ': ' + [...new Set(latin)].join(', ') : ''));
  check(await P.inside('.td-x') && await ev(() => { const a = [...document.querySelectorAll('#tdSheet .td-col:not([hidden]) .td-row')].map(e => e.getBoundingClientRect()); return a.length > 1 && a[0].right <= a[1].left + 1; }), 'sideways: two columns, the cross on screen');
  await shot(P, 'done-hi-landscape'); await P.tap('.td-x');
  await P.tap('#albumBtn'); await P.until(() => !document.getElementById('album').hidden);
  check(await ev(() => document.querySelectorAll('#album .alb-an').length === 5 && document.querySelectorAll('#album .alb-an i.on').length === 15 && /15\/15/.test(document.querySelector('#album .alb-ring').previousElementSibling.textContent)), 'the album has the ring stamps of all five animals: 15/15');
  check(await ev(() => /16/.test(document.querySelector('#album .alb-top span').textContent) && document.querySelectorAll('#album .alb-card').length === 16), 'and still sixteen cards: the count on the home row is unchanged');
  await ev(() => document.getElementById('albShareAll').scrollIntoView()); await P.frames(); await shot(P, 'album-ring-hi');
  await P.tap('#albShareAll'); check(await P.until(() => { const i = document.querySelector('#tdCard img'); return !document.getElementById('tdCard').hidden && i.naturalWidth === 1080; }, 20000) && await P.inside('#tdShare'), 'Share my album: the album card comes up, Share on screen sideways too');
  check(await ev(async () => (await __k.today.compose('album')).painted), 'every painting it shows was drawn (five days, the keepsake, ten stamps)');
  fs.writeFileSync('tests/out/return-card-album-full.jpg', Buffer.from(await ev(async () => { const m = await __k.today.compose('album'), b = new Uint8Array(await m.blob.arrayBuffer()); let o = ''; for (const c of b) o += String.fromCharCode(c); return btoa(o); }), 'base64'));
  await P.tap('#tdShare'); await P.until(() => window.__shared, 15000); const sh = await ev(() => window.__shared);
  check(sh && sh.files[0] && sh.files[0].name === 'sohrai-album.jpg' && sh.files[0].size > 60000 && /16 में से 16/.test(sh.text) && /\/\?src=card$/.test(sh.text), 'shared: the picture, "16 of 16" in Hindi, the counted link ' + JSON.stringify(sh));
  await page.keyboard.press('Escape'); await P.frames(); check(!(await P.shown('#tdCard')) && await P.shown('#album'), 'Escape closes the card only: the album stays');
  const s = await P.sent(); check(['album.ring', 'card.album', 'card.share'].every(k => s.includes(k)), 'counted: album.ring, card.album, card.share');
  await P.ctx.close();
}

{ // ---- a laptop (no share sheet): the card is saved and WhatsApp Web opens; keys ----
  const P = await open({ w: 1280, h: 720, store: BACK, share: 'none' }), { ev, page } = P;
  await P.tap('#moreBtn'); const lap = await ev(() => ['inviteBtn', 'keepBtn', 'creditsBtn'].map(id => Math.round(document.getElementById(id).getBoundingClientRect().bottom)).concat(innerHeight, document.getElementById('startScreen').scrollHeight));
  check(await P.shown('#inviteBtn') && lap[2] <= lap[3] && lap[4] <= lap[3] + 1, 'laptop: the invitation link and the links under it fit the window without scrolling ' + lap.join(' ')); await P.tap('#moreX');
  await ev(() => document.getElementById('missions').focus()); await page.keyboard.press('Enter'); check(await P.shown('#tdSheet'), 'the list opens with the keyboard'); await shot(P, 'laptop-sheet');
  await page.keyboard.press('Escape'); check(!(await P.shown('#tdSheet')), 'and closes with Escape');
  await P.tap('#moreBtn'); await P.tap('#inviteBtn'); check(/wa\.me\/\?text=.*src%3Dinv/.test(await ev(() => window.__opened.at(-1) || '')), 'Invite a friend on the home screen: WhatsApp Web with the link');
  await ev(() => { window.__dl = []; const c = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__dl.push(this.download); else c.call(this); }; });
  await ev(() => __k.today.card('album')); await P.until(() => document.querySelector('#tdCard img').naturalWidth === 1080, 20000); await page.click('#tdShare');
  check(await P.until(() => window.__dl.length && /wa\.me/.test(window.__opened.at(-1) || '') && /saved/i.test(document.querySelector('#tdCard .fine').textContent), 15000), 'Share on a laptop: the card is downloaded (sohrai-album.jpg), WhatsApp opens with the text, and a line says to attach it');
  check(await ev(() => window.__dl[0] === 'sohrai-album.jpg' && /src%3Dcard/.test(window.__opened.at(-1))), 'the file\'s name and the counted link');
  await P.ctx.close();
}

{ // ---- inside the Android app: text only, through the app's own share sheet ----
  const P = await open({ store: BACK, share: 'app' }), { ev } = P;
  await P.tap('#todayTile'); await P.tap('#tdInvite');
  check(await ev(() => /first minute/.test(window.__app || '') && /\/\?src=inv&from=Asha/.test(window.__app) && !window.__opened.length), 'the invitation goes to the app\'s share sheet, no browser window');
  await P.tap('.td-x'); await ev(() => { window.__app = ''; return __k.today.card('ring', 'black'); }); await P.until(() => document.querySelector('#tdCard img').naturalWidth === 1080, 20000); await P.tap('#tdShare');
  check(await P.until(() => /\/\?src=card$/.test(window.__app || ''), 8000), 'a card in the app: its text with the counted link (the app shares text only)');
  await P.ctx.close();
}

{ // ---- the links, opened: counted, and the invitation says who asks and what comes first; a machine's visit counts nothing ----
  let P = await open({ lang: '', query: 'q=low&src=inv&from=Mina', wait: false }); await P.until(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), 120000);
  const c = await P.ev(() => { const e = document.getElementById('challenge'), r = e.getBoundingClientRect(); return { t: e.textContent, on: !e.hidden && r.height > 0 && r.height < 50 && r.right <= innerWidth, quick: getComputedStyle(document.getElementById('quickBtn')).display, play: document.getElementById('startBtn').textContent }; });
  check(c.on && /^Mina invites you: the village, then the bull$/.test(c.t) && c.quick === 'none' && /Play/.test(c.play), 'an invitation link: one line, who asks and what comes first, above one PLAY button (' + c.t + ')');
  let s = await P.sent(); check(s.includes('open.inv') && s.includes('open.new'), 'counted as open.inv'); await shot(P, 'invited'); await P.ctx.close();
  P = await open({ lang: 'hi', query: 'q=low&src=inv', wait: false }); await P.until(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), 120000);
  check(await P.ev(() => /एक दोस्त ने बुलाया है/.test(document.getElementById('challenge').textContent)), 'in Hindi, and without a name: "a friend"'); await P.ctx.close();
  P = await open({ lang: '', query: 'q=low&src=card', wait: false }); await P.until(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), 120000);
  s = await P.sent(); check(s.includes('open.card') && !s.includes('open.inv') && await P.ev(() => document.getElementById('challenge').hidden), 'a card\'s link: counted as open.card, no line'); await P.ctx.close();
  P = await open({ store: BACK, query: 'debug&fest&q=low&test' }); await P.tap('#todayTile'); await P.tap('#tdInvite'); await P.tap('.td-x');
  s = await P.sent(); check(s.length === 0 && await P.ev(() => window.__noCount === true), 'with ?test in the address nothing at all is counted'); await P.ctx.close();
}

{ // ---- a save from before: its streak is not shown, not reset, and the code that brings progress back still has it ----
  const store = JSON.parse(JSON.stringify(BACK)); store['khuntau-meta'].days = 11;
  const P = await open({ store }), { ev } = P;
  check(await ev(() => document.getElementById('streakLine').textContent === '11 days played' && __k.meta.streak === 4 && __k.meta.bestStreak === 6 && __k.meta.xp === 130), 'a save that already counts days keeps its count; level, XP and the old fields are untouched');
  await P.ctx.close();
}

const errs = realErrors(logs); check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
await finish(browser);
