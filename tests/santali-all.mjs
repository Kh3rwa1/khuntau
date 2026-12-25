// The whole game takes Santali the day a speaker fills the sheet, without writing any Santali here: a temp copy of the
// game gets EVERY row of design/santali-strings.csv filled with a marker that has no Latin letters (⟦row⟧) through
// tools/santali-import.mjs. Then, in Santali, the screens of the old game and of the December and Wave 1-2 modules are
// opened (home, More, pause card, How to play, Things to do, album, wardrobe, farm, hens, the ring and its results) and
// every visible line is read: a Latin word that is not a name on the allow-list means that line does not go through
// the translator, so a speaker's work would never reach it. Also: the home language row offers Santali once there is
// Santali, and Santali text is drawn in the Ol Chiki font family. The real game ships no Santali.
//   node tests/santali-all.mjs        (serves its own copy on 8796)
import puppeteer from 'puppeteer';
import http from 'http'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process';
import { check, finish, realErrors, SW } from './check.mjs'; import { parseCsv } from '../tools/strings-audit.mjs';
fs.mkdirSync('tests/out', { recursive: true });
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'khuntau-sat-all-')); fs.cpSync('public', root, { recursive: true });
const cell = s => /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
const rows = parseCsv(fs.readFileSync('design/santali-strings.csv', 'utf8').replace(/\r/g, ''));
// numbers and names in a line stay where the game puts them: the marker keeps the line's # and {a} slots
const mark = (en, i) => '⟦' + i + '⟧' + ((en.match(/#|\{\w\}|\$\{[^}]+\}/g) || []).map(x => ' ' + x).join(''));
fs.writeFileSync(path.join(root, 'sheet.csv'), rows.map((r, i) => i === 0 || r.length < 2 ? r.map(cell).join(',') : [r[0], r[1], r[2], mark(r[1], i)].map(cell).join(',')).join('\n') + '\n');
console.log(execFileSync('node', ['tools/santali-import.mjs', path.join(root, 'sheet.csv'), path.join(root, 'story.js')]).toString().trim());
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.mp3': 'audio/mpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const server = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html'; const f = path.join(root, u);
  if (u.startsWith('/api') || !f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(8796, '127.0.0.1');
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio'] });
// names, key names and units; plus words that are players' or places' own names in the game
const ALLOW = ['Sohrai', 'Khuntau', 'Johar', 'XP', 'OK', 'WASD', 'Space', 'Esc', 'Enter', 'Shift', 'English', 'WhatsApp', 'Tumdah', 'Dulor', 'Google', 'Play', 'fps', 'km', 'kg', 'Santali',
  'Um', 'Hilok', 'Dakay', 'Din', 'Jale', 'Hako', 'Katkom']; // the five days' names stay in Latin letters beside their Ol Chiki (a question for Dulor in design/santali-review.md)
function scanner(allow) {
  localStorage.setItem('khuntau-lang', 'sat'); const ok = new Set(allow.map(s => s.toLowerCase())); window.__latin = new Map(); window.__station = 'boot';
  const where = e => { for (let p = e; p && p !== document.body; p = p.parentElement) if (p.id) return '#' + p.id; return e.tagName.toLowerCase(); };
  const bad = s => (s.match(/[A-Za-z][A-Za-z']+/g) || []).filter(w => !ok.has(w.toLowerCase().replace(/'s$/, '')));
  const seen = e => { if (e.closest('[data-names], #langRow, #boardList, #plist, .nametag, #talk')) return false; if (e.checkVisibility && !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  window.__scan = () => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) { if (!/[A-Za-z]{2}/.test(n.nodeValue)) continue; const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|NOSCRIPT|OPTION)$/.test(p.tagName) || !seen(p)) continue; const s = n.nodeValue.replace(/\s+/g, ' ').trim(); if (!bad(s).length) continue; const k = where(p) + ': ' + s.slice(0, 100); if (!window.__latin.has(k)) window.__latin.set(k, window.__station); } };
}
const SAVE = { ch: 3, w: 1, kh: 1, dl: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 }, META = { farm: { coins: 400, stock: [3, 2, 1] } };
async function open(url = '/?debug&q=low') { const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), logs = []; page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' });
  if (process.env.SLOW) await page.evaluateOnNewDocument((ms) => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => raf(t => { const e = performance.now() + ms; while (performance.now() < e); cb(t); }); }, +process.env.SLOW); // SLOW=90: a runner drawing about 9 frames a second
  await page.evaluateOnNewDocument(scanner, ALLOW);
  await page.evaluateOnNewDocument((save, meta) => { if (localStorage.getItem('khuntau-seen-tips')) return; localStorage.setItem('khuntau-seen-tips', '1'); localStorage.setItem('khuntau-story', JSON.stringify(save)); localStorage.setItem('khuntau-best', '14'); localStorage.setItem('khuntau-meta', JSON.stringify(meta)); }, SAVE, META);
  await page.goto('http://127.0.0.1:8796' + url, { waitUntil: 'domcontentloaded' });
  const ev = (f, ...a) => page.evaluate(f, ...a), until = (f, ...a) => page.waitForFunction(f, { timeout: 60000 }, ...a);
  const frames = n => ev(n => new Promise(r => { (function f() { n-- > 0 ? requestAnimationFrame(f) : r(); })(); }), n);
  await until(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn) && document.documentElement.dataset.words === 'sat');
  await ev(() => { window.__latin.clear(); }); // the seconds before words.js is in are the same as in Hindi (hindi-all.mjs reports them)
  const at = async name => { await frames(3); await ev(name => { window.__scan(); window.__station = name; }, name); };
  const tap = async sel => { await page.waitForSelector(sel, { visible: true, timeout: 20000 }); await page.tap(sel); };
  const village = async () => { await ev(() => document.getElementById('startBtn').click()); await until(() => __k.game.mode === 'story' && __k.story.debug.S.lock <= 0); await frames(5); await ev(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; d.S.mode = 'walk'; }); };
  return { page, ctx, ev, until, frames, at, tap, village, logs }; }
