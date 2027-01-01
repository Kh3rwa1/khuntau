// The look and the sound of places (19 Dec): the River and Hill villages have their own things, each place its own haze;
// night lights lamps (one draw, nothing real-time), rain wets the ground and leaves puddles (one draw), the sun sinks at
// dusk; none of it in daylight or in the ring. Each place has its own sounds, steps sound of the ground, and the two rides
// sound like a motorcycle and a bicycle. Budget phone, held sideways; the sky is chosen in the pause menu as a player does,
// walking and riding are done with keys and the action button.
//   node tests/look2.mjs            (static server on 8791)      SLOW=90 node tests/look2.mjs   (about 9 frames a second)
import puppeteer from 'puppeteer';
import fs from 'fs'; import { check, finish, realErrors, SW } from './check.mjs';
fs.mkdirSync('tests/out', { recursive: true });
const browser = await puppeteer.launch({ protocolTimeout: 240000, args: [...SW, '--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(), logs = [];
page.on('pageerror', e => logs.push(e.message)); page.on('console', m => { if (/shader error|validate_status|error: 0:/i.test(m.text())) logs.push(m.text()); });
await page.emulate({ viewport: { width: 780, height: 390, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
if (process.env.SLOW) await page.evaluateOnNewDocument((ms) => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => raf(t => { const e = performance.now() + ms; while (performance.now() < e); cb(t); }); }, +process.env.SLOW);
await page.evaluateOnNewDocument(() => { window.G = () => __k.scene.getObjectByName('ground');
  const b = document.createElement.bind(document); new MutationObserver(() => { const s = document.getElementById('startBtn'); if (s && s.dataset.village === 'ready' && !window.__vilAt) window.__vilAt = performance.now(); }).observe(document, { subtree: true, attributes: true, childList: true }); });
await page.evaluateOnNewDocument(() => { localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); localStorage.setItem('khuntau-seen-tips', '1'); });
const ev = (f, ...a) => page.evaluate(f, ...a), until = (f, ms = 60000, ...a) => page.waitForFunction(f, { timeout: ms, polling: 50 }, ...a).then(() => true, () => false);
const frames = n => ev(async n => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); }, n);
const info = () => ev(() => ({ calls: __k.renderer.info.render.calls, tris: __k.renderer.info.render.triangles }));
const shot = name => page.screenshot({ path: `tests/out/look2-t-${name}.jpg`, type: 'jpeg', quality: 78 });
await page.goto('http://127.0.0.1:8791/?debug&test&q=low', { waitUntil: 'domcontentloaded' });
await until(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), 120000);
check(await ev(() => performance.getEntriesByType('resource').every(e => !/soundscape\.js|weather\.js/.test(e.name))), 'before PLAY neither the weather nor the sounds of places have been asked for');
await page.tap('#startBtn');
await until(() => __k.game.mode === 'story' && __k.story.debug.S.lock <= 0);
await until(() => __k.crowd.length > 0 && __k.murals, 90000);
const quiet = () => ev(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; const c = document.getElementById('dayCard'); if (c) c.hidden = true; });
const stand = (x, z, yaw, rel) => ev((x, z, yaw, rel) => { const d = __k.story.debug, p = __k.game.p; p.pos.set(x, 0, (rel ? d.W.routes.gate.z - 12 : 0) + z); p.vel.set(0, 0, 0); d.S.camYaw = yaw; d.snapCam(); }, x, z, yaw, rel);
// the sky, chosen as a player chooses it: pause, the Weather list, resume
const sky = async m => { await page.tap('#pauseBtn'); await page.waitForSelector('#skyMode', { visible: true }); await page.select('#skyMode', m); await ev(() => document.getElementById('resumeBtn').click());
  await until(m => __k.game.mode === 'story' && (m === 'Daylight' ? !__k.weather.night && !__k.weather.rain && __k.weather.mode === m : __k.weather.mode === m), 30000, m); await frames(4); };
