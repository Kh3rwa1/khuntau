// Real mixer, input, crowd, props and camera. Observe game frames instead of
// sampling after a wall-clock delay on software WebGL.
import puppeteer from 'puppeteer';
import { check, finish, realErrors, SW, phoneViewport } from './check.mjs';
const base = process.argv[2] || 'http://127.0.0.1:8791';
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio'] });
for (const reduced of [false, true]) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport(phoneViewport);
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }]);
  await page.evaluateOnNewDocument(() => localStorage.setItem('khuntau-played', '1'));
  await page.goto(base + '/?debug&q=low', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && __k.crowd.length, { timeout: 90000 });
  await page.evaluate(() => document.getElementById('quickBtn').click());
  await page.waitForFunction(() => __k.game.mode === 'play');
  const result = await page.evaluate(async () => {
    const { game, crowd, player, camera, hitPlayer, hs, handi } = __k;
    const { p, b } = game, c = crowd.find(c => c.wrap.visible && !c.busy);
    const home = c.root.position.clone(), out = c.home.clone().normalize();
    const toss = player.wrap.getObjectByName('hornToss');
    Object.assign(b, { state: 'watch', t: 0, dur: 99, speed: 14 });
    b.dir.copy(out); b.pos.copy(out).multiplyScalar(6);
    p.pos.copy(out).multiplyScalar(8);
    p.yaw = Math.atan2(-out.x, -out.z);
    // Just outside pickup distance, within the shockwave.
    Object.assign(hs, { on: true, life: 20 });
    handi.visible = true;
    handi.position.copy(out).multiplyScalar(10.5);
    handi.position.x += out.z * 1.9;
    handi.position.z -= out.x * 1.9;
    const normalFov = camera.fov;
    hitPlayer();
    const obs = { flip: p.impact.flip, rise: 0, jump: false, wobble: false, zoom: false };
    for (let frame = 0; frame < 240; frame++) {
      await new Promise(requestAnimationFrame);
      obs.rise = Math.max(obs.rise, toss.position.y);
      obs.jump ||= !!c.reaction?.jump && c.root.position.y > home.y;
      obs.wobble ||= Math.abs(handi.rotation.z) > .001;
      obs.zoom ||= camera.fov < normalFov - .01;
      if (p.state === 'free' && p.t > 1.45) break;
    }
    obs.recovered = p.state === 'free' && game.lives === 2 && !c.reaction &&
      c.root.position.distanceTo(home) < .001 && toss.position.length() === 0 && Math.abs(handi.rotation.z) < .001;
    return obs;
  });
  check(result.flip && result.recovered, 'strong hit costs one lamp, player and crowd recover ' + JSON.stringify(result));
  check(reduced ? !result.zoom && !result.rise && !result.jump && !result.wobble :
    result.zoom && result.rise > 2 && result.jump && result.wobble,
    reduced ? 'reduced motion suppresses toss, zoom, jump and pot wobble' : 'flip, lens response, nearest spectator jump and pot wobble');
  check(!realErrors(errors).length, 'no page errors ' + errors.join(' '));
  await ctx.close();
}
await finish(browser);
