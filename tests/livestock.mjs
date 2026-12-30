// The hens, the eggs, the orders and the long buys (livestock.js), played on a phone with real taps.
import puppeteer from 'puppeteer';
import fs from 'fs'; import { check, finish, SW } from './check.mjs';
import { TUNE } from '../public/livestock.js';
import { tools, costs } from '../public/farm.js';
const TAB = id => { const p = document.getElementById(id)?.closest('#farmPanel .page[hidden]'); if (p) document.querySelectorAll('#farmPanel .ptabs button')[[...p.parentElement.querySelectorAll('.page')].indexOf(p)].click(); }; // the farm and the market show one page at a time: open the one this button is on
fs.mkdirSync('tests/out', { recursive: true });
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const logs = [], MIN = 60000;
async function phone(meta, { w = 390, h = 780, touch = true, lang = '' } = {}) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); page.on('pageerror', e => logs.push(e.message)); page.on('console', m => { if (/shader error|validate_status|error: 0:/i.test(m.text())) logs.push(m.text()); });
  if (touch) await page.emulate({ viewport: { width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: w > h }, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' }); else await page.setViewport({ width: w, height: h });
  await page.evaluateOnNewDocument((meta, lang, slow) => { // a clock the test can move (kept through a reload), a save put there once
    const real = Date.now.bind(Date); let k = +(sessionStorage.getItem('skew') || 0), held = 0; Date.now = () => held || real() + k; window.__skew = v => { k += v; sessionStorage.setItem('skew', k); }; window.__hold = on => { held = on ? real() + k : 0; }; // __hold: the clock stands still, so a slow machine cannot ripen a crop while the test looks at it
    if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', 1); localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); if (meta) localStorage.setItem('khuntau-meta', JSON.stringify(meta)); if (lang) localStorage.setItem('khuntau-lang', lang); }
    new MutationObserver(() => { const b = document.getElementById('startBtn'); if (b && b.dataset.village === 'ready' && !window.__vilAt) window.__vilAt = performance.now(); }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-village'] });
    window.__sent = []; navigator.sendBeacon = (u, b) => { if (/api\/ev/.test(u)) b.text().then(t => window.__sent.push(...JSON.parse(t).k)); return true; };
    if (slow) { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => raf(t => { const e = performance.now() + slow; while (performance.now() < e); cb(t); }); }
  }, meta, lang, +process.env.SLOW || 0);
  const P = { page, ctx, ev: (f, ...a) => page.evaluate(f, ...a), wait: (f, ...a) => page.waitForFunction(f, { timeout: 60000 }, ...a) };
  P.start = async () => { await page.goto('http://127.0.0.1:8791/?debug&q=low', { waitUntil: 'domcontentloaded' });
    await P.wait(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn)); await P.ev(() => document.getElementById('startBtn').click());
    await P.wait(() => window.__k && __k.game.mode === 'story' && __k.story.debug.W.stock && !__k.story.debug.W.stock.stub);
    await P.wait(() => { const d = __k.story.debug; if (d.S.dlg) { d.S.dlg = null; document.getElementById('dlg').hidden = true; } if (d.S.dayCard) return false; if (d.S.mode !== 'walk') d.S.mode = 'walk'; return d.S.lock <= 0; }); };
  P.go = async (what, label) => { await P.ev(what => { const d = __k.story.debug, W = d.W; __k.game.p.pos.copy(what === 'hens' ? W.stock.site : W.farm.sites[what === 'market' ? 1 : 0]); d.snapCam(); }, what);
    await P.wait(l => { const d = __k.story.debug; if (d.S.dlg) { d.S.dlg = null; document.getElementById('dlg').hidden = true; } return l.includes(d.S.near?.label); }, label); };
  P.act = () => touch ? page.tap('#actBtn') : page.keyboard.press('KeyE');
  P.hens = async () => { await P.go('hens', ['HENS']); await P.act(); await P.wait(() => document.getElementById('stockPanel')?.open); };
  P.market = async () => { await P.go('market', ['TRADE']); await P.act(); await P.wait(() => document.getElementById('farmPanel')?.open && document.getElementById('sellEggs')); };
  P.farm = async () => { await P.go('farm', ['FARM']); await P.act(); await P.wait(() => document.getElementById('farmPanel')?.open && document.querySelector('#farmPanel [id^=plant], #farmPanel [id^=harvest], #farmPanel [id^=water]')); };
  P.closeAll = () => P.ev(() => { const W = __k.story.debug.W; W.stock.close(); W.farm.close(); });
  P.y = () => P.ev(() => JSON.parse(JSON.stringify(__k.story.debug.W.stock.state()))); P.f = () => P.ev(() => JSON.parse(JSON.stringify(__k.story.debug.W.farm.state())));
  P.frames = n => P.ev(async n => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); }, n);
  P.tap = async id => { await P.ev(TAB, id); return touch ? page.tap('#' + id) : page.click('#' + id); };
  P.shot = name => page.screenshot({ path: 'tests/out/' + name + '.jpg', type: 'jpeg', quality: 78 });
  // every button of an open panel: big enough for a thumb, inside the screen's width, and the panel itself inside the screen
  P.fits = id => P.ev(id => { const d = document.getElementById(id), r = d.getBoundingClientRect(), bad = [];
    if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5) bad.push('panel ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
    if (d.scrollWidth > d.clientWidth + 1) bad.push('scrolls sideways');
    for (const b of d.querySelectorAll('button')) { const q = b.getBoundingClientRect(); if (!b.checkVisibility()) continue; if (q.height < 40 || q.left < r.left || q.right > r.right + 0.5) bad.push(b.id + ' ' + Math.round(q.width) + 'x' + Math.round(q.height)); }
    for (const t of d.querySelectorAll('b, small, p, h2')) if (t.scrollWidth > t.clientWidth + 1) bad.push('cut: ' + t.textContent.slice(0, 30));
    return bad; }, id);
  await P.start(); return P;
}

