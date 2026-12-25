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
  await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn) && __k.crowd.length, { timeout: 90000 });
  await page.evaluate(() => document.getElementById('quickBtn').click());
  await page.waitForFunction(() => __k.game.mode === 'play');
  if (reduced) check(await page.evaluate(()=>{
    const {player,story,game,THREE}=__k;
    const elbow=player.root.getObjectByName('LowerArmR'), q=elbow.quaternion.clone();
    const {state,t}=game.p;
    Object.assign(game.p,{state:'grab',t:.42});
    story.ringPose(.03,new THREE.Object3D());
    const same=q.equals(elbow.quaternion);
    story.restorePose();
    Object.assign(game.p,{state,t});
    return same;
  }),'reduced motion leaves the sampled grab pose untouched');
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
      { const F = __k.flames, d = F.items.map(u => Math.hypot(u.pos.x - p.pos.x, u.pos.z - p.pos.z)), near = d.indexOf(Math.min(...d)), far = d.indexOf(Math.max(...d));
        // how far under its own flicker a flame burns (the flicker is the game's own formula, so this does not depend on which frames are seen)
        const under = i => { const t = F.items[i].life; return .82 + Math.sin(t * 1.9) * .1 + Math.sin(t * 4.3) * .08 - F.al.array[i]; };
        if (F.shock) { obs.shock = true; d.forEach((x, i) => { if (x > 1.7) obs.dim = Math.max(obs.dim ?? 0, under(i)); }); /* beyond 1.6 m a running body does not reach a flame: only the landing's gust does */ } obs.far = Math.max(obs.far ?? 0, Math.abs(under(far))); obs.shocked = !!F.shock; }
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
  check(reduced ? !result.shock && result.far < 1e-4 : result.shock && result.dim > .05 && result.far < 1e-4 && !result.shocked,
    reduced ? 'reduced motion: the diyas burn on undisturbed' : 'the diyas round the landing gutter, the far side of the ring burns on, and the gust is over ' + JSON.stringify([result.dim, result.far]));
  // The windup is told by his body and by the arrow in front of him, and takes exactly as long as before.
  const wind = await page.evaluate(async () => {
    const { game, bull, scene, hs } = __k, { p, b } = game;
    hs.next = 999; game.charges = 5; game.slow = 0;
    p.state = 'free'; p.invuln = 0; p.pos.set(-4, 0, 7); p.vel.set(0, 0, 0);
    b.pos.set(-4, 0, -2); b.yaw = 0; b.feinted = true; // no feint: one plain windup
    await new Promise(requestAnimationFrame);
    const rest = bull.root.position.clone();
    Object.assign(b, { state: 'windup', t: 0, dur: 1 });
    const arrow = scene.getObjectByName('chargeWarning');
    if (!arrow?.isMesh || arrow.isInstancedMesh || arrow.geometry.type !== 'PlaneGeometry')
      throw new Error('Expected a single ground plane for the charge warning');
    arrow.geometry.computeBoundingBox();
    const obs = { back: 0, side: 0, bright: 0, front: arrow.geometry.boundingBox.max.z, behind: arrow.geometry.boundingBox.min.z, t0: game.t, pos: b.pos.toArray() };
    let last = 0;
    for (let i = 0; i < 400 && b.state === 'windup'; i++) {
      await new Promise(requestAnimationFrame);
      if (b.state !== 'windup') break;
      last = b.t;
      obs.back = Math.max(obs.back, rest.z - bull.root.position.z);
      obs.side = Math.max(obs.side, Math.abs(bull.root.position.x - rest.x));
      obs.bright = Math.max(obs.bright, arrow.material.opacity);
      obs.moved = b.pos.x !== obs.pos[0] || b.pos.z !== obs.pos[2];
    }
    obs.state = b.state; obs.last = last; obs.speed = b.speed;
    p.invuln = 9; // let him run past: only the model's return matters here
    for (let i = 0; i < 400 && (b.state === 'charge' || b.t < .5); i++) await new Promise(requestAnimationFrame);
    obs.rest = Math.hypot(bull.root.position.z - rest.z, bull.root.position.x - rest.x);
    return obs;
  });
  check(wind.state === 'charge' && wind.last <= 1 && wind.last > .9 && !wind.moved, 'the windup lasts its one second and he stays where he stood ' + JSON.stringify(wind));
  check(wind.front > .99 && wind.behind > -.01 && wind.bright > .6, 'the warning arrow lies in front of him and brightens');
  check(reduced ? wind.back === 0 && wind.side === 0 : wind.back > .25 && wind.back < .4 && wind.side > .003,
    reduced ? 'reduced motion: no drawing back, no quiver' : 'he draws back on his haunches and quivers before he comes');
  check(wind.rest < .01, 'his model is back in place after the charge');
  // A dodge is answered: sound, crowd and the player's own flourish, different the second time. Nothing moves or scores extra.
  const dodge = await page.evaluate(async () => {
    const { game, crowd, closeCall, input } = __k, { p, b } = game;
    const frames = async n => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); };
    const wait = async (f, n = 600) => { for (let i = 0; i < n && !f(); i++) await new Promise(requestAnimationFrame); return f(); };
    const out = { clips: [], sounds: [], crowd: [] };
    for (let round = 0; round < 2; round++) {
      Object.assign(b, { state: 'recover', t: 0, dur: 99, hitDone: false, minD: 1.2, provoked: false });
      b.pos.set(5, 0, 0); b.dir.set(1, 0, 0);
      p.state = 'free'; p.invuln = 0; p.pos.set(3, 0, 3); p.vel.set(0, 0, 0); input.x = input.y = 0;
      const score = game.score, at = p.pos.clone(), log = __sfxLog.length;
      for (const c of crowd) { c.play0 = c.play; c.said = 0; c.play = (...a) => { if (['Jump', 'Victory', 'RecieveHit'].includes(a[0])) c.said++; return c.play0(...a); }; }
      for (const c of crowd) c.wrap.visible = c.root.visible = true; // whoever the camera happens to cull this frame
      closeCall(b, p);
      out.scored = game.score - score;
      await wait(() => p.flair && p.flair.on);
      out.clips.push(__k.player.curName);
      await wait(() => crowd.filter(c => c.said).length >= 2, 240);
      out.crowd.push(crowd.filter(c => c.said).length);
      for (const c of crowd) c.play = c.play0;
      out.sounds.push(__sfxLog.slice(log).filter(k => ['pass', 'ooh', 'laugh'].includes(k)).join('+'));
      out.still = p.pos.distanceTo(at) < 1e-6;
      if (round) { input.y = -1; await wait(() => !p.flair); out.cancelled = !p.flair && __k.player.curName !== out.clips[1]; input.y = 0; }
      else { out.ended = await wait(() => !p.flair && __k.player.curName === 'Idle'); await frames(40); /* past the sound gates */ }
    }
    game.coach = { step: 3 }; p.flair = null; b.hitDone = false; b.minD = 1.2; b.state = 'recover';
    closeCall(b, p); out.coach = !p.flair; game.coach = null;
    return out;
  });
  check(dodge.scored === 1 && dodge.still, 'a close call still pays 1 and moves nobody');
  check(dodge.clips[0] && dodge.clips[1] && dodge.clips[0] !== dodge.clips[1] && dodge.clips.every(c => c !== 'Idle'), 'the player answers a dodge, differently the second time: ' + dodge.clips);
  check(dodge.sounds.every(s => s.includes('pass')) && dodge.crowd.every(n => n >= 2), 'his weight is heard going by and the crowd reacts: ' + dodge.sounds + ' / ' + dodge.crowd);
  check(dodge.ended && dodge.cancelled, 'the answer ends by itself, and at once when you move');
  check(dodge.coach, 'the taught round gets no flourish');
  check(!realErrors(errors).length, 'no page errors ' + errors.join(' '));
  await ctx.close();
}
await finish(browser);
