// Offline play and updates through the real service worker.
// Serves a temp copy of public/ on 8792, lets the service worker install, then really stops the server
// (puppeteer's offline switch doesn't reach service workers) and checks the game still boots, story mode
// starts and the cow (loaded only when picked) still loads. Then it "deploys" a new story.js and checks a
// returning player gets it on the next load, not the stale cached copy. Run: node tests/offline.mjs
import puppeteer from 'puppeteer';
import http from 'http'; import fs from 'fs'; import os from 'os'; import path from 'path';
import { check, finish, realErrors, SW } from './check.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'khuntau-off-')); fs.cpSync('public', root, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.mp3': 'audio/mpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/json', '.jpg': 'image/jpeg' };
let server;
const up = () => new Promise(res => { server = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/index.html') { r.writeHead(307, { location: '/' }); return r.end(); } /* as the real host does: a saved redirect cannot be given to a page navigation */ if (u === '/') u = '/index.html'; const f = path.join(root, u);
  if (u.startsWith('/api') || !f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end('no'); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r); }).listen(8792, '127.0.0.1', res); });
const down = () => new Promise(res => { server.closeAllConnections(); server.close(res); });
await up();
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const page = await browser.newPage(), logs = []; page.on('pageerror', e => logs.push(e.message));
await page.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
const URL = 'http://127.0.0.1:8792/?debug&q=low';
const boot = () => page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), { timeout: 90000 }).then(() => true, () => false);
await page.goto(URL, { waitUntil: 'domcontentloaded' }); await boot();
// first visit: wait until the service worker has saved everything and controls the page
await page.evaluate(() => navigator.serviceWorker.ready);
await page.waitForFunction(async () => { const ks = await caches.keys(); if (!ks.length) return false; const c = await caches.open(ks[0]); return (await c.keys()).length >= 36; }, { timeout: 60000, polling: 500 });
await page.reload({ waitUntil: 'domcontentloaded' }); await boot();
check(await page.evaluate(() => !!navigator.serviceWorker.controller), 'service worker controls the game after the first visit');
{ const cdp = await page.createCDPSession(), m = await cdp.send('Page.getAppManifest'); const j = JSON.parse(m.data || '{}');
  check(!m.errors.length, 'web manifest parses with no errors' + (m.errors.length ? ': ' + JSON.stringify(m.errors) : ''));
  check(j.id && j.icons.some(i => i.purpose === 'maskable' && i.sizes === '512x512') && j.icons.some(i => i.sizes === '192x192'), 'manifest is app-store ready: id, 192 and 512 icons, maskable icon');
  const inst = await cdp.send('Page.getInstallabilityErrors').catch(() => ({ installabilityErrors: [] }));
  check(!inst.installabilityErrors.length, 'Chrome sees the game as installable' + (inst.installabilityErrors.length ? ': ' + inst.installabilityErrors.map(e => e.errorId).join(', ') : '')); }
check(await page.evaluate(async () => { const c = await caches.open((await caches.keys())[0]); return !!(await c.match('/models/cow.json')) && !!(await c.match('/story.js')) && !!(await c.match('/after-rain.js')) && !!(await c.match('/season-cycle.js')) && !!(await c.match('/almanac.js')) && !!(await c.match('/together.js')) && !!(await c.match('/saved-village.js')) && !!(await c.match('/measurements.js')) && !!(await c.match('/courtyard.js')) && !!(await c.match('/supper.js')) && !!(await c.match('/house.js')) && !!(await c.match('/visits.js')) && !!(await c.match('/rooms.js')) && !!(await c.match('/routes.js')) && !!(await c.match('/gatherings.js')) && !!(await c.match('/errands.js')) && !!(await c.match('/friendships.js')) && !!(await c.match('/family.js')) && !!(await c.match('/events.js')) && !!(await c.match('/event-art.js')) && !!(await c.match('/growth.js')) && !!(await c.match('/economy.js')) && !!(await c.match('/routines.js')); }), 'cow, story, courtyard, house, room visits, villages, festivals, errands and routines saved for offline');

// really offline
await down();
await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
check(await boot(), 'offline: game boots from the phone');
await page.evaluate(() => document.getElementById('gamesBtn').click()); // fetched on this first tap, from the saved copy
await page.waitForSelector('#sport-cup', { visible: true, timeout: 30000 });
await page.evaluate(() => document.getElementById('sport-cup').click());
await page.waitForSelector('#sportField', { visible: true });
check(await page.evaluate(() => document.getElementById('sportTitle').textContent.includes('Football')), 'offline: the Village Cup kicks off');
await page.evaluate(() => document.getElementById('sportExit').click());
await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => window.__k?.game.mode === 'story' && !!window.__k.story?.debug.W.rides, { timeout: 60000 });
check(await page.evaluate(() => __k.game.mode === 'story' && !!__k.story), 'offline: story mode starts (story.js from the saved copy)');
check(await page.waitForFunction(() => { const W = __k.story.debug.W; return !W.routes.stub && !W.games.stub && !W.house.stub && !!W.visits; }, { timeout: 30000 }).then(() => true, () => false), 'offline: the other villages, the festival games, interiors and Decorate (fetched after the village since 18 Dec) come from the saved copy');
check(await page.evaluate(async () => (await __k.setAnimal('redcow')).id === 'redcow'), 'offline: picking the cow loads its model (setAnimal keeps the old animal if the load fails)');
await page.screenshot({ path: 'tests/out/offline-story.jpg', type: 'jpeg', quality: 70 });

check(await page.evaluate(async () => (await import('/ride-physics.js')).preparePhysics()), 'offline: a first ride can start the cached Rapier engine with the server down');

// a deploy: new story.js on the server, same service worker. Next load must run the new code.
fs.appendFileSync(path.join(root, 'story.js'), '\nwindow.__deployStamp = 2;\n');
await up();
await page.goto(URL, { waitUntil: 'domcontentloaded' }); await boot();
await page.evaluate(() => document.getElementById('startBtn').click()); await sleep(2500);
check(await page.evaluate(() => window.__deployStamp === 2), 'after a deploy, a returning phone runs the new story.js on its next load');
{ const e = realErrors(logs); check(!e.length, 'no page errors' + (e.length ? ': ' + e.slice(0, 4).join(' | ') : '')); }
await down(); fs.rmSync(root, { recursive: true, force: true });
await finish(browser);