{ // ---------- a new player with no coins, on a phone held upright ----------
  const P = await phone(null);
  { const o = await P.ev(() => ({ vil: window.__vilAt, at: performance.getEntriesByType('resource').filter(e => /\/livestock\.js/.test(e.name)).map(e => e.startTime), kb: performance.getEntriesByType('resource').filter(e => /\/livestock\.js/.test(e.name)).map(e => e.decodedBodySize)[0] }));
    check(o.at.length === 1 && o.at[0] >= o.vil, `livestock.js (${(o.kb / 1024).toFixed(1)} KB) is asked for once, ${Math.round(o.at[0] - o.vil)} ms after the village is ready: nothing new before PLAY`); }
  await P.page.tap('#pauseBtn'); await P.page.waitForSelector('#dirBtn', { visible: true }); await P.page.tap('#dirBtn'); await P.page.waitForSelector('#farmGo7', { visible: true });
  check(await P.ev(() => document.getElementById('farmGo7').textContent === 'My hens' && /eggs/.test(document.getElementById('farmGo7').dataset.d) && document.getElementById('farmBalance').textContent === '0 coins'), '"Things to do" lists My hens with what you do there');
  await P.shot('hens-dir'); await P.page.tap('#farmGo7'); await P.wait(() => document.getElementById('objText').textContent === 'My hens' && !__k.game.menuOpen); check(true, 'tapping it closes the menu and shows the way');
  check(await P.ev(() => { const d = __k.story.debug, s = d.W.stock; return s.site.distanceTo(d.YARD || __k.game.p.pos) > s.draw; }), 'the shelter is not drawn from where you start');
  await P.hens(); await P.wait(() => __k.story.debug.W.stock.state().hens === 1); let y = await P.y();
  check(y.hens === 1 && y.nest === TUNE.GIFT_EGGS && /yours/.test(await P.ev(() => document.querySelector('#stockPanel output').textContent)), 'at the shelter the big button opens the sheet: your first hen, given, with ' + y.nest + ' eggs in the nest');
  { const r = await P.ev(() => { const r = document.getElementById('stockPanel').getBoundingClientRect(); return [r.left, r.right, innerWidth, r.bottom, innerHeight].map(Math.round); });
    check(r[0] === 0 && r[1] === r[2] && r[3] === r[4], 'on a phone it is a sheet along the bottom, as wide as the screen (' + r + ')'); const bad = await P.fits('stockPanel'); check(!bad.length, 'every button a thumb can hit, nothing cut' + (bad.length ? ': ' + bad.join('; ') : '')); }
  await P.shot('hens-sheet'); await P.tap('stockCollect'); await P.wait(() => __k.story.debug.W.stock.state().eggs === 2); check((await P.y()).nest === 0, 'Collect: 2 eggs in the basket, the nest empty');
  check(await P.ev(() => document.getElementById('stockFeed0').disabled && document.getElementById('stockBuild').disabled && !document.getElementById('stockWater').disabled), 'no paddy yet and no coins: Feed and Build are off, Fresh water is on');
  await P.tap('stockWater'); await P.wait(() => __k.story.debug.W.stock.state().nest === 1 && document.getElementById('stockWater').disabled); check(true, 'fresh water: one egg at once, and not again today');
  await P.tap('stockClose'); await P.wait(() => !document.getElementById('stockPanel').open && __k.story.debug.S.mode === 'walk');
  // the big button now collects directly
  await P.go('hens', ['COLLECT']); await P.act(); await P.wait(() => __k.story.debug.W.stock.state().eggs === 3); check(/\+1/.test(await P.ev(() => document.getElementById('toast').textContent)) && !(await P.ev(() => document.getElementById('stockPanel').open)), 'with eggs in the nest the big button says COLLECT and takes them without a sheet');
  // grow paddy for nothing, feed it
  await P.farm(); await P.tap('plant0-0'); await P.wait(() => document.getElementById('water0')); await P.ev(() => window.__skew(46000)); await P.wait(() => document.getElementById('harvest0')); await P.tap('harvest0'); await P.wait(() => __k.story.debug.W.farm.state().stock[0] === 3);
  await P.closeAll(); await P.hens(); await P.tap('stockFeed0'); await P.wait(() => __k.story.debug.W.stock.state().feed > 0); y = await P.y();
  check(Math.abs(y.feed - TUNE.FEED_MIN[0] * MIN) < 5000 && (await P.f()).stock[0] === 2 && /30/.test(await P.ev(() => document.getElementById('stockFed').textContent)), 'one paddy from the basket feeds the hen for 30 minutes');
  await P.ev(() => window.__skew(9 * 60000)); await P.frames(3); const early = (await P.y()).nest; await P.ev(() => window.__skew(61000)); await P.wait(() => __k.story.debug.W.stock.state().nest === 1);
  check(early === 0, 'a fed hen lays after 10 minutes (not after 9), with the sheet open: the count on it changes by itself'); check(await P.wait(() => /1 \/ 3/.test(document.querySelector('#stockPanel section b').textContent) && !document.getElementById('stockCollect').disabled).then(() => true, () => false), 'and the sheet shows it within its next tick');
  await P.tap('stockCollect'); await P.wait(() => __k.story.debug.W.stock.state().eggs === 4); await P.closeAll();
  // the market: eggs, orders, nothing bought by the tap that opened it
  const held = async () => { const y = await P.y(), f = await P.f(); return JSON.stringify([y.eggs, y.filled, y.ord.done, y.hens, y.cart, f.coins, f.stock, f.tools, f.plots.length]); }, before = await held(); await P.market(); await P.frames(4);
  check(await held() === before, 'the tap that opens the market gives no order away and buys nothing');
  const orders = await P.ev(() => [0, 1, 2].map(i => ({ t: document.getElementById('orderLine' + i).textContent, off: document.getElementById('order' + i).disabled, pay: +document.getElementById('order' + i).textContent.replace(/\D/g, '') })));
  const egg = orders.findIndex(o => /Eggs/.test(o.t)); check(orders.length === 3 && egg >= 0 && !orders[egg].off && orders.every(o => /Eggs|Paddy/.test(o.t)), 'three orders, all for eggs or paddy (a new hand is asked for nothing that costs coins): ' + orders.map(o => o.t).join(' | '));
  await P.shot('hens-market'); await P.tap('order' + egg); await P.wait(i => document.getElementById('order' + i).disabled, egg);
  check((await P.f()).coins === orders[egg].pay && (await P.y()).filled === 1, 'the egg order pays ' + orders[egg].pay + ' coins: the first coins of a player who started with none');
  await P.tap('sellEggs'); await P.wait(() => document.getElementById('sellEggs').disabled); check((await P.f()).coins === orders[egg].pay + 2 * TUNE.EGG, 'the other two eggs sell for ' + 2 * TUNE.EGG);
  { const bad = await P.fits('farmPanel'); check(!bad.length, 'the market with the new rows still fits the phone' + (bad.length ? ': ' + bad.join('; ') : '')); }
  await P.ev(() => window.__appBack()); check(await P.ev(() => !document.getElementById('farmPanel').open), 'back closes the market'); 
  await P.hens(); await P.ev(() => window.__appBack()); check(await P.ev(() => !document.getElementById('stockPanel').open && __k.story.debug.S.mode === 'walk'), 'back closes the sheet');
  // the hens in the world: drawn near, alive, two draws at most
  await P.ev(() => { const d = __k.story.debug, s = d.W.stock.site; __k.game.p.pos.set(s.x * 0.92, 0, s.z * 0.92); d.S.camYaw = Math.atan2(s.x, s.z) + Math.PI; d.snapCam(); }); await P.frames(6); await P.shot('hens-world');
  const draw = await P.ev(async () => { const s = __k.story.debug.W.stock, g = s.ui && __k.scene.children.find(o => o.isGroup && o.children.some(c => c.isInstancedMesh && c.count === 1 && o.position.distanceTo(s.site) < 0.01)), fr = () => new Promise(requestAnimationFrame);
    const hens = g.children.find(c => c.isInstancedMesh), hut = g.children.find(c => !c.isInstancedMesh), a = hens.instanceMatrix.array.slice(0, 16); __k.draw(); const on = __k.renderer.info.render.calls, tris = __k.renderer.info.render.triangles; g.visible = false; __k.draw(); const off = __k.renderer.info.render.calls, tris0 = __k.renderer.info.render.triangles; g.visible = true;
    let moved = false; for (let i = 0; i < 400 && !moved; i++) { await fr(); moved = hens.instanceMatrix.array.slice(0, 16).some((v, k) => Math.abs(v - a[k]) > 0.01); }
    return { on, off, tris: tris - tris0, n: g.children.length, moved, shown: g.visible }; });
  check(draw.shown && draw.on - draw.off <= 2 && draw.n === 2, `the shelter and the hens are ${draw.on - draw.off} draw calls (${draw.off} -> ${draw.on}) and ${draw.tris} triangles`); check(draw.tris < 6000, 'under 6000 triangles'); check(draw.moved, 'the hen walks and pecks');
  { const far = await P.ev(async () => { const d = __k.story.debug, s = d.W.stock, out = {}; for (const [name, x, z] of [['yard', 0, 0], ['edge', 0, 13], ['far', Math.cos(0.643) * 45.8, Math.sin(0.643) * 45.8]]) { if (name === 'yard') __k.game.p.pos.copy(d.W.farm.sites[0]).multiplyScalar(0); if (name === 'yard') { const h = __k.houses[0], f = h.d / 2 + 4.4; __k.game.p.pos.set(h.x + Math.sin(h.rot) * f, 0, h.z + Math.cos(h.rot) * f); } else __k.game.p.pos.set(x, 0, z); d.snapCam(); for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); out[name] = __k.scene.children.some(o => o.isGroup && o.visible && o.position.distanceTo(s.site) < 0.01); } return out; });
    check(!far.yard && !far.edge && !far.far, 'from your front yard, the edge of the square and the far edge of the land they are not drawn at all (the views with the tight budgets)'); }
  await P.ev(() => dispatchEvent(new Event('pagehide'))); await P.wait(() => window.__sent.includes('stock.sell')).catch(() => {}); /* the game sends its counts when the page is left */ const sent = await P.ev(() => window.__sent); check(['stock.open', 'stock.hello', 'stock.collect', 'stock.feed', 'stock.water', 'stock.order', 'stock.sell'].every(k => sent.includes(k)), 'each step is counted: ' + sent.filter(k => /^stock\./.test(k)).join(' '));
  await P.ctx.close(); }

