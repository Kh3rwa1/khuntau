// Exercise the real Keep my progress form and two different records on local Wrangler.
import puppeteer from 'puppeteer';
import { randomBytes } from 'node:crypto';
import { SW, check, finish, realErrors } from './check.mjs';
const base = 'http://127.0.0.1:8787';
const browser = await puppeteer.launch({ args: [...SW, '--no-sandbox','--mute-audio'], protocolTimeout: 180000 });
const page = await browser.newPage(), errors = [];
page.on('pageerror', e => errors.push(e.message));
page.setDefaultTimeout(120000);
await page.emulate({ viewport: { width: 780, height: 390, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' });
await page.evaluateOnNewDocument(() => {
  if (!localStorage.getItem('khuntau-best')) localStorage.setItem('khuntau-best', '28');
});
await page.goto(base + '/?debug&q=low', {waitUntil:'domcontentloaded'});
const ready = () => page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn));
await ready();
for (const score of [9, 41]) {
  const pid = randomBytes(8).toString('hex');
  const data = {best:score, xp:score * 10, name:'Test', shirt:1};
  const response = await fetch(base + '/api/save', {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({pid, data})});
  if (!response.ok) throw Error('save status ' + response.status);
  const {code} = await response.json();
  await page.tap('#moreBtn'); await page.tap('#keepBtn');
  await page.type('#restoreIn',code.toLowerCase());
  const reload = page.waitForNavigation({waitUntil:'domcontentloaded'});
  await page.tap('#restoreBtn');
  await reload;
  await ready();
  const state = await page.evaluate(() => ({ best:Number(localStorage.getItem('khuntau-best')), meta:JSON.parse(localStorage.getItem('khuntau-meta')) }));
  check(state.best === Math.max(28,score), 'restoring ' + score + ' keeps the higher score after reload, got ' + state.best);
  check(state.meta.pid === pid && state.meta.code === code && state.meta.xp === data.xp, 'restored identity and level survive outstanding saves');
}
check(!realErrors(errors).length, 'no recovery page errors ' + errors.join(', '));
await finish(browser);
