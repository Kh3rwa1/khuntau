// Everyday routines for the village people who are already there (same actors, one shared draw per type of load).
// The story keeps two dancers on the akhra's line; the others ("roamers") get things to do by the part of the day on the
// phone's clock or live weather area's clock: fetch water at the pump, take rice to the stall, visit a neighbour, talk in
// twos, sit on the log seat, watch the ring, walk out to the paddy's edge. They walk on a grid made from the game's own
// collision data (houses, props, fences, the ring, the pond and every place the story needs kept clear), shelter under an
// eave when it rains, step aside for a bicycle or motorcycle, greet you now and then, and go back to the dance line when
// somebody comes to drum. Loaded with import() after the villagers, like life.js; gets what it needs as one object C.
// Everyday life only: nothing here is a custom or a ritual.
import { seasonAt } from './season-cycle.js';
import { marketShift } from './economy.js';
import { WORDS } from './voices.js';

export function initRoutines(C) {
  const { game, houses, props, market, QUALITY, reduceMotion, sfx, pose, turnTo, camera, THREE } = C;
  const KEEP = 2;                                   // dancers the story keeps on the line (the two a slow phone still draws)
  const G = 0.5, HALF = 40, N = 160, NN = N * N;    // the walking grid: half-metre cells over 80 x 80 m
  const R_IN = 13.7, R_OUT = 36.5, PAD = 0.5, STRIDE = 2.18; // ring and land edge; body room; metres a second the Walk clip covers at speed 1, per unit of a person's scale (measured on the standing foot: 1.09 m/s for the smallest, 1.22 for the tallest)
  const WALK = 1.08, BRISK = 1.85, FAR2 = 42 * 42, EDGE = 0.36; // EDGE: a straight walk between two free cells can cut this far into a round place (half a cell's diagonal), so the places are drawn that much bigger
  const rand = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const gapA = (i) => 0.35 + (2 * Math.PI / 9) * i;
  const blk = new Uint8Array(NN), soft = new Uint8Array(NN), comp = new Uint8Array(NN);
  const ci = (v) => Math.floor((v + HALF) / G), cc = (i) => (i + 0.5) * G - HALF;
  const cell = (x, z) => { const ix = ci(x), iz = ci(z); return ix < 0 || iz < 0 || ix >= N || iz >= N ? -1 : iz * N + ix; };
  const blocked = (x, z) => { const i = cell(x, z); return i < 0 || blk[i] === 1; };
  const good = (x, z) => { const i = cell(x, z); return i >= 0 && !blk[i] && !soft[i] && comp[i] === 1; }; // a place to stand: free, not a kept-clear spot, reachable

  /* ---------- the grid, from the game's collision data ---------- */
  let I = null, P = null, fenceList = [], builtFor = '', doorC = [];
  const houseLocal = (h, x, z, out) => { const c = Math.cos(h.rot), s = Math.sin(h.rot), dx = x - h.x, dz = z - h.z; out[0] = dx * c - dz * s; out[1] = dx * s + dz * c; return out; };
  const houseWorld = (h, lx, lz, out) => { const c = Math.cos(h.rot), s = Math.sin(h.rot); out[0] = h.x + lx * c + lz * s; out[1] = h.z - lx * s + lz * c; return out; };
  const segD = (x, z, ax, az, bx, bz) => { const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez, t = L2 ? clamp(((x - ax) * ex + (z - az) * ez) / L2, 0, 1) : 0; return Math.hypot(x - ax - ex * t, z - az - ez * t); };
  const _l = [0, 0], _w = [0, 0];
  // is a body at (x, z) inside something solid? (true geometry, small pad: used for every step, and by the tests)
  function solid(x, z, pad = 0.3) {
    const r = Math.hypot(x, z); if (r < 12.9 || r > 37.5) return true;
    for (const h of houses) { houseLocal(h, x, z, _l); if (Math.abs(_l[0]) < h.w / 2 + pad && Math.abs(_l[1]) < h.d / 2 + pad) return true; }
    for (const f of fenceList) if (segD(x, z, f.ax, f.az, f.bx, f.bz) < pad + 0.05) return true;
    for (const o of props) if (!o.rt && Math.hypot(x - o.x, z - o.z) < (o.r || 0.5) + pad - 0.25) return true;
    if (P && Math.hypot(x - P.pond[0], z - P.pond[1]) < P.pond[2] + pad) return true;
    return false;
  }
  const kept = (x, z) => { for (const h of P.hard) if (Math.hypot(x - h[0], z - h[1]) < h[2]) return true; for (const l of P.lanes) if (segD(x, z, l[0], l[1], l[2], l[3]) < l[4]) return true; return false; };
  const legFree = (ax, az, bx, bz) => { for (let k = 0; k <= 8; k++) { const t = k / 8, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (solid(x, z, 0.3) || kept(x, z)) return false; } return true; };
  function build() {
    blk.fill(0); soft.fill(0); comp.fill(0);
    const disc = (arr, x, z, r) => { for (let iz = Math.max(0, ci(z - r)); iz <= Math.min(N - 1, ci(z + r)); iz++) for (let ix = Math.max(0, ci(x - r)); ix <= Math.min(N - 1, ci(x + r)); ix++) if (Math.hypot(cc(ix) - x, cc(iz) - z) < r) arr[iz * N + ix] = 1; };
    const lane = (arr, ax, az, bx, bz, r) => { for (let iz = Math.max(0, ci(Math.min(az, bz) - r)); iz <= Math.min(N - 1, ci(Math.max(az, bz) + r)); iz++) for (let ix = Math.max(0, ci(Math.min(ax, bx) - r)); ix <= Math.min(N - 1, ci(Math.max(ax, bx) + r)); ix++) if (segD(cc(ix), cc(iz), ax, az, bx, bz) < r) arr[iz * N + ix] = 1; };
    for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) { const r = Math.hypot(cc(ix), cc(iz)); if (r < R_IN || r > R_OUT) blk[iz * N + ix] = 1; }
    doorC = []; for (const h of houses) { const R = Math.hypot(h.w, h.d) / 2 + PAD + 0.3;
      for (let iz = Math.max(0, ci(h.z - R)); iz <= Math.min(N - 1, ci(h.z + R)); iz++) for (let ix = Math.max(0, ci(h.x - R)); ix <= Math.min(N - 1, ci(h.x + R)); ix++) { houseLocal(h, cc(ix), cc(iz), _l); if (Math.abs(_l[0]) < h.w / 2 + PAD + 0.1 && Math.abs(_l[1]) < h.d / 2 + PAD + 0.1) blk[iz * N + ix] = 1; }
      houseWorld(h, 0, h.d / 2 + 1.0, _w); disc(blk, _w[0], _w[1], 1.1); doorC.push([_w[0], _w[1], 1.1]); }                  // nobody stands in a doorway
    for (const o of props) if (!o.rt) disc(blk, o.x, o.z, (o.r || 0.5) + PAD);
    for (const f of fenceList) lane(blk, f.ax, f.az, f.bx, f.bz, PAD + 0.15);
    for (const [x, z, r] of P.hard) disc(blk, x, z, r + EDGE);                               // the story's places: kept clear
    for (const [ax, az, bx, bz, r] of P.lanes) lane(blk, ax, az, bx, bz, r + EDGE);
    for (const [x, z, r] of P.soft) disc(soft, x, z, r);                                     // walked through if need be, never stood on
    for (const [ax, az, bx, bz, r] of P.softLanes) lane(soft, ax, az, bx, bz, r);
    // what can be reached from the open ground beside the ring (a fenced garden cannot)
    let seed = -1; for (let k = 0; k < 72 && seed < 0; k++) { const a = k * Math.PI / 36, i = cell(Math.cos(a) * 15, Math.sin(a) * 15); if (i >= 0 && !blk[i]) seed = i; }
    if (seed >= 0) { let n = 0; heap[n++] = seed; comp[seed] = 1;
      while (n) { const i = heap[--n], ix = i % N, iz = (i / N) | 0;
        if (ix > 0 && !blk[i - 1] && !comp[i - 1]) { comp[i - 1] = 1; heap[n++] = i - 1; } if (ix < N - 1 && !blk[i + 1] && !comp[i + 1]) { comp[i + 1] = 1; heap[n++] = i + 1; }
        if (iz > 0 && !blk[i - N] && !comp[i - N]) { comp[i - N] = 1; heap[n++] = i - N; } if (iz < N - 1 && !blk[i + N] && !comp[i + N]) { comp[i + N] = 1; heap[n++] = i + N; } } }
    makeSpots();
  }

  /* ---------- finding a way: A* on the grid, then the corners pulled straight ---------- */
  const gS = new Float32Array(NN), from = new Int32Array(NN), seenG = new Uint16Array(NN), doneG = new Uint16Array(NN);
  const heap = new Int32Array(NN * 4), hk = new Float32Array(NN * 4), trail = new Int32Array(2000); let hn = 0, stamp = 0, plans = 0;
  const hpush = (i, k) => { if (hn >= heap.length - 1) return; let n = hn++; while (n > 0) { const p = (n - 1) >> 1; if (hk[p] <= k) break; heap[n] = heap[p]; hk[n] = hk[p]; n = p; } heap[n] = i; hk[n] = k; };
  const hpop = () => { const top = heap[0], i = heap[--hn], k = hk[hn]; let n = 0; for (;;) { let c = n * 2 + 1; if (c >= hn) break; if (c + 1 < hn && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; heap[n] = heap[c]; hk[n] = hk[c]; n = c; } heap[n] = i; hk[n] = k; return top; };
  const nearFree = (x, z) => { const i0 = cell(clamp(x, -HALF + 1, HALF - 1), clamp(z, -HALF + 1, HALF - 1)); if (!blk[i0] && comp[i0]) return i0; const ix0 = i0 % N, iz0 = (i0 / N) | 0; let best = -1, bd = 1e9;
    for (let d = 1; d <= 8 && best < 0; d++) for (let iz = iz0 - d; iz <= iz0 + d; iz++) for (let ix = ix0 - d; ix <= ix0 + d; ix++) { if (ix < 0 || iz < 0 || ix >= N || iz >= N) continue; const i = iz * N + ix; if (blk[i] || !comp[i]) continue; const dd = Math.hypot(cc(ix) - x, cc(iz) - z); if (dd < bd) { bd = dd; best = i; } }
    return best; };
  const los = (x0, z0, x1, z1) => { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 0.2)); for (let k = 0; k <= n; k++) { const t = k / n; if (blocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false; } return true; };
  const WP = 24;
  function plan(r, tx, tz) {
    plans++; const s = nearFree(r.x, r.z), t = nearFree(tx, tz); if (s < 0 || t < 0) return false;
    if (++stamp > 65000) { stamp = 1; seenG.fill(0); doneG.fill(0); }
    const txi = t % N, tzi = (t / N) | 0; hn = 0; gS[s] = 0; from[s] = -1; seenG[s] = stamp; hpush(s, 0); let found = false;
    while (hn) { const i = hpop(); if (doneG[i] === stamp) continue; doneG[i] = stamp; if (i === t) { found = true; break; }
      const ix = i % N, iz = (i / N) | 0;
      for (let k = 0; k < 8; k++) { const dx = k < 4 ? (k === 0) - (k === 1) : (k < 6 ? 1 : -1), dz = k < 4 ? (k === 2) - (k === 3) : (k % 2 ? -1 : 1), jx = ix + dx, jz = iz + dz; if (jx < 0 || jz < 0 || jx >= N || jz >= N) continue;
        const j = jz * N + jx; if (blk[j] || doneG[j] === stamp) continue; if (k >= 4 && (blk[iz * N + jx] || blk[jz * N + ix])) continue;      // no cutting a corner
        const g = gS[i] + (k < 4 ? 1 : 1.414) * (soft[j] ? 3 : 1); if (seenG[j] === stamp && gS[j] <= g) continue;
        gS[j] = g; from[j] = i; seenG[j] = stamp; hpush(j, g + Math.hypot(jx - txi, jz - tzi)); } }
    if (!found) return false;
    let n = 0; for (let i = t; i >= 0 && n < trail.length; i = from[i]) trail[n++] = i;                                                        // goal back to start
    let k = n - 1, w = 0; const P2 = r.path; let px = cc(trail[k] % N), pz = cc((trail[k] / N) | 0);
    if (Math.hypot(px - r.x, pz - r.z) > 0.3 || blocked(r.x, r.z)) { P2[0] = px; P2[1] = pz; w = 1; }                                                               // first out to a free cell (we stood under an eave, or close to a wall: the way straight from there can clip a corner)
    while (k > 0 && w < WP - 2) { let j = Math.max(0, k - 60); for (; j < k - 1; j++) if (los(px, pz, cc(trail[j] % N), cc((trail[j] / N) | 0))) break;
      k = j; px = cc(trail[k] % N); pz = cc((trail[k] / N) | 0); P2[w * 2] = px; P2[w * 2 + 1] = pz; w++; }
    if (k === 0 && cell(tx, tz) === t && w) { P2[(w - 1) * 2] = tx; P2[(w - 1) * 2 + 1] = tz; }                                                // the last point is the place itself
    r.n = w; r.k = 0; r.whole = k === 0; return w > 0 || Math.hypot(tx - r.x, tz - r.z) < 0.6;
  }

  /* ---------- places to be ---------- */
  let spots = [];
  const spot = (kind, x, z, o = {}) => { if (!good(x, z)) { let ok = false; for (let k = 0; k < 16 && !ok; k++) { const a = k * Math.PI / 4, d = k < 8 ? 0.6 : 1.2, nx = x + Math.cos(a) * d, nz = z + Math.sin(a) * d; if (good(nx, nz)) { x = nx; z = nz; ok = true; } } if (!ok) return null; }
    const s = Object.assign({ kind, x, z, fx: 0, fz: 0, by: null, leg: null, mate: null, no: 0 }, o); spots.push(s); return s; };
  function makeSpots() {
    for (const r of R) { free(r); r.want = null; } spots = [];
    const pol = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
    // watching the ring from its edge (not on the akhra's side, where the bowling lane and the dance line are)
    for (const g of [0.0, 1.0, 2.0, 3.0, 4.6, 5.3, 8.0]) { const [x, z] = pol(gapA(g) + 0.12, 14.4); spot('watch', x, z); }
    // the log seat in front of house 4 (the other log is the talking place: kept clear)
    { const a = gapA(4.0), [lx, lz] = pol(a, 17.4); for (const s4 of [-0.6, 0.6]) { const sx = lx - Math.sin(a) * s4, sz = lz + Math.cos(a) * s4, ax = sx - Math.cos(a) * 1.25, az = sz - Math.sin(a) * 1.25;
        if (Math.hypot(sx - P.talk[0], sz - P.talk[1]) > 3) spot('sit', ax, az, { leg: [sx - Math.cos(a) * 0.52, sz - Math.sin(a) * 0.52], fx: 0, fz: 0 }); } }
    // the hand pump: one at each side of it
    { const a = gapA(2.5), [x, z] = pol(a, 22.5);
      for (const side of [-1,1]) {
        const dx = -Math.sin(a)*side, dz = Math.cos(a)*side;
        const s = spot('pump', x+dx*1.75, z+dz*1.75, {fx:x, fz:z, handle:side>0});
        // Walk the last few centimetres from a grid point to the actual grip.
        // The handle end is nearly a metre from the pivot. Leave the
        // operator a forearm's length and the bucket side room for a pot.
        const stand=side>0 ? 1.24:1.42;
        const px=x+dx*stand, pz=z+dz*stand;
        if (s && legFree(s.x,s.z,px,pz)) s.leg=[px,pz];
      }
    }
    // the produce stall behind house 7: at the two ends of its counter, leaving the front to you
    if (market.produce && market.B) { const [cx, cz] = market.B(4.4, 5.54); for (const dx of [-2.0, 2.2]) { const [x, z] = market.B(4.4 + dx, 4.9); spot('stall', x, z, { fx: cx, fz: cz }); } }
    // a neighbour's door (not yours, and to one side of the doorway)
    for (const hi of [1, 3, 4, 6, 8]) { const h = houses[hi]; if (!h) continue; for (const sd of [-1, 1]) { houseWorld(h, sd * 1.7, h.d / 2 + 2.1, _w); const x = _w[0], z = _w[1]; houseWorld(h, 0, h.d / 2, _w); spot('door', x, z, { house: hi, fx: _w[0], fz: _w[1] }); } }
    households();
    // standing talking in twos, in the open ground between the ring and the houses
    for (const g of [1.0, 3.0, 5.0, 7.5, 8.5]) { const a = gapA(g) - 0.16, [x, z] = pol(a, 17.6), tx = -Math.sin(a) * 0.6, tz = Math.cos(a) * 0.6;
      const p = spot('talk', x - tx, z - tz), q = p && spot('talk', x + tx, z + tz); if (p && !q) spots.pop(); if (p && q) { p.mate = q; q.mate = p; p.first = true; } }
    // the edge of the paddy, looking out over it
    for (const g of [1.25, 3.8, 4.2, 6.8, 7.2]) { const [x, z] = pol(gapA(g), 34.6), [fx, fz] = pol(gapA(g), 60); spot('field', x, z, { fx, fz }); }
    // out of the rain: against a house's front wall under the eave, clear of the door
    for (let hi = 1; hi < houses.length; hi++) { const h = houses[hi]; for (const sd of [-1, 1]) { const lx = sd * (h.w / 2 - 0.75); houseWorld(h, lx, h.d / 2 + 0.48, _w); const sx = _w[0], sz = _w[1]; if (solid(sx, sz, 0.28)) continue;
        houseWorld(h, lx, h.d / 2 + 1.45, _w); const ax = _w[0], az = _w[1]; houseWorld(h, lx, h.d / 2 + 9, _w); const fx = _w[0], fz = _w[1], e = spot('eave', ax, az, { leg: [sx, sz], fx, fz });
        if (e && !legFree(e.x, e.z, sx, sz)) spots.pop(); } }                                                           // the last step to the wall must be clear too
  }
  // A resident and a caller each need their own reachable patch beside the
  // same door. Keep both clear of the step, with room to turn and talk.
  function households() {
    const homes = [], used = new Set();
    for (const s of spots.filter(s => s.kind === 'door')) {
      if (used.has(s.house)) continue;
      const h = houses[s.house];
      for (const a of [0, .7, -.7, 1.35, -1.35]) {
        const x = s.x + Math.sin(h.rot + a) * 1.45, z = s.z + Math.cos(h.rot + a) * 1.45;
        if (!good(x, z) || !los(s.x, s.z, x, z) || !legFree(s.x, s.z, x, z)) continue;
        s.first = true;
        s.mate = spot('visit', x, z, { mate: s, house: s.house, fx: s.x, fz: s.z });
        homes.push(s);
        used.add(s.house);
        break;
      }
    }
    for (const [i, r] of R.entries()) r.home = homes[i] || null;
  }

  const doorstep = [['inside', 'hungry', 'cook', 'tasty'], ['drink', 'alone', 'sober', 'laugh'], ['been', 'broke', 'liar', 'whatever'], ['been', 'roof', 'laugh', 'idiot'], ['inside', 'monkey', 'really', 'bit'], ['eaten', 'thief', 'hell', 'laugh']]; // lines of voices.js, said in turn
  let visitDue = 0, visitNumber = 0;
  function endVisit(v) {
    if (say?.visit === v) { say = null; bub.hidden = true; }
    if (!v.start) visitDue = Math.min(visitDue, T+12);
    for (const r of [v.host, v.guest]) {
      r.visit = null;
      r.talk = false;
      if (r.st === 'do') r.tm = Math.min(r.tm, rand(1, 3));
    }
  }
  // A visit starts between activities. Never interrupt a delivery, a
  // conversation with the player, a seated animation or a return to the line.
  function invite(r) {
    if (T < visitDue || r.rx > 0 || r.gr > 0 || I.S.dlg || gatherT || wet) return false;
    const available = o => o !== r && !o.follow && !o.offer && !o.meet && o.c.rt && o.c.wrap.visible && o.spot &&
      (o.st === 'go' || o.st === 'do') && !o.visit && !o.waterRun && !o.load && !o.want && !o.talk &&
      o.rx <= 0 && o.gr <= 0 && (['watch','door','stall'].includes(o.spot.kind) ||
        (o.st === 'go' && ['field','pump'].includes(o.spot.kind)) ||
        (o.spot.kind === 'talk' && !o.spot.mate.by));
    // Keep up a friendship, but sometimes visit a different household.
    const pal = R.find(o => o.i === r.pal && available(o));
    const other = pal && Math.random()<.65 ? pal : R.find(o => o!==pal && available(o)) || pal;
    if (!other) return false;
    const host = other.home && (r.lastHost || !r.home) ? other : r;
    const guest = host === r ? other : r, home = host.home;
    if (!home || (home.by && home.by !== host) || home.mate.by || home.no > T || home.mate.no > T) return false;
    // Route the free walker first. If the second path fails, release both.
    if (!go(r, r === host ? home : home.mate)) return false;
    if (!go(other, other === host ? home : home.mate)) {
      free(r); other.st = 'do'; other.tm = 1;
      return false;
    }
    host.load = guest.load = null;
    const lines = doorstep[visitNumber++ % doorstep.length];
    host.visit = guest.visit = { host, guest, lines, deadline: T + 85, start: 0, turn: -1 };

    visitDue = T + (part() === 'morning' ? 115 : 85);
    return true;
  }
  function visitStep(v) {
    const { host, guest } = v;
    if (wet || gatherT || T > v.deadline) { endVisit(v); return; }
    if (host.st !== 'do' || guest.st !== 'do') return;
    if (!v.start) { v.start = T; v.deadline = T + 15; host.lastHost = true; guest.lastHost = false; }
    if (T >= v.start + 14) {
      I.W.errands?.friends.people.exchange(host,guest);
      endVisit(v);
      return;
    }
    const turn = Math.floor((T - v.start) / 3.5);
    const speaker = turn % 2 ? guest : host;
    v.speaker = speaker;
    if (turn !== v.turn && T - v.start - turn * 3.5 > .7) {
      v.turn = turn;
      if (!say && speaker.seen && quiet() && Math.hypot(game.p.pos.x - speaker.x, game.p.pos.z - speaker.z) < 11) {
        const k = has(speaker, v.lines[turn]) ? v.lines[turn] : choose(speaker, REPLY[v.lines[turn - 1]] || TALK.any); if (k) utter(speaker, k, { back: 0, vol: 0.9 });
      }
    }
  }
  // A neighbour with time to spare can join a water run. Each has a
  // separate spot, their own trip home and a way to finish the job alone.
  let waterDue = 0;
  function leavePump(r) {
    const run = r.waterRun;
    if (!run) return;
    for (const member of [run.first, run.second]) {
      member.waterRun = null;
      member.pumping = false;
    }
  }
  function joinPump(r, was) {
    if (wet || gatherT || T < waterDue || part() === 'evening' || was === 'pump' ||
        !r.home || r.meet || r.follow || r.interest || r.load || r.home.by) return false;
    const other = R.find(o => o !== r && o.c.rt && o.home && !o.waterRun && !o.meet &&
      !o.visit && !o.load && !o.follow && !o.offer && !o.want && o.spot?.kind === 'pump' &&
      (o.st === 'go' || (o.st === 'do' && o.tm > 4)) && o.rx <= 0 && o.gr <= 0);
    if (!other) return false;
    const station = spots.find(s => s.kind === 'pump' && !s.by && s.no <= T &&
      Math.hypot(s.x - other.spot.x, s.z - other.spot.z) > 1.2);
    if (!station || !go(r, station)) return false;
    other.waterRun = r.waterRun = {first:other, second:r, deadline:T + 55, started:null};
    waterDue = T + 85;
    return true;
  }
  function waterStep(run) {
    const {first:a, second:b} = run;
    if (wet || gatherT || T > run.deadline || a.meet || b.meet || a.follow || b.follow ||
        a.spot?.kind !== 'pump' || b.spot?.kind !== 'pump') { leavePump(a); return; }
    if (a.st !== 'do' || b.st !== 'do') {
      // No endless waiting when a path is blocked. Off-screen steps can take 1.5 seconds.
      const waiting=a.st==='do' ? a : b.st==='do' ? b : null;
      if (waiting && T-waiting.arrived<12) waiting.tm=Math.max(waiting.tm,3);
      return;
    }
    if (run.started === null) {
      run.started = T;
      run.deadline = T + 12;
      a.tm = 8; b.tm = 9;
    }
  }
  // Carry a full basket to the stall, or take a pot of water back home.
  // These are the villagers' supplies. The player's farm is never touched.
  function finish(r) {
    const k = r.spot?.kind;
    if (r.meet?.waiting && r.meet.mealDay!=null) r.meet=null;
    if (!wet && !gatherT && (k === 'field' || k === 'pump')) {
      const dest = k === 'field' ? pickSpot(r, 'stall') : r.home;
      if (dest && !dest.by && dest.no <= T && go(r, dest)) {
        r.load = k === 'field' ? 'rice' : 'water';
        return;
      }
    }
    // Finish a job before meeting the player. Missed meetings never cost hearts.
    if (r.meet?.waiting) r.meet=null;
    if (k && !r.talk && !r.meet && invite(r)) return;
    next(r);
  }

  const PART = { // what the spare people do, by the part of the day (weights)
    morning: { field: 3, pump: 3, door: 2, watch: 1, talk: 1.5, stall: 1, sit: 0.5 },
    afternoon: { sit: 3, talk: 3, stall: 2, watch: 2, door: 1, pump: 1, field: 0.5 },
    evening: { watch: 3, talk: 3, door: 2, sit: 2, stall: 1, pump: 0.5, field: 0 } };
  const dbg = { hour: null, rain: null, all: false, cool: 20, hold: false }; // for the tests: a fixed hour, rain or no rain, everybody counted as in view, the greeting's gap, only stepped by hand
  const part = () => { const h = dbg.hour != null ? dbg.hour : (C.weather?.hour ?? new Date().getHours()); return h >= 5 && h < 11 ? 'morning' : h >= 11 && h < 16 ? 'afternoon' : 'evening'; };

  /* ---------- the roamers ---------- */
  const R = []; let T = 0, active = false, wet = false, dryT = 0, gatherT = 0, lastGreet = -99, checkT = 0;
  const dynX = new Float32Array(48), dynZ = new Float32Array(48), dynR = new Float32Array(48); let dn = 0, nSolid = 0;
  const POSE = [['UpperArmR', 'z', 0], ['LowerArmR', 'z', 0], ['UpperArmL', 'z', 0], ['LowerArmL', 'z', 0], ['Neck', 'x', 0], ['Abdomen', 'x', 0]];
  const setPose = (c, ur, lr, ul, ll, neck, abd) => { POSE[0][2] = ur; POSE[1][2] = lr; POSE[2][2] = ul; POSE[3][2] = ll; POSE[4][2] = neck; POSE[5][2] = abd; pose(c, POSE); };
  const anim = (r, name, ts = 1, once = false) => { const c = r.c; if (c.curName !== name) c.play(name, { fade: 0.25, ts, once }); else if (!once && c.actions[name]) c.actions[name].timeScale = ts; r.ts = name === 'Walk' ? ts : 0; };
  function adopt(list) {
    R.length = 0; visitDue = T + 6; waterDue = T;
    list.forEach((c, i) => { if (i < KEEP) { c.rt = false; return; }
      const r = c.rtRec || (c.rtRec = { c, path: new Float32Array(WP * 2) });
      Object.assign(r, { i, tripDue:0, waterRun:null, pumping:false, speaking:false, listening:false, glance:null, nextLook:0, gaze:0, nod:0, handHeight:0, meet:null, offer:null, follow:null, pal:I.W.errands?.friends.people.pal(i), interest:null, news:null, visit: null, lastHost: false, want: null, load: null, shift: i % 2 ? T + 45 : T, x: c.wrap.position.x, z: c.wrap.position.z, y: 0, yaw: c.wrap.rotation.y, st: 'line', n: 0, k: 0, whole: true, sp: WALK, spot: null, last: '', tm: rand(1, 4), ph: 0, wait: 0, mx: 0, mz: 0, mt: 0,
        stride: STRIDE * c.root.scale.x, acc: rand(0, 1.5), steps: 0, coarse: 0, v: 0, ts: 0, seen: false, greet: -99, gr: 0, rx: 0, rxT: 0, hop: 0, vx: 0, vz: 0, talk: false, wetMode: false, shown: false, base: c.sBase, goalX: 0, goalZ: 0 });
      c.rt = false; R.push(r); });
  }
  function free(r) {
    leavePump(r);
    r.glance=null;
    if (r.meet) r.meet.waiting=false;
    if (r.visit) endVisit(r.visit);
    r.load = null;
    r.want = null;
    if (r.spot) { if (r.spot.by === r) r.spot.by = null; r.spot = null; }
    r.talk = false;
  }
  const toLine = (r) => { r.follow=r.offer=null; r.walkingWith=false; free(r); r.st = 'line'; r.c.rt = false; r.tm = rand(4, 13); r.wetMode = false; r.gr = 0; r.rx = 0; r.y = 0; };
  function pickSpot(r, kind) {
    if (kind === 'door' && r.home) return !r.home.by && r.home.no <= T ? r.home : null;
    let best = null, bs = -1; for (const s of spots) { if (s.kind !== kind || s.by || s.no > T) continue; if (kind === 'talk' && s.mate.by == null && !s.first) continue;
      let sc = Math.random(); if (kind === 'eave') sc = 100 - Math.hypot(s.x - r.x, s.z - r.z); if (kind === 'talk' && s.mate.by) sc += 5; if (sc > bs) { bs = sc; best = s; } }
    return best;
  }
  function markProgress(r) { r.mt = 0; r.mx = r.x; r.mz = r.z; }
  function go(r, s, sp = WALK) {
    if (r.spot !== s) free(r);
    if (!plan(r, s.x, s.z)) return false;
    if (s.leg && r.whole && r.n < WP) { r.path[r.n * 2] = s.leg[0]; r.path[r.n * 2 + 1] = s.leg[1]; r.n++; }
    if (r.st !== 'go' && r.st !== 'toLine') markProgress(r);
    r.spot = s; s.by = r; r.st = 'go'; r.sp = sp; r.wait = 0; r.goalX = s.x; r.goalZ = s.z; return true; }
  // Select the activity first. Availability and walking routes are handled in next.
  function chooseActivity(was, roll, favourite) {
    // Weather, appointments and deliveries have already had first choice.
    const weights = PART[part()], activity = seasonAt().activity;
    const weight = k => weights[k] * (activity[k] || 1) * (k === favourite ? 3 : 1);
    let total = 0;
    for (const k in weights) if (k !== was && (k !== 'talk' || R.length > 1)) total += weight(k);
    let x = roll * total;
    for (const k in weights) {
      if (!weights[k] || k === was || (k === 'talk' && R.length < 2)) continue;
      x -= weight(k);
      if (x <= 0) return k;
    }
    return '';
  }
  function next(r) {
    r.offer=null;
    const was = r.spot ? r.spot.kind : r.last; free(r); r.last = was; r.ph = 0; r.wetMode = false;
    if (wet) { const s = pickSpot(r, 'eave'); if (s && go(r, s, BRISK)) { r.wetMode = true; return; } }
    if (!wet && r.meet) {
      const place = pickSpot(r,r.meet.kind);
      if (place && go(r,place,BRISK)) return;
    }
    if (!wet && T >= r.shift) {
      // Surplus draws shoppers. On a rice shortage a second worker can
      // take a daytime field shift, never abandoning an existing delivery.
      const supply = I.W.farm?.state?.().market?.stock;
      const daytime = part() !== 'evening';
      const task = (supply && marketShift(supply, daytime, was)) || (daytime && !(r.i % 2) ? 'field' : 'pump');
      r.shift = T + rand(95, 145);
      const place = task !== was && pickSpot(r, task);
      if (place && go(r, place)) return;
    }
    // A recent deed or news from tea can change the next free choice.
    if (!wet && r.interest) {
      const kind=r.interest;
      r.interest=null;
      if (kind!==was && PART[part()][kind]>0) {
        const place=pickSpot(r,kind);
        if (place && go(r,place)) return;
      }
    }
    // After a supper a guest may set out first. Claim no destination
    // until the normal route planner has found a path. A missed meeting
    // frees the spot and never spends the memory.
    if (!wet && !gatherT && !r.meet && r.st==='do' && was && T >= (r.tripDue || 0)) {
      const trip=I.W.errands?.friends.people.freeTrip?.(r);
      if(trip && trip.kind!==was){
        const place=pickSpot(r,trip.kind);
        if(place && go(r,place)){
          r.meet={...trip,waiting:false,patience:55};
          r.tripDue=T+240;
          return;
        }
      }
    }
    // Only redirect spare time. Paid deliveries, safe shelter, personal
    // meetings and recent news retain priority over a trip for the village.
    const errand=!wet && !r.meet && I.W.errands?.events?.shift(part()!=='evening');
    if (errand && errand!==was) {
      const place=pickSpot(r,errand);
      if (place && go(r,place)) return;
    }
    if (joinPump(r, was)) return;
    const favourite=I.W.errands?.friends.people.favourite(r);
    for (let tries = 0; tries < 5; tries++) {
      const kind = chooseActivity(was, Math.random(),favourite);
      const s = kind && pickSpot(r, kind); if (!s || !go(r, s)) continue;
      if (kind === 'talk' && !s.mate.by) { let m = null; for (const o of R) if (o !== r && !o.follow && !o.offer && !o.meet && o.st === 'do' && !o.wetMode && !o.talk && !o.visit && !o.load && !o.want && o.spot && !['field','pump','sit'].includes(o.spot.kind) && o.c.wrap.visible && (!m || Math.random() < 0.5)) m = o; if (m) { m.tm = Math.min(m.tm, rand(0.5, 2)); m.want = s.mate; } } // somebody to talk to
      return; }
    r.st = 'do'; r.tm = rand(2, 4); r.spot = null;                                                                 // nowhere to go just now: stand a moment
  }
  function arrive(r, initial = false) { r.st = 'do'; r.ph = 0; r.v = 0; r.ts = 0; const k = r.spot ? r.spot.kind : '';
    // Settling the cast on a load is not a completed trip.
    if (!initial && k === 'stall') I.W.farm?.visitMarket?.(r.load === 'rice');
    if (!initial && !wet) I.W.errands?.events?.arrive(r,part()!=='evening');
    r.arrived = T;
    if (!initial && !r.load && !r.visit && r.meet && r.meet.kind===k && !wet) {
      r.meet.waiting=true;
      r.tm=r.meet.patience;
      return;
    }
    r.tm = r.visit ? 100 : r.load ? 5 : k === 'eave' ? 1e6 : k === 'talk' ? rand(11, 15) : k === 'sit' ? rand(14, 24) : k === 'field' ? rand(7, 12) : rand(7, 14); }
  // put somebody straight at a place (the village fading in, or far out of sight): no walking shown
  function settle(r) { for (let t = 0; t < 6; t++) { next(r); if (r.st === 'go' && r.spot) { const s = r.spot; r.x = s.leg ? s.leg[0] : s.x; r.z = s.leg ? s.leg[1] : s.z; r.yaw = Math.atan2(s.fx - r.x, s.fz - r.z); arrive(r, true); r.tm = rand(3, 12); return; } }
    r.st = 'line'; r.c.rt = false; }

  /* ---------- one step of one person ---------- */
  function bodyAhead(r, dirx, dirz, reach, n = dn) { for (let k = 0; k < n; k++) { const bx = dynX[k] - r.x, bz = dynZ[k] - r.z, d = Math.hypot(bx, bz); if (d < 0.05 || d > dynR[k] + reach) continue; if ((bx * dirx + bz * dirz) / d > 0.35) return k; } return -1; }
  // a step that goes deeper into the ring's edge or a place the story keeps clear (paths keep out; a late turn at a corner could cut in)
  const deeper = (x0, z0, x1, z1) => { const r1 = Math.hypot(x1, z1); if (r1 < R_IN - 0.4 && r1 < Math.hypot(x0, z0)) return true;
    for (const L of [P.hard, doorC]) for (const h of L) { const d1 = Math.hypot(x1 - h[0], z1 - h[1]); if (d1 < h[2] - 0.2 && d1 < Math.hypot(x0 - h[0], z0 - h[1])) return true; }
    for (const l of P.lanes) { const d1 = segD(x1, z1, l[0], l[1], l[2], l[3]); if (d1 < l[4] - 0.2 && d1 < segD(x0, z0, l[0], l[1], l[2], l[3])) return true; } return false; };
  function move(r, dt) {
    if (r.follow && r.k>=r.n) { r.v=0; anim(r,'Idle'); return; }
    if (r.k >= r.n) { if (r.st === 'toLine') { if (Math.hypot(r.base.x - r.x, r.base.z - r.z) < 0.2) { r.v = 0; anim(r, 'Idle'); r.yaw = turnTo(r.yaw, r.c.sYaw, 6, dt); if (Math.abs(wrapA(r.c.sYaw - r.yaw)) < 0.12) toLine(r); return; } r.path[0] = r.base.x; r.path[1] = r.base.z; r.n = 1; r.k = 0; }
      else if (!r.whole && r.spot) { const s = r.spot; if (!go(r, s, r.sp)) next(r); return; } else { arrive(r); return; } }
    let tx = r.path[r.k * 2], tz = r.path[r.k * 2 + 1], dx = tx - r.x, dz = tz - r.z, d = Math.hypot(dx, dz);
    const stopping=r.spot?.handle && r.k===r.n-1 ? .035:.16;
    if (d < stopping) { r.k++; if (r.k >= r.n) { move(r, dt); return; } tx = r.path[r.k * 2]; tz = r.path[r.k * 2 + 1]; dx = tx - r.x; dz = tz - r.z; d = Math.hypot(dx, dz) || 1e-6; }
    const want = Math.atan2(dx, dz); r.yaw = turnTo(r.yaw, want, 5.5, dt); const err = Math.abs(wrapA(want - r.yaw));
    let sp = r.sp * clamp(Math.cos(err) * 1.6 - 0.6, 0, 1); const fx = Math.sin(r.yaw), fz = Math.cos(r.yaw);
    if (r.ghost > 0) r.ghost -= dt; let b = sp > 0 ? bodyAhead(r, fx, fz, 0.62, r.ghost > 0 ? nSolid : dn) : -1;
    if (b >= 0) { const bx = dynX[b] - r.x, bz = dynZ[b] - r.z, on = bx * fx + bz * fz, go = Math.min(on, d, 0.62); if (Math.hypot(bx - fx * go, bz - fz * go) > dynR[b] + 0.35) b = -1; } // near, but this step does not come close to it
    if (b >= 0) { sp = 0; r.wait += dt; if (r.wait > 0.45) { r.wait = 0;
        // the second time within moments (both stepped to the same side): shoulder past. No room beside them at all: turn round, soon (below)
        r.tight = !sidestep(r, b, dx / d, dz / d); if (!r.tight) { if (b >= nSolid && T - (r.danced ?? -9) < 2) r.ghost = 2.5; r.danced = T; } } } else r.wait = Math.max(0, r.wait - dt * 0.5);
    let st = Math.min(d, sp * dt); const nx = r.x + fx * st, nz = r.z + fz * st;
    const meant = st;
    if (st > 0 && solid(nx, nz) && !solid(r.x, r.z)) st = 0;                                                       // never into a wall, a fence or a prop
    if (st > 0 && deeper(r.x, r.z, nx, nz)) st = 0;                                                               // turning late at a corner: never deeper into the ring or a kept-clear place
    if (meant > 0 && !st) { // the way from here clips a corner or a doorway: one step clear of it, or a new way to the same place; at once, not after a second and a half against the wall
      if ((r.cut = (r.cut || 0) + dt) > 0.2) { r.cut = -0.2; r.cuts = (r.cuts || 0) + 1;
        if (!aside(r, tx, tz, true) && !r.follow) { if (r.cuts > 1 && r.st === 'go') aside(r, tx, tz, false); else if (r.st === 'toLine') plan(r, r.base.x, r.base.z); else if (r.spot) go(r, r.spot, r.sp); } } }
    else if (st > 0) r.cut = r.cuts = 0;
    r.x += fx * st; r.z += fz * st; r.v = st / dt;
    if (r.follow && r.v>2.35) anim(r,'Run',r.v/(7.3*r.c.root.scale.x));
    else if (r.v > 0.12) anim(r, 'Walk', r.v / r.stride); else anim(r, 'Idle');
    if (r.load) setPose(r.c, .54, 1.09, -.54, -1.09, .05, .06);
    // Time from the last real displacement. Fixed sampling windows could count
    // the last stride before a blockage as progress for another whole window.
    // Changing plans for rain or a drum call does not move the walker either.
    if ((r.x - r.mx) ** 2 + (r.z - r.mz) ** 2 > 0.2 ** 2) markProgress(r);
    else if ((r.mt += dt) >= (b >= 0 && (b < nSolid || r.tight) ? 1 : 1.5)) { // sooner when there is no room, or when it is you, a vehicle or the animal: that will not walk on, and in a dead end the first new way can lead through you again
      markProgress(r);
      r.ghost = 4; // squeeze past other people, never the player, a vehicle or the animal
      if (r.follow) { r.follow.replan=0; r.k=r.n; }
      else if (r.st === 'toLine') {
        if (!plan(r, r.base.x, r.base.z)) { r.x = r.base.x; r.z = r.base.z; toLine(r); }
      } else {
        // a place whose way does not begin with what stands here (you, a vehicle, the animal)
        let way = false; for (let t = 0; t < 8 && !way; t++) {
          if (r.spot) r.spot.no = T + (t ? 3 : 40);
          next(r);
          const ax = r.path[r.k * 2] - r.x, az = r.path[r.k * 2 + 1] - r.z, a = Math.hypot(ax, az);
          way = r.st !== 'go' || a < 0.01 || bodyAhead(r, ax / a, az / a, 0.62, nSolid) < 0;
        }
        if (!way) aside(r, tx, tz, false); // a dead end, and you in its mouth: a step back, and round you from there
      }
    }
  }
  // one step to where nothing holds you: from there the way goes on (on), or is looked for anew
  function aside(r, tx, tz, on) { for (const d of [0.45, 0.8]) for (let k = 0; k < 16; k++) { const a = r.yaw + (k % 2 ? 1 : -1) * ((k + 1) >> 1) * Math.PI / 8, px = r.x + Math.sin(a) * d, pz = r.z + Math.cos(a) * d; if (blocked(px, pz)) continue;
      let ok = true; for (let q = 0; q < nSolid && ok; q++) ok = Math.hypot(dynX[q] - px, dynZ[q] - pz) > dynR[q] + 0.5;
      for (let q = 1; q <= 4 && ok; q++) { const x = r.x + (px - r.x) * q / 4, z = r.z + (pz - r.z) * q / 4; ok = !solid(x, z) && !deeper(r.x, r.z, x, z); } if (!ok) continue;
      if (on) { let free = los(px, pz, tx, tz); for (let q = 1, m = Math.ceil(Math.hypot(tx - px, tz - pz) / 0.3); q < m && free; q++) free = !deeper(px, pz, px + (tx - px) * q / m, pz + (tz - pz) * q / m); if (!free || r.n >= WP) continue;
        for (let k = r.n; k > r.k; k--) { r.path[k * 2] = r.path[k * 2 - 2]; r.path[k * 2 + 1] = r.path[k * 2 - 1]; } r.n++; r.path[r.k * 2] = px; r.path[r.k * 2 + 1] = pz; }
      else { r.path[0] = px; r.path[1] = pz; r.n = 1; r.k = 0; r.whole = false; } return true; } return false; }
  // Round a body in the way, on the side it is not. The point beside it must lie well off the line to it: at 66 degrees (until
  // 30 Dec) the body still counted as straight ahead, so nobody took the first step, and somebody you stood in front of could wait 12 s.
  const ROUND = [[1.15, 0.25], [0.85, 0], [1.15, -0.4], [0.7, -0.6]];
  // like los(), for somebody who already stands in the margin along a wall (every step from there failed los() at its first point)
  const wayOut = (x0, z0, x1, z1) => { let out = false; for (let k = 0; k <= 8; k++) { const x = x0 + (x1 - x0) * k / 8, z = z0 + (z1 - z0) * k / 8; if (k && solid(x, z)) return false; if (!blocked(x, z)) out = true; else if (out) return false; } return true; };
  function sidestep(r, b, ux, uz) { const bx = dynX[b] - r.x, bz = dynZ[b] - r.z, side = (ux * bz - uz * bx) > 0 ? 1 : -1, tx = r.path[r.k * 2], tz = r.path[r.k * 2 + 1];
    for (const on of [true, false]) for (const [wide, ahead] of ROUND) for (const s of [side, -side]) { const px = r.x + uz * s * wide + ux * ahead, pz = r.z - ux * s * wide + uz * ahead;
      if (blocked(px, pz) || !wayOut(r.x, r.z, px, pz) || (on && !los(px, pz, tx, tz))) continue;                  // first a point the way goes on from
      let hit = false; for (let k = 0; k < dn; k++) if (Math.hypot(dynX[k] - px, dynZ[k] - pz) < dynR[k] + 0.45) hit = true; if (hit) continue;
      if (r.n < WP) { for (let k = r.n; k > r.k; k--) { r.path[k * 2] = r.path[k * 2 - 2]; r.path[k * 2 + 1] = r.path[k * 2 - 1]; } r.n++; r.path[r.k * 2] = px; r.path[r.k * 2 + 1] = pz; } return true; } return false; }
  function act(r, dt) {
    const s = r.spot, c = r.c, k = s ? s.kind : ''; r.v = 0; r.tm -= dt;
    if (r.want && !wet) { const w = r.want; r.want = null; if (!w.by && w.mate.by && go(r, w)) return; }                // called over for a talk
    let fx = s ? s.fx : r.x + Math.sin(r.yaw), fz = s ? s.fz : r.z + Math.cos(r.yaw), turn = 3.2;
    if (r.visit) {
      const v = r.visit, m = v.host === r ? v.guest : v.host;
      fx = m.x; fz = m.z; r.talk = !!v.start;
    }
    if (k === 'talk') { const m = s.mate.by; r.talk = !!(m && m.st === 'do' && m.spot === s.mate); if (r.talk) { fx = m.x; fz = m.z; if (!m.talk) r.tm = Math.max(r.tm, 9); } else { fx = 0; fz = 0; if (m && m.st === 'go' && m.spot === s.mate) r.tm = Math.max(r.tm, 4); /* the other one is on the way */ } }
    if (k === 'watch') { fx = game.b.pos.x; fz = game.b.pos.z; if (Math.hypot(fx, fz) > 12) { fx = 0; fz = 0; } turn = 1.6; }
    if (k === 'sit') { fx = 0; fz = 0; }
    if (r.waterRun && r.waterRun.started === null) {
      const mate = r === r.waterRun.first ? r.waterRun.second : r.waterRun.first;
      if (Math.hypot(mate.x-r.x, mate.z-r.z) < 6) { fx = mate.x; fz = mate.z; }
    }
    if (r.rx <= 0 && r.gr <= 0) r.yaw = turnTo(r.yaw, Math.atan2(fx - r.x, fz - r.z), turn, dt);
    const t = T + r.i * 1.7;
    if (k === 'sit') { if (r.ph === 0 && Math.abs(wrapA(Math.atan2(-r.x, -r.z) - r.yaw)) < 0.25) { r.ph = 1; anim(r, 'SitDown', 1, true); }
      if (r.ph === 0) anim(r, 'Idle'); if (r.ph === 1 && r.tm <= 1.1) { r.ph = 2; anim(r, 'StandUp', 1, true); } }
    else { anim(r, 'Idle');
      if (r.gr > 0 || r.rx > 0) { /* posed by the greeting or the look */ }
      else if (r.talk) { const mine = hasFloor(r), g = mine ? 0.5 + 0.5 * Math.sin(t * 5.2) : 0; setPose(c, mine ? 0.55 + 0.2 * g : 0, mine ? 0.9 + 0.5 * g : 0, 0, 0, mine ? 0 : 0.07 + 0.07 * Math.sin(t * 2.6), 0);
        if (mine && r.seen && Math.random() < dt * 0.9) { const v = sfx.near(r, 11); if (v > 0 && sfx.gate('chatter', 1.1)) { const V = vo(); if (v > 0.3 && !say && !answer && T - lastGreet > 5 && (!V || V.since() > 6) && Math.random() < 0.6 && quiet()) { const k = choose(r, TALK.any.concat(TALK[part()])); if (k) { lastGreet = Math.max(lastGreet, T - dbg.cool + 5); utter(r, k, { vol: 0.5 + v * 0.5, back: 0.9 }); } } /* close enough to follow what two of them are saying */ else sfx.chatter(v * 0.7, r); if (Math.random() < 0.08) sfx.laugh(v * 0.5); } } }
      else if (k === 'watch' || k === 'eave') setPose(c, 0.5, 1.45, -0.5, -1.45, k === 'eave' ? 0.1 : 0, k === 'eave' ? 0.07 : 0)                 // arms folded
      else if (k === 'pump') {
        const run = r.waterRun;
        if (run && run.started === null) setPose(c, .18, .65, -.1, -.15, -.06, .02);
        else if (s.handle && r.tm > 1.4 && Math.hypot(r.x-s.fx,r.z-s.fz)<1.34 &&
                 Math.abs(wrapA(Math.atan2(fx-r.x,fz-r.z)-r.yaw))<.3 && I.pumpStroke) {
          const age=T-(run ? run.started : r.arrived);
          // Start with a downstroke. The arm extends fully only after
          // the last walking stride has blended into a standing pose.
          const stroke = reduceMotion ? 0 : Math.cos(Math.PI*age*.92)**2;
          r.pumping=I.pumpStroke(stroke);
          setPose(c, 1.32-.52*stroke, .36+.24*stroke, -.6, -.48, .1, .12+.32*stroke);
        } else {
          const g = reduceMotion ? 0 : Math.sin(t * 3.1);
          setPose(c, .75+.12*g, .45, -.75+.12*g, -.45, .2, run ? .54 : .36);
        }
      }
      else if (k === 'field' || k === 'stall' || r.load) {
        const bend = reduceMotion ? .35 : .5 - .5 * Math.cos(t * (k === 'field' ? 2.35 : 1.65));
        setPose(c, .65 + .22*bend, .9 - .45*bend, -.65 - .22*bend, -.9 + .45*bend, .12, .1 + .65*bend);
      }
      else if (k === 'door') { const g = Math.max(0, Math.sin(t * 0.7)) * (0.5 + 0.5 * Math.sin(t * 4.4)); setPose(c, 0.5 * g, 0.9 * g, 0, 0, 0.05 * Math.sin(t * 1.9), 0); }
      else setPose(c, 0, 0, 0, 0, 0, 0); }
    if (r.tm <= 0) { if (wet && k === 'eave') r.tm = 1e6; else finish(r); }
  }
  // a bicycle or motorcycle coming: turn to look; if it will pass close, a step out of its way first; very close and fast, a start
  function vehicle(r, dt, ride, cart) {
    if (r.rx > 0) { r.rx -= dt;
      if (r.rxT > 0) { r.rxT -= dt; const want = Math.atan2(r.vx, r.vz); r.yaw = turnTo(r.yaw, want, 10, dt); const fx = Math.sin(r.yaw), fz = Math.cos(r.yaw), e = Math.abs(wrapA(want - r.yaw));
        let st = e < 0.9 ? 1.7 * dt : 0; if (st && (blocked(r.x + fx * (st + 0.25), r.z + fz * (st + 0.25)) || solid(r.x + fx * st, r.z + fz * st))) { st = 0; r.rxT = 0; }
        r.x += fx * st; r.z += fz * st; r.v = st / dt; if (r.v > 0.12) anim(r, 'Walk', r.v / r.stride); else anim(r, 'Idle'); }
      else { r.v = 0; r.yaw = turnTo(r.yaw, Math.atan2(game.p.pos.x - r.x, game.p.pos.z - r.z), 7, dt); anim(r, 'Idle'); setPose(r.c, 0, 0, 0, 0, 0, 0); }
      if (!r.hopd && !reduceMotion && ride) { const pv = game.p.vel, pp = game.p.pos; if (Math.hypot(pv.x, pv.z) > 5.5 && Math.hypot(pp.x - r.x, pp.z - r.z) < 2.4) { r.hopd = 1; r.hop = 0.34; } }
      if (r.hop > 0) { r.hop -= dt; r.y = Math.max(0, Math.sin((1 - r.hop / 0.34) * Math.PI)) * 0.16; if (r.hop <= 0) r.y = 0; }
      if (r.rx <= 0) { r.y = 0; r.hop = 0; if (r.st === 'go' && r.spot) { const s = r.spot; if (!go(r, s, r.sp)) next(r); } }                    // and on with the day
      return true; }
    if (!ride && !cart) return false;
    const p = game.p.pos, v = game.p.vel, sp = Math.hypot(v.x, v.z); if (sp < (cart ? .8 : 2)) return false;
    const rx = r.x - p.x, rz = r.z - p.z, far = Math.hypot(rx, rz); if (far > 9) return false;
    // The team reaches a pedestrian well before the axle does.
    const along=(rx*v.x+rz*v.z)/(sp*sp), tr=along-(cart?3.2/sp:0);
    const tc=clamp(along,0,cart?1.6+3.2/sp:1.5), mx=rx-v.x*tc, mz=rz-v.z*tc, miss=Math.hypot(mx,mz);
    if (tr < 0 || tr > 1.6 || miss > 4.2) return false;                                                       // going away, or passing wide
    if (r.spot && r.spot.kind === 'sit' && r.ph > 0) return false;                                                 // seated: let it pass
    r.rx = 1.9; r.rxT = 0; r.gr = 0; r.hopd = 0; if (!say && T - bumped > 6 && quiet(true)) { const k = choose(r, NEAR); if (k) { bumped = T; utter(r, k, { cut: true, riding: true, vol: 1.2, back: 0.35 }); } }
    if (miss < (cart ? 2.15 : 1.7)) { const s = miss > 0.05 ? 1 / miss : 0; r.vx = s ? mx * s : -v.z / sp; r.vz = s ? mz * s : v.x / sp; r.rxT = cart ? 1.15 : .62;                 // straight out of its line
}
    else r.hopd = 1;
    return true;
  }
  // Batch the small loads by shape. A carrier costs nothing extra outside
  // the near view. Props are visual only, never obstacles or items to loot.
  const loads = new Map(), anchor = new THREE.Object3D();
  function vessel(kind) {
    const parts = [], clay = 0xae4924, straw = 0xe1a947;
    const band = (top, bottom, height, y, color) => parts.push(
      C.kit.vc(new THREE.CylinderGeometry(top, bottom, height, 12).translate(0, y, 0), color));
    if (kind === 'water') {
      band(.18, .1, .15, -.075, clay);
      band(.08, .18, .11, .055, clay);
      band(.09, .08, .06, .14, 0xc86032);
      band(.105, .105, .026, .174, 0xffce69);
      band(.084, .084, .01, .19, 0x54c7d7);
      band(.182, .182, .025, 0, 0xffe2a5);
    } else {
      band(.24, .16, .17, 0, straw);
      for (let i = 0; i < 3; i++) {
        const r = .193 + .026*i;
        band(r, r, .02, -.035 + .06*i, 0x924a21);
      }
      band(.09, .225, .075, .123, 0xffebae);
      for (let i = 0; i < 7; i++) parts.push(C.kit.vc(new THREE.SphereGeometry(.055, 5, 3)
        .translate(Math.cos(i)*.118,.137,Math.sin(i)*.118), i%2 ? 0xffdc72 : 0xffebae));
    }
    const m = new THREE.InstancedMesh(C.mergeGeometries(parts), C.kit.houseVC, R.length);
    parts.forEach(g => g.dispose());
    m.name = 'carried-' + kind; m.frustumCulled = false; m.count = 0;
    C.scene.add(m);
    return m;
  }
  function supplies(out) {
    for (const m of loads.values()) { m.count = 0; m.visible = false; }
    for (const r of R) {
      r.handHeight=0;
      if (!out) continue;
      if (!r.shown || !r.c.rt || !r.c.root.visible || Math.hypot(game.p.pos.x-r.x,game.p.pos.z-r.z) > 13) continue;
      const k = r.spot?.kind;
      const unloading = r.load && r.st === 'do';
      const kind = r.load || (r.st === 'do' && (k === 'field' ? 'rice' : k === 'pump' ? 'water' : null));
      if (!kind || (unloading && T-r.arrived>2.5)) continue;
      if (!loads.has(kind)) loads.set(kind, vessel(kind));
      const m = loads.get(kind);
      const ground = kind === 'water' ? .16 : .1;
      const lift = r.st === 'go' ? 1 : unloading ? clamp(1-(T-r.arrived),0,1) : clamp(1-r.tm,0,1);
      r.loadBeat=T*10;
      const bob = !reduceMotion && r.v > .1 ? .018*Math.sin(r.loadBeat) : 0;
      const height=ground + (.76-ground)*lift + bob;
      if (lift>0) { r.handHeight=height; r.handZ=.58-.2*lift; }
      anchor.position.set(r.x,height+r.y,r.z);
      anchor.rotation.y = r.yaw;
      anchor.translateZ(.58-.2*lift); anchor.updateMatrix();
      m.setMatrixAt(m.count++,anchor.matrix); m.instanceMatrix.needsUpdate = true; m.visible = true;
    }
  }

  /* ---------- greeting ---------- */
  // Everything they say in passing is Santali that people wrote (voices.js), each villager always in the same voice. What stands
  // over their head is what you hear, with its meaning: never another line. TALK: what fits the hour, the weather and what they
  // are doing. REPLY: what the nearest neighbour answers. Johar is for meeting somebody, so it is one line among many.
  const vo = () => C.voices?.(), kin = r => r.c.kind !== 'man', voiceOf = r => vo()?.voiceOf(kin(r), r.i) || (kin(r) ? 'w' : 'm') + (1 + (r.i & 1));
  const TALK = { any: ['where', 'been', 'crazy', 'monkey', 'thief', 'broke', 'roof', 'bit', 'snake', 'famous', 'drink', 'alone', 'jealous', 'stink', 'eaten', 'hungry', 'walk', 'dream', 'johar', 'sohrai'],
    morning: ['eaten', 'head', 'cook', 'norun', 'getup'], afternoon: ['drink', 'cook', 'hungry', 'fish', 'bow'], evening: ['drink', 'alone', 'tamak', 'dance', 'eaten'], wet: ['inside', 'inside', 'hurry', 'cold', 'drink', 'cook', 'hungry'],
    winter: ['cold'], summer: ['drink', 'head'], monsoon: ['inside', 'hurry'], harvest: ['reap'], field: ['reap', 'hurry', 'head', 'snake'], watch: ['bull', 'pitha', 'scared', 'dying', 'first'], friend: ['friend', 'walk', 'been', 'drink', 'nice', 'jealous', 'eaten'] };
  const REPLY = { crazy: ['really', 'mad', 'liar'], monkey: ['liar', 'really', 'laugh', 'mad'], thief: ['really', 'liar', 'hell'], broke: ['idiot', 'laugh', 'whatever', 'hell'], roof: ['laugh', 'mad', 'idiot', 'fell'], bit: ['laugh', 'really', 'liar'], snake: ['liar', 'really', 'hell', 'mad'],
    famous: ['whatever', 'jealous'], drink: ['alone', 'head', 'sober', 'hurry'], alone: ['liar', 'sober', 'mad'], jealous: ['whatever', 'idiot'], stink: ['really', 'hell'], head: ['sober', 'laugh', 'idiot'], where: ['whatever', 'walk'], been: ['whatever', 'hell'], eaten: ['hungry', 'cook'], hungry: ['eaten', 'cook', 'tasty'], cook: ['tasty', 'thief', 'hungry'],
    scared: ['liar', 'whatever', 'idiot'], dying: ['mad', 'whatever'], push: ['fell', 'idiot'], hell: ['idiot', 'laugh', 'sorry'], idiot: ['laugh', 'whatever', 'shut'], liar: ['whatever', 'idiot', 'shut', 'sorry'], mad: ['laugh'], dream: ['idiot', 'laugh'], norun: ['whatever', 'mad'], cold: ['drink', 'whatever'], bull: ['scared', 'hell'], tamak: ['dance', 'hurry'], walk: ['where', 'norun'] };
  const BUMP = ['push', 'hell', 'idiot', 'mad'], NEAR = ['careful', 'hell', 'idiot', 'mad', 'run', 'norun'];
  const heard = []; // the last lines said: nothing comes round again until a good many others have been heard
  const has = (r, k) => !!WORDS[k]?.at[voiceOf(r)];
  function choose(r, pool) { const can = pool.filter(k => has(r, k)), fresh = can.filter(k => !heard.includes(k)); if (fresh.length) return fresh[(Math.random() * fresh.length) | 0]; return can.sort((a, b) => heard.indexOf(a) - heard.indexOf(b))[0] || null; }
  let answer = null; // {r, k, t}: who answers, with what, how long after the line before it
  const bub = document.createElement('div'); bub.id = 'villSay'; bub.hidden = true; bub.setAttribute('aria-live', 'off');
  { const st = document.createElement('style'); st.textContent = '#villSay{position:fixed;left:0;top:0;z-index:6;transform:translate(-50%,-100%);width:max-content;max-width:min(64vw,260px);text-align:center;text-wrap:balance;box-sizing:border-box;padding:6px 11px 7px;border-radius:13px;background:rgba(246,238,221,.96);color:#24130c;font:600 14px/1.3 var(--font-ui,sans-serif);box-shadow:0 3px 10px rgba(0,0,0,.3);pointer-events:none}#villSay[hidden]{display:none}#villSay b{display:block;color:#9a3d1c;font:600 15px/1.35 var(--font-olchiki,sans-serif)}';
    document.head.appendChild(st); document.body.appendChild(bub); }
  let say = null, sayT = 0, voiceT = 0, sayRide = false, bumped = -99; const _v = new THREE.Vector3();
  const quiet = (riding) => { const S = I.S, h = C.$('hint'), d = C.$('dlg'); return S.mode === 'walk' && !S.dlg && !S.dayCard && !S.teachOn && !S.rest && !S.focus && !game.coach && !game.menuOpen && !(h && h.classList.contains('show')) && (!d || d.hidden) && (riding || !I.W.rides.current); };
  // Use the same grid, body avoidance and progress watchdog as a delivery.
  // One companion at a time. Replan only when the player has moved away
  // from the last goal. An unreachable player is never a teleport target.
  function walkTogether(r,p,dt) {
    const f=r.follow;
    if (!f.active) {
      free(r); f.active=true; r.st='go'; r.n=r.k=r.wait=0; markProgress(r);
    }
    const distance=Math.hypot(p.x-r.x,p.z-r.z);
    if (distance<1.65 || I.S.dlg?.speaker===r.c) {
      r.v=0; r.k=r.n;
      r.yaw=turnTo(r.yaw,Math.atan2(p.x-r.x,p.z-r.z),5,dt);
      anim(r,'Idle'); return;
    }
    f.replan-=dt;
    if (f.replan<=0 && (r.k>=r.n || Math.hypot(p.x-f.x,p.z-f.z)>1)) {
      f.x=p.x; f.z=p.z; f.replan=.55;
      const x=Math.sin(game.p.yaw), z=Math.cos(game.p.yaw);
      const side=(r.x-p.x)*z-(r.z-p.z)*x>0?1:-1;
      if (!plan(r,p.x+side*z*1.04-x*.88,p.z-side*x*1.04-z*.88) &&
          !plan(r,p.x,p.z)) r.k=r.n;
    }
    r.sp=clamp(1.4+(distance-1.65)*1.55,1.4,5.55);
    move(r,dt);
  }
  // r says line k: the words over their head, the voice, and (now and then) an answer from whoever stands nearest
  function utter(r, k, { vol = 1, cut = false, riding = false, back = 0.6, depth = 0, rate = 0.95 + (r.i % 5) * 0.025 } = {}) {
    const l = WORDS[k]; if (!l) return false; const V = vo(), spoken = V && V.say(k, { who: voiceOf(r), at: r, rate, vol, cut }), tr = C.story().tr, mean = tr(l.en);
    if (heard.includes(k)) heard.splice(heard.indexOf(k), 1); heard.push(k); if (heard.length > 16) heard.shift();
    say = r; sayRide = riding; voiceT = spoken ? spoken.secs : Math.min(4, 1 + l.sat.length * .06);
    sayT = Math.max(2.3, voiceT + .5); // the words stay until the line has been said
    bub.replaceChildren(); const o = document.createElement('b'); o.lang = 'sat'; o.textContent = l.sat; bub.append(o); if (mean !== l.sat && mean !== 'Johar!') bub.append(mean); bub.classList.add('two'); bub.hidden = false;
    dbg.said = l.en; dbg.sat = l.sat; dbg.key = k; dbg.by = r.i; dbg.lines = (dbg.lines || 0) + 1;
    if (!spoken) { const v = sfx.near(r, 6); if (v > 0 && sfx.gate('chatter', 0.5)) sfx.chatter(0.6, r); }
    answer = null; if (depth < 2 && REPLY[k] && Math.random() < back) { let best = null, bd = 6.5, twin = false; for (const q of R) { const same = voiceOf(q) === voiceOf(r), d = Math.hypot(q.x - r.x, q.z - r.z) + (same ? 3 : 0); if (q !== r && q.seen && q.st !== 'line' && q.rx <= 0 && d < bd) { bd = d; best = q; twin = same; } } /* rather somebody with another voice; with the same one (budget phones have two) they speak higher or lower */ const b = best && choose(best, REPLY[k]); if (b) answer = { r: best, k: b, t: 0.18, depth: depth + 1, riding, rate: twin ? rate + (rate > 1 ? -0.1 : 0.1) : undefined }; }
    return true;
  }
  function greet(r) {
    const p = game.p.pos, d = Math.hypot(p.x - r.x, p.z - r.z); if (d > 2.4 || r.rx > 0 || !quiet()) return;
    // you walk into somebody: they tell you what they think of it
    const pv = game.p.vel, sp = Math.hypot(pv.x, pv.z); if (d < 0.95 && sp > 1.2 && T - bumped > 9 && ((r.x - p.x) * pv.x + (r.z - p.z) * pv.z) / (sp * (d || 1)) > 0.6) { bumped = lastGreet = T; r.gr = 1.6; const k = choose(r, BUMP); if (k) { utter(r, k, { cut: true, vol: 1.15 }); return; } }
    if (say || answer || r.visit || r.st === 'toLine' || d < 0.7 || T - lastGreet < dbg.cool || T - r.greet < 60 || (r.spot && r.spot.kind === 'sit' && r.ph > 0)) return;
    const people = I.W.errands?.friends.people, invitation = !wet && !gatherT && people?.propose(r), season = seasonAt(), kind = r.spot?.kind;
    const pool = wet && r.wetMode && r.st === 'do' ? TALK.wet : invitation ? ['friend', 'walk', 'friend', 'hurry'] : people?.greet(r) ? TALK.friend : TALK.any.concat(TALK[part()], TALK[season.id] || [], TALK[kind] || [], TALK[kind] || [], houses[0] && Math.hypot(r.x - houses[0].x, r.z - houses[0].z) < 9 ? ['house', 'house', 'house'] : []);
    const k = choose(r, pool); if (!k) return;
    lastGreet = T; r.greet = T; dbg.greets = (dbg.greets || 0) + 1; utter(r, k, { cut: true }); /* a word to you comes before two people chatting */ r.gr = Math.max(invitation ? 6 : 2.3, sayT);
  }
  function bubble(dt) { if (!say) { if (answer && (answer.t -= dt) <= 0) { const a = answer; answer = null; if (a.r.seen && a.r.rx <= 0 && quiet(a.riding)) { utter(a.r, a.k, { cut: true, depth: a.depth, back: 0.45, riding: a.riding, rate: a.rate }); if (Math.hypot(game.p.pos.x - a.r.x, game.p.pos.z - a.r.z) < 5) a.r.gr = Math.max(a.r.gr, 1.4); } } return; }
    voiceT -= dt; sayT -= dt; const ok = sayT > 0 && say.seen && quiet(sayRide); if (sayT > 0 && !ok) answer = null;
    if (ok) { _v.set(say.x, say.y + 1.95, say.z).project(camera); if (_v.z < 1 && Math.abs(_v.x) < 1 && Math.abs(_v.y) < 1) { const half = bub.offsetWidth / 2 + 6; bub.style.transform = `translate(-50%,-100%) translate(${Math.max(half, Math.min(innerWidth - half, (_v.x + 1) / 2 * innerWidth)).toFixed(0)}px,${((1 - _v.y) / 2 * innerHeight).toFixed(0)}px)`; return; } }
    say = null; bub.hidden = true; }

  // The spoken line takes precedence over a pair's silent background gestures.
  function hasFloor(r) {
    if (say) return say===r && voiceT>0;
    if (r.visit) return r.visit.speaker===r;
    return !!r.spot?.first === (Math.sin(T*.45)>0);
  }
  const passing = r => r.c.rt && r.seen && r.st==='go' && r.rx<=0 && r.gr<=0 &&
    !r.follow && !r.visit && !r.waterRun && !r.wetMode && r.v>.25;
  let lookDue=0;
  function neighbours(dt) {
    // Two walkers exchange a glance and a nod, a beat apart. Never stop
    // their feet, turn the path follower or ask for another walking route.
    const available=!reduceMotion && !wet && !gatherT && !I.S.dlg;
    if (available && T>=lookDue) {
      lookDue=T+.3;
      for (let i=0;i<R.length;i++) {
        const a=R[i];
        if (!passing(a) || T<a.nextLook) continue;
        for (let j=i+1;j<R.length;j++) {
          const b=R[j];
          if (!passing(b) || T<b.nextLook) continue;
          const dx=b.x-a.x, dz=b.z-a.z, d2=dx*dx+dz*dz;
          if (d2<2 || d2>18 || dx*Math.sin(a.yaw)+dz*Math.cos(a.yaw)<.6 ||
              dx*Math.sin(b.yaw)+dz*Math.cos(b.yaw)>-.6 || !los(a.x,a.z,b.x,b.z)) continue;
          a.glance={at:b,start:T}; b.glance={at:a,start:T+.24};
          a.nextLook=b.nextLook=T+10;
          break;
        }
      }
    }
    const k=1-Math.exp(-dt*11);
    for (const r of R) {
      r.speaking=r.c.rt && !I.S.dlg && (r.talk || say===r) && hasFloor(r);
      r.listening=!!(r.c.rt && !r.speaking && (r.talk || (say && answer?.r===r)));
      let gaze=0, nod=0;
      if (r.glance) {
        const {at,start}=r.glance, age=T-start;
        if (!available || age>1.2 || !passing(r) || !at.c.rt) r.glance=null;
        else if (age>=0) {
          const dir=wrapA(Math.atan2(at.x-r.x,at.z-r.z)-r.yaw);
          if (Math.abs(dir)<1.8) gaze=clamp(dir,-.78,.78);
          nod=.27*Math.sin(Math.PI*clamp((age-.12)/.52,0,1));
        }
      }
      r.gaze+=(gaze-r.gaze)*k; r.nod+=(nod-r.nod)*k;
    }
  }

  /* ---------- everybody, every frame ---------- */
  function unseen(r, dt) { // out of sight: no animation, no steering; a coarse step every second and a half keeps the day moving
    r.acc += dt; if (r.acc < 1.5) return; const e = r.acc; r.acc = 0; r.coarse++; r.rx = 0; r.gr = 0; r.y = 0;
    if (r.st === 'do') { r.tm -= e; if (r.want || r.tm <= 0) { if (r.want && !wet) { const w = r.want; r.want = null; if (!w.by && w.mate.by && go(r, w)) return; } if (!(wet && r.spot && r.spot.kind === 'eave')) finish(r); } return; }
    let left = r.sp * e; const p = game.p.pos;
    while (left > 0 && r.k < r.n) { const tx = r.path[r.k * 2], tz = r.path[r.k * 2 + 1], d = Math.hypot(tx - r.x, tz - r.z), s = Math.min(d, left), nx = d > 0 ? r.x + (tx - r.x) / d * s : tx, nz = d > 0 ? r.z + (tz - r.z) / d * s : tz;
      if (Math.hypot(nx - p.x, nz - p.z) < 1.6) { left = 0; break; }                                                 // not onto you
      if (d > 0.05) r.yaw = Math.atan2(tx - r.x, tz - r.z); r.x = nx; r.z = nz; left -= s; if (s >= d - 1e-6) r.k++; }
    if (r.k >= r.n) { if (r.st === 'toLine') { r.x = r.base.x; r.z = r.base.z; toLine(r); } else if (!r.whole && r.spot) { const s = r.spot; if (!go(r, s, r.sp)) next(r); } else { if (r.spot) r.yaw = Math.atan2(r.spot.fx - r.x, r.spot.fz - r.z); arrive(r); } }
  }
  function step(dt) {
    T += dt; const S = I.S, W = I.W, p = game.p.pos, ride = W.rides.current, cart = W.outdoors?.mode === 'cart';
    // rain, with a little patience at both ends
    { const rain = dbg.rain != null ? dbg.rain : (C.weather && C.weather.active !== false ? Math.max(C.weather.rain || 0, C.weather.snow || 0) : 0); if (!wet && rain > (C.weather?.label ? .25 : .5)) wet = true; else if (wet && rain < 0.2) { dryT += dt; if (dryT > 2.5) { wet = false; dryT = 0; } } else dryT = 0; }
    // somebody at the drums (or dancing): the dancers go back to their line
    { const ds = W.drumStand, g = S.mode === 'drum' || I.dance.energy > 0.12 || S.join > 0 || S.steps > 0 || Math.hypot(p.x - ds.x, p.z - ds.z) < 9.5 || Math.hypot(p.x - P.akhra[0], p.z - P.akhra[1]) < 9.5; if (g) gatherT = 5; else gatherT = Math.max(0, gatherT - dt); }
    const gather = gatherT > 0;
    I.pumpStroke?.(null);
    for (const r of R) {
      r.pumping=false;
      if (r.visit?.host === r) visitStep(r.visit);
      if (r.waterRun?.first === r) waterStep(r.waterRun);
    }
    // bodies to walk round: you, the other people, parked vehicles, the animal
    dn = 0; const body = (x, z, r) => { if (dn < 40) { dynX[dn] = x; dynZ[dn] = z; dynR[dn++] = r; } };
    body(p.x, p.z, ride ? 0.9 : 0.4); for (const v of W.rides.fleet) if (v !== ride) body(v.mesh.position.x, v.mesh.position.z, 0.9);
    W.outdoors?.cartBodies(body);
    body(game.b.pos.x, game.b.pos.z, 1.3); nSolid = dn; if (I.majhi) body(I.majhi.wrap.position.x, I.majhi.wrap.position.z, 0.35);
    if (market.carrier) body(market.carrier.a.wrap.position.x, market.carrier.a.wrap.position.z, 0.35);
    const dl = I.dancers; for (let i = 0; i < dl.length; i++) { const c = dl[i]; if (c.wrap.visible && !c.rt) body(c.wrap.position.x, c.wrap.position.z, 0.35); }
    for (const r of R) { r.slot = r.c.rt ? dn : -1; if (r.c.rt) body(r.x, r.z, 0.35); }
    // who is drawn: in the camera's view (index.html already tested that), not too far; on a budget phone none of them
    // from your own yard or the cattle shed (those two views are one or two draw calls under their budgets)
    let cap = 99; if (QUALITY === 0 && !dbg.all) for (let k = 0; k < P.tight.length; k++) { const t = P.tight[k]; if (Math.hypot(p.x - t[0], p.z - t[1]) < t[2]) cap = 0; }
    for (const r of R) { const c = r.c; r.seen = dbg.all || (c.wrap.visible && c.root.visible && (r.x - p.x) ** 2 + (r.z - p.z) ** 2 < FAR2); }
    for (const r of R) { const c = r.c;
      if (!c.wrap.visible) { if (r.st !== 'line') toLine(r); r.shown = false; continue; }                           // a slow phone keeps only the two on the line
      if (r.st === 'line') { r.x = c.wrap.position.x; r.z = c.wrap.position.z; r.yaw = c.wrap.rotation.y; r.shown = false;
        if (!gather && I.dance.energy < 0.05 && !(S.sat > 0)) { r.tm -= dt; if (r.tm <= 0) { c.rt = true; r.y = 0; next(r); r.ghost = 2.5; /* stepping out of the line, shoulder to shoulder */ if (r.st !== 'go') toLine(r); } } continue; }
      const mine = r.slot >= 0 ? r.slot : 47; dynR[mine] = -9;                                                                           // not an obstacle to myself
      if (r.offer && (wet || gather || ride || cart || (!S.dlg && (r.offer.left-=dt)<=0))) r.offer=null;
      if (r.follow && (gather || wet || ride || cart || Math.hypot(p.x,p.z)>HALF)) r.follow=null;
      if (!r.follow && r.walkingWith) { r.walkingWith=false; next(r); }
      if (gather && r.st !== 'toLine') { free(r); if (!r.seen && !dbg.all) { r.x = r.base.x; r.z = r.base.z; toLine(r); c.wrap.position.copy(r.base); dynR[mine] = 0.35; continue; } if (r.st !== 'go') markProgress(r); r.st = 'toLine'; r.sp = BRISK; r.rx = 0; r.gr = 0; if (!plan(r, r.base.x, r.base.z)) { r.n = 0; r.k = 0; } }
      else if (!gather && r.st === 'toLine') next(r);
      else if (wet && !r.wetMode && r.st !== 'toLine' && T > (r.wetT || 0)) { r.wetT = T + 4; next(r); }
      else if (!wet && r.wetMode && r.st === 'do' && r.tm > 5) r.tm = rand(0.5, 4);                                  // the rain has stopped
      r.budgetHidden = cap === 0;
      if (r.budgetHidden) r.seen = false;
      r.shown = r.seen; if (c.rt && !r.seen && c.root.visible && !dbg.all) c.root.visible = false;
      if (r.follow) {
        r.walkingWith=true;
        walkTogether(r,p,dt);
      } else if (!r.seen) unseen(r, dt);
      else { r.steps++; if (r.st === 'line') { dynR[mine] = 0.35; continue; }
        if (S.dlg?.speaker === c) r.gr = 0.45; // stay and face the player for the whole conversation
        if (!vehicle(r, dt, ride, cart)) {
          if (r.gr > 0) {
            r.gr -= dt; r.v = 0;
            r.yaw = turnTo(r.yaw, Math.atan2(p.x - r.x, p.z - r.z), 6, dt);
            if (!(r.spot?.kind === 'sit' && r.ph > 0)) {
              anim(r, 'Idle');
              const age=T-r.greet, wave=r.load || reduceMotion || S.dlg ? 0 : clamp(Math.min(age*5,(1.25-age)*3),0,1);
              const nod=reduceMotion ? 0 : .15*Math.max(0,1-Math.abs(age-.36)*3);
              setPose(c,2.25*wave,(.55+.29*Math.sin(age*10))*wave,0,0,nod,0);
            }
          } else if (r.st === 'do') act(r, dt); else move(r, dt);
          if (r.st !== 'line') greet(r); } }
      if (r.st === 'line') { dynR[mine] = 0.35; continue; }
      dynX[mine] = r.x; dynZ[mine] = r.z; dynR[mine] = 0.35;
      c.wrap.position.set(r.x, r.y, r.z); c.wrap.rotation.y = r.yaw; c.wrap.rotation.z = 0; }
    bubble(dt);
    neighbours(dt);
  }
  function placesKey() { return props.length + ':' + fenceList.length + ':' + houses.length; }
  function update(dt, inStory) {
    const st = C.story(); I = st && st.routine;
    const on = !!(inStory && I && I.W.gR && I.S.on && I.dancers.length > KEEP), out = on && !I.S.inside && !(I.W.routes && I.W.routes.away);
    if (!out) {
      I?.pumpStroke?.(null);
      supplies(false);
      for (const r of R) {
        r.offer=null;
        if (I?.W.routes?.away) r.follow=null;
      }
    }
    if (!on) { if (active) { active = false; for (const r of R) toLine(r); say = answer = null; bub.hidden = true; } return; }
    if (!out) { answer = null; if (say) { say = null; bub.hidden = true; } return; }                                              // indoors or in another village: everybody waits as they are
    if (!active || R.length !== I.dancers.length - KEEP || (R[0] && R[0].c !== I.dancers[KEEP]) || (R[0] && R[0].base !== R[0].c.sBase)) {
      active = true; fenceList = I.fences(); P = I.places(); adopt(I.dancers); builtFor = placesKey(); build(); gatherT = 0;
      for (const r of R) if (r.c.wrap.visible && !C.perf.thin) { r.c.rt = true; settle(r); if (r.c.rt) { r.c.wrap.position.set(r.x, 0, r.z); r.c.wrap.rotation.y = r.yaw; } } }
    checkT -= dt; if (checkT <= 0) { checkT = 3; if (placesKey() !== builtFor) { builtFor = placesKey(); build(); } }       // straw stacks and stall people arrive later
    if (dbg.hold) { supplies(true); return; } let left = Math.min(dt, 0.25); while (left > 1e-5) { const h = Math.min(left, 0.05); step(h); left -= h; }
    supplies(true);
  }
  return { update, debug: { R, dbg, solid, blocked, good, plan, step, next, chooseActivity, settle, toLine, part, PART, TALK, REPLY, WORDS, utter, choose, KEEP, get spots() { return spots; }, get P() { return P; }, get T() { return T; }, get wet() { return wet; }, get gather() { return gatherT > 0; }, get plans() { return plans; }, grid: { blk, soft, comp, N, G, HALF }, bub } };
}