{ // ---------- a player some days in: building, buying, the tools, six plots; held sideways ----------
  const now = Date.now(), P = await phone({ farm: { coins: 3000, stock: [30, 20, 10], seeds: [0, 6, 6], plots: [null, null, null] }, live: { hens: 3, coop: 1, nest: 0, eggs: 9, t: now, filled: 12, seed: 11 } }, { w: 780, h: 390 });
  await P.market(); await P.shot('hens-market-wide'); check(await P.ev(() => document.getElementById('buyHen').disabled && /shelter/.test(document.getElementById('buyHen').previousSibling.textContent)), 'three hens fill a thatch shelter: the market says to build a bigger one');
  const tier = await P.ev(() => [0, 1, 2].map(i => document.getElementById('orderLine' + i).textContent)); check(tier.some(t => /Pumpkin/.test(t)) && tier.some(t => /Maize/.test(t)), 'a Supplier (12 orders filled) is asked for maize and pumpkin: ' + tier.join(' | '));
  await P.closeAll(); await P.hens(); { const bad = await P.fits('stockPanel'); check(!bad.length, 'held sideways the sheet fits the screen, in two columns' + (bad.length ? ': ' + bad.join('; ') : '')); }
  check(await P.ev(() => { document.getElementById('stockPanel').scrollTop = 99999; const r = document.getElementById('stockX').getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0 && r.height >= 40; }), 'a close button stays on screen however far the sheet is scrolled'); await P.shot('hens-sheet-wide');
  const tris = () => P.ev(() => { const s = __k.story.debug.W.stock; return __k.scene.children.find(o => o.isGroup && o.position.distanceTo(s.site) < 0.01).children.find(c => !c.isInstancedMesh).geometry.attributes.position.count; });
  const t1 = await tris(); await P.tap('stockBuild'); await P.wait(() => __k.story.debug.W.stock.state().coop === 2); await P.frames(80); const t2 = await tris();
  check((await P.f()).coins === 3000 - TUNE.SHELTER[2] && t2 > t1, `Build: the hen house costs ${TUNE.SHELTER[2]} and stands there (the shelter's mesh grew from ${t1} to ${t2} vertices)`);
  await P.tap('stockBuild'); await P.wait(() => __k.story.debug.W.stock.state().coop === 3); await P.closeAll();
  await P.market(); for (let k = 4; k <= 8; k++) { await P.tap('buyHen'); await P.wait(k => __k.story.debug.W.stock.state().hens === k, k); }
  check(await P.ev(() => !document.getElementById('buyHen')) && (await P.y()).hens === 8, 'hens bought one tap at a time up to eight, then the button is gone');
  for (let i = 0; i < tools.length; i++) { await P.tap('tool' + i); await P.wait(i => document.getElementById('tool' + i).disabled, i); } await P.tap('buyCart'); await P.wait(() => document.getElementById('buyCart').disabled);
  for (let n = 3; n < 6; n++) { await P.tap('expandPlot'); await P.wait(n => __k.story.debug.W.farm.state().plots.length === n + 1, n); }
  const spent = TUNE.SHELTER[2] + TUNE.SHELTER[3] + TUNE.HEN.slice(3).reduce((a, b) => a + b) + tools.reduce((a, t) => a + t.cost, 0) + TUNE.CART + costs[3] + costs[4] + costs[5];
  check((await P.f()).coins === 3000 - spent && (await P.f()).tools === 7 && await P.ev(() => __k.story.debug.W.stock.cartX()) === TUNE.CART_X && await P.ev(() => !document.getElementById('expandPlot')), `hoe, bucket, fence, handcart and plots 4 to 6 bought with taps: ${spent} coins spent, to the coin`);
  await P.closeAll(); await P.farm(); check(await P.ev(() => /36/.test(document.getElementById('plant0-0').textContent) && document.querySelectorAll('#farmPanel [id^=plant][id$="-0"]').length === 6), 'the farm shows six plots, and paddy now takes 36 seconds (the hoe)');
  for (let i = 0; i < 6; i++) await P.tap('plant' + i + '-' + (i % 3)); await P.wait(() => document.getElementById('water5')); await P.tap('water3'); await P.wait(() => __k.story.debug.W.farm.state().plots.every(p => p.wet)); check(true, 'the second bucket: one tap on Water wets all six');
  { const bad = await P.fits('farmPanel'); check(!bad.length, 'the farm panel with six plots fits sideways' + (bad.length ? ': ' + bad.join('; ') : '')); }
  // the crops in the field: stages, the flag, seen from the village only when ripe
  await P.closeAll(); const field = () => P.ev(async () => { const d = __k.story.debug, s = d.W.farm.sites[0], m = __k.scene.children.find(o => o.isInstancedMesh && o.position.distanceTo(s) < 0.01), fr = () => new Promise(requestAnimationFrame);
    __k.game.p.pos.set(s.x * 0.45, 0, s.z * 0.45); d.snapCam(); for (let i = 0; i < 40; i++) await fr(); const far = m.visible; __k.game.p.pos.set(s.x * 0.86 - 1, 0, s.z * 0.86 - 2); d.S.camYaw = Math.atan2(s.x, s.z) + Math.PI; d.snapCam(); for (let i = 0; i < 40; i++) await fr(); return { far, near: m.visible, n: m.count, ready: m.userData.ready }; });
  const grow = left => P.ev(left => { const W = __k.story.debug.W; W.farm.state().plots.forEach((p, i) => { p.end = Date.now() + left[i % 3] * 1000; }); W.farm.redraw(); }, left); /* seconds each crop still has to go: the test does not wait out the clock */
  await P.ev(() => window.__hold(true)); await grow([40, 70, 110]); await P.frames(40); const young = await field(); await P.shot('farm-young'); await grow([-1, 20, 60]); await P.frames(40); const mid = await field(); await P.shot('farm-mid');
  await grow([-1, -1, -1]); await P.frames(40); const ripe = await field(); await P.shot('farm-ripe'); await P.ev(() => window.__hold(false));
  check(!young.far && young.near && !young.ready && ripe.ready && ripe.far && ripe.n > young.n && mid.n !== young.n && mid.n !== ripe.n, `sprouts are drawn from near only (${young.n} boxes, one draw); half grown ${mid.n}; ripe ${ripe.n}, and with the harvest flag up the field is drawn from 18 m too`);
  await P.farm(); check(await P.ev(() => /\+4/.test(document.getElementById('harvest0').textContent) && /\+5/.test(document.getElementById('harvest1').textContent)), 'the fence: every harvest gives one more'); await P.tap('harvest0'); await P.wait(() => __k.story.debug.W.farm.state().stock[0] === 34);
  await P.ev(() => { __k.game.menuOpen || document.getElementById('farmClose').click(); }); await P.page.tap('#pauseBtn'); await P.page.waitForSelector('#dirBtn', { visible: true }); await P.page.tap('#dirBtn'); await P.page.waitForSelector('#farmGo0', { visible: true });
  check(/Ready/.test(await P.ev(() => document.getElementById('farmGo0').textContent)), '"Things to do" says the farm is ready: ' + await P.ev(() => document.getElementById('farmGo0').textContent)); await P.shot('hens-dir-wide');
  // the handcart on the road: a delivery to the other village pays double
  await P.ev(() => document.getElementById('resumeBtn').click()); await P.wait(() => !__k.game.menuOpen && __k.story.debug.W.routes.canTravel());
  await P.page.waitForFunction(() => __k.crowd.length > 0 && __k.murals, { timeout: 120000 }); /* the other villages are built from the villagers' models and the wall paintings */
  const there = id => P.page.waitForFunction(id => __k.game.mode === 'story' && __k.story.area() === id && __k.story.debug.S.lock <= 0 && __k.story.debug.W.routes.built, { timeout: 120000 }, id);
  const stall = async label => { await P.ev(() => { const d = __k.story.debug; __k.game.p.pos.copy(d.W.routes.target().pos); d.snapCam(); }); await P.wait(l => __k.story.debug.S.label === l, label); await P.act(); };
  await P.ev(() => __k.story.debug.W.routes.travel(3)); await there(3); await stall('COLLECT'); await P.wait(() => JSON.parse(localStorage.getItem('khuntau-meta')).routes?.[3] === 1);
  await P.wait(() => __k.story.debug.W.routes.canTravel()); await P.ev(() => __k.story.debug.W.routes.travel(4)); await there(4); const c0 = (await P.f()).coins; await stall('DELIVER'); await P.wait(() => JSON.parse(localStorage.getItem('khuntau-meta')).routes?.[3] === 2);
  check((await P.f()).coins - c0 === 12, `with the handcart the delivery to the Hill village pays ${(await P.f()).coins - c0} coins (6 without)`);
  await P.ctx.close(); }