const soaked = () => until(() => __k.weather.wet > 0.9, 120000); // the ground wets on the game's own clock
const go = async id => { await until(() => __k.story.debug.W.routes.canTravel(), 30000); await ev(id => __k.story.debug.W.routes.travel(id), id);
  await until(id => __k.story.area() === id && __k.story.debug.S.lock <= 0 && __k.story.debug.W.routes.built, 90000, id); await frames(6); };
const named = n => ev(n => { const m = __k.scene.getObjectByName(n); return m ? { visible: m.visible, count: m.count } : null; }, n);
// how bright the frame is, with a thing drawn and with it left out (same frame, same camera)
const lum = hide => ev(hide => { const m = hide && __k.scene.getObjectByName(hide), was = m && m.visible; if (m) m.visible = false; __k.draw(); if (m) m.visible = was;
  const c = document.createElement('canvas'); c.width = 78; c.height = 39; const x = c.getContext('2d'); x.drawImage(__k.renderer.domElement, 0, 0, 78, 39); const d = x.getImageData(0, 0, 78, 39).data; let s = 0;
  for (let i = 0; i < d.length; i += 4) s += 0.3 * d[i] + 0.55 * d[i + 1] + 0.15 * d[i + 2]; return s / (d.length / 4); }, hide);
await quiet();

// what the weather's own things cost in draw calls: the same frame drawn without them and with them. (19 Dec: comparing with a
// reading taken a minute earlier failed on the merged game, 72 against 69: villagers on their rounds had walked into view meanwhile.)
const cost = names => ev(names => { const ms = names.map(n => __k.scene.getObjectByName(n)).filter(Boolean), was = ms.map(m => m.visible);
  ms.forEach(m => m.visible = false); __k.draw(); const without = __k.renderer.info.render.calls; ms.forEach((m, i) => m.visible = was[i]); __k.draw(); return __k.renderer.info.render.calls - without; }, names);
// ---- 1. home, by day: the baseline the weather must give back
await stand(0, 13, 0); await frames(8);
const day = { ...(await info()), fog: await ev(() => ({ near: __k.scene.fog.near, far: __k.scene.fog.far, c: __k.scene.fog.color.getHex() })), ground: await ev(() => G().material.color.getHex()),
  sun: await ev(() => __k.sun.position.clone().sub(__k.sun.target.position).normalize().y), lum: await lum() };
check(!(await named('lamp light')) && !(await named('wet ground')), 'by day there is no lamp light and no wet ground in the scene');

// ---- 2. night: lamps
await sky('Night'); await until(() => __k.weather.lamps > 0, 20000); await frames(6);
{ const w = await ev(() => ({ lamps: __k.weather.lamps, houses: __k.houses.length, diyas: __k.flames.live, sunY: __k.weather.sunY })), l = await named('lamp light'), i = await info();
  check(l && l.visible && w.lamps === w.diyas, `night: a pool of light under each of the ${w.diyas} diyas of the ring, none at the ${w.houses} doors (Dulor, 19 Dec) (${w.lamps} lights)`);
  { const c = await cost(['lamp light']); check(c === 1, `night: the lamps are one draw call (${c}; ${i.calls} in all, by day ${day.calls})`); }
  const lit = await lum(), unlit = await lum('lamp light');
  check(lit > unlit + 0.4, `night: the frame is brighter with the lamps than without (${lit.toFixed(1)} against ${unlit.toFixed(1)})`);
  check(lit > 14 && lit < day.lum * 0.75, `night: dark, but you can see (brightness ${lit.toFixed(1)} of 255; by day ${day.lum.toFixed(1)})`);
  check(w.sunY > day.sun + 0.05, `night: the moon stands higher than the afternoon sun (${w.sunY.toFixed(2)} against ${day.sun.toFixed(2)})`);
  await shot('night-home'); }
// the Auto sky at dusk: the sun is lower, shadows longer (forecast is the weather's own clock: 148 s into the cycle is deep dusk)
{ const m = await import('../public/weather.js'), w = m.forecast(148, 'Auto'); check(w.dusk > 0.9 && m.forecast(20, 'Auto').dusk === 0 && m.forecast(200, 'Auto').night === 1, 'the Auto sky has its dusk and its night where they were'); }