const results = []; let errs = [];
const done = async (P, name) => { await P.at('end'); const l = await P.ev(() => [...window.__latin]); results.push([name, l]); errs = errs.concat(realErrors(P.logs)); await P.ctx.close(); };

{ const P = await open(); await P.at('home');
  const row = await P.ev(() => [...document.querySelectorAll('#langRow button')].map(b => [b.dataset.l, b.classList.contains('on'), getComputedStyle(b).fontFamily]));
  check(row.some(([l, on, f]) => l === 'sat' && on && /Ol Chiki/.test(f)), 'home: the language row offers Santali once there is Santali, chosen, in the Ol Chiki font ' + JSON.stringify(row));
  check(await P.ev(() => /Ol Chiki/.test(getComputedStyle(document.getElementById('creditsBtn')).fontFamily)), 'home: in Santali the page font falls back to Ol Chiki after Baloo 2');
  await P.frames(20); await P.page.screenshot({ path: 'tests/out/sat-home.jpg', type: 'jpeg', quality: 70 });
  await P.tap('#moreBtn'); await P.at('More'); await P.frames(10); await P.tap('#moreX'); await P.ev(() => document.documentElement.classList.remove('hs-new')); await P.frames(5); // the tiles come once somebody has played
  await P.tap('#albumBtn'); await P.until(() => document.querySelector('#album .alb-card')); await P.at('album'); await P.frames(10); await P.page.screenshot({ path: 'tests/out/sat-album.jpg', type: 'jpeg', quality: 70 });
  await P.ev(() => document.querySelector('#album .alb-card').click()); await P.frames(6); await P.at('album card'); await P.ev(() => { const b = document.querySelector('#albView .linkbtn'); if (b) b.click(); const x = document.querySelector('#album .alb-x'); if (x) x.click(); }); await P.frames(4);
  await P.tap('#lookBtn'); await P.until(() => __k.wardrobe && __k.wardrobe.isOpen()); await P.at('wardrobe'); await P.frames(10); await P.page.screenshot({ path: 'tests/out/sat-wardrobe.jpg', type: 'jpeg', quality: 70 });
  await done(P, 'home, album, wardrobe'); }
{ const P = await open(); await P.village(); await P.frames(30); await P.at('village'); await P.tap('#pauseBtn'); await P.at('pause card'); await P.frames(8); await P.page.screenshot({ path: 'tests/out/sat-pause.jpg', type: 'jpeg', quality: 70 });
  await P.tap('#howBtn'); await P.at('how to play'); await P.frames(5); await P.tap('#dirBtn'); await P.until(() => !document.getElementById('dirBox').hidden); await P.at('things to do'); await P.frames(5); await P.page.screenshot({ path: 'tests/out/sat-dir.jpg', type: 'jpeg', quality: 70 });
  await P.ev(() => document.getElementById('dirBack').click()); await P.ev(() => document.getElementById('resumeBtn').click()); await P.frames(5);
  await P.until(() => __k.story.debug.W.stock && !__k.story.debug.W.stock.stub && __k.story.debug.W.farm);
  await P.ev(() => { const d = __k.story.debug; __k.game.p.pos.copy(d.W.stock.site); d.snapCam(); }); await P.frames(25); await P.at('hens'); await P.tap('#actBtn'); await P.frames(20); await P.page.screenshot({ path: 'tests/out/sat-hens.jpg', type: 'jpeg', quality: 70 }); await P.ev(() => __k.story.debug.W.stock.close()); await P.frames(4);
  await P.ev(() => { const d = __k.story.debug; __k.game.p.pos.copy(d.W.farm.sites[0]); d.snapCam(); }); await P.frames(25); await P.at('farm'); await P.tap('#actBtn'); await P.frames(20); await P.page.screenshot({ path: 'tests/out/sat-farm.jpg', type: 'jpeg', quality: 70 }); await P.ev(() => __k.story.debug.W.farm.close()); await P.frames(4);
  await done(P, 'village, pause card, things to do, hens, farm'); }
{ const P = await open('/?debug&coach&q=low'); await P.ev(() => document.getElementById('quickBtn').click()); await P.until(() => __k.game.mode === 'play'); await P.at('ring'); await P.frames(90); await P.page.screenshot({ path: 'tests/out/sat-ring.jpg', type: 'jpeg', quality: 70 });
  await P.ev(() => __k.gameOver()); await P.until(() => __k.game.mode === 'over'); await P.at('game over'); await P.frames(90); await P.page.screenshot({ path: 'tests/out/sat-over.jpg', type: 'jpeg', quality: 70 });
  await done(P, 'ring and results'); }
for (const [name, l] of results) check(!l.length, `Santali: ${name}: every line goes through the translator` + l.map(([k, st]) => `\n     [${st}] ${k}`).join(''));
check(!errs.length, 'no page errors' + (errs.length ? ': ' + [...new Set(errs)].join(' | ') : ''));
server.close(); fs.rmSync(root, { recursive: true, force: true });
await finish(browser);
