// The open land (30 Dec, Dulor: 'transparent wall which is backing up again and again'). Every metre of the valley is tried,
// from the home village to behind the Hill village: wherever a step is refused there must be something to see at that
// spot (a hill, water, a trunk, a wall, a fence, somebody). Then the places are walked and ridden for real.
// Run: node tests/openland.mjs   MAP=1 prints the land as a map
import puppeteer from 'puppeteer'; import fs from 'node:fs'; import { SW, check, finish, realErrors } from './check.mjs';
fs.mkdirSync('tests/out', { recursive: true });
const b = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const page = await b.newPage(), logs = [];
page.on('pageerror', e => logs.push('ERR ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) logs.push('CON ' + m.text().slice(0, 200)); });
await page.setViewport({ width: 832, height: 384, isMobile: true, hasTouch: true, isLandscape: true });
await page.evaluateOnNewDocument(() => { localStorage.setItem('khuntau-seen-tips', '1'); localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); });
await page.goto('http://127.0.0.1:8791/?debug&q=' + (process.env.Q || 'low')); await page.waitForFunction(() => window.__k && document.getElementById('startBtn').dataset.village === 'ready' && __k.drawn, { timeout: 60000 });
await page.evaluate(() => document.getElementById('startBtn').click());
await page.waitForFunction(() => __k.game.mode === 'story' && !__k.story.debug.W.routes.stub, { timeout: 60000 });
await page.evaluate(() => { const { S } = __k.story.debug; S.dlg = null; document.getElementById('dlg').hidden = true; S.lock = 0; });
// see every village once, so that everything is built
// Wait for each destination before leaving it. A fixed delay could skip a
// whole village on a slow software renderer.
for (const [x, z, name] of [[-24,-112,'Lakeside farm'],[0,-300,'River village'],[0,-760,'Hill village']]) {
  await page.evaluate((x,z)=>__k.game.p.pos.set(x,0,z),x,z);
  await page.waitForFunction(name=>__k.story.debug.W.routes.landBuilt && __k.scene.children.some(o=>o.name===name),{timeout:60000},name);
}
await page.waitForFunction(() => ['River village', 'Hill village', 'Lakeside farm'].every(n => __k.scene.children.some(o => o.name === n)), { timeout: 60000 });
await page.waitForFunction(() => { const n = __k.scene.children.filter(o => /River village|Hill village/.test(o.name)).map(o => o.children.length).join(); const same = window.__n === n; window.__n = n; return same; }, { polling: 1500, timeout: 60000 });
const map = await page.evaluate(() => {
  const { scene, THREE: T, story, game } = __k, { collide, W } = story.debug, X0 = -150, Z0 = -1000, CELL = .25, NX = 1200, NZ = 4480, seen = new Uint8Array(NX * NZ);
  const mark = (x, z, v) => { const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL); if (i >= 0 && j >= 0 && i < NX && j < NZ) seen[j * NX + i] |= v; };
  const a = new T.Vector3(), c = new T.Vector3(), d = new T.Vector3(), im = new T.Matrix4(), m = new T.Matrix4();
  // everything you could see between the ankles and the head, put on a map in squares of 25 cm (1 = a thing, 2 = water)
  const tri = (A, B, C, v) => { const lo = Math.min(A.y, B.y, C.y), hi = Math.max(A.y, B.y, C.y); if (v === 1 && (hi < .14 || lo > 1.8)) return;
    const n = Math.min(400, Math.ceil(Math.max(Math.hypot(B.x - A.x, B.z - A.z, B.y - A.y), Math.hypot(C.x - A.x, C.z - A.z, C.y - A.y), Math.hypot(C.x - B.x, C.z - B.z, C.y - B.y)) / .22)) || 1;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, w = j / n, y = A.y + (B.y - A.y) * u + (C.y - A.y) * w; if (v === 1 && (y < .14 || y > 1.8)) continue; mark(A.x + (B.x - A.x) * u + (C.x - A.x) * w, A.z + (B.z - A.z) * u + (C.z - A.z) * w, v); } };
  scene.updateMatrixWorld(true); const names = {};
  scene.traverse(o => { if (!o.isMesh || !o.geometry?.attributes.position || o.material?.type === 'ShaderMaterial' || o.userData.grass || o.userData.leaves || o.name === 'open grass') return;
    if (o.isSkinnedMesh) { o.skeleton.bones.forEach(b => { a.setFromMatrixPosition(b.matrixWorld); if (a.y > 0 && a.y < 2) mark(a.x, a.z, 1); }); return; }
    if (o.isInstancedMesh && (o.count > 700 || o.geometry.attributes.position.count > 6000)) return;
    const water = o.name === 'river' || o.material === scene.userData.waterMat || o.material === W.water.material || o.parent?.name === 'Lakeside farm' && o.material === scene.userData.waterMat, g = o.geometry, p = g.attributes.position, ix = o.name === 'villageGrove' ? null : g.index?.array /* on budget phones its list holds only the trees in view */, n = ix ? ix.length : p.count;
    for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) { m.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(k, im); m.multiply(im); } if (m.elements[13] < -15) return;
      for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, ix ? ix[i] : i).applyMatrix4(m); c.fromBufferAttribute(p, ix ? ix[i + 1] : i + 1).applyMatrix4(m); d.fromBufferAttribute(p, ix ? ix[i + 2] : i + 2).applyMatrix4(m); tri(a, c, d, water ? 2 : 1); } } });
  // people and animals that walk about: where they stand now
  const near = (x, z, r) => { const R = Math.ceil(r / CELL), i0 = Math.floor((x - X0) / CELL), j0 = Math.floor((z - Z0) / CELL); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= R * R) { const q = (j0 + j) * NX + i0 + i; if (seen[q]) return seen[q]; } return 0; };
  window.__near = near;
  // flood the land from the ring's edge in steps of a metre, the way feet go
  game.p.pos.set(0, 0, 16); const S = 1, W2 = 300, H2 = 1120, state = new Uint8Array(W2 * H2), q = new T.Vector3(), at = (i, j) => [X0 + i + .5, Z0 + j + .5], id = (x, z) => [Math.floor(x - X0), Math.floor(z - Z0)];
  const list = [], start = id(14.5, 14.5); state[start[1] * W2 + start[0]] = 1; list.push(start); const bad = []; let free = 0, stops = 0, far = [1e9, -1e9, 1e9, -1e9];
  const t0 = performance.now();
  while (list.length) { const [i, j] = list.pop(), [x, z] = at(i, j); free++; far = [Math.min(far[0], x), Math.max(far[1], x), Math.min(far[2], z), Math.max(far[3], z)];
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = i + di, k = j + dj; if (n < 0 || k < 0 || n >= W2 || k >= H2) continue; const key = k * W2 + n; if (state[key] === 1) continue; const [u, v] = at(n, k);
      let ok = true, bx = 0, bz = 0; for (let t = .25; t <= 1; t += .25) { q.set(x + di * t, 0, z + dj * t); bx = q.x; bz = q.z; collide(q, undefined, 0, true); if (Math.hypot(q.x - bx, q.z - bz) > .02) { ok = false; break; } }
      if (ok) { state[key] = 1; list.push([n, k]); } else { stops++; if (!near(bx, bz, 1.05)) bad.push([+bx.toFixed(1), +bz.toFixed(1), +Math.hypot(q.x - bx, q.z - bz).toFixed(2)]); state[key] ||= 2; } } }
  let ascii = ''; for (let j = 0; j < H2; j += 8) { for (let i = 0; i < W2; i += 4) { let f = 0, s = 0; for (let a = 0; a < 8; a++) for (let c = 0; c < 4; c++) { const v = state[(j + a) * W2 + i + c]; if (v === 1) f++; else if (v === 2) s++; } ascii += f > 24 ? '.' : f ? ',' : s ? '#' : ' '; } ascii += '\n'; }
  const reached = (x, z) => { const [i, j] = id(x, z); return state[j * W2 + i] === 1; };
  return { free, stops, bad: bad.length, sample: bad.filter((_, i) => i % Math.ceil(bad.length / 60) === 0), all: bad, far, ascii, ms: Math.round(performance.now() - t0), places: { river: reached(.5, -414.5), hill: reached(.5, -834.5), lake: reached(-34.5, -112.5), west: reached(-80.5, -200.5), east: reached(80.5, -200.5), south: reached(.5, 80.5) } }; });
