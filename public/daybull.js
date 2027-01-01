
// Today's bull (1 Jan): one bull a day, the same for everybody, worked out from India's date: no server, works offline.
// Why: three weeks of numbers showed people walking about the village and almost nobody coming back the next day. So each
// day brings a different bull with a name, one to three tricks and a number to beat, and three tries that count. Monday's
// is easy, Sunday's is the worst one. One thing done in the village that day takes away his first trick: getting ready
// first is the strategy. Beaten or not, the result says who waits tomorrow, and the evening reminder says it again.
// Kept from before: nothing is lost by staying away (bells only add up), practice is never locked, a pitha is worth the
// same as in every other round, and the round goes on the same board.
// The ring itself (the rope that breaks, the bull who learns your side) is in index.html, under 'The ring answers back'.
// Loaded after the game boots; builds its own DOM and styles. Nothing is added to the 3D scene.
export const TRIES = 3;
// coats: ordinary cattle colours on the same bull
const COATS = [
  ['Brown bull', { Main: 0x6b4a33, Main_Light: 0xcbb69a, Horns: 0xb8633f, Hooves: 0x2a2420, Muzzle: 0x3a2a22 }],
  ['White bull', { Main: 0xe4dac8, Main_Light: 0xf5efe3, Horns: 0x6f5c46, Hooves: 0x2a2420, Muzzle: 0xc49a8c }],
  ['Red bull', { Main: 0x8f4526, Main_Light: 0xd9ab84, Horns: 0xd2c3a2, Hooves: 0x2a2420, Muzzle: 0x6b3a2c }],
  ['Grey bull', { Main: 0x968b7e, Main_Light: 0xd3cabd, Horns: 0x4a423a, Hooves: 0x23201d, Muzzle: 0x2f2b28 }],
  ['Black bull', { Main: 0x3a322d, Main_Light: 0x5a4f46, Horns: 0xdbd0b6, Hooves: 0x14110e, Muzzle: 0x191513 }],
];
// tricks: what each changes in the ring (index.html reads wind, speed, stun, wait, feint, twice, bend, rope)
export const TRICKS = { fast: { speed: 1.14 }, eager: { wait: 0.5 }, tough: { stun: 0.72 }, fakes: { feint: 0.35 }, twice: { twice: 0.45 }, bends: { bend: 0.6 }, rope: { rope: 2 } };
const EASY = ['fast', 'fakes', 'eager', 'tough'], HARD = ['twice', 'bends'], PREP = ['arch', 'fish', 'drum'];
const GOAL = [12, 6, 7, 8, 9, 10, 11]; // Sunday first
const num = day => Math.round(Date.parse(day + 'T00:00:00Z') / 864e5);
export function bullOf(day) {
  const n = num(day), wd = new Date(day + 'T00:00:00Z').getUTCDay(), at = (list, k) => list[((k % list.length) + list.length) % list.length];
  const coat = at(COATS, n * 2), first = at(EASY, n * 3), second = at(EASY, n * 3 + 1 + (n % 2)), hard = at(HARD, n);
  const tricks = wd === 0 ? ['rope', hard, first] : wd === 6 ? [hard, first] : wd >= 3 ? [first, second] : [first];
  return { day, wd, name: coat[0], tint: coat[1], tricks, goal: GOAL[wd], prep: at(PREP, n) };
}
export function readBook(raw) { // what the phone holds, whatever shape it is in
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}, d = {};
  for (const k in (r.d && typeof r.d === 'object' ? r.d : {})) { const q = r.d[k]; if (!/^\d{4}-\d\d-\d\d$/.test(k) || !q || typeof q !== 'object') continue;
    d[k] = { t: (Array.isArray(q.t) ? q.t : []).filter(v => Number.isSafeInteger(v) && v >= 0).slice(0, TRIES), w: q.w === 1 ? 1 : 0 }; }
  return { n: Number.isSafeInteger(r.n) && r.n > 0 ? r.n : 0, d };
}

