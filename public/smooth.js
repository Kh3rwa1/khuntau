// More triangles where they show, none where they do not (Dulor, 30 Dec: 'make the whole graphics/character into high poly mesh').
// roundThree(): the same three.js, but round things are built round: the number of sides follows the size and the kind of phone.
// refineBody(): a person's body with its curved places divided and pushed out onto the curve; the old list of triangles stays for
// people far away, over the same points. soft(): a block whose edges are planed off.
let Q = 1; export const setDetail = q => { Q = q; };
// how many sides a round thing of radius r deserves. Three and four sides are meant (thin sticks, square roofs and pegs)
const sides = (n, r, most = 40) => n <= 4 ? n : Math.max(n, Math.min(most, Math.min(Math.ceil(n * [1.25, 2.5, 3][Q]), Math.round([30, 48, 60][Q] * Math.sqrt(Math.max(0, r))))));
const lump = (x, y, z, s) => Math.sin(x * 2.1 + s) * Math.sin(y * 2.7 + s * 1.7) * 0.5 + Math.sin(z * 3.3 - s * 0.6 + x * 1.3) * 0.32 + Math.sin(y * 5.1 + z * 4.3 + s) * 0.12;

export function roundThree(T) {
  class CylinderGeometry extends T.CylinderGeometry { constructor(a = 1, b = 1, h = 1, n = 32, ...r) { super(a, b, h, sides(n, Math.max(a, b)), ...r); } }
  class ConeGeometry extends T.ConeGeometry { constructor(a = 1, h = 1, n = 32, ...r) { super(a, h, sides(n, a), ...r); } }
  class SphereGeometry extends T.SphereGeometry { constructor(r = 1, w = 32, h = 16, ...a) { const n = w < 5 ? w : sides(w, r, 28); super(r, n, w < 5 ? h : Math.max(h, Math.round(h * n / w)), ...a); } }
  class TorusGeometry extends T.TorusGeometry { constructor(r = 1, t = 0.4, n = 12, m = 48, ...a) { super(r, t, n < 4 ? n : sides(Math.max(5, n), t * 2.5, 12), sides(m, r, 40), ...a); } }
  class LatheGeometry extends T.LatheGeometry { constructor(p, n = 12, ...a) { super(p, sides(n, 0.35), ...a); } }
  class CircleGeometry extends T.CircleGeometry { constructor(r = 1, n = 32, ...a) { super(r, sides(n, r, 48), ...a); } }
  // a twelve-sided die was the game's stone and its ball: now a round one, a big one with a stone's lumps
  class DodecahedronGeometry extends T.IcosahedronGeometry { constructor(r = 1) { super(r, Q ? 3 : 1); if (r >= 0.5) lumpy(this, r, 1); } }
  return { ...T, CylinderGeometry, ConeGeometry, SphereGeometry, TorusGeometry, LatheGeometry, CircleGeometry, DodecahedronGeometry };
}
// a round thing given a stone's shape; points in one place move together, so it stays closed
export function lumpy(g, r, seed = 0, much = 0.2) {
  const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + much * lump(x / r, y / r, z / r, seed); P.setXYZ(i, x * k, y * k, z * k); }
  return welded(g); }
const spot = (P, i) => ((Math.round(P.getX(i) * 5e3) + 65536) * 131072 + Math.round(P.getY(i) * 5e3) + 65536) * 131072 + Math.round(P.getZ(i) * 5e3) + 65536; // one number for a place (to 0.2 mm, within 13 m): 51 bits, all that a number holds exactly
const faceNormals = (g, each) => { const P = g.attributes.position, ix = g.index && g.index.array, n = ix ? ix.length : P.count;
  for (let t = 0; t < n; t += 3) { const a = ix ? ix[t] : t, b = ix ? ix[t + 1] : t + 1, c = ix ? ix[t + 2] : t + 2, ux = P.getX(b) - P.getX(a), uy = P.getY(b) - P.getY(a), uz = P.getZ(b) - P.getZ(a), vx = P.getX(c) - P.getX(a), vy = P.getY(c) - P.getY(a), vz = P.getZ(c) - P.getZ(a);
    each(a, b, c, uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); } };
// normals shared by every point in the same place
export function welded(g) { const P = g.attributes.position, m = new Map(), at = new Array(P.count); for (let i = 0; i < P.count; i++) { const k = spot(P, i); let v = m.get(k); if (!v) m.set(k, v = [0, 0, 0]); at[i] = v; }
  faceNormals(g, (a, b, c, x, y, z) => { for (const v of new Set([at[a], at[b], at[c]])) { v[0] += x; v[1] += y; v[2] += z; } });
  const N = g.attributes.normal; for (let i = 0; i < P.count; i++) { const v = at[i], l = Math.hypot(...v) || 1; N.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); } return g; }
