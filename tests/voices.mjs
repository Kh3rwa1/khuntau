// The villagers' Santali voices (31 Dec): every clip is really there and is sound, people talk one at a time, what you hear is
// written over their heads, the ring calls out the right thing at the right time, and one switch turns it all off.
//   node tests/voices.mjs   (static server on 8791)
import puppeteer from 'puppeteer';
import fs from 'fs'; fs.mkdirSync('tests/out', { recursive: true });
import { check, finish, realErrors, SW } from './check.mjs';
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] }), logs = [];
const D = new Date(), day = D.getFullYear() + '-' + (D.getMonth() + 1) + '-' + D.getDate();
async function open(q, pre = {}, vp = [832, 384]) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); page.setDefaultTimeout(120000); page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: { width: vp[0], height: vp[1], deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: vp[0] > vp[1] }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  await page.evaluateOnNewDocument(p => { for (const k in p) if (!localStorage.getItem(k)) localStorage.setItem(k, p[k]); }, pre);
  await page.goto('http://127.0.0.1:8791/?debug&q=low' + q, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn));
  return { page, ctx, ev: (f, ...a) => page.evaluate(f, ...a), until: (f, ms = 60000, ...a) => page.waitForFunction(f, { timeout: ms, polling: 50 }, ...a).then(() => true, () => false) };
}
const ready = P => P.until(() => { const V = __k.audio.voices; return V && ['gogo', 'm1', 'w1'].every(w => V.buffers.get(w)?.buf); });
const said = (P, re) => P.until(re => (__k.audio.voices.said.join(' ')).includes(re), 30000, re);
const clear = P => P.ev(() => { const V = __k.audio.voices; V.stop(); V.said.length = 0; });

// 0. the speeches (Dulor, 31 Dec: 'it should talk full sentence'): two to four whole lines each, every one of them recorded in the voice that says it
{ const { SPEECH, WORDS } = await import('../public/voices.js'), HOSTS = { rebuke: ['majhi', 'elder'], rebukeGo: ['majhi', 'elder'], alpana: ['gogo'] }, INDOORS = /^(home|drum|pots|loom|net|rice[12]|kitchen|market|scale)2?$/ /* people met in their houses have the first of the two voices */, hole = [], story = fs.readFileSync('public/story.js', 'utf8'), T = new Function('return ' + /const T_EN = (\{[\s\S]*?\n  \});?\n/.exec(story)[1])();
  const voices = k => HOSTS[k] || (k.includes('.') ? [T[k.split('.')[0]][+k.split('.')[1]][0].toLowerCase()] : INDOORS.test(k) ? ['w1', 'm1'] : ['w1', 'w2', 'm1', 'm2']);
  for (const [k, sets] of Object.entries(SPEECH)) for (const set of sets) { if (set.length < 2 || set.length > 4) hole.push(k + ' has ' + set.length); if (set.map(x => WORDS[x]?.sat).join(' ').split(/\s+/).filter(w => /[\u1c5a-\u1c7d]/.test(w)).length < 4) hole.push(k + ' is too short: ' + set); for (const x of set) for (const v of voices(k)) if (!WORDS[x]?.at[v]) hole.push(`${k}: ${x} not said by ${v}`); }
  check(!hole.length, `${Object.values(SPEECH).flat().length} speeches, every sentence of them recorded in the voice that says it ` + hole.slice(0, 12).join(', '));
  const pages = Object.entries(T).filter(([k]) => k !== 'obj').flatMap(([k, l]) => l.map((x, i) => k + '.' + i)); check(pages.every(k => SPEECH[k]), `all ${pages.length} pages of Gogo and the Majhi are spoken ` + pages.filter(k => !SPEECH[k])); }

