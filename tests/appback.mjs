// The Android app's back button (window.__appBack; false = nothing to close, the app goes to the background) on the cards
// a player opens from the home screen and on the results (QA, 19 Dec): on the board, Keep my progress, the village picker,
// today's list and the results, back used to put the app away with the card still open. Today's list opened over the pause
// menu closes first. Inside the Android app there is no navigator.share (SohraiApp stands in for it).
//   node tests/appback.mjs      (static server on 8791)
import puppeteer from 'puppeteer';
import fs from 'fs'; fs.mkdirSync('tests/out', { recursive: true });
import { check, finish, realErrors, SW } from './check.mjs';
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const logs = [], BASE = process.argv[2] || 'http://127.0.0.1:8791', sleep = ms => new Promise(r => setTimeout(r, ms));
const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); page.setDefaultNavigationTimeout(120000); page.on('pageerror', e => logs.push(e.message));
await page.emulate({ viewport: { width: 780, height: 390, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
if (+process.env.SLOW) await page.evaluateOnNewDocument((ms) => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(t => { const e = performance.now() + ms; while (performance.now() < e); f(t); }); }, +process.env.SLOW); // SLOW=90: about 9 frames a second, like a busy CI runner
await page.evaluateOnNewDocument(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('khuntau-story', JSON.stringify({ ch: 1, w: 1, kh: 1, painted: [0, 0, 0] })); localStorage.setItem('khuntau-coach', '1'); localStorage.setItem('khuntau-best', '5'); localStorage.setItem('khuntau-seen-tips', '1'); }
  try { delete Navigator.prototype.share; delete Navigator.prototype.canShare; } catch (e) {} window.SohraiApp = { share() {}, ready() {}, info: () => '' }; });
await page.goto(BASE + '/?debug&q=low', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn) && window.__k && __k.today, { timeout: 120000 });
const ev = (f, ...a) => page.evaluate(f, ...a), until = (f, ms = 30000) => page.waitForFunction(f, { timeout: ms, polling: 80 }).then(() => true, () => false);
const open = () => ev(() => [...document.querySelectorAll('.overlay, #tdSheet')].filter(e => !e.hidden).map(e => e.id).sort().join(','));
const back = async () => { const r = await ev(() => window.__appBack()); await sleep(300); return r; };
check(await back() === false && await open() === 'startScreen', 'on the home screen with nothing open, back lets the app go');
for (const [btn, card] of [['boardBtn', 'boardScreen'], ['keepBtn', 'keepScreen'], ['villageBtn', 'villageScreen']]) {
  await ev(b => document.getElementById(b).click(), btn); await sleep(400);
  const was = await open(), r = await back();
  check(was === card && r === true && await open() === 'startScreen', `${card}: back closes it and shows the home screen (was ${was}, back -> ${r}, now ${await open()})`);
}
await ev(() => document.getElementById('todayTile').click()); await sleep(400);
{ const was = await open(), r = await back(); check(/tdSheet/.test(was) && r === true && await open() === 'startScreen', `today's list: back closes it (was ${was}, now ${await open()})`); }
await ev(() => document.getElementById('quickBtn').click()); await until(() => __k.game.mode === 'play'); await sleep(800);
await ev(() => { __k.game.score = 1; __k.gameOver(); }); await until(() => !document.getElementById('overScreen').hidden);
{ const r = await back(); check(r === true && await until(() => __k.game.mode === 'menu' && !document.getElementById('startScreen').hidden, 8000), 'the results of a quick round: back goes to the home screen, as the Menu button does'); }
await ev(() => document.getElementById('startBtn').click()); await until(() => __k.game.mode === 'story' && __k.story.debug.S.lock <= 0, 60000); await sleep(1000);
await ev(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; d.S.mode = 'walk'; });
check(await back() === true && await open() === 'pauseScreen', 'in the village back pauses');
await ev(() => document.getElementById('dirBtn').click()); await sleep(300); await ev(() => document.getElementById('dirToday').click()); await sleep(400);
check(/tdSheet/.test(await open()) && await back() === true && await open() === 'pauseScreen', 'today\'s list opened over the pause menu: back closes the list and leaves the pause menu');
check(await back() === true && await open() === 'pauseScreen' && await ev(() => document.getElementById('dirBox').hidden), 'back again leaves "Things to do" for the pause menu');
check(await back() === true && await open() === '' && await ev(() => __k.game.mode === 'story'), 'and back once more resumes the village');
check(!realErrors(logs).length, 'no page errors (' + realErrors(logs).join(' | ') + ')');
await finish(browser);