// a plain block (as three.js makes it, moved but not turned) with its edges planed off; anything else comes back as it was
export function soft(T, g) { const p = g.parameters; if (!Q || g.type !== 'BoxGeometry' || !g.index || g.attributes.position.count !== 24 || g.attributes.color) return g;
  const least = Math.min(p.width, p.height, p.depth); if (least < 0.04) return g; g.computeBoundingBox(); const b = g.boundingBox, s = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z], c = [0, 1, 2].map(i => b.min.getComponent(i) + s[i] / 2);
  if (Math.abs(s[0] - p.width) + Math.abs(s[1] - p.height) + Math.abs(s[2] - p.depth) > 1e-4) return g; // turned before it came here
  const e = Math.min(0.03, least * 0.2), h = s.map(v => v / 2), pos = [], nor = [], uv = [], ix = [], id = {};
  for (let a = 0; a < 3; a++) for (const d of [-1, 1]) for (const u of [-1, 1]) for (const v of [-1, 1]) { const q = [0, 0, 0], n = [0, 0, 0], B = (a + 1) % 3, C = (a + 2) % 3; q[a] = d * h[a]; q[B] = u * (h[B] - e); q[C] = v * (h[C] - e); n[a] = d; id[[a, d, u, v]] = pos.length / 3; pos.push(q[0] + c[0], q[1] + c[1], q[2] + c[2]); nor.push(...n); uv.push(u / 2 + 0.5, v / 2 + 0.5); }
  const at = (a, sg) => id[[a, sg[a], sg[(a + 1) % 3], sg[(a + 2) % 3]]], tri = (i, j, k) => { const V = n => [pos[n * 3] - c[0], pos[n * 3 + 1] - c[1], pos[n * 3 + 2] - c[2]], A = V(i), B = V(j), D = V(k), x = (B[1] - A[1]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[1] - A[1]), y = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]), z = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]); if (x * A[0] + y * A[1] + z * A[2] > 0) ix.push(i, j, k); else ix.push(i, k, j); };
  for (let a = 0; a < 3; a++) { const B = (a + 1) % 3, C = (a + 2) % 3, sg = (x, y, z) => { const o = [0, 0, 0]; o[a] = x; o[B] = y; o[C] = z; return o; };
    for (const d of [-1, 1]) { const f = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => at(a, sg(d, u, v))); tri(f[0], f[1], f[2]); tri(f[0], f[2], f[3]); }
    for (const u of [-1, 1]) for (const v of [-1, 1]) { const p1 = sg(-1, u, v), p2 = sg(1, u, v), f = [at(B, p1), at(B, p2), at(C, p2), at(C, p1)]; tri(f[0], f[1], f[2]); tri(f[0], f[2], f[3]); } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(at(0, [x, y, z]), at(1, [x, y, z]), at(2, [x, y, z]));
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); if (g.attributes.uv) o.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); o.setIndex(ix); return o; }

