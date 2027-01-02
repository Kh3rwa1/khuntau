// Smooth shapes drawn along a line, for the cart, the boats and the wild animals. No downloads.
// A ring is [x, y, z, half across, half up, colour?]. Curved through its rings, closed at both ends.
export function sculptor(T, mergeGeometries) {
  const col = new T.Color(), V = (x, y, z) => new T.Vector3(x, y, z);
  const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  // sub: rings added between two given ones. up: which way 'half up' points (for a leg that runs down: [0,0,1], forward).
  // chain: [[bone, ring], ...] the bones that carry it, each from that ring on, softly blended. shape(angle, u): the outline.
  function loft(rings, { seg = 10, sub = 2, color = 0xffffff, up = [0, 1, 0], chain = null, blend = .8, shape = null, tone = null, even = 0 } = {}) {
    const P = [], n0 = rings.length, rgb = rings.map(r => { col.set(r[5] ?? color); return [col.r, col.g, col.b]; });
    for (let i = 0; i < n0; i++) for (let k = 0; k <= (i < n0 - 1 ? sub : 0); k++) {
      const t = k / (sub + 1), q = j => rings[Math.max(0, Math.min(n0 - 1, j))], o = [];
      for (let m = 0; m < 5; m++) { const v = cr(q(i - 1)[m], q(i)[m], q(i + 1)[m], q(i + 2)[m], t); o.push(m > 2 ? Math.max(.0005, Math.min(v, Math.max(q(i)[m], q(i + 1)[m]) * 1.06)) : v); }
      const a = rgb[i], b = rgb[Math.min(n0 - 1, i + 1)]; o.push(a.map((v, j) => v + (b[j] - v) * t), i + t); P.push(o);
    }
    const n = P.length, pos = [], cols = [], uv = [], idx = [], si = [], sw = [], tan = V(), side = V(), nu = V(), U = V(...up); let run = 0;
    // even: a whole number of tiles this size goes round, the same number everywhere; or else hair winds into a spiral where the shape narrows
    const round = even && Math.max(1, Math.round(Math.PI * P.reduce((s, p) => s + p[3] + p[4], 0) / n / even)) * even / (Math.PI * 2);
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], p = P[i]; tan.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      side.crossVectors(U, tan); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize(); nu.crossVectors(tan, side);
      if (i) run += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1], p[2] - P[i - 1][2]);
      let w = null; if (chain) { let c = 0; while (c < chain.length - 1 && p[6] >= chain[c + 1][1]) c++;
        const next = chain[c + 1], dn = next ? next[1] - p[6] : 9, dp = c ? p[6] - chain[c][1] : 9;
        w = dn < blend && dn <= dp ? [chain[c][0], next[0], .5 + .5 * dn / blend] : dp < blend ? [chain[c][0], chain[c - 1][0], .5 + .5 * dp / blend] : [chain[c][0], chain[c][0], 1]; }
      for (let k = 0; k <= seg; k++) {
        const t = k / seg * Math.PI * 2, f = shape ? shape(t, i / (n - 1)) : 1, c = Math.cos(t) * p[3] * f, s = Math.sin(t) * p[4] * f;
        pos.push(p[0] + side.x * c + nu.x * s, p[1] + side.y * c + nu.y * s, p[2] + side.z * c + nu.z * s);
        const g = tone ? tone(t, i / (n - 1)) : 1; if (typeof g === 'number') cols.push(p[5][0] * g, p[5][1] * g, p[5][2] * g); else { col.set(g[0]); cols.push(p[5][0] + (col.r - p[5][0]) * g[1], p[5][1] + (col.g - p[5][1]) * g[1], p[5][2] + (col.b - p[5][2]) * g[1]); }
        uv.push(t * (round || (p[3] + p[4]) * .5), run); if (w) { si.push(w[0], w[1], 0, 0); sw.push(w[2], 1 - w[2], 0, 0); }
      }
    }
    const m = seg + 1; for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = i * m + k, b = a + 1; idx.push(a, b, a + m, b, b + m, a + m); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(cols, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    if (chain) { g.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4)); }
    g.setIndex(idx); g.computeVertexNormals();
    // one surface round: the seam's two edges share their normals
    const N = g.attributes.normal; for (let i = 0; i < n; i++) { const a = i * m, b = a + seg; tan.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, tan.x, tan.y, tan.z); N.setXYZ(b, tan.x, tan.y, tan.z); }
    return g;
  }
  const rod = (a, b, r, color, r2 = r, seg = 6) => { const d = Math.abs(b[1] - a[1]) > Math.hypot(b[0] - a[0], b[2] - a[2]) ? [0, 0, 1] : [0, 1, 0];
    const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], e = r * .35 / Math.max(.01, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    return loft([[...at(0), r * .3, r * .3], [...at(e), r, r], [...at(1 - e), r2, r2], [...at(1), r2 * .3, r2 * .3]], { seg, sub: 0, color, up: d }); };
  const ball = (x, y, z, rx, ry, rz, color, w = 10, h = 7, bone = null) => { const g = new T.SphereGeometry(.01, w, h).scale(rx * 100, ry * 100, rz * 100) /* made small: smooth.js gives a big sphere many more sides */.translate(x, y, z); col.set(color); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3));
    if (bone != null) { const s = new Uint16Array(n * 4), q = new Float32Array(n * 4); for (let i = 0; i < n; i++) { s[i * 4] = bone; q[i * 4] = 1; } g.setAttribute('skinIndex', new T.BufferAttribute(s, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(q, 4)); } return g; };
  const join = list => { const f = list.flat(9).map(g => g.index ? g : (() => { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); return g; })()), g = mergeGeometries(f, false); f.forEach(x => x.dispose()); return g; };
  return { loft, rod, ball, join, both: f => [f(1), f(-1)] };
}
