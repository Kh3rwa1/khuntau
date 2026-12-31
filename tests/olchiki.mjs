// Ol Chiki is drawn from the game's own font, with no boxes: every Ol Chiki string in public/ (names only: the title,
// the five day names, Gogo, Majhi) is laid out in headless Chrome on a small phone and Chrome is asked which font each
// glyph really came from (CSS.getPlatformFontsForNode): it must be the self-hosted "Noto Sans Ol Chiki" and nothing else,
// for whole strings and for each code point alone (the combining mark ᱹ too). Then the places that show them: the home
// title and day name, the day card, the speaker's name, the festival banner, the album; none cut off. Canvases (score
// card, album cards, photo frame) draw boxes without a word when the font is not loaded: every Ol Chiki fillText must
// find its font loaded. Last, with the server really stopped (service worker): the title still comes from the font.
// No spelling is judged here: Dulor confirmed them on 24 Nov; a new or changed string fails the list check below.
//   node tests/olchiki.mjs
import puppeteer from 'puppeteer';
import http from 'http'; import fs from 'fs'; import os from 'os'; import path from 'path';
import { check, finish, realErrors, SW } from './check.mjs'; fs.mkdirSync('tests/out', { recursive: true });
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'khuntau-ol-')); fs.cpSync('public', root, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.mp3': 'audio/mpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
let server; const up = () => new Promise(res => { server = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/index.html') { r.writeHead(307, { location: '/' }); return r.end(); } if (u === '/') u = '/index.html'; const f = path.join(root, u);
  if (u.startsWith('/api') || !f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end('no'); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r); }).listen(8794, '127.0.0.1', res); });
const down = () => new Promise(res => { server.closeAllConnections(); server.close(res); });
// ---- the strings: every run of Ol Chiki letters in the files the game serves
const CONFIRMED = ['ᱥᱚᱦᱨᱟᱭ', 'ᱩᱢ ᱦᱤᱞᱚᱜ', 'ᱫᱟᱠᱟᱭ ᱫᱤᱱ', 'ᱠᱷᱩᱱᱴᱟᱣ', 'ᱡᱟᱞᱮ', 'ᱦᱟᱠᱚ ᱠᱟᱴᱠᱚᱢ', 'ᱜᱚᱜᱚ', 'ᱢᱟᱹᱡᱷᱤ']; // Dulor, 24 Nov: 'olchiki are fine'
const CORRECTED = ['ᱴᱟᱢᱟᱠ ᱨᱩᱭ ᱢᱮ']; // lines Dulor corrected after the reel: 31 Dec, the tamak (was ᱵᱟᱡᱟᱣ)
const used = new Map(); for (const f of fs.readdirSync('public').filter(f => /\.(js|html|webmanifest)$/.test(f))) for (const m of fs.readFileSync('public/' + f, 'utf8').matchAll(/[\u1C50-\u1C7F][\u1C50-\u1C7F ]*/g)) { const s = m[0].trim(); if (!used.has(s)) used.set(s, new Set()); used.get(s).add(f); }
const strings = [...used.keys()], points = [...new Set(strings.join('').replace(/ /g, ''))];
const reel = new Set(JSON.parse(fs.readFileSync('promo/reel/vo_sat.json', 'utf8')).lines.flatMap(l => l.sat.match(/[\u1C5A-\u1C7D]+/g)).concat(CONFIRMED.concat(CORRECTED).flatMap(s => s.split(' ')))); // what the villagers say (voices.js, 31 Dec) is made only of words from the reel's Santali, which Dulor corrected on 26 Nov
// and the street talk (31 Dec): whole sentences Santali speakers wrote for two open collections, each with its number there (tools/voices/sources.tsv)
const SOURCES = fs.readFileSync('tools/voices/sources.tsv', 'utf8').trim().split('\n').slice(1).map(l => l.split('\t')), bare = t => t.replace(/[^\u1C5A-\u1C7D]/g, ''); for (const r of SOURCES) for (const w of r[4].match(/[\u1C5A-\u1C7D]+/g)) reel.add(w);
{ const L = JSON.parse(fs.readFileSync('tools/voices/lines.json', 'utf8')).lines, by = new Map(SOURCES.map(r => [r[0], r])), off = Object.entries(L).filter(([k, l]) => l.src && !(by.get(k) && by.get(k)[1] === l.src && /^\d+$/.test(by.get(k)[2]) && bare(by.get(k)[4]) === bare(l.sat)));
  check(!off.length && SOURCES.length > 40, `${SOURCES.length} borrowed lines are word for word what a Santali speaker wrote` + off.map(([k]) => '\n     not as in its source: ' + k).join('')); }
