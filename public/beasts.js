// The wild animals' bodies: leopard, sloth bear, wolf and the river's crocodile. Modelled in code over simple skeletons
// (no downloads), one skinned mesh each; how they move is worked out here too. What they want is in wild.js.
import { sculptor } from './sculpt.js';
const TAU = Math.PI * 2, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);

// A coat as a small tile, light and dark only: it multiplies the colours on the body. One tile is `span` metres.
function coat(C, kind) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); let seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
  const wrap = (x, y, r, f) => { for (const a of [-S, 0, S]) for (const b of [-S, 0, S]) if (x + a > -r && x + a < S + r && y + b > -r && y + b < S + r) { g.save(); g.translate(x + a, y + b); f(); g.restore(); } };
  const hairs = (n, len, dark, light, w = 1.2) => { for (let i = 0; i < n; i++) { const x = R() * S, y = R() * S, l = len * (.6 + R() * .8), b = (R() - .5) * l * .5, up = R() < .5; wrap(x, y, l * 1.5, () => { g.strokeStyle = up ? light : dark; g.globalAlpha = .1 + R() * .28; g.lineWidth = w * (.6 + R()); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(b * .2, l * .5, b, l); g.stroke(); g.globalAlpha = 1; }); } };
  if (kind === 'leopard') {
    hairs(1500, 11, '#a98a5c', '#ffffff', 1.1);
  } else if (kind === 'fur') { hairs(2600, 26, '#4a4038', '#ffffff', 2); }
  else { // scutes of a crocodile: rows of plates with dark seams
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const x = (i + .5) * 32, y = (j + .5) * 32, k = .72 + R() * .28; g.fillStyle = `rgb(${k * 255 | 0},${k * 255 | 0},${k * 245 | 0})`; g.beginPath(); g.ellipse(x, y, 14.6, 14, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(40,42,26,.5)'; g.lineWidth = 3; g.stroke(); g.fillStyle = 'rgba(255,255,235,.5)'; g.beginPath(); g.ellipse(x, y - 3, 4, 7, 0, 0, 7); g.fill(); } }
  g.fillStyle = '#fff'; g.fillRect(0, S - 7, 7, 7); // where the plain parts take their colour from
  const t = new C.THREE.CanvasTexture(c); t.wrapS = t.wrapT = C.THREE.RepeatWrapping; t.colorSpace = C.THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// z is forward, y up, metres; the feet stand on y = 0
const KINDS = {
  // 2 Jan: built again. A big male: heavy neck and shoulders, short strong legs, a broad head. Drawn `big` times its size
  leopard: { coat: 'leopard', pelt: true, big: 1.5, low: .46, span: .62, hip: [.6, -.48], chest: [.6, .36], stance: .12, pace: 1.5,
    col: { main: 0xac7330, belly: 0xdcc8a2, dark: 0x1c120b, eye: 0xf0c63a, nose: 0x7a3d36 },
    body: [[0, .61, -.67, .03, .04], [0, .62, -.62, .112, .12], [0, .615, -.47, .152, .178], [0, .6, -.25, .134, .152], [0, .58, -.03, .142, .17], [0, .572, .18, .164, .208], [0, .585, .36, .16, .2], [0, .61, .5, .122, .148], [0, .62, .57, .03, .05]],
    neck: [[0, .612, .33, .136, .165], [0, .66, .49, .128, .142], [0, .705, .61, .112, .12], [0, .73, .71, .08, .085]], neckAt: [.64, .46], headAt: [.72, .63],
    front: [[.085, .62, .36, .06, .125], [.128, .5, .372, .076, .108], [.128, .37, .35, .06, .068], [.124, .22, .362, .048, .051], [.122, .09, .376, .044, .047], [.122, .036, .41, .053, .062]], back: [[.08, .6, -.48, .06, .145], [.122, .48, -.435, .084, .15], [.127, .35, -.42, .061, .082], [.124, .24, -.535, .038, .047], [.122, .1, -.525, .037, .041], [.122, .036, -.475, .051, .06]],
    knee: [.37, .35, .36], hock: [.37, .24], tail: [[0, .64, -.6, .045, .045], [0, .55, -.77, .042, .042], [0, .38, -.93, .039, .039], [0, .25, -1.1, .038, .038], [0, .22, -1.28, .039, .039], [0, .29, -1.43, .036, .036], [0, .34, -1.49, .01, .01]] },
  wolf: { big: 1.15, coat: 'fur', span: .55, hip: [.66, -.4], chest: [.64, .32], stance: .085, pace: 1.35,
    col: { main: 0xa88b64, belly: 0xd9c7a6, dark: 0x3a2f26, eye: 0xe0a63c, nose: 0x17120f },
    body: [[0, .66, -.55, .03, .04], [0, .665, -.5, .085, .1], [0, .66, -.38, .112, .14], [0, .65, -.18, .098, .118], [0, .62, .02, .115, .15], [0, .61, .2, .13, .19], [0, .63, .34, .122, .185], [0, .66, .45, .095, .13], [0, .67, .5, .03, .05]],
    neck: [[0, .66, .3, .115, .15], [0, .74, .43, .105, .135], [0, .82, .55, .088, .1], [0, .86, .63, .066, .068]], neckAt: [.7, .4], headAt: [.85, .56],
    front: [[.06, .64, .31, .045, .075], [.085, .52, .34, .046, .062], [.088, .37, .3, .034, .038], [.086, .22, .31, .026, .028], [.086, .07, .32, .025, .028], [.086, .03, .35, .034, .044]], back: [[.055, .64, -.4, .04, .1], [.085, .52, -.35, .054, .1], [.092, .38, -.33, .038, .052], [.09, .27, -.47, .024, .03], [.088, .1, -.45, .023, .026], [.088, .03, -.41, .032, .042]],
    knee: [.36, .3, .31], hock: [.4, .27], tail: [[0, .68, -.5, .04, .04], [0, .58, -.62, .05, .055], [0, .42, -.7, .06, .066], [0, .28, -.74, .052, .056], [0, .18, -.75, .02, .02]] },
  bear: { big: 1.12, coat: 'fur', span: .8, hip: [.72, -.46], chest: [.76, .38], stance: .17, pace: 1.45,
    col: { main: 0x4d423b, belly: 0x3a302b, dark: 0x1c1613, eye: 0x6a3c1c, nose: 0x14100e },
    body: [[0, .72, -.74, .05, .07], [0, .74, -.68, .19, .2], [0, .74, -.48, .26, .28], [0, .72, -.2, .27, .29], [0, .74, .08, .275, .3], [0, .78, .3, .265, .29], [0, .79, .46, .215, .24], [0, .77, .58, .12, .15], [0, .77, .63, .04, .05]],
    neck: [[0, .8, .36, .2, .22], [0, .81, .54, .185, .205], [0, .8, .7, .16, .17], [0, .79, .8, .12, .12]], neckAt: [.8, .5], headAt: [.79, .72],
    front: [[.13, .74, .38, .1, .14], [.18, .58, .4, .1, .12], [.185, .36, .37, .085, .09], [.18, .2, .38, .075, .08], [.178, .08, .4, .07, .078], [.178, .045, .45, .078, .09]], back: [[.12, .7, -.46, .1, .17], [.17, .52, -.42, .115, .16], [.18, .32, -.4, .085, .1], [.178, .17, -.45, .072, .08], [.178, .08, -.44, .072, .08], [.178, .045, -.38, .078, .1]],
    knee: [.38, .37, .36], hock: [.32, .18], tail: [[0, .8, -.72, .05, .05], [0, .74, -.79, .05, .055], [0, .67, -.82, .04, .04], [0, .61, -.83, .012, .012]] },
};

function quadruped(C, name) {
  const { THREE: T } = C, K = KINDS[name], S = sculptor(T, C.mergeGeometries), loft0 = S.loft, { ball } = S, loft = S.loft = (r, o) => loft0(r, { even: K.span, ...o }), low = C.QUALITY === 0, seg = low ? 9 : 12, sub = low ? 1 : 2, c = K.col, parts = [], V = (...a) => new T.Vector3(...a);
  // bones stand where the joints are, all of them upright: bending one is a turn about its own x
  const at = [[-1, 0, K.hip[0], K.hip[1]], [0, 0, K.hip[0], (K.hip[1] + K.chest[1]) / 2], [1, 0, K.chest[0], K.chest[1] - .08], [2, 0, ...K.neckAt], [3, 0, ...K.headAt], [4, 0, K.headAt[0] - .02, K.headAt[1] + .06], [0, 0, K.tail[0][1], K.tail[0][2] + .04], [6, 0, K.tail[2][1], K.tail[2][2]], [7, 0, K.tail[3][1], K.tail[3][2]]];
  for (const [i, top, leg] of [[2, K.chest, K.front], [0, K.hip, K.back]]) for (const s of [1, -1]) { const j = at.length; at.push([i, s * leg[1][0] * .8, top[0] - .02, top[1]], [j, s * leg[2][0], i ? K.knee[0] : K.hock[0], i ? K.knee[1] : leg[2][2]], [j + 1, s * leg[4][0], .1, leg[4][2]]); }
  // the back half of a hind leg bends at the hock: its second bone ends there, its third is the foot
  for (const j of [17, 20]) { at[j][2] = K.hock[1]; at[j][3] = K.back[3][2]; }
  const bones = at.map(() => new T.Bone()); at.forEach(([p, x, y, z], i) => { const q = p < 0 ? [-1, 0, 0, 0] : at[p]; bones[i].position.set(x - q[1], y - q[2], z - q[3]); if (p >= 0) bones[p].add(bones[i]); });
  const fleck = (g, size, k = 1, solid = 0) => { g.userData.fleck = [size, k, solid]; return g; }, cat = name === 'leopard';
  const shade = dark => cat ? (t, u) => { const s = Math.sin(t); return s < -.3 ? [c.belly, ease(clamp((-.3 - s) / .5, 0, 1)) * .95] : 1.04 - .3 * ease(clamp(s, 0, 1)); } : (t, u) => { const s = Math.sin(t); return s < -.25 ? [c.belly, ease(clamp((-.25 - s) / .6, 0, 1)) * (dark ? .25 : .9)] : 1 - .06 * Math.max(0, s); };
  parts.push(fleck(loft(K.body, { seg: seg + 3, sub, color: c.main, chain: [[0, 0], [1, 3], [2, 5]], blend: 1.2, tone: shade(name === 'bear') }), .104));
  parts.push(fleck(loft(K.neck, { seg: seg + 1, sub, color: c.main, chain: [[2, 0], [3, 1], [4, 2.4]], tone: shade(name === 'bear') }), .08, 1, .4));
  parts.push(fleck(loft(K.tail, { seg: 7, sub, color: c.main, chain: [[6, 0], [7, 2], [8, 3.2]], up: [0, 0, 1], tone: name === 'leopard' ? (t, u) => u > .8 ? [c.dark, clamp((u - .8) * 9, 0, .95)] : u > .45 && Math.sin(u * 60) > .55 ? [c.dark, .7] : 1 : name === 'wolf' ? (t, u) => [c.dark, clamp((u - .6) * 2.2, 0, .8)] : 1 && (() => 1) }), .075, .9, .8));
  for (const [leg, j0] of [[K.front, 9], [K.back, 15]]) [1, -1].forEach((s, i) => { const j = j0 + i * 3, foot = leg[5];
    parts.push(fleck(loft(leg.map(r => [r[0] * s, r[1], r[2], r[3], r[4]]), { seg: seg - 1, sub, up: [0, 0, 1], color: c.main, chain: [[j, 0], [j + 1, 2], [j + 2, leg === K.back ? 3 : 4]], blend: .6, tone: name === 'wolf' ? (t, u) => [c.belly, clamp((u - .3) * 1.2, 0, .65)] : name === 'bear' ? (t, u) => 1 : (t, u) => Math.cos(t) * s < -.2 && u > .2 ? [c.belly, .55 * clamp((-.2 - Math.cos(t) * s) * 2, 0, 1)] : 1.03 }), .082, 1, .75));
    const w = foot[3], l = foot[4]; parts.push(ball(foot[0] * s, w * .62, foot[2] + l * .25, w * 1.08, w * .66, l * 1.25, name === 'bear' ? c.dark : name === 'wolf' ? c.belly : c.main, 9, 6, j + 2));
    for (let k = -1.5; k < 2; k++) { const x = foot[0] * s + k * w * .5, z = foot[2] + l * 1.15; parts.push(ball(x, w * .42, z, w * .3, w * .36, l * .42, name === 'bear' ? c.dark : name === 'wolf' ? c.belly : c.main, 6, 5, j + 2));
      const claw = new T.ConeGeometry(name === 'bear' ? .011 : cat ? .0085 : .006, name === 'bear' ? .095 : cat ? .042 : .03, 5).rotateX(1.9).translate(x, w * .34, z + l * .42 + (name === 'bear' ? .03 : .004)); parts.push(skin(T, claw, name === 'wolf' ? 0x2c2520 : 0xcfc3a6, j + 2)); } });
  (cat ? catHead : head)(C, S, K, name, parts, seg, sub, fleck);
  if (name !== 'leopard') parts.push(...locks(T, K, name, low));
  const geo = S.join(parts.map(g => { const P = g.attributes.position, n = P.count, [size, k, solid, fade] = g.userData.fleck || [1, 0, 0]; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k);
    if (cat) { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([1 / size, k * (fade ? fade(P.getX(i), P.getY(i), P.getZ(i)) : 1), solid], i * 3); g.setAttribute('fleck', new T.BufferAttribute(a, 3)); } return g; }));
  if (cat) geo.setAttribute('rest', geo.attributes.position.clone()); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / K.span, uv.getY(i) / K.span);
  return { geo, at, K };
}
// a stiff piece on one bone; its uv lies on a plain spot of the coat
function skin(T, g, color, bone) { const n = g.attributes.position.count, k = new T.Color(color), col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { k.toArray(col, i * 3); si[i * 4] = bone; sw[i * 4] = 1; } g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); if (!g.index) g.setIndex([...Array(n).keys()]); return g; }

