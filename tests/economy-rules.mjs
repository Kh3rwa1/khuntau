// The rules of the personal economy (farm.js + livestock.js): what a player can and cannot get, however they try.
// Part 1 runs the rules themselves; part 2 tries the same on a phone: reloads, two tabs, a moved clock, broken and old saves.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import fs from 'fs'; import { check, finish, SW } from './check.mjs';
import { readFarm, trade, reap, crops, costs, tools, dayNo, dayOf, daily, growMs, stage, SHEAF_DAY, PLOTS } from '../public/farm.js';
import { TUNE, readLive, advance, deal, today, orderList, standing } from '../public/livestock.js';
const TAB = id => { const p = document.getElementById(id)?.closest('#farmPanel .page[hidden]'); if (p) document.querySelectorAll('#farmPanel .ptabs button')[[...p.parentElement.querySelectorAll('.page')].indexOf(p)].click(); }; // the farm and the market show one page at a time: open the one this button is on
const MIN = 60000, H = 3600000, DAY = 86400000, now = Date.parse('2026-12-22T08:00:00Z'), EGG = TUNE.EGG_MIN * MIN;
const ok = (fn, msg) => { let good = true; try { fn(); } catch (e) { good = false; console.log(String(e.message).split('\n')[0]); } check(good, msg); };

