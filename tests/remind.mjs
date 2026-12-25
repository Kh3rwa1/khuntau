// Calling players back (22 Dec): the evening reminder in the Android app (a stand-in for the app's bridge) and in the browser (the real service
// worker, given a real push), what it says, when it is asked for, and that it never nags.   node tests/remind.mjs   (static server on 8791)
import puppeteer from 'puppeteer';
import fs from 'fs'; fs.mkdirSync('tests/out', { recursive: true });
import { check, finish, realErrors, SW } from './check.mjs';
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio'] }), logs = [];
const T = new Date(), today = T.getFullYear() + '-' + (T.getMonth() + 1) + '-' + T.getDate(), ist = n => new Date(Date.now() + 5.5 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const story = (day, on, fin) => JSON.stringify({ ch: 2, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: day > 1 || on ? 1 : 0, fest: { day, on: on ? today : '', ...(fin ? { fin: 1 } : {}) } });
async function open({ app = 0, yes = 1, pre = {}, w = 780, h = 390, q = '' } = {}) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); page.setDefaultTimeout(120000); page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: { width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  await page.evaluateOnNewDocument((app, yes, pre) => { for (const k in pre) if (localStorage.getItem(k) == null) localStorage.setItem(k, pre[k]); window.__b = [];
    navigator.sendBeacon = (u, b) => { (b && b.text ? b.text() : Promise.resolve(String(b))).then(t => __b.push(t)); return true; };
    if (app) window.SohraiApp = { ready() {}, info: () => '', share() {}, remindOn: () => !!window.__on, remind() { window.__asked = (window.__asked || 0) + 1; window.__on = !!yes; setTimeout(() => __appRemind(!!yes), 50); }, remindPlan(j) { window.__plan = JSON.parse(j); } }; }, app, yes, pre);
  await page.goto('http://127.0.0.1:8791/?debug&fest&q=low' + q, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__k && __k.album && document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn));
  return { page, ctx, ev: (f, ...a) => page.evaluate(f, ...a), until: (f, ms = 40000) => page.waitForFunction(f, { timeout: ms, polling: 60 }).then(() => true, () => false) };
}
const shown = (P, id) => P.ev(id => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return !e.hidden && r.width > 20 && r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1; }, id);
for (const [hi, w, h] of [[0, 780, 390], [1, 390, 780], [0, 640, 320]]) { const tag = (hi ? 'Hindi ' : '') + w + 'x' + h, P = await open({ app: 1, w, h, pre: { 'khuntau-story': story(1, 1), 'khuntau-lang': hi ? 'hi' : 'en' } });
  await P.ev(() => __k.album.keep(1));
  check(await P.until(() => !document.getElementById('albView').hidden) && await shown(P, 'albRemind') && await P.ev(() => { const v = document.getElementById('albView'); return /day2\.webp/.test(v.querySelector('.albv-tom i').style.backgroundImage) && v.scrollHeight <= v.clientHeight + 1; }), tag + ': a day kept: tomorrow\'s painting and the offer to be called back, all on one screen');
  await P.until(() => /^blob/.test(document.querySelector('#albView img').src)); await P.page.screenshot({ path: `tests/out/remind-${w}${hi ? '-hi' : ''}.jpg`, type: 'jpeg', quality: 82 });
  await P.page.tap('#albRemind'); check(await P.until(() => window.__plan) && await P.ev(() => __asked === 1 && document.getElementById('albRemind').hidden), tag + ': one tap turns it on in the app');
  const p = await P.ev(() => __plan); check(p.map(l => l.day).join() === [1, 2, 3, 5, 8].map(ist).join() && p.every(l => new Date(l.at).toISOString().slice(11, 16) === '12:30'), tag + ': 6 pm India time, from tomorrow, further apart, silent after the eighth day');
  check(hi ? p.every(l => /[ऀ-ॿ]/.test(l.text) && !/[A-Za-z]/.test(l.text)) : p[0].title === 'Day 2 of Sohrai: Dakay Din' && /alpana/.test(p[0].text) && /handi/.test(p[1].text), tag + ': it says what waits: ' + p[0].title + ' | ' + p[0].text + ' | ' + p[1].text);
  check(await P.until(() => ['rem.show', 'rem.ask', 'rem.on'].every(k => __b.join().includes(k)), 15000), tag + ': shown, asked and turned on are counted'); await P.ctx.close(); }
{ const P = await open({ app: 1, yes: 0, pre: { 'khuntau-story': story(5, 1, 1) } }); await P.ev(() => document.getElementById('remindBtn').click()); await P.until(() => window.__asked);
  check(await P.until(() => JSON.parse(localStorage.getItem('khuntau-meta')).noRem === 1) && await P.ev(() => document.getElementById('remindBtn').hidden && !window.__plan), 'refused: it is not asked again'); 
  await P.ev(() => __k.album.keep(5)); await P.until(() => !document.getElementById('albView').hidden); check(await P.ev(() => document.getElementById('albRemind').hidden), 'not on the card either'); await P.ctx.close(); }
{ const P = await open({ app: 1, pre: { 'khuntau-story': story(5, 1, 1) } }); await P.ev(() => document.getElementById('remindBtn').click()); await P.until(() => window.__plan); const p = await P.ev(() => __plan);
  check(p.length === 5 && new Set(p.map(l => l.text)).size >= 3 && p.every(l => /^Today /.test(l.text)), 'the festival over: what the bull is like that day (' + p.map(l => l.text).join(' | ') + ')');
  await P.ctx.close(); }
{ const P = await open({ app: 1, pre: { 'khuntau-story': story(1, 0), 'khuntau-meta': JSON.stringify({ push: 1, xp: 5 }) } }); check(await P.ev(() => !JSON.parse(localStorage.getItem('khuntau-meta')).push && !document.getElementById('remindBtn').hidden), 'switched off in the phone\'s settings: the row comes back'); await P.ctx.close(); }
{ // the browser: the real service worker shows the line left for today
  const P = await open({ pre: { 'khuntau-story': story(1, 1) }, q: '&src=rem' }); check(await P.until(() => __b.join().includes('open.rem'), 15000), 'coming back through the reminder is counted');
  await browser.defaultBrowserContext(); await P.ctx.overridePermissions('http://127.0.0.1:8791', ['notifications']);
  const cdp = await P.page.createCDPSession(); await cdp.send('ServiceWorker.enable'); let reg; cdp.on('ServiceWorker.workerRegistrationUpdated', e => { reg = e.registrations.at(-1) || reg; });
  await P.ev(async d => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; const c = await caches.open('sohrai-note'); await c.put('/note', new Response(JSON.stringify([{ day: d, title: 'Day 2 of Sohrai: Dakay Din', text: 'Draw the alpana before your door' }]))); }, ist(0));
  for (let i = 0; i < 40 && !reg; i++) await new Promise(r => setTimeout(r, 250));
  await cdp.send('ServiceWorker.deliverPushMessage', { origin: 'http://127.0.0.1:8791', registrationId: reg.registrationId, data: '' });
  let n = null; for (let i = 0; i < 40 && !n; i++) { await new Promise(r => setTimeout(r, 250)); n = await P.ev(async () => { const a = await (await navigator.serviceWorker.ready).getNotifications(); return a[0] && { t: a[0].title, b: a[0].body, u: a[0].data.url }; }); }
  check(n && n.t === 'Day 2 of Sohrai: Dakay Din' && /alpana/.test(n.b) && n.u === '/?src=rem', 'browser: the push says what waits today: ' + JSON.stringify(n)); await P.ctx.close(); }
check(!/streak/i.test(fs.readFileSync('public/sw.js', 'utf8')), 'no word about a streak'); check(!realErrors(logs).length, 'no page errors ' + realErrors(logs).join(' | ')); await browser.close(); finish();