// The leopard's head: broad skull, short deep muzzle with whisker pads, eyes that look forward from under a brow
function catHead(C, S, K, name, parts, seg, sub, fleck) {
  const { THREE: T } = C, { loft, ball } = S, c = K.col, [hy, hz] = K.headAt, H = 4, J = 5, R = rows => rows.map(([z, y, w, h]) => [0, hy + y, hz + z, w, h]), plain = g => fleck(g, 1, 0), low = C.QUALITY === 0;
  const face = (x, y, z) => clamp((.185 - (z - hz)) / .06, 0, 1) * clamp((y - hy + .045) / .03, 0, 1), skull = loft(R([[-.07, .015, .06, .06], [-.03, .03, .11, .1], [.04, .046, .125, .108], [.1, .036, .113, .097], [.145, .012, .086, .074], [.19, -.008, .069, .058], [.232, -.016, .056, .046], [.258, -.018, .035, .032], [.266, -.018, .01, .011]]), { seg: seg + 5, sub: sub + 1, color: c.main, chain: [[H, 0]], tone: (t, u) => { const s = Math.sin(t); return s < -.05 ? [c.belly, clamp((-.05 - s) * 2.4, 0, .95)] : u > .62 && s < .62 ? [c.belly, .6 * clamp((u - .62) * 7, 0, 1)] : 1.02 - .2 * s; } });
  skull.userData.fleck = [.036, 1, 1, face]; parts.push(skull);
  parts.push(plain(loft(R([[.0, -.058, .06, .024], [.07, -.064, .07, .03], [.14, -.067, .058, .029], [.2, -.064, .045, .026], [.228, -.059, .028, .02], [.236, -.055, .006, .006]]), { seg: 11, sub: 1, color: c.belly, chain: [[J, 0]] })));
  for (const s of [1, -1]) {
    parts.push(plain(ball(s * .029, hy - .03, hz + .22, .034, .027, .039, c.belly, 11, 8, H)));                                    // whisker pads
    const ruff = ball(s * .092, hy - .012, hz + .012, .042, .075, .062, c.main, 9, 8, H); ruff.userData.fleck = [.036, 1, 1, face]; parts.push(ruff);       // cheeks
    for (let i = 0; i < 3; i++) for (let k = 0; k < (low ? 2 : 3); k++) parts.push(plain(ball(s * (.046 + k * .008), hy - .02 - i * .011, hz + .252 - k * .016 - i * .003, .0032, .0026, .0032, c.dark, 5, 4, H)));
    for (let i = 0; i < 4; i++) parts.push(plain(skin(T, new T.CylinderGeometry(.0013, .0005, .13, 3).rotateZ(Math.PI / 2 - s * (.16 - i * .13)).rotateY(s * .35).translate(s * .112, hy - .024 - i * .008, hz + .205), 0xf7f0e0, H)));
    // the eye: dark rim, burning iris, round pupil, a spark; the brow comes down toward the nose
    const er = .0195, ex = .062, ey = .064, ez = .138, ux = .34, uy = .02, uz = .94, put = (d, a, b, c2, col, w = 10, h = 8) => plain(ball(s * (ex + ux * er * d), hy + ey + uy * er * d, hz + ez + uz * er * d, a, b, c2, col, w, h, H));
    parts.push(put(-.12, er * 1.6, er * 1.12, er * 1.1, c.dark), put(.3, er * 1.04, er * .78, er * .95, c.eye), put(.95, er * .34, er * .42, er * .36, 0x080504, 8, 6), plain(ball(s * (ex + ux * er * 1.28) - s * er * .2, hy + ey + er * .36, hz + ez + uz * er * 1.22, er * .15, er * .15, er * .1, 0xffffff, 5, 4, H)));
    parts.push(plain(skin(T, new T.SphereGeometry(.01, 10, 7).scale(3.1, 1.1, 2.2).rotateZ(s * .36).rotateX(.42).translate(s * (ex - .009), hy + ey + er * .8, hz + ez + .006), 0x8a5826, H)));
    parts.push(plain(ball(s * .092, hy + .112, hz - .018, .038, .036, .02, c.dark, 11, 8, H)), plain(ball(s * .0905, hy + .109, hz - .004, .026, .026, .014, 0x9a7a55, 9, 7, H)));       // ears: black behind, pale inside
    const fang = (x, y, z, r, h, b, up) => plain(skin(T, new T.ConeGeometry(r, h, 7).rotateX(up ? 0 : Math.PI).translate(x, y, z), 0xf7eed8, b));
    parts.push(fang(s * .037, hy - .066, hz + .222, .0105, .06, H), fang(s * .031, hy - .03, hz + .208, .009, .044, J, true)); for (let i = 0; i < 3; i++) parts.push(fang(s * (.007 + i * .009), hy - .05, hz + .243 - i * .004, .0042, .014, H), fang(s * (.046 + i * .003), hy - .052, hz + .17 - i * .03, .0065, .022, H)); }
  parts.push(plain(skin(T, new T.BoxGeometry(.078, .012, .2).translate(0, hy - .046, hz + .12), 0x6e1f22, J)), plain(ball(0, hy - .036, hz + .135, .026, .009, .07, 0xc8625f, 8, 6, J)), plain(skin(T, new T.BoxGeometry(.088, .01, .19).translate(0, hy - .05, hz + .125), 0x54181b, H)));
  parts.push(plain(ball(0, hy + .012, hz + .257, .025, .016, .015, c.nose, 10, 7, H)), plain(skin(T, new T.BoxGeometry(.004, .03, .006).translate(0, hy - .014, hz + .263), c.dark, H)));
}