export function initDay(C) {
  const doc = document, $ = C.$, el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const STR = {
    en: { title: "Today's bull", goal: 'Beat him: # points', best: 'Best today: #', beaten: 'Beaten!', tries: '# tries left', try1: '1 try left', none: 'No tries left today. Practise as long as you like.',
      tricks: 'His tricks', fast: 'He runs fast', eager: 'He gives you no rest', tough: 'He is up again at once', fakes: 'He fakes before he comes', twice: 'He can come twice in a row', bends: 'He bends toward you as he runs', rope: 'His rope is nearly worn through',
      first: 'Get ready first', arch: 'Shoot at the banana trunk: he loses his first trick', fish: 'Catch a fish at the pond: he loses his first trick', drum: 'Beat the tamak: he loses his first trick', ready: 'You are ready: his first trick is gone',
      face: 'Face him', again: 'Try again · # left', practise: 'Practise', own: 'My own animal', quick: 'Quick round', close: 'Close', same: 'The same bull for everybody, until midnight.', harder: 'Harder every day until Sunday.', week: 'Mo Tu We Th Fr Sa Su',
      won: "You beat today's bull!", more: '# more to beat him', bells: 'Bells won: #', whole: 'A whole week beaten: +100 XP', gone: 'Three tries gone. He won today.', tomorrow: 'Tomorrow: ', waits: "Today's bull still waits for you",
      head: "Sohrai · today's bull", iWon: 'Beaten on try # of 3', iLost: 'Not beaten yet', ask: 'The same bull for everybody today. Can you beat him?' },
    hi: { title: 'आज का बैल', goal: 'हराना है: # अंक', best: 'आज का सबसे अच्छा: #', beaten: 'हरा दिया!', tries: '# मौके बाकी', try1: '1 मौका बाकी', none: 'आज के मौके ख़त्म। अभ्यास जितना चाहो करो।',
      tricks: 'उसकी चालें', fast: 'वह तेज़ दौड़ता है', eager: 'वह साँस नहीं लेने देता', tough: 'वह झट से उठ खड़ा होता है', fakes: 'वह आने से पहले झाँसा देता है', twice: 'वह लगातार दो बार आ सकता है', bends: 'वह दौड़ते हुए तुम्हारी ओर मुड़ता है', rope: 'उसकी रस्सी घिस चुकी है',
      first: 'पहले तैयारी करो', arch: 'केले के तने पर तीर चलाओ: उसकी पहली चाल गई', fish: 'तालाब से मछली पकड़ो: उसकी पहली चाल गई', drum: 'तामाक बजाओ: उसकी पहली चाल गई', ready: 'तुम तैयार हो: उसकी पहली चाल गई',
      face: 'सामना करो', again: 'फिर से · # बाकी', practise: 'अभ्यास करो', own: 'मेरा अपना जानवर', quick: 'झटपट खेल', close: 'बंद करो', same: 'आधी रात तक सबके लिए यही बैल।', harder: 'रविवार तक हर दिन और मुश्किल।', week: 'सो मं बु गु शु श र',
      won: 'तुमने आज के बैल को हरा दिया!', more: 'हराने के लिए # और', bells: 'जीती घंटियाँ: #', whole: 'पूरा हफ़्ता जीता: +100 XP', gone: 'तीनों मौके गए। आज वह जीता।', tomorrow: 'कल: ', waits: 'आज का बैल अब भी इंतज़ार में है',
      head: 'सोहराय · आज का बैल', iWon: '3 में से मौका # पर हराया', iLost: 'अभी नहीं हरा पाया', ask: 'आज सबके लिए यही बैल। तुम हरा सकते हो?' },
  };
  const lang = () => C.story()?.lang?.() || (C.hi() ? 'hi' : 'en'), t = (k, n) => { const s = lang() === 'sat' ? C.story().cardText(STR.en, k) : STR[lang()][k]; return n == null ? s : s.replace('#', n); };
  const name = B => C.tr(B.name), list = B => B.tricks.map(k => t(k)).join(' · ');
  const book = () => readBook(C.meta.bull), today = () => C.day(0), rec = (b = book()) => b.d[today()] || { t: [], w: 0 };
  function keep(b) { const old = num(today()) - 9; for (const k in b.d) if (num(k) < old) delete b.d[k]; C.meta.bull = b; C.save(); }
  const left = (r = rec()) => Math.max(0, TRIES - r.t.length), best = r => r.t.length ? Math.max(...r.t) : 0;
  const ready = B => !!C.did()[B.prep];

  /* ---------- a round against him ---------- */
  let run = null; // { day, counted, practice }
  // the animal the ring uses: his coat, and his tricks as a temper (what the other animals have); ready = without the first
  function animal() { const B = bullOf(today()), on = B.tricks.slice(ready(B) ? 1 : 0), m = { wind: 1, speed: 1, stun: 1, wait: 1, feint: 0, twice: 0, bend: 0, rope: 0, tag: '', line: on.map(k => t(k)).join('. ') };
    for (const k of on) Object.assign(m, TRICKS[k]); return { id: 'day', name: B.name, model: 'bull', h: 1.75, tint: B.tint, temper: m }; }
  function begin() { const r = rec(); run = { day: today(), practice: !!r.w || left(r) < 1, counted: false, i: -1, ready: ready(bullOf(today())) }; if (run.ready) C.track('bull.ready'); C.track(run.practice ? 'bull.practise' : 'bull.go'); return run; }
  // his first charge makes it a try: closing the game in the middle does not give it back
  function charged() { if (!run || run.practice || run.counted) return; run.counted = true; const b = book(), r = b.d[run.day] = b.d[run.day] || { t: [], w: 0 }; if (r.t.length < TRIES) run.i = r.t.push(0) - 1; keep(b); }
  function end(pts) { if (!run) return null; const B = bullOf(run.day), out = { B, pts, practice: run.practice, won: false, whole: false };
    if (run.i >= 0) { const b = book(), r = b.d[run.day] || { t: [0], w: 0 }; r.t[Math.min(run.i, r.t.length - 1)] = Math.max(0, pts | 0);
      if (!r.w && pts >= B.goal) { r.w = 1; b.n++; out.won = true; out.whole = week(b).every(q => q.w); C.track('bull.win'); C.xp(25 + (out.whole ? 100 : 0)); } else if (!r.w && r.t.length >= TRIES) C.track('bull.lose');
      b.d[run.day] = r; keep(b); out.r = r; out.bells = b.n; run.i = -1; run.counted = true; } else out.r = rec();
    return (run.out = out); }
  const over = () => { run = null; };
  // the seven days of this week, Monday first
  function week(b = book()) { const n = num(today()), wd = (new Date(today() + 'T00:00:00Z').getUTCDay() + 6) % 7; return Array.from({ length: 7 }, (_, i) => { const k = new Date((n - wd + i) * 864e5).toISOString().slice(0, 10), r = b.d[k]; return { k, w: !!(r && r.w), t: r ? r.t.length : 0, now: i === wd, past: i < wd }; }); }
  const tomorrowLine = () => { const B = bullOf(C.day(1)); return t('tomorrow') + name(B) + ' · ' + list(B); };
  const waiting = () => { const r = rec(); return !r.w && left(r) > 0; };

  // what the result card says after a round against him
  function result() { const o = run && run.out; if (!o) return null; const n = left(o.r);
    return { title: o.won ? t('won') : '', next: o.practice || o.r.w ? (o.won ? t('bells', o.bells) : '') : t('more', Math.max(1, o.B.goal - best(o.r))), again: n > 0 && !o.r.w ? t('again', n) : t('practise'),
      lines: [o.whole ? t('whole') : '', !o.r.w && n < 1 ? t('gone') : '', tomorrowLine()].filter(Boolean), won: o.won, r: o.r, goal: o.B.goal }; }
  // the three tries, drawn where the other rounds have their stamps
  function triesRow(box) { const o = run && run.out; if (!o) return; box.textContent = ''; const h = el('header'); h.append(el('span', '', name(o.B)), el('b', '', t('goal', o.B.goal))); const row = el('div', 'bd-tries');
    for (let i = 0; i < TRIES; i++) { const v = o.r.t[i], c = el('div', 'bd-try' + (v == null ? '' : v >= o.B.goal ? ' won' : ' used')); c.append(el('b', '', v == null ? '–' : String(v)), bar(v == null ? 0 : v / o.B.goal)); row.append(c); } box.append(h, row); }
  const bar = k => { const b = el('span'), i = el('i'); i.style.width = Math.round(100 * Math.min(1, k)) + '%'; b.append(i); return b; };

  function shareText(pts, from) { const B = bullOf(run ? run.day : today()), r = rec(), won = r.t.findIndex(v => v >= B.goal), sq = v => { const k = Math.min(5, Math.floor(5 * v / B.goal)); return '🟧'.repeat(k) + '⬜'.repeat(5 - k) + ' ' + v; };
    const link = location.origin + '/?beat=' + Math.max(pts, best(r)) + '&bull=' + B.day + (from ? '&from=' + encodeURIComponent(from) : '');
    return [t('head'), `🐂 ${name(B)}: ${list(B)}`, ...r.t.map(sq), won >= 0 ? '🔔 ' + t('iWon', won + 1) : t('iLost'), t('ask'), link].join('\n'); }

  /* ---------- styles and DOM ---------- */
  const css = el('style'); css.textContent = `
#bullCard { position: fixed; inset: 0; z-index: 21; background: rgba(255, 248, 228, .97); display: grid; place-items: center; overflow-y: auto; box-sizing: border-box; touch-action: pan-y; color: var(--text);
  padding: calc(10px + env(safe-area-inset-top, 0px)) max(14px, env(safe-area-inset-right, 0px)) calc(10px + env(safe-area-inset-bottom, 0px)) max(14px, env(safe-area-inset-left, 0px)); }
#bullCard[hidden] { display: none; }
.bd-in { width: min(420px, 100%); display: grid; gap: 12px; } .bd-a, .bd-b { display: grid; gap: 8px; align-content: center; min-width: 0; }
.bd-art { height: 96px; border-radius: 16px; border: 2px solid #ca8851; background: #fff1d0 url("./art/card.webp") center 46% / cover no-repeat; }
.bd-in h2 { margin: 0; font: 800 15px/20px var(--font-ui); color: #a63608; text-shadow: none; -webkit-text-stroke: 0; }
.bd-name { margin: -4px 0 0; font: 400 32px/36px var(--font-display); color: var(--title); text-shadow: 0 1px 0 #fff; } #bullCard[lang=hi] .bd-name { font: 800 29px/36px var(--font-ui); }
.bd-goal { margin: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; font: 800 16px/22px var(--font-ui); } .bd-goal b { color: #a63608; }
.bd-pips { display: inline-flex; gap: 5px; } .bd-pips i { width: 13px; height: 13px; border-radius: 50%; background: #f5a11f; border: 2px solid #a3540b; box-sizing: border-box; } .bd-pips i.off { background: transparent; border-style: dashed; }
.bd-week { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; margin: 0; padding: 0; list-style: none; } .bd-week li { display: grid; place-items: center; height: 30px; border-radius: 10px; font: 800 12px/1 var(--font-ui); color: #6a3415; background: rgba(214, 104, 24, .1); }
.bd-week li.won { background: #ffb64a; color: #4a1f0c; } .bd-week li.now { box-shadow: inset 0 0 0 2px #a63608; } .bd-week li.past:not(.won) { opacity: .72; }
.bd-tricks { margin: 0; padding: 0; list-style: none; display: grid; gap: 5px; } .bd-tricks li { padding: 7px 12px; border-radius: 12px; background: rgba(214, 104, 24, .1); border: 1px solid rgba(190, 92, 24, .25); font: 800 15px/20px var(--font-ui); } .bd-tricks li.gone { text-decoration: line-through; color: #6a4a34; background: none; border-style: dashed; }
.bd-prep { margin: 0; padding: 7px 12px; border-radius: 12px; background: #e3f2cf; border: 1px solid #7da34f; color: #2f4d14; font: 800 14px/19px var(--font-ui); }
.bd-btns { display: grid; gap: 8px; } .bd-btns .btn { margin: 0; width: 100%; } .bd-two { display: flex; gap: 8px; } .bd-two .hbtn { flex: 1; min-width: 0; white-space: normal; padding: 6px 8px; line-height: 19px; } .bd-two .hbtn[hidden] { display: none; }
.bd-fine { margin: 0; font: 600 13px/18px var(--font-ui); color: #6a3415; }
#dayTries { width: 100%; display: grid; gap: 8px; border-block: 1px solid var(--line, #f9d8a3); padding: 9px 0; } #dayTries[hidden] { display: none; } #dayTries header { display: flex; justify-content: space-between; gap: 8px; font: 800 15px/1.2 var(--font-ui); } #dayTries header b { color: #a63608; font-size: 14px; }
.bd-tries { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; } .bd-try { display: grid; gap: 5px; justify-items: center; padding: 7px 8px; border-radius: 12px; border: 1.5px dashed #c0936b; color: #6a3415; } .bd-try b { font: 400 26px/28px var(--font-display); }
.bd-try.used { border-style: solid; } .bd-try.won { border: 2px solid #b95e28; background: #ffdc8f; color: #4a1f0c; } .bd-try span { width: 100%; height: 5px; border-radius: 5px; background: rgba(214, 104, 24, .18); overflow: hidden; } .bd-try i { display: block; height: 100%; background: #e0641a; }
@media (orientation: landscape) and (min-width: 560px) { .bd-in { width: min(760px, 100%); grid-template-columns: minmax(0, .92fr) minmax(0, 1fr); column-gap: 20px; } }
@media (orientation: landscape) and (max-height: 430px) { .bd-art { height: 76px; } .bd-a, .bd-b { gap: 6px; } .bd-name { font-size: 28px; line-height: 32px; } .bd-tricks li { padding: 5px 10px; font-size: 14px; line-height: 18px; } .bd-prep { padding: 5px 10px; font-size: 13px; line-height: 17px; } .bd-week li { height: 26px; } .bd-btns { gap: 6px; } .bd-btns .btn { padding-block: 8px; min-height: 44px; } .bd-two .hbtn { min-height: 44px; } }
@media (orientation: landscape) and (max-height: 372px) { .bd-art { height: 58px; } .bd-fine { font-size: 12px; line-height: 15px; } }
`; doc.head.appendChild(css);
  const card = el('div'); card.id = 'bullCard'; card.hidden = true; card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true');
  const box = el('div', 'bd-in'), A = el('div', 'bd-a'), B2 = el('div', 'bd-b'), h2 = el('h2'), nm = el('p', 'bd-name'), goal = el('p', 'bd-goal'), wk = el('ul', 'bd-week'), fine = el('p', 'bd-fine'), th = el('h2'), tl = el('ul', 'bd-tricks'), prep = el('p', 'bd-prep'), btns = el('div', 'bd-btns'), two = el('div', 'bd-two');
  const bFace = el('button', 'btn'), bPrep = el('button', 'hbtn'), bOwn = el('button', 'hbtn'), bClose = el('button', 'hbtn'); for (const b of [bFace, bPrep, bOwn, bClose]) b.type = 'button'; bFace.id = 'bullGo'; bPrep.id = 'bullPrep'; bOwn.id = 'bullOwn'; bClose.id = 'bullX'; h2.id = 'bullTitle'; card.setAttribute('aria-labelledby', 'bullTitle');
  two.append(bPrep, bOwn, bClose); btns.append(bFace, two); A.append(el('div', 'bd-art'), h2, nm, goal, wk, fine); B2.append(th, tl, prep, btns); box.append(A, B2); card.append(box); doc.body.appendChild(card);
  let from = '';
  function paint() { const B = bullOf(today()), r = rec(), n = left(r), ok = ready(B);
    card.lang = lang(); h2.textContent = t('title'); nm.textContent = name(B); goal.textContent = ''; goal.append(el('b', '', r.w ? t('beaten') : t('goal', B.goal))); if (r.t.length) goal.append(el('span', '', t('best', best(r))));
    if (!r.w && n) { const p = el('span', 'bd-pips'); for (let i = 0; i < TRIES; i++) p.append(el('i', i < n ? '' : 'off')); goal.append(p, el('span', '', n === 1 ? t('try1') : t('tries', n))); }
    wk.textContent = ''; const names = t('week').split(' '); week().forEach((q, i) => { const li = el('li', [q.w && 'won', q.now && 'now', q.past && 'past'].filter(Boolean).join(' '), q.w ? '🔔' : names[i] || ''); li.setAttribute('aria-label', (names[i] || '') + (q.w ? ' · ' + t('beaten') : '')); wk.append(li); });
    fine.textContent = r.w ? tomorrowLine() : !n ? t('none') : t('same') + ' ' + t('harder');
    th.textContent = t('tricks'); tl.textContent = ''; B.tricks.forEach((k, i) => tl.append(el('li', ok && i === 0 ? 'gone' : '', t(k))));
    prep.textContent = ok ? t('ready') : t(B.prep); prep.hidden = !ok && !C.canPrep(B.prep);
    bFace.textContent = r.w || !n ? t('practise') : t('face'); bPrep.textContent = t('first'); bPrep.hidden = ok || !C.canPrep(B.prep); bOwn.textContent = from === 'khunt' ? t('own') : t('quick'); bClose.textContent = t('close'); }
  function open(at) { from = at || 'home'; paint(); card.hidden = false; card.scrollTop = 0; C.pause(from, true); C.track('bull.card'); bFace.focus({ preventScroll: true }); return true; }
  function close() { if (card.hidden) return false; card.hidden = true; C.pause(from, false); return true; }
  const act = f => () => { const at = from; close(); f(at); };
  bFace.addEventListener('click', act(at => C.start(at))); bOwn.addEventListener('click', act(at => { C.track('bull.own'); C.own(at); })); bClose.addEventListener('click', close);
  bPrep.addEventListener('click', act(at => { C.track('bull.prep'); C.prep(at, bullOf(today()).prep); }));
  card.addEventListener('pointerdown', e => e.stopPropagation()); // or a drag here swings the camera behind
  addEventListener('keydown', e => { if (card.hidden) return; if (e.key === 'Escape') { close(); e.preventDefault(); } e.stopImmediatePropagation(); }, true);
  addEventListener('keyup', e => { if (!card.hidden) e.stopPropagation(); }, true);

  return { open, close, isOpen: () => !card.hidden, animal, begin, charged, end, over, result, triesRow, shareText, tomorrowLine, waiting, left, rec, week, bull: () => bullOf(today()), ready: () => ready(bullOf(today())), run: () => run, title: () => t('title'), waitsLine: () => t('waits'),
    // one line for today's list, and the evening reminder's words for a day to come
    line: () => { const r = rec(), n = left(r); return { t: name(bullOf(today())), long: t('title') + ': ' + name(bullOf(today())), sub: list(bullOf(today())), r: r.w ? '✓' : n === 1 ? t('try1') : n ? t('tries', n) : '✕', done: !!r.w || !n }; },
    remind: off => { const B = bullOf(C.day(off)); return { title: t('title') + ': ' + name(B), text: list(B) + '. ' + t('goal', B.goal) }; } };
}
