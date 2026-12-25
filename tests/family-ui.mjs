// Walk through a family story with real phone controls and a simulated calendar.
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SW, phoneViewport } from './check.mjs';
const TAB = id => { const p = document.getElementById(id)?.closest('#farmPanel .page[hidden]'); if (p) document.querySelectorAll('#farmPanel .ptabs button')[[...p.parentElement.querySelectorAll('.page')].indexOf(p)].click(); }; // the farm and the market show one page at a time: open the one this button is on
fs.mkdirSync('tests/out', { recursive: true });
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio'] });
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e.stack); });
  const ev = (f, ...args) => page.evaluate(f, ...args);
  const wait = (f, ...args) => page.waitForFunction(f, { timeout: 90000 }, ...args);
  const tap = async sel => { await page.waitForSelector(sel, { visible: true, timeout: 40000 }); await page.tap(sel); };
  const shot = name => page.screenshot({ path: 'tests/out/family-' + name + '.jpg', quality: 92 });
  const stage = () => ev(() => JSON.parse(localStorage.getItem('khuntau-meta')).family?.bini?.stage);
  const tomorrow = () => ev(() => { localStorage.testDate = Number(localStorage.testDate) + 1; });
  const advance = async () => {
    await ev(() => { d.S.dlg.t -= 1; });
    await page.keyboard.press('Enter');
  };
  const finish = async () => {
    for (let i = 0; i < 8 && await ev(() => !!d.S.dlg); i++) await advance();
    assert(!await ev(() => !!d.S.dlg));
  };
  const last = async () => {
    await wait(() => !!d.S.dlg);
    while (await ev(() => d.S.dlg.i < d.S.dlg.lines.length - 1)) await advance();
  };
  const choose = async n => tap('#dlgChoices button:nth-child(' + n + ')');
  const act = async label => {
    await wait(l => d.S.near?.label === l, label);
    await tap('#actBtn');
  };
  async function visit() {
    await page.goto('http://127.0.0.1:8791/?debug&q=low', { waitUntil: 'domcontentloaded' });
    await wait(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn));
    await tap('#startBtn');
    await wait(() => __k.game.mode === 'story' && __k.story.debug.W.errands && __k.story.debug.W.visits && __k.life);
    await ev(() => {
      const d = __k.story.debug, p = __k.game.p.pos;
      d.S.dlg = null; document.getElementById('dlg').hidden = true;
      Object.assign(window, { d, p, stand: q => { p.copy(q); d.collide(p); d.snapCam(); } });
    });
    await wait(() => d.S.lock <= 0);
  }
  const bini = async () => {
    await ev(() => stand(d.W.farm.sites[1]));
    await act('TRADE'); await page.waitForFunction(id => document.getElementById(id), {}, 'talkBini'); await page.evaluate(TAB, 'talkBini'); await tap('#talkBini'); await last(); await choose(1);
  };
  const rupi = async () => {
    await ev(() => {
      const [x, z] = __k.market.B(-2.65,3);
      p.set(x, 0, z); d.snapCam();
    });
    await act('WEIGH'); await tap('#talkRupi'); await last(); await choose(1);
  };
  await page.setViewport(phoneViewport);
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('khuntau-seen-tips','1');
    localStorage.testDate ||= 1;
    Date.now = () => new Date(2026, 1, Number(localStorage.testDate), 12).getTime();
    if (!localStorage.getItem('khuntau-story')) localStorage.setItem('khuntau-story',JSON.stringify({
      ch:3, w:1, kh:1, painted:[1,1,1], chosen:1, oiled:1, garland:1
    }));
  });
  await visit(); await bini();
  await wait(() => document.querySelectorAll('#dlgChoices button').length === 2);
  await shot('promise');
  await finish();
  assert.equal(await stage(), undefined, 'leaving the conversation made no promise');
  await bini(); await choose(2);
  assert.equal(await stage(), 'pledge');
  await finish();
  await wait(() => document.getElementById('objText').innerText === 'Pitha kitchen');
  await ev(() => stand(d.W.visits.places().find(a => a.type === 'kitchen').pos));
  await act('ENTER');
  await wait(() => d.W.visits.active && d.S.lock <= 0);
  await ev(() => { p.x = -1.62; p.z = -.08; });
  await act('SERVE');
  await wait(() => __k.meta.family.bini.stage === 'kept');
  assert.equal(await stage(), 'kept');
  console.log('ok   Maino remembers the actual meal prepared in the kitchen');
  await tomorrow(); await visit(); await rupi();
  await wait(() => document.getElementById('dlgText').innerText.includes('quiet meal'));
  await shot('hear-rupi');
  await page.keyboard.press('Digit2');
  assert.equal(await stage(), 'rift');
  await finish();
  await tomorrow(); await rupi(); await choose(1); await finish();
  assert.equal(await stage(), 'invite');
  await tomorrow(); await bini();
  await wait(() => document.getElementById('dlgText').innerText.includes('sit down'));
  await choose(1);
  assert.equal(await stage(), 'done');
  await shot('celebration'); await finish();
  console.log('ok   Rupi disagrees, accepts an apology and joins the sisters’ supper');
  await visit();
  assert(await ev(() => d.W.room.getObjectByName('family-bini')?.visible));
  await ev(() => d.enterHouse());
  await wait(() => d.S.inside && d.S.lock <= 0);
  // The portrait camera follows the player. Walk over from the door so
  // the saved patch above the bed is in the screenshot on narrow phones.
  await ev(() => { p.x = -2.55; d.snapCam(); });
  await shot('keepsake');
  await ev(() => d.leaveHouse());
  await wait(() => !d.S.inside && d.S.lock <= 0);
  await ev(() => __k.story.setLang('hi'));
  await tap('#pauseBtn'); await tap('#dirBtn'); await tap('#neighbourBook'); await tap('#showFamily');
  await wait(() => document.querySelectorAll('#friendBook [data-family]').length === 3);
  await shot('journal-hi');
  assert(await ev(() => {
    const el = document.getElementById('friendBook');
    return el.scrollWidth <= el.clientWidth && !/[a-z]/i.test(el.innerText) && el.innerText.includes('पीठे की थाली');
  }));
  assert.deepEqual(errors, []);
  console.log('ok   keepsake and Hindi journal survive reload');
} finally { await browser.close(); }