function head(C, S, K, name, parts, seg, sub) {
  const { THREE: T } = C, { loft, ball } = S, c = K.col, [hy, hz] = K.headAt, H = 4, J = 5, chain = [[H, 0]], jaw = [[J, 0]];
  const L = name === 'leopard' ? { s: [[-.05, .02, .05, .05], [-.02, .03, .088, .086], [.05, .045, .1, .094], [.11, .035, .086, .08], [.155, .008, .062, .055], [.2, -.004, .052, .043], [.222, -.006, .034, .03], [.228, -.006, .01, .01]], jaw: [[.03, -.045, .05, .02], [.08, -.048, .052, .026], [.15, -.05, .042, .022], [.195, -.046, .032, .018], [.205, -.044, .01, .008]], eye: [.62, .118, .0195], nose: [-.002 + .016, .222, .021, .014], ear: [.068, .118, .045, .038, .03], fang: .2 }
    : name === 'wolf' ? { s: [[-.05, .01, .06, .06], [-.01, .02, .108, .095], [.06, .032, .106, .09], [.112, .014, .074, .064], [.16, -.008, .052, .045], [.215, -.018, .044, .037], [.248, -.02, .036, .031], [.258, -.02, .01, .01]], jaw: [[.03, -.05, .055, .022], [.09, -.05, .046, .02], [.17, -.056, .037, .017], [.222, -.056, .03, .014], [.232, -.053, .008, .006]], eye: [.6, .096, .0175], nose: [-.004, .254, .025, .019], ear: [.072, .112, .012, .04, .052], fang: .215 }
    : { s: [[-.06, .02, .1, .1], [0, .035, .158, .15], [.08, .03, .155, .14], [.15, .01, .11, .1], [.22, -.02, .073, .066], [.3, -.035, .062, .055], [.34, -.036, .05, .046], [.35, -.036, .015, .015]], jaw: [[.05, -.085, .07, .026], [.13, -.092, .062, .028], [.24, -.092, .046, .022], [.31, -.088, .036, .018], [.32, -.085, .01, .008]], eye: [.72, .175, .0165], nose: [-.018, .345, .036, .026], ear: [.13, .13, .0, .062, .07], fang: .3 };
  const R = rows => rows.map(([z, y, w, h]) => [0, hy + y, hz + z, w, h]);
  const muzzle = name === 'bear' ? 0xb9a78c : c.belly;
  parts.push(loft(R(L.s), { seg: seg + 3, sub, color: c.main, chain, tone: name === 'bear' ? (t, u) => [muzzle, clamp((u - .56) * 7, 0, .92)] : name === 'wolf' ? (t, u) => { const s = Math.sin(t); return s < .1 ? [c.belly, clamp((.1 - s) * 1.5, 0, .9)] : u > .55 ? [c.dark, .22] : 1; } : (t, u) => { const s = Math.sin(t); return s < -.1 ? [c.belly, clamp((-.1 - s) * 2, 0, .95)] : u > .6 && s < .55 ? [c.belly, .55] : 1; } }));
  parts.push(loft(R(L.jaw), { seg: 9, sub: 1, color: muzzle, chain: jaw }));
  if (name === 'leopard') for (const g of parts.slice(-2)) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.5, uv.getY(i) * 2.5); } // small spots on the face
  // the inside of the mouth and the teeth
  const z0 = L.jaw[0][0], z1 = L.jaw.at(-2)[0], jy = L.jaw[1][1]; parts.push(skin(T, new T.BoxGeometry(L.jaw[2][2] * 1.45, .012, z1 - z0).translate(0, hy + jy + L.jaw[1][3] * .72, hz + (z0 + z1) / 2), 0x8e2f2f, J));
  for (const s of [1, -1]) { const w = L.jaw[3][2] * .82, k = name === 'bear' ? 1.35 : 1; parts.push(skin(T, new T.ConeGeometry(.0085 * k, .046 * k, 6).rotateX(Math.PI).translate(s * w, hy + L.s[5][1] - L.s[5][3] * .98, hz + L.fang), 0xf3ead2, H), skin(T, new T.ConeGeometry(.0075 * k, .034 * k, 6).translate(s * w * .86, hy + jy + .03, hz + L.fang - .012), 0xf3ead2, J)); }
  // eyes: the white is barely seen, the iris shines, the pupil is dark; a lid above gives the frown
  const [th, ez, er] = L.eye, i0 = L.s.findIndex(r => r[0] > ez) - 1, u = (ez - L.s[i0][0]) / (L.s[i0 + 1][0] - L.s[i0][0]), m = k => mix(L.s[i0][k], L.s[i0 + 1][k], u), ex = m(2) * Math.cos(th), ey = m(1) + m(3) * Math.sin(th); for (const s of [1, -1]) { const ux = Math.cos(th) * .62, uy = .12, uz = .77, put = (d, a, b, c2, col, w = 9, h = 7) => ball(s * (ex + ux * er * d), hy + ey + uy * er * d, hz + ez + uz * er * d, a, b, c2, col, w, h, H);
    parts.push(put(-.1, er * 1.3, er * 1.2, er * 1.2, c.dark), put(.32, er, er * .95, er * .95, c.eye), put(.98, er * .46, er * (name === 'leopard' ? .5 : .48), er * .46, 0x0a0706, 8, 6), ball(s * (ex + ux * er * 1.3) + er * .12, hy + ey + uy * er + er * .34, hz + ez + uz * er * 1.34, er * .17, er * .17, er * .12, 0xffffff, 5, 4, H));
    const lid = new T.SphereGeometry(.01, 9, 6).scale(er * 140, er * 50, er * 125).rotateZ(s * .4).rotateX(.4).translate(s * (ex - er * .15), hy + ey + er * .78, hz + ez + er * .15); parts.push(skin(T, lid, c.main, H));
    const [x, y, z, w, h] = L.ear; if (name === 'bear') parts.push(ball(s * x, hy + y, hz + z, w, h, .032, c.main, 9, 7, H), ball(s * x, hy + y - .004, hz + z + .02, w * .62, h * .62, .02, 0x4a3c32, 7, 5, H)); else if (name === 'wolf') { const cone = (k, col, dz) => { const g = new T.ConeGeometry(w * k, h * 2 * k, 7).scale(1, 1, .5).rotateZ(-s * .2).rotateX(-.08).translate(s * x, hy + y + .02, hz + z + dz); parts.push(skin(T, g, col, H)); }; cone(1, c.main, 0); cone(.66, 0x6b4f3c, .012); } else parts.push(ball(s * x, hy + y, hz + z, w, h, .018, c.dark, 9, 7, H), ball(s * x, hy + y - .003, hz + z + .01, w * .7, h * .72, .014, c.belly, 7, 5, H)); }
  const [ny, nz, nw, nh] = L.nose; parts.push(ball(0, hy + ny, hz + nz, nw, nh, nh, c.nose, 9, 6, H));
  if (name === 'bear') { // the sloth bear's pale V on the chest
    parts.push(loft([[-.19, .8, .6, .012, .012], [-.165, .745, .635, .024, .03], [-.095, .645, .68, .026, .036], [0, .585, .7, .026, .038], [.095, .645, .68, .026, .036], [.165, .745, .635, .024, .03], [.19, .8, .6, .012, .012]], { seg: 7, sub: 2, color: 0xe9dcb8, up: [0, 0, 1], chain: [[2, 0]] })); }
  else for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const g = new T.CylinderGeometry(.0012, .0005, .1, 3).rotateZ(Math.PI / 2 - s * (.1 - i * .12)).translate(s * .085, hy + L.s[5][1] - .012 - i * .006, hz + .17); parts.push(skin(T, g, 0xf2ead8, H)); }
}
// shaggy hair that breaks the outline: flat locks laid over neck, back, flanks and tail
function locks(T, K, name, low) { const out = []; let seed = 11; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, bear = name === 'bear', col = new T.Color(), n = (bear ? 330 : 170) * (low ? .6 : 1);
  const pos = [], nor = [], cols = [], si = [], sw = [], uv = [], idx = [], A = new T.Vector3(), N = new T.Vector3(), D = new T.Vector3(), W = new T.Vector3();
  const spine = [...K.body.slice(1, -1).map((r, i) => [r, [0, 0, 1, 1, 2, 2, 2][Math.min(6, i)]]), ...K.neck.slice(1, 3).map(r => [r, 3])];
  for (let i = 0; i < n; i++) { const k = bear || R() < .45 ? (R() * spine.length) | 0 : spine.length - 1 - (R() * 4 | 0), [r, b] = spine[k], next = spine[Math.min(spine.length - 1, k + 1)][0], f = R(), t = bear ? R() * TAU : Math.PI / 2 + (R() - .5) * 3.4, rx = mix(r[3], next[3], f), ry = mix(r[4], next[4], f);
    N.set(Math.cos(t), Math.sin(t) * (rx / ry), 0).normalize(); A.set(Math.cos(t) * rx * .97, mix(r[1], next[1], f) + Math.sin(t) * ry * .97, mix(r[2], next[2], f)); const len = (bear ? .11 : .07) * (.7 + R() * .7), lift = bear ? .42 : .3;
    D.set(N.x * lift + (R() - .5) * .3, N.y * lift - (bear ? .5 : .12), -1).normalize(); W.crossVectors(D, N).normalize().multiplyScalar(len * (bear ? .2 : .17)); col.set(Math.sin(t) < -.4 && !bear ? K.col.belly : K.col.main).multiplyScalar(bear ? .8 + R() * .7 : .74 + R() * .42); if (!bear && Math.sin(t) > .8) col.multiplyScalar(.66); const o = pos.length / 3;
    for (const [w, l, u] of [[-1, 0, 0], [1, 0, 0], [.75, .55, .22], [-.75, .55, .22], [0, 1, .06]]) { pos.push(A.x + W.x * w + D.x * len * l + N.x * u * len, A.y + W.y * w + D.y * len * l + N.y * u * len, A.z + W.z * w + D.z * len * l); nor.push(N.x, N.y, N.z); cols.push(col.r, col.g, col.b); si.push(b, 0, 0, 0); sw.push(1, 0, 0, 0); uv.push(R(), R()); }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3, o + 3, o + 2, o + 4); idx.push(o, o + 2, o + 1, o, o + 3, o + 2, o + 3, o + 4, o + 2); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(cols, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4)); g.setIndex(idx); return [g]; }

