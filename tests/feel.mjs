// How the ring feels (22 Dec): the blow holds the ring for a moment, snatch after snatch rings higher, the last lamp beats, the crowd's own
// voices, eyes that look at you, and what is different at the khunt tomorrow.   node tests/feel.mjs   (static server on 8791)
import puppeteer from 'puppeteer';
import fs from 'fs'; fs.mkdirSync('tests/out', { recursive: true });
import { check, finish, realErrors, SW } from './check.mjs';
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] }), logs = [];
const D = new Date(), day = D.getFullYear() + '-' + (D.getMonth() + 1) + '-' + D.getDate(); // the festival goes by the phone's own date, written without zeros (India's date, padded, failed every evening after 18:30 UTC)
async function open(q, pre = {}, reduce = false) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); page.setDefaultTimeout(120000); page.on('pageerror', e => logs.push(e.message));
  if (reduce) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.emulate({ viewport: { width: 780, height: 390, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  await page.evaluateOnNewDocument(p => { for (const k in p) if (!localStorage.getItem(k)) localStorage.setItem(k, p[k]); }, pre);
  await page.goto('http://127.0.0.1:8791/?debug&q=low' + q, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn));
  await page.evaluate(() => { window.__log = []; const s = __k.snd; for (const k of ['gasp', 'groan', 'ooh', 'chime', 'heart']) { const f = s[k]; s[k] = function (...a) { __log.push([k, ...a]); return f.apply(s, a); }; } });
  return { page, ctx, ev: (f, ...a) => page.evaluate(f, ...a), until: (f, ms = 60000) => page.waitForFunction(f, { timeout: ms, polling: 50 }).then(() => true, () => false) };
}
const ring = P => P.ev(() => document.getElementById('quickBtn').click()).then(() => P.until(() => __k.game.mode === 'play'));
const hit = P => P.ev(() => { const g = __k.game, b = g.b, p = g.p; p.invuln = 0; p.state = 'free'; p.pos.set(3, 0, 0); b.pos.set(1.6, 0, 0); b.dir = p.pos.clone().sub(b.pos).normalize(); b.state = 'charge'; b.t = 0; b.dist = 5; b.speed = 9; b.hitDone = false; b.minD = 99; });
{ const P = await open(''); await ring(P);
  await hit(P); check(await P.until(() => __k.game.stop > 0 || __k.game.lives < 3), 'a blow lands'); await P.until(() => __k.game.lives === 2 && __log.some(l => l[0] === 'gasp'));
  check(await P.ev(() => __log.some(l => l[0] === 'gasp') && 'stop' in __k.game), 'the ring holds still for a moment and the crowd gasps');
  check(await P.until(() => !(__k.game.stop > 0)), 'and lets go again');
  await P.until(() => __k.game.p.state === 'free'); await hit(P); await P.until(() => __k.game.lives === 1);
  check(await P.until(() => __log.some(l => l[0] === 'heart')) && await P.ev(() => document.getElementById('lamps').classList.contains('last')), 'on the last lamp: a heartbeat, and the lamp beats with it');
  for (let i = 1; i <= 3; i++) { await P.ev(() => { const g = __k.game; g.b.state = 'stunned'; g.b.t = 0; g.b.dur = 99; g.p.state = 'free'; g.p.invuln = 9; g.p.pos.set(.5, 0, .9); g.pithaReady = true; g.pithaTimer = 99; __k.pitha && (__k.pitha.visible = true); __k.input.grab = true; });
    if (!await P.until(i => 0, 1)) await P.page.waitForFunction(i => __k.game.pitha >= i, { timeout: 60000 }, i).catch(() => {}); }
  const c = await P.ev(() => __log.filter(l => l[0] === 'chime').map(l => l[1])); check(c.join() === '2,3', 'each snatch in a row rings higher (' + c + ')');
  await P.until(() => __k.game.p.state === 'free'); await hit(P); check(await P.until(() => __k.game.mode === 'over') && await P.until(() => __log.some(l => l[0] === 'groan')), 'the last lamp gone: the crowd groans');
  check(await P.until(() => ['r-ooh', 'r-gasp', 'r-groan'].every(k => __k.audio.buf[k]), 60000), 'the crowd\'s voices are recordings');
  const e = await P.ev(() => { const a = __k.player, g = a.body.geometry, mo = g.userData.mo, n = k => mo.filter(v => Math.abs(v[k]) > .002).length, img = __k.skinU.peopleTex.value.image; let lids = 0; for (const v of mo) if (Math.abs(v[1]) > .002 && g.attributes.lid) lids++; return { blink: n(1), smile: n(2), jaw: n(3), lids, art: img.width, eyes: !!a.mats.Face }; });
  check(e.eyes && e.blink > 8 && e.lids > 8 && e.smile > 8 && e.jaw > 8 && e.art === 1024, 'a real face: eyelids that blink, a mouth that opens and smiles, eyes and skin from the picture ' + JSON.stringify(e)); await P.ctx.close(); }
{ const P = await open('', {}, true); await ring(P); await hit(P); await P.until(() => __k.game.lives === 2); check(await P.ev(() => !(__k.game.stop > 0)), 'reduced motion: no hold'); await P.ctx.close(); }
for (const hi of [0, 1]) { const P = await open('&fest', { 'khuntau-lang': hi ? 'hi' : 'en', 'khuntau-story': JSON.stringify({ ch: 1, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 0, fest: { day: 1, on: day } }) });
  check(await P.ev(() => __k.story.tomorrow()) === 2, 'today\'s part kept: tomorrow is day 2'); await ring(P);
  await P.ev(() => { __k.game.lives = 1; }); await hit(P); await P.until(() => !document.getElementById('overScreen').hidden);
  const t = await P.ev(() => { const e = document.getElementById('tomorrowLine'), r = e?.getBoundingClientRect(); return e && { t: e.textContent, in: r.left >= 0 && r.right <= innerWidth }; });
  check(t && t.in && (hi ? !/[A-Za-z]/.test(t.t) : t.t === 'Tomorrow the handi comes early and often'), 'the result says what is different tomorrow: ' + t?.t); await P.page.screenshot({ path: `tests/out/feel-over${hi ? '-hi' : ''}.jpg`, type: 'jpeg', quality: 80 }); await P.ctx.close(); }
check(!realErrors(logs).length, 'no page errors ' + realErrors(logs).join(' | ')); await browser.close(); finish();