{ // ---------- Hindi, on a small phone ----------
  const P = await phone({ farm: { coins: 500, stock: [5, 5, 0], seeds: [0, 1, 0], plots: [null] }, live: { hens: 2, coop: 1, nest: 0, eggs: 4, t: Date.now(), filled: 5, seed: 3, feed: 600000 } }, { w: 360, h: 640, lang: 'hi' });
  const latin = id => P.ev(id => (document.getElementById(id).innerText.match(/[A-Za-z]{2,}/g) || []).join(' '), id);
  await P.go('hens', ['HENS']); check(await P.ev(() => document.getElementById('actBtn').textContent === 'मुर्गियाँ'), 'Hindi: the big button says मुर्गियाँ'); await P.act(); await P.wait(() => document.getElementById('stockPanel')?.open);
  let l = await latin('stockPanel'); check(!l, 'Hindi: no English word on the sheet' + (l ? ': ' + l : '')); { const bad = await P.fits('stockPanel'); check(!bad.length, 'and it fits a 360 px phone' + (bad.length ? ': ' + bad.join('; ') : '')); } await P.shot('hens-sheet-hi');
  await P.closeAll(); await P.market(); l = await latin('farmPanel'); check(!l, 'Hindi: no English word at the market, orders and tools included' + (l ? ': ' + l : '')); { const bad = await P.fits('farmPanel'); check(!bad.length, 'and it fits' + (bad.length ? ': ' + bad.join('; ') : '')); }
  await P.ev(() => { document.getElementById('farmPanel').scrollTop = 99999; }); await P.shot('hens-market-hi'); await P.closeAll();
  await P.page.tap('#pauseBtn'); await P.page.waitForSelector('#dirBtn', { visible: true }); await P.page.tap('#dirBtn'); await P.page.waitForSelector('#farmGo7', { visible: true });
  check(await P.ev(() => !/[A-Za-z]{2,}/.test(document.getElementById('farmGo7').textContent + document.getElementById('farmGo7').dataset.d)), 'Hindi: the directory line too');
  await P.ctx.close(); }