// The marsh crocodile of the river: 3.3 m, flat, plated. Bones: 0 hips, 1 chest, 2 head, 3 jaw, 4 to 7 the tail, then four legs of two
function crocodile(C) {
  const { THREE: T } = C, S = sculptor(T, C.mergeGeometries), { loft, ball } = S, low = C.QUALITY === 0, parts = [], top = 0x5d6038, side = 0x7c7a4c, pale = 0xcfc796, dark = 0x2c2e1c;
  const at = [[-1, 0, .2, -.35], [0, 0, .2, .3], [1, 0, .21, .72], [2, 0, .17, .78], [0, 0, .2, -.66], [4, 0, .18, -1.05], [5, 0, .16, -1.45], [6, 0, .14, -1.82]]; for (const [p, z] of [[1, .42], [0, -.42]]) for (const s of [1, -1]) { at.push([p, s * .2, .19, z], [at.length, s * .4, .15, z - .03]); }
  const bones = at.length, tone = (t, u) => { const s = Math.sin(t); return s < -.2 ? [pale, clamp((-.2 - s) * 1.7, 0, .95)] : s < .45 ? [side, .6 - s * .5] : Math.sin(u * 46) > .5 ? [dark, .4] : 1; };
  parts.push(loft([[0, .2, -1.98, .006, .02], [0, .19, -1.9, .018, .06], [0, .18, -1.5, .05, .085], [0, .19, -1.1, .1, .1], [0, .2, -.72, .17, .12], [0, .21, -.4, .235, .15], [0, .215, -.02, .27, .165], [0, .215, .32, .24, .155], [0, .215, .58, .175, .13], [0, .215, .76, .13, .1], [0, .21, .82, .06, .05]], { seg: low ? 12 : 16, sub: low ? 1 : 2, color: top, chain: [[7, 0], [6, 1.6], [5, 2.6], [4, 3.6], [0, 4.5], [1, 6.2], [2, 8.6]], blend: .9, tone }));
  const X = (rows, j, o) => loft(rows.map(([z, y, w, h]) => [0, y, z, w, h]), { seg: low ? 11 : 15, sub: 2, color: top, chain: [[j, 0]], ...o });
  parts.push(X([[.68, .235, .1, .07], [.76, .245, .15, .088], [.88, .245, .155, .08], [1.0, .225, .134, .056], [1.15, .212, .122, .042], [1.28, .21, .116, .038], [1.36, .212, .118, .04], [1.42, .21, .082, .03], [1.445, .208, .012, .01]], 2, { tone: (t, u) => { const s = Math.sin(t); return s < -.1 ? [pale, clamp((-.1 - s) * 2, 0, .9)] : s < .35 ? [side, .5] : 1; } }));
  parts.push(X([[.72, .16, .12, .035], [.84, .157, .142, .042], [1.0, .157, .125, .034], [1.2, .16, .11, .028], [1.34, .165, .102, .024], [1.4, .168, .05, .014]], 3, { color: side, tone: (t, u) => Math.sin(t) < .1 ? [pale, .8] : 1 }));
  parts.push(skin(T, new T.BoxGeometry(.15, .008, .5).translate(0, .188, 1.08), 0xc98a74, 3));
  for (let i = 0; i < 13; i++) for (const s of [1, -1]) { const z = .92 + i * .038, w = .136 - i * .0016; parts.push(skin(T, new T.ConeGeometry(.0085, i % 4 === 1 ? .05 : .032, 5).rotateX(Math.PI).translate(s * w, .182, z), 0xf1e8cd, 2), skin(T, new T.ConeGeometry(.0078, i % 4 === 3 ? .046 : .028, 5).translate(s * w * .93, .196, z + .017), 0xf1e8cd, 3)); }
  // eyes on top of the head, all you see of it in the water
  for (const s of [1, -1]) { parts.push(ball(s * .07, .325, .86, .036, .034, .046, top, 9, 7, 2), ball(s * .088, .33, .872, .022, .022, .025, 0xd9b23c, 9, 7, 2), ball(s * .1045, .331, .876, .0065, .016, .009, 0x0b0a06, 6, 5, 2), ball(s * .032, .252, 1.385, .02, .014, .022, dark, 7, 5, 2)); }
  // the plates of the back: two rows that meet in one along the tail
  for (let i = 0; i < 30; i++) { const z = .66 - i * .088, one = z < -1.2, y = z > -.4 ? .36 - .02 * Math.abs(z) * 2 : .355 - (-.4 - z) * .062, h = one ? .06 : .034, b = z > .05 ? 1 : z > -.5 ? 0 : z > -.9 ? 4 : z > -1.3 ? 5 : z > -1.65 ? 6 : 7; for (const s of one ? [0] : z > -.75 ? [1.7, .6, -.6, -1.7] : [.7, -.7]) parts.push(skin(T, new T.ConeGeometry(.03, h, 4).scale(.5, 1, 1.25).translate(s * .062, y - Math.abs(s) * .013 - (Math.abs(s) > 1 ? .012 : 0), z), i % 2 ? 0x4d5030 : 0x565a34, b)); }
  at.slice(8).forEach((_, i) => { if (i % 2) return; const j = 8 + i, s = i % 4 ? -1 : 1, z = i < 4 ? .42 : -.42; parts.push(loft([[s * .15, .2, z, .05, .05], [s * .26, .19, z, .062, .055], [s * .38, .16, z - .02, .046, .042], [s * .44, .09, z - .01, .036, .034], [s * .46, .03, z + .03, .04, .03], [s * .47, .012, z + .07, .02, .012]], { seg: 8, sub: 1, color: side, up: [0, 0, 1], chain: [[j, 0], [j + 1, 2]], blend: .6 })); for (let k = -1; k < 2; k++) parts.push(skin(T, new T.ConeGeometry(.012, .09, 5).rotateX(Math.PI / 2).rotateY(k * .42).translate(s * .47 + k * .03, .014, z + .1), dark, j + 1)); });
  const geo = S.join(parts.map(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k); return g; })), uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / .66, uv.getY(i) / .66);
  return { geo, at, K: { coat: 'scute', pace: 1.1 } };
}