const okay = s => CONFIRMED.includes(s) || ([...used.get(s)].join() === 'voices.js' && s.match(/[\u1C5A-\u1C7D]+/g).every(w => reel.has(w)));
check(strings.every(okay), 'every Ol Chiki string in the game is one Dulor has confirmed, or made of the words of the reel and the sourced lines (what villagers say)' + strings.filter(s => !okay(s)).map(s => `\n     not confirmed: ${s} (${[...used.get(s)].join(', ')})`).join(''));
check(CONFIRMED.every(s => used.has(s)), 'and all eight confirmed names are still in the game');
{ const sw = fs.readFileSync('public/sw.js', 'utf8'), css = fs.readFileSync('public/fonts/fonts.css', 'utf8'), files = [...css.matchAll(/url\((\/fonts\/noto-sans-ol-chiki[^)]+)\)/g)].map(m => m[1]);
  check(files.length === 3 && files.every(f => sw.includes(`"${f}"`) && fs.existsSync('public' + f)), 'the three Ol Chiki font files exist and are in the offline cache list');
  const range = /noto-sans-ol-chiki-ol-chiki\.woff2[^}]*unicode-range:\s*([^;]+);/.exec(css)[1]; check(/U\+1C50-1C7F/i.test(range), 'the Ol Chiki file is asked for by every Ol Chiki code point (unicode-range ' + range.trim() + ')'); }

await up();
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const day = n => { const d = new Date(Date.now() - n * 864e5); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
async function open(w, h, save, url = '/?debug&fest&q=low') { const page = await browser.newPage(), logs = []; page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: { width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: w > h }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  if (process.env.SLOW) await page.evaluateOnNewDocument((ms) => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => raf(t => { const e = performance.now() + ms; while (performance.now() < e); cb(t); }); }, +process.env.SLOW); // SLOW=90: a runner drawing about 9 frames a second
  await page.evaluateOnNewDocument(save => { // every Ol Chiki word a canvas draws: was its font loaded at that moment?
    window.__draws = []; for (const fn of ['fillText', 'strokeText']) { const o = CanvasRenderingContext2D.prototype[fn]; CanvasRenderingContext2D.prototype[fn] = function (t, ...a) { if (/[\u1C50-\u1C7F]/.test(String(t))) window.__draws.push({ t: String(t), font: this.font, ok: document.fonts.check(this.font, String(t)) }); return o.call(this, t, ...a); }; }
    if (localStorage.getItem('khuntau-seen-tips')) return; localStorage.setItem('khuntau-seen-tips', '1'); if (save) { localStorage.setItem('khuntau-story', JSON.stringify(save)); localStorage.setItem('khuntau-best', '14'); } }, save);
  await page.goto('http://127.0.0.1:8794' + url, { waitUntil: 'domcontentloaded' }); const cdp = await page.createCDPSession(); await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
  const ev = (f, ...a) => page.evaluate(f, ...a), until = (f, ...a) => page.waitForFunction(f, { timeout: 90000 }, ...a);
  const frames = n => ev(n => new Promise(r => { (function f() { n-- > 0 ? requestAnimationFrame(f) : r(); })(); }), n);
  // which fonts drew this element's text: [{ familyName, isCustomFont, glyphCount }]
  const fonts = async sel => { await ev(() => document.fonts.ready); const { root } = await cdp.send('DOM.getDocument', { depth: 0 }), { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: sel }); if (!nodeId) return null; return (await cdp.send('CSS.getPlatformFontsForNode', { nodeId })).fonts; };
  const own = f => !!f && f.length > 0 && f.every(x => x.isCustomFont && /Ol Chiki/.test(x.familyName));
  const box = sel => ev(sel => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(), c = getComputedStyle(e); return { w: r.width, h: r.height, left: r.left, right: r.right, vw: innerWidth, cut: e.scrollWidth > e.clientWidth + 1, px: parseFloat(c.fontSize), text: e.textContent, fam: c.fontFamily }; }, sel);
  return { page, cdp, ev, until, frames, fonts, own, box, logs }; }
