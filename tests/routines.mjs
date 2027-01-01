// The village people's everyday routines (public/routines.js): over a long simulated stretch nobody is ever inside a
// house wall, a fence, the ring, the pond or a place the story keeps clear; nobody slides (ground speed = the walk clip's
// stride, feet along the direction of travel); nobody is stuck over 3 s; rain sends them under an eave and they come back;
// a passing motorcycle makes them step aside (no startled hop with reduced motion); the greeting keeps its limits; the
// dancers go back to their line for the drum; somebody out of sight is not animated or steered.
// Time is driven through the routines' own step (and the game's clock for what needs real frames), never wall-clock
// sleeps:  node tests/routines.mjs   ·   SLOW=90 node tests/routines.mjs     (static server on 8791)
import puppeteer from 'puppeteer';
import fs from 'fs'; fs.mkdirSync('tests/out', { recursive: true });
import { check, finish, realErrors, SW } from './check.mjs';
const browser = await puppeteer.launch({ protocolTimeout: 600000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const logs = [];
async function boot({ w = 390, h = 780, q = 'low', lang = 'en', reduce = false } = {}) {
  const page = await browser.newPage(); page.on('pageerror', e => logs.push(e.message));
  await page.emulate({ viewport: { width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A346E) Mobile' });
  if (reduce) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  if (process.env.SLOW) await page.evaluateOnNewDocument((ms) => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => raf(t => { const e = performance.now() + ms; while (performance.now() < e); cb(t); }); }, +process.env.SLOW);
  await page.evaluateOnNewDocument((lang) => { localStorage.setItem('khuntau-seen-tips', '1'); localStorage.setItem('khuntau-lang', lang); localStorage.setItem('khuntau-set', JSON.stringify({ sky: 'Daylight' })); localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, w: 1, kh: 1, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); }, lang);
  await page.goto('http://127.0.0.1:8791/?debug&q=' + q, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn), { timeout: 120000 });
  const ev = (f, ...a) => page.evaluate(f, ...a), until = (f, ms = 60000, ...a) => page.waitForFunction(f, { timeout: ms, polling: 50 }, ...a).then(() => true, () => false);
  await ev(() => document.getElementById('startBtn').click()); await until(() => __k.game.mode === 'story'); await until(() => __k.routines && __k.routines.debug.R.length > 0 && __k.routines.debug.P);
  await ev(() => { const k = window.__k, d = k.story.debug, D = k.routines.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; d.S.mode = 'walk';
    window.__gt = (sec, cap = 90000) => new Promise(res => { const g = k.game, t0 = g.t, r0 = performance.now(); (function f() { (g.t - t0 >= sec || performance.now() - r0 > cap) ? res() : requestAnimationFrame(f); })(); });
    window.__fr = (n) => new Promise(res => { (function f() { n-- <= 0 ? res() : requestAnimationFrame(f); })(); });
    const segD = (x, z, ax, az, bx, bz) => { const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez, t = L2 ? Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2)) : 0; return Math.hypot(x - ax - ex * t, z - az - ez * t); };
    // where a body must never be: written here from the game's own data, not taken from routines.js
    window.__bad = (r) => { const P = D.P, x = r.x, z = r.z, out = [], rr = Math.hypot(x, z); if (rr < 13.0) out.push('ring'); if (rr > 37) out.push('edge');
      k.houses.forEach((h, i) => { const c = Math.cos(h.rot), s = Math.sin(h.rot), dx = x - h.x, dz = z - h.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
        if (Math.abs(lx) < h.w / 2 + 0.2 && Math.abs(lz) < h.d / 2 + 0.2) out.push('house' + i); if (Math.hypot(lx, lz - (h.d / 2 + 1.0)) < 0.75) out.push('door' + i); });
      for (const f of d.fences()) if (segD(x, z, f.ax, f.az, f.bx, f.bz) < 0.2) out.push('fence');
      if (Math.hypot(x - P.pond[0], z - P.pond[1]) < P.pond[2] + 0.1) out.push('pond');
      for (const [hx, hz, hr] of P.hard) if (Math.hypot(x - hx, z - hz) < hr - 0.35) out.push('keep@' + hx.toFixed(0) + ',' + hz.toFixed(0));
      for (const [ax, az, bx, bz, lr] of P.lanes) if (segD(x, z, ax, az, bx, bz) < lr - 0.35) out.push('lane');
      for (const o of k.villageProps) if (Math.hypot(x - o.x, z - o.z) < (o.r || 0.5) - 0.05) out.push('prop@' + o.x.toFixed(0) + ',' + o.z.toFixed(0));
      return out; };
    // run the routines for a stretch of simulated time, checking everybody after every step
    const DTS = [1 / 60, 1 / 30, 0.05, 0.011, 0.04];
    window.__run = (sec, each) => { const R = D.R, rep = window.__rep || (window.__rep = { bad: {}, slide: 0, slideEg: '', turn: 0, stuckMax: 0, stuckEg: '', kinds: {}, steps: 0, hit: 0, walked: 0 }); let t = 0, n = 0;
      for (const r of R) if (!r.__t) r.__t = { x: r.x, z: r.z, since: 0, was: '' };
      while (t < sec) { const dt = DTS[n++ % DTS.length]; for (const r of R) { r.__px = r.x; r.__pz = r.z; } D.step(dt); t += dt; rep.steps++; if (each && each(t, dt) === false) break;
        const p = k.game.p.pos;
        for (const r of R) { const c = r.c, tr = r.__t; if (!c.rt) { tr.since = 0; tr.x = r.x; tr.z = r.z; continue; }
          for (const b of window.__bad(r)) { if (!rep.bad[b]) rep.badEg = (rep.badEg || '') + ` [${b}: ${r.st} to ${r.spot && r.spot.kind} at ${r.x.toFixed(2)},${r.z.toFixed(2)} from ${r.__px.toFixed(2)},${r.__pz.toFixed(2)} rx ${r.rx.toFixed(1)} wp ${r.k}/${r.n} seen ${r.seen} T ${D.T.toFixed(0)} places ${JSON.stringify(D.P.hard.filter(h => Math.hypot(h[0] - r.x, h[1] - r.z) < h[2] + 1).map(h => h.map(v => +v.toFixed(1))))}]`; rep.bad[b] = (rep.bad[b] || 0) + 1; }
          const mx = r.x - r.__px, mz = r.z - r.__pz, m = Math.hypot(mx, mz), v = m / dt; rep.walked += m;
          if (m > 3 * dt + 0.2) { /* carried to a place out of sight (a coarse step): not walking */ }
          else { if (v > 0.15 && (c.curName !== 'Walk' || Math.abs(r.ts * 2.18 * c.root.scale.x - v) > 0.12 * v + 0.03)) { rep.slide++; rep.slideEg = `${r.st} ${c.curName} v=${v.toFixed(2)} ts=${r.ts.toFixed(2)}`; }
            if (v < 0.05 && c.curName === 'Walk' && r.ts > 0.2) { rep.slide++; rep.slideEg = `walking on the spot: ${r.st} ts=${r.ts.toFixed(2)}`; }
            if (m > 0.004) { let e = Math.atan2(mx, mz) - r.yaw; e = Math.abs(Math.atan2(Math.sin(e), Math.cos(e))); if (e > 0.3) rep.turn++; } }
          if (Math.hypot(r.x - p.x, r.z - p.z) < 0.5) rep.hit++;
          const going = (r.st === 'go' || r.st === 'toLine') && r.rx <= 0 && r.gr <= 0;
          if (!going || Math.hypot(r.x - tr.x, r.z - tr.z) > 0.2) { tr.since = 0; tr.x = r.x; tr.z = r.z; } else { tr.since += dt; if (tr.since > rep.stuckMax) { rep.stuckMax = tr.since; rep.stuckEg = `${r.st} to ${r.spot && r.spot.kind} at ${r.x.toFixed(1)},${r.z.toFixed(1)}`; if (tr.since > 3) { const fx = Math.sin(r.yaw), fz = Math.cos(r.yaw), near = (l) => l.map(q => Math.hypot(q.x - r.x, q.z - r.z).toFixed(1)).join('/'); rep.stuckEg += ` [you ${near([p])} m, rides ${near(k.story.routine.W.rides.fleet.map(v => v.mesh.position))}, bull ${near([k.game.b.pos])}, others ${near(R.filter(o => o !== r))}, line ${near(k.story.routine.dancers.filter(c => !c.rt).map(c => c.wrap.position))}, majhi ${near([k.story.routine.majhi.wrap.position])}, wall ahead ${D.solid(r.x + fx * 0.3, r.z + fz * 0.3)}, ghost ${(r.ghost || 0).toFixed(1)}, wp ${r.k}/${r.n} ${(r.path[r.k * 2] - r.x).toFixed(1)},${(r.path[r.k * 2 + 1] - r.z).toFixed(1)}, v ${r.v.toFixed(2)}, wait ${r.wait.toFixed(1)}]`; } } }
          const kind = r.st === 'do' && r.spot ? r.spot.kind : ''; if (kind && kind !== tr.was) { const key = (D.T - (window.__partT || 0) < 80 ? 'carry' : D.part()) + '.' + kind; /* somebody who set off before the part of the day changed still arrives */ rep.kinds[key] = (rep.kinds[key] || 0) + 1; } tr.was = kind; } }
      return rep; };
    // Watch spots depend on the houses and fences. The step test needs a clear metre away from the ring.
    window.__clearStep = s => {
      if (s.kind !== 'watch' || (s.by && s.by !== D.R[0])) return false;
      const a = Math.atan2(s.z, s.x), ux = Math.cos(a), uz = Math.sin(a);
      for (const along of [0.25, 0.5, 0.75, 1]) for (const across of [-0.25, 0, 0.25]) {
        const x = s.x + ux * along - uz * across, z = s.z + uz * along + ux * across;
        if (D.blocked(x, z) || D.solid(x, z)) return false;
      }
      return true;
    };
    window.__look = (px, pz, tx, tz) => { const p = k.game.p, yaw = Math.atan2(tx - px, tz - pz); p.pos.set(px, 0, pz); p.vel.set(0, 0, 0); p.yaw = yaw; d.S.camYaw = yaw + Math.PI; d.snapCam(); }; });
  return { page, ev, until };
}
const kinds = (rep, part) => Object.entries(rep.kinds).filter(([k]) => k.startsWith(part + '.')).map(([k, n]) => k.slice(part.length + 1) + ' ' + n).join(', ');

