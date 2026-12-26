// Goat, dog, hen, duck and straw stack as smooth sculpted shapes: closed tubes drawn along a spine, no downloads.
// White parts take the colour of the instance; everything else keeps its own. x is across, y up, z forward (the head's side).
export function creatures(THREE, mergeGeometries) {
  const col = new THREE.Color();
  // rings: [z, y, half width, half height, colour?, x?]. The tube is perpendicular to its own path in the y-z plane.
  function tube(rings, seg = 10, color = 0xffffff) {
    const pos = [], cols = [], idx = [], n = rings.length;
    rings.forEach((r, i) => {
      const a = rings[Math.max(0, i - 1)], b = rings[Math.min(n - 1, i + 1)], dz = b[0] - a[0], dy = b[1] - a[1], dx = (b[5] || 0) - (a[5] || 0), l = Math.hypot(dz, dy, dx) || 1;
      const uz = -dy / l, uy = dz / l; col.set(r[4] ?? color);
      for (let k = 0; k < seg; k++) { const t = k / seg * Math.PI * 2, c = Math.cos(t) * r[2], s = Math.sin(t) * r[3];
        pos.push((r[5] || 0) + c, r[1] + uy * s, r[0] + uz * s); cols.push(col.r, col.g, col.b); }
    });
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const p = i * seg + k, q = i * seg + (k + 1) % seg; idx.push(p, q, p + seg, q, q + seg, p + seg); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const blob = (r, x, y, z, color, sx = 1, sy = 1, sz = 1, w = 7, h = 5) => { const g = new THREE.SphereGeometry(r, w, h).scale(sx, sy, sz).translate(x, y, z); g.deleteAttribute('uv'); col.set(color);
    const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const both = f => [f(1), f(-1)], join = list => { const g = mergeGeometries(list.flat(), false); list.flat().forEach(x => x.dispose()); return g; };
  const W = 0xffffff, SHADE = 0xcfc6bb;

  function goat() {
    const horn = 0x4a4038, hoof = 0x2a2420, leg = 0xb9aea2;
    return join([
      tube([[-.37, .57, .004, .004], [-.355, .565, .06, .07], [-.30, .55, .115, .125], [-.18, .525, .145, .155, SHADE], [-.02, .505, .155, .17, SHADE], [.12, .515, .14, .165], [.22, .55, .108, .15], [.29, .625, .075, .115], [.345, .71, .055, .078], [.385, .775, .05, .064],
        [.43, .805, .056, .066], [.49, .80, .056, .062], [.55, .765, .045, .052], [.605, .725, .034, .04], [.645, .70, .028, .032, 0xa8978a], [.662, .69, .004, .005, 0x5a4a42]], 10),
      both(s => tube([[.415, .80, .012, .006, W, s * .05], [.405, .79, .024, .008, W, s * .085], [.40, .765, .022, .007, SHADE, s * .12], [.40, .735, .003, .003, SHADE, s * .14]], 6)),
      both(s => tube([[.42, .845, .017, .017, horn, s * .025], [.385, .91, .015, .015, horn, s * .035], [.33, .95, .011, .011, horn, s * .05], [.27, .955, .002, .002, horn, s * .062]], 5)),
      both(s => blob(.0115, s * .05, .80, .487, 0x17110c, 1, 1, 1, 6, 4)),
      tube([[.60, .70, .016, .014, 0xe8dcc6], [.605, .655, .013, .012, 0xe8dcc6], [.60, .60, .002, .002, 0xe8dcc6]], 5),
      tube([[-.355, .60, .022, .018], [-.40, .655, .024, .016], [-.435, .69, .003, .003]], 5),
      both(s => tube([[.19, .50, .05, .062, W, s * .085], [.195, .37, .036, .042, W, s * .088], [.20, .27, .026, .028, leg, s * .088], [.198, .23, .028, .03, leg, s * .088], [.195, .09, .018, .02, leg, s * .088], [.205, .045, .022, .025, hoof, s * .088], [.215, 0, .028, .034, hoof, s * .088]], 6)),
      both(s => tube([[-.25, .52, .062, .10, W, s * .085], [-.23, .40, .044, .066, W, s * .092], [-.265, .30, .028, .034, leg, s * .092], [-.31, .245, .023, .028, leg, s * .092], [-.295, .10, .017, .02, leg, s * .092], [-.285, .045, .022, .025, hoof, s * .092], [-.275, 0, .028, .034, hoof, s * .092]], 6)),
    ]);
  }

  // curled up asleep, chin on the forepaws
  function dog() {
    const coat = 0xc49a62, pale = 0xe6cfa6, dark = 0x4a3524;
    const curl = [[-.38, .10, .05], [-.40, .13, .10], [-.33, .155, .145], [-.18, .165, .15], [0, .165, .145], [.16, .17, .15], [.27, .165, .135], [.345, .155, .10], [.40, .15, .085]];
    return join([
      tube([[-.44, .11, .004, .004, coat, .02], ...curl.map(([z, y, r], i) => [z, y, r * 1.05, Math.min(r, y - .004), i > 6 ? coat : i % 2 ? coat : 0xb98d56, .10 * Math.cos((z + .05) * 3.4) - .03]),
        [.45, .15, .088, .082, coat, .045], [.52, .14, .083, .074, coat, .055], [.575, .115, .055, .05, pale, .06], [.63, .098, .042, .038, pale, .065], [.67, .092, .034, .03, dark, .068], [.685, .09, .004, .004, dark, .068]], 10),
      both(s => tube([[.475, .215, .012, .024, coat, .05 + s * .05], [.485, .235, .02, .012, dark, .05 + s * .078], [.52, .20, .017, .008, dark, .05 + s * .10], [.545, .165, .003, .003, dark, .05 + s * .105]], 6)),
      both(s => blob(.022, .055 + s * .052, .155, .545, dark, .35, .28, 1, 6, 4)),
      both(s => tube([[.30, .06, .045, .045, coat, .05 + s * .085], [.42, .042, .034, .034, coat, .06 + s * .08], [.56, .034, .03, .03, pale, .065 + s * .062], [.63, .03, .034, .028, pale, .065 + s * .055], [.665, .026, .006, .006, pale, .065 + s * .055]], 6)),
      tube([[-.30, .11, .085, .10, coat, .15], [-.17, .10, .085, .095, coat, .20], [-.06, .065, .05, .055, coat, .235], [-.10, .04, .034, .034, coat, .25], [-.02, .034, .032, .03, pale, .255], [.04, .03, .006, .006, pale, .25]], 7),
      tube([[-.40, .10, .035, .035, coat, -.05], [-.44, .06, .036, .036, coat, .06], [-.40, .045, .034, .034, coat, .19], [-.29, .04, .03, .03, coat, .285], [-.17, .035, .022, .022, pale, .315], [-.10, .03, .004, .004, pale, .315]], 7),
    ]);
  }

  function bird(duck) {
    const red = 0xc62d22, leg = duck ? 0xe8862a : 0xe0a63a;
    const body = duck
      ? tube([[-.30, .20, .004, .003], [-.26, .185, .045, .016], [-.20, .16, .085, .055], [-.10, .125, .118, .098], [.02, .11, .128, .11], [.12, .115, .108, .098], [.18, .15, .07, .078], [.205, .22, .042, .046], [.20, .29, .038, .038], [.215, .335, .05, .046], [.26, .345, .05, .044], [.295, .33, .034, .028], [.31, .322, .026, .014, 0xe8a02a], [.365, .312, .028, .009, 0xe8a02a], [.385, .31, .006, .003, 0xe8a02a]], 9)
      : tube([[-.20, .30, .004, .02], [-.175, .275, .04, .055], [-.12, .235, .088, .092], [-.03, .205, .112, .108], [.06, .205, .105, .108], [.125, .245, .075, .092], [.155, .305, .046, .058], [.165, .355, .04, .042], [.185, .39, .044, .042], [.215, .392, .034, .033], [.232, .386, .013, .012, 0xe0a63a], [.275, .372, .002, .002, 0xe0a63a]], 9);
    const list = [body,
      both(s => tube([[.10, duck ? .15 : .245, .006, .02, W, s * (duck ? .115 : .095)], [.03, duck ? .145 : .23, .02, .06, W, s * (duck ? .13 : .112)], [-.09, duck ? .155 : .235, .018, .05, SHADE, s * (duck ? .118 : .10)], [-.20, duck ? .185 : .262, .003, .006, SHADE, s * .06]], 6)),
      both(s => blob(.0075, s * (duck ? .046 : .037), duck ? .352 : .40, duck ? .268 : .205, 0x120d0a, 1, 1, 1, 5, 4))];
    if (!duck) list.push(
      // a fan of tail feathers
      [-1, 0, 1].map(s => tube([[-.15, .29, .016, .03, W, s * .02], [-.215, .36, .02, .036, s ? SHADE : W, s * .035], [-.275, .40, .016, .024, SHADE, s * .05], [-.30, .39, .003, .003, SHADE, s * .055]], 5)),
      [[.165, .43, .017], [.19, .442, .021], [.213, .43, .015]].map(([z, y, r]) => blob(r, 0, y, z, red, .4, 1.15, .8, 6, 4)),
      both(s => blob(.013, s * .01, .352, .222, red, .6, 1.4, .7, 5, 4)),
      both(s => tube([[.0, .15, .026, .03, W, s * .045], [.005, .10, .011, .012, leg, s * .045], [.0, .015, .008, .008, leg, s * .045], [.0, .008, .01, .008, leg, s * .045], [.05, .005, .004, .003, leg, s * .045]], 5)),
      both(s => tube([[.0, .008, .006, .005, leg, s * .045], [.045, .005, .003, .003, leg, s * .07]], 4)));
    return join(list);
  }

  // a round straw stack: bulging, lumpy, combed downward, with a tied top
  function stack(rand = Math.random) {
    const seg = 26, prof = [[0, .80], [.12, .88], [.5, .93], [.95, .98], [1.22, 1.03], [1.3, .98], [1.5, .82], [1.8, .58], [2.1, .33], [2.32, .15], [2.42, .085], [2.5, .10], [2.62, .13], [2.7, .02]], pos = [], cols = [], idx = [], ph = rand() * 6, tone = Array.from({ length: seg }, () => .82 + rand() * .3);
    const a = new THREE.Color(0xc9a453), b = new THREE.Color(0x8f6c2c);
    prof.forEach(([y, r], i) => { for (let k = 0; k < seg; k++) { const t = k / seg * Math.PI * 2, w = r * (1 + .035 * Math.sin(t * 3 + ph + y) + .022 * Math.sin(t * 7 + y * 2)) + (k % 2 ? .012 : -.012);
      pos.push(Math.cos(t) * w, Math.max(0, y + (y > .1 && y < 2.3 ? .03 * Math.sin(t * 5 + ph) : 0)), Math.sin(t) * w); col.copy(a).lerp(b, i === 0 ? .55 : i === 5 ? .6 : i === 10 ? .75 : .1 + (k % 3) * .06).multiplyScalar(tone[k]); cols.push(col.r, col.g, col.b); } });
    for (let i = 0; i < prof.length - 1; i++) for (let k = 0; k < seg; k++) { const p = i * seg + k, q = i * seg + (k + 1) % seg; idx.push(p, p + seg, q, q, p + seg, q + seg); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  return { goat, dog, hen: () => bird(false), duck: () => bird(true), stack };
}
