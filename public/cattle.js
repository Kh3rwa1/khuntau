// The cattle's bodies. The stock bull and cow (Quaternius, CC0) are coarse European-looking boxes; Santal cattle are zebu. zebuBody()
// rounds the mesh once (Loop subdivision: four times the triangles, still one mesh and one draw), then models a hump, a dewlap,
// shoulders, haunches, hip bones, a tucked flank and leaner legs into the rest pose. The bones and the way each point follows them
// are untouched, so every animation still fits. It is our own model on a CC0 base: no part of anybody's scan is in it.
// Rest pose: x across, y up (hooves -0.57, back 0.45), z forward (rump -0.9, nose 1).
const KIND = {
  bull: { hump: 0.215, dew: 0.15, horn: 1.55, up: 0.2, mus: 1, sheath: 1 },
  cow: { hump: 0.075, dew: 0.075, horn: 1.25, up: 0.08, mus: 0.45, sheath: 0 } };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bell = (x, m, s) => { const d = (x - m) / s; return Math.exp(-d * d); };

// one round of Loop subdivision over the welded surface; parts keep their own runs of vertices. `hold(x,y,z)` 0..1 keeps a place as it was
function refine(T, g, skip, hold) {
  const P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, ix = g.index.array, parts = g.userData.parts;
  const partOf = new Int16Array(P.count); parts.forEach((p, k) => partOf.fill(k, p.start, p.start + p.count));
  const ids = new Map(), w = new Int32Array(P.count), V = [], S = [];
  const weld = i => { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = (Math.round(x * 2e3) + 4096) * 67108864 + (Math.round(y * 2e3) + 4096) * 8192 + Math.round(z * 2e3) + 4096; let n = ids.get(k);
    if (n === undefined) { ids.set(k, n = V.length); V.push([x, y, z]); const m = new Map(); for (let j = 0; j < 4; j++) { const q = SW.getComponent(i, j); if (q > 0) m.set(SI.getComponent(i, j), (m.get(SI.getComponent(i, j)) || 0) + q); } S.push(m); } return n; };
  const tris = [], keep = parts.map(() => []); // the skipped parts go through as they are
  for (let t = 0; t < ix.length; t += 3) { const k = partOf[ix[t]]; if (skip(parts[k].name)) { keep[k].push(ix[t], ix[t + 1], ix[t + 2]); continue; }
    const a = weld(ix[t]), b = weld(ix[t + 1]), c = weld(ix[t + 2]); if (a !== b && b !== c && a !== c) tris.push([a, b, c, k]); }
  const E = new Map(), nb = V.map(() => new Set()), rim = V.map(() => []), old = V.length, ek = (a, b) => a < b ? a * 65536 + b : b * 65536 + a;
  for (const [a, b, c] of tris) for (const [p, q, o] of [[a, b, c], [b, c, a], [c, a, b]]) { const k = ek(p, q), e = E.get(k); if (e) e.o.push(o); else E.set(k, { a: Math.min(p, q), b: Math.max(p, q), o: [o] }); nb[p].add(q); nb[q].add(p); }
  for (const e of E.values()) { const A = V[e.a], B = V[e.b], m = new Map(); e.id = V.length;
    const h = e.o.length === 2 ? hold((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2) : 1, u = h < 1 ? V[e.o[0]] : A, v = h < 1 ? V[e.o[1]] : B; if (e.o.length !== 2) { rim[e.a].push(e.b); rim[e.b].push(e.a); }
    V.push([0, 1, 2].map(i => { const mid = (A[i] + B[i]) / 2; return h < 1 ? mid * h + (1 - h) * (0.375 * (A[i] + B[i]) + 0.125 * (u[i] + v[i])) : mid; }));
    for (const s of [S[e.a], S[e.b]]) for (const [bo, q] of s) m.set(bo, (m.get(bo) || 0) + q / 2); S.push(m); }
  const moved = []; for (let i = 0; i < old; i++) { const p = V[i], h = hold(...p), n = nb[i].size; if (h >= 1 || !n) continue;
    if (rim[i].length) { if (rim[i].length === 2) { const [a, b] = rim[i].map(j => V[j]); moved.push([i, p.map((x, k) => x * h + (1 - h) * (0.75 * x + 0.125 * (a[k] + b[k])))]); } continue; }
    const c = 0.375 + 0.25 * Math.cos(2 * Math.PI / n), be = (0.625 - c * c) / n, q = [0, 0, 0]; for (const j of nb[i]) for (let k = 0; k < 3; k++) q[k] += V[j][k]; moved.push([i, p.map((x, k) => x * h + (1 - h) * (x * (1 - n * be) + q[k] * be))]); }
  for (const [i, p] of moved) V[i] = p;
  const out = [], np = []; let v = 0; const pos = [], si = [], sw = [], id = [];
  const lists = parts.map(() => []); for (const [a, b, c, k] of tris) { const x = E.get(ek(a, b)).id, y = E.get(ek(b, c)).id, z = E.get(ek(c, a)).id; lists[k].push(a, x, z, x, b, y, z, y, c, x, y, z); }
  parts.forEach((p, k) => { const m = new Map(), start = v;
    if (skip(p.name)) for (const i of keep[k]) { let n = m.get(i); if (n === undefined) { m.set(i, n = v++); pos.push(P.getX(i), P.getY(i), P.getZ(i)); for (let j = 0; j < 4; j++) { si.push(SI.getComponent(i, j)); sw.push(SW.getComponent(i, j)); } id.push(-1 - i); } out.push(n); }
    else for (const i of lists[k]) { let n = m.get(i); if (n === undefined) { m.set(i, n = v++); pos.push(...V[i]); const all = [...S[i]], top = all.length > 1 ? all.sort((a, b) => b[1] - a[1]).slice(0, 4) : all, sum = top.reduce((a, b) => a + b[1], 0) || 1; for (let j = 0; j < 4; j++) { si.push(top[j] ? top[j][0] : 0); sw.push(top[j] ? top[j][1] / sum : 0); } id.push(i); } out.push(n); }
    np.push({ ...p, start, count: v - start }); });
  return { pos: Float32Array.from(pos), si: Uint16Array.from(si), sw: Float32Array.from(sw), ix: Uint32Array.from(out), id, parts: np };
}

export function zebuBody(T, g, kind) {
  const Z = KIND[kind], M = Z.mus, eye = g.userData.parts.find(p => p.name === 'Eye_Black'), P0 = g.attributes.position, at = [0, 0, 0];
  if (eye) for (let i = eye.start; i < eye.start + eye.count; i++) { at[0] += Math.abs(P0.getX(i)) / eye.count; at[1] += P0.getY(i) / eye.count; at[2] += P0.getZ(i) / eye.count; }
  const stay = n => /^Eye_[BWS]|^Sindur/.test(n), hold = (x, y, z) => eye ? 1 - ss(0.05, 0.1, Math.hypot(Math.abs(x) - at[0], y - at[1], z - at[2])) : 0; // the lids stay where the eyes expect them
  const R = refine(T, g, stay, hold), pos = R.pos, n = pos.length / 3, tone = new Float32Array(n).fill(1), horns = R.parts.find(p => p.name === 'Horns'), fixed = new Set(R.parts.filter(p => stay(p.name)).map(p => p.name)), partOf = []; for (const p of R.parts) for (let i = 0; i < p.count; i++) partOf.push(p.name);
  // the horns' centre line on each side, taken before bending: the cross-section rides on it
  const bins = 8, cl = [[], []], hornT = x => clamp((Math.abs(x) - 0.08) / 0.19, 0, 1); for (let s = 0; s < 2; s++) for (let b = 0; b < bins; b++) cl[s][b] = [0, 0, 0];
  if (horns) { for (let i = horns.start; i < horns.start + horns.count; i++) { const x = pos[i * 3], c = cl[x < 0 ? 0 : 1][Math.min(bins - 1, hornT(x) * bins | 0)]; c[0] += pos[i * 3 + 1]; c[1] += pos[i * 3 + 2]; c[2]++; }
    for (let s = 0; s < 2; s++) { let last = [0.5, 0.78]; for (const c of cl[s]) if (c[2]) { c[0] /= c[2]; c[1] /= c[2]; last = c; } else { c[0] = last[0]; c[1] = last[1]; } } }
  for (let i = 0; i < n; i++) {
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; const sd = x < 0 ? -1 : 1, name = partOf[i];
    if (name === 'Horns') { const t = hornT(x), b = Math.min(bins - 1, t * bins | 0), c = cl[x < 0 ? 0 : 1][b], taper = 1.06 - 0.5 * t;
      x = sd * (0.08 + Math.max(0, Math.abs(x) - 0.08) * Z.horn); y = c[0] + (y - c[0]) * taper + Z.up * t * t; z = c[1] + (z - c[1]) * taper - 0.03 * t * t; }
    else if (!fixed.has(name)) {
      const ax = Math.abs(x), body = ss(-0.18, 0, y) * (1 - ss(0.55, 0.72, z)) * ss(-0.96, -0.86, z); let dx = 0, dy = 0, dz = 0;
      // barrel: ribs rounder, flank tucked in and up before the thigh, a hollow behind the shoulder blade
      dx += M * 0.022 * bell(z, -0.16, 0.22) * bell(y, 0.1, 0.2); dx -= 0.036 * bell(z, -0.5, 0.09) * bell(y, 0.16, 0.16); dx -= M * 0.024 * bell(z, 0.05, 0.05) * bell(y, 0.12, 0.2);
      dy += 0.03 * bell(z, -0.5, 0.14) * (1 - ss(-0.02, 0.16, y)) * ss(-0.12, -0.04, y);
      // shoulder: the blade and the big muscle over the point of the shoulder
      dx += M * 0.034 * bell(z, 0.2, 0.09) * bell(y, 0.06, 0.13); dx += M * 0.018 * bell(z, 0.16, 0.07) * bell(y, 0.27, 0.1);
      // haunch: a full thigh, hip bones, a rump that falls away to the tail
      dx += (0.012 + M * 0.032) * bell(z, -0.72, 0.13) * bell(y, 0.1, 0.17); const hip = bell(z, -0.57, 0.09) * bell(y, 0.38, 0.09) * ss(0.06, 0.13, ax); dx += 0.016 * hip; dy += 0.02 * hip;
      dy -= 0.055 * ss(-0.66, -0.9, z) * ss(0.25, 0.42, y); dy -= 0.014 * bell(z, -0.2, 0.2) * ss(0.3, 0.42, y) * bell(x, 0, 0.12); dz -= M * 0.02 * bell(z, -0.86, 0.1) * bell(y, 0.14, 0.13) * ss(0.02, 0.09, ax);
      x += sd * dx * body * ss(0.02, 0.1, ax); y += dy * body; z += dz * body;
      // hump: a round knob over the shoulders, leaning back over the spine. The skin beside it is drawn in to make its sides
      { const u = (z - 0.15) / (z > 0.15 ? 0.2 : 0.18), near = Math.max(0, 1 - u * u) * ss(0.2, 0.42, y); if (near > 0) { const q = Math.sqrt(near), v = Math.min(1, ax / (0.19 * q + 1e-6)), lift = Z.hump * Math.pow(near, 0.8) * Math.pow(Math.max(0, 1 - v * v), 0.6); x *= 1 - 0.42 * q * (Z.hump / 0.2) * ss(0.24, 0.42, y); y += lift; z -= 0.34 * lift; } }
      // the crest of the neck runs up into it
      { const c = bell(z, 0.4, 0.15) * M; y += 0.035 * c * ss(0.25, 0.4, y); x *= 1 + 0.07 * c * ss(0, 0.2, y) * ss(0.02, 0.08, ax); }
      // dewlap: a thin loose fold from the throat to between the forelegs, rippled, deepest before the chest
      { const yc = 0.25 + (z - 0.3) * 0.42, run = ss(0.12, 0.42, z) * (1 - ss(0.58, 0.9, z)), w = run * ss(yc, yc - 0.2, y) * (1 - ss(0.03, 0.15, ax)) * ss(-0.3, -0.16, y);
        y -= Z.dew * w * (0.96 + 0.04 * Math.sin(z * 34)); x = x * (1 - 0.6 * w) + 0.013 * w * Math.sin(z * 52 + y * 16); }
      // brisket: the chest pushes forward between the legs
      { const w = M * bell(z, 0.33, 0.09) * bell(y, 0.02, 0.12) * bell(x, 0, 0.16); z += 0.045 * w; }
      if (Z.sheath) y -= 0.05 * bell(z, -0.3, 0.075) * bell(x, 0, 0.045) * (1 - ss(-0.02, 0.1, y)) * ss(-0.2, -0.1, y); // the loose skin at a bull's navel
      // legs: a strong forearm and gaskin, then a dry cannon bone between a clear knee and fetlock
      if (y < -0.08 && y > -0.545) { const front = z > -0.2, cx = front ? 0.152 : 0.141, cz = front ? 0.226 : (y > -0.226 ? -0.669 - (y + 0.009) * 1.02 : -0.89 + (-0.226 - y) * 0.14), knee = -0.265, k = 1 + M * 0.12 * bell(y, -0.12, 0.07) - 0.15 * bell(y, -0.36, 0.1), f = ss(-0.08, -0.14, y); if (ax > 0.03) { x = sd * (cx + (Math.abs(x) - cx) * (1 + (k - 1) * f)); z = cz + (z - cz) * (1 + (k - 1) * f); } }
      // head: a longer, drier face; the cheek stands out behind it
      { const h = ss(0.72, 0.82, z) * (1 - hold(x, y, z)); x *= 1 - 0.06 * h * bell(z, 0.9, 0.06); }
    }
    if (z < -0.945) z -= 0.03 * M * ss(-0.945, -0.965, z); // the tail hangs clear of the fuller thighs
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; }
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('skinIndex', new T.BufferAttribute(R.si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(R.sw, 4)); g.setIndex(new T.BufferAttribute(R.ix, 1)); g.userData.parts = R.parts;
  // smooth normals over the welded surface (parts meet without a seam); a hoof, a horn and an ear's edge stay crisp enough at this density
  const m = Math.max(...R.id) + 1, N = new Float32Array(m * 3), own = new Float32Array(n * 3), sum = new Float32Array(m * 3), cnt = new Uint16Array(m), where = new Int32Array(m).fill(-1), ix = R.ix;
  for (let i = 0; i < n; i++) if (R.id[i] >= 0) where[R.id[i]] = i;
  for (let t = 0; t < ix.length; t += 3) { const [a, b, c] = [ix[t], ix[t + 1], ix[t + 2]], A = a * 3, B = b * 3, C = c * 3, ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2], vx = pos[C] - pos[A], vy = pos[C + 1] - pos[A + 1], vz = pos[C + 2] - pos[A + 2], f = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const [i, j] of [[a, b], [b, c], [c, a]]) { const w = R.id[i]; for (let k = 0; k < 3; k++) { own[i * 3 + k] += f[k]; if (w >= 0) N[w * 3 + k] += f[k]; } if (w >= 0) { for (let k = 0; k < 3; k++) sum[w * 3 + k] += pos[j * 3 + k]; cnt[w]++; } } }
  const no = new Float32Array(n * 3), hollow = new Float32Array(m);
  for (let w = 0; w < m; w++) { const l = Math.hypot(N[w * 3], N[w * 3 + 1], N[w * 3 + 2]) || 1; for (let k = 0; k < 3; k++) N[w * 3 + k] /= l; const i = where[w]; if (i >= 0 && cnt[w]) for (let k = 0; k < 3; k++) hollow[w] += (sum[w * 3 + k] / cnt[w] - pos[i * 3 + k]) * N[w * 3 + k]; }
  for (let i = 0; i < n; i++) { const w = R.id[i], src = w >= 0 ? N : own, o = w >= 0 ? w * 3 : i * 3, l = Math.hypot(src[o], src[o + 1], src[o + 2]) || 1; for (let k = 0; k < 3; k++) no[i * 3 + k] = src[o + k] / l; }
  g.setAttribute('normal', new T.BufferAttribute(no, 3));
  // the hide: folds and hollows darker, ridges lighter; hump, neck, haunches and lower legs darker than the barrel, as on zebu bulls
  for (let i = 0; i < n; i++) { const name = partOf[i]; if (R.id[i] < 0 || name === 'Eye_Rim') continue; const y = pos[i * 3 + 1], z = pos[i * 3 + 2], c = clamp(hollow[R.id[i]] * 45, -0.22, 0.4); let k = 1 - c * (name === 'Horns' ? 0 : 0.9);
    if (name === 'Main' || name === 'Main_Light') { const dark = M * clamp(0.8 * bell(z, 0.2, 0.2) * ss(0.18, 0.45, y) + 0.6 * bell(z, 0.42, 0.2) + 0.55 * bell(z, -0.85, 0.2) + 0.5 * ss(-0.12, -0.35, y), 0, 1), pale = bell(z, -0.25, 0.27) * ss(-0.2, 0.05, y); k *= 1.06 - 0.3 * dark + 0.12 * pale; }
    if (name === 'Horns') k *= 1 - 0.45 * ss(0.62, 0.76, y); tone[i] = k; }
  g.userData.tone = tone; g.computeBoundingSphere(); g.userData.zebu = true;
}