/* ===== 1. a long day at mid quality (four people out), all three parts of the day ===== */
{ const { page, ev } = await boot({ w: 780, h: 390, q: 'mid' });
  const n = await ev(() => __k.routines.debug.R.length); check(n >= 3, `mid quality: ${n} people have routines (two stay on the dance line)`);
  check(await ev(() => { const D = __k.routines.debug, k = D.spots.reduce((m, s) => (m[s.kind] = (m[s.kind] || 0) + 1, m), {}); return ['watch', 'sit', 'pump', 'stall', 'door', 'talk', 'field', 'eave'].every(x => k[x] > 0) && D.spots.every(s => D.good(s.x, s.z)); }), 'every kind of place exists, each on free ground that can be reached');
  // you stand in the open ground beside the ring, where they pass
  await ev(() => { const D = __k.routines.debug; D.dbg.all = true; D.dbg.hold = true; D.dbg.cool = 1e9; D.dbg.rain = 0; const a = 0.35 + (2 * Math.PI / 9) * 2.0; __look(Math.cos(a) * 16.2, Math.sin(a) * 16.2, 0, 0); });
  let rep;
  for (const [hour, name] of [[7, 'morning'], [13, 'afternoon'], [19, 'evening']]) { await ev((h) => { const D = __k.routines.debug; D.dbg.hour = h; window.__partT = D.T; }, hour);
    for (let i = 0; i < 7; i++) rep = await ev(() => __run(60));
    check(await ev(() => __k.routines.debug.part()) === name, `hour ${hour} is the ${name}: ${kinds(rep, name)}`); }
  const bad = Object.entries(rep.bad);
  check(!bad.length, `21 simulated minutes, ${rep.steps} steps, ${rep.walked.toFixed(0)} m walked: nobody inside a wall, a fence, the ring, the pond, a doorway or a kept-clear place ${bad.map(([k, v]) => k + ' x' + v).join(' ')} ${rep.badEg || ''}`);
  check(rep.slide === 0, `nobody slides: ground speed matches the walk clip in every step ${rep.slide ? rep.slide + ' e.g. ' + rep.slideEg : ''}`);
  check(rep.turn === 0, `feet face the way they go (${rep.turn} steps off by more than 0.3 rad)`);
  check(rep.stuckMax <= 3, `nobody stuck over 3 s (longest ${rep.stuckMax.toFixed(2)} s ${rep.stuckMax > 3 ? rep.stuckEg : ''})`);
  check(rep.hit === 0, `nobody walks into you (${rep.hit} steps closer than half a metre)`);
  check(rep.walked > 300, `they do walk (${rep.walked.toFixed(0)} m)`);
  { const k = rep.kinds, all = new Set(Object.keys(k).map(x => x.split('.')[1]));
    check(['watch', 'sit', 'pump', 'stall', 'door', 'talk', 'field'].every(x => all.has(x)), `every everyday thing was done at least once (${[...all].join(', ')})`);
    check(!k['evening.field'], 'nobody went to the paddy in the evening'); }
  // About 25 arrivals per part of the day. Walking time and occupied spots can
  // reverse the counts in a single run. Exercise the real picker at equal
  // intervals across its full input range, with the same options at each hour.
  const choices = await ev(() => {
    const D = __k.routines.debug, saved = D.dbg.hour, counts = [];
    try {
      for (const h of [7, 13, 19]) {
        D.dbg.hour = h;
        const n = { pump: 0, sit: 0, field: 0 };
        for (let i = 0; i < 600; i++) {
          const roll = (i + 0.5) / 600, kind = D.chooseActivity('', roll);
          if (!kind || D.chooseActivity(kind, roll) === kind) throw Error('Invalid or repeated activity at ' + h + ' for ' + roll);
          n[kind] = (n[kind] || 0) + 1;
        }
        counts.push(n);
      }
    } finally { D.dbg.hour = saved; }
    return counts;
  });
  const [morning, afternoon, evening] = choices;
  const rates = k => choices.map(n => n[k]).join(' / ') + ' per 600 choices';
  check(morning.field > afternoon.field && afternoon.field > 0 && evening.field === 0, 'the paddy is a morning walk and never an evening one, ' + rates('field'));
  check(morning.pump > Math.max(afternoon.pump, evening.pump), 'the pump is most popular in the morning, ' + rates('pump'));
  check(afternoon.sit > Math.max(morning.sit, evening.sit), 'the log seat is most popular in the afternoon, ' + rates('sit'));
  check(await ev(() => { const D = __k.routines.debug; let two = 0; __run(720, () => { if (two > 50) return false; /* until it has been seen: when two of them meet is chance */ const t = D.R.filter(r => r.talk); if (t.length >= 2) { const [a, b] = t, f = Math.atan2(b.x - a.x, b.z - a.z); let e = f - a.yaw; e = Math.abs(Math.atan2(Math.sin(e), Math.cos(e))); if (e < 0.4 && Math.hypot(a.x - b.x, a.z - b.z) < 1.8) two++; } }); return two; }) > 50, 'two of them stand talking, facing each other');

  /* --- rain: under the eaves, and back --- */
  const wetIn = await ev(() => { const D = __k.routines.debug; D.dbg.rain = 1; let at = -1; __run(90, (t) => { if (D.R.every(r => !r.c.rt || (r.st === 'do' && r.spot && r.spot.kind === 'eave'))) { at = t; return false; } }); return at; });
  check(wetIn > 0, `rain: everybody out is under an eave within ${wetIn.toFixed(0)} s`);
  check(await ev(() => { const D = __k.routines.debug; return D.R.filter(r => r.c.rt).every(r => __k.houses.some(h => { const c = Math.cos(h.rot), s = Math.sin(h.rot), dx = r.x - h.x, dz = r.z - h.z, lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) < h.w / 2 && lz > h.d / 2 && lz < h.d / 2 + 0.75 && Math.abs(lx) > 1.1; })); }), 'they stand against a front wall, under the roof\'s edge, clear of the door');
  await ev(() => { __run(20); }); check(await ev(() => __k.routines.debug.R.filter(r => r.c.rt).every(r => r.spot && r.spot.kind === 'eave' && r.st === 'do')), 'and stay there while it rains');
  await page.screenshot({ path: 'tests/out/rt-rain-sim.jpg', type: 'jpeg', quality: 72 });
  const dryOut = await ev(() => { const D = __k.routines.debug; D.dbg.rain = 0; let at = -1; __run(60, (t) => { if (D.R.every(r => !r.spot || r.spot.kind !== 'eave')) { at = t; return false; } }); return at; });
  check(dryOut > 0, `the rain stops: they are on their way again within ${dryOut.toFixed(0)} s`);

  /* --- the drum: the dancers go back to their line, and leave again --- */
  const lineIn = await ev(() => { const D = __k.routines.debug, ds = __k.story.debug.W.drumStand; __look(ds.x, ds.z, 0, 0); let at = -1; __run(120, (t) => { if (D.R.every(r => !r.c.rt)) { at = t; return false; } }); return at; });
  check(lineIn > 0, `you at the drums: everybody is back on the dance line within ${lineIn.toFixed(0)} s (walked there in sight)`);
  check(await ev(() => __k.routines.debug.R.every(r => Math.hypot(r.x - r.c.sBase.x, r.z - r.c.sBase.z) < 0.25)), 'each at their own place on the line');
  check(await ev(() => { const D = __k.routines.debug; __run(8); return D.R.every(r => !r.c.rt); }), 'and they stay while you are there');
  const lineOut = await ev(() => { const D = __k.routines.debug, a = 0.35 + (2 * Math.PI / 9) * 2.0; __look(Math.cos(a) * 16.2, Math.sin(a) * 16.2, 0, 0); let at = -1; __run(60, (t) => { if (D.R.every(r => r.c.rt)) { at = t; return false; } }); return at; });
  check(lineOut > 4, `you leave: they go back to their day after ${lineOut.toFixed(0)} s`);
  { const r2 = await ev(() => { const r = window.__rep; return { bad: Object.keys(r.bad), badEg: r.badEg || '', slide: r.slide, stuck: r.stuckMax, eg: r.stuckEg, hit: r.hit }; }); check(!r2.bad.length && r2.slide === 0 && r2.stuck <= 3 && r2.hit === 0, `through rain and the drum too: nobody in a wall, sliding or stuck ${r2.bad.join(' ')} ${r2.badEg} ${r2.slide} ${r2.stuck.toFixed(1)} ${r2.stuck > 3 ? r2.eg : ''} ${r2.hit}`); }

  /* --- indoors: everybody waits as they are --- */
  check(await ev(() => { const k = __k, D = k.routines.debug, S = k.story.debug.S, was = D.R.map(r => [r.x, r.z, r.steps]); S.inside = true; for (let i = 0; i < 200; i++) k.routines.update(0.05, true); S.inside = false; return D.R.every((r, i) => r.x === was[i][0] && r.z === was[i][1] && r.steps === was[i][2]); }), 'while you are indoors nobody is updated');

  // A walker reaches a crowd just after taking a stride. Three neighbours
  // block the route and every sidestep, as can happen on the way to market.
  // The earlier stride must not buy a fresh delay at the next timer tick.
  const jam = await ev(() => {
    const D = __k.routines.debug, [walker, ...crowd] = D.R;
    for (const r of D.R) { D.toLine(r); r.c.rt = true; r.want = null; }
    const x = -9.7, z = 13.3, stall = D.spots.find(s => s.kind === 'stall');
    for (const [i, r] of crowd.entries()) {
      Object.assign(r, { x: x + (i ? 0.1 : 0.94), z: z + [0, -1, 1][i], st: 'do', tm: 10 }); // shoulder to shoulder: since 30 Dec a gap at their elbows is a way round
    }
    Object.assign(walker, { x: x - 0.35, z, mx: x - 0.35, mz: z, mt: 0, wait: 0, ghost: 0,
      st: 'go', sp: 1.08, yaw: Math.PI / 2, spot: stall, n: 1, k: 0, whole: true });
    stall.by = walker; stall.no = 0;
    walker.path.set([x + 3, z]);
    for (let i = 0; i < 12; i++) D.step(0.05);
    const blocked = Math.abs(walker.x - x) < 0.06 && walker.v === 0 && walker.spot === stall;
    for (let i = 0; i < 28; i++) D.step(0.05);
    return { blocked, rerouted: stall.no > D.T && walker.spot !== stall };
  });
  check(jam.blocked && jam.rerouted, 'a crowded route is abandoned within two seconds, including the last stride');
  const pumpCheck=await ev(()=>{
    const {story,game,routines,THREE}=__k, {pump}=story.debug;
    const D=routines.debug, [a,b]=D.R, s=D.spots.find(x=>x.handle);
    const pot=D.spots.find(x=>x.kind==='pump' && !x.handle);
    Object.assign(D.dbg,{hold:true,all:true,rain:0,hour:8,cool:1e9});
    __look(s.fx+1.8,s.fz-3.12,s.fx,s.fz);
    for(const r of D.R)D.toLine(r);
    for(const [r,spot] of [[a,s],[b,pot]]){
      const [x,z]=spot.leg||[spot.x,spot.z];
      Object.assign(r,{st:'do',spot,x,z,ph:0,tm:9,arrived:D.T,yaw:Math.atan2(spot.fx-x,spot.fz-z)});
      spot.by=r;
      r.c.wrap.visible=r.c.root.visible=r.c.rt=true;
    }
    a.waterRun=b.waterRun={first:a,second:b,started:null,deadline:D.T+10};
    const hand=a.c.root.getObjectByName('FistR'), v=new THREE.Vector3(), end=new THREE.Vector3();
    let maxError=0, high=-1, low=1, flow=0;
    for(let i=0;i<48;i++){
      story.restorePose();
      for(const r of [a,b])r.c.mixer.update(1/30);
      D.step(1/30);
      routines.update(0,true);
      story.finishPose(1/30);
      pump.handle.localToWorld(end.set(-.96,0,0));
      high=Math.max(high,pump.handle.rotation.z);
      low=Math.min(low,pump.handle.rotation.z);
      maxError=Math.max(maxError,hand.getWorldPosition(v).distanceTo(end));
      if(pump.stream.visible)flow++;
    }
    return {maxError,high,low,flow,paired:!!a.waterRun && a.pumping && !b.pumping};
  });
  check(pumpCheck.paired && pumpCheck.maxError<.16 && pumpCheck.high-pumpCheck.low>.5 && pumpCheck.flow>10,
    'a villager grips the moving lever while a neighbour fills up '+JSON.stringify(pumpCheck));
  await ev(()=>__fr(3));
  await page.screenshot({path:'tests/out/rt-water-run.jpg',quality:90});
  check(await ev(()=>{
    const k=__k, D=k.routines.debug;
    D.dbg.rain=1;
    D.step(.05);
    return !k.story.debug.pump.stream.visible && D.R.every(r=>!r.pumping && !r.waterRun);
  }),'rain releases both workers and the pump');
  const holdCheck=await ev(()=>{
    const {story,routines,THREE}=__k, D=routines.debug, a=D.R[0], c=a.c;
    story.restorePose();
    // A greeting interrupts a delivery mid-stride. Both hands stay on the pot.
    Object.assign(a,{load:'water',st:'go',gr:1,greet:D.T-.37,wetMode:true});
    c.wrap.visible=c.root.visible=c.rt=true;
    c.mixer.update(.04);
    D.step(.04);
    routines.update(0,true);
    story.finishPose(.04);
    const error=side=>{
      const fist=c.root.getObjectByName('Fist'+side).getWorldPosition(new THREE.Vector3());
      c.wrap.worldToLocal(fist);
      return fist.distanceTo(new THREE.Vector3(side==='R' ? -.16:.16,.78,.38));
    };
    const held=a.load==='water' && a.gr>0 && a.handHeight>.72;
    story.peer('pump',0);
    return {held,error:Math.max(error('L'),error('R')),yields:!story.routine.pumpStroke(.5)};
  });
  check(holdCheck.held && holdCheck.error<.19 && holdCheck.yields,
    'a greeting keeps both hands on the pot, and a friend can use the pump '+JSON.stringify(holdCheck));
  await page.close(); }