const shown = (b, min = 11) => !!b && b.w > 0 && b.h > 0 && !b.cut && b.left >= -1 && b.right <= b.vw + 1 && b.px >= min;

{ // ---- a small phone, a returning player on day 2: every string and every code point, then the real places
  const P = await open(360, 640, { ch: 2, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, fest: { day: 1, on: day(1), sc: {} } }), { ev, until, frames } = P;
  await until(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn));
  await ev((strings, points) => { const d = document.createElement('div'); d.id = 'olProbe'; d.style.cssText = 'position:fixed;left:0;top:0;opacity:.01;pointer-events:none;font:600 20px var(--font-olchiki)';
    [...strings, ...points].forEach((s, i) => { const p = document.createElement('span'); p.id = 'olp' + i; p.textContent = s; p.style.display = 'block'; d.append(p); }); document.body.append(d); }, strings, points);
  const all = [...strings, ...points], bad = []; for (let i = 0; i < all.length; i++) { const f = await P.fonts('#olp' + i), n = (f || []).reduce((a, x) => a + x.glyphCount, 0); if (!P.own(f) || n < 1) bad.push(`${all[i]} (U+${[...all[i]].map(c => c.codePointAt(0).toString(16).toUpperCase()).join(' ')}): ${JSON.stringify(f)}`); }
  check(!bad.length, `all ${strings.length} strings and ${points.length} code points (${points.map(c => 'U+' + c.codePointAt(0).toString(16).toUpperCase()).join(' ')}) are drawn by the game's own Ol Chiki font, no fallback, no box` + bad.map(b => '\n     ' + b).join(''));
  { // the mark ᱹ sits on its letter: the word is no wider than the same word without it plus a sliver (a box would add a whole letter)
    const w = await ev(() => { const m = s => { const p = document.createElement('span'); p.style.cssText = 'font:600 40px var(--font-olchiki);position:fixed;left:0;top:0;opacity:.01'; p.textContent = s; document.body.append(p); const w = p.getBoundingClientRect().width; p.remove(); return w; }; return [m('ᱢᱟᱹᱡᱷᱤ'), m('ᱢᱟᱡᱷᱤ'), m('ᱟ')]; });
    check(w[0] > 0 && w[0] - w[1] < w[2] * 0.75, `the mark in ᱢᱟᱹᱡᱷᱤ takes little room of its own (${w[0].toFixed(1)} px with it, ${w[1].toFixed(1)} without, a letter is ${w[2].toFixed(1)})`); }
  await ev(() => document.getElementById('olProbe').remove());
  const title = await P.box('#startScreen .olchiki'), dayOl = await P.box('#dayOl');
  check(shown(title) && title.text === 'ᱥᱚᱦᱨᱟᱭ' && P.own(await P.fonts('#startScreen .olchiki')), `home: the title's Ol Chiki line is drawn by the font, whole, ${title && title.px} px`);
  await P.page.screenshot({ path: 'tests/out/ol-home-360.jpg', type: 'jpeg', quality: 80 });
  // 360x640 is a short screen: the day's Ol Chiki name is left out there by design (index.html, min-height 601px); checked on the taller phone below
  check(!dayOl || !dayOl.h || shown(dayOl), 'home at 360x640: the day name is either left out or whole');
  await ev(() => document.getElementById('startBtn').click()); await until(() => __k.game.mode === 'story');
  await until(() => { const c = document.getElementById('dayCard'); return c && !c.hidden && c.classList.contains('show'); });
  { const b = await P.box('#dayCard figcaption i'); check(shown(b, 14) && b.text === 'ᱫᱟᱠᱟᱭ ᱫᱤᱱ' && P.own(await P.fonts('#dayCard figcaption i')), `day card: ${b && b.text} from the font, whole, ${b && b.px} px`); await P.page.screenshot({ path: 'tests/out/ol-daycard-360.jpg', type: 'jpeg', quality: 80 }); }
  await ev(() => document.getElementById('dayCard').click()); await frames(10);
  for (const [who, ol] of [['Gogo', 'ᱜᱚᱜᱚ'], ['Majhi', 'ᱢᱟᱹᱡᱷᱤ']]) { await ev(who => __k.story.debug.say([[who, 'Johar!']]), who); await until(() => document.querySelector('#dlg .olname'));
    const b = await P.box('#dlg .olname'); check(shown(b, 12) && b.text === ol && P.own(await P.fonts('#dlg .olname')), `dialogue: ${who}'s name in Ol Chiki (${b && b.text}) from the font, whole, ${b && b.px} px`);
    if (who === 'Majhi') await P.page.screenshot({ path: 'tests/out/ol-dialogue-360.jpg', type: 'jpeg', quality: 80 }); await ev(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; d.S.mode = 'walk'; }); await frames(3); }
  { // the festival banner writes the day's name above itself (::before, data-ol)
    const b = await ev(() => { const e = document.getElementById('stageBanner'); e.dataset.ol = 'ᱦᱟᱠᱚ ᱠᱟᱴᱠᱚᱢ'; const c = getComputedStyle(e, '::before'); return { fam: c.fontFamily, px: parseFloat(c.fontSize), content: c.content }; });
    check(/Ol Chiki/.test(b.fam) && b.px >= 14 && /ᱦᱟᱠᱚ/.test(b.content), `festival banner: the name above it uses the Ol Chiki font at ${b.px} px`); }
  check(!realErrors(P.logs).length, 'no page errors ' + realErrors(P.logs).join(' | ')); await P.page.close(); }