// ---- 3. rain: wet ground, puddles, rings
await sky('Rain'); check(await soaked(), 'rain: the ground is soaked after a while'); await frames(6);
{ const w = await ev(() => ({ puddles: __k.weather.puddles, drops: __k.weather.drops, ground: G().material.color.getHex(), rough: G().material.roughness, lamps: __k.weather.lamps })), p = await named('wet ground'), i = await info();
  const dark = (a, b) => ((a >> 16) & 255) < ((b >> 16) & 255) && ((a >> 8) & 255) < ((b >> 8) & 255);
  check(p && p.visible && w.puddles > 14 && w.puddles <= 76, `rain: puddles and drop rings on the ground (${w.puddles}, one draw)`);
  check(dark(w.ground, day.ground) && (w.rough === undefined || w.rough < 1), `rain: the earth is darker (${w.ground.toString(16)} from ${day.ground.toString(16)})`);
  { const c = await cost(['rain', 'wet ground']); check(c >= 1 && c <= 2 && w.drops <= 420, `rain: the drops and the wet ground are two draw calls at most (${c}; ${i.calls} in all, by day ${day.calls}), ${w.drops} drops`); }
  check(w.lamps === 0, 'rain by day: no lamps are lit'); await shot('rain-home'); }

// ---- 4. the ring is always dry and bright, whatever sky is chosen
await sky('Thunderstorm'); await soaked();
await ev(() => __k.startGame()); await until(() => __k.game.mode === 'play' && __k.weather.mode === 'Daylight', 30000); await frames(5);
{ const w = await ev(() => ({ wet: __k.weather.wet, puddles: __k.weather.puddles, lamps: __k.weather.lamps, drops: __k.weather.drops, ground: G().material.color.getHex(), sunY: __k.weather.sunY, night: __k.weather.night,
    lamp: !!__k.scene.getObjectByName('lamp light')?.visible, pud: !!__k.scene.getObjectByName('wet ground')?.visible }));
  check(w.wet === 0 && !w.puddles && !w.lamps && !w.drops && !w.lamp && !w.pud && !w.night, 'the ring: dry ground, no puddles, no lamps, no rain, daylight');
  check(w.ground === day.ground && Math.abs(w.sunY - day.sun) < 0.001, 'the ring: the earth has its own colour and the sun its own height'); await shot('ring'); }
await page.keyboard.press('Escape'); await until(() => !document.getElementById('pauseScreen').hidden, 8000); await ev(() => document.getElementById('quitBtn').click());
await until(() => __k.game.mode !== 'play' && __k.game.mode !== 'paused', 10000);
if (await ev(() => __k.game.mode !== 'story')) { await ev(() => document.getElementById('startBtn').click()); }
await until(() => __k.game.mode === 'story' && __k.story.debug.S.lock <= 0); await quiet();

// ---- 5. back to daylight: everything is given back
await sky('Daylight'); await stand(0, 13, 0); await frames(8);
{ const now = { ...(await info()), fog: await ev(() => ({ near: __k.scene.fog.near, far: __k.scene.fog.far, c: __k.scene.fog.color.getHex() })), ground: await ev(() => G().material.color.getHex()), sun: await ev(() => __k.weather.sunY) };
  check(now.ground === day.ground && now.fog.near === day.fog.near && now.fog.far === day.fog.far && now.fog.c === day.fog.c && Math.abs(now.sun - day.sun) < 0.001, 'daylight again: the ground, the haze and the sun are as they were');
  { const c = await cost(['lamp light', 'rain', 'wet ground']); check(c <= 1, `daylight again: what the weather left behind costs ${c} draw call(s) (${now.calls} in all, were ${day.calls})`); } }