// A person: every edge that bends more than `cos` gets a new point in its middle, moved out to where the curve through both ends
// runs. The new points stand behind each part's own, so a part is still one run of points and its first `n0` are the old ones.
// Returns the new geometry (its index = all the triangles) with userData.far (the old triangles) and .mids ([new, end, end] each).
export function refineBody(T, g, parts, cos = 0.985) {
  const P = g.attributes.position, N = g.attributes.normal, ix = g.index.array, n = P.count, names = Object.keys(g.attributes), partOf = new Uint8Array(n); parts.forEach((p, k) => partOf.fill(k, p.start, p.start + p.count));
  // points of one part in one place are one point (seams): they must agree, or the skin would open. Where their light differs the edge is sharp on purpose
  const weld = new Uint32Array(n), seen = parts.map(() => new Map()), M = new Float32Array(n * 3), sharp = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const m = seen[partOf[i]], k = spot(P, i), f = m.get(k); if (f === undefined) { m.set(k, i); weld[i] = i; } else { weld[i] = f; if (N.getX(i) * N.getX(f) + N.getY(i) * N.getY(f) + N.getZ(i) * N.getZ(f) < 0.8) sharp[f] = 1; } const w = weld[i] * 3; M[w] += N.getX(i); M[w + 1] += N.getY(i); M[w + 2] += N.getZ(i); }
  for (let i = 0; i < n; i++) if (weld[i] === i) { const l = Math.hypot(M[i * 3], M[i * 3 + 1], M[i * 3 + 2]) || 1; M[i * 3] /= l; M[i * 3 + 1] /= l; M[i * 3 + 2] /= l; }
  // what lies under hair or beads keeps its old height there, or the scalp and the blouse come through them
  const box = (nm, by) => { const p = parts.find(q => q.name === nm), b = new T.Box3(), v = new T.Vector3(); if (p) for (let i = p.start; i < p.start + p.count; i++) b.expandByPoint(v.fromBufferAttribute(P, i)); return b.expandByScalar(by); }, hair = box('Hair', 0.008), beads = box('Necklace', 0.035), at = new T.Vector3();
  const under = (k, i) => { const nm = parts[k].name; if (nm !== 'Skin' && nm !== 'Shirt' && nm !== 'Pallu') return 1; at.fromBufferAttribute(P, i); return beads.containsPoint(at) || nm === 'Skin' && hair.containsPoint(at) ? 0 : 0.85; };
  const bend = new Map(), key = (a, b) => a < b ? a * n + b : b * n + a, out = (i, j) => { let a = weld[i], b = weld[j]; if (a > b) [a, b] = [b, a]; const k = key(a, b); let v = bend.get(k); if (v !== undefined) return v;
    const A = a * 3, B = b * 3, dx = P.getX(b) - P.getX(a), dy = P.getY(b) - P.getY(a), dz = P.getZ(b) - P.getZ(a); v = null;
    if (a !== b && M[A] * M[B] + M[A + 1] * M[B + 1] + M[A + 2] * M[B + 2] < cos && dx * dx + dy * dy + dz * dz > 6e-5) { const p = sharp[a] ? 0 : dx * M[A] + dy * M[A + 1] + dz * M[A + 2], q = sharp[b] ? 0 : -(dx * M[B] + dy * M[B + 1] + dz * M[B + 2]); v = [0, 1, 2].map(c => -(p * M[A + c] + q * M[B + c]) / 8);
      // a fold of cloth turns back on itself: nothing to round there. And no more than an arc of that turn would rise; what others wear on top (hair, beads) must stay on top
      const turn = M[A] * M[B] + M[A + 1] * M[B + 1] + M[A + 2] * M[B + 2], L = Math.hypot(dx, dy, dz), h = Math.hypot(...v), most = turn < 0.2 ? 0 : L / 2 * Math.tan(Math.acos(Math.min(1, turn)) / 4), inward = v[0] * (M[A] + M[B]) + v[1] * (M[A + 1] + M[B + 1]) + v[2] * (M[A + 2] + M[B + 2]) < 0, k = inward && parts[partOf[i]].name !== 'Skin' ? 0 : Math.min(under(partOf[i], a), under(partOf[i], b)) * (h > most ? most / h : 1); v = v.map(c => c * k); }
    bend.set(k, v); return v; };
  const mids = parts.map(() => []), made = new Map(), mid = (i, j) => { const v = out(i, j); if (!v) return -1; const k = key(i, j); let m = made.get(k); if (m === undefined) { const l = mids[partOf[i]]; made.set(k, m = n + l.length * parts.length + partOf[i]); /* a name for now */ l.push([i, j, v]); } return m; };
  const T3 = []; for (let t = 0; t < ix.length; t += 3) { const a = ix[t], b = ix[t + 1], c = ix[t + 2], x = mid(a, b), y = mid(b, c), z = mid(c, a), k = (x >= 0) + (y >= 0) + (z >= 0);
    if (!k) T3.push(a, b, c); else if (k === 3) T3.push(a, x, z, x, b, y, z, y, c, x, y, z);
    else { let p = [a, b, c], m = [x, y, z]; if (k === 1) while (m[0] < 0) { p = [p[1], p[2], p[0]]; m = [m[1], m[2], m[0]]; } else while (m[2] >= 0) { p = [p[1], p[2], p[0]]; m = [m[1], m[2], m[0]]; }
      if (k === 1) T3.push(p[0], m[0], p[2], m[0], p[1], p[2]); else T3.push(m[0], p[1], m[1], p[0], m[0], m[1], p[0], m[1], p[2]); } }
  const start = []; let v = 0; parts.forEach((p, k) => { start.push(v); v += p.count + mids[k].length; }); const L = parts.length, move = i => { if (i < n) { const k = partOf[i]; return start[k] + i - parts[k].start; } const k = (i - n) % L; return start[k] + parts[k].count + (i - n - k) / L; };
  const o = new T.BufferGeometry(); for (const nm of names) { const s = g.attributes[nm], z = s.itemSize, S = s.array, D = new S.constructor(v * z); parts.forEach((p, k) => D.set(S.subarray(p.start * z, (p.start + p.count) * z), start[k] * z)); o.setAttribute(nm, new T.BufferAttribute(D, z, s.normalized)); }
  const list = new Uint32Array(mids.reduce((a, m) => a + m.length, 0) * 3), A = o.attributes, si = A.skinIndex, sw = A.skinWeight; let e = 0;
  mids.forEach((l, k) => l.forEach(([a, b, d], j) => { const m = start[k] + parts[k].count + j; a = move(a); b = move(b); list[e++] = m; list[e++] = a; list[e++] = b;
    for (const nm of names) { if (nm === 'skinIndex' || nm === 'skinWeight') continue; const z = A[nm].itemSize, D = A[nm].array; for (let c = 0; c < z; c++) D[m * z + c] = (D[a * z + c] + D[b * z + c]) / 2; }
    for (let c = 0; c < 3; c++) A.position.array[m * 3 + c] += d[c]; { const D = A.normal.array, q = m * 3, r = Math.hypot(D[q], D[q + 1], D[q + 2]) || 1; D[q] /= r; D[q + 1] /= r; D[q + 2] /= r; }
    const w = new Map(); for (const i of [a, b]) for (let c = 0; c < 4; c++) { const q = sw.getComponent(i, c); if (q > 0) w.set(si.getComponent(i, c), (w.get(si.getComponent(i, c)) || 0) + q); } const top = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((x, y) => x + y[1], 0) || 1; for (let c = 0; c < 4; c++) { si.setComponent(m, c, top[c] ? top[c][0] : 0); sw.setComponent(m, c, top[c] ? top[c][1] / sum : 0); } }));
  o.setIndex(new T.BufferAttribute(Uint32Array.from(T3, move), 1)); o.userData.far = new T.BufferAttribute(Uint32Array.from(ix, move), 1); o.userData.mids = list;
  parts.forEach((p, k) => { p.n0 = p.count; p.start = start[k]; p.count += mids[k].length; }); return o; }

