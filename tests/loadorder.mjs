// What is asked for, and when, on a first load (12 Dec, design/numbers.md). Before: both music tracks were asked for when the
// page started and stood in the way of the models PLAY waits for; story.js was asked for last, after the villagers and four
// other files, so a tap on PLAY waited; and if story.js could not be loaded, PLAY said 'Opening the village…' for ever.
//   node tests/loadorder.mjs      (static server on 8791)
import puppeteer from 'puppeteer';
import { check, finish, realErrors, SW } from './check.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const logs = [], BASE = process.argv[2] || 'http://127.0.0.1:8791';

// fail: how many times /story.js is refused (0, 1, or 9 = always)
// failLate: how many times /routes.js is refused; hold: the three late files (routes, gatherings, house) wait until P.release(); save: a story save
async function phone({ fail = 0, q = '?q=low', failVillager = false, failLate = 0, hold = false, holdStory = false, save = null } = {}) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); page.setDefaultNavigationTimeout(90000);
  page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  await page.evaluateOnNewDocument(() => { window.__sent = []; window.__pend = 0; navigator.sendBeacon = (u, b) => { if (!/api\/ev/.test(u)) return true; window.__pend++; b.text().then(t => { window.__sent.push(...JSON.parse(t).k); window.__pend--; }); return true; }; });
  await page.evaluateOnNewDocument(save => { if (save) localStorage.setItem('khuntau-story', JSON.stringify(save)); // the moment the village is ready, on the page's own clock
    new MutationObserver(() => { const b = document.getElementById('startBtn'); if (b && b.dataset.village === 'ready' && !window.__vilAt) window.__vilAt = performance.now(); }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-village'] }); }, save);
  const req = [], t0 = Date.now(), held = []; let refused = 0, refusedLate = 0, holding = hold;
  // On a slow renderer the offline worker can claim the page between imports.
  // For the injected route failure only, observe both requests directly. The
  // normal first-load and offline tests still use the real worker.
  if (failLate) await page.setBypassServiceWorker(true);
  await page.setRequestInterception(true);
  page.on('request', r => { const u = new URL(r.url()); req.push({ p: u.pathname, query: u.search, t: Date.now() - t0 });
    if (failVillager && u.pathname === '/models/elder.json') return r.abort();
    if (u.pathname === '/story.js' && refused < fail) { refused++; return r.abort(); }
    if (u.pathname === '/routes.js' && refusedLate < failLate) { refusedLate++; return r.abort(); }
    if ((holdStory && u.pathname === '/story.js') || (holding && LATE.test(u.pathname))) return held.push(r); r.continue(); });
  const P = { page, req, release: () => { holding = holdStory = false; for (const r of held.splice(0)) r.continue(); }, close: () => ctx.close(), at: () => Date.now() - t0, asked: re => req.filter(r => re.test(r.p)) };
  P.sent = async () => { await page.evaluate(() => dispatchEvent(new Event('pagehide'))); /* a beacon's body is read asynchronously: wait for all of them (a fixed 250 ms read nothing on a slow CI runner, 15 Dec) */ await page.waitForFunction(() => !window.__pend, { timeout: 15000, polling: 50 }).catch(() => {}); return page.evaluate(() => window.__sent.slice()); };
  P.until = (f, ms = 90000) => page.waitForFunction(f, { timeout: ms, polling: 50 }).then(() => true, () => false);
  await page.goto(BASE + '/' + q, { waitUntil: 'domcontentloaded' }); return P;
}
const LATE = /^\/(routes|gatherings|house)\.js$/;
const playReady = () => !document.getElementById('startBtn').disabled, villageReady = () => document.getElementById('startBtn').dataset.village === 'ready';

{ // nobody touches the screen
  const P = await phone(); check(await P.until(playReady), 'PLAY becomes ready');
  // (on this machine the village is ready a moment after PLAY, so the clock cannot tell them apart: the order of the requests can.
  // The villager models and story.js are asked for when PLAY is ready; the music must come after them)
  const idx = re => P.req.findIndex(r => re.test(r.p)), firstMp3 = idx(/\.mp3$/);
  check(P.req.filter(r=>r.p==='/art/people.webp').length===1,
    'the renderer reuses the portrait requested by the page');
  check(firstMp3 < 0 || (firstMp3 > idx(/elder\.json$/) && firstMp3 > idx(/^\/story\.js$/) && idx(/elder\.json$/) > 0), 'no music or sound is asked for until PLAY is ready and the village files are on their way');
  check(await P.until(villageReady), 'the village becomes ready'); const tVil = P.at(); await sleep(400);
  const story = P.asked(/^\/story\.js$/)[0], late = P.asked(/^\/(talk|album|life)\.js$/)[0];
  check(!!story && !!late && story.t <= late.t, 'story.js is asked for before talk, album and life, not after them');
  check(P.asked(/^\/sw\.js$/).filter(r => r.t <= tVil).length === 0, 'the offline copy is not started while the village is still loading');
  check(P.asked(/khuntau\.mp3$/).length === 1 && P.asked(/intro\.mp3$/).length === 1, 'with the village ready both tracks are asked for, once each');
  // 18 Dec: the other villages, the festival games and the house's Decorate are not needed to stand in the village
  check(await P.until(() => ['routes', 'gatherings', 'house'].every(f => performance.getEntriesByType('resource').some(e => new URL(e.name).pathname === '/' + f + '.js')), 30000), 'routes.js, gatherings.js and house.js are asked for by themselves, nobody touching the screen');
  { const o = await P.page.evaluate(() => ({ vil: window.__vilAt, late: performance.getEntriesByType('resource').filter(e => /\/(routes|gatherings|house)\.js/.test(e.name)).map(e => e.startTime), early: performance.getEntriesByType('resource').filter(e => /\/(farm|rides|courtyard)\.js/.test(e.name)).map(e => e.startTime) }));
    check(o.late.length === 3 && o.late.every(t => t >= o.vil), 'and only once the village is ready (' + o.late.map(t => Math.round(t - o.vil)).join(', ') + ' ms after)');
    check(o.early.length === 3 && o.early.every(t => t < o.vil), 'the farm, the rides and the akhra game, which stand in the village, come with story.js as before');
    check(LATE.test('/routes.js') && P.asked(LATE).length === 3, 'each of the three once'); }
  check((await P.sent()).includes('open') && !(await P.sent()).includes('home.tap'), 'a visit nobody touched sends no home.tap');
  await P.close(); }

{ // a tap before anything is ready brings the music; PLAY tapped early waits, is counted, and opens the village by itself
  // Keep the import pending through the actual click, even on fast runners.
  const P = await phone({ holdStory: true, save: { ch: 1, w: 1, kh: 1 } }); // someone who has been in the village: a new player's PLAY opens the ring (newstart.mjs)
  check(await P.until(playReady), 'PLAY is enabled while story.js is held');
  await P.page.tap('#startBtn');
  P.release();
  await sleep(300);
  check(P.asked(/intro\.mp3$/).length === 1, 'the first touch asks for the music');
  check(await P.until(() => document.documentElement.classList.contains('story-on') || document.getElementById('startScreen').hidden, 120000), 'PLAY tapped before the village was ready: the village opens without a second tap');
  const s = await P.sent(); check(s.includes('tap.play') && s.includes('home.tap') && s.includes('village') && s.includes('play.wait'), 'the tap, the wait and the village are counted (' + s.filter(k => /tap|wait|village/.test(k)).join(' ') + ')');
  await P.close(); }

{ // a tap on something else on the home screen
  const P = await phone(); await P.until(villageReady); await P.page.tap('#moreBtn'); await sleep(300); const s = await P.sent();
  check(s.includes('home.tap') && s.includes('home.other') && !s.includes('tap.play'), 'a tap on More is home.other, not PLAY (' + s.filter(k => /tap|home/.test(k)).join(' ') + ')'); await P.close(); }

{ // story.js fails once: asked again, the village comes
  const P = await phone({ fail: 1 }); check(await P.until(villageReady, 120000), 'story.js refused once: asked again, and the village is ready');
  check(P.asked(/^\/story\.js$/).length === 2, 'asked for twice'); check(!(await P.sent()).includes('fail.story'), 'not counted as a failure'); await P.close(); }

{ // story.js cannot be had at all: PLAY tapped while waiting does not hang, it starts a round at the khunt
  const P = await phone({ fail: 9, q: '?debug&q=low' }); await P.until(playReady); await P.page.tap('#startBtn');
  check(await P.until(() => window.__k && __k.game.mode === 'play', 120000), 'the village cannot be loaded: the waiting PLAY starts a round at the khunt');
  const s = await P.sent(); check(s.includes('fail.story') && s.includes('play.quick'), 'counted as fail.story (' + s.filter(k => /fail|play/.test(k)).join(' ') + ')');
  await P.close();
  const Q = await phone({ fail: 9, q: '?debug&q=low' }); await Q.until(() => !document.getElementById('quickBtn').disabled, 120000); await sleep(300); await Q.page.tap('#startBtn');
  check(await Q.until(() => window.__k && __k.game.mode === 'play', 60000), 'and a PLAY tapped after the failure starts one too'); await Q.close(); }

{ // Even if the worker model is missing, the two core models can still play.
  const P=await phone({failVillager:true,q:'?debug&q=low'});
  check(await P.until(playReady),'the core models still load without the worker');
  await P.page.tap('#startBtn');
  check(await P.until(()=>window.__k?.game.mode==='play' &&
    !document.getElementById('stage').classList.contains('starting')),'missing villager falls back to a visible round');
  check((await P.sent()).includes('fail.story'),'missing village assets are counted separately');
  await P.close();
}

const old = { ch: 3, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 }, inVillage = () => document.documentElement.classList.contains('story-on') && window.__k && __k.game.mode === 'story' && __k.story.debug.S.lock <= 0;
{ // the three late files are slow: PLAY opens the village without them, the pause menu simply has no travel yet, and it comes by itself
  const P = await phone({ hold: true, q: '?debug&q=low', save: old }); check(await P.until(villageReady), 'the late files held back: the village is ready without them');
  await P.page.tap('#startBtn'); check(await P.until(inVillage, 60000), 'and PLAY opens it');
  await P.page.evaluate(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; });
  check(await P.page.evaluate(() => { const W = __k.story.debug.W; return __k.story.area() === 1 && !W.routes.away && !W.games.active && W.routes.canTravel() === false; }), 'you stand in the home village; the stand-ins answer');
  await P.page.evaluate(() => { const p = __k.game.p.pos; window.__from = [p.x, p.z]; }); await P.page.keyboard.down('KeyW');
  check(await P.until(() => Math.hypot(__k.game.p.pos.x - window.__from[0], __k.game.p.pos.z - window.__from[1]) > 0.5, 20000), 'and you can walk'); await P.page.keyboard.up('KeyW');
  await P.page.tap('#pauseBtn'); await P.until(() => __k.game.menuOpen);
  check(await P.page.evaluate(() => { const W = __k.story.debug.W; return W.routes.stub && W.games.stub && W.house.stub && __k.game.menuOpen; }), 'the pause menu opens on the stand-ins (no travel yet)');
  await P.page.tap('#dirBtn');
  P.release(); check(await P.until(() => { const W = __k.story.debug.W; return !W.routes.stub && !W.games.stub && !W.house.stub; }, 30000), 'the files arrive: the real villages, festival games and Decorate take the stand-ins\' place, the menu open');
  check(await P.until(() => document.getElementById('dirNote').hidden &&
      document.getElementById('travel3').getBoundingClientRect().height > 0 &&
      document.getElementById('play-baha')?.getBoundingClientRect().height > 0, 15000), 'the open directory updates with travel and festival buttons');
  await P.page.tap('#dirBack');
  await P.page.evaluate(() => { document.getElementById('resumeBtn').click(); }); await P.until(() => !__k.game.menuOpen && __k.story.debug.W.routes.canTravel(), 20000);
  await P.page.evaluate(() => __k.story.debug.W.routes.travel(3)); check(await P.until(() => __k.story.area() === 3, 30000), 'and the River village can be travelled to');
  await P.close(); }

{ // routes.js is refused once: asked for again when somebody needs it, and travel works
  const P = await phone({ failLate: 1, q: '?debug&q=low', save: old }); await P.until(villageReady); await P.page.tap('#startBtn'); await P.until(inVillage, 60000);
  check(await P.until(() => !__k.story.debug.W.routes.stub && !__k.story.debug.W.house.stub && !__k.story.debug.W.games.stub, 60000), 'routes.js refused once: asked for again, the villages, festivals and Decorate are there');
  const attempts = P.asked(/^\/routes\.js$/);
  check(attempts.length === 2 && attempts[0].query === '' && attempts[1].query === '?again',
    'one routes.js request followed by one retry (' + attempts.map(r => r.p + r.query).join(', ') + ')');
  await P.page.evaluate(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; });
  await P.until(() => __k.story.debug.W.routes.canTravel()); await P.page.evaluate(() => __k.story.debug.W.routes.travel(4));
  check(await P.until(() => __k.story.area() === 4, 30000), 'the Hill village opens');
  await P.close(); }

const errs = realErrors(logs).filter(l => !/story\.js|dynamically imported module|Failed to fetch/i.test(l));
check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
await finish(browser);