{ // ---- a taller phone: the day name on the home screen, the album, and what the canvases draw
  const P = await open(390, 780, { ch: 5, done: 1, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1, fest: { day: 3, on: day(1), sc: {} } }), { ev, until, frames } = P;
  await until(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn) && window.__k && __k.album);
  { const b = await P.box('#dayOl'); check(shown(b, 12) && /^[\u1C50-\u1C7F ]+$/.test(b.text) && P.own(await P.fonts('#dayOl')), `home at 390x780: the festival day's name (${b && b.text}) from the font, whole, ${b && b.px} px`); }
  await P.page.tap('#albumBtn'); await until(() => document.querySelector('#album .alb-card small[lang=sat]')); await frames(5);
  { const r = await ev(() => [...document.querySelectorAll('#album .alb-card small[lang=sat]')].filter(e => e.textContent).map(e => { const b = e.getBoundingClientRect(), c = getComputedStyle(e); return { t: e.textContent, px: parseFloat(c.fontSize), cut: e.scrollWidth > e.clientWidth + 1, fam: c.fontFamily, w: b.width }; }));
    check(r.length >= 1 && r.every(x => /Ol Chiki/.test(x.fam) && !x.cut && x.w > 0 && x.px >= 11), `album: ${r.length} cards carry their Ol Chiki name, none cut (${r.map(x => x.t + ' ' + x.px + 'px').join(', ')})`);
    await ev(() => document.querySelector('#album .alb-card small[lang=sat]').id = 'olAlb'); check(P.own(await P.fonts('#olAlb')), 'album: drawn by the font'); await P.page.screenshot({ path: 'tests/out/ol-album-390.jpg', type: 'jpeg', quality: 80 }); }
  await ev(async () => { await __k.album.compose('day', 1); await __k.album.compose('fin', 0); });
  await ev(() => document.querySelector('#album .alb-x').click()); await frames(3);
  await ev(() => document.getElementById('quickBtn').click()); await until(() => __k.game.mode === 'play'); await ev(() => { __k.award(4); __k.gameOver(); }); await until(() => __k.game.mode === 'over'); // the score card is drawn for the results
  await ev(() => { navigator.canShare = () => true; navigator.share = () => Promise.resolve(); document.getElementById('shareScoreBtn').click(); });
  await until(() => window.__draws.some(d => d.t === 'ᱠᱷᱩᱱᱴᱟᱣ')).catch(() => {});
  const draws = await ev(() => window.__draws), words = [...new Set(draws.map(d => d.t))];
  check(words.includes('ᱥᱚᱦᱨᱟᱭ') && words.includes('ᱩᱢ ᱦᱤᱞᱚᱜ') && words.includes('ᱠᱷᱩᱱᱴᱟᱣ'), 'the album cards and the score card were drawn: ' + words.join(', '));
  check(draws.length > 0 && draws.every(d => d.ok && /Ol Chiki/.test(d.font)), `canvases: all ${draws.length} Ol Chiki words were drawn with their font loaded` + draws.filter(d => !d.ok).map(d => `\n     not loaded: ${d.t} in ${d.font}`).join(''));
  check(!realErrors(P.logs).length, 'no page errors ' + realErrors(P.logs).join(' | ')); await P.page.close(); }