// ---------- part 1: the rules ----------
ok(() => { // an old save (before 19 Dec) reads as it was
  const old = { coins: 37, stock: [4, 2, 0], seeds: [0, 1, 2], plots: [{ kind: 1, end: now + 5000, wet: true }, null, null] }, f = readFarm(old, now);
  assert.deepEqual([f.coins, f.stock, f.seeds, f.plots], [37, [4, 2, 0], [0, 1, 2], [{ kind: 1, end: now + 5000, wet: true }, null, null]]);
  assert.equal(f.tools, 0); assert.equal(f.reap.n, 0);
  const y = readLive(undefined, now); assert.deepEqual([y.hens, y.coop, y.nest, y.eggs, y.filled, y.cart], [0, 0, 0, 0, 0, 0]);
}, 'an old save reads unchanged: coins, basket, seeds and plots as they were; no tools, no hens yet');
ok(() => { // broken saves
  for (const bad of [null, 7, 'x', [], { coins: NaN }, { coins: -5, tools: -1, reap: { d: 'x', n: -3 } }, { coins: 1e400, stock: [1.5, -1, {}], plots: [{ kind: 9, end: 5 }, { kind: 0, end: -1 }, 3, 'x', {}, null, null, null] }, { coins: '99', tools: 4096, plots: 'no' }]) {
    const f = readFarm(bad, now); assert(Number.isSafeInteger(f.coins) && f.coins >= 0 && f.coins <= 1e9); assert(f.plots.length >= 1 && f.plots.length <= PLOTS);
    assert(f.stock.every(n => Number.isSafeInteger(n) && n >= 0)); assert(f.tools >= 0 && f.tools < 8); assert(f.reap.n >= 0);
  }
  for (const bad of [null, 7, 'x', [], { hens: NaN, coop: 99, nest: -4, eggs: 1.5, feed: 1e400, t: 'x', acc: -1, owe: NaN, filled: -2, seed: {}, water: 5, ord: 'x' }, { hens: 500, coop: 1, nest: 500, eggs: 1e12, feed: 1e15, acc: 1e15, owe: 1e15, ord: { d: 1e9, tier: 9, done: 'yes' }, water: { d: 1, n: 99 } }]) {
    const y = readLive(bad, now); assert(y.coop >= 0 && y.coop <= 3); assert(y.hens >= 0 && y.hens <= TUNE.HENS[y.coop]); assert(y.nest >= 0 && y.nest <= TUNE.NEST[y.coop]);
    assert(Number.isSafeInteger(y.eggs) && y.eggs >= 0 && y.eggs <= 1e9); assert(y.feed <= TUNE.FEED_CAP_MIN[y.coop] * MIN && y.acc < EGG && y.owe <= TUNE.AWAY_MAX_H * H); assert(y.water.n <= 1 && y.ord.done.length === 3 && y.ord.tier <= 3);
    const f = readFarm(null, now); for (const op of ['hello', 'collect', 'feed', 'water', 'build', 'hen', 'cart', 'sell', 'order', 'tool', 'nonsense']) for (const i of [0, 1, 2, 3, -1, 1.5, NaN, undefined, 'x']) deal(y, f, op, i, now);
    assert(Number.isSafeInteger(f.coins) && f.coins >= 0); assert(Number.isSafeInteger(y.eggs) && y.eggs >= 0 && Number.isSafeInteger(y.nest) && y.nest >= 0);
  }
}, 'a broken save (NaN, negative, huge, wrong types) loads as a safe one, and no action on it makes coins or eggs negative or fractional');
ok(() => { // the free start
  const f = readFarm(null, now), y = readLive(null, now);
  assert(!deal(y, f, 'collect', 0, now) && !deal(y, f, 'feed', 0, now) && !deal(y, f, 'water', 0, now) && !deal(y, f, 'hen', 0, now) && !deal(y, f, 'build', 0, now));
  assert(deal(y, f, 'hello', 0, now)); assert(!deal(y, f, 'hello', 0, now), 'the first hen is given once');
  assert.deepEqual([y.hens, y.nest, f.coins], [1, TUNE.GIFT_EGGS, 0]);
  assert(deal(y, f, 'collect', 0, now)); assert(!deal(y, f, 'collect', 0, now), 'an empty nest gives nothing'); assert.equal(y.eggs, TUNE.GIFT_EGGS);
  const list = today(y, now); assert.equal(list.length, TUNE.ORDERS_DAY);
  assert(list.every(o => o.item === 0 || o.item === 3), 'a new hand is asked only for paddy and eggs, which cost nothing');
  const eggs = list.findIndex(o => o.item === 3); assert(list[eggs].n <= TUNE.GIFT_EGGS);
  assert(deal(y, f, 'order', eggs, now)); assert.equal(f.coins, list[eggs].pay); assert(!deal(y, f, 'order', eggs, now), 'an order is paid once');
  assert(trade(f, 'plant', 0, 0, now)); assert(trade(f, 'harvest', 0, null, now + growMs(f, 0, now)));
  const paddy = list.findIndex(o => o.item === 0 && o.n <= 3); if (paddy >= 0) { assert(deal(y, f, 'order', paddy, now)); assert.equal(f.stock[0], 3 - list[paddy].n); }
  assert.equal(y.filled, paddy >= 0 ? 2 : 1);
}, 'zero coins: the first hen and her eggs are free, an egg order pays at once, free paddy fills another; each given once');
ok(() => { // laying
  const y = readLive({ hens: 1, t: now, seed: 3 }, now);
  assert.equal(advance(y, now + EGG - 1), 0); assert.equal(advance(y, now + EGG), 1);
  const z = readLive({ hens: 2, coop: 1, t: now, feed: 30 * MIN }, now); // two fed hens: an egg every 5 minutes while the feed lasts
  assert.equal(advance(z, now + 30 * MIN), 6); assert.equal(z.nest, 6); assert.equal(z.feed, 0);
  const full = readLive({ hens: 3, coop: 1, t: now, feed: 120 * MIN, nest: 6 }, now); advance(full, now + 5 * H); assert.equal(full.nest, 6); assert.equal(full.feed, 120 * MIN, 'a full nest eats no feed');
  const away = readLive({ hens: 8, coop: 3, t: now, feed: 720 * MIN }, now); advance(away, now + 400 * DAY); assert.equal(away.nest, TUNE.NEST[3], 'a year away fills the nest, no more');
  const unfed = readLive({ hens: 1, t: now }, now); advance(unfed, now + 3 * DAY); assert.equal(unfed.nest, TUNE.NEST[0], 'an unfed hen still lays; nothing dies');
  assert.equal(unfed.hens, 1);
}, 'hens lay on real time, faster when fed, while you are away too, up to what the nest holds; a full nest eats no feed; nothing dies');
ok(() => { // the clock cannot print eggs
  const f = readFarm(null, now), y = readLive({ hens: 8, coop: 3, t: now, seed: 9 }, now); let got = 0, t = now;
  for (let k = 0; k < 30; k++) { t += 30 * DAY; deal(y, f, 'collect', 0, t); t -= 30 * DAY; deal(y, f, 'collect', 0, t); } got = y.eggs;
  assert(got <= TUNE.NEST[3], `thirty jumps of a month forward and back gave ${got} eggs`);
  const honest = readLive({ hens: 8, coop: 3, t: now }, now); advance(honest, now + 2 * DAY); // and afterwards: paused for two days at most, then laying again
  advance(y, t + TUNE.AWAY_MAX_H * H); assert.equal(y.nest, 0, 'the hours already taken are not laid again'); advance(y, t + TUNE.AWAY_MAX_H * H + 2 * EGG); assert(y.nest > 0, 'and then the hens lay as before');
  const small = readLive({ hens: 1, t: now }, now); advance(small, now - 5 * MIN); advance(small, now + EGG - 1); assert.equal(small.nest, 0, 'five minutes back: the egg comes no sooner than it was due'); advance(small, now + EGG); assert.equal(small.nest, 1, 'and no later');
}, 'a clock set forward fills one nest; set back, the hens pause for as long as it was set back (two days at most), then lay again');
ok(() => { // daily things and the clock
  const d = dayNo(now); assert.equal(dayOf(d + 3, now), d + 3); assert.equal(dayOf(d - 3, now), d); assert.equal(dayOf(d + 30, now), d); assert.equal(dayOf(NaN, now), d);
  assert.deepEqual(daily({ d, n: 4 }, now), { d, n: 4 }); assert.deepEqual(daily({ d: d - 1, n: 4 }, now), { d, n: 0 }); assert.deepEqual(daily({ d: d + 2, n: 4 }, now), { d: d + 2, n: 4 }); assert.deepEqual(daily({ d: d + 30, n: 4 }, now), { d, n: 4 });
  const f = readFarm(null, now); assert.equal(reap(f, 40, now), SHEAF_DAY); assert.equal(reap(f, 5, now), 0); assert.equal(f.stock[0], SHEAF_DAY);
  assert.equal(reap(f, 5, now - 3 * DAY), 0, 'yesterday is not a new day'); const g = readFarm(JSON.parse(JSON.stringify(f)), now + 2000); assert.equal(reap(g, 5, now + 2000), 0, 'a reload is not a new day');
  assert.equal(reap(f, 40, now + DAY), SHEAF_DAY, 'tomorrow is'); assert.equal(reap(f, 5, now), 0, 'and going back from tomorrow is not');
  const y = readLive({ hens: 1, t: now, nest: 0, seed: 4, eggs: 50 }, now), ff = readFarm({ stock: [50, 50, 50] }, now);
  assert(deal(y, ff, 'water', 0, now)); assert(!deal(y, ff, 'water', 0, now)); deal(y, ff, 'collect', 0, now); assert(!deal(y, ff, 'water', 0, now - DAY));
  for (const i of [0, 1, 2]) deal(y, ff, 'order', i, now); const filled = y.filled; assert.equal(filled, 3);
  for (const i of [0, 1, 2]) assert(!deal(y, ff, 'order', i, now - 5 * DAY), 'a clock set back brings no new orders');
  const again = readLive(JSON.parse(JSON.stringify(y)), now); for (const i of [0, 1, 2]) assert(!deal(again, ff, 'order', i, now), 'nor does a reload');
  for (const i of [0, 1, 2]) deal(y, ff, 'order', i, now + DAY); assert(y.filled > filled, 'the next day does'); const far = y.filled;
  for (const i of [0, 1, 2]) deal(y, ff, 'order', i, now + 40 * DAY); for (const i of [0, 1, 2]) assert(!deal(y, ff, 'order', i, now), 'coming back from a clock a month ahead: the day is carried, not opened again');
  assert(y.filled - far <= 3);
  assert.deepEqual(orderList(d, 5, 1), orderList(d, 5, 1)); assert.notDeepEqual(orderList(d, 5, 1).map(o => o.n + o.who), orderList(d + 1, 5, 1).map(o => o.n + o.who));
}, 'daily limits (25 sheaves, fresh water, three orders) hold through reloads and a clock set back; a far-future day is carried over, not opened twice');
ok(() => { // buying: never below zero, never twice, gates
  const f = readFarm({ coins: 44 }, now), y = readLive({ hens: 1, t: now }, now);
  assert(!deal(y, f, 'build', 0, now)); f.coins = 45; assert(deal(y, f, 'build', 0, now)); assert.equal(f.coins, 0);
  assert(!deal(y, f, 'hen', 0, now)); f.coins = 1000; assert(deal(y, f, 'hen', 0, now) && deal(y, f, 'hen', 0, now)); assert(!deal(y, f, 'hen', 0, now), 'no room for a fourth hen in a thatch shelter');
  assert(!deal(y, f, 'build', 0, now), 'the hen house needs 4 orders filled'); assert(!deal(y, f, 'cart', 0, now), 'the handcart needs 6'); y.filled = 6;
  assert(deal(y, f, 'build', 0, now) && deal(y, f, 'cart', 0, now)); assert(!deal(y, f, 'cart', 0, now));
  for (let i = 0; i < tools.length; i++) { const c = f.coins; assert(deal(y, f, 'tool', i, now)); assert.equal(f.coins, c - tools[i].cost); assert(!deal(y, f, 'tool', i, now)); }
  assert(!deal(y, f, 'tool', 3, now)); assert.equal(f.tools, 7);
  const poor = readFarm({ coins: 59 }, now); assert(!trade(poor, 'tool', 0, null, now)); assert.equal(poor.coins, 59);
  const rich = readFarm({ coins: 1e9 - 3 }, now), yy = readLive({ hens: 1, eggs: 10, t: now }, now); assert(!deal(yy, rich, 'sell', 0, now)); assert.equal(yy.eggs, 10, 'a sale that would pass the limit is refused whole');
  const total = costs.reduce((a, b) => a + b) + tools.reduce((a, t) => a + t.cost, 0) + TUNE.SHELTER.reduce((a, b) => a + b) + TUNE.HEN.reduce((a, b) => a + b) + TUNE.CART;
  console.log('     everything there is to buy costs ' + total + ' coins');
}, 'buying: refused without the coins or the orders filled, paid once, owned once; coins never below zero or over the limit');
ok(() => { // the tools do what they say, and the old game without them is the old game
  const f = readFarm({ coins: 2000, plots: [null, null, null] }, now);
  trade(f, 'plant', 0, 0, now); assert.equal(f.plots[0].end, now + 45000); assert(trade(f, 'water', 0, null, now)); assert.equal(f.plots[0].end, now + 30000);
  trade(f, 'plant', 1, 0, now); assert.equal(f.plots[1].wet, false, 'without the second bucket one watering is one plot');
  assert(trade(f, 'harvest', 0, null, now + 30000)); assert.equal(f.stock[0], 3);
  for (const i of [0, 1, 2]) trade(f, 'tool', i, null, now);
  trade(f, 'plant', 0, 0, now); assert.equal(f.plots[0].end, now + 36000); trade(f, 'plant', 2, 0, now);
  f.plots[1] = null; trade(f, 'plant', 1, 0, now); assert(trade(f, 'water', 0, null, now)); assert(f.plots.every(p => p.wet)); assert(!trade(f, 'water', 1, null, now), 'no plot is watered twice');
  assert(trade(f, 'harvest', 0, null, now + 36000)); assert.equal(f.stock[0], 3 + 4);
  for (const i of [3, 4, 5]) { assert(trade(f, 'expand', i, null, now)); } assert(!trade(f, 'expand', 6, null, now)); assert.equal(f.plots.length, 6); assert.equal(f.coins, 2000 - 300 - 120 - 260 - 480);
  const p = { kind: 2, end: now + 120000, wet: false }; assert.deepEqual([0, 41, 81, 119.9, 120].map(s => stage(p, now + s * 1000)), [0, 1, 2, 2, 3]);
}, 'hoe, second bucket and fence do what they say; plots 4 to 6; four growth stages; without tools every number is as before');
ok(() => { // no loop makes coins from nothing
  const f = readFarm({ coins: 100 }, now), y = readLive({ hens: 3, coop: 1, t: now, eggs: 0 }, now);
  for (let k = 0; k < 50; k++) { trade(f, 'buy', 1); trade(f, 'sell', 1); deal(y, f, 'sell', 0, now); deal(y, f, 'feed', 0, now); deal(y, f, 'collect', 0, now); deal(y, f, 'water', 0, now); }
  assert(f.coins <= 100 + TUNE.WATER_EGGS * TUNE.EGG, 'coins after 50 rounds of every instant action: ' + f.coins);
  for (let tier = 0; tier < 4; tier++) for (let d = 0; d < 200; d++) for (const o of orderList(d, 77, tier)) { const worth = o.n * (o.item === 3 ? TUNE.EGG : crops[o.item].price); assert(o.pay > worth && o.pay <= worth * 1.5 + TUNE.ORDER_TIP + 1); assert(o.item !== 2 || tier >= 2); }
  assert.deepEqual([0, 3, 4, 11, 12, 24, 999].map(standing), [0, 0, 1, 1, 2, 3, 3]);
}, 'no instant loop of buying, selling, feeding and collecting makes coins; an order pays a little over market price, never less');

