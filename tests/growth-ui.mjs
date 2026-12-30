// A returning player finishes the last two improvements in the market.
import puppeteer from 'puppeteer';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { SW, phoneViewport } from './check.mjs';
const TAB = id => { const p = document.getElementById(id)?.closest('#farmPanel .page[hidden]'); if (p) document.querySelectorAll('#farmPanel .ptabs button')[[...p.parentElement.querySelectorAll('.page')].indexOf(p)].click(); }; // the farm and the market show one page at a time: open the one this button is on
fs.mkdirSync('tests/out', { recursive: true });
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio'] });
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  await page.emulate({ viewport: phoneViewport, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' });
  await page.evaluateOnNewDocument(() => {
    if (localStorage.getItem('khuntau-meta')) return;
    const bond = { done: 2, hearts: 5 };
    localStorage.setItem('khuntau-meta', JSON.stringify({
      farm: { stock: [3, 0, 0], coins: 18 }, bonds: { gogo: bond, mala: bond, bini: bond }
    }));
    localStorage.setItem('khuntau-seen-tips', '1');
    localStorage.setItem('khuntau-set', JSON.stringify({ sky: 'Daylight' }));
    localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, w: 1, kh: 1, painted: [1,1,1], chosen: 1, oiled: 1, garland: 1 }));
  });
  const ev = (fn, ...args) => page.evaluate(fn, ...args);
  const wait = (fn, ...args) => page.waitForFunction(fn, { timeout: 120000 }, ...args);
  const shot = name => page.screenshot({ path: 'tests/out/growth-' + name + '.jpg', quality: 90 });
  async function visit() {
    await page.goto('http://127.0.0.1:8791/?debug&q=low', { waitUntil: 'domcontentloaded' });
    await wait(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn));
    await ev(() => document.getElementById('startBtn').click());
    await wait(() => __k.game.mode === 'story' && __k.story.debug.W.errands && __k.life);
    await ev(() => {
      const d = __k.story.debug;
      d.S.dlg = null; document.getElementById('dlg').hidden = true;
      window.by = (q, yaw, forward, side = 0) => {
        __k.game.p.pos.set(q.x + Math.sin(yaw) * forward + Math.cos(yaw) * side, 0, q.z + Math.cos(yaw) * forward - Math.sin(yaw) * side);
        d.S.camYaw = yaw; d.S.lookT = 1e8; __k.game.p.yaw = yaw + Math.PI; d.snapCam();
      };
    });
    await wait(() => __k.scene.getObjectByName('village-dogs')?.visible);
  }
  const levels = () => ev(() => ['garden', 'dogs', 'market', 'garland'].map(k => __k.scene.getObjectByName('village-' + k)?.userData.level || 0));
  const market = async () => {
    await ev(() => by(__k.story.debug.W.farm.sites[1], __k.market.rot, .85));
    await wait(() => __k.story.debug.S.near?.label === 'TRADE');
    await page.tap('#actBtn');
    await wait(() => document.getElementById('farmPanel')?.open);
  };
  await visit();
  assert.deepEqual(await levels(), [2, 3, 2, 0]);
  console.log('ok   old harvest and favour progress grows the village on first load');
  await market();
  assert(!await page.$('#dailyMaize'));
  await page.evaluate(TAB, 'expandPlot'); await page.tap('#expandPlot');
  // A full save store must not consume the crop, pay out or grow the stall.
  assert(await ev(() => {
    const original = Storage.prototype.setItem;
    try {
      Storage.prototype.setItem = () => { throw new Error('Full'); };
      document.getElementById('sell0').click();
    } finally { Storage.prototype.setItem = original; }
    const W = __k.story.debug.W, f = W.farm.state();
    return f.coins === 0 && f.stock[0] === 3 && !f.sold && W.errands.growth.total() === 8 &&
      document.querySelector('#farmPanel output').innerText.includes('Could not save');
  }));
  await page.evaluate(TAB, 'sell0'); await page.tap('#sell0');
  await wait(() => document.getElementById('dailyMaize'));
  await page.evaluate(TAB, 'dailyMaize'); await page.tap('#dailyMaize');
  await wait(() => document.getElementById('dailyMaize').disabled);
  await ev(() => window.__appBack());
  await wait(() => __k.scene.getObjectByName('village-garland')?.visible);
  assert.deepEqual(await levels(), [3, 3, 3, 1]);
  assert.equal(await ev(() => __k.scene.getObjectByName('village-garland').count), 8);
  console.log('ok   opening a plot and selling rice change two places and decorate every home');
  await ev(() => by(__k.story.debug.W.farm.sites[1], __k.market.rot, 2.7, 1.15));
  await shot('market');
  await ev(() => by(__k.houses[0], __k.houses[0].rot, __k.houses[0].d / 2 + 2.6, 1.2));
  await shot('garden');
  await ev(() => by(__k.life.dogPos[0], __k.life.dogPos[0].ry, 2, 1.1));
  await wait(() => __k.life.dogPos[0].near);
  await shot('dogs');
  await page.tap('#pauseBtn');
  await page.tap('#dirBtn');
  await page.tap('#neighbourBook');
  await page.tap('#showVillage');
  await wait(() => document.querySelectorAll('#friendBook [data-site]').length === 3);
  await shot('journal');
  assert(await ev(() => document.getElementById('showVillage').innerText.includes('9/9')));
  await page.tap('#friendBook [data-site=bini] button');
  await wait(() => !__k.game.menuOpen && __k.story.debug.W.farm.target()?.text === 'Produce market');
  console.log('ok   the journal points back to the upgraded market');
  await visit();
  assert.deepEqual(await levels(), [3, 3, 3, 1]);
  await market();
  assert(await ev(() => document.getElementById('dailyMaize').disabled && __k.meta.farm.seeds[1] === 1 && __k.meta.farm.coins === 9));
  assert.deepEqual(errors, []);
  console.log('ok   all improvements survive reload, including one daily seed and unchanged sale proceeds');
} finally { await browser.close(); }