// Four mud walls in one band: straight sides, round corners. u runs on round the house, one repeat of the painting every 2.5 m; it ends in a back corner
export function wallShape(T, w, h, d, r = 0.13) { const n = [3, 5, 6][Q], pos = [], nor = [], uv = [], ix = []; let u = 0, px, pz, k = 0;
  for (const [cx, cz, a0] of [[-1, 1, Math.PI], [1, 1, Math.PI / 2], [1, -1, 0], [-1, -1, -Math.PI / 2], [-1, 1, Math.PI]]) for (let i = 0; i <= n; i++) { // from the front left corner round
    if (k > (n + 1) * 4) break; const a = a0 - i / n * Math.PI / 2, nx = Math.cos(a), nz = Math.sin(a), x = cx * (w / 2 - r) + nx * r, z = cz * (d / 2 - r) + nz * r; if (k) u += Math.hypot(x - px, z - pz); px = x; pz = z;
    for (const y of [-1, 1]) { pos.push(x, y * h / 2, z); nor.push(nx, 0, nz); uv.push(u / 2.5, y / 2 + 0.5); } if (k) { const q = k * 2; ix.push(q - 2, q, q - 1, q, q + 1, q - 1); } k++; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; }
// A hipped roof of thatch: the straw goes round the corners instead of meeting in an edge, and its slope swells a little
export function thatchShape(T, sx, sz, h, y) { const n = [20, 40, 56][Q], m = [3, 6, 8][Q], pos = [], uv = [], ix = [], half = Math.SQRT1_2, P = 7;
  for (let j = 0; j <= m; j++) { const v = j / m, k = 1 - v + Math.sin(v * Math.PI) * 0.035; for (let i = 0; i <= n; i++) { const q = i / n * 4, f = q % 4 | 0, t = (q - (q | 0)) * 2 - 1, a = f * Math.PI / 2 + Math.atan(t), c = Math.cos(a), s = Math.sin(a), r = half / Math.pow(Math.pow(Math.abs(c), P) + Math.pow(Math.abs(s), P), 1 / P) * 1.02 * k;
    pos.push(s * r * sx, y - h / 2 + v * h, c * r * sz); uv.push(i / n, v); } }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(pos.length), 3)); g.setIndex(ix); return welded(g); }