{ // ---- the photo frame (its own canvas), sideways
  const P = await open(780, 390, { ch: 3, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 }, '/?debug&q=low'), { ev, until, frames } = P;
  await until(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn)); await ev(() => document.getElementById('startBtn').click()); await until(() => __k.game.mode === 'story' && __k.story.debug.S.lock <= 0);
  await ev(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; d.S.mode = 'walk'; }); await ev(() => document.getElementById('pauseBtn').click()); await frames(3);
  await ev(() => document.getElementById('photoBtn').click()); await until(() => document.getElementById('photoShot') && !document.getElementById('photoUi').hidden);
  { const b = await P.box('#photoUi .pf-band i'); check(!!b && b.w > 0 && b.text === 'ᱥᱚᱦᱨᱟᱭ' && /Ol Chiki/.test(b.fam) && P.own(await P.fonts('#photoUi .pf-band i')), `photo mode: the frame's Ol Chiki name on screen is drawn by the font (${b && b.px} px)`); }
  await ev(() => document.getElementById('photoShot').click()); await until(() => !document.getElementById('photoPrev').hidden);
  const draws = await ev(() => window.__draws); check(draws.some(d => d.t === 'ᱥᱚᱦᱨᱟᱭ') && draws.every(d => d.ok && /Ol Chiki/.test(d.font)), `photo: the picture's frame was drawn with the font loaded (${draws.length} word)`);
  await P.page.screenshot({ path: 'tests/out/ol-photo-780.jpg', type: 'jpeg', quality: 80 }); check(!realErrors(P.logs).length, 'no page errors ' + realErrors(P.logs).join(' | ')); await P.page.close(); }

{ // ---- offline: the service worker has saved the font; with the server gone the title is still Ol Chiki from the font
  const P = await open(390, 780, null), { ev, until } = P; await until(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn));
  await ev(() => navigator.serviceWorker.ready); await P.page.waitForFunction(async () => { const ks = await caches.keys(); if (!ks.length) return false; const c = await caches.open(ks[0]); return !!(await c.match('/fonts/noto-sans-ol-chiki-ol-chiki.woff2')) && !!(await c.match('/')); }, { timeout: 90000, polling: 500 });
  await down(); await P.page.reload({ waitUntil: 'domcontentloaded' }); await P.cdp.send('DOM.enable'); await P.cdp.send('CSS.enable');
  await until(() => document.querySelector('#startScreen .olchiki') && document.fonts.status === 'loaded'); const f = await P.fonts('#startScreen .olchiki');
  check(P.own(f), 'offline (server stopped): the title is still drawn by the saved Ol Chiki font ' + JSON.stringify(f)); await P.page.screenshot({ path: 'tests/out/ol-offline.jpg', type: 'jpeg', quality: 80 }); await P.page.close(); }
fs.rmSync(root, { recursive: true, force: true });
await finish(browser);