// ---------- part 2: on a phone ----------
fs.mkdirSync('tests/out', { recursive: true });
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const logs = [];
async function phone(ctx, meta, { skew = 0 } = {}) {
  const page = await ctx.newPage(); page.on('pageerror', e => logs.push(e.message)); page.on('console', m => { if (/shader error|validate_status|error: 0:/i.test(m.text())) logs.push(m.text()); });
  await page.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' });
  await page.evaluateOnNewDocument((meta, skew, slow) => { // a clock the test can move (kept through a reload), and a save put there once
    const real = Date.now.bind(Date); let k = +(sessionStorage.getItem('skew') ?? skew); Date.now = () => real() + k; window.__skew = v => { k = v; sessionStorage.setItem('skew', v); };
    if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', 1); if (!localStorage.getItem('khuntau-story')) localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); if (meta) localStorage.setItem('khuntau-meta', typeof meta === 'string' ? meta : JSON.stringify(meta)); }
    if (slow) { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => raf(t => { const e = performance.now() + slow; while (performance.now() < e); cb(t); }); }
  }, meta, skew, +process.env.SLOW || 0);
  const P = { page, ev: (f, ...a) => page.evaluate(f, ...a), wait: (f, ...a) => page.waitForFunction(f, { timeout: 60000 }, ...a) };
  P.start = async () => { await page.bringToFront(); await page.goto('http://127.0.0.1:8791/?debug&q=low', { waitUntil: 'domcontentloaded' });
    await P.wait(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn)); await P.ev(() => document.getElementById('startBtn').click());
    await P.wait(() => window.__k && __k.game.mode === 'story' && __k.story.debug.W.stock && !__k.story.debug.W.stock.stub);
    await P.wait(() => { const d = __k.story.debug; if (d.S.dlg) { d.S.dlg = null; document.getElementById('dlg').hidden = true; } if (d.S.dayCard) return false; if (d.S.mode !== 'walk') d.S.mode = 'walk'; return d.S.lock <= 0; }); };
  P.at = async (what, label) => { await page.bringToFront(); await P.ev(() => { if (__k.game.menuOpen) document.getElementById('resumeBtn').click(); }); /* a tab that was in the background paused itself */ await P.ev(what => { const d = __k.story.debug, W = d.W; __k.game.p.pos.copy(what === 'hens' ? W.stock.site : W.farm.sites[what === 'market' ? 1 : 0]); d.snapCam(); }, what);
    await P.wait(l => { const d = __k.story.debug; if (d.S.dlg) { d.S.dlg = null; document.getElementById('dlg').hidden = true; } /* a villager's line that came up meanwhile */ return l.includes(d.S.near?.label); }, label).catch(async e => { console.log('no ' + label + ' offered: ' + JSON.stringify(await P.ev(() => { const d = __k.story.debug; return { dlg: !!d.S.dlg, pick: document.getElementById('pick')?.hidden, menu: __k.game.menuOpen, gmode: __k.game.mode, fr: window.__frames, pos: __k.game.p.pos.toArray(), site: d.W.farm.sites[1].toArray(), inside: d.S.inside, card: d.S.dayCard, jy: d.S.jy, ride: !!d.W.rides.current, label: d.S.label, near: d.S.near?.label, mode: d.S.mode, lock: d.S.lock, vis: document.visibilityState, farm: document.getElementById('farmPanel').open, stock: document.getElementById('stockPanel').open }; }))); throw e; }); await page.tap('#actBtn'); };
  P.market = async () => { await P.at('market', ['TRADE']); await P.wait(() => document.getElementById('farmPanel')?.open && document.getElementById('sellEggs')); };
  P.closeAll = () => P.ev(() => { const W = __k.story.debug.W; W.stock.close(); W.farm.close(); });
  P.save = () => P.ev(() => JSON.parse(localStorage.getItem('khuntau-meta')));
  P.mem = () => P.ev(() => { const W = __k.story.debug.W; return { f: JSON.parse(JSON.stringify(W.farm.state())), y: JSON.parse(JSON.stringify(W.stock.state())) }; });
  await P.start(); return P;
}
const D0 = dayNo();
{ // an old save from before the hens: it loads as it was, and the first hen is still given
  const ctx = await browser.createBrowserContext(), old = { xp: 140, farm: { coins: 37, stock: [4, 2, 0], seeds: [0, 1, 2], plots: [null, null] }, house: { owned: ['bed', 'sunrise'], active: ['sunrise', 'bare', 'plain', 'earth'] }, routes: { day: 'x' } };
  const P = await phone(ctx, old); let m = await P.mem();
  check(m.f.coins === 37 && m.f.stock.join() === '4,2,0' && m.f.seeds.join() === '0,1,2' && m.f.plots.length === 2 && m.y.hens === 0, 'an old save on the phone: 37 coins, basket, seeds and two plots as they were');
  await P.at('hens', ['HENS']); await P.wait(() => document.getElementById('stockPanel')?.open && __k.story.debug.W.stock.state().hens === 1);
  const s = await P.save(); check(s.xp === 140 && s.house.active[0] === 'sunrise' && s.farm.coins === 37 && s.live.hens === 1 && s.live.nest === TUNE.GIFT_EGGS, 'the first hen is saved beside the old progress, which is untouched (XP, house, coins)');
  // reload in the middle of everything: nothing is given twice
  await P.page.tap('#stockCollect'); await P.wait(() => __k.story.debug.W.stock.state().eggs === 2);
  await P.start(); m = await P.mem(); check(m.y.hens === 1 && m.y.nest === 0 && m.y.eggs === TUNE.GIFT_EGGS, 'after a reload: still one hen, the gift eggs were collected once (' + m.y.eggs + ' eggs, nest ' + m.y.nest + ')');
  await P.market(); const list = await P.ev(() => [0, 1, 2].map(i => ({ off: document.getElementById('order' + i).disabled, t: document.getElementById('orderLine' + i).textContent })));
  const egg = list.findIndex(o => /eggs/i.test(o.t)); check(egg >= 0 && !list[egg].off, 'the market shows three orders; the one for eggs can be filled: ' + list.map(o => o.t).join(' | '));
  await P.page.evaluate(TAB, 'order' + egg).then(() => P.page.tap('#order' + egg)); await P.wait(i => document.getElementById('order' + i).disabled, egg); const paid = (await P.mem()).f.coins;
  check(paid > 37 && (await P.save()).live.ord.done[egg] === 1, 'filling it pays ' + (paid - 37) + ' coins and is saved at once');
  await P.page.evaluate(TAB, 'order' + egg).then(() => P.page.tap('#order' + egg)); await P.ev(i => document.getElementById('order' + i).click(), egg); check((await P.mem()).f.coins === paid, 'tapping the filled order again pays nothing');
  await P.page.screenshot({ path: 'tests/out/eco-market.jpg', type: 'jpeg', quality: 75 });
  await P.start(); await P.market(); check(await P.ev(i => document.getElementById('order' + i).disabled, egg) && (await P.mem()).f.coins === paid, 'after a reload the order is still filled and the coins are the same');
  // sell, reload, sell
  await P.ev(() => { const W = __k.story.debug.W; W.stock.state().eggs = 5; W.farm.redraw(); }); await P.page.evaluate(TAB, 'sellEggs').then(() => P.page.tap('#sellEggs')); await P.wait(() => document.getElementById('sellEggs').disabled);
  const sold = (await P.mem()).f.coins; check(sold === paid + 5 * TUNE.EGG, 'five eggs sell for ' + 5 * TUNE.EGG);
  await P.start(); await P.market(); check((await P.mem()).y.eggs === 0 && (await P.mem()).f.coins === sold && await P.ev(() => document.getElementById('sellEggs').disabled), 'after a reload there are no eggs to sell again');
  // sheaves from the fields: 25 a day reach the basket, reload or not
  const got = await P.ev(() => __k.story.debug.W.farm.sheaves(40)); await P.start(); const more = await P.ev(() => __k.story.debug.W.farm.sheaves(40));
  check(got === SHEAF_DAY && more === 0, `sheaves cut in the fields: ${got} reach the basket today, ${more} more after a reload (the fields grow back on every load)`);
  // the clock set back: no new day, no eggs
  await P.ev(() => window.__skew(-3 * 86400000)); await P.start(); await P.market(); let m2 = await P.mem();
  check(await P.ev(i => document.getElementById('order' + i).disabled, egg) && m2.y.ord.d === D0 && await P.ev(() => __k.story.debug.W.farm.sheaves(5)) === 0, 'clock set back three days and reloaded: the same orders, the same sheaf count');
  check(m2.y.nest === 0 && m2.y.owe > 0, 'and the hens wait (nest ' + m2.y.nest + ')');
  // the clock set a year forward: one nest, one new day
  await P.ev(() => window.__skew(365 * 86400000)); await P.start(); m2 = await P.mem(); check(m2.y.nest <= TUNE.NEST[0] && m2.y.hens === 1, 'clock set a year ahead: the nest holds ' + m2.y.nest + ' eggs (it holds ' + TUNE.NEST[0] + '), the hen is well');
  await ctx.close(); }
{ // two tabs: the same nest is not collected twice, the same eggs not sold twice
  const ctx = await browser.createBrowserContext(), A = await phone(ctx, { farm: { coins: 0 }, live: { hens: 1, nest: 3, eggs: 4, t: Date.now(), seed: 7, ord: { d: D0, tier: 0, done: [1, 1, 1] } } }), B = await phone(ctx, null);
  for (const P of [A, B]) { await P.market(); await P.page.evaluate(TAB, 'sellEggs').then(() => P.page.tap('#sellEggs')); await P.wait(() => document.getElementById('sellEggs').disabled); await P.closeAll(); await P.at('hens', ['COLLECT']); await P.wait(() => __k.story.debug.W.stock.state().nest === 0); await P.market(); await P.page.evaluate(TAB, 'sellEggs').then(() => P.page.tap('#sellEggs')); await P.wait(() => document.getElementById('sellEggs').disabled); }
  const s = await A.save(); check(s.farm.coins === 7 * TUNE.EGG && s.live.eggs === 0 && s.live.nest === 0, `two tabs sold the same 4 eggs and collected the same 3: the save holds ${s.farm.coins} coins (${7 * TUNE.EGG} is one of each)`);
  await A.start(); check((await A.mem()).f.coins === 7 * TUNE.EGG, 'and the first tab, reloaded, agrees');
  await ctx.close(); }
{ // a broken save on the phone, zero coins, a save that cannot be written
  const ctx = await browser.createBrowserContext(), P = await phone(ctx, '{"farm":{"coins":-50,"stock":[null,"7",1e400],"plots":[{"kind":7},3],"tools":"all","reap":5},"live":{"hens":-3,"coop":"big","nest":1e99,"eggs":null,"ord":7,"water":"yes","t":-1}}');
  let m = await P.mem(); check(m.f.coins === 0 && m.y.hens === 0 && m.y.eggs === 0 && m.f.plots.length >= 1, 'a broken save loads: 0 coins, no hens, one plot');
  await P.at('hens', ['HENS']); await P.wait(() => document.getElementById('stockPanel')?.open && __k.story.debug.W.stock.state().hens === 1);
  check(await P.ev(() => document.getElementById('stockBuild').disabled && !document.getElementById('stockCollect').disabled), 'with zero coins Build is off and Collect is on');
  await P.ev(() => document.getElementById('stockBuild').click()); await P.page.tap('#stockBuild').catch(() => {}); m = await P.mem(); check(m.f.coins === 0 && m.y.coop === 0, 'tapping Build without coins changes nothing');
  await P.ev(() => { window.__set = Storage.prototype.setItem; Storage.prototype.setItem = function (k) { if (k === 'khuntau-meta') throw new Error('full'); return window.__set.apply(this, arguments); }; });
  await P.page.tap('#stockCollect'); await P.wait(() => /\S/.test(document.querySelector('#stockPanel output').textContent)); m = await P.mem();
  check(m.y.nest === TUNE.GIFT_EGGS && m.y.eggs === 0, 'the phone cannot save: the eggs stay in the nest and the sheet says so ("' + await P.ev(() => document.querySelector('#stockPanel output').textContent) + '")');
  await P.ev(() => { Storage.prototype.setItem = window.__set; }); await P.page.tap('#stockCollect'); await P.wait(() => __k.story.debug.W.stock.state().eggs === 2); check(true, 'and once it can, they are collected');
  await P.closeAll(); await P.market(); const off = await P.ev(() => ['buyHen', 'tool0', 'tool1', 'tool2', 'buyCart', 'expandPlot'].filter(id => !document.getElementById(id).disabled));
  check(!off.length, 'at the market with zero coins every purchase is off' + (off.length ? ': ' + off : '')); await P.ev(() => ['buyHen', 'tool0', 'tool1', 'tool2', 'buyCart'].forEach(id => document.getElementById(id).click()));
  m = await P.mem(); check(m.f.coins === 0 && m.f.tools === 0 && m.y.cart === 0 && m.y.hens === 1, 'and clicking them anyway buys nothing; coins stay 0');
  await ctx.close(); }
check(!logs.length, 'no script or shader errors ' + logs.join(' ').slice(0, 400));
await finish(browser);