const made = new Map();
// One animal to put in the scene: { root, mesh, bone[], pose(dt, state) }
export function beast(C, name) {
  const { THREE: T } = C; let M = made.get(name); if (!M) { M = name === 'croc' ? crocodile(C) : quadruped(C, name); M.mat = C.Mat({ vertexColors: true, map: coat(C, M.K.coat), roughness: name === 'croc' ? .62 : .92 }); if (name !== 'croc') C.kit?.shade?.(M.mat, { rim: true, ao: .7, pelt: !!M.K.pelt }); made.set(name, M); }
  const root = new T.Group(), body = new T.Group(), bone = M.at.map(() => new T.Bone()); M.at.forEach(([p, x, y, z], i) => { const q = p < 0 ? [-1, 0, 0, 0] : M.at[p]; bone[i].position.set(x - q[1], y - q[2], z - q[3]); if (p >= 0) bone[p].add(bone[i]); });
  const mesh = new T.SkinnedMesh(M.geo, M.mat); body.add(mesh); mesh.add(bone[0]); mesh.bind(new T.Skeleton(bone)); mesh.castShadow = C.QUALITY > 0; mesh.frustumCulled = false; root.add(body); body.scale.setScalar(M.K.big || 1); root.name = 'wild ' + name;
  const a = { name, root, body, mesh, bone, K: M.K, at: M.at, phase: Math.random() * 9, t: Math.random() * 9, s: {}, base: bone.map(b => b.position.clone()) };
  a.pose = (dt, want) => (name === 'croc' ? crocPose : quadPose)(a, dt, want); return a;
}
const near = (o, k, v, r, dt) => o[k] = (o[k] ?? v) + (v - (o[k] ?? v)) * (1 - Math.exp(-r * dt));