fs.writeFileSync('tests/out/openland.json', JSON.stringify(map.all)); if (process.env.MAP) console.log(map.ascii);
console.log('stops with nothing to see', JSON.stringify(map.sample));
check(map.free > 100000, `one open land: ${map.free} square metres can be walked, in ${map.ms} ms (x ${map.far[0]}..${map.far[1]}, z ${map.far[2]}..${map.far[3]})`);
check(Object.values(map.places).every(Boolean), 'every place is reached on foot from the ring ' + JSON.stringify(map.places));
check(map.bad === 0, `whatever stops you is there to be seen (${map.stops} stops, ${map.bad} with nothing in sight)`);
// ---- for real: a stick held down, a motorcycle at full speed. Nothing pushes you back on open ground.
const real = await page.evaluate(() => { const { story, game, input, player } = __k, { S, W, snapCam } = story.debug, p = game.p, near = window.__near, out = {};
  const step = () => { story.restorePose(); story.update(.05); player.mixer.update(.05); story.riderPose(); story.finishPose(.05); };
  const put = (x, z) => { p.pos.set(x, 0, z); p.vel.set(0, 0, 0); input.x = input.y = 0; Object.assign(S, { lock: 0, dlg: null, dayCard: false, inside: false, mode: 'walk' }); };
  // walk toward a spot, the stick turned as a thumb would: how far off you end, and the worst step backwards
  const walk = (x, z, n = 700) => { let back = 0, near0 = 9e9; for (let i = 0; i < n; i++) { const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz); if (d < .6) break; near0 = Math.min(near0, d);
      S.camYaw = Math.atan2(-dx, -dz); snapCam(); input.y = -1; input.x = 0; const ax = p.pos.x, az = p.pos.z; step(); back = Math.max(back, -((p.pos.x - ax) * dx + (p.pos.z - az) * dz) / d); }
    input.x = input.y = 0; return { off: +Math.hypot(x - p.pos.x, z - p.pos.z).toFixed(1), back: +back.toFixed(2), area: story.area() }; };
  put(30, -24); out.fields = walk(74, -44);                                   // out of the home village through its fields, no road
  put(28, -401); out.riverEast = walk(8, -414); out.leaveEast = walk(30, -405); // into and out of the River village where there is no gate
  put(34, -836); out.hillEast = walk(12, -834); out.hillOut = walk(30, -800);
  put(-3.3, -426.5); p.pos.z = -427; out.jetty = walk(-3.3, -432.6); out.jettyZ = +p.pos.z.toFixed(1); out.jettyEnd = (walk(-3.3, -440, 60), +p.pos.z.toFixed(1));
  // the Hill village: up the stair, along the step, off its edge
  put(-1.2, -856); step(); step(); walk(-1.2, -859.7); out.up = +p.pos.y.toFixed(2); walk(12, -860.5); out.along = [+p.pos.x.toFixed(1), +p.pos.y.toFixed(2)]; let high = 0; for (let i = 0; i < 40; i++) { S.camYaw = Math.PI; snapCam(); input.y = -1; step(); high = Math.max(high, S.jy || 0); } input.y = 0; for (let i = 0; i < 20; i++) step(); out.off = [+p.pos.z.toFixed(1), +p.pos.y.toFixed(2), +high.toFixed(2), S.jy || 0];
  // the hills: you are told once, and you slide along them
  document.getElementById('hint').textContent = ''; put(70, -200); walk(150, -200, 500); out.hill = { x: +p.pos.x.toFixed(1), h: +__k.land.height(p.pos.x + .6, p.pos.z).toFixed(2), said: document.getElementById('hint').textContent };
  // the river from the bank
  put(40, -412); walk(40, -470, 260); out.bank = +(W.routes.water.at(p.pos.x, p.pos.z)[0] - W.routes.water.half).toFixed(2); // from the water's edge: the stream winds
  // the motorcycle over the grass in 16 directions from four places: every time it is thrown back something is there
  const v = W.rides.fleet.find(v => v.motor); let runs = 0, metres = 0, bumps = 0, blind = [];
  for (const [x, z] of [[40, -110], [-40, -230], [20, -560], [-30, -700]]) for (let k = 0; k < 16; k++) { put(x, z); p.yaw = k * Math.PI / 8; v.mesh.position.copy(p.pos); v.mesh.rotation.y = p.yaw; v.speed = 0; W.rides.action(p.pos)?.go(); if (W.rides.current !== v) { blind.push(['no ride', x, z]); continue; } runs++;
    input.x = 0; input.y = -1; for (let i = 0; i < 160; i++) { const was = v.speed, ax = p.pos.x, az = p.pos.z; W.rides.drive(.05, true); W.routes.follow(); metres += Math.hypot(p.pos.x - ax, p.pos.z - az); if (W.rides.current !== v) { bumps++; if (!near(ax, az, 2.6)) blind.push(['fell', +ax.toFixed(1), +az.toFixed(1)]); break; }
      if (was > 1 && v.speed < was * .3) { bumps++; if (!near(ax, az, 2.6)) blind.push(['bounced', +ax.toFixed(1), +az.toFixed(1), +was.toFixed(1), +v.speed.toFixed(1)]); break; } }
    input.y = 0; v.speed = 0; if (W.rides.current) W.rides.stop?.(); if (W.rides.current) W.rides.action(p.pos)?.go(); for (let i = 0; i < 40 && (v.fall || W.rides.current); i++) step(); }
  out.ride = { runs, metres: Math.round(metres), bumps, blind };
  // the bullock cart goes out of its gate and down the valley
  put(-33, -107); step(); step(); if (S.label === 'RIDE') { S.act = true; step(); } out.cart = [W.outdoors.mode]; for (const [x, z] of [[-32, -112], [-22, -112], [-6, -140]]) for (let i = 0; i < 260 && Math.hypot(x - p.pos.x, z - p.pos.z) > 1.5; i++) { const e = Math.atan2(x - p.pos.x, z - p.pos.z) - W.outdoors.cart.yaw; input.x = Math.max(-1, Math.min(1, -1.8 * Math.atan2(Math.sin(e), Math.cos(e)))); input.y = -1; step(); } input.x = input.y = 0; out.cart.push(+p.pos.x.toFixed(1), +p.pos.z.toFixed(1), W.outdoors.mode); step(); if (S.label === 'STOP') { S.act = true; step(); } out.cart.push(W.outdoors.mode);
  return out; });
