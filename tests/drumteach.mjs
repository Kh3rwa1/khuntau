// The story's first drum chart (chapter 3), as a new player meets it: two notes that wait for you, a ring you can see,
// a goal on screen, a fail that starts again by itself with a lower bar, a way out, and what is counted.
// Also: oiling the horns closes festival day 1 (it used to close only after the garland and a scolding).
import puppeteer from 'puppeteer';
import { check, finish, realErrors, SW } from './check.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const logs = [];
async function open({ w = 390, h = 780, q = '?debug&coach&q=low', save, lang }) {
  const page = await browser.newPage(); page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: { width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  await page.evaluateOnNewDocument((save, lang) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', 1); localStorage.setItem('khuntau-story', JSON.stringify(save)); localStorage.setItem('khuntau-lang', lang); }
    window.__sent = []; window.__pend = 0; navigator.sendBeacon = (u, b) => { if (!/api\/ev/.test(u)) return true; window.__pend++; b.text().then(t => { window.__sent.push(...JSON.parse(t).k); window.__pend--; }); return true; }; }, save, lang || 'en');
  await page.goto('http://127.0.0.1:8791/' + q, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), { timeout: 90000 });
  await page.evaluate(() => document.getElementById('startBtn').click()); await sleep(2500);
  await page.evaluate(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; const c = document.getElementById('dayCard'); if (c) c.hidden = true; });
  const ev = (f, ...a) => page.evaluate(f, ...a), until = (f, ms = 15000, ...a) => page.waitForFunction(f, { timeout: ms }, ...a).then(() => true, () => false);
  const beat = async () => { await ev(() => { const d = __k.story.debug; d.S.mode = 'walk'; d.S.dlg = null; __k.game.p.pos.copy(d.W.drumStand); });
    await until(() => { const n = __k.story.debug.S.near; return n && n.label === 'BEAT'; }); await ev(() => document.getElementById('actBtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    await until(() => __k.story.debug.S.mode === 'drum'); };
  const tap = async (id) => { const r = await ev((id) => { const b = document.getElementById(id).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, id); await page.touchscreen.tap(r[0], r[1]); };
  // play notes of the running chart on time (pick(i) false = leave that note)
  const play = (src) => ev((src) => new Promise(done => { const d = __k.story.debug, pick = eval(src);
    d.drum.notes.forEach((n, i) => { if (!pick(i)) return; const at = n.time + 0.045 + d.calib(); setTimeout(() => d.strike(n.lane, at), (at - performance.now() / 1000) * 1000); });
    const iv = setInterval(() => { if (d.drum.done) { clearInterval(iv); done(d.drum.hits); } }, 40); }), src);
  const sent = async () => { await sleep(200); await ev(() => dispatchEvent(new Event('pagehide'))); await page.waitForFunction(() => !window.__pend, { timeout: 15000, polling: 50 }).catch(() => {}); return ev(() => window.__sent.slice()); };
  return { page, ev, until, beat, tap, play, sent, shot: (n) => page.screenshot({ path: `tests/out/drumteach-${n}.jpg`, type: 'jpeg', quality: 80 }) };
}
const CH3 = { ch: 3, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1, w: 1, kh: 1 };

{ // 1. a new player at the drums
  const P = await open({ save: CH3 }), { ev, until } = P;
  await P.beat();
  check(await ev(() => { const d = __k.story.debug.drum; return d.lesson === 1 && d.notes.length === 0 && document.getElementById('padT').classList.contains('coach-on') && !document.getElementById('padU').classList.contains('coach-on'); }), 'first time: a lesson, not the chart; the tamak pad is ringed');
  check(await ev(() => { const h = document.getElementById('hint'); return h.classList.contains('show') && /TAMAK/.test(h.textContent); }), 'a held line says what to do: ' + await ev(() => document.getElementById('hint').textContent));
  await sleep(4000);
  check(await ev(() => __k.story.debug.drum.lesson === 1 && document.getElementById('hint').classList.contains('show')), 'it waits for the player: 4 s later the ball and the line are still there');
  const geo = () => ev(() => { const n = document.querySelector('#laneT .note').getBoundingClientRect(), p = document.getElementById('padT').getBoundingClientRect(), l = document.getElementById('laneT').getBoundingClientRect(), h = document.getElementById('hint').getBoundingClientRect(), o = document.getElementById('padDone').getBoundingClientRect(), g = document.getElementById('objText') ;
    return { nb: n.bottom, nc: n.y + n.height / 2, pt: p.top, lb: l.bottom, ny: n.y, hx: [h.left, h.right, h.top, h.bottom], n: [n.left, n.right, n.top, n.bottom], o: [o.left, o.right, o.top, o.bottom], p: [p.left, p.right, p.top, p.bottom], vh: innerHeight, vw: innerWidth }; });
  const hits = (a, b) => a[0] < b[1] && a[1] > b[0] && a[2] < b[3] && a[3] > b[2];
  let g = await geo(); await P.shot('1-lesson');
  check(Math.abs(g.nc - g.lb) < 3 && g.nb <= g.pt + 1, `the ball rests in the ring, clear of the pad (ball bottom ${g.nb.toFixed(0)}, pad top ${g.pt.toFixed(0)})`);
  check(!hits(g.hx, g.n) && !hits(g.hx, g.p) && !hits(g.o, g.p) && !hits(g.hx, g.o) && g.hx[0] >= 0 && g.hx[1] <= g.vw, 'the line covers neither the ball nor a pad nor the Leave button, and fits the screen');
  await P.tap('padU'); await sleep(300);
  check(await ev(() => __k.story.debug.drum.lesson === 1), 'the wrong drum does not move the lesson on');
  await P.tap('padT');
  check(await until(() => __k.story.debug.drum.lesson === 2 && document.getElementById('padU').classList.contains('coach-on') && /TUMDAK/.test(document.getElementById('hint').textContent), 4000), 'a real touch on TAMAK: now the tumdak, ringed, with its own line');
  await sleep(600); await P.shot('2-lesson-tumdak'); await P.tap('padU');
  check(await until(() => { const d = __k.story.debug; return d.drum.lesson === 0 && d.drum.notes.length === 22 && d.save.dl === 1; }, 4000), 'a touch on TUMDAK: the chart starts, and the lesson is remembered');
  check(await ev(() => document.getElementById('drumGoal').textContent === '0 / 10' && /10/.test(document.getElementById('hint').textContent) && !document.getElementById('padT').classList.contains('coach-on')), 'the goal is on screen before the first note: 0 / 10');
  // only three notes: a fail
  const h1 = await P.play('(i) => i < 3'); await P.shot('3-fail');
  check(h1 === 3 && await ev(() => document.getElementById('drumGoal').textContent === '3 / 10'), 'three hits are counted on screen: 3 / 10');
  check(await ev(() => /8/.test(document.getElementById('pop').textContent)), 'the fail line names the new bar: ' + await ev(() => document.getElementById('pop').innerText.replace(/\s+/g, ' ')));
  check(await until(() => { const d = __k.story.debug; return d.S.mode === 'drum' && !d.drum.done && d.drum.notes.length === 22 && d.drum.hits === 0 && document.getElementById('drumGoal').textContent === '0 / 8'; }, 6000), 'the chart starts again by itself, nobody has to find BEAT: 0 / 8');
  check(await ev(() => __k.story.debug.save.df === 1 && __k.story.debug.need() === 8), 'the lower bar is saved');
  // a ball on its way: is it visible all the way to the ring?
  await until(() => { const d = __k.story.debug.drum, n = d.notes[0]; return n && n.time - performance.now() / 1000 < 0.12; }, 8000);
  check(await ev(() => { const el = __k.story.debug.drum.notes[0].el, r = el.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return +el.style.opacity > 0.9 && r.bottom < document.getElementById('padT').getBoundingClientRect().top + 30 && (top === el || !top || !top.classList.contains('pad')); }), 'just before its time the ball is in plain view, not under the pad');
  const h2 = await P.play('(i) => i > 0 && i % 2 === 0'); // every other note: 10 of the remaining
  check(h2 >= 8 && h2 < 13, `a weak second try (${h2}/22) wins now; it failed at 13`);
  check(await ev(() => document.getElementById('drumGoal').classList.contains('ok')), 'the count turns green when the bar is reached'); await P.shot('4-win');
  check(await until(() => !!__k.story.debug.S.dlg && __k.story.debug.save.ch === 4, 8000), 'won: chapter 4, the Majhi sends you to the khunt');
  const s = await P.sent();
  check(['drum.start', 'drum.taught', 'drum.fail', 'drum.low', 'drum.retry', 'drum.win'].every(k => s.includes(k)) && !s.includes('drum.quit'), 'counted: start, taught, fail, low, retry, win; no quit (' + s.filter(k => /^drum/.test(k)).join(' ') + ')');
  await P.page.close();
}
{ // 2. leaving, and the lesson is not given twice
  const P = await open({ save: { ...CH3, dl: 1, df: 5 } }), { ev, until } = P;
  await P.beat();
  check(await ev(() => { const d = __k.story.debug; return d.drum.lesson === 0 && d.drum.notes.length === 22 && d.need() === 6 && document.getElementById('drumGoal').textContent === '0 / 6'; }), 'taught before: straight to the chart; the bar never goes under 6');
  check(await ev(() => { const b = document.getElementById('padDone'); return !b.hidden && b.textContent === 'Leave'; }), 'a Leave button is there during the chart');
  await P.tap('padDone');
  check(await until(() => __k.story.debug.S.mode === 'walk' && document.getElementById('pads').hidden, 3000), 'Leave: back to walking');
  await sleep(2600); check(await ev(() => __k.story.debug.S.mode === 'walk'), 'and no chart comes back by itself after leaving');
  const s = await P.sent(); check(s.includes('drum.start') && s.includes('drum.quit') && !s.includes('drum.win'), 'counted as a quit');
  check(await ev(() => { const d = __k.story.debug; d.save.ch = 5; const n = d.need(); d.save.ch = 3; return n === 13; }), 'the daily chart keeps 13');
  await P.page.close();
}
{ // 3. Hindi, and a phone held sideways
  const P = await open({ save: CH3, lang: 'hi', w: 780, h: 390 }), { ev, until } = P;
  await P.beat(); await sleep(900); await P.shot('5-hindi-landscape');
  const t = await ev(() => document.getElementById('hint').textContent);
  check(/तामाक/.test(t) && !/[A-Za-z]{3,}/.test(t), 'Hindi lesson line has no English word: ' + t);
  check(await ev(() => { const h = document.getElementById('hint').getBoundingClientRect(), o = document.getElementById('padDone').getBoundingClientRect(), g = document.getElementById('drumGoal'), hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    return getComputedStyle(g).display === 'none' && !hit(h, o) && !hit(h, document.getElementById('padT').getBoundingClientRect()) && !hit(h, document.getElementById('padU').getBoundingClientRect()); }), 'sideways: no count during the lesson, and the line touches neither pad nor Leave');
  check(await ev(() => { const n = document.querySelector('#laneT .note').getBoundingClientRect(), p = document.getElementById('padT').getBoundingClientRect(), l = document.getElementById('laneT').getBoundingClientRect(), h = document.getElementById('hint').getBoundingClientRect();
    return n.bottom <= p.top + 1 && l.height >= 120 && l.top >= 0 && h.left >= 0 && h.right <= innerWidth && !(h.left < n.right && h.right > n.left && h.top < n.bottom && h.bottom > n.top); }), 'sideways: the ball rests above the pad, the lane is long enough to read, the line is on screen');
  await P.tap('padT'); await until(() => __k.story.debug.drum.lesson === 2, 4000); await sleep(600); await P.tap('padU');
  check(await until(() => __k.story.debug.drum.notes.length === 22, 4000) && await ev(() => { const h = document.getElementById('hint').textContent; return /10/.test(h) && !/[A-Za-z]{3,}/.test(h); }), 'Hindi goal line: ' + await ev(() => document.getElementById('hint').textContent));
  await P.page.close();
}
{ // 4. festival day 1 ends when the horns are oiled
  const P = await open({ q: '?debug&fest&coach&q=low', save: { ch: 2, painted: [1, 1, 1], chosen: 1, w: 1, kh: 1 } }), { ev, until } = P;
  check(await ev(() => { const d = __k.story.debug; return d.festDay() === 1 && !d.festWaiting(); }), 'day 1, its part still open');
  await ev(() => { const d = __k.story.debug; __k.game.p.pos.copy(d.W.gStand); d.oilHorns(); });
  check(await until(() => { const d = __k.story.debug; return d.save.oiled === 1 && d.festWaiting(); }, 5000), 'oiling the horns closes day 1 (it used to stay open until the garland)');
  check(await until(() => /Day 1 done/.test(document.getElementById('objText').textContent), 5000), 'the objective says so: ' + await ev(() => document.getElementById('objText').textContent));
  await ev(() => { const d = __k.story.debug; d.S.dlg = null; d.rebuke(3, 'the garland', () => {}); });
  check(await ev(() => !!JSON.parse(localStorage.getItem('khuntau-story')).fest.sc['the garland']), 'a scolding is remembered with the save, so a reload does not repeat it');
  const s = await P.sent(); check(s.includes('fest.1'), 'fest.1 counted at the oiling');
  await P.page.close();
}
check(realErrors(logs).length === 0, 'no page errors' + (logs.length ? ': ' + realErrors(logs).join(' | ') : ''));
await finish(browser);