// ---- 6. the sounds of places are in, late, and the birds know the hour
check(await until(() => __k.soundscape, 60000), 'the sounds of places arrive after the village is up');
check(await ev(() => { const e = performance.getEntriesByType('resource').find(e => /soundscape\.js/.test(e.name)); return !!e && e.startTime > (window.__vilAt || 0); }), 'soundscape.js was asked for after the village was ready');
check(await ev(() => !!__k.audio.ctx && !!__k.audio.noise), 'sound is on (the first tap opened it)');
const heard = (n, ms = 60000) => until(n => (window.__sfxLog || []).includes(n), ms, n), clear = () => ev(() => { window.__sfxLog.length = 0; });
const tickTo = (f, n = 400) => ev(async (f, n) => { const ok = new Function('return ' + f)(); for (let i = 0; i < n && !ok(); i++) { __k.soundscape.tick(); await new Promise(requestAnimationFrame); } return ok(); }, f.toString(), n); // the slow tick, hurried
await clear(); await ev(() => { for (let i = 0; i < 6; i++) __k.soundscape.sfx.chirp(1); }); check(await ev(() => window.__sfxLog.includes('chirp')), 'by day the birds sing');
// steps: earth on the square, grass outside it (walked with the key a laptop player holds)
const walk = async (want, not) => { await clear(); await page.keyboard.down('w'); const ok = await heard(want, 60000); await page.keyboard.up('w'); const log = await ev(() => window.__sfxLog.slice());
  return ok && log.includes('step') && !not.some(n => log.includes(n)); };
// The houses and trees move between seeds. A blocked runner makes no heel contacts.
// Walk toward the square from beyond the gardens, leaving room for a full stride.
const grassX = await ev(() => {
  const clear = (x, p, r) => Math.hypot(p.x - x, p.z - Math.max(37, Math.min(42, p.z))) > r + 0.8;
  return [0, 3, -3, 6, -6, 9, -9, 12, -12].find(x =>
    __k.villageProps.every(p => clear(x, p, p.r)) &&
    __k.story.routine.dancers.every(c => !c.wrap.visible || clear(x, c.wrap.position, 0.35)));
});
if (grassX === undefined) throw new Error('No clear stretch for the grass footstep check');
await stand(grassX, 42, 0);
check(await walk('stepGrass', ['stepWet']), 'walking on the grass outside the square: a step and the grass');
await stand(3, 8, 0); await clear(); await page.keyboard.down('w'); await heard('step'); await frames(30); await page.keyboard.up('w');
check(await ev(() => window.__sfxLog.includes('step') && !window.__sfxLog.includes('stepGrass') && !window.__sfxLog.includes('stepWet')), 'walking on the ring\'s earth: a plain step');

// ---- 7. the River village: its own things, its haze, its water, its lamps
await go(3); await stand(-4, -6.5, 0.45, 1); await frames(8);
{ const r = await ev(() => ({ made: __k.story.debug.W.routes.made, boats: __k.story.debug.W.outdoors.boats.boats.filter(b => !b.lake).length, air: __k.scene.userData.air && { near: __k.scene.userData.air.near, far: __k.scene.userData.air.far }, far: __k.scene.fog.far, dist: __k.scene.userData.waterDist(__k.game.p.pos.x, __k.game.p.pos.z) })), i = await info();
  check(r.boats === 3 && r.made.palms === 10 && r.made.net === 1, 'River village: three boats, ten palms, a net drying on its frame');
  check(r.air && r.far === r.air.far && r.far < day.fog.far, `River village: its own haze (far ${r.far} m, at home ${day.fog.far})`);
  // 30 Dec: the land round the village is real and in the picture now (groves, paddy and stones as far as the haze), where there was
  // blank grass: +19 calls. Timed against the version before it (q=low, software WebGL): 73, 72, 81 ms a frame then, 78, 65, 78 now. Still under the home yard's 44.
  check(i.calls <= 42 && i.tris < 150000, `River village from the bank: ${i.calls} draw calls, ${i.tris} triangles (its own things alone: 21 and 77,000)`);
  check(r.dist > 0 && r.dist < 4, `standing ${r.dist.toFixed(1)} m from the water`);
  await clear(); check(await tickTo(() => __k.soundscape.state.water > 0.03 && __k.soundscape.state.beds.includes('river')), 'at the bank the river is heard running');
  const nearV = await ev(() => __k.soundscape.state.water); await stand(10, 12, 0, 1); await ev(() => __k.soundscape.tick()); const farV = await ev(() => __k.soundscape.state.water);
  check(farV > 0 && farV < nearV * 0.6, `the river is quieter away from the bank (${farV.toFixed(3)} against ${nearV.toFixed(3)})`);
  await stand(-4, -6.5, 0.45, 1); check(await tickTo(() => ['lap', 'moor', 'riverFish'].some(n => window.__sfxLog.includes(n)), 900), 'water laps, a boat creaks or a fish rises now and then');
  await shot('river'); }
