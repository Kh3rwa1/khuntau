// Solo ring timing, animal-specific marks and replay. Run against tests/serve.mjs.
import puppeteer from 'puppeteer';
import fs from 'node:fs';
import { check, finish, SW } from './check.mjs';
fs.mkdirSync('tests/out', { recursive: true });
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const page = await browser.newPage(), errors = [];
page.on('pageerror', e => errors.push(e.message));
const ev = (f, ...a) => page.evaluate(f, ...a);
const wait = (f, ...a) => page.waitForFunction(f, { timeout: 30000 }, ...a);
const shot = name => page.screenshot({ path: 'tests/out/marks-' + name + '.jpg', type: 'jpeg', quality: 86 });
const size = (width, height) => page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: width > height });
const load = async () => {
  await page.goto('http://127.0.0.1:8791/?debug&q=low', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), { timeout: 100000 });
  await ev(() => document.getElementById('quickBtn').click());
  await wait(() => __k.game.mode === 'play' && __k.story);
};
const cue = key => wait(k => document.getElementById('ringCue').dataset.step === k, key);
const results = () => wait(() => !document.getElementById('overScreen').hidden);
await size(390, 780);
await page.evaluateOnNewDocument(() => {
  localStorage.setItem('khuntau-played', '1');
  if (localStorage.getItem('testHindi')) localStorage.setItem('khuntau-lang', 'hi');
});
await load();
check(await ev(() => document.querySelectorAll('#leaveBtn').length === 1 && !!document.getElementById('leaveRoomBtn')), 'room and solo exits are separate controls');
await ev(() => {
  const {game:g, hs} = __k; hs.next = 999; g.t = 45; g.p.pos.set(3.2, 0, 4);
  g.b.pos.set(3.2, 0, -1); Object.assign(g.b, {state:'windup', t:4, dur:9, yaw:0});
});
await cue('wait'); await shot('windup');
await ev(() => { const b = __k.game.b; b.t = 0; b.dur = 8; b.feinted = true; });
await wait(() => Number(document.querySelector('#ringCue i').style.transform.slice(7, -1)) < 0.2);
check(await ev(() => !document.getElementById('rollBtn').classList.contains('dodgeNow')), 'a second windup after a feint does not prompt a roll');
await ev(() => {
  const {p,b} = __k.game;
  p.pos.set(0,0,2); b.dir.set(0,0,1); b.pos.set(0,0,-2.5);
  Object.assign(b, {state:'charge', dist:7, speed:8, hitDone:false, minD:99, hoof:1});
});
await cue('');
check(await ev(() => !document.getElementById('rollBtn').classList.contains('dodgeNow')), 'the post blocks a charge aimed at the player');
await ev(() => {
  const {p,b} = __k.game;
  p.pos.set(3.2,0,4); b.dir.set(0,0,1); b.pos.set(3.2,0,1.6);
  Object.assign(b, { state:'charge', dist:5, speed:1, hitDone:false, minD:99, hoof:1, provoked:true });
});
await cue('roll');
check(await ev(() => document.getElementById('rollBtn').classList.contains('dodgeNow')), 'a committed charge in reach highlights ROLL');
await ev(() => {
  const {game:g, closeCall} = __k;
  const b = g.b; b.hitDone = false; b.minD = 1.3; b.provoked = true; closeCall(b,g.p);
  b.pos.set(3,0,-3); b.state='recover'; b.dur=90; b.t=0; g.p.pos.set(0,0,4);
});
await cue('post');
await ev(() => { __k.game.p.pos.set(0,0,1); });
await cue('grab');
check(await ev(() => __k.game.runMarks === 2), 'a close dodge after bait earns one mark');
for (let n=1;n<=3;n++) {
  await wait(() => __k.game.p.state === 'free' && __k.game.pithaReady);
  await ev(() => { __k.input.grab = true; });
  await wait(n => __k.game.pitha === n, n);
  check(await ev(n => __k.game.runMarks === (n < 3 ? 3 : 7), n), 'pitha ' + n + ' gives exactly the earned marks');
}
await wait(() => __k.game.p.state === 'free');
await ev(() => __k.leaveRing());
await results();
check(await ev(() => __k.meta.ringMarks.brown.bits === 7 && __k.meta.ringMarks.brown.best === __k.game.score && document.querySelectorAll('.ringStamp.fresh').length === 3), 'three stamps on the result match the saved record');
for (const [w,h] of [[390,780],[780,390],[360,640],[640,360]]) {
  await size(w,h);
  await ev(async () => { await document.fonts.ready; for(let i=0;i<4;i++) await new Promise(requestAnimationFrame); });
  const layout = await ev(() => {
    const r = id => document.getElementById(id).getBoundingClientRect(), a = r('againBtn'), b = r('shareScoreBtn');
    const art = document.querySelector('.paintedBand').getBoundingClientRect();
    if (innerWidth > innerHeight && art.right > r('ringMarks').left) return false;
    return a.left >= 0 && a.bottom <= innerHeight && b.right <= innerWidth && a.right <= b.left && r('ringMarks').bottom <= a.top && document.getElementById('overScreen').scrollWidth <= innerWidth + 1;
  });
  check(layout, w+'x'+h+' replay and share fit above the fold, clear of the stamps'); await shot(w);
}
await page.focus('#boardName'); await page.keyboard.type('Bir Murmu');
check(await ev(() => __k.game.mode === 'over' && document.getElementById('boardName').value === 'Bir Murmu'), 'spaces in a board name never restart the round');
await page.keyboard.press('Enter');
await wait(() => document.getElementById('nameRow').hidden);
await ev(() => document.getElementById('againBtn').click());
check(await ev(() => __k.game.mode === 'play' && __k.game.runMarks === 0 && __k.meta.ringMarks.brown.bits === 7), 'replay clears only the current round');
await ev(() => { localStorage.setItem('testHindi','1'); });
await load();
await ev(async () => { await __k.setAnimal('white'); __k.startGame(); __k.game.b.dur=99; __k.gameOver(); });
await results();
check(await ev(() => __k.meta.ringMarks.brown.bits === 7 && __k.meta.ringMarks.white.bits === 0 && !document.querySelector('.ringStamp.won')), 'records survive reload and belong to one animal');
check(await ev(() => /[\u0900-\u097f]/.test(document.getElementById('nextMove').textContent)), 'next target uses Hindi');
await shot('hindi');
check(!errors.length,'no page errors '+errors.join(' | '));
await finish(browser);
