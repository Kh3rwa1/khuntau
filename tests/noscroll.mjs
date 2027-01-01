// Dulor, 24 Dec: 'still menu showing scroll effect ... this is 3rd class level thing'. A game's menu is a screen, not a web page:
// on a phone held sideways (the app is always sideways) no menu may be taller or wider than the screen. Also run without touch and
// with 'pointer: fine', because web views that did not report a coarse pointer were what brought the old scrolling home page up.
import puppeteer from 'puppeteer';
import fs from 'fs'; fs.mkdirSync('tests/out', { recursive: true });
import { check, finish, realErrors, SW } from './check.mjs';
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio'] }), logs = [], ONLY = process.env.ONLY;
const over = () => [...document.querySelectorAll('*')].filter(e => e.checkVisibility({ visibilityProperty: true }) && /auto|scroll/.test(getComputedStyle(e).overflowY + getComputedStyle(e).overflowX) && (e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2)).map(e => `${e.id || e.className || e.tagName} ${e.scrollWidth}x${e.scrollHeight} in ${e.clientWidth}x${e.clientHeight}`);
async function run(name, w, h, { touch = true, hi = false, village = true } = {}) {
  if (ONLY && !name.includes(ONLY)) return; const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); page.on('pageerror', e => logs.push(name + ' ' + e.message));
  await page.setViewport({ width: w, height: h, isMobile: touch, hasTouch: touch, isLandscape: true });
  await page.evaluateOnNewDocument((hi) => { const S = (k, v) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); if (localStorage.getItem('khuntau-story')) return;
    S('khuntau-story', { ch: 3, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1, alpana: 1, seen: { nest: 1, cat: 1 } }); S('khuntau-best', '14'); S('khuntau-seen-tips', '1'); S('khuntau-name', 'Mina');
    S('khuntau-meta', { pid: 'noscrolltester01', xp: 460, farm: { coins: 90, stock: [4, 2, 1], seeds: [0, 2, 1], plots: [null, { kind: 1, end: 1, wet: false }, null, null], tools: 1 } }); if (hi) S('khuntau-lang', 'hi'); }, hi);
  const ev = (f, ...a) => page.evaluate(f, ...a), until = (f, ...a) => page.waitForFunction(f, { timeout: 90000, polling: 100 }, ...a), frames = (n = 4) => ev(n => new Promise(r => { const f = () => n-- ? requestAnimationFrame(f) : r(); f(); }), n);
  const bad = [], look = async (what) => { await frames(); const o = await ev(over); if (o.length) { bad.push(what + ': ' + o.join(', ')); await page.screenshot({ path: `tests/out/noscroll-${name}-${what.replace(/\W+/g, '-')}.jpg`, type: 'jpeg', quality: 70 }); } }, click = s => ev(s => document.querySelector(s).click(), s); let seen = 0;
  const at = async (what) => { seen++; await look(what); }, tabs = async (what, sel) => { const n = await ev(s => document.querySelectorAll(s).length, sel); for (let i = 0; i < n; i++) { await ev((s, i) => document.querySelectorAll(s)[i].click(), sel, i); await at(what + ' ' + (i + 1)); } return n; };
  await page.goto('http://127.0.0.1:8791/?debug&fest&q=low&test', { waitUntil: 'domcontentloaded' }); await until(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn) && window.__k && __k.album && __k.today && __k.daybull);
  await at('home'); await page.screenshot({ path: `tests/out/noscroll-${name}-home.jpg`, type: 'jpeg', quality: 80 });
  await click('#moreBtn'); await at('More'); await click('#moreX'); await click('#friendsBtn'); await at('friends'); await click('#onlineX');
  await click('#todayTile'); await tabs('today', '#tdSheet .ptabs button'); await click('.td-x');
  await ev(() => __k.daybull.open('home')); await at("today's bull"); await ev(() => __k.daybull.close());
  await click('#albumBtn'); check(await tabs('album', '#album .ptabs button') === 3, name + ': the album has three pages'); await click('.alb-x');
  for (const id of ['keepScreen', 'villageScreen', 'boardScreen', 'lobbyScreen']) { await ev(id => { document.getElementById('startScreen').hidden = true; if (id === 'lobbyScreen') { for (const b of ['voiceBtn', 'openBtn', 'hostStartBtn']) document.getElementById(b).hidden = false; document.getElementById('plist').innerHTML = '<li>Sundarmani</li>'.repeat(6); }
      if (id === 'boardScreen') document.getElementById('boardList').innerHTML = '<li><span>1</span><span>Sundarmani</span><b>30</b></li>'.repeat(20); document.getElementById(id).hidden = false; }, id); await at(id); await ev(id => { document.getElementById(id).hidden = true; document.getElementById('startScreen').hidden = false; }, id); }
  await ev(() => document.getElementById('lookBtn').click()); await until(() => document.querySelector('#wardrobe .wd-panel')); await at('wardrobe'); await ev(() => __appBack());
  if (village) { await click('#startBtn'); await until(() => __k.game.mode === 'story' && __k.story.debug.S.lock <= 0); await until(() => { document.getElementById('dayCard')?.click(); const d = __k.story.debug; if (d.S.dlg) { d.S.dlg = null; document.getElementById('dlg').hidden = true; } return !document.getElementById('dayCard')?.checkVisibility() && d.W.farm; });
    const calm = () => ev(() => { const d = __k.story.debug; if (d.S.dlg) { d.S.dlg = null; document.getElementById('dlg').hidden = true; } });
    await calm(); await click('#pauseBtn'); await at('pause'); await click('#howBtn'); await at('how to play'); await click('#howBtn');
    await click('#dirBtn'); if (await ev(() => !document.getElementById('dirMore').hidden)) await click('#dirAll'); await at('things to do');
    await click('#neighbourBook'); await tabs('neighbours', '#friendBook nav button'); await ev(() => document.getElementById('friendBook').close());
    for (const id of ['interiorGuide', 'villageEvents', 'seasonOpen']) { await click('#' + id); await at(id); await ev(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); }
    await ev(() => { __k.game.menuOpen && document.getElementById('resumeBtn').click(); });
    for (const [i, label, sel] of [[0, 'FARM', '#farmPanel'], [1, 'TRADE', '#farmPanel'], [null, 'HENS', '#stockPanel']]) {
      await until((i, label) => { const d = __k.story.debug, W = d.W, p = i === null ? W.stock.site : W.farm.sites[i]; document.getElementById('dayCard')?.click(); if (d.S.dlg) { d.S.dlg = null; document.getElementById('dlg').hidden = true; } __k.game.p.pos.set(p.x, 0, p.z); return [label, label === 'HENS' ? 'COLLECT' : label].includes(d.S.near?.label) && d.S.mode === 'walk' && d.S.lock <= 0; }, i, label);
      await ev(() => { const n = __k.story.debug.S.near; n.go(); }); if (await ev(s => !document.querySelector(s)?.open, sel)) { await until(() => { const n = __k.story.debug.S.near; return n?.label === 'HENS' && __k.story.debug.S.lock <= 0; }); await ev(() => __k.story.debug.S.near.go()); }
      await until(s => document.querySelector(s).open, sel); if (!await tabs(label, sel + ' .ptabs button:not(#marketEvent)')) await at(label); await ev(() => __appBack()); await ev(() => document.querySelectorAll('dialog[open] :is(#farmClose,#stockX)').forEach(b => b.click())); await frames(); } }
  check(!bad.length, `${name} (${w}x${h}${touch ? '' : ', no touch'}): ${seen} menus and pages, none scrolls` + (bad.length ? '\n   ' + bad.join('\n   ') : '')); await ctx.close();
}
await Promise.all([run('a34', 832, 384), run('hindi', 832, 384, { hi: true }), run('small', 780, 360)]);
await Promise.all([run('webview', 832, 384, { touch: false, village: false }), run('tiny', 640, 360, { village: false }), run('laptop', 1280, 720, { touch: false, village: false })]);
check(!realErrors(logs).length, 'no page errors (' + realErrors(logs).join(' | ') + ')'); await finish(browser);