console.log(JSON.stringify(real));
const ok = (o, area) => o.off < 1.2 && o.back < .03 && (!area || o.area === area);
check(ok(real.fields, 1), 'you leave the home village through its fields, away from the road, and nothing pushes back');
check(ok(real.riverEast, 3) && ok(real.leaveEast, 1) && ok(real.hillEast, 4) && ok(real.hillOut, 1), 'both villages are entered and left on their open side, no gate needed');
check(real.jetty.off < 1.2 && real.jettyEnd > -433.3, 'the planks over the river can be walked to their end, and no farther');
check(real.up === 1.1 && real.along[1] === 1.1 && real.off[1] === 0 && real.off[0] > -859 && real.off[2] > .8 && real.off[3] === 0, 'over the edge of a stone step you hop down');
check(real.hill.x > 90 && real.hill.h > .2 && /too steep/.test(real.hill.said), 'the hills stop you at the foot of the slope, and you are told why');
check(real.bank > .2 && real.bank < 1.2, `the river stops you at its bank (${real.bank} m from the water)`);
check(real.ride.runs === 64 && real.ride.metres > 3000 && !real.ride.blind.length, `a motorcycle across the grass: ${real.ride.runs} runs, ${real.ride.metres} m, ${real.ride.bumps} bumps, each into something you can see`);
check(real.cart[0] === 'cart' && real.cart[3] === 'cart' && real.cart[2] < -135 && real.cart[4] === '', 'the bullock cart drives out of its gate and over the land');
// ---- the camera out there (31 Dec: it knew nothing of the hills, the hedges and the villages you walk past; it stood inside them, or swung round and round)
const eye = await page.evaluate(async () => {
  const { hillRange } = await import('/surfaces.js');
  const { scene, THREE: T, story, game, input, player, camera } = __k, { collide, W, S, snapCam } = story.debug, p = game.p, q = new T.Vector3(); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const free = (x, z) => { q.set(x, 0, z); collide(q, undefined, 0, true); return Math.hypot(q.x - x, q.z - z) < .02; };
  const put = (x, z, yaw) => { p.pos.set(x, 0, z); p.vel.set(0, 0, 0); input.x = input.y = 0; Object.assign(S, { lock: 0, dlg: null, dayCard: false, inside: false, mode: 'walk', focus: null, camYaw: yaw, camPitch: undefined, camZoom: 1, camSide: 1 }); };
  const step = () => { story.restorePose(); story.update(.033); player.mixer.update(.033); story.riderPose(); story.finishPose(.033); story.cam(.033, false); };
  // standing beside something: is anything between the camera and your head, or are you off to the side of the picture?
  const spots = [], ray = new T.Raycaster(), head = new T.Vector3(), dir = new T.Vector3(), out = { spots: 0, wood: 0, hid: [], side: [], walks: 0, swings: [], metres: 0 }; let list = [], at = 1e9;
  while (spots.length < 700) { const x = -122 + rnd() * 258, z = -862 + rnd() * 974, yaw = rnd() * 6.283; if (!free(x, z)) continue; let by = false; for (let a = 0; a < 6.28; a += .785) if (!free(x + Math.sin(a) * .9, z + Math.cos(a) * .9)) by = true; if (by) spots.push([x, z, yaw]); }
  // Replay the original near-field obstructions independently of which
  // 700 positions the current collision map happens to admit.
  const regressions=[[-81.631,-121.525,2.314],[-5.359,-447.933,6.223],[-5.902,-843.752,5.520],[-7.913,-847.746,6.072]];
  for (const [x,z,yaw] of regressions){
    q.set(x,0,z);collide(q,undefined,0,true);
    spots.push([q.x,q.z,yaw,true]);
  }
  out.regressions=[];
  const tree=__k.wood.meshes[0],vertex=new T.Vector3(),matrix=new T.Matrix4();
  out.crownPoints=out.missedCrown=0;
  for (const [x, z, yaw, replay] of spots.sort((a, b) => b[1] - a[1])) { put(x, z, yaw); out.spots++;
    if (Math.abs(z - at) > 3) { story.restorePose(); story.update(.033); at = z; scene.updateMatrixWorld(); list = []; scene.traverseVisible(o => { if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && o.geometry.attributes.position && o.material.type !== 'ShaderMaterial' && !o.material.transparent && !/grass|ground|sky|leav/i.test(o.name)) list.push(o); }); list.push(__k.wood.meshes[0]); put(x, z, yaw); }
    snapCam(); __k.wood.view(camera); /* the trees on the slopes go with the camera, before every drawn frame */ __k.wood.meshes[0].boundingSphere = null; if (__k.wood.meshes[0].visible) out.wood++; head.set(p.pos.x, p.pos.y + 1.4, p.pos.z); dir.copy(head).sub(camera.position); ray.near = 0; ray.far = dir.length() - .1; ray.set(camera.position, dir.normalize()); let h = ray.intersectObjects(list, false)[0]; if (!h) { ray.set(head, dir.negate()); h = ray.intersectObjects(list, false)[0]; }
    // Check the actual opaque mesh in world space, including off-centre
    // crowns. The seed and position of nearby hills vary across loads.
    if(tree.visible && tree.count && out.crownPoints<4000){
      tree.getMatrixAt(0,matrix);
      if(Math.hypot(matrix.elements[12]-camera.position.x,matrix.elements[14]-camera.position.z)<11){
        const attr=tree.geometry.attributes.position;
        for(let i=0;i<attr.count;i+=3){
          vertex.fromBufferAttribute(attr,i);
          if(vertex.y<3.6)continue;
          vertex.applyMatrix4(matrix);
          out.crownPoints++;
          if(!__k.wood.hides(vertex))out.missedCrown++;
        }
      }
    }
    if(replay){out.regressions.push(!h);out.spots--;continue;}
    if (h) out.hid.push([+x.toFixed(1), +z.toFixed(1), +yaw.toFixed(2), h.object.name || h.object.parent.name]); const n = head.clone().project(camera); if (Math.abs(n.x) > .35 || Math.abs(n.y) > .8) out.side.push([+x.toFixed(1), +z.toFixed(1), +yaw.toFixed(2)]); }
  // walking into things for twelve seconds with the stick held: how often does the view jump to another side?
  const known = [[-72.5, -80, .53], [-60, -80, .53], [-92, -120, 4.9], [-72, -141, 3.63], [-74, -82.8, 6.03], [-73, -140.2, 2.92],
    [79.94843138146607,-781.8550867991778,3.5770962420283334]]; // hillside near Hill village
  function walk(x, z, yaw) {
    put(x, z, yaw); snapCam(); input.y = -1;
    let n = 0, last = S.camYaw;
    for (let i = 0; i < 360; i++) { step(); if (Math.abs(S.camYaw - last) > .3) n++; last = S.camYaw; }
    input.y = 0;
    return { turns: n, distance: Math.hypot(p.pos.x - x, p.pos.z - z) };
  }
  while (out.walks < 61) { const k = known[out.walks], [x, z, yaw] = k || [-115 + rnd() * 240, -855 + rnd() * 960, rnd() * 6.283]; if (!k && (!free(x, z) || free(x - Math.sin(yaw) * 5, z - Math.cos(yaw) * 5))) continue; out.walks++;
    const { turns, distance } = walk(x, z, yaw);
    out.metres += distance;
    if (turns > 4) out.swings.push([+x.toFixed(1), +z.toFixed(1), +yaw.toFixed(2), turns]);
  }
  // The same path past two groups of crowns used to trigger five quick turns.
  // Replay its ground profile independently of the random valley on this load.
  const terrain = hillRange(T, 0, 173.5431), land = __k.land, original = land.height;
  try {
    land.height = terrain.userData.land.height;
    __k.wood.hides(q.set(0, 0, 0)); // rebuild the trees on this slope on arrival
    p.yaw = 5.241;
    out.slope = walk(103, -491.5188666975679, 5.95);
  } finally {
    land.height = original;
    __k.wood.hides(q.set(0, 0, 0));
    terrain.dispose();
  }
  return out; });
check(eye.slope.turns <= 4 && eye.slope.distance > 50, 'the camera clears both groups of crowns without a series of jumps ' + JSON.stringify(eye.slope));
check(eye.crownPoints>0 && !eye.missedCrown,`rotated hill crowns block the camera at their rendered positions (${eye.crownPoints} samples, ${eye.missedCrown} missed)`);
check(eye.regressions.length===4 && eye.regressions.every(Boolean),'head visible in the stone passage and beside the River trees and Hill racks '+JSON.stringify(eye.regressions));
check(eye.wood > 100 && eye.hid.length <= eye.spots * .02 && !eye.side.length, `the camera sees you wherever you stand (${eye.spots} spots, ${eye.wood} with trees on a slope in the picture, beside hills, hedges, houses and trees; hidden at ${eye.hid.length}, at the edge of the picture at ${eye.side.length}) ${JSON.stringify(eye.hid.slice(0, 8))}`);
check(eye.metres > 1500 && !eye.swings.length, `and it does not swing about when you walk into them (${eye.walks} walks, ${Math.round(eye.metres)} m) ${JSON.stringify(eye.swings)}`);
check(!realErrors(logs).length, 'no page errors ' + realErrors(logs).slice(0, 3).join(' | '));
await finish(b);