// 1. the pack: every line in every voice it is listed for, inside its file, loud enough, about as loud as the others, in Dulor's own words
{ const P = await open(''); await P.ev(() => document.getElementById('quickBtn').click()); check(await ready(P), 'the voices arrive after the first tap');
  const words = JSON.parse(fs.readFileSync('tools/voices/lines.json', 'utf8')).lines;
  const c = await P.ev(async () => { const V = __k.audio.voices, out = []; for (const w of Object.keys(V.FILES)) V.load(w);
    for (let i = 0; i < 400 && Object.keys(V.FILES).some(w => !V.buffers.get(w)?.buf); i++) await new Promise(r => setTimeout(r, 50));
    for (const [k, l] of Object.entries(V.LINES)) for (const [w, [at, sec]] of Object.entries(l.at)) { const b = V.buffers.get(w)?.buf; if (!b) { out.push({ k, w, no: 1 }); continue; }
      const d = b.getChannelData(0), sr = b.sampleRate, part = d.subarray(at * sr | 0, (at + sec) * sr | 0), gap = d.subarray((at + sec + .02) * sr | 0, (at + sec + .13) * sr | 0); let s = 0, n = 0, p = 0, q = 0; for (const x of part) { if (Math.abs(x) > .02) { s += x * x; n++; } p = Math.max(p, Math.abs(x)); } for (const x of gap) q = Math.max(q, Math.abs(x));
      out.push({ k, w, sat: l.sat, sec, end: at + sec <= b.duration, rms: Math.sqrt(s / n), peak: p, gap: q }); } return out; });
  const db = c.map(o => 20 * Math.log10(o.rms)), bad = c.filter(o => o.no || !o.end || !(o.sec > .3 && o.sec < 6) || !(o.peak > .15 && o.peak < .95) || o.gap > .03);
  check(c.length >= 45 && !bad.length, `${c.length} clips, each a whole line with silence round it ` + JSON.stringify(bad.slice(0, 3)));
  check(Math.max(...db) - Math.min(...db) < 4, 'nobody is much louder than the others (' + (Math.max(...db) - Math.min(...db)).toFixed(1) + ' dB apart)');
  check(c.every(o => words[o.k] && words[o.k].sat === o.sat && /[\u1c50-\u1c7f]/.test(o.sat)), 'only the lines in tools/voices/lines.json, in Ol Chiki');
  check(['w1', 'w2', 'm1', 'm2', 'gogo', 'majhi', 'elder'].every(w => c.some(o => o.w === w)), 'seven different voices');
  // 2. the ring: dizzy means NOW, and standing about means show him the hide
  await clear(P); await P.ev(() => { const g = __k.game; g.p.invuln = 1e9; g.pithaReady = true; g.b.state = 'charge'; }); await P.ev(() => { const b = __k.game.b; b.state = 'stunned'; b.t = 0; b.dur = 6; });
  check(await said(P, 'grab.'), 'he is dizzy: somebody shouts to grab the pitha'); await clear(P);
  await P.ev(() => { window.__calm = setInterval(() => { const b = __k.game.b; b.state = 'idle'; b.t = 0; b.dur = 99; __k.game.p.pos.set(7, 0, 0); }, 30); });
  check(await said(P, 'hide.'), 'nobody has provoked him for a while: somebody says to show him the hide');
  await P.ev(() => clearInterval(__calm));
  // the crowd has something to say about everything, and what you hear stands over the shouter's head
  { const r = await P.ev(async () => { const V = __k.audio.voices, out = [], w = ms => new Promise(r => setTimeout(r, ms)), g = __k.game; 
    const el = () => document.getElementById('crowdSay'); for (let i = 0; i < 24; i++) { V.stop(); const n = V.said.length, l = __k.crowdSay(__k.WOW, { rest: -1, cut: true }); if (l) out.push({ key: V.said.at(-1).split('.')[0], sat: l.sat, text: el().textContent }); } return out; });
    check(r.length === 24 && r.every(x => x.text.startsWith(x.sat)), 'a snatch: they shout, and the words are the ones you hear');
    check(new Set(r.map(x => x.key)).size >= 5 && r.filter(x => x.key === 'johar').length <= 6 && r.every((x, i) => !i || x.key !== r[i - 1].key), 'never the same shout twice running, Johar only now and then: ' + r.map(x => x.key).join(' ')); }
  await clear(P); await P.ev(() => { const b = __k.game.b; b.state = 'idle'; b.t = 0; b.dur = 99; __k.game.p.invuln = 0; __k.game.lives = 3; __k.hitPlayer(); });
  check(await P.until(() => /(fell|ohno|getup|laugh)\./.test(__k.audio.voices.said.join(' '))), 'the bull has you: they laugh, or tell you to get up'); await new Promise(r => setTimeout(r, 150)); await P.page.screenshot({ path: 'tests/out/voices-ring.jpg', type: 'jpeg', quality: 80 });
  { await P.ev(() => { const b = __k.game.b; window.__still = setInterval(() => { b.state = 'idle'; b.t = 0; b.dur = 99; __k.game.p.invuln = 9; }, 30); const V = __k.audio.voices; V.stop(); __k.game.lives = 3; });
    const up = await P.until(() => { const el = document.getElementById('crowdSay'), c = __k.shout.c; if (!c) { __k.crowdSay(['nice', 'mad', 'scared', 'run'], { rest: -1, cut: true }); return false; } return !el.hidden && el.getBoundingClientRect().height > 20; }); await P.page.screenshot({ path: 'tests/out/voices-shout.jpg', type: 'jpeg', quality: 80 });
    check(up, 'the shouter in view has the words over their head by themselves'); check(await P.until(() => document.getElementById('crowdSay').hidden && !__k.shout.c), 'and they go again'); await P.ev(() => clearInterval(__still)); }
  { const r = await P.ev(() => { const el = document.getElementById('crowdSay'), seen = []; for (let k = 0; k < 60; k++) { const c = __k.crowd[k % __k.crowd.length], w = c.wrap.position, wx = w.x, wz = w.z; if (k >= __k.crowd.length) { const a = k * 0.7, d = 4 + (k % 9); w.x = Math.cos(a) * d; w.z = Math.sin(a) * d; } /* they, and somebody at 50 other places */ __k.shout.c = c; __k.shout.t = 2; __k.shoutTick(0.01); w.x = wx; w.z = wz; if (el.hidden) continue; const b = el.getBoundingClientRect(), hit = ['hideBtn', 'rollBtn', 'grabBtn', 'pauseBtn', 'score', 'lamps', 'muteBtn', 'fsBtn'].map(i => document.getElementById(i)).filter(e => e && e.offsetParent !== null || e && getComputedStyle(e).position === 'fixed').filter(e => { const q = e.getBoundingClientRect(); return q.width && b.left < q.right && b.right > q.left && b.top < q.bottom && b.bottom > q.top; }).map(e => e.id); seen.push({ hit, in: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight, fits: el.scrollWidth <= el.clientWidth + 1 }); } __k.shout.c = null; el.hidden = true; return { n: __k.crowd.length, seen }; });
    check(r.seen.length > 5 && r.seen.every(x => !x.hit.length && x.in && x.fits), `their words never lie on the score, the lamps or the buttons (${r.seen.length} of 60 places shown) ` + JSON.stringify(r.seen.filter(x => x.hit.length || !x.in).slice(0, 2))); }
  const o = await P.ev(() => { const V = __k.audio.voices; V.stop(); const a = V.say('johar', { who: 'm1' }), b = V.say('sohrai', { who: 'w1' }), c = V.say('grab', { who: 'w1', cut: true }); return [!!a, !!b, !!c, V.say('five', { who: 'm1' })]; });
  check(o[0] && !o[1] && o[2] && !o[3], 'one person at a time; an urgent call cuts in; nobody borrows a line from another voice ' + JSON.stringify(o));
  await P.ctx.close(); }

