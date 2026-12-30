// Real village actions, one low-tier phone, one shared wallet.
import puppeteer from 'puppeteer';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { SW, phoneViewport } from './check.mjs';
const TAB = id => { const p = document.getElementById(id)?.closest('#farmPanel .page[hidden]'); if (p) document.querySelectorAll('#farmPanel .ptabs button')[[...p.parentElement.querySelectorAll('.page')].indexOf(p)].click(); }; // the farm and the market show one page at a time: open the one this button is on
fs.mkdirSync('tests/out', { recursive: true });
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio'] });
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.emulate({ viewport: phoneViewport, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' });
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('khuntau-seen-tips', '1');
    localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, w: 1, kh: 1, painted: [1,1,1], chosen: 1, oiled: 1, garland: 1 }));
  });
  const ev = (fn, ...args) => page.evaluate(fn, ...args);
  const wait = (fn, ...args) => page.waitForFunction(fn, { timeout: 90000 }, ...args);
  const shot = name => page.screenshot({ path: 'tests/out/errand-' + name + '.jpg', quality: 84 });
  const finishTalk = () => wait(() => { const s = __k.story.debug.S; if (s.dlg) document.getElementById('dlg').dispatchEvent(new PointerEvent('pointerdown')); return !s.dlg; });
  const saved = () => ev(() => JSON.parse(localStorage.getItem('khuntau-meta')));
  const press = async label => {
    await wait(l => __k.story.debug.S.near?.label === l, label);
    await page.tap('#actBtn');
  };
  await page.goto('http://127.0.0.1:8791/?debug&q=low', { waitUntil: 'domcontentloaded' });
  await wait(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn));
  await ev(() => document.getElementById('startBtn').click());
  await wait(() => __k.game.mode === 'story' && __k.story.debug.W.errands && __k.life);
  await ev(() => {
    const d = __k.story.debug;
    d.S.dlg = null; document.getElementById('dlg').hidden = true;
    window.stand = (at, dx = 1, dz = 0) => {
      __k.game.p.pos.set(at.x + dx, 0, at.z + dz);
      d.S.camYaw = Math.atan2(-dx, -dz);
      d.snapCam();
    };
    const carrier = __k.market.carrier;
    carrier.wait = 60;
    carrier.a.wrap.position.set(carrier.route[1][0], 0, carrier.route[1][1]);
    stand(carrier.a.wrap.position);
  });
  await wait(() => __k.story.debug.S.near?.text === 'Talk to the water carrier');
  await press('TALK');
  await wait(() => __k.story.debug.S.dlg?.speaker === __k.market.carrier.a);
  await shot('carrier');
  await finishTalk();
  assert.equal(await ev(() => __k.story.debug.W.farm.target().text), 'Village dogs');
  // a goat grazing beside the dog must not take the button from the bowl in your hands
  await ev(() => { const d = __k.life.dogPos[0], g = __k.life.goats[0]; stand(d, 1, .5); g.friend = 0; const o = g.p.clone(); window.__goat = setInterval(() => g.p.set(d.x + 1.6, 0, d.z + 1), 30); window.__goatHome = o; });
  await wait(() => { const g = __k.life.goats[0]; return g.p.distanceToSquared(__k.game.p.pos) < 2.4 && __k.story.debug.S.near; });
  assert.equal(await ev(() => __k.story.debug.S.near.label), 'GIVE');
  await ev(() => { clearInterval(__goat); __k.life.goats[0].p.copy(__goatHome); });
  await press('GIVE');
  await wait(() => __k.life.dogPos[0].happy > 0);
  assert.equal((await saved()).farm.coins, 3);
  await shot('dog');
  await press('PET');
  await wait(() => __k.story.debug.S.lock > 0);
  console.log('ok   the carrier sends you to the dogs, a drink pays once and petting is free');

  await ev(() => stand(__k.story.debug.W.farm.sites[1], 0, 0));
  await press('TRADE');
  await wait(() => document.getElementById('yardGrain'));
  await page.evaluate(TAB, 'talkBini'); await page.tap('#talkBini');
  await wait(() => __k.story.debug.S.dlg?.lines[0][0] === 'Maino');
  await finishTalk();
  await wait(() => __k.story.debug.W.farm.target()?.text === 'Yard chickens');
  await ev(() => {
    const c = __k.life.flock[0];
    c.p.set(0, 0, 17); c.w = 60; c.st = 'peck';
    stand(c.p, 0, 2.6);
  });
  await press('FEED');
  await wait(() => __k.life.flock.some(c => c.eating && c.st === 'peck'));
  assert.equal((await saved()).farm.coins, 6);
  await shot('chickens');
  assert((await saved()).bonds.bini.ready);
  await ev(() => stand(__k.story.debug.W.farm.sites[1], 0, 0));
  await press('TRADE');
  await wait(() => document.getElementById('farmPanel')?.open);
  await page.evaluate(TAB, 'talkBini'); await page.tap('#talkBini');
  await wait(() => __k.story.debug.S.dlg?.lines[1]?.[1].includes('sister'));
  await finishTalk();
  assert.equal((await saved()).bonds.bini.hearts, 3);
  console.log('ok   market grain leads to the flock, chickens stay and peck');

  await ev(() => {
    const [x,z] = __k.market.B(-2.65,3);
    stand({x,z}, 0, 0);
  });
  await press('WEIGH');
  await wait(() => document.getElementById('scalePanel')?.open);
  assert(await ev(() => document.getElementById('scalePack').disabled));
  await shot('scale');
  await page.tap('#scalePanel nav button');
  await page.tap('#scalePanel nav button');
  assert(await ev(() => document.querySelector('#scalePanel nav button').getAttribute('aria-pressed') === 'false'));
  for (let i = 0; i < 3; i++) {
    const target = await ev(() => parseInt(document.querySelector('#scalePanel text').textContent));
    for (let j = 0; j < 4; j++) if ((target / 100) & (1 << j)) await page.tap('#scalePanel nav button:nth-child(' + (j + 1) + ')');
    await wait(() => !document.getElementById('scalePack').disabled);
    if (i === 2) await shot('balanced');
    await page.tap('#scalePack');
  }
  await wait(() => !document.getElementById('scalePanel').open);
  const result = await saved();
  assert.equal(result.farm.coins, 12);
  assert.equal(result.errands.n, 7);
  assert(result.bonds.bini.ready && result.bonds.mala.ready);
  await page.tap('#pauseBtn');
  await page.tap('#dirBtn');
  await page.tap('#neighbourBook');
  await wait(() => document.getElementById('friendBook')?.open);
  await shot('neighbours');
  await page.tap('#showPeople');
  await wait(()=>document.querySelector('#friendBook [data-walker="2"]'));
  assert(await ev(()=>{
    const book=document.getElementById('friendBook');
    return book.innerText.includes('Salge') && book.innerText.includes('Supai') && book.scrollWidth<=book.clientWidth;
  }));
  await shot('people');
  await page.tap('#showFriends');
  assert(await ev(() => {
    const book = document.getElementById('friendBook');
    return book.scrollWidth <= book.clientWidth && book.querySelectorAll('section').length === 3 &&
      book.querySelector('[data-person=bini]').innerText.includes('Go back and talk');
  }));
  await page.tap('#showVillage');
  await wait(() => document.querySelector('#friendBook [data-site=mala]'));
  assert.deepEqual(await ev(() => __k.story.debug.W.errands.growth.places().map(p => p.level)), [0, 2, 1]);
  assert(await ev(() => {
    const book = document.getElementById('friendBook');
    return book.querySelector('#showVillage').innerText.includes('3/9') && book.querySelectorAll('.task button').length === 6 &&
      book.innerText.includes('Woven sleeping mats') && book.scrollWidth <= book.clientWidth;
  }));
  await shot('village');
  await page.tap('#showFriends');
  await page.tap('#friendBook [data-person=mala] button');
  await wait(() => !__k.game.menuOpen && __k.story.debug.W.farm.target()?.text === 'Dumni');
  console.log('ok   two villagers remember help and the journal leads back to the carrier');
  assert.equal(await ev(() => __k.story.debug.save.ch), 3);
  console.log('ok   only balanced orders can be packed, the third pays and story progress stays put');
  await ev(() => __k.story.setLang('hi'));
  await page.tap('#pauseBtn');
  await page.tap('#dirBtn');
  await page.tap('#neighbourBook');
  await wait(() => document.getElementById('friendBook')?.open);
  assert(await ev(() => !/[a-z]/i.test(document.getElementById('friendBook').innerText)));
  await page.tap('#showPeople');
  await wait(()=>document.querySelector('#friendBook [data-walker="2"]'));
  assert(await ev(()=>{
    const book=document.getElementById('friendBook');
    return book.innerText.includes('सालगे') && !/[a-z]/i.test(book.innerText) && book.scrollWidth<=book.clientWidth;
  }));
  await page.tap('#showVillage');
  await wait(() => document.querySelector('#friendBook [data-site=mala]'));
  await shot('village-hi');
  assert(await ev(() => {
    const book = document.getElementById('friendBook');
    return !/[a-z]/i.test(book.innerText) && book.scrollWidth <= book.clientWidth && window.__appBack() && !book.open && __k.game.menuOpen;
  }));
  await ev(() => { window.__appBack(); window.__appBack(); });
  await press('WEIGH');
  await wait(() => document.getElementById('scalePanel')?.open);
  await shot('scale-hi');
  assert(await ev(() => {
    const ui = document.getElementById('scalePanel');
    return !/[a-z]/i.test(ui.innerText) && ui.scrollWidth <= ui.clientWidth && window.__appBack() && !ui.open;
  }));
  assert.equal((await saved()).farm.coins, 12);
  assert.deepEqual(errors, []);
  console.log('ok   Hindi replay, back, no extra payment or page errors');
} finally { await browser.close(); }