/* ===== 2. a budget phone: two people out; a motorcycle, the greeting, out of sight, the draw cap ===== */
{ const { page, ev, until } = await boot({ q: 'low' });
  check(await ev(() => __k.routines.debug.R.length) === 2, 'budget phone: two people have routines, two stay on the dance line, nobody added');
  check(await ev(() => __k.crowd.length) === 6, 'the same six villagers as before');
  // put the first one at a place to watch the ring from, well clear of everything
  const setup = (far = false) => ev((far) => { const D = __k.routines.debug, r = D.R[0], y = D.P.tight[0], s = D.spots.filter(s => far ? s.kind === 'watch' && (!s.by || s.by === r) : __clearStep(s)).sort((a, b) => far ? Math.hypot(b.x - y[0], b.z - y[1]) - Math.hypot(a.x - y[0], a.z - y[1]) : Math.hypot(a.x - 14, a.z) - Math.hypot(b.x - 14, b.z))[0]; // far: well away from your own yard, where a budget phone draws none of them
    if (r.spot) r.spot.by = null; r.spot = s; s.by = r; r.c.rt = true; r.x = s.x; r.z = s.z; r.yaw = Math.atan2(-s.x, -s.z); r.st = 'do'; r.tm = 1e6; r.rx = 0; r.gr = 0; r.greet = -99; r.y = 0;
    const o = D.R[1]; if (o.spot) o.spot.by = null; o.spot = null; o.st = 'do'; o.tm = 1e6; o.c.rt = true; o.x = -30; o.z = -18; D.dbg.all = true; D.dbg.hold = true; D.dbg.hour = 13; D.dbg.rain = 0; D.dbg.greets = 0; return [r.x, r.z]; }, far);
  await setup();
  /* --- a motorcycle --- */
  const ride = (off, speed) => ev((off, speed) => { const k = __k, D = k.routines.debug, d = k.story.debug, r = D.R[0], p = k.game.p, x0 = r.x, z0 = r.z, yaw0 = r.yaw;
    // along the ring's tangent past them, `off` metres to the side away from the ring
    const a = Math.atan2(z0, x0), tx = -Math.sin(a), tz = Math.cos(a), ox = Math.cos(a) * off, oz = Math.sin(a) * off; let sx = x0 + ox - tx * 9, sz = z0 + oz - tz * 9, t = 0;
    if (!d.W.rides.current) { const v = d.W.rides.fleet[1]; p.pos.copy(v.mesh.position); d.W.rides.action(p.pos).go(); }
    const res = { riding: !!d.W.rides.current, maxY: 0, looked: false, blocked: 0, side: 0, moved: 0 };
    __run(3.2, (tt, dt) => { t += dt; p.pos.set(sx + tx * speed * t, 0, sz + tz * speed * t); p.vel.set(tx * speed, 0, tz * speed);
      res.maxY = Math.max(res.maxY, r.y); if (D.blocked(r.x, r.z)) res.blocked++;
      let e = Math.atan2(p.pos.x - r.x, p.pos.z - r.z) - r.yaw; e = Math.abs(Math.atan2(Math.sin(e), Math.cos(e))); if (e < 0.5 && Math.hypot(p.pos.x - r.x, p.pos.z - r.z) < 9) res.looked = true; });
    res.moved = Math.hypot(r.x - x0, r.z - z0); res.side = ((r.x - x0) * Math.cos(a) + (r.z - z0) * Math.sin(a)) * (off < 0 ? 1 : -1); res.rx = r.rx; p.vel.set(0, 0, 0); return res; }, off, speed);
  let m = await ride(-0.9, 9);
  check(m.riding, 'on the motorcycle');
  check(m.side > 0.45 && m.blocked === 0, `a motorcycle passing 0.9 m away at 9 m/s: the nearest one steps ${m.side.toFixed(2)} m out of its way, onto free ground`);
  check(m.looked, 'and turns to look at it');
  check(m.maxY > 0.08, `with a short startled hop (${m.maxY.toFixed(2)} m)`);
  await setup(); m = await ride(3.0, 6);
  check(m.moved < 0.1 && m.looked && m.maxY === 0, `passing 3 m away: no step (${m.moved.toFixed(2)} m), no hop, only a look`);
  await setup(); m = await ride(7.0, 9);
  check(m.moved < 0.05 && m.rx <= 0, 'passing 7 m away: no reaction at all');
  { const r2 = await ev(() => { const r = window.__rep; return { bad: Object.keys(r.bad), slide: r.slide, eg: r.slideEg, turn: r.turn }; }); check(!r2.bad.length && r2.slide === 0 && r2.turn === 0, `stepping aside they walk, they do not slide, and stay out of walls ${r2.bad.join(' ')} ${r2.slide} ${r2.eg} ${r2.turn}`); }
  await ev(() => { const d = __k.story.debug; if (d.W.rides.current) d.W.rides.action(__k.game.p.pos).go(); });
  check(await ev(() => !__k.story.debug.W.rides.current), 'parked again');

  /* --- the greeting --- */
  const [gx, gz] = await setup();
  const near = () => ev((gx, gz) => { const a = Math.atan2(gz, gx); __look(gx + Math.cos(a) * 1.5 - Math.sin(a) * 0.4, gz + Math.sin(a) * 1.5 + Math.cos(a) * 0.4, gx, gz); }, gx, gz);
  const greets = () => ev(() => __k.routines.debug.dbg.greets || 0);
  await ev(() => { __k.hintOff && __k.hintOff(); document.getElementById('hint').classList.remove('show'); });
  await ev(() => { __k.story.debug.S.dlg = { lines: [['Gogo', 'x']], i: 0, t: 0 }; }); await near(); await ev(() => { __run(3); });
  check(await greets() === 0, 'no greeting while somebody is speaking to you');
  await ev(() => { __k.story.debug.S.dlg = null; document.getElementById('hint').classList.add('show'); __run(3); });
  check(await greets() === 0, 'none while a hint is on screen');
  await ev(() => { document.getElementById('hint').classList.remove('show'); __k.game.coach = { step: 1 }; __run(3); __k.game.coach = null; });
  check(await greets() === 0, 'none during a lesson');
  await ev(() => { __run(0.5); });
  const g1 = await ev(() => { const D = __k.routines.debug, r = D.R[0], p = __k.game.p.pos; let e = Math.atan2(p.x - r.x, p.z - r.z) - r.yaw; __run(0.9); e = Math.atan2(p.x - r.x, p.z - r.z) - r.yaw; return { n: D.dbg.greets || 0, text: D.bub.textContent, shown: !D.bub.hidden, line: D.dbg.said, sat: D.dbg.sat, face: Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) }; });
  check(g1.n === 1 && g1.shown && /^[\u1c50-\u1c7f]/.test(g1.sat) && g1.text === g1.sat + (g1.line === "Johar!" ? "" : g1.line) && g1.text.length > 3, `walking up close: one greeting in a bubble ("${g1.text}")`);
  check(g1.face < 0.35, 'they turn to you');
  await ev(() => __fr(3)); await page.screenshot({ path: 'tests/out/rt-greet.jpg', type: 'jpeg', quality: 75 });
  check(await ev(() => { const b = __k.routines.debug.bub.getBoundingClientRect(); return b.width > 20 && b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight; }), 'the bubble is on the screen, above their head');
  // the other one comes close too: nothing for 20 s
  await ev(() => { const D = __k.routines.debug, o = D.R[1], p = __k.game.p.pos; o.x = p.x + 1.2; o.z = p.z + 0.6; o.st = 'do'; o.tm = 1e6; __run(15); });
  check(await greets() === 1, 'at most one greeting in 20 s, whoever is near');
  check(await ev(() => __k.routines.debug.bub.hidden), 'the bubble has gone');
  await ev(() => { const D = __k.routines.debug, o = D.R[1], p = __k.game.p.pos; o.x = p.x + 1.2; o.z = p.z + 0.6; __run(8); });
  check(await greets() === 2, 'after 20 s the other one greets you');
  await ev(() => { __run(30); }); check(await greets() === 2, 'the same person does not greet you again within a minute');
  check(await ev(() => { const D = __k.routines.debug; return Object.values(D.WORDS).filter(l => !/^(Um Hilok|Dakay Din|Khuntau|Jale|Hako Katkom)/.test(l.en)).map(l => l.en).every(l => __k.story.tr(l) === l); }), 'English lines stay English');
  await ev(() => { const D = __k.routines.debug, o = D.R[1]; o.x = -30; o.z = -18; });

  /* --- out of sight: not animated, not steered --- */
  await setup(true); await ev(() => { const D = __k.routines.debug; D.dbg.all = false; D.dbg.hold = false; D.dbg.cool = 1e9; const r = D.R[0], a = Math.atan2(r.z, r.x), tx = -Math.sin(a), tz = Math.cos(a); __look(r.x + tx * 10 + Math.cos(a) * 2, r.z + tz * 10 + Math.sin(a) * 2, r.x + tx * 30, r.z + tz * 30); }); // your back to them
  await ev(() => __fr(4));
  const off = await ev(async () => { const D = __k.routines.debug, r = D.R[0], s0 = r.steps, c0 = r.coarse, m0 = r.c.mixer.time; await __gt(4); return { steps: r.steps - s0, coarse: r.coarse - c0, mix: r.c.mixer.time - m0, vis: r.c.root.visible, seen: r.seen }; });
  check(off.steps === 0 && off.mix === 0 && !off.vis && !off.seen, `behind the camera for 4 s of game time: not stepped (${off.steps}), not animated (${off.mix.toFixed(2)} s), not drawn`);
  check(off.coarse >= 1 && off.coarse <= 4, `only a coarse step now and then (${off.coarse} in 4 s)`);
  const on = await ev(async () => { const D = __k.routines.debug, r = D.R[0], a = Math.atan2(r.z, r.x), tx = -Math.sin(a), tz = Math.cos(a); __look(r.x + tx * 6 + Math.cos(a) * 2, r.z + tz * 6 + Math.sin(a) * 2, r.x, r.z); await __fr(3); const s0 = r.steps, m0 = r.c.mixer.time; await __gt(1.5); return { steps: r.steps - s0, mix: r.c.mixer.time - m0, vis: r.c.root.visible }; });
  check(on.steps > 3 && on.mix > 0.5 && on.vis, `facing them: stepped every frame (${on.steps}) and animated`);
  await page.screenshot({ path: 'tests/out/rt-watch.jpg', type: 'jpeg', quality: 75 });

  /* --- budget phone: none of them is drawn from your own yard (39 of 40 draw calls there) or from the cattle shed (49 of 52) --- */
  for (const [ti, most, name] of [[0, 0, 'in your own yard (the most expensive view) none of them is drawn'], [1, 0, 'nor at the cattle shed']]) {
    const got = await ev(async (ti) => { const D = __k.routines.debug, t = D.P.tight[ti], a = Math.atan2(t[1], t[0]); D.dbg.all = false; D.dbg.hold = false;
      // both stand in the open, in front of you, while you look at the ring
      D.R.forEach((r, i) => { const b = a + (i ? 0.13 : -0.13); r.c.rt = true; if (r.spot) r.spot.by = null; r.spot = null; r.st = 'do'; r.tm = 1e6; r.x = Math.cos(b) * 14.5; r.z = Math.sin(b) * 14.5; r.c.wrap.position.set(r.x, 0, r.z); });
      __look(t[0], t[1], 0, 0); let most = 0, sum = 0, n = 0; for (let i = 0; i < 12; i++) { await __fr(1); const v = D.R.filter(r => r.c.rt && r.c.wrap.visible && r.c.root.visible).length; most = Math.max(most, v); sum += v; n++; } return { most, avg: sum / n }; }, ti);
    check(got.most <= most, name + ` (${got.most})`); if (most) check(got.avg > 0.5, 'and one of them is'); }
  // A roamer hidden for the yard draw budget must not produce a wall hit for a rider.
  const blocked = await ev(async () => {
    const D = __k.routines.debug, d = __k.story.debug, r = D.R[0], t = D.P.tight[0];
    const s = D.spots.find(s => s.kind === 'watch' && Math.hypot(s.x - t[0], s.z - t[1]) < t[2] - 2);
    r.c.rt = true; r.x = s.x; r.z = s.z; r.spot = s; r.want = null; r.st = 'do'; r.tm = 60;
    r.c.wrap.position.set(r.x, 0, r.z);
    __look(t[0], t[1], r.x, r.z); await __fr(3);
    const a = r.c.wrap.position.clone(); a.x += 0.2;
    const b = a.clone(), v = r.c.wrap.visible;
    d.collide(a); r.c.wrap.visible = false; d.collide(b); r.c.wrap.visible = v;
    return !v || !r.c.rt || r.c.root.visible || a.distanceTo(b) > 0.001;
  });
  check(!blocked, 'a budget-hidden villager does not block a tyre or walker in the yard');
  await page.close(); }