// where a garland lies round the neck: `count` points on the skin, in the rest pose, from the nape round and under the throat. The loop
// leans: behind the horns on top, forward over the chest below. Measured on the finished body, so it can never sink into it.
export function neckLoop(g, count = 28) {
  const P = g.attributes.position, ix = g.index.array, main = g.userData.parts.find(p => p.name === 'Main'), c = [0, 0.24, 0.45], len = Math.hypot(0.24, 0.11), up = [0, 0.24 / len, -0.11 / len], tri = [], r = [];
  for (let t = 0; t < ix.length; t += 3) { const a = ix[t], z = P.getZ(a); if (a >= main.start && a < main.start + main.count && z > 0.2 && z < 0.75 && P.getY(a) > -0.25) tri.push(a, ix[t + 1], ix[t + 2]); }
  for (let k = 0; k < count; k++) { const a = k / count * Math.PI * 2, d = [Math.sin(a), up[1] * Math.cos(a), up[2] * Math.cos(a)]; let far = 0.12;
    for (let t = 0; t < tri.length; t += 3) { const [A, B, C] = [tri[t], tri[t + 1], tri[t + 2]], ax = P.getX(A), ay = P.getY(A), az = P.getZ(A), e1x = P.getX(B) - ax, e1y = P.getY(B) - ay, e1z = P.getZ(B) - az, e2x = P.getX(C) - ax, e2y = P.getY(C) - ay, e2z = P.getZ(C) - az;
      const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) continue; const sx = c[0] - ax, sy = c[1] - ay, sz = c[2] - az, u = (sx * px + sy * py + sz * pz) / det; if (u < -1e-4 || u > 1.0001) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < -1e-4 || u + v > 1.0001) continue; const h = (e2x * qx + e2y * qy + e2z * qz) / det; if (h > far) far = h; }
    r.push([far, d]); }
  // a hung string is even: it bridges hollows, and never cuts through what stands out
  const R = r.map(q => q[0]); for (let n = 0; n < 6; n++) { const o = R.slice(); for (let k = 0; k < count; k++) R[k] = Math.max(r[k][0], (o[(k + count - 1) % count] + o[k] * 2 + o[(k + 1) % count]) / 4); }
  return R.map((q, k) => [c[0] + r[k][1][0] * q, c[1] + r[k][1][1] * q, c[2] + r[k][1][2] * q]);
}
