// The ring answers back (1 Jan): the rope that wears and breaks, the bull who learns which way you roll, and today's bull
// (public/daybull.js): the same one for everybody, three tries, a number to beat, one thing in the village that takes away
// his first trick. Each rule is made to happen in the real ring and read from the real screen; what must not change (the
// first stage, the story's finale, the older rounds, practice, what a pitha is worth) is checked too.
//   node tests/daybull.mjs     (static server on 8791)        SLOW=90 node tests/daybull.mjs   (about 9 frames a second)        ONLY=rope
import puppeteer from 'puppeteer';
import fs from 'fs'; fs.mkdirSync('tests/out', { recursive: true });
import { check, finish, realErrors, SW } from './check.mjs';
import { bullOf, readBook, TRICKS, TRIES } from '../public/daybull.js';
const SLOW = +process.env.SLOW || 0, ONLY = process.env.ONLY, logs = [];
const ist = (off = 0) => new Date(Date.now() + 5.5 * 3600e3 + off * 864e5).toISOString().slice(0, 10);

if (!ONLY || ONLY === 'rules') { // the calendar, without a browser
  const days = Array.from({ length: 800 }, (_, i) => new Date(Date.UTC(2027, 0, 1) + i * 864e5).toISOString().slice(0, 10)), B = days.map(bullOf);
  check(B.every((b, i) => JSON.stringify(b) === JSON.stringify(bullOf(days[i]))), 'the same date gives the same bull, for everybody');
  check(B.every((b, i) => !i || b.name !== B[i - 1].name), 'never the same coat two days running, in 800 days');
  check(B.every(b => b.tricks.length && new Set(b.tricks).size === b.tricks.length && b.tricks.every(k => TRICKS[k])), 'every bull has tricks the ring knows, none twice');
  check(B.every(b => b.tricks.length === [3, 1, 1, 2, 2, 2, 2][b.wd]) && B.every((b, i) => !i || b.wd === 1 || b.goal > B[i - 1].goal), 'one trick on Monday, three on Sunday, and more points to beat him every day of the week');
  check(new Set(B.slice(0, 30).map(b => b.name + b.tricks)).size >= 15 && new Set(B.slice(0, 3).map(b => b.prep)).size === 3, 'a month has at least 15 different ones, and what gets you ready changes every day');
  check([null, 5, 'x', [], { n: -1, d: 3 }, { n: 'a', d: { '2027-01-01': null, bad: { t: [1] }, '2027-01-02': { t: [1, -2, 'x', 4, 5, 6], w: 7 } } }].every(r => { const b = readBook(r); return b.n === 0 && Object.values(b.d).every(q => q.t.length <= TRIES && q.w === 0); }), 'a damaged save is read as an empty one, not a crash');
}