await sky('Night'); await until(() => __k.weather.night > 0.5, 20000); await stand(5, -1, -0.5, 1); await frames(6);
{ const w = await ev(() => __k.weather.lamps), i = await info(); check(w === 0 && !(await ev(() => !!__k.scene.getObjectByName('lamp light')?.visible)), `River village at night: no lamps at its doors (${w} lights)`);
  check(i.calls <= 44, `River village at night: ${i.calls} draw calls`);
  await clear(); check(await tickTo(() => __k.soundscape.state.crickets > 0 && __k.soundscape.state.beds.includes('crickets')), 'night: crickets');
  await clear(); await ev(() => { for (let i = 0; i < 6; i++) __k.soundscape.sfx.chirp(1); }); check(await ev(() => !window.__sfxLog.includes('chirp')), 'night: the day birds are silent');
  await shot('river-night'); }
await sky('Rain'); await soaked(); await stand(3, 4, 2.2, 1); await frames(4);
{ check(await walk('stepWet', ['stepGrass']), 'rain: steps on wet ground'); const w = await ev(() => __k.weather.puddles); check(w > 14, `River village in rain: puddles before the doors and on the square (${w})`);
  await clear(); check(await tickTo(() => window.__sfxLog.includes('drip')), 'rain: water drips from the eaves'); await shot('river-rain'); }
await sky('Daylight');

// ---- 8. the Hill village
await go(4); await stand(0, 9, 0, 1); await frames(8);
{ const r = await ev(() => ({ made: __k.story.debug.W.routes.made, far: __k.scene.fog.far, water: __k.scene.userData.waterDist })), i = await info();
  check(r.made.crags === 7 && r.made.piers === 2 && r.made.stair === 1, 'Hill village: crags on the steps, stone gate piers, a stone stair');
  check(r.far < day.fog.far && !r.water, `Hill village: a nearer haze (far ${r.far} m) and no river`);
  // 30 Dec: the valley is in the picture here too (+6); and a villager who walks into it is one more call and up to 15,000 triangles
  check(i.calls <= 30 && i.tris < 110000, `Hill village from the gate: ${i.calls} draw calls, ${i.tris} triangles (its own things alone: 20 and 73,000)`);
  await clear(); check(await tickTo(() => __k.soundscape.state.gust > 0.02 && __k.soundscape.state.water === 0 && __k.soundscape.state.beds.includes('wind')), 'on the hill the wind is heard, the river is not');
  check(await tickTo(() => ['caw', 'birdcall', 'rustle', 'cowbell'].some(n => window.__sfxLog.includes(n)), 900), 'a crow, a bird in the sal, leaves or a far bell now and then');
  await shot('hill'); }
await sky('Night'); await until(() => __k.weather.night > 0.5, 20000); await stand(4, -2, 0.6, 1); await frames(6);
{ const w = await ev(() => __k.weather.lamps); check(w === 0, `Hill village at night: no lamps at its doors (${w} lights)`); await shot('hill-night'); }
await sky('Daylight');
await go(1); await frames(6);
check(await ev(() => !__k.scene.userData.air && __k.scene.fog.far === 165 && !__k.scene.userData.lampsAt && !__k.scene.userData.waterDist), 'home again: the home village\'s own haze');
await ev(() => __k.soundscape.tick()); check(await ev(() => __k.soundscape.state.water === 0 && __k.soundscape.state.gust === 0), 'home again: no river and no hill wind are heard');