{ // ---------- a laptop: keys and the mouse ----------
  const P = await phone({ farm: { coins: 0 }, live: { hens: 1, nest: 0, eggs: 0, t: Date.now(), seed: 2 } }, { w: 1280, h: 720, touch: false });
  await P.hens(); check(true, 'E opens the sheet'); const r = await P.ev(() => { const r = document.getElementById('stockPanel').getBoundingClientRect(); return [Math.round(r.left), Math.round(innerWidth - r.right), Math.round(innerHeight - r.bottom)]; });
  check(r[0] > 300 && Math.abs(r[0] - r[1]) < 3 && r[2] > 20, 'on a laptop it is a box in the middle, not a sheet (' + r + ')'); await P.shot('hens-laptop');
  await P.page.keyboard.press('KeyW'); await P.frames(5); check(await P.ev(() => document.getElementById('stockPanel').open && __k.story.debug.S.mode === 'stock'), 'the keyboard does not walk you away while it is open');
  await P.page.keyboard.press('Enter'); await P.frames(3); check(await P.ev(() => !document.getElementById('stockPanel').open), 'Enter on Close (focused) closes it'); await P.hens();
  await P.page.keyboard.press('Escape'); await P.wait(() => !document.getElementById('stockPanel').open && __k.story.debug.S.mode === 'walk'); check(!(await P.ev(() => __k.game.menuOpen)), 'Escape closes it and does not open the pause menu');
  await P.ctx.close(); }
check(!logs.length, 'no script or shader errors ' + logs.join(' ').slice(0, 400));
await finish(browser);