// No foot goes into the ground: where the pose would push one through it, the leg folds further, by as much as it takes.
function sole(a, j, fold, sgn) { // how high the sole stands, the leg folded by so much more: the chain of turns about x, from the foot up to the hips
  const { bone: b } = a, [, , z0] = a.K[j < 15 ? 'front' : 'back'][5]; let y = -(a.at[j + 2][2]), z = z0 - a.at[j + 2][3];
  for (const [i, r] of [[j + 2, sgn], [j + 1, -2 * sgn], [j, sgn], ...(j < 15 ? [[2, 0], [1, 0]] : []), [0, 0]]) { const t = b[i].rotation.x + r * fold, c = Math.cos(t), s = Math.sin(t), y1 = y * c - z * s; z = y * s + z * c + b[i].position.z; y = y1 + b[i].position.y; }
  return y; }
function plant(a, j, fore) { const g = fore ? 1 : -1; if (sole(a, j, 0, g) > -.006) return; let lo = 0, hi = 1.15; for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (sole(a, j, m, g) < 0) lo = m; else hi = m; } const { bone: b } = a; b[j].rotation.x += hi * g; b[j + 1].rotation.x -= 2 * hi * g; b[j + 2].rotation.x += hi * g; }

// want: { v: speed m/s, turn, crouch 0..1, rear 0..1 (stands up), leap 0..1 (in the air), jaw 0..1, look (yaw), hurt 0..1, sniff 0..1 }
function quadPose(a, dt, w) {
  const { bone: b, s, K } = a, v = near(s, 'v', w.v || 0, 9, dt), crouch = near(s, 'crouch', w.crouch || 0, 8, dt), rear = near(s, 'rear', w.rear || 0, 7, dt), leap = near(s, 'leap', w.leap || 0, 18, dt), jaw = near(s, 'jaw', w.jaw || 0, 14, dt), look = near(s, 'look', clamp(w.look || 0, -1.1, 1.1), 6, dt), hurt = near(s, 'hurt', w.hurt || 0, 12, dt), sniff = near(s, 'sniff', w.sniff || 0, 4, dt), turn = near(s, 'turn', clamp(w.turn || 0, -2, 2), 6, dt), sp = Math.abs(v);
  a.t += dt; const run = clamp((sp - 3) / 2.4, 0, 1), go = clamp(sp / .5, 0, 1), stride = K.pace * mix(.72, 1.75, clamp(sp / 7, 0, 1)); a.phase += v / stride * dt * TAU * .62;
  const L = K.hip[0] - .04, amp = go * mix(.34, .78, clamp(sp / 6.5, 0, 1)) * (1 - rear) * (1 - leap), ph = a.phase, breath = Math.sin(a.t * (sp > 2 ? 7 : 2.2)) * .012;
  // a walk sets the feet down one after another, a gallop the two hind ones and then the two fore ones
  const foot = [[9, 1, mix(.5, .08, run)], [12, 1, mix(0, 0, run)], [15, 0, mix(.25, .46, run)], [18, 0, mix(.75, .56, run)]]; // bone, fore leg?, phase
  for (const [j, fore, o] of foot) { const p = ph + o * TAU, c = Math.cos(p), lift = Math.max(0, Math.sin(p)) * amp, sw = -c * amp;
    // a fore leg folds at the elbow, which points back: crouching, the upper arm lies back and the forearm reaches forward
    if (fore) { b[j].rotation.x = sw - .2 * lift + crouch * .5 - rear * .35 - leap * 1.25; b[j + 1].rotation.x = -1.0 * lift - crouch * .95 + rear * .5 + leap * .1; b[j + 2].rotation.x = 1.25 * lift + crouch * .42 + .45 * leap; b[j].rotation.z = leap * (j === 9 ? .2 : -.2); }
    else { b[j].rotation.x = sw * 1.02 - .3 * lift - crouch * .8 + leap * 1.0 + rear * 1.0; b[j + 1].rotation.x = 1.05 * lift + crouch * 1.45 + leap * .35 + rear * .32; b[j + 2].rotation.x = -.75 * lift - crouch * .7 - leap * .2 - rear * .2; } }
  if (rear > .01) { const u = Math.sin(a.t * 5) * .1 * rear, hit = w.swipe ? Math.sin(clamp(w.swipe, 0, 1) * Math.PI) : 0; b[9].rotation.x += -rear * .55 + u - hit * 1.5; b[12].rotation.x += -rear * .55 - u - hit * .4; b[9].rotation.z = -hit * .5; b[10].rotation.x += rear * .35 + hit * .3; }
  const bob = go * (1 - leap) * (run * .07 * Math.sin(ph + 1) + (1 - run) * .012 * Math.sin(ph * 2)), down = crouch * L * (K.low ?? .3);
  b[0].position.set(0, a.base[0].y - down + bob + breath * .4 + hurt * -.06, a.base[0].z); b[0].rotation.set(-rear * 1.12 + run * .13 * Math.sin(ph) * go + leap * -.28 * (1 - (w.fall || 0) * 2) + hurt * .1, turn * .05, hurt * .22); // the pelvis carries everything: standing up is a turn about it
  b[1].rotation.set(run * -.2 * Math.sin(ph + .7) * go + crouch * .1 + leap * .06, turn * .12, 0); b[2].rotation.set(run * -.12 * Math.sin(ph + 1.2) * go + breath + leap * .05, turn * .14, 0);
  const neck = .2 * crouch + sniff * .75 + rear * .75 - jaw * .1 + hurt * .2 + (1 - run) * .03 * Math.sin(ph * 2) * go; b[3].rotation.set(neck + leap * .3, look * .5 + turn * .12, 0); b[4].rotation.set(-.14 * crouch + sniff * .35 + rear * .22 - jaw * .17 + leap * .1 - hurt * .3, look * .5, hurt * .2); b[5].rotation.x = jaw * .72 + Math.max(0, breath) * (sp > 3 ? 9 : 0);
  const tl = a.name === 'wolf' ? 0 : .22, wag = Math.sin(a.t * (crouch > .5 ? 5 : 1.7)); b[6].rotation.set(run * .7 + leap * .8 - (a.name === 'wolf' ? .1 : 0) + crouch * .25, wag * tl * .5 - turn * .2, 0); b[7].rotation.set(run * .25 - .1 * wag * tl, wag * tl, 0); b[8].rotation.set(0, wag * tl * 1.6, 0);
  if (rear < .05 && leap < .05) for (const [j, fore] of foot) plant(a, j, fore);
  a.body.position.y = (w.y || 0); a.body.rotation.x = (w.pitch || 0);
}
// want: { v, turn, swim 0..1, jaw 0..1, rise 0..1 (the head comes up out of the water), roll }
function crocPose(a, dt, w) {
  const { bone: b, s } = a, v = near(s, 'v', w.v || 0, 5, dt), swim = near(s, 'swim', w.swim || 0, 5, dt), jaw = near(s, 'jaw', w.jaw || 0, 13, dt), rise = near(s, 'rise', w.rise || 0, 10, dt), turn = near(s, 'turn', clamp(w.turn || 0, -1.6, 1.6), 4, dt), roll = near(s, 'roll', w.roll || 0, 8, dt); a.t += dt; a.phase += (Math.abs(v) * 2.1 + swim * 1.2) * dt;
  const wave = .05 + clamp(Math.abs(v) / 3, 0, 1) * (swim ? .2 : .1), still = Math.abs(v) < .05 && !swim ? .12 : 1;
  for (let i = 4; i < 8; i++) b[i].rotation.set(0, (Math.sin(a.phase - (i - 4) * .8) * wave * (1 + (i - 4) * .45) * still - turn * .16), 0);
  b[0].rotation.set(-rise * .1, 0, roll); b[1].rotation.set(-rise * .2, turn * .12 - Math.sin(a.phase + .6) * wave * .3 * still, 0); b[2].rotation.set(-rise * .32 - jaw * .22, turn * .22, 0); b[3].rotation.x = jaw * .62;
  for (let i = 0; i < 4; i++) { const j = 8 + i * 2, sgn = i % 2 ? -1 : 1, p = a.phase * 1.3 + (i === 0 || i === 3 ? 0 : Math.PI), walk = (1 - swim) * clamp(Math.abs(v) / .5, 0, 1); b[j].rotation.set(0, sgn * (-swim * 1.15 + walk * .5 * Math.sin(p)), sgn * (walk * .25 * Math.max(0, Math.cos(p)) - swim * .1)); b[j + 1].rotation.set(0, -sgn * swim * .3, 0); }
}