/* ===== 3. reduced motion: no startled hop; Hindi: the greeting is in Hindi ===== */
{ const { page, ev, until } = await boot({ q: 'low', lang: 'hi', reduce: true });
  const r = await ev(() => { const k = __k, D = k.routines.debug, d = k.story.debug, r = D.R[0], p = k.game.p, s = D.spots.find(__clearStep); D.dbg.all = true; D.dbg.hold = true; D.dbg.rain = 0; D.dbg.cool = 1e9; D.dbg.hour = 13;
    if (r.spot) r.spot.by = null; r.spot = s; s.by = r; r.c.rt = true; r.x = s.x; r.z = s.z; r.yaw = Math.atan2(-s.x, -s.z); r.st = 'do'; r.tm = 1e6; D.R[1].x = -30; D.R[1].z = -18; D.R[1].st = 'do'; D.R[1].tm = 1e6; if (D.R[1].spot) { D.R[1].spot.by = null; D.R[1].spot = null; }
    const x0 = r.x, z0 = r.z, a = Math.atan2(z0, x0), tx = -Math.sin(a), tz = Math.cos(a), sx = x0 - Math.cos(a) * 0.9 - tx * 9, sz = z0 - Math.sin(a) * 0.9 - tz * 9; let t = 0, maxY = 0;
    const v = d.W.rides.fleet[1]; p.pos.copy(v.mesh.position); d.W.rides.action(p.pos).go();
    __run(3, (tt, dt) => { t += dt; p.pos.set(sx + tx * 9 * t, 0, sz + tz * 9 * t); p.vel.set(tx * 9, 0, tz * 9); maxY = Math.max(maxY, r.y); });
    p.vel.set(0, 0, 0); d.W.rides.action(p.pos).go(); return { maxY, moved: Math.hypot(r.x - x0, r.z - z0), reduce: matchMedia('(prefers-reduced-motion: reduce)').matches }; });
  check(r.reduce && r.maxY === 0 && r.moved > 0.4, `reduced motion: they still step aside (${r.moved.toFixed(2)} m) but nobody hops`);
  const hi = await ev(() => { const D = __k.routines.debug, r = D.R[0], a = Math.atan2(r.z, r.x); D.dbg.cool = 20; document.getElementById('hint').classList.remove('show'); __k.story.debug.S.dlg = null; r.st = 'do'; r.tm = 1e6; r.rx = 0;
    __look(r.x + Math.cos(a) * 1.5, r.z + Math.sin(a) * 1.5, r.x, r.z); __run(1.2); return { text: D.bub.textContent, n: D.dbg.greets || 0, all: Object.values(D.WORDS).filter(l => !/^(Um Hilok|Dakay Din|Khuntau|Jale|Hako Katkom)/.test(l.en)).map(l => l.en).map(l => __k.story.tr(l)) }; });
  check(hi.n === 1 && !/[A-Za-z]{3,}/.test(hi.text), `Hindi: the greeting is in Hindi ("${hi.text}")`);
  check(hi.all.every(l => !/[A-Za-z]{3,}/.test(l)), 'every greeting line has its Hindi');
  /* --- a round at the khunt: the same people are the ring's spectators, and nobody is steered; afterwards the day goes on --- */
  await ev(() => { const D = __k.routines.debug; D.dbg.all = false; D.dbg.hold = false; __k.story.debug.villageRound(); });
  check(await until(() => __k.game.mode === 'play' && __k.game.villageRun), 'a round at the khunt starts');
  const rd = await ev(async () => { const k = __k, D = k.routines.debug, s0 = D.R.map(r => r.steps + r.coarse), T0 = D.T; await __gt(2.5);
    return { rt: k.crowd.filter(c => c.rt).length, stepped: D.R.some((r, i) => r.steps + r.coarse !== s0[i]) || D.T !== T0, inRing: k.crowd.filter(c => c.wrap.visible && Math.hypot(c.wrap.position.x, c.wrap.position.z) < 11.5).length, home: k.crowd.filter(c => c.wrap.visible).every(c => c.wrap.position.distanceTo(c.home) < 0.6 || c.reaction || c.goingHome), bub: D.bub.hidden }; });
  check(rd.rt === 0 && !rd.stepped && rd.bub, `during the round nobody has a routine and none is stepped (${rd.rt} out)`);
  check(rd.inRing === 0 && rd.home, `everybody stands at their spectator's place, nobody inside the ring (${rd.inRing})`);
  await ev(() => { __k.game.score = 1; __k.game.pitha = 1; __k.gameOver(); }); await until(() => !document.getElementById('overScreen').hidden, 15000); await ev(() => document.getElementById('menuBtn').click());
  check(await until(() => __k.game.mode === 'story' && __k.story.active() && !__k.game.villageRun, 15000), 'back to the village');
  await ev(() => { const d = __k.story.debug; d.S.dlg = null; document.getElementById('dlg').hidden = true; });
  check(await until(() => { const D = __k.routines.debug; return D.R.length === 2 && D.R.some(r => r.c.rt) && D.R.every(r => !r.c.rt || !__bad(r).length); }, 30000), 'and the spare people are about their day again, on free ground');
  await page.close(); }