// ---- 9. the rides: an engine, a bicycle
const act = () => ev(() => document.getElementById('actBtn').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
const label = n => until(n => __k.story.debug.S.label === n, 30000, n);
const ride = async i => { await ev(i => { const d = __k.story.debug, v = d.W.rides.fleet[i], p = __k.game.p; p.pos.copy(v.mesh.position); p.vel.set(0, 0, 0); }, i); await until(() => __k.story.debug.S.lock <= 0);
  await label(i ? 'MOTO' : 'CYCLE'); await clear(); await act(); await label('PARK');
  // Parked bikes now block the other ride. Use opposite sides of the ring
  // for the sound checks. physics-ui.mjs tests a collision in the same lane.
  await ev(i => { const p = __k.game.p; p.pos.set(0, 0, i ? -8 : 8); p.yaw = Math.PI / 2; }, i); };
await ride(1);
check(await until(() => __k.story.debug.W.rides.sound?.kind === 'motor', 30000) && await heard('engineStart'), 'motorcycle: the engine starts when you get on');
await frames(8); const idle = await ev(() => ({ ...__k.story.debug.W.rides.sound }));
await page.keyboard.down('w'); await until(() => __k.story.debug.W.rides.current.speed > 3.2, 30000); const fast = await ev(() => ({ ...__k.story.debug.W.rides.sound })); await page.keyboard.up('w');
check(idle.hz > 12 && idle.hz < 18 && idle.gain > 0.05 && fast.hz > idle.hz + 10 && fast.gain > idle.gain, `motorcycle: it idles (${idle.hz.toFixed(0)} Hz) and the note climbs with the speed (${fast.hz.toFixed(0)} Hz)`);
await page.keyboard.down('Space'); await until(() => __k.story.debug.W.rides.current.speed === 0, 30000); await page.keyboard.up('Space');
await page.tap('#pauseBtn'); await until(() => !document.getElementById('pauseScreen').hidden, 8000);
check(await until(() => __k.story.debug.W.rides.sound.gain === 0, 8000), 'motorcycle: the engine is not heard in the pause menu');
await ev(() => document.getElementById('resumeBtn').click()); await until(() => __k.game.mode === 'story' && __k.story.debug.W.rides.sound.gain > 0, 15000);
await page.keyboard.press('e'); await until(() => !__k.story.debug.W.rides.current, 30000);
check(await heard('engineStop', 5000) && await ev(() => __k.story.debug.W.rides.sound.kind === ''), 'motorcycle: the engine stops when you park');
await ride(0);
check(await until(() => __k.story.debug.W.rides.sound.kind === 'cycle', 15000) && await heard('bikeRoll', 5000), 'bicycle: no engine, the tyres');
await page.keyboard.down('w'); check(await until(() => __k.story.debug.W.rides.current.speed > 3, 30000), 'bicycle reaches coasting speed'); await page.keyboard.up('w');
check(await until(() => __k.story.debug.W.rides.sound.ticks > 3, 20000), 'bicycle: the freewheel ticks while you coast');
await ev(() => { const p = __k.game.p; p.pos.set(0, 0, 8); p.yaw = Math.PI / 2; }); await page.keyboard.down('w'); check(await until(() => __k.story.debug.W.rides.current.speed > 3.4, 30000), 'bicycle reaches braking speed'); await page.keyboard.up('w');
await page.keyboard.down('Space'); check(await heard('brakeSqueal', 10000), 'bicycle: the brake squeals'); await until(() => __k.story.debug.W.rides.current.speed === 0, 30000); await page.keyboard.up('Space');
await page.keyboard.press('e'); await until(() => !__k.story.debug.W.rides.current, 30000);

check(!realErrors(logs).length && await ev(() => !__k.story.err), 'no page errors, every shader compiled ' + realErrors(logs).join(' | '));
await finish(browser);