const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio'] });
async function open({ w = 832, h = 384, lang = 'en', q = '?debug&day&q=low', store = {}, calm = false, share = true, shift = 0 } = {}) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); page.setDefaultNavigationTimeout(90000); page.on('pageerror', e => logs.push(e.message)); if (calm) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.emulate({ viewport: { width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: w > h }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  await page.evaluateOnNewDocument((lang, store, SLOW, share, shift) => {
    if (shift) { const now = Date.now.bind(Date); Date.now = () => now() + shift * 864e5; }
    if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); const S = { 'khuntau-lang': lang, 'khuntau-seen-tips': '1', 'khuntau-played': '1', 'khuntau-coach': '1', 'khuntau-rounds': '9', 'khuntau-best': '6', 'khuntau-name': 'Mina', 'khuntau-animal': 'whitecow',
      'khuntau-story': { ch: 5, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1, alpana: 1, done: 1 }, ...store }; for (const k in S) if (S[k] !== null) localStorage.setItem(k, typeof S[k] === 'string' ? S[k] : JSON.stringify(S[k])); }
    if (SLOW) { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(t => { const e = performance.now() + SLOW; while (performance.now() < e); f(t); }); }
    if (share) { navigator.canShare = () => false; navigator.share = async d => { window.__shared = d; }; }
    window.__hints = []; document.addEventListener('DOMContentLoaded', () => { const h = document.getElementById('hint'); if (h) new MutationObserver(() => window.__hints.push(h.textContent)).observe(h, { childList: true, characterData: true, subtree: true }); }); // every tip, also one that the next tip replaced (at 9 frames a second they come close together)
    window.__sent = []; window.__pend = 0; navigator.sendBeacon = (u, b) => { if (!/api\/ev/.test(u)) return true; window.__pend++; b.text().then(t => { window.__sent.push(...JSON.parse(t).k); window.__pend--; }); return true; };
  }, lang, store, SLOW, share, shift);
  const ev = (f, ...a) => page.evaluate(f, ...a), until = (f, ms = 60000, ...a) => page.waitForFunction(f, { timeout: ms, polling: 40 }, ...a).then(() => true, () => false);
  const P = { page, ctx, ev, until, shot: n => page.screenshot({ path: `tests/out/day-${n}.jpg`, type: 'jpeg', quality: 78 }) };
  P.load = async (u = q) => { await page.goto('http://127.0.0.1:8791/' + u, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__k && __k.daybull && __k.today && document.getElementById('startBtn').dataset.village === 'ready' && __k.drawn, { timeout: 90000 }); };
  P.frames = (n = 3) => ev(n => new Promise(r => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
  P.sent = async () => { await ev(() => dispatchEvent(new Event('pagehide'))); await until(() => !window.__pend, 15000); return ev(() => window.__sent.slice()); };
  P.click = s => ev(s => document.querySelector(s).click(), s);
  P.face = async () => { await P.click('#quickBtn'); await until(() => !document.getElementById('bullCard').hidden, 8000); await P.click('#bullGo'); return until(() => __k.game.mode === 'play', 15000); };
  // a quiet ring: nobody can be hurt, no handi, and the dice never say feint or double unless asked
  P.calm = (rnd = 0.99) => ev(rnd => { window.__rnd = window.__rnd || Math.random; Math.random = () => rnd; const g = __k.game; g.p.invuln = 9e9; g.p.state = 'free'; __k.hs.next = 9e9; g.hintsShown.tease = true; }, rnd);
  P.stage = pts => ev(pts => { __k.award(pts, 'test'); }, pts).then(() => until(pts => __k.game.stage >= __k.stageOf(pts), 9000, pts));
  // he charges along x = 4 from the far side to the rope's end: no post on the way, no player on it either
  P.pull = async () => { const n = await ev(() => { const g = __k.game; g.p.pos.set(4, 0, 9); g.p.vel.set(0, 0, 0); g.b.pos.set(4, 0, -3); g.b.again = g.b.feinted = true; g.sideN = 0; g.b.read = 0; g.charges = 9; const n = g.charges; __k.setBull('windup', 0.2); return n; });
    return until(n => __k.game.charges > n && __k.game.b.state !== 'charge', 20000, n); };
  await P.load(); return P;
}
const part = (name, f) => (!ONLY || ONLY === name) ? f().catch(e => check(false, `${name}: ${e.message.slice(0, 200)}`)) : null;

/* ---------- home, card, tries, result ---------- */
const home = () => part('card', async () => {
  const P = await open(), { ev, until, page } = P;
  check(await ev(() => document.getElementById('quickBtn').textContent) === "Today's bull", "home: the second button is Today's bull once a round has been played");
  const line = await ev(() => document.querySelector('#missions li').textContent); check(line.includes(bullOf(ist()).name) && /3 tries/.test(line), `and the Today tile begins with him (${line})`);
  await page.tap('#quickBtn'); await P.frames(); await P.shot('card');
  const c = await ev(() => { const e = document.getElementById('bullCard'), b = [...e.querySelectorAll('button')].filter(b => !b.hidden).map(b => b.getBoundingClientRect()); return { on: !e.hidden, text: e.innerText, fits: e.scrollHeight <= e.clientHeight + 1, small: b.filter(r => r.height < 40 || r.width < 44).length, out: b.filter(r => r.bottom > innerHeight || r.right > innerWidth).length }; });
  const B = bullOf(ist()); check(c.on && c.text.includes(B.name) && c.text.includes(String(B.goal)) && /3 tries left/.test(c.text), `a tap opens his card: ${B.name}, ${B.goal} points, 3 tries`);
  check(c.fits && !c.small && !c.out, 'the card fits a phone held sideways, buttons big enough for a thumb');
  check(await ev(() => __appBack() === true && document.getElementById('bullCard').hidden), "Android's back closes it");
  await page.tap('#quickBtn'); await page.keyboard.press('Escape'); check(await ev(() => document.getElementById('bullCard').hidden), 'and so does Escape');
  // the round
  check(await P.face(), 'Face him starts a round'); const T = B.tricks.reduce((m, k) => Object.assign(m, TRICKS[k]), {});
  check(await ev((T, name) => __k.game.day && __k.animal.name === name && __k.bull.root.name !== 'x' && Object.keys(T).every(k => __k.temper()[k] === T[k]), T, B.name), `with his coat and his tricks (${B.tricks.join(', ')}), though your own animal is a cow`);
  check(await ev(() => !__k.daybull.rec().t.length), 'the try is not used before he has charged'); await P.calm();
  await P.click('#pauseBtn'); await P.click('#quitBtn'); await until(() => __k.game.mode === 'menu', 9000);
  check(await ev(() => __k.daybull.left() === 3 && __k.animal.id === 'whitecow' && !__k.game.day), 'leaving before that gives it back, and your own animal is at the post again');
  await P.face(); await P.calm(); await P.pull(); check(await ev(() => __k.daybull.left() === 2), 'his first charge makes it a try');
  await P.click('#pauseBtn'); await P.click('#quitBtn'); await until(() => __k.game.mode === 'menu', 9000); await page.reload({ waitUntil: 'domcontentloaded' }); await P.load();
  check(await ev(() => __k.daybull.left() === 2), 'quitting or closing the game does not give it back');
  // a try lost
  await P.face(); await P.calm(); await P.pull(); await ev(() => { __k.game.score = 0; __k.award(3, 'x'); __k.gameOver(); }); await until(() => !document.getElementById('overScreen').hidden, 15000); await P.frames(6);
  const over = () => ev(() => ({ title: document.getElementById('overTitle').textContent, next: document.getElementById('overNext').textContent, again: document.getElementById('againBtn').textContent, tries: document.getElementById('dayTries').innerText.replace(/\s+/g, ' '), stamps: !document.getElementById('ringMarks').hidden, gains: document.getElementById('gains').innerText, fits: document.querySelector('#overScreen .card').scrollHeight <= innerHeight && document.getElementById('overScreen').scrollHeight <= innerHeight + 1 }));
  let o = await over(); await P.shot('over-lost');
  check(o.next.startsWith(String(B.goal - 3)) && /1 left/.test(o.again), `the result says how far you were and what is left (${o.next} / ${o.again})`);
  check(/0 3 –/.test(o.tries) && !o.stamps, `the three tries stand where the stamps stand in other rounds (${o.tries})`);
  check(o.gains.includes('Tomorrow: ' + bullOf(ist(1)).name), 'and who waits tomorrow'); check(o.fits, 'without scrolling');
  // a try won
  await P.click('#againBtn'); await until(() => __k.game.mode === 'play', 9000); await P.calm(); await P.pull(); const xp = await ev(() => __k.meta.xp);
  await ev(n => { __k.game.score = 0; __k.award(n, 'x'); __k.gameOver(); }, B.goal + 2); await until(() => !document.getElementById('overScreen').hidden, 15000); await P.frames(6); o = await over(); await P.shot('over-won');
  check(/beat today's bull/.test(o.title) && /Bells won: 1/.test(o.next) && o.again === 'Practise', `beaten: ${o.title} ${o.next}, and then practice (${o.again})`);
  check(await ev(xp => __k.meta.xp - xp >= 25, xp), '25 XP for it'); check(await ev(() => JSON.parse(localStorage.getItem('khuntau-meta')).bull.n === 1), 'kept on the phone');
  await P.click('#shareScoreBtn'); await until(() => !!window.__shared, 15000); const sh = await ev(() => window.__shared.text); check(/🟧/.test(sh) && /try 3 of 3/.test(sh) && sh.includes('&bull=' + ist()) && sh.includes('beat=' + (B.goal + 2)) && sh.split('\n').length === 8, 'the shared lines: his name, a row for each try, and a link to the same bull\n       ' + sh.replace(/\n/g, '\n       '));
  await P.click('#againBtn'); await until(() => __k.game.mode === 'play', 9000); await P.calm(); await P.pull(); await ev(() => { __k.award(40, 'x'); __k.gameOver(); }); await until(() => !document.getElementById('overScreen').hidden, 15000);
  check(await ev(() => __k.daybull.rec().t.length === 3 && Math.max(...__k.daybull.rec().t) < 30 && JSON.parse(localStorage.getItem('khuntau-meta')).bull.n === 1), 'practice is played like any round and changes nothing of it');
  await P.click('#menuBtn'); await until(() => __k.game.mode === 'menu', 9000); check(await ev(() => __k.animal.id === 'whitecow' && /White cow/.test(document.getElementById('animalName').textContent)), 'back on the home screen with your own animal');
  await P.click('#quickBtn'); await P.frames(); const done = await ev(() => document.getElementById('bullCard').innerText); check(/Beaten!/.test(done) && /Tomorrow: /.test(done) && await ev(() => document.querySelectorAll('.bd-week .won').length === 1), 'his card says so, with a bell on today');
  await P.click('#bullOwn'); await until(() => __k.game.mode === 'play', 9000); check(await ev(() => !__k.game.day && __k.animal.id === 'whitecow' && __k.game.mod === null), 'Quick round is still one tap away, with your own animal');
  const sent = await P.sent(); check(['bull.card', 'bull.go', 'bull.win', 'bull.share', 'bull.practise', 'bull.own'].every(k => sent.includes(k)), 'counted: ' + [...new Set(sent.filter(k => /^bull\./.test(k)))].join(' '));
  await P.ctx.close();
});

/* ---------- Sunday, the whole week beaten: the longest result there is, on the smallest phone ---------- */
const week = () => part('week', async () => {
  const wd = new Date(ist() + 'T00:00:00Z').getUTCDay(), shift = (7 - wd) % 7, d = {}; for (let i = 1; i < 7; i++) d[ist(shift - i)] = { t: [9, 30], w: 1 };
  const P = await open({ lang: 'hi', w: 640, h: 360, shift, store: { 'khuntau-animal': 'brown', 'khuntau-meta': { bull: { n: 6, d } } } }), { ev, until } = P, B = bullOf(ist(shift)); check(B.wd === 0 && B.tricks[0] === 'rope', 'Sunday: the worst one, and his rope is nearly worn through');
  await P.click('#quickBtn'); await P.frames(); await P.shot('card-sunday'); check(await ev(() => document.querySelectorAll('.bd-week .won').length === 6 && document.getElementById('bullCard').scrollHeight <= innerHeight + 1), 'six bells on his card, three tricks, and it still fits');
  await P.click('#bullGo'); await until(() => __k.game.mode === 'play', 15000); await P.calm(); check(await ev(() => __k.ropeMax && __k.game.strands === 2 && !document.getElementById('strands').hidden && document.querySelectorAll('#strands i').length === 2), 'two strands only, from the first charge'); await P.pull();
  const xp = await ev(() => __k.meta.xp); await ev(n => { __k.award(n + 8, 'पीठा!'); __k.game.pitha = 9; __k.gameOver(); }, B.goal); await until(() => !document.getElementById('overScreen').hidden, 15000); await P.frames(6); await P.shot('over-week');
  const o = await ev(() => ({ t: document.getElementById('gains').innerText, h: document.getElementById('overScreen').scrollHeight, c: [...document.querySelectorAll('#overScreen .card button, #overScreen .card a')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect()).filter(r => r.bottom > innerHeight + 1 || r.top < -1).length }));
  check(/\+100/.test(o.t) && await ev(xp => __k.meta.xp - xp >= 125, xp), 'the whole week beaten: +100 XP more'); check(o.h <= 361 && !o.c, `the longest result fits 640x360 without scrolling (${o.h})`); await P.ctx.close();
});

/* ---------- the rope ---------- */
const ropes = () => part('rope', async () => {
  const P = await open({ store: { 'khuntau-animal': 'brown' } }), { ev, until } = P; await P.click('#quickBtn'); await P.click('#bullOwn'); await until(() => __k.game.mode === 'play', 15000); await P.calm();
  const strands = () => ev(() => ({ n: __k.game.strands, on: !document.getElementById('strands').hidden, off: document.querySelectorAll('#strands .off').length }));
  await P.pull(); let s = await strands(); check(s.n === 4 && !s.on, 'stage 1 is the old game: the rope does not wear and nothing is drawn');
  await P.stage(3); s = await strands(); check(s.on && s.off === 0, 'from stage 2 his rope is drawn under the lamps: four strands');
  await P.pull(); s = await strands(); check(s.n === 3 && s.off === 1, 'he runs to its end: one strand goes'); check(await ev(() => window.__hints.some(t => /rope is wearing out/.test(t))), 'and you are told what to do about it');
  // into the post
  const bonk = async () => { const n = await ev(() => { const g = __k.game; g.p.pos.set(0, 0, 5); g.p.vel.set(0, 0, 0); g.b.pos.set(0, 0, -5); g.b.yaw = 0; g.b.again = g.b.feinted = true; g.sideN = 0; __k.setBull('windup', 0.15); return g.charges; }); return until(n => __k.game.charges > n && __k.game.b.state === 'stunned', 20000, n); };
  check(await bonk() && (await strands()).n === 4, 'he slams the post: they tie it back'); await bonk(); check((await strands()).n === 4, 'never more than it had');
  await P.pull(); await P.pull(); await P.pull(); s = await strands(); check(s.n === 1 && await ev(() => document.getElementById('strands').classList.contains('last') && __k.rope.material.color.g < 0.7), 'one strand left: it turns red under the lamps and in the ring'); await P.shot('rope-last');
  const sc = await ev(() => __k.game.score); await P.pull(); check(await ev(() => __k.game.loose > 5 && __k.game.looseN === 1), 'the last one goes: the rope is broken');
  check(await ev(() => /rope broke/i.test(document.getElementById('stageBanner').textContent) && document.getElementById('stageBanner').classList.contains('show') && !document.getElementById('hint').classList.contains('show')), 'with a banner, and no old tip behind it'); await P.shot('loose');
  check(await ev(() => { const a = __k.game.score; document.getElementById('leaveBtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); return !__k.game.left && __k.game.mode === 'play' && __k.game.score === a; }), 'nobody walks out while he is loose');
  const far = await ev(async () => { const g = __k.game; let far = 0, n = 0, c0 = g.charges, post = 0; g.p.pos.set(9, 0, 5); while (g.loose > 0 && n++ < 4000) { await new Promise(r => requestAnimationFrame(r)); far = Math.max(far, g.b.pos.length()); if (g.b.state === 'watch' || g.b.state === 'recover') { const s = (g.charges - c0) % 2 ? 1 : -1; g.p.pos.set(9.4, 0, 4.5 * s); } if (g.b.state === 'stunned') post = 1; } return { far, charges: g.charges - c0, post, state: g.b.state, cue: 0 }; });
  check(far.far > 8 && far.far <= 10.8, `loose, he goes anywhere in the ring (${far.far.toFixed(1)} m from the post; the rope is 6.2) and never into the people`); check(far.charges >= 3, `and comes again and again: ${far.charges} charges`);
  check(!far.post && await ev(sc => __k.game.score - sc === 3, sc), 'you lasted it out: +3, and no points for each dodge on the way'); check(await until(() => __k.game.b.state === 'watch' && __k.game.b.pos.length() <= 6.3, 30000), 'he is led back inside his rope'); check((await strands()).n === 4, 'which is whole again');
  // into the post while loose
  await ev(() => { __k.game.strands = 1; }); await P.pull(); await until(() => __k.game.loose > 0 && __k.game.b.state === 'watch', 20000); const s1 = await ev(() => __k.game.score); await bonk();
  check(await ev(s1 => !(__k.game.loose > 0) && __k.game.score - s1 === 5 && __k.game.b.state === 'stunned' && __k.game.b.dur >= 2.3, s1), 'loose and into the post: tied at once, +5, and a long dizzy spell');
  // a pitha under his nose
  await ev(() => { __k.game.strands = 1; }); await P.pull(); const g1 = await ev(async () => { const g = __k.game; g.combo = 0; g.pithaReady = true; __k.pitha.userData.gold = false; g.p.state = 'free'; g.p.pos.set(0, 0, 1.1); g.b.pos.set(8, 0, 6); __k.setBull('recover', 9); const a = g.score; __k.input.grab = true; for (let i = 0; i < 400 && g.score === a; i++) await new Promise(r => requestAnimationFrame(r)); return [g.score - a, document.getElementById('popSmall').textContent]; });
  check(g1[0] === 3 && /Brave/.test(g1[1]), `a pitha taken while he is loose pays 2 more (+${g1[0]})`);
  // hit while loose: one lamp, and they come running
  const h = await ev(async () => { const g = __k.game; g.p.state = 'free'; g.p.invuln = 0; const lamps = g.lives, a = g.score, before = g.loose; g.b.dir.set(0, 0, 1); __k.hitPlayer(); const left = g.loose; g.p.invuln = 9e9; for (let i = 0; i < 4000 && g.loose > 0; i++) await new Promise(r => requestAnimationFrame(r)); return { lamps: lamps - g.lives, left, before, got: g.score - a }; });
  check(h.lamps === 1 && h.left <= 2.5 && h.before > 2.5 && h.got === 0, `hit by him: one lamp, they all run in (${h.before.toFixed(1)} -> ${h.left.toFixed(1)} s), and no points for it`);
  check(await ev(() => { const g = __k.game; g.score = 15; g.stage = 4; return __k.game.b && (g.strands = 9, true); }), 'set to stage 4'); await ev(() => { __k.game.strands = 1; }); await P.pull(); check(await ev(() => Math.round(__k.game.looseAll) === 12), 'further on he is loose for longer (12 s in stage 4)');
  // leave the ring while he is loose
  await P.click('#pauseBtn'); await P.click('#quitBtn'); await until(() => __k.game.mode === 'menu', 9000); check(await ev(() => !(__k.game.loose > 0) && __k.rope.material.color.getHex() === 0xffffff && __k.game.b.pos.length() <= 6.2 && !__k.readMark.visible), 'leaving the ring leaves nothing of it behind');
  // the story's finale and plain ?debug
  await ev(() => { __k.game.storyRun = true; __k.startGame(); }); await P.calm(); await ev(() => { __k.game.stage = 5; }); await P.pull(); check(await ev(() => __k.game.strands === 4 && !(__k.game.loose > 0) && document.getElementById('strands').hidden), "the story's finale is untouched"); await P.ctx.close();
  const O = await open({ q: '?debug&q=low&test' }); check(await O.ev(() => document.getElementById('quickBtn').textContent) === 'Quick round', 'plain ?debug: Quick round as before'); await O.click('#quickBtn'); await O.until(() => __k.game.mode === 'play', 15000); await O.calm(); await O.stage(3); await O.pull(); await O.pull(); check(await O.ev(() => document.getElementById('strands').hidden && !(__k.game.loose > 0) && __k.game.b.read === 0), 'and the ring of the older tests'); await O.ctx.close();
});

/* ---------- the rope makes the lamps' box taller: nothing may lie on it, on any phone ---------- */
const hud = () => part('hud', async () => {
  for (const [w, h] of [[832, 384], [640, 360], [390, 780], [360, 640]]) { const P = await open({ w, h, store: { 'khuntau-animal': 'brown' } }), { ev, until } = P; // the third festival day and a fish from the pond: five lamps, the most there can be
    await ev(() => { const g = __k.game; g.mod = __k.buildMod({ day: 3, fish: 1 }); g.villageRun = true; g.storyRun = g.online = false; __k.startGame(); }); await until(() => __k.game.mode === 'play', 15000); await P.calm(); await ev(() => { __k.boardData = { top: [{ n: 'Paritosh Hembr', p: 40 }] }; __k.game.t = 80; }); await P.stage(5); await ev(() => { __k.game.strands = 2; }); await P.pull(); await P.frames(4);
    await until(() => !document.getElementById('strands').getAnimations().length, 15000); // a pull makes the rope bounce for 0.38 s, up to 24 px out of its box: measured in that blink, CI went red on 1 Jan
    const r = await ev(() => { const $ = id => document.getElementById(id), R = e => e.getBoundingClientRect(), on = e => e && !e.hidden && R(e).width > 0, over = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1; $('comboChip').hidden = false; $('combo').textContent = '5'; $('ringCue').hidden = false; $('ringCue').firstElementChild.textContent = 'He is loose!';
      const box = R($('lamps')), st = R($('strands')), L = [...document.querySelectorAll('#lamps svg')].map(R), things = ['rivalChip', 'ringCue', 'hint', 'comboChip', 'pauseBtn', 'muteBtn', 'fsBtn', 'leaveBtn', 'hideBtn', 'rollBtn', 'grabBtn'].map($).filter(on); return { lamps: L.length, rope: on($('strands')) && st.height >= 8 && st.bottom <= box.bottom && st.left >= box.left && st.right <= box.right, onLamps: L.some(l => over(l, st)), hit: things.filter(e => over(box, R(e))).map(e => e.id), cue: things.filter(e => e.id !== 'ringCue' && over(R($('ringCue')), R(e))).map(e => e.id), n: things.length, out: box.right > innerWidth }; });
    await P.shot(`hud-${w}`); check(r.lamps === 5 && r.rope && !r.onLamps && !r.hit.length && !r.cue.length && !r.out && r.n >= 7, `${w}x${h}: five lamps, the most there are, and the rope under them, and nothing lies on them ${JSON.stringify(r)}`); await P.ctx.close(); }
});

/* ---------- he learns your side ---------- */
const learns = () => part('learns', async () => {
  const P = await open({ store: { 'khuntau-animal': 'brown' } }), { ev, until } = P; await P.click('#quickBtn'); await P.click('#bullOwn'); await until(() => __k.game.mode === 'play', 15000); await P.calm();
  // one charge; `side` is where the player rolls, seen from the bull (1 or -1). Returns what came of it.
  const go = side => ev(async side => { const g = __k.game, b = g.b, next = () => new Promise(r => requestAnimationFrame(r)); g.p.state = 'free'; g.p.rollCd = 0; g.p.pos.set(4, 0, 4.6); g.p.vel.set(0, 0, 0); b.pos.set(4, 0, -4); b.yaw = 0; b.again = b.feinted = true; g.strands = 4; g.lastKnew = 0; const c0 = g.charges, s0 = g.score; __k.setBull('watch', 0); b.t = 9;
    for (let i = 0; i < 900 && b.state !== 'windup'; i++) await next(); b.feinted = true; for (let i = 0; i < 3; i++) await next(); const red = __k.readMark.visible, mx = __k.readMark.position.x - g.p.pos.x, read = b.read, seen = document.getElementById('hint').textContent;
    for (let i = 0; i < 900 && b.state !== 'charge'; i++) await next(); for (let i = 0; i < 900 && b.state === 'charge' && Math.hypot(b.pos.x - g.p.pos.x, b.pos.z - g.p.pos.z) > 4.2; i++) await next();
    const dx = g.p.pos.x - b.pos.x, dz = g.p.pos.z - b.pos.z, n = Math.hypot(dx, dz); g.p.rollDir.set(-dz / n * side, 0, dx / n * side); __k.rolled(g.p.rollDir); g.p.state = 'roll'; g.p.t = 0; g.p.rollBumped = false;
    for (let i = 0; i < 900 && b.state === 'charge'; i++) await next(); return { red, mx, read, seen, state: b.state, dur: b.dur, got: g.score - s0, side: g.side, n: g.sideN, charges: g.charges - c0 }; }, side);
  await go(1); await go(1); check(await ev(() => __k.game.sideN === 2), 'stage 1: he watches, and does nothing about it'); await ev(() => { __k.game.sideN = 0; }); await P.stage(3); await P.calm();
  let r = await go(1); check(!r.red, 'stage 2, one roll: nothing yet'); r = await go(1); check(!r.red && r.n === 2, 'the same side twice running'); const plain = r.dur;
  r = await go(1); await P.shot('red'); check(r.red && r.read === 1 && Math.abs(r.mx) > 2, `now the ground on that side is red, ${Math.abs(r.mx).toFixed(1)} m from you`); check(/knows your side/.test(r.seen), 'and it is said: ' + r.seen);
  check(r.state === 'windup', 'rolled there all the same: he knew, and winds up again at once'); check(await ev(async () => { const g = __k.game, c = g.charges; for (let i = 0; i < 1500 && !(g.charges > c && g.b.state !== 'charge'); i++) await new Promise(r => requestAnimationFrame(r)); return g.b.state !== 'windup'; }), 'once, not for ever');
  await go(-1); await go(-1); r = await go(1); check(r.read === -1 && r.red && r.mx * 1 !== 0, 'the other side is learned just the same'); check(r.state !== 'windup' && r.dur > plain * 1.4, `rolled away from the red: he is fooled and dizzy for longer (${plain.toFixed(2)} -> ${r.dur.toFixed(2)} s)`); check(r.got >= 1, `and it pays (+${r.got})`);
  r = await go(1); check(!r.red, 'after that he starts learning again'); const sent = await P.sent(); check(['read.on', 'read.knew', 'read.fooled'].every(k => sent.includes(k)), 'counted'); await P.ctx.close();
});

/* ---------- at the khunt in the village, getting ready, the way there, Hindi ---------- */
const village = () => part('village', async () => {
  const B = bullOf(ist()), PLACE = { arch: 'ARCH', fish: 'FSTAND', drum: 'drumStand' }, P = await open({ lang: 'hi', w: 640, h: 360, store: { 'khuntau-animal': 'brown' } }), { ev, until } = P; await ev(() => document.getElementById('startBtn').click());
  check(await until(() => __k.game.mode === 'story' && __k.story.debug.S.lock <= 0 && __k.story.debug.S.mode === 'walk', 60000), 'in the village'); const obj = () => ev(() => document.getElementById('objText').textContent);
  await ev(() => { const S = __k.story.debug.S; if (S.dlg) { S.dlg = null; document.getElementById('dlg').hidden = true; } if (S.inside) __k.story.debug.leaveHouse(); }); await until(() => !__k.story.debug.S.inside && __k.story.debug.S.lock <= 0, 20000); await P.frames(4);
  const say = { arch: 'तीर', fish: 'मछली', drum: 'तामाक' }[B.prep]; const t1 = await obj(); check(t1.includes('आज के बैल') && t1.includes(say), `the way goes first to what gets you ready (${t1})`);
  await ev(() => { const p = __k.game.p.pos; p.set(0, 0, 9); }); await until(() => /खेलो|RING/.test(document.getElementById('actBtn').textContent), 15000);
  await ev(() => __k.story.debug.S.near.go()); check(await until(() => !document.getElementById('bullCard').hidden, 8000) && await ev(() => __k.game.mode === 'paused'), 'the khunt: his card comes up and the village stands still'); await P.shot('card-hi');
  const latin = s => (s.match(/[A-Za-z]{3,}/g) || []).join(' '); check(!latin(await ev(() => document.getElementById('bullCard').innerText)) && await ev(() => { const e = document.getElementById('bullCard'); return e.scrollHeight <= e.clientHeight + 1; }), 'all of it in Hindi, and it fits the smallest phone sideways');
  await P.click('#bullPrep'); check(await ev(() => document.getElementById('bullCard').hidden && __k.game.mode === 'story') && (await until(s => document.getElementById('objText').textContent.includes(s), 9000, say)), 'Get ready first: back in the village with the way shown');
  await ev(k => { __k.story.debug.today()[k] = 1; }, B.prep); check(await until(() => /खूँटे पर इंतज़ार/.test(document.getElementById('objText').textContent), 9000), 'done: now the way leads to the khunt');
  await until(() => __k.story.debug.S.near?.label === 'RING', 9000); await ev(() => __k.story.debug.S.near.go()); await until(() => !document.getElementById('bullCard').hidden, 8000); check(await ev(() => document.querySelector('.bd-tricks li').classList.contains('gone') && document.getElementById('bullPrep').hidden), 'his card: the first trick is struck out');
  await P.click('#bullGo'); check(await until(() => __k.game.mode === 'play', 15000), 'Face him from the village'); const first = Object.keys(TRICKS[B.tricks[0]])[0]; check(await ev((k, v) => __k.temper()[k] !== v && __k.game.villageRun && __k.mod().notes.length === 1, first, TRICKS[B.tricks[0]][first]), `he has forgotten it (${first}), and what you did helps in the ring as on any day`);
  await P.calm(); await P.pull(); await ev(() => { __k.award(2, 'पीठा!'); __k.gameOver(); }); await until(() => !document.getElementById('overScreen').hidden, 15000); await P.frames(6); await P.shot('over-hi');
  const ov = await ev(() => ['overTitle', 'overLine', 'overNext', 'againBtn', 'dayTries', 'gains', 'menuBtn'].map(id => document.getElementById(id).innerText).join(' | ')); check(!latin(ov.replace(/XP/g, '')), 'the result in Hindi: ' + ov.replace(/\s+/g, ' ').slice(0, 150));
  await P.click('#menuBtn'); check(await until(() => __k.game.mode === 'story', 15000) && await ev(() => __k.animal.id === 'brown' && !__k.game.day), 'back to the village, with your own animal at the post');
  // the evening reminder, and the khunt again when his tries are used
  const rem = await ev(() => __k.daybull.remind(1)); check(rem.title.includes('आज का बैल') && rem.text.length > 20, 'the evening reminder can name tomorrow\'s bull: ' + rem.title + ' · ' + rem.text);
  await ev(d => { __k.meta.bull = { n: 0, d: { [d]: { t: [1, 2, 3], w: 0 } } }; }, ist()); await until(() => !/आज के बैल|आज का बैल/.test(document.getElementById('objText').textContent), 9000); check(!/आज का बैल/.test(await obj()), 'tries used up: the way no longer leads to him'); await P.ctx.close();
});

/* ---------- a phone that has never played, a friend's link, reduced motion ---------- */
const fresh = () => part('fresh', async () => {
  const N = { 'khuntau-coach': null, 'khuntau-best': null, 'khuntau-story': null, 'khuntau-played': null, 'khuntau-rounds': null, 'khuntau-name': null, 'khuntau-animal': null };
  const P = await open({ store: N, q: '?debug&day&coach&bull&q=low&test' }), { ev, until } = P; check(await ev(() => document.getElementById('quickBtn').textContent) === 'Quick round' && !(await ev(() => document.getElementById('missions').textContent)).includes(bullOf(ist()).name), "a new phone: nothing about today's bull yet");
  await P.click('#quickBtn'); await until(() => __k.game.mode === 'play', 15000); await P.calm(); await ev(() => { __k.game.stage = 3; }); await P.pull(); check(await ev(() => !!__k.game.coach && __k.game.strands === 4 && document.getElementById('strands').hidden && document.getElementById('bullCard').hidden), 'and the taught first round is as it was');
  await ev(() => __k.coachEnd(true)); await P.stage(3); await P.pull(); await P.pull(); check(await ev(() => !__k.game.coach && __k.game.strands === 4 && document.getElementById('strands').hidden), 'the rope holds for the whole of a first round: one new thing at a time');
  await ev(() => __k.gameOver()); await until(() => !document.getElementById('overScreen').hidden, 15000); await P.click('#menuBtn'); await until(() => __k.game.mode === 'menu', 9000); check(await ev(() => document.getElementById('quickBtn').textContent) === "Today's bull", "and after it Today's bull is on the home screen"); await P.ctx.close();
  const B = bullOf(ist()), F = await open({ q: `?debug&day&q=low&test&beat=9&from=Gouri&bull=${ist()}`, calm: true }); await F.click('#startBtn'); check(await F.until(() => !document.getElementById('bullCard').hidden, 9000) && (await F.ev(() => document.getElementById('bullCard').innerText)).includes(B.name), "a friend's link of today leads to the same bull");
  await F.click('#bullGo'); await F.until(() => __k.game.mode === 'play', 15000); await F.calm(); await F.stage(3); await F.ev(() => { __k.game.strands = 1; }); await F.pull(); check(await F.ev(() => __k.game.loose > 0), 'with reduced motion the rules are the same'); await F.ctx.close();
  const Y = await open({ q: `?debug&day&q=low&test&beat=9&from=Gouri&bull=${ist(-1)}` }); await Y.click('#startBtn'); check(await Y.until(() => __k.game.mode === 'play', 15000) && await Y.ev(() => !__k.game.day), 'an old link is a plain challenge, as before'); await Y.ctx.close();
});
await Promise.all([home(), ropes()]); await Promise.all([learns(), village()]); await Promise.all([fresh(), week()]); await hud();
check(!realErrors(logs).length, 'no page errors ' + realErrors(logs).join(' | ')); await finish(browser);