/* --- you stand in somebody's way, a hundred times --- (30 Dec: one in six stood before you for over 3 s, the longest for 12) */
{ const { page, ev } = await boot();
  const o = await ev(() => { const D = __k.routines.debug, p = __k.game.p.pos, r = D.R[0], out = { n: 0, most: 0, eg: '', onto: 0, wall: 0 }, DT = 1 / 30; D.dbg.hold = true; D.dbg.all = true; D.dbg.hour = 8;
    for (let n = 0; n < 110; n++) { p.set(0, 0, 0); let t = 0; while (t < 90 && !(r.c.rt && r.st === 'go' && r.k < r.n && r.v > 0.8 && r.rx <= 0 && r.gr <= 0 && !r.follow)) { D.step(DT); t += DT; }
      for (let j = 0; j < (n * 7) % 60; j++) D.step(DT); if (r.st !== 'go' || r.k >= r.n) continue;
      const ax = r.path[r.k * 2] - r.x, az = r.path[r.k * 2 + 1] - r.z, d = Math.hypot(ax, az), at = Math.min(d, 0.95 + (n % 5) * 0.25), px = r.x + ax / d * at, pz = r.z + az / d * at; if (d < 0.9 || D.solid(px, pz)) continue;
      p.set(px, 0, pz); out.n++; let since = 0, x = r.x, z = r.z; for (let s = 0; s < 12; s += DT) { D.step(DT); const going = (r.st === 'go' || r.st === 'toLine') && r.rx <= 0 && r.gr <= 0;
        if (!going || Math.hypot(r.x - x, r.z - z) > 0.2) { since = 0; x = r.x; z = r.z; } else since += DT; if (since > out.most) { out.most = since; out.eg = `${r.st} at ${r.x.toFixed(1)},${r.z.toFixed(1)}, you at ${px.toFixed(1)},${pz.toFixed(1)}`; }
        if (Math.hypot(r.x - px, r.z - pz) < 0.5) out.onto++; if (D.solid(r.x, r.z)) out.wall++; } }
    return out; });
  check(o.n > 60 && o.most <= 3 && !o.onto && !o.wall, `you stand in somebody's way ${o.n} times: they walk round you or go elsewhere, never onto you (${o.onto}) or into a wall (${o.wall}); longest wait ${o.most.toFixed(1)} s (${o.eg})`); await page.close(); }

check(!realErrors(logs).length, 'no page errors ' + realErrors(logs).join(' | '));
await finish(browser);