// 3. the village: greetings are spoken and written, Gogo and the Majhi speak, the switch
const village = (lang, extra = {}) => ({ 'khuntau-lang': lang, 'khuntau-played': '1', 'khuntau-coach': '1', 'khuntau-story': JSON.stringify({ ch: 1, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 0, fest: { day: 1, on: day, seen: 1 }, ...extra }) });
for (const [lang, vp] of [['en', [832, 384]], ['hi', [640, 360]]]) { const P = await open('&fest', village(lang), vp);
  await P.ev(() => document.getElementById('startBtn').click()); await P.until(() => __k.game.mode === 'story'); await ready(P); await P.until(() => !!__k.routines);
  // the people who explain things: whole sentences, all of them spoken, and what you read is what you hear
  const talk = lines => P.ev(l => { const s = __k.story.debug, V = __k.audio.voices; V.stop(); V.said.length = 0; s.S.dlg = null; s.say(typeof l === 'string' ? s.T[l] : l.map(([who, text]) => [who, s.tr(text)])); }, lines);
  const seen = () => P.ev(async () => { const { WORDS } = await import('/voices.js'), s = __k.story.debug, d = s.S.dlg, box = document.getElementById('dlgBox').getBoundingClientRect(), keys = d.keys[d.i] || [], t = id => document.getElementById(id).hidden ? '' : document.getElementById(id).textContent;
    return { keys, sat: t('dlgSat'), mean: t('dlgText'), note: t('dlgNote'), wantSat: keys.map(k => WORDS[k].sat).join(' '), wantMean: keys.map(k => s.tr(WORDS[k].en)).join(' '), fits: box.top >= 0 && box.bottom <= innerHeight + 1 && box.left >= 0 && box.right <= innerWidth, on: [...document.querySelectorAll('#dlgSat .on, #dlgText .on')].map(e => e.textContent) }; });
  const tap = () => P.ev(() => { const s = __k.story.debug; s.S.dlg.t = -9; document.getElementById('dlg').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); });
  await talk('majhi1'); let b = await seen(); check(b.keys.length >= 2 && b.sat === b.wantSat && b.mean === b.wantMean && b.fits, `${lang}: the Majhi speaks in whole Santali sentences with exactly their meaning under them (${b.sat} = ${b.mean})`);
  check(b.note && !b.mean.includes(b.note) && !/[\u1c50-\u1c7f]/.test(b.note), `${lang}: what the game tells you stands apart from his words (${b.note})`);
  check(await P.until(() => !!document.querySelector('#dlgSat .on') && !!document.querySelector('#dlgText .on')), lang + ': the sentence you hear is marked, in Ol Chiki and in its meaning'); await P.page.screenshot({ path: `tests/out/voices-dlg-${lang}.jpg`, type: 'jpeg', quality: 80 });
  check(await P.until(n => __k.audio.voices.said.length >= n && !__k.audio.voices.speaking && !document.querySelector('#dlgSat .on'), 60000, b.keys.length) && (await P.ev(() => __k.audio.voices.said)).join() === b.keys.map(k => k + '.majhi').join(), `${lang}: he says every sentence, in order, in his own voice: ` + (await P.ev(() => __k.audio.voices.said)).join(' '));
  await tap(); const c = await seen(); check(c.sat && c.sat !== b.sat && c.sat === c.wantSat && c.mean === c.wantMean, `${lang}: and his next page is spoken too (${c.mean})`); await P.until(() => __k.audio.voices.speaking);
  await tap(); check(await P.ev(() => document.getElementById('dlg').hidden && !__k.audio.voices.speaking), lang + ': tapping on stops him at once');
  { const all = await P.ev(async () => { const { SPEECH, WORDS } = await import('/voices.js'), s = __k.story.debug, bad = [], box = document.getElementById('dlgBox'); let n = 0; __k.audio.voices.on = false;
      const look = name => { const d = s.S.dlg, k = d.keys[d.i] || [], q = box.getBoundingClientRect(), sat = document.getElementById('dlgSat'), txt = document.getElementById('dlgText'); n++; if (!k.length || sat.textContent !== k.map(x => WORDS[x].sat).join(' ') || txt.textContent !== k.map(x => s.tr(WORDS[x].en)).join(' ') || (s.tr('Come inside!') !== 'Come inside!' && /[A-Za-z]/.test(txt.textContent + document.getElementById('dlgNote').textContent)) || q.top < 0 || q.bottom > innerHeight + 1 || q.right > innerWidth + 1 || box.scrollWidth > box.clientWidth + 1) bad.push(name); };
      for (const [k, sets] of Object.entries(SPEECH)) for (const set of sets) { const [key, i] = k.split('.'), l = i ? s.T[key][+i] : ['Supai', s.tr('The dogs are thirsty. Look for the woman with the water pot near the pump.')]; s.S.dlg = null; s.say([[l[0], l[1], [set]]]); look(k + ' ' + set); }
      s.S.dlg = null; document.getElementById('dlg').hidden = true; __k.audio.voices.on = true; return { n, bad }; });
    check(all.n > 40 && !all.bad.length, `${lang}: all ${all.n} speeches fit the screen, and read the same as they are said ` + all.bad.slice(0, 4).join(' | ')); }
  { // a neighbour with a story nobody has written in Santali yet: they greet you properly first, then the story comes with no Ol Chiki over it
    await P.ev(() => new Promise(r => setTimeout(r, 2700))); await talk([['Supai', 'I can guess which way the bull will turn. Want to see how?']]); const g = await seen(); check(g.keys.length >= 2 && g.sat === g.wantSat && g.mean === g.wantMean, `${lang}: a neighbour greets you in whole sentences (${g.mean})`);
    check(await P.until(n => __k.audio.voices.said.length >= n, 60000, g.keys.length) && (await P.ev(() => new Set(__k.audio.voices.said.map(x => x.split('.')[1])).size)) === 1, lang + ': all of them spoken, in one voice');
    await tap(); const t = await seen(); check(!t.keys.length && !t.sat && t.mean === await P.ev(() => __k.story.debug.tr('I can guess which way the bull will turn. Want to see how?')) && (lang === 'en' || /[\u0900-\u097f]/.test(t.mean)), lang + ': then their story, with no Santali title over words nobody says'); await tap();
    await talk([['Supai', 'Same place as always? I know the way by heart.']]); check(!(await seen()).sat, lang + ': talked to again at once, they do not greet you twice'); await tap(); }
  // walk up to somebody
  // (the village people are stepped by hand, so a slow machine does not wait for its own frames)
  // (somebody who is free: one who has sat down or has a visitor does not call out to you, and by now anybody may have)
  await P.ev(() => { window.__free = () => { const D = __k.routines.debug, r = D.R.find(q => !q.visit && q.spot?.kind !== 'sit') || D.R[0]; if (r.visit || r.spot?.kind === 'sit') { r.visit = null; r.spot = null; r.ph = 0; } return r; };
    // beside the big drum everybody is called back to the dance line and nobody chats (rightly): meet them somewhere else (2 Jan: the one run in many that met her there heard nothing)
    window.__apart = () => { const D = __k.routines.debug, ds = __k.story.debug.W.drumStand, off = q => Math.hypot(q.x - ds.x, q.z - ds.z), r = __free(); if (off(r) > 13 && !D.gather) return r;
      if (off(r) <= 13) { const s = D.spots.filter(s => !s.by && (s.kind === 'door' || s.kind === 'talk')).sort((a, b) => off(b) - off(a))[0]; r.x = s.x; r.z = s.z; } r.st = 'do'; r.tm = 1e6; r.spot = null; __k.game.p.pos.set(r.x + 3, 0, r.z); for (let i = 0; i < 120; i++) { D.step(0.05); r.st = 'do'; } return r; }; });
  const g = await P.ev(() => { const D = __k.routines.debug, V = __k.audio.voices, p = __k.game.p.pos, seen = [], step = n => { while (n-- > 0) D.step(0.05); }; __k.hintOff && __k.hintOff(); D.dbg.cool = 0; D.dbg.hold = true; D.dbg.all = true; let r = __apart();
    const say0 = V.say; V.say = (k, o) => say0(seen.length < 2 ? 'bull' : k, o); // the first two are the longest line there is (about 3 s)
    for (let i = 0; i < 30 && seen.length < 12; i++) { V.stop(); r = __free(); r.greet = -1e9; r.rx = 0; r.st = 'do'; r.tm = 1e6; p.set(r.x + 1.3, 0, r.z + .5); document.getElementById('hint').classList.remove('show'); { const c = __k.camera; c.position.set(r.x + 4, 2.2, r.z + 2); c.lookAt(r.x, 1.2, r.z); c.updateMatrixWorld(); } /* words off screen are hidden: look at them */ const n = D.dbg.greets || 0; step(6); if ((D.dbg.greets || 0) === n) continue;
      const q = D.bub; const c = V.LINES[V.said.at(-1).split('.')[0]].at[V.said.at(-1).split('.')[1]]; seen.push({ key: D.dbg.key, stays: (() => { let t = 0.3; while (!q.hidden && t < 9) { step(1); t += 0.05; } return t; })() - c[1], sat: D.dbg.sat, text: q.textContent, last: V.said.at(-1), fits: q.hidden || q.scrollWidth <= q.clientWidth + 1 }); p.set(r.x + 6, 0, r.z); step(60); } V.say = say0; return { seen, man: r.c.kind === 'man' }; });
  check(g.seen.length >= 8 && g.seen.every(s => s.sat && s.text.startsWith(s.sat) && s.fits), `${lang}: villagers greet you aloud, with the words over their heads: (${g.seen.length}) ${JSON.stringify(g.seen.filter(s => !(s.sat && s.text.startsWith(s.sat) && s.fits)).slice(0, 3))} ` + [...new Set(g.seen.map(s => s.text))].join(' | '));
  check(g.seen.slice(2).every(s => s.last.split('.')[0] === s.key), lang + ': what you hear is what you read, every time'); check(g.seen.filter(s => s.key === 'johar').length <= 1 && new Set(g.seen.map(s => s.key)).size >= g.seen.length - 1, lang + ': a new line each time, not Johar all day: ' + g.seen.map(s => s.key).join(' '));
  check(g.seen.every(s => s.stays > 0), `${lang}: the words stay until the line has been said (shortest: ${Math.min(...g.seen.map(s => s.stays)).toFixed(2)} s after it)`);
  check(g.seen.every(s => (g.man ? /\.m\d$/ : /\.w\d$/).test(s.last)) && new Set(g.seen.map(s => s.last.split('.')[1])).size === 1, `${lang}: always in the same voice, a ${g.man ? 'man' : 'woman'}'s`);
  if (lang === 'hi') check(!g.seen.some(s => /[A-Za-z]/.test(s.text)), 'Hindi players read the meaning in Hindi');
  // bump into somebody, and they tell you; whoever stands beside them answers
  const bump = await P.ev(() => { const D = __k.routines.debug, V = __k.audio.voices, p = __k.game.p; let r, q, out = null; const step = n => { while (n-- > 0) D.step(0.05); };
    D.dbg.cool = 1e9; for (let i = 0; i < 12 && !(out && out.back); i++) { V.stop(); step(400); r = __apart(); q = D.R.find(q => q !== r); q.visit = null; document.getElementById('hint').classList.remove('show'); r.greet = -1e9; r.rx = r.gr = 0; r.st = q.st = 'do'; r.tm = q.tm = 1e6; q.x = r.x + 1.6; q.z = r.z; q.rx = q.gr = 0; q.seen = r.seen = true; p.pos.set(r.x, 0, r.z + 0.85); p.vel.set(0, 0, -3); const c = __k.camera; c.position.set(r.x + 1, 2.2, r.z + 5); c.lookAt(r.x + 1, 1.2, r.z); c.updateMatrixWorld(); const n = D.dbg.lines || 0; step(1); p.vel.set(0, 0, 0); if ((D.dbg.lines || 0) === n) continue; out = { key: D.dbg.key, who: D.dbg.by }; p.pos.set(r.x, 0, r.z + 3); for (let t = 0; t < 160 && (D.dbg.lines || 0) === n + 1; t++) step(1); if (D.dbg.lines > n + 1) out.back = D.dbg.key, out.by = D.dbg.by; } return out; });
  check(bump && ['push', 'hell', 'idiot', 'mad'].includes(bump.key), lang + ': walk into somebody and they tell you what they think ' + JSON.stringify(bump)); check(bump && bump.back && bump.by !== bump.who, lang + ': and the one beside them has something to say about it');
  // the switch
  const s = await P.ev(() => { const V = __k.audio.voices; document.getElementById('voBtn').click(); const off = [V.on, V.say('johar', { who: 'w1' }), V.murmur(1), JSON.parse(localStorage.getItem('khuntau-set')).vo]; document.getElementById('voBtn').click(); return [...off, V.on]; });
  check(s[0] === false && !s[1] && !s[2] && s[3] === false && s[4] === true, lang + ': one switch turns the voices off and on, and it is remembered ' + JSON.stringify(s));
  await P.ctx.close(); }
check(!realErrors(logs).length, 'no page errors ' + realErrors(logs).join(' | ')); finish(browser);
