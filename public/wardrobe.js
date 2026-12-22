// The wardrobe: who the player is. Body (the man or the woman model), skin, hair, clothes and the small things worn with
// them, looked at on the real 3D character (drag to turn it), saved for good in meta.look, shown to friends in a room.
// Fetched when it is first needed (a tap on Wardrobe, a saved look, a friend who wears one): nothing loads before PLAY.
//
// How a look is put on: people are one vertex-coloured skinned mesh each (index.html, mergeChar). Colours are written
// into the actor's own colour array. Things that have a shape (a cloth over the shoulder or round the head, a hair bun,
// flowers, a fold of cloth at the waist) are built here in the model's rest pose, given bone weights and joined to the
// actor's own copy of the mesh: still ONE mesh, one draw call, whatever is worn. Parts that are taken off (the neck
// cloth, beads, bangles) lose their triangles. A plain look gives the actor its shared mesh back.
//
// What is offered is only what the game already shows or Dulor's wall photos show (design/murals, customs-check.md):
// the sari with its border and pallu, bead necklace and bangles, the gamchha, a cloth tied round the head, a sleeveless
// vest, a fold of cloth at the waist, hair in a bun with flowers. Labels are plain words; nothing here is a custom.
// No bindi, no religious marks.
export function initWardrobe(C) {
  const { THREE, $ } = C, V3 = THREE.Vector3, doc = document;
  const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  /* ---------- what can be worn ---------- */
  const SKIN = [0x7a5038, 0x8f6044, 0x6e4630, 0x5e3a22, 0x4b2e1c];
  const HAIR = [0x15100c, 0x2e1c10, 0x6f6a64, 0xd2cdc4];
  const LOWER = [0x2f6b3a, 0xf1ead9, 0x8a5a2b, 0x3b3a36, 0x1f5e8a, 0xe8c547, 0xb8302a];
  const EDGE = [0xc8372d, 0x2f7a46, 0xf1ead9, 0x1f5e8a, 0xe0b552, 0x1c1a18];
  const CLOTH = [0xc8372d, 0xf1ead9, 0x2f7a46, 0x3a6db8, 0xe8b33c];
  const BEADS = [0xd8352a, 0xf2b134, 0x2f7ad9, 0xf1ead9, 0x2f7a46], BANGLES = [0xf2b134, 0xd8352a, 0x2f7ad9, 0xc9c9c9];
  const FLOWERS = [null, [0xf4f1e6, 0xf4f1e6, 0xf4f1e6], [0xf2a01e, 0xf5b62e, 0xf2a01e], [0xf4f1e6, 0xc9302a, 0xf4f1e6]];
  // the look as a short code: "1" then one base-36 digit per field, in this order (the Worker's LOOK_MAX is the same list)
  const FIELDS = ['m', 'sk', 'hc', 'hs', 'lo', 'ed', 'cp', 'cc', 'ck', 'vs', 'wf', 'nk', 'bg', 'fl', 'top'];
  const MAX = { m: 1, sk: SKIN.length - 1, hc: HAIR.length - 1, hs: 2, lo: LOWER.length - 1, ed: EDGE.length - 1, cp: 3, cc: CLOTH.length - 1, ck: 1, vs: 1, wf: 1, nk: BEADS.length, bg: BANGLES.length, fl: 3, top: C.SHIRTS.length - 1 };
  const DEF = { m: 0, sk: 0, hc: 0, hs: 0, lo: 0, ed: 0, cp: 0, cc: 0, ck: 0, vs: 0, wf: 0, nk: 1, bg: 1, fl: 0, top: 0 };
  const parse = (code) => { const L = { ...DEF }; if (typeof code !== 'string' || code[0] !== '1') return L;
    FIELDS.forEach((f, i) => { const n = parseInt(code[i + 1], 36); if (n >= 0 && n <= MAX[f]) L[f] = n; }); return L; };
  const encode = (L) => '1' + FIELDS.map(f => (L[f] | 0).toString(36)).join('');
  const isPlain = (L) => FIELDS.every(f => f === 'top' || L[f] === DEF[f]);

  // Earned by playing, never bought. [kind, n]: lvl = level, best = best score in one round, days = festival days kept,
  // finds = things found in the village. Everything not listed is there from the start.
  const NEED = {
    lo: { 3: ['lvl', 2], 4: ['lvl', 4], 5: ['days', 1], 6: ['best', 8] },
    ed: { 3: ['lvl', 3], 4: ['days', 5], 5: ['finds', 4] },
    cp: { 2: ['days', 1] }, cc: { 2: ['best', 5], 3: ['best', 10], 4: ['best', 16] }, ck: { 1: ['finds', 3] }, vs: { 1: ['lvl', 2] }, wf: { 1: ['days', 2] },
    nk: { 3: ['finds', 2], 5: ['finds', 6] }, bg: { 3: ['best', 6], 4: ['lvl', 4] }, fl: { 2: ['days', 3], 3: ['finds', 5] },
    top: Object.fromEntries(C.SHIRTS.map((s, i) => [i, ['lvl', s[0]]]).filter(e => e[1][1] > 1)), // the shirts keep their levels
  };
  const stats = () => { let days = 0, finds = 0; const st = C.story();
    try { if (st && st.albumData) { const d = st.albumData(); days = d.days.filter(x => x.done).length; finds = d.sights.filter(x => x.seen).length; }
      else { const s = JSON.parse(localStorage.getItem('khuntau-story') || '{}') || {}, F = s.fest; if (F) days = F.fin ? 5 : Math.max(0, (F.day | 0) - 1) + (F.on ? 1 : 0); finds = Object.values(s.seen || {}).filter(Boolean).length; } } catch (e) {}
    return { lvl: C.levelOf(C.meta.xp || 0), best: C.best() | 0, days: Math.min(5, days), finds }; };
  const need = (f, v) => (NEED[f] && NEED[f][v]) || null;
  const earned = (f, v, S) => { const n = need(f, v); return !n || S[n[0]] >= n[1]; };
  // the player's own look: anything saved that is not earned (an edited save) goes back to plain
  const mine = () => { const L = parse(C.meta.look), S = stats(); L.top = C.SHIRTS[C.meta.shirt] ? C.meta.shirt | 0 : 0;
    for (const f of FIELDS) if (!earned(f, L[f], S)) L[f] = f === 'top' ? 0 : DEF[f]; return L; };

  /* ---------- putting a look on a body ---------- */
  const hex = new THREE.Color();
  const kits = {};
  // what this kind of body is like in its rest pose: where the bones are, which way it faces, its head and its hair
  function kit(a, kind) { if (kits[kind]) return kits[kind];
    const mesh = a.body, sk = mesh.skeleton, g = a.wb.g, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, parts = g.userData.parts, n = P.count;
    const bi = nm => sk.bones.findIndex(b => b.name.replace(/\./g, '') === nm.replace(/\./g, '')), inv = new THREE.Matrix4(), bmi = mesh.bindMatrix.clone().invert(); // not bindMatrixInverse: three.js rewrites that every frame with where the mesh stands now
    const at = nm => { const i = bi(nm); if (i < 0) return null; inv.copy(sk.boneInverses[i]).invert().premultiply(bmi); return new V3().setFromMatrixPosition(inv); };
    const part = nm => parts.find(p => p.name === nm) || null;
    const dom = new Int16Array(n), pos = []; for (let i = 0; i < n; i++) { let b = SI.getX(i), w = SW.getX(i); for (let j = 1; j < 4; j++) if (SW.getComponent(i, j) > w) { w = SW.getComponent(i, j); b = SI.getComponent(i, j); } dom[i] = b; pos.push(new V3().fromBufferAttribute(P, i)); }
    const neck = at('Neck'), hips = at('Hips'), head = at('Head'), sl = at('Shoulder.L'), sr = at('Shoulder.R'); if (!neck || !hips || !head || !sl || !sr) return null;
    const up = neck.clone().sub(hips).normalize(), T = neck.distanceTo(hips), H = head.distanceTo(neck);
    const right = sr.clone().sub(sl); right.addScaledVector(up, -right.dot(up)).normalize();
    const face = part('Face'), fc = new V3(); if (face) { for (let i = face.start; i < face.start + face.count; i++) fc.add(pos[i]); fc.divideScalar(face.count); }
    const fwd = fc.clone().sub(head); fwd.addScaledVector(up, -fwd.dot(up)).addScaledVector(right, -fwd.dot(right)).normalize();
    const iHead = bi('Head'), skin = part('Skin'), hair = part('Hair'), inPart = (p, i) => p && i >= p.start && i < p.start + p.count;
    const set = names => new Set(names.map(bi).filter(i => i >= 0));
    const chestB = set(['Abdomen', 'Torso', 'Neck', 'Shoulder.L', 'Shoulder.R']), hipB = set(['Hips', 'Abdomen', 'UpperLeg.L', 'UpperLeg.R', 'Body']), armB = set(['UpperArm.L', 'UpperArm.R', 'LowerArm.L', 'LowerArm.R', 'Fist.L', 'Fist.R']);
    const skull = [], headAll = [], chest = [], hipV = [], coreP = ['Skin', 'Shirt', 'Pants', 'Belt', 'Vest'].map(part).filter(Boolean), core = i => coreP.some(p => inPart(p, i)); // the body itself, not what it already wears
    for (let i = 0; i < n; i++) { if (dom[i] === iHead) { if (inPart(skin, i)) skull.push(pos[i]); if (inPart(skin, i) || inPart(hair, i)) headAll.push(pos[i]); } if (!core(i)) continue; if (chestB.has(dom[i])) chest.push(pos[i]); if (hipB.has(dom[i])) hipV.push(pos[i]); }
    const hc = new V3(); let t0 = 1e9, t1 = -1e9; for (const v of skull) { hc.add(v); const y = v.dot(up); t0 = Math.min(t0, y); t1 = Math.max(t1, y); } hc.divideScalar(skull.length || 1);
    const hh = t1 - t0;
    // how far the body reaches along dir from c (looking only near that ray: within dh along axis, lat sideways)
    const reach = (verts, c, dir, axis, dh, lat) => { let r = -1; const w = new V3(); for (const q of verts) { w.subVectors(q, c); const al = w.dot(dir); if (al <= 0) continue; const h = w.dot(axis); if (Math.abs(h) > dh) continue; w.addScaledVector(dir, -al).addScaledVector(axis, -h); if (w.length() < lat) r = Math.max(r, al); } return r; };
    // the skull's radius by direction, on a coarse grid (for cropping hair close to it)
    const GA = 12, GB = 7, grid = new Float32Array(GA * GB), cell = d => { const y = d.dot(up) / (d.length() || 1), a = Math.atan2(d.dot(right), d.dot(fwd)); return Math.min(GB - 1, Math.floor((y * 0.5 + 0.5) * GB)) * GA + ((Math.floor((a / (Math.PI * 2) + 0.5) * GA) % GA) + GA) % GA; };
    const w = new V3(); let mean = 0; for (const v of skull) { w.subVectors(v, hc); const k = cell(w); grid[k] = Math.max(grid[k], w.length()); mean += w.length(); } mean /= skull.length || 1; for (let k = 0; k < grid.length; k++) if (!grid[k]) grid[k] = mean;
    return kits[kind] = { bi, at, part, parts, dom, pos, n, neck, hips, head, sl, sr, up, right, fwd, T, H, hc, hh, skullR: mean, skull, headAll, chest, hipV, armB, reach, cell, grid, iHead, inPart };
  }
  // a small shape in the rest pose: box (w across, h along, d thick) at c, its axes x, y, z
  const _m = new THREE.Matrix4();
  const box = (c, x, y, z, w, h, d) => { const g = new THREE.BoxGeometry(w, h, d); if (new V3().crossVectors(x, y).dot(z) < 0) z = z.clone().negate(); /* a mirrored basis would turn the box inside out */ g.applyMatrix4(_m.makeBasis(x, y, z)); g.translate(c.x, c.y, c.z); return g; };
  const ball = (c, r, sx = 1, sy = 1, sz = 1, K) => { const g = new THREE.SphereGeometry(r, 8, 6); g.scale(sx, sy, sz); if (K) g.applyMatrix4(_m.makeBasis(K.right, K.up, K.fwd.clone().negate())); g.translate(c.x, c.y, c.z); return g; };
  // a strip of thin boxes along a line of points (cloth lying over the body), w wide across `side`
  const strip = (pts, side, w, th) => pts.slice(1).map((p, i) => { const a = pts[i], y = p.clone().sub(a), len = y.length(); y.normalize(); const z = new V3().crossVectors(side, y).normalize(); return box(a.clone().add(p).multiplyScalar(0.5), side, y, z, w, len * 1.04, th); });
  // the two colours of a striped cloth
  const other = c => (c === 0xf1ead9 ? 0xc8372d : 0xf1ead9);

  // the pieces a look adds: [{ geo, bone, color, name }]
  function extras(K, kind, L) { const out = [], { up, right, fwd, T, H, hh, hc } = K, add = (name, geos, bone, colors) => geos.forEach((g, i) => out.push({ name, geo: g, bone, color: Array.isArray(colors) ? colors[i % colors.length] : colors }));
    const iTorso = K.bi('Torso'), iNeck = K.bi('Neck'), iHips = K.bi('Hips'), cloth = CLOTH[L.cc], two = L.ck ? [cloth, other(cloth)] : cloth;
    if (kind === 'man') {
      if (L.cp === 0 && L.ck) { // round the neck, in stripes (the plain one is the body's own)
        const c = K.neck.clone().addScaledVector(up, -H * 0.1), N = 12, r = T * 0.2, ring = [];
        for (let j = 0; j < N; j++) { const th = j / N * Math.PI * 2, rad = right.clone().multiplyScalar(Math.sin(th)).addScaledVector(fwd, Math.cos(th)), tan = right.clone().multiplyScalar(Math.cos(th)).addScaledVector(fwd, -Math.sin(th)); ring.push(box(c.clone().addScaledVector(rad, r), tan, up, rad, 2 * r * Math.tan(Math.PI / N) * 1.12, T * 0.1, T * 0.09)); }
        add('XCloth', ring, iNeck, two);
        for (const s of [-1, 1]) { const top = K.neck.clone().addScaledVector(up, -T * 0.11).addScaledVector(right, s * T * 0.14), pts = [];
          for (let k = 0; k <= 4; k++) { const p = top.clone().addScaledVector(up, -T * 0.105 * k), rf = K.reach(K.chest, p, fwd, up, T * 0.07, T * 0.09); pts.push(p.addScaledVector(fwd, (rf > 0 ? rf : T * 0.3) + T * 0.035)); }
          add('XCloth', strip(pts, right, T * 0.11, T * 0.035), iTorso, s < 0 ? two : (L.ck ? [other(cloth), cloth] : cloth)); } }
      if (L.cp === 1) { // folded over the left shoulder: down the chest in front, down the back behind
        const lat = K.sl.clone().sub(K.neck).dot(right) * 0.62, base = K.neck.clone().addScaledVector(right, lat); let top = -1e9; const w = new V3();
        for (const q of K.chest) { w.subVectors(q, base); if (Math.abs(w.dot(right)) < T * 0.09) top = Math.max(top, w.dot(up)); } top += T * 0.03;
        const at = (h, dir) => { const p = base.clone().addScaledVector(up, top - h), r = K.reach(K.chest, p, dir, up, T * 0.06, T * 0.1); return p.addScaledVector(dir, (r > 0 ? r : T * 0.2) + T * 0.03); };
        const bk = fwd.clone().negate(), pts = [at(T * 0.62, bk), at(T * 0.36, bk), at(T * 0.14, bk), base.clone().addScaledVector(up, top).addScaledVector(fwd, -T * 0.06), base.clone().addScaledVector(up, top).addScaledVector(fwd, T * 0.08), at(T * 0.14, fwd), at(T * 0.36, fwd), at(T * 0.58, fwd), at(T * 0.8, fwd)];
        add('XCloth', strip(pts, right, T * 0.3, T * 0.05), iTorso, two); }
      if (L.cp === 2) {
        // Fold the cloth over itself in continuous layers. The hem slopes towards the knot.
        const at = (a, h, r) => hc.clone().addScaledVector(right, hh * (.51 + r) * Math.sin(a))
          .addScaledVector(fwd, hh * (.59 + r) * Math.cos(a))
          .addScaledVector(up, hh * (h - .035 * Math.sin(a) + .015 * Math.cos(2 * a)));
        const folds = [[.112, -.015], [.14, .05], [.18, .057], [.195, .046], [.245, .064], [.28, .06], [.32, .038], [.34, -.04]];
        for (let j = 1; j < folds.length; j++) {
          const g = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true), p = g.attributes.position;
          for (let k = 0; k < p.count; k++) {
            const q = at(-Math.PI * 2 * (k % 25) / 24, ...folds[j - (k >= 25 ? 1 : 0)]);
            p.setXYZ(k, q.x, q.y, q.z);
          }
          g.computeVertexNormals();
          add('XCloth', [g], K.iHead, L.ck && (j === 3 || j === 5) ? other(cloth) : cloth);
        }
        const kp = at(2.18, .21, .075);
        add('XCloth', [ball(kp, hh * .097, 1, .86, .88, K)], K.iHead, cloth);
        for (const sign of [-1, 1]) {
          const pts = [0, .22, .38, .46, .51].map((t, i) => kp.clone()
            .addScaledVector(up, -hh * t * (1 + sign * .18))
            .addScaledVector(right, hh * (.13 * t + .034 * Math.sin(i)))
            .addScaledVector(fwd, hh * t * (-.32 + sign * .29)));
          add('XCloth', strip(pts, right.clone().addScaledVector(fwd, .84).normalize(), hh * .13, hh * .024),
            K.iHead, L.ck ? [cloth, cloth, other(cloth), cloth] : cloth);
        }
      }
      if (L.wf) { // a fold of the waist cloth hanging in front
        const belt = K.part('Belt'), bc = new V3(); if (belt) { for (let i = belt.start; i < belt.start + belt.count; i++) bc.add(K.pos[i]); bc.divideScalar(belt.count); } else bc.copy(K.hips);
        const c = K.hips.clone().addScaledVector(up, bc.clone().sub(K.hips).dot(up) - T * 0.02), pts = [];
        for (let k = 0; k <= 3; k++) { const p = c.clone().addScaledVector(up, -T * 0.15 * k), r = K.reach(K.hipV, p, fwd, up, T * 0.07, T * 0.1); pts.push(p.addScaledVector(fwd, (r > 0 ? r : T * 0.22) + T * 0.03 + k * T * 0.012)); }
        add('XFold', strip(pts, right, T * 0.26, T * 0.04), iHips, LOWER[L.lo]); }
    } else {
      if (L.hs === 1) add('XHair', [ball(K.bun.c, K.bun.r, 1.05, 0.95, 0.85, K)], K.iHead, HAIR[L.hc]); // a bun at the back of the head
      if (L.hs === 2) {
        // Overlapping, alternating sections of the plait, narrowing away from the tie.
        const locks = [], root = K.bun.c;
        for (let j = 0; j < 9; j++) {
          const side = j % 2 ? -1 : 1, r = hh * (.133 - .0075 * j);
          const c = root.clone().addScaledVector(up, -hh * (.035 + .1 * j))
            .addScaledVector(right, side * r * .34).addScaledVector(fwd, hh * (.04 - .01 * j));
          const g = new THREE.SphereGeometry(r, 8, 5).scale(.94, 1.45, .96).rotateZ(side * .62);
          g.applyMatrix4(_m.makeBasis(right, up, fwd.clone().negate())).translate(c.x, c.y, c.z);
          locks.push(g);
        }
        add('XHair', locks, K.iHead, HAIR[L.hc]);
      }
      if (L.fl) { const cols = FLOWERS[L.fl], fl = []; // flowers at the side of the bun, as the dancers on the wall wear them
        const bun = L.hs !== 0, o = bun ? K.bun.c : hc;
        [[0.5, 0.52], [0.72, 0.05], [0.5, -0.5]].forEach(([s, u]) => { const d = right.clone().multiplyScalar(s).addScaledVector(fwd, bun ? -0.45 : -0.75).addScaledVector(up, u * (bun ? 1 : 0.6)).normalize();
          let r = bun ? K.bun.r * (L.hs === 2 ? .76 : .92) : Math.min(K.skullR * 1.22, K.reach(K.headAll, hc, d, new V3().crossVectors(d, up).normalize(), hh * 0.07, hh * 0.07)); if (r < 0) r = K.skullR * 1.1;
          const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), d), g = new THREE.SphereGeometry(hh * 0.055, 6, 4); g.scale(1, 1, 0.5); g.applyQuaternion(q); const p = o.clone().addScaledVector(d, r + hh * 0.012); g.translate(p.x, p.y, p.z); fl.push(g); });
        add('XFlower', fl, K.iHead, cols); }
    }
    return out; }

  // The walking drape follows the thighs. On a saddle the knee bends through a right
  // angle, so carry the hem on the shins. Each side follows its own pedal and the
  // centre pleats share both legs. Keep the two coincident rings at the border together.
  function seatedDrape(K, pos, si, sw) {
    const legs = ['UpperLegR', 'UpperLegL', 'LowerLegR', 'LowerLegL'].map(K.bi);
    const hips = K.bi('Hips'), w = new V3();
    for (const p of [K.part('Sari'), K.part('SariBorder')]) {
      for (let i = p.start; i < p.start + p.count; i++) {
        w.subVectors(K.pos[i], K.hips).divideScalar(K.T);
        const y = w.dot(K.up), x = w.dot(K.right), z = w.dot(K.fwd);
        const right = THREE.MathUtils.smoothstep(x, -.205, .205);
        const thigh = 1 - THREE.MathUtils.smoothstep(y, -.13, .15);
        const shin = 1 - THREE.MathUtils.smoothstep(y, -.52, -.22);
        w.addScaledVector(K.fwd, -z * (.34 * thigh + .16 * shin));
        w.addScaledVector(K.right, -.13 * x * shin);
        w.multiplyScalar(K.T).add(K.hips).toArray(pos, i * 3);
        if (shin > 0) {
          si.set(legs, 4 * i);
          sw.set([right * (1 - shin), (1 - right) * (1 - shin), right * shin, (1 - right) * shin], 4 * i);
        } else {
          si.set([hips, legs[0], legs[1], 0], 4 * i);
          sw.set([1 - thigh, right * thigh, (1 - right) * thigh, 0], 4 * i);
        }
      }
    }
  }

  // remember an actor's shared mesh, once
  const baseOf = a => a.wb || (a.wb = { g: a.body.geometry, parts: a.body.geometry.userData.parts, n: a.body.geometry.attributes.position.count });
  function dress(a, kind, L, opt = {}) { if (!a || !a.body) return false; const B = baseOf(a), K = kit(a, kind); if (!K) return false;
    if (kind === 'woman' && !K.bun) { // the ponytail: hair behind and below the head; a bun takes its place
      const tail = [], hair = K.part('Hair'), w = new V3(); if (hair) for (let i = hair.start; i < hair.start + hair.count; i++) { w.subVectors(K.pos[i], K.hc); if (w.dot(K.up) < -K.hh * 0.2 && w.dot(K.fwd) < -K.skullR * 0.25) tail.push(i); }
      const ts = new Set(tail), rest = []; if (hair) for (let i = hair.start; i < hair.start + hair.count; i++) if (!ts.has(i)) rest.push(K.pos[i]);
      const bc = K.hc.clone().addScaledVector(K.up, -K.hh * 0.04); let rb = K.reach(rest, bc, K.fwd.clone().negate(), K.up, K.hh * 0.1, K.hh * 0.12); if (rb < 0) rb = K.skullR * 1.1; const r = K.hh * 0.2; K.bun = { tail, r, c: bc.addScaledVector(K.fwd, -(rb + r * 0.35)) }; }
    const cur = a.body.geometry, n = B.n, C0 = B.g.attributes.color.array;
    if (cur !== B.g) C0.set(cur.attributes.color.array.subarray(0, n * 3)); // colours the game gave it since (a room's player colour)
    const seated = kind === 'woman' && !!a.onSaddle;
    if (kind === 'woman') a.fitSari = on => {
      if (!!a.onSaddle === on) return;
      a.onSaddle = on;
      dress(a, kind, L, opt);
    };
    const plain = kind === 'man' ? L.cp === 0 && !L.ck && !L.vs && !L.wf && L.hs === 0 : !seated && L.hs === 0 && !L.fl && L.nk > 0 && L.bg > 0;
    // the same look as last time (a new round, a new roster): the mesh stays, only the colours are written again
    const key = kind + (seated ? 'seat' : '') + encode(L) + '|' + (opt.top != null ? opt.top : '') + '|' + (opt.col || ''), same = a.wkey === key && cur === (plain ? B.g : a.wg); a.wkey = key;
    let g = same ? cur : B.g, col = same ? cur.attributes.color.array : C0, pos = null;
    if (!same) { for (const nm of a.wx || []) delete a.mats[nm]; a.wx = []; }
    if (!plain && !same) {
      const ex = extras(K, kind, L); let xn = 0; for (const e of ex) xn += e.geo.attributes.position.count;
      g = new THREE.BufferGeometry(); const N = n + xn, src = B.g.attributes;
      const cp = (k, T, size) => { const o = new T(N * size); o.set(src[k].array.subarray(0, n * size)); return o; };
      pos = cp('position', Float32Array, 3); const nor = cp('normal', Float32Array, 3), si = cp('skinIndex', Uint16Array, 4), sw = cp('skinWeight', Float32Array, 4), bp = cp('bp', Float32Array, 3), bk = cp('bk', Float32Array, 3); col = cp('color', Float32Array, 3);
      // the triangles that stay
      const drop = []; if (kind === 'man') { if (L.cp !== 0 || L.ck) drop.push(K.part('Gamchha')); } else { if (!L.nk) drop.push(K.part('Necklace')); if (!L.bg) drop.push(K.part('Bangles')); }
      const gone = i => drop.some(p => K.inPart(p, i)), bi = B.g.index.array, idx = [];
      if (seated) {
        seatedDrape(K, pos, si, sw);
        drop.push(K.part('Pants'));
      }
      // Omit only the hidden knee and calf triangles, leaving the feet and ankles below the hem.
      const leg = seated && new Set(['UpperLegR', 'UpperLegL', 'LowerLegR', 'LowerLegL'].map(K.bi));
      // The last fully hidden ring of calf vertices sits 0.71–0.73 torso lengths
      // below the hips. Keep the visible ankle ring and all foot bones.
      const skinPart = K.part('Skin'), hem = K.hips.dot(K.up) - .74 * K.T;
      const covered = i => K.inPart(skinPart, i) && leg.has(K.dom[i]) && K.pos[i].dot(K.up) > hem;
      for (let t = 0; t < bi.length; t += 3) {
        if (gone(bi[t]) || seated && covered(bi[t]) && covered(bi[t + 1]) && covered(bi[t + 2])) continue;
        idx.push(bi[t], bi[t + 1], bi[t + 2]);
      }
      // hair shapes move hair, nothing else
      const hair = K.part('Hair'), w = new V3();
      if (hair && L.hs === 1 && kind === 'man') for (let i = hair.start; i < hair.start + hair.count; i++) { w.subVectors(K.pos[i], K.hc); const r = w.length(), rs = K.grid[K.cell(w)] * 1.1; if (r > rs) { w.multiplyScalar((rs + (r - rs) * 0.4) / r).add(K.hc); pos[i * 3] = w.x; pos[i * 3 + 1] = w.y; pos[i * 3 + 2] = w.z; } }
      if (hair && L.hs && kind === 'woman') for (const i of K.bun.tail) { pos[i * 3] = K.bun.c.x; pos[i * 3 + 1] = K.bun.c.y; pos[i * 3 + 2] = K.bun.c.z; }
      if (hair && kind === 'man' && (L.hs === 2 || L.cp === 2)) {
        for (let i = hair.start; i < hair.start + hair.count; i++) {
          w.fromArray(pos, i * 3).sub(K.hc).divideScalar(K.hh);
          const h = w.dot(K.up), front = w.dot(K.fwd);
          if (L.hs === 2) {
            // Lift the fringe and sweep the crown towards the nape.
            const t = THREE.MathUtils.smoothstep(h, .08, .63);
            w.addScaledVector(K.up, .16 * t * front).addScaledVector(K.fwd, -.39 * t);
          }
          if (L.cp === 2) {
            // Tuck tufts under the wrap instead of letting them pierce it.
            const side = w.dot(K.right), z = w.dot(K.fwd), r = Math.hypot(side / .505, z / .58);
            const tuck = THREE.MathUtils.smoothstep(h, -.025, .1) * (1 - THREE.MathUtils.smoothstep(h, .37, .53));
            if (r > 1) w.addScaledVector(K.right, side * tuck * (1 / r - 1)).addScaledVector(K.fwd, z * tuck * (1 / r - 1));
          }
          w.multiplyScalar(K.hh).add(K.hc).toArray(pos, i * 3);
        }
      }
      if (kind === 'man' && L.vs) {
        // The source mesh ends its bare arms at the cuffs. Shape the remaining fabric into
        // an upper arm that meets that same seam. The armhole is higher at the shoulder.
        const shirt = K.part('Shirt');
        for (let i = shirt.start; i < shirt.start + shirt.count; i++) {
          w.subVectors(K.pos[i], K.hips).divideScalar(K.T);
          const side = Math.abs(w.dot(K.right)), y = w.dot(K.up) - .86, z = w.dot(K.fwd) - .005;
          if (!K.armB.has(K.dom[i]) || side < .29) continue;
          const fit = Math.min(1, (.116 + .018 * Math.max(0, 1 - Math.abs(side - .37) * 9)) / Math.hypot(y, z));
          w.addScaledVector(K.up, y * (fit - 1)).addScaledVector(K.fwd, z * (fit - 1));
          w.multiplyScalar(K.T).add(K.hips).toArray(pos, i * 3);
        }
      }
      let v = n; const parts = B.parts.slice(), ch = bk[0];
      for (const e of ex) { const eg = e.geo, m = eg.attributes.position.count; pos.set(eg.attributes.position.array, v * 3); nor.set(eg.attributes.normal.array, v * 3); hex.set(e.color);
        for (let i = 0; i < m; i++) { const k = v + i; si[k * 4] = e.bone; sw[k * 4] = 1; col[k * 3] = hex.r; col[k * 3 + 1] = hex.g; col[k * 3 + 2] = hex.b; bp[k * 3] = bp[k * 3 + 1] = bp[k * 3 + 2] = 0.5; bk[k * 3] = ch; }
        const ei = eg.index.array; for (let i = 0; i < ei.length; i++) idx.push(ei[i] + v);
        const last = parts[parts.length - 1]; if (last.name === e.name && last.start + last.count === v) parts[parts.length - 1] = { ...last, count: last.count + m }; else parts.push({ name: e.name, start: v, count: m, color: new THREE.Color(e.color) });
        v += m; eg.dispose(); }
      const A = (arr, size) => new THREE.BufferAttribute(arr, size);
      g.setAttribute('lid', A(cp('lid', Float32Array, 2), 2));
      g.setAttribute('position', A(pos, 3)); g.setAttribute('normal', A(nor, 3)); g.setAttribute('skinIndex', A(si, 4)); g.setAttribute('skinWeight', A(sw, 4)); g.setAttribute('bp', A(bp, 3)); g.setAttribute('bk', A(bk, 3)); g.setAttribute('color', A(col, 3));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1)); g.userData.parts = parts; g.userData.skinBox = B.g.userData.skinBox; g.userData.dressed = true;
      if (seated || L.hs || (kind === 'man' && (L.vs || L.cp === 2))) g.computeVertexNormals();
      for (const p of parts.slice(B.parts.length)) if (!a.mats[p.name]) { a.mats[p.name] = { part: p }; a.wx.push(p.name); }
      a.wg = g;
    }
    // colours
    const paint = (p, c) => { if (!p) return; hex.set(c); for (let i = p.start, e = i + p.count; i < e; i++) { col[i * 3] = hex.r; col[i * 3 + 1] = hex.g; col[i * 3 + 2] = hex.b; } };
    const P = nm => K.part(nm), skin = SKIN[L.sk], hairC = HAIR[L.hc], top = opt.top != null ? opt.top : C.SHIRTS[L.top][1];
    paint(P('Skin'), skin); paint(P('Hair'), hairC);
    { const f = P('Face'); if (f) { let y0 = 1e9, y1 = -1e9; for (let i = f.start; i < f.start + f.count; i++) { const y = K.pos[i].y; y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const cut = y0 + (y1 - y0) * 0.66; hex.set(hairC); // the brows go with the hair (person() in index.html made them so)
        for (let i = f.start; i < f.start + f.count; i++) if (K.pos[i].y > cut) { col[i * 3] = hex.r; col[i * 3 + 1] = hex.g; col[i * 3 + 2] = hex.b; } } }
    if (kind === 'man') { paint(P('Shirt'), opt.col || top); paint(P('Pants'), LOWER[L.lo]); paint(P('Belt'), EDGE[L.ed]); paint(P('Gamchha'), CLOTH[L.cc]);
      if (L.vs) {
        const shirt = P('Shirt'), d = new V3();
        hex.set(skin);
        for (let i = shirt.start; i < shirt.start + shirt.count; i++) {
          d.subVectors(K.pos[i], K.hips);
          if (K.armB.has(K.dom[i]) || (Math.abs(d.dot(K.right)) > .238 * K.T && d.dot(K.up) > .72 * K.T)) hex.toArray(col, i * 3);
        }
      }
    }
    else { const edge = opt.col || (kind === 'worker' ? 0xf1ead9 : EDGE[L.ed]); for (const nm of ['Sari', 'Pallu', 'Pants']) paint(P(nm), top); for (const nm of ['SariBorder', 'Shirt', 'Vest', 'Belt']) paint(P(nm), edge);
      if (L.nk) paint(P('Necklace'), BEADS[L.nk - 1]); if (L.bg) paint(P('Bangles'), BANGLES[L.bg - 1]); }
    if (cur !== g) { a.body.geometry = g; if (cur !== B.g) cur.dispose(); }
    g.attributes.color.needsUpdate = true; a.look = L; return true; }

  // the player
  let tries = 0;
  function dressPlayer(col) { let pl = C.player(); if (!pl) return; const L = mine(), kind = L.m ? 'woman' : 'man';
    if (!C.loaded[kind]) { if (tries++ < 40) setTimeout(() => dressPlayer(col), 500); return; } // the woman's model arrives a moment after the man's
    if ((pl.kind || 'man') !== kind) { if (ui.open) unstage(); pl = C.swapPlayer(kind); if (ui.open) stage(); }
    const net = C.net, me = col ? { col } : (net && net.ws && net.roster ? net.roster.find(p => p.id === net.id) : null);
    dress(pl, kind, L, { top: C.SHIRTS[L.top][1], col: me && me.col ? me.col : null }); }
  // a friend in the room: their look came with the roster (p.look); none = as before the wardrobe existed
  function dressRemote(r, p) { const has = typeof p.look === 'string' && p.look[0] === '1', L = parse(has ? p.look : ''), kind = has ? (L.m ? 'woman' : 'man') : (p.id % 2 ? 'man' : 'woman');
    if (!C.loaded[kind]) return; C.remoteBody(r, kind); const a = r.a; baseOf(a);
    if (!has) { L.sk = [2, 0, 3][p.id % 3]; L.nk = 1; L.bg = 1; dress(a, kind, L, { col: p.col, top: kind === 'man' ? null : 0xefe6cf }); if (kind === 'man') C.tint(a, { Pants: p.id % 2 ? 0x3b3a36 : 0xefe6cf }); return; }
    dress(a, kind, L, { col: p.col }); }

  /* ---------- the words ---------- */
  const STR = {
    en: { title: 'Wardrobe', done: 'Done', body: 'Body', hair: 'Hair', clothes: 'Clothes', extras: 'Extras', model: 'Body', man: 'Man', woman: 'Woman', skin: 'Skin', hcol: 'Hair colour', hstyle: 'Hair',
      stock: 'As it is', short: 'Short', swept: 'Swept back', braid: 'Braid', bun: 'Bun', loose: 'Tied back', flowers: 'Flowers in the hair', none: 'None', white: 'White', marigold: 'Marigold', redwhite: 'Red and white',
      shirt: 'Shirt', sari: 'Sari', shorts: 'Shorts', belt: 'Belt', border: 'Border and blouse', top: 'Top', sleeves: 'Shirt', vest: 'Vest', cloth: 'Cloth (gamchha)', neck: 'Neck', shoulder: 'Shoulder', headc: 'Head', ccol: 'Cloth colour', pattern: 'Cloth pattern', plainp: 'Plain', stripes: 'Stripes',
      fold: 'Waist fold', off: 'Off', on: 'On', beads: 'Bead necklace', bangles: 'Bangles', pose: ['Stand', 'Walk', 'Run'], drag: 'Drag to turn · pinch to look closer', worn: 'You wear this',
      lvl: (n, h) => `Reach level ${n} to wear this (you are level ${h})`, best: (n, h) => `Score ${n} in one round at the khunt to wear this (your best: ${h})`, days: (n, h) => n >= 5 ? `Keep all five festival days to wear this (kept: ${h})` : `Keep ${n} festival day${n > 1 ? 's' : ''} to wear this (kept: ${h})`, finds: (n, h) => `Find ${n} things in the village to wear this (found: ${h})`,
      count: (a, b) => `${a} of ${b} earned`, online: 'In a room your player colour shows on your shirt or sari border.' },
    hi: { title: 'पहनावा', done: 'हो गया', body: 'शरीर', hair: 'बाल', clothes: 'कपड़े', extras: 'और चीज़ें', model: 'शरीर', man: 'पुरुष', woman: 'महिला', skin: 'रंगत', hcol: 'बालों का रंग', hstyle: 'बाल',
      stock: 'जैसे हैं', short: 'छोटे', swept: 'पीछे सँवारे', braid: 'चोटी', bun: 'जूड़ा', loose: 'पीछे बँधे', flowers: 'बालों में फूल', none: 'नहीं', white: 'सफ़ेद', marigold: 'गेंदा', redwhite: 'लाल और सफ़ेद',
      shirt: 'कमीज़', sari: 'साड़ी', shorts: 'निकर', belt: 'पेटी', border: 'किनारी और ब्लाउज़', top: 'ऊपर', sleeves: 'कमीज़', vest: 'बनियान', cloth: 'गमछा', neck: 'गले में', shoulder: 'कंधे पर', headc: 'सिर पर', ccol: 'गमछे का रंग', pattern: 'गमछे का नमूना', plainp: 'सादा', stripes: 'धारीदार',
      fold: 'कमर की चुन्नट', off: 'नहीं', on: 'हाँ', beads: 'मोतियों की माला', bangles: 'चूड़ियाँ', pose: ['खड़े', 'चलते', 'दौड़ते'], drag: 'घुमाने के लिए खींचो · पास से देखने के लिए चुटकी', worn: 'तुमने यह पहना है',
      lvl: (n, h) => `इसे पहनने के लिए लेवल ${n} तक पहुँचो (अभी लेवल ${h})`, best: (n, h) => `इसे पहनने के लिए खूँटे पर एक दौर में ${n} अंक बनाओ (तुम्हारा सबसे अच्छा: ${h})`, days: (n, h) => n >= 5 ? `इसे पहनने के लिए पर्व के पाँचों दिन मनाओ (मनाए: ${h})` : `इसे पहनने के लिए पर्व के ${n} दिन मनाओ (मनाए: ${h})`, finds: (n, h) => `इसे पहनने के लिए गाँव में ${n} चीज़ें खोजो (खोजीं: ${h})`,
      count: (a, b) => `${b} में से ${a} मिल चुके`, online: 'कमरे में तुम्हारा खिलाड़ी-रंग कमीज़ या साड़ी की किनारी पर दिखता है।' },
  };
  // Hindi from the table above; Santali, once a speaker has given the words (design/santali-strings.csv, rows ui.wardrobe), through the story's translator; English otherwise
  const lang = () => (C.lang() === 'hi' ? 'hi' : 'en'), sat = v => { const st = C.story(); return typeof v === 'string' && C.lang() === 'sat' && st && st.tr ? st.tr(v) : v; }, t = k => sat(STR[lang()][k]);
  // the plain name of a colour, for screen readers and the line under the choices
  const CN = { en: { [0xf3ede2]: 'Paste white', [0xffb347]: 'Saffron', [0x3f8a4f]: 'Sal green', [0xc8372d]: 'Red', [0x2f5fa8]: 'Indigo', [0xe8b33c]: 'Gold', [0x2f6b3a]: 'Green', [0xf1ead9]: 'Cream', [0x8a5a2b]: 'Brown', [0x3b3a36]: 'Charcoal', [0x1f5e8a]: 'Blue', [0xe8c547]: 'Yellow', [0xb8302a]: 'Red', [0x2f7a46]: 'Green', [0xe0b552]: 'Gold', [0x1c1a18]: 'Black', [0x3a6db8]: 'Blue', [0xd8352a]: 'Red', [0xf2b134]: 'Yellow', [0x2f7ad9]: 'Blue', [0xc9c9c9]: 'Silver grey', [0x15100c]: 'Black', [0x2e1c10]: 'Dark brown', [0x6f6a64]: 'Grey', [0xd2cdc4]: 'White' },
    hi: { [0xf3ede2]: 'सफ़ेद', [0xffb347]: 'केसरिया', [0x3f8a4f]: 'साल हरा', [0xc8372d]: 'लाल', [0x2f5fa8]: 'नीला', [0xe8b33c]: 'सुनहरा', [0x2f6b3a]: 'हरा', [0xf1ead9]: 'मलाई', [0x8a5a2b]: 'भूरा', [0x3b3a36]: 'स्लेटी', [0x1f5e8a]: 'नीला', [0xe8c547]: 'पीला', [0xb8302a]: 'लाल', [0x2f7a46]: 'हरा', [0xe0b552]: 'सुनहरा', [0x1c1a18]: 'काला', [0x3a6db8]: 'नीला', [0xd8352a]: 'लाल', [0xf2b134]: 'पीला', [0x2f7ad9]: 'नीला', [0xc9c9c9]: 'चाँदी', [0x15100c]: 'काले', [0x2e1c10]: 'गहरे भूरे', [0x6f6a64]: 'खिचड़ी', [0xd2cdc4]: 'सफ़ेद' } };
  const cname = c => sat(CN[lang()][c] || '');

  /* ---------- the screen ---------- */
  const css = el('style'); css.textContent = `
#wardrobe { position: fixed; inset: 0; z-index: 20; background: #fff8e4; display: grid; grid-template-rows: 42% 58%; touch-action: none; overscroll-behavior: contain; color: var(--text); font-family: var(--font-ui); }
#wardrobe[hidden] { display: none; }
.wd-stage { position: relative; min-height: 0; cursor: grab; touch-action: none; }
.wd-stage:active { cursor: grabbing; }
.wd-cv { position: absolute; inset: 0; width: 100%; height: 100%; display: block; pointer-events: none; }
.wd-tip { position: absolute; left: 0; right: 0; bottom: 8px; margin: 0 auto; width: fit-content; max-width: 94%; box-sizing: border-box; padding: 2px 10px; border-radius: 10px; background: #fffaebf2; text-align: center; font-size: 12px; font-weight: 700; pointer-events: none; }
.wd-pose { position: absolute; right: max(10px, env(safe-area-inset-right, 0px)); top: calc(10px + env(safe-area-inset-top, 0px)); }
.wd-chip, .wd-pose, .wd-done { font: 800 14px var(--font-ui); color: inherit; background: rgba(214, 104, 24, .13); border: 1.5px solid rgba(190, 92, 24, .49); border-radius: 12px; min-height: 40px; padding: 0 12px; cursor: pointer; white-space: nowrap; }
.wd-pose { background: rgba(255, 248, 228, .94); }
.wd-panel { min-height: 0; display: grid; grid-template-rows: auto auto 1fr auto; background: linear-gradient(#fffaf0, #ffefc6); border-top: 3px solid #ff7fa6; box-shadow: 0 -6px 24px rgba(150, 72, 12, .25); padding-bottom: env(safe-area-inset-bottom, 0px); }
.wd-head { display: flex; align-items: center; gap: 10px; padding: 8px max(12px, env(safe-area-inset-left, 0px)) 6px; }
.wd-head h2 { margin: 0; font: 400 24px var(--font-display); color: var(--title); line-height: 30px; white-space: nowrap; }
.wd-head span { margin-right: auto; font-size: 12px; font-weight: 700; opacity: .7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.wd-done { background: var(--saffron, #ffb347); color: #2a1408; border-color: transparent; padding: 0 18px; }
.wd-tabs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; padding: 0 12px 8px; }
.wd-tabs button { font: 800 13px var(--font-ui); color: inherit; background: none; border: 0; border-bottom: 3px solid rgba(190, 92, 24, .25); min-height: 38px; padding: 0 2px; cursor: pointer; opacity: .7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wd-tabs button.on { border-color: var(--saffron, #ffb347); opacity: 1; }
.wd-list { overflow-y: auto; touch-action: pan-y; -webkit-overflow-scrolling: touch; padding: 2px 12px 8px; display: grid; gap: 10px; align-content: start; }
.wd-row { display: grid; gap: 5px; } .wd-row > b { font-size: 12px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; opacity: .75; }
.wd-opts { display: flex; flex-wrap: wrap; gap: 8px; }
.wd-sw { width: 40px; height: 40px; border-radius: 50%; border: 2px solid rgba(190, 92, 24, .56); padding: 0; cursor: pointer; position: relative; flex: none; }
.wd-sw.none { background: none; } .wd-sw.none::before { content: ""; position: absolute; left: 6px; right: 6px; top: 50%; border-top: 2px solid rgba(190, 92, 24, .98); transform: rotate(-45deg); }
.wd-sw::after { content: ""; position: absolute; inset: -4px; } /* a finger gets 44 px (tests/a11y.mjs) */
.wd-sw.on, .wd-chip.on { border-color: var(--saffron, #ffb347); box-shadow: 0 0 0 2px var(--saffron, #ffb347); }
.wd-chip.on { background: rgba(255, 179, 71, .22); }
.wd-lock { opacity: .45; } .wd-lock::after { content: ""; position: absolute; right: -4px; bottom: -4px; width: 16px; height: 16px; border-radius: 50%; background: #120a06 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Crect x='4.5' y='7' width='7' height='5.5' rx='1' fill='%23f6eedd'/%3E%3Cpath d='M6 7V5.5a2 2 0 0 1 4 0V7' fill='none' stroke='%23f6eedd' stroke-width='1.4'/%3E%3C/svg%3E") center / 14px no-repeat; }
.wd-chip { position: relative; }
.wd-sw:focus-visible, .wd-chip:focus-visible, .wd-done:focus-visible, .wd-pose:focus-visible, .wd-tabs button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
.wd-note { min-height: 34px; line-height: 17px; font-size: 13px; font-weight: 700; padding: 4px 12px 8px; opacity: .9; display: flex; align-items: center; }
.wd-note.warn { color: var(--title); }
@media (orientation: landscape), (min-width: 700px) {
  #wardrobe { grid-template-rows: 100%; grid-template-columns: 1fr min(56%, 520px); }
  .wd-panel { border-top: 0; border-left: 3px solid #eaa2a6; padding-right: env(safe-area-inset-right, 0px); }
  .wd-pose { right: auto; left: max(10px, env(safe-area-inset-left, 0px)); }
}
@media (max-height: 420px) { .wd-head { padding-top: 4px; padding-bottom: 2px; } .wd-tabs { padding-bottom: 4px; } .wd-tabs button { min-height: 34px; } .wd-sw { width: 36px; height: 36px; } .wd-chip { min-height: 36px; } .wd-note { min-height: 30px; padding-bottom: 4px; font-size: 12px; line-height: 15px; } .wd-list { gap: 6px; } }
`;
  doc.head.appendChild(css);
  const root = el('div'); root.id = 'wardrobe'; root.hidden = true; root.setAttribute('role', 'dialog');
  const stageEl = el('div', 'wd-stage'), cv = el('canvas', 'wd-cv'), tip = el('div', 'wd-tip'), poseBtn = el('button', 'wd-pose'); poseBtn.type = 'button'; stageEl.append(cv, tip, poseBtn); const cx = cv.getContext('2d');
  const panel = el('div', 'wd-panel'), headEl = el('div', 'wd-head'), h2 = el('h2'), cnt = el('span'), doneBtn = el('button', 'wd-done'); doneBtn.type = 'button'; headEl.append(h2, cnt, doneBtn);
  const tabsEl = el('div', 'wd-tabs'), list = el('div', 'wd-list'), note = el('div', 'wd-note'); note.setAttribute('aria-live', 'polite'); panel.append(headEl, tabsEl, list, note);
  root.append(stageEl, panel); doc.body.appendChild(root);

  const ui = { open: false, from: '', tab: 0, L: null, yaw: 0.5, zoom: 1, pose: 0, saved: null, changed: false, S: null };
  const hx = c => '#' + c.toString(16).padStart(6, '0');
  // the rows of a tab: [label, field, options]; an option is [value, {col} | {text}]
  function rows() { const L = ui.L, w = L.m === 1, sw = (arr, off = 0) => arr.map((c, i) => [i + off, { col: c }]), chips = (...names) => names.map((n, i) => [i, { text: t(n) }]);
    return [
      [[t('model'), 'm', chips('man', 'woman')], [t('skin'), 'sk', sw(SKIN)]],
      [[t('hcol'), 'hc', sw(HAIR)], [t('hstyle'), 'hs', w ? chips('loose', 'bun', 'braid') : chips('stock', 'short', 'swept')], ...(w ? [[t('flowers'), 'fl', chips('none', 'white', 'marigold', 'redwhite')]] : [])],
      w ? [[t('sari'), 'top', C.SHIRTS.map((s, i) => [i, { col: s[1] }])], [t('border'), 'ed', sw(EDGE)]]
        : [[t('shirt'), 'top', C.SHIRTS.map((s, i) => [i, { col: s[1] }])], [t('top'), 'vs', chips('sleeves', 'vest')], [t('shorts'), 'lo', sw(LOWER)], [t('belt'), 'ed', sw(EDGE)]],
      w ? [[t('beads'), 'nk', [[0, { none: 1 }], ...sw(BEADS, 1)]], [t('bangles'), 'bg', [[0, { none: 1 }], ...sw(BANGLES, 1)]]]
        : [[t('cloth'), 'cp', [[0, { text: t('neck') }], [1, { text: t('shoulder') }], [2, { text: t('headc') }], [3, { text: t('none') }]]], [t('ccol'), 'cc', sw(CLOTH)], [t('pattern'), 'ck', chips('plainp', 'stripes')], [t('fold'), 'wf', chips('off', 'on')]],
    ]; }
  function render() { const S = ui.S = stats(), L = ui.L, R = rows();
    // Replacing the options used to send keyboard focus back to the page.
    const focus = root.contains(doc.activeElement) ? doc.activeElement.dataset : null;
    h2.textContent = t('title'); doneBtn.textContent = t('done'); tip.textContent = t('drag'); poseBtn.textContent = t('pose')[ui.pose];
    let have = 0, all = 0; for (const f in NEED) for (const v in NEED[f]) { all++; if (earned(f, +v, S)) have++; } cnt.textContent = t('count')(have, all);
    tabsEl.replaceChildren(...['body', 'hair', 'clothes', 'extras'].map((k, i) => { const b = el('button', i === ui.tab ? 'on' : '', t(k)); b.type = 'button'; b.dataset.tab = i; b.setAttribute('aria-pressed', i === ui.tab); return b; }));
    list.replaceChildren(...R[ui.tab].map(([label, f, opts]) => { const row = el('div', 'wd-row'), box = el('div', 'wd-opts'); row.append(el('b', '', label), box); row.dataset.f = f;
      for (const [v, o] of opts) { const b = el('button', (o.text ? 'wd-chip' : 'wd-sw' + (o.none ? ' none' : '')) + (L[f] === v ? ' on' : '') + (earned(f, v, S) ? '' : ' wd-lock'), o.text || null); b.type = 'button'; b.dataset.f = f; b.dataset.v = v;
        if (o.col != null) b.style.background = hx(o.col); const nm = o.text || (o.none ? t('none') : cname(o.col)); b.title = nm; b.setAttribute('aria-label', label + ': ' + nm); b.setAttribute('aria-pressed', L[f] === v); box.appendChild(b); }
      return row; }));
    if (focus?.tab != null) tabsEl.children[ui.tab].focus({ preventScroll: true });
    else if (focus?.f) list.querySelector(`button[data-f="${focus.f}"][data-v="${focus.v}"]`)?.focus({ preventScroll: true });
  }
  function say(text, warn) { note.textContent = text || ''; note.classList.toggle('warn', !!warn); }
  function choose(f, v) { const S = ui.S, n = need(f, v);
    if (n && S[n[0]] < n[1]) { say(t(n[0])(n[1], S[n[0]]), true); C.track('look.locked'); return; }
    if (ui.L[f] === v) return; ui.L[f] = v; ui.changed = true;
    if (f === 'top') C.meta.shirt = v; C.meta.look = encode(ui.L); C.saveMeta(); C.track('look.set'); if (f === 'm') C.track(v ? 'look.woman' : 'look.man');
    dressPlayer(); render(); say(''); }
  root.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    if (b === doneBtn) { close(); return; } if (b === poseBtn) { ui.pose = (ui.pose + 1) % 3; poseBtn.textContent = t('pose')[ui.pose]; C.player().play(['Idle', 'Walk', 'Run'][ui.pose], { fade: 0.2 }); C.track('look.pose'); return; }
    if (b.dataset.tab != null) { ui.tab = +b.dataset.tab; render(); list.scrollTop = 0; say(''); return; }
    if (b.dataset.f) choose(b.dataset.f, +b.dataset.v); });
  // turn the character: drag on the picture, or the arrow keys
  { const pts = new Map(); let x0 = 0, d0 = 0, z0 = 1; const gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    stageEl.addEventListener('pointerdown', e => { if (e.target === poseBtn) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); x0 = e.clientX; if (pts.size === 2) { d0 = gap(); z0 = ui.zoom; } try { stageEl.setPointerCapture(e.pointerId); } catch (er) {} });
    stageEl.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2) { if (d0 > 10) ui.zoom = Math.min(2.4, Math.max(1, z0 * gap() / d0)); } else { ui.yaw += (e.clientX - x0) * 0.012; x0 = e.clientX; } });
    const up = e => { pts.delete(e.pointerId); const r = [...pts.values()][0]; if (r) x0 = r.x; }; stageEl.addEventListener('pointerup', up); stageEl.addEventListener('pointercancel', up);
    stageEl.addEventListener('wheel', e => { e.preventDefault(); ui.zoom = Math.min(2.4, Math.max(1, ui.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12))); }, { passive: false }); }
  addEventListener('keydown', e => { if (!ui.open) return; if (e.code === 'ArrowLeft') ui.yaw -= 0.2; else if (e.code === 'ArrowRight') ui.yaw += 0.2; else return; e.preventDefault(); e.stopPropagation(); }, true);

  /* ---------- the picture: the player alone, in a small scene of its own ---------- */
  let studio = null;
  function makeStudio() { const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
    s.add(new THREE.HemisphereLight(0xdfe6f2, 0xa07a52, 2.1)); const sun = new THREE.DirectionalLight(0xffe2bd, 3.6); sun.position.set(2.2, 3.4, 4); s.add(sun); const back = new THREE.DirectionalLight(0xffc890, 1.4); back.position.set(-3, 2.5, -4); s.add(back);
    const bg = doc.createElement('canvas'); bg.width = 4; bg.height = 128; const x = bg.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#8fdcff'); gr.addColorStop(0.74, '#fff0b8'); gr.addColorStop(0.79, '#ffc75f'); gr.addColorStop(1, '#ff9f43'); x.fillStyle = gr; x.fillRect(0, 0, 4, 128);
    const tex = new THREE.CanvasTexture(bg); tex.colorSpace = THREE.SRGBColorSpace; s.background = tex;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28), new THREE.MeshBasicMaterial({ color: 0x1c110a, transparent: true, opacity: 0.55 })); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.01; s.add(disc);
    return { s, cam }; }
  function stage() { const pl = C.player(); studio = studio || makeStudio(); pl.fitSari?.(false); const w = pl.wrap;
    ui.saved = { pl, parent: w.parent, pos: w.position.clone(), rot: w.rotation.clone(), vis: w.visible, hide: pl.hide ? pl.hide.visible : null, anim: pl.curName, sticks: pl.sticks ? pl.sticks.map(s => s.visible) : null };
    studio.s.add(w); w.position.set(0, 0, 0); w.rotation.set(0, ui.yaw, 0); w.visible = true; if (pl.hide) pl.hide.visible = false; if (pl.sticks) pl.sticks.forEach(s => s.visible = false);
    pl.play(['Idle', 'Walk', 'Run'][ui.pose], { fade: 0 }); }
  function unstage() { const sv = ui.saved; if (!sv) return; const pl = sv.pl, w = pl.wrap; ui.saved = null;
    (sv.parent || C.scene).add(w); w.position.copy(sv.pos); w.rotation.copy(sv.rot); w.visible = sv.vis; if (pl.hide && sv.hide != null) pl.hide.visible = sv.hide; if (pl.sticks && sv.sticks) pl.sticks.forEach((s, i) => s.visible = !!sv.sticks[i]);
    if (sv.anim && pl.actions[sv.anim]) pl.play(sv.anim, { fade: 0 }); }
  // drawn with the game's renderer into a corner of its canvas, then copied onto the wardrobe's own picture: the game's
  // screen underneath (its buttons, the pause card) stays covered, and no second 3D context is needed
  const _vp = new THREE.Vector4(), _sc = new THREE.Vector4();
  function frame(dt) { if (!ui.open || !studio) return; const pl = C.player(), r = C.renderer, cam = studio.cam, gl = r.domElement;
    pl.wrap.rotation.y = ui.yaw; pl.mixer.update(dt);
    const b = stageEl.getBoundingClientRect(), k = gl.width / (gl.clientWidth || innerWidth), sw = Math.max(40, Math.min(b.width, gl.clientWidth || innerWidth)), sh = Math.max(40, Math.min(b.height, gl.clientHeight || innerHeight));
    cam.aspect = sw / sh; const view = Math.max(1.98, 1.35 / cam.aspect), d = view / (2 * Math.tan(cam.fov * Math.PI / 360)); // the whole person, a little air round them
    const z = ui.zoom, ty = 0.9 + (z - 1) * 0.36; cam.position.set(0, ty + 0.15 / z, d / z); cam.lookAt(0, ty, 0); // closer = higher: toward the face
    cam.updateProjectionMatrix();
    const rt = r.getRenderTarget(), st = r.getScissorTest(); r.getViewport(_vp); r.getScissor(_sc);
    r.setRenderTarget(null); r.setViewport(0, 0, sw, sh); r.setScissor(0, 0, sw, sh); r.setScissorTest(true); r.info.reset(); r.render(studio.s, cam); ui.calls = r.info.render.calls;
    const pw = Math.round(sw * k), ph = Math.round(sh * k); if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    cx.drawImage(gl, 0, gl.height - ph, pw, ph, 0, 0, pw, ph); ui.frames = (ui.frames || 0) + 1;
    r.setViewport(_vp); r.setScissor(_sc); r.setScissorTest(st); r.setRenderTarget(rt); }

  function open(from) { if (ui.open || !C.player()) return; ui.open = true; ui.from = from; ui.L = mine(); ui.changed = false; ui.pose = 0; ui.yaw = 0.45; ui.zoom = 1; ui.tab = 0;
    stage(); render(); say(C.net && C.net.ws ? t('online') : ''); root.hidden = false; doneBtn.focus({ preventScroll: true }); C.track('look.open'); }
  function close() { if (!ui.open) return; ui.open = false; root.hidden = true; unstage();
    if (ui.changed) { C.backupProgress(); C.sendMe(); } C.renderToday(); C.closed(ui.from); }

  return { open, close, isOpen: () => ui.open, frame, dressPlayer, dressRemote, parse, encode, shareLook: () => encode(mine()),
    debug: { STR, CN, ui, dress, stats, earned, need, NEED, FIELDS, MAX, DEF, mine, kits, studio: () => studio, isPlain } };
}
