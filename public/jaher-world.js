// The night forest of "Axes in the dark" (jaher.js): the old sal grove, the way through the trees and the thieves' camp.
// A scene of its own, so the village is not drawn while you are here and nothing here is drawn in the village.
//
// The look is an anime night: everything is lit in three flat steps (toon), with a cold moon from behind, a warm fire, a
// thin line of light round every edge, mist between the trunks and shafts of moonlight. All pictures except the bark are
// drawn here; nothing is downloaded that the village has not fetched already.
//
// Said on purpose: the grove is only old sal trees. What stands in a real Jaher Than, and what may be shown of it, is for
// Dulor and his elders to say. Until then nothing sacred is modelled here and no claim is made.
export const GROVE = { x: 0, z: 0, r: 17 }, CAMP = { x: 0, z: -66, r: 19 };
export const HERO = [[-9.2, -3.4], [-6.6, -9.6], [0.4, -12], [7.2, -9.2], [9.6, -2.6]]; // the five old trees
const POSTS = [[-12.5, -70.5], [-9.6, -75.6], [12.6, -72.8]];                            // where the people are tied
const BIG = [[-7.2, -61.5], [7.6, -60.4], [5.4, -73]];                                    // thick trunks left standing in the camp: a saw sticks in them

export function buildWorld({ THREE, mergeGeometries, Q, calm, bark, smoothEdges }) {
  const scene = new THREE.Scene(), V = (x, y, z) => new THREE.Vector3(x, y, z), C3 = c => new THREE.Color(c);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }, R = (a, b) => a + rnd() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  const state = { open: false, dawn: 0, t: 0 };

  /* ---------- where you can walk: metres to the nearest edge, positive inside ---------- */
  const bend = z => Math.sin((z + 15) / 33 * Math.PI) * 4.6;
  function room(x, z) {
    let d = Math.max(GROVE.r - Math.hypot(x, z), CAMP.r - Math.hypot(x - CAMP.x, z - CAMP.z));
    if (z > 12 && z < 34) d = Math.max(d, Math.min(3 - Math.abs(x), 33 - z));           // the way home
    if (state.open && z < -13 && z > -51) d = Math.max(d, 3.4 - Math.abs(x - bend(z))); // the trail, once it has been found
    return d; }
  const solids = []; // {x, z, r}
  function keep(p, r = 0.35) { // keep somebody on the open ground and out of what stands there
    for (const s of solids) { if (s.off) continue; const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), m = s.r + r; if (d < m) { const k = d > 1e-4 ? m / d : 0; p.x = s.x + (k ? dx * k : m); p.z = s.z + dz * k; } }
    for (let i = 0; i < 3; i++) { const d = room(p.x, p.z) - r; if (d >= 0) break; const e = 0.05, gx = room(p.x + e, p.z) - room(p.x - e, p.z), gz = room(p.x, p.z + e) - room(p.x, p.z - e), g = Math.hypot(gx, gz) || 1; p.x -= gx / g * d; p.z -= gz / g * d; }
    return p; }

  /* ---------- light: two moods, night and dawn, mixed by state.dawn ---------- */
  const MOOD = {
    fog: [C3(0x2c5f86), C3(0xf0b27c)], top: [C3(0x0b1550), C3(0x3f6fa8)], mid: [C3(0x1f4f96), C3(0xf3a869)], low: [C3(0x4f9ec0), C3(0xffdf9e)],
    moon: [C3(0xa9d4ff), C3(0xffc98a)], sky: [C3(0x6f9be0), C3(0xffd9b0)], soil: [C3(0x1a2440), C3(0x7a5636)], edge: [C3(0x8fd0ff), C3(0xffd08a)] };
  const mix = k => MOOD[k][0].clone().lerp(MOOD[k][1], state.dawn);
  scene.fog = new THREE.Fog(0, 10, 56);
  const moonDir = V(-0.42, 0.62, -0.66).normalize();
  const moon = new THREE.DirectionalLight(0xffffff, 2.1), hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1.25);
  const fire = new THREE.PointLight(0xff8a3c, 0, 26, 1.5), lamp = new THREE.PointLight(0xffb45e, 0, 22, 1.5), fill = new THREE.DirectionalLight(0xbcd4ff, 0); // fill: a little light from where you look, or everybody in front of the moon would be a black shape
  scene.add(moon, moon.target, hemi, fire, lamp, fill, fill.target);
  const edgeU = { edgeCol: { value: C3(0) }, edgeDir: { value: V(0, 0, 1) }, tm: { value: 0 } };

  /* ---------- the toon material ---------- */
  const steps = (...s) => { /* flat tones with a soft edge between them: [where, how bright before, after]; a hard edge breaks into dots on a round cheek */ const n = 64, d = new Uint8Array(n); for (let i = 0; i < n; i++) { const x = (i + 0.5) / n; let v = s[0][1]; for (const [at, , to, soft] of s) { const k = clamp((x - at) / soft + 0.5, 0, 1); v = lerp(v, to, k * k * (3 - 2 * k)); } d[i] = v; } const t = new THREE.DataTexture(d, n, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }, ramp = steps([0.5, 58, 140, 0.05], [0.64, 0, 200, 0.05], [0.76, 0, 255, 0.05]), rampP = steps([0.5, 112, 196, 0.12], [0.7, 0, 255, 0.2]); // people are never as dark as the trees: their faces must be read
  const grainTex = (() => { const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), lat = Array.from({ length: 3 }, () => Array.from({ length: 1024 }, rnd));
    const at = (o, w, x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, s = a => a * a * (3 - 2 * a), q = (i, j) => lat[o][((X + i) % w) + ((Y + j) % w) * w]; return lerp(lerp(q(0, 0), q(1, 0), s(u)), lerp(q(0, 1), q(1, 1), s(u)), s(v)); };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = 255 * (at(0, 8, x / 16, y / 16) * 0.55 + at(1, 16, x / 8, y / 8) * 0.3 + at(2, 32, x / 4, y / 4) * 0.15), i = (y * n + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  function ink(p = {}, o = {}) { // o: edge (light round the outline), sway (metres at the top), bark, ground
    const m = new THREE.MeshToonMaterial({ gradientMap: ramp, ...p });
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, edgeU); if (o.bark) sh.uniforms.barkTex = bark; if (o.ground || o.bark) sh.uniforms.grainTex = { value: grainTex };
      const inst = `vec3 at = vec3(0.);\n#ifdef USE_INSTANCING\n at = instanceMatrix[3].xyz;\n#endif\n`;
      sh.vertexShader = 'uniform float tm; varying vec3 vAt;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n ${inst} ${o.sway && !calm ? `float bow = ${o.sway.toFixed(3)} * ${o.hang ? '1.' : 'max(0., position.y)'}; transformed.x += sin(tm * 1.3 + at.x * .6 + at.z * .4) * bow; transformed.z += cos(tm * 1.05 + at.x * .5) * bow * .6;` : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n { vec4 w = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n w = instanceMatrix * w;\n#endif\n vAt = (modelMatrix * w).xyz; }`);
      let paint = ''; if (o.bark) paint += `{ float u = vMapUv.x, y = vAt.y; float b = texture2D(barkTex, vec2(u * 2., y * .22)).r; diffuseColor.rgb *= .66 + .68 * b; // the scanned bark, then brush strokes over it: long dark furrows and a few lit plates
        float l = texture2D(grainTex, vec2(u * 5. + .12, y * .045 + .3)).r, k = texture2D(grainTex, vec2(u * 9. + .2, y * .16)).r, q = l * .62 + k * .38, r = l * .5 + k * .5, qw = min(fwidth(q) * .8, .1), rw = min(fwidth(r) * .8, .1); /* a stroke ends over a dot and a half of the screen, never from one dot to the next: 2 Jan, the bark was specks (the scan used to push the strokes about, dot by dot) */
        diffuseColor.rgb *= 1. - .62 * smoothstep(.57 - qw, .61 + qw, q); diffuseColor.rgb *= 1. + .5 * (1. - smoothstep(.33 - rw, .36 + rw, r)); diffuseColor.rgb *= mix(.6, 1., smoothstep(0., 2.2, y)); }\n`;
      if (o.ground) paint += `{ float a = texture2D(grainTex, vAt.xz * .055).r, b = texture2D(grainTex, vAt.xz * .31 + .4).r; diffuseColor.rgb *= .62 + .5 * a + .28 * b; }\n`;
      const shaft = o.ground ? `{ float a = texture2D(grainTex, vAt.xz * .034 + vec2(tm * .0016, 0.)).r, b = texture2D(grainTex, vAt.xz * .12 - vec2(0., tm * .003)).r; outgoingLight += edgeCol * smoothstep(.56, .6, a * .62 + b * .38) * .15; }\n` : '';
      sh.fragmentShader = 'uniform vec3 edgeCol, edgeDir; uniform float tm; varying vec3 vAt;\n' + (o.bark ? 'uniform sampler2D barkTex;\n' : '') + (o.ground || o.bark ? 'uniform sampler2D grainTex;\n' : '') + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>\n ${paint}`)
        .replace('#include <opaque_fragment>', `${shaft} ${o.edge ? `{ float f = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.); outgoingLight += edgeCol * smoothstep(.62, .7, f) * smoothstep(-.1, .3, dot(normal, edgeDir)) * ${o.edge.toFixed(2)}; }` : ''}\n#include <opaque_fragment>`); };
    m.customProgramCacheKey = () => 'jaher' + JSON.stringify(o); return m; }
  // Leaves, grass and the trunks deep in the wood have one tone a side: their light is worked out at the corners and only the picture is read for each
  // pixel. The sums are three.js's own (toon ramp, sky light, two lamps), so they sit in the same light as everything else. o: up (grass: lit from above, whichever side you see), strokes, sway, hang
  const litU = { mC: { value: moon.color }, mI: { value: 1 }, mD: { value: moonDir }, sC: { value: hemi.color }, gC: { value: hemi.groundColor }, hI: { value: 1 }, fC: { value: fire.color }, fI: { value: 0 }, fP: { value: fire.position }, lC: { value: lamp.color }, lI: { value: 0 }, lP: { value: lamp.position }, eC: { value: fill.color }, eI: { value: 0 }, eD: { value: V(0, 1, 0) }, rampT: { value: ramp }, tm: edgeU.tm, edgeCol: edgeU.edgeCol, edgeW: { value: moonDir }, grainTex: { value: grainTex } };
  function cheap(p = {}, o = {}) { const m = new THREE.MeshBasicMaterial(p); m.onBeforeCompile = sh => { Object.assign(sh.uniforms, litU);
      sh.vertexShader = `uniform vec3 mC, mD, sC, gC, fC, fP, lC, lP, eC, eD, edgeCol, edgeW; uniform float mI, hI, fI, lI, eI, tm; uniform sampler2D rampT; varying vec3 vLit, vRim; varying float vUp;
        float toon(float d) { return texture2D(rampT, vec2(d * .5 + .5, 0.)).r; } float falls(float d, float cut) { float k = d / cut; k = clamp(1. - k * k * k * k, 0., 1.); return k * k / max(pow(d, 1.5), .01); }\n` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vec3 at = instanceMatrix[3].xyz; ${o.sway && !calm ? `float bow = ${o.sway.toFixed(3)} * ${o.hang ? '1.' : 'max(0., position.y)'}; transformed.x += sin(tm * 1.3 + at.x * .6 + at.z * .4) * bow; transformed.z += cos(tm * 1.05 + at.x * .5) * bow * .6;` : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n { mat3 im = mat3(instanceMatrix); vec3 w = (instanceMatrix * vec4(transformed, 1.)).xyz, n = normalize(im * (normal / vec3(dot(im[0], im[0]) + 1e-9, dot(im[1], im[1]) + 1e-9, dot(im[2], im[2]) + 1e-9))), e = normalize(cameraPosition - w); ${o.up ? 'n = vec3(-.3, .9, -.3);' : o.strokes ? '' : 'n *= dot(n, e) < 0. ? -1. : 1.;'}
          vec3 a = fP - w, b = lP - w; float da = length(a), db = length(b); vUp = w.y;
          vLit = .31831 * (toon(dot(n, mD)) * mC * mI + mix(gC, sC, n.y * .5 + .5) * hI + toon(dot(n, eD)) * eC * eI + toon(dot(n, a / da)) * fC * fI * falls(da, 26.) + toon(dot(n, b / db)) * lC * lI * falls(db, 22.));
          vRim = edgeCol * ${o.strokes ? 'smoothstep(.5, .9, 1. - clamp(dot(n, e), 0., 1.)) * smoothstep(-.1, .3, dot(n, edgeW)) * .7' : '0.'}; }`);
      sh.fragmentShader = `varying vec3 vLit, vRim; varying float vUp; ${o.strokes ? 'uniform sampler2D grainTex;' : ''}\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n ${o.strokes ? 'diffuseColor.rgb *= (1. - .5 * smoothstep(.5, .64, texture2D(grainTex, vec2(vMapUv.x * 4., vUp * .05)).r)) * mix(.6, 1., smoothstep(0., 2.2, vUp));' : ''} diffuseColor.rgb = diffuseColor.rgb * vLit + vRim;`);
      if (p.alphaToCoverage) sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `{ float f = max(fwidth(diffuseColor.a), 1e-3); diffuseColor.a = smoothstep(alphaTest - f * .75, alphaTest + f * .75, diffuseColor.a); if (diffuseColor.a < .06) discard; } /* the edge of a leaf lies in the middle of its soft line: three.js lets it begin there, half as wide */`); };
    m.customProgramCacheKey = () => 'jaher lit' + JSON.stringify(o); return m; }
  const tinted = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), k = C3(c); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
  const join = list => { for (const g of list) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k); const m = mergeGeometries(list, false); list.forEach(g => g.dispose()); return m; };
  const put = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)));

  /* ---------- pictures drawn here ---------- */
  function leafTex(n = 256) { // a clump of broad sal leaves in three flat tones, lit from the top left
    const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
    const leaf = (x, y, s, a, f) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * 0.72, -s * 0.25, 0, s); g.quadraticCurveTo(-s * 0.72, -s * 0.25, 0, -s); g.fillStyle = f; g.fill(); g.restore(); };
    const L = []; for (let i = 0; i < 250; i++) { const a = R(0, 6.283), r = Math.sqrt(rnd()) * n * 0.4; L.push([n / 2 + Math.cos(a) * r, n / 2 + Math.sin(a) * r * 0.82, R(0.045, 0.08) * n, R(-2.6, 2.6)]); }
    L.sort((a, b) => b[1] - a[1]); for (const [x, y, s, a] of L) { const h = (x * 0.35 + y) / n + R(-0.14, 0.14); leaf(x, y, s, a, h < 0.44 ? '#c9efcf' : h < 0.68 ? '#6fae8c' : '#2f5f5d'); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t; }
  const glow = (stops, n = 64) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); stops.forEach(([a, s]) => r.addColorStop(a, s)); g.fillStyle = r; g.fillRect(0, 0, n, n); const t = new THREE.CanvasTexture(c); return t; };
  const softTex = glow([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.55)'], [0.6, 'rgba(255,255,255,.14)'], [1, 'rgba(255,255,255,0)']]);

  /* ---------- sky ---------- */
  const skyU = { top: { value: C3(0) }, mid: { value: C3(0) }, low: { value: C3(0) }, dir: { value: V(-0.34, 0.3, -0.89).normalize() }, tm: edgeU.tm, dawn: { value: 0 }, grainTex: { value: grainTex }, far: { value: scene.fog.color } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 top, mid, low, dir, far; uniform float tm, dawn; uniform sampler2D grainTex; varying vec3 d;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      // the forest further off, in two sheets of mist: trunks close together under a ragged roof of leaves
      float wood(float a, float y, float k, float roof){ float u = a * k, r = h(vec2(floor(u), k)), t = smoothstep(.11 + .12 * r, .09 + .12 * r, abs(fract(u) - .5 + (r - .5) * .5)) * step(y, roof + .03); float n = texture2D(grainTex, vec2(a * k * .021, y * k * .034 + r * .02)).r * .6 + texture2D(grainTex, vec2(a * k * .075, y * k * .12)).r * .4; float e = (y - roof) / .085; return max(t, smoothstep(.5, .53, n + .1 - e * e * .22) * step(roof - .1, y)); }
      void main(){ vec3 n = normalize(d); float y = n.y; vec3 c = mix(low, mid, smoothstep(-.02, .24, y)); c = mix(c, top, smoothstep(.18, .75, y));
        float m = acos(clamp(dot(n, dir), -1., 1.)); // the moon: a big flat disc with its halo in rings, as a painted one
        vec2 g = n.xz / (y + .35) * 9.; vec2 q = floor(g * 5.); float s = h(q); vec2 f = fract(g * 5.) - .5; c += step(.965, s) * smoothstep(.16, .02, length(f)) * (.6 + .4 * sin(tm * 2. + s * 90.)) * smoothstep(.1, .35, y) * (1. - dawn) * .9;
        float ring = .22 * smoothstep(.62, .1, m) + .1 * step(m, .33) + .12 * step(m, .24); c += mix(vec3(.34, .6, .8), vec3(.9, .5, .2), dawn) * ring;
        float pit = texture2D(grainTex, n.xy * 3.1).r; vec3 disc = mix(vec3(.93, .98, 1.), vec3(.68, .83, .95), smoothstep(.52, .56, pit)); disc = mix(disc, vec3(1., .92, .7), dawn);
        c = mix(c, disc * 1.15, smoothstep(.150, .146, m));
        float cl = texture2D(grainTex, vec2(atan(n.x, -n.z) * .55 + tm * .0012, y * 2.1)).r * .65 + texture2D(grainTex, vec2(atan(n.x, -n.z) * 1.7, y * 6.)).r * .35; float band = smoothstep(.05, .2, y) * smoothstep(.6, .28, y);
        c = mix(c, mix(mid * 1.5 + .05, vec3(1., .72, .5), dawn), smoothstep(.56, .6, cl) * band * .6); c = mix(c, mix(low * 1.15, vec3(1., .88, .66), dawn), smoothstep(.63, .66, cl) * band * .55);
        float a = atan(n.x, -n.z); c = mix(c, mix(far, low, .42), wood(a, y, 17., .26) * .8); c = mix(c, mix(far, low, .12), wood(a + 2., y, 11., .17) * .92); c = mix(far, c, smoothstep(-.01, .1, y));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); sky.frustumCulled = false; sky.renderOrder = 5; scene.add(sky);

  /* ---------- ground ---------- */
  { const g = new THREE.PlaneGeometry(180, 260, 80, 116); g.rotateX(-Math.PI / 2); g.translate(0, 0, -28); const P = g.attributes.position, a = new Float32Array(P.count * 3), k = C3(0), leafy = C3(0x4b6a4c), worn = C3(0xa08a62), deep = C3(0x24403e), mud = C3(0x7d6248);
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), trail = Math.abs(x - (z > 10 ? 0 : z < -13 && z > -51 ? bend(z) : 99)), o = state.open; state.open = true; const d = room(x, z); state.open = o;
      k.copy(deep).lerp(leafy, clamp((d + 5) / 6, 0, 1)); k.lerp(worn, clamp(1.15 - trail / 2.2, 0, 1) * 0.85); k.lerp(worn, clamp((8.5 - Math.hypot(x, z)) / 7, 0, 0.55)); k.lerp(mud, clamp((15 - Math.hypot(x, z - CAMP.z)) / 7, 0, 0.9)); k.toArray(a, i * 3); if (d < -1) P.setY(i, Math.min(0.5, (-d - 1) * 0.08)); }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, ink({ vertexColors: true }, { ground: 1 })); m.renderOrder = 4; m.name = 'forest floor'; scene.add(m); }

  /* ---------- the forest that closes the place in ---------- */
  const M4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), leaves = leafTex(), leafMat = cheap({ map: leaves, alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: false, alphaToCoverage: smoothEdges }, { sway: 0.05, hang: 1 }), barkMat = ink({ map: softTex }, { bark: 1, edge: 0.75 });
  barkMat.map = null; barkMat.defines = { USE_UV: '' }; // the shader wants vMapUv: given below
  const trunkG = (sides, rows, flare) => { const g = new THREE.CylinderGeometry(0.66, 1, 1, sides, rows, true); g.translate(0, 0.5, 0); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y0 = P.getY(i), y = Math.pow(y0, 2.6), a = Math.atan2(P.getZ(i), P.getX(i)), k = (1 - 0.34 * y) / (1 - 0.34 * y0) * (1 + flare * Math.exp(-y * 24) * (0.5 + 0.5 * Math.pow(Math.abs(Math.sin(a * 2.5 + 0.4)), 0.7)) + 0.035 * Math.sin(a * 3 + y * 9)); P.setXYZ(i, P.getX(i) * k, y, P.getZ(i) * k); } g.computeVertexNormals(); return g; };
  const white = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; })(); barkMat.map = white; barkMat.defines = undefined;
  const trees = [], bushes = [], stage = state.open; state.open = true;
  for (let z = 44; z > -100; z -= 2.1) for (let x = -44; x < 44; x += 2.1) { const X = x + R(-0.9, 0.9), Z = z + R(-0.9, 0.9), d = room(X, Z); if (d > -0.95 || d < -17) continue; if (rnd() > (d > -3.5 ? 0.62 : 0.52 + d * 0.014)) continue; trees.push([X, Z, d]); }
  for (let z = 40; z > -92; z -= 1.15) for (let x = -24; x < 24; x += 1.15) { const X = x + R(-0.5, 0.5), Z = z + R(-0.5, 0.5), d = room(X, Z); if (d > -0.3 || d < -2.6 || rnd() > 0.8) continue; bushes.push([X, Z]); }
  state.open = stage; const limit = (l, n) => { while (l.length > n) l.splice((rnd() * l.length) | 0, 1); };
  limit(trees, [230, 330, 480][Q]); trees.sort((a, b) => b[2] - a[2]); bushes.sort((a, b) => room(...b) - room(...a)); /* nearest to where you walk first: what they hide is then never painted */ limit(bushes, [230, 360, 460][Q]);
  const LATE = { 'old sal trees': 1, 'camp trees': 1, 'sal trunks': 2, 'deep trunks': 3, thicket: 1, 'sal crowns': 3, 'old crowns': 3, 'camp crowns': 3 }, inst = (g, m, n, name) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.name = name; o.renderOrder = LATE[name] || 0; /* people first, then what stands near, then the wall of trees, the ground and the sky: as little as possible is painted twice */ scene.add(o); return o; };
  const col = C3(0), NEAR = trees.filter(t => t[2] > -4.5).length, trunks = inst(trunkG([7, 9, 11][Q], 4, 0.55), barkMat, NEAR, 'sal trunks'), deep = inst(trunkG([5, 6, 8][Q], 3, 0.5), cheap({ map: white }, { strokes: 1 }), trees.length - NEAR, 'deep trunks'), /* deep in the wood the mist has the bark: one reading of the grain instead of four of everything */ CARDS = [3, 4, 5][Q], crowns = inst(new THREE.PlaneGeometry(1, 1), leafMat, trees.length * CARDS, 'sal crowns');
  trees.forEach(([x, z, d], i) => { const h = R(13, 20), r = R(0.16, 0.4) * (d < -6 ? 1.15 : 1); M4.compose(V(x, -0.1, z), qt.setFromEuler(eu.set(R(-0.035, 0.035), R(0, 6), R(-0.035, 0.035))), V(r, h, r)); const [o, j] = i < NEAR ? [trunks, i] : [deep, i - NEAR]; o.setMatrixAt(j, M4); o.setColorAt(j, col.setHSL(R(0.05, 0.1), R(0.16, 0.3), R(0.3, 0.46)));
    for (let k = 0; k < CARDS; k++) { const s = R(4, 6.6); M4.compose(V(x + R(-1.5, 1.5), h * R(0.58, 1), z + R(-1.5, 1.5)), qt.setFromEuler(eu.set(R(-0.5, 0.5), R(0, 6.28), R(-0.4, 0.4))), V(s, s * 0.8, s)); crowns.setMatrixAt(i * CARDS + k, M4); crowns.setColorAt(i * CARDS + k, col.setHSL(R(0.36, 0.44), R(0.3, 0.5), R(0.34, 0.58))); } });
  const bushG = mergeGeometries([0, 1].map(i => { const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.38, 0); return put(g, 0, 0, 0, 0, i * 1.57, 0); }), false);
  const bush = inst(bushG, leafMat, bushes.length + 16, 'thicket'); bushes.forEach(([x, z], i) => { const s = R(1.3, 2.5); M4.compose(V(x, 0, z), qt.setFromEuler(eu.set(0, R(0, 6.28), 0)), V(s, s * R(0.75, 1.15), s)); bush.setMatrixAt(i, M4); bush.setColorAt(i, col.setHSL(R(0.3, 0.42), R(0.28, 0.48), R(0.3, 0.52))); });
  // the thicket across the trail: it is trampled down when the trail is found
  const shutAt = []; for (let i = 0; i < 16; i++) { shutAt.push([bend(-16) + (i % 8 - 3.5) * 0.95 + R(-0.2, 0.2), -15.4 - (i >> 3) * 1.5 + R(-0.3, 0.3), R(1.9, 2.6), R(0, 6.28)]); bush.setColorAt(bushes.length + i, col.setHSL(R(0.3, 0.4), 0.4, R(0.34, 0.5))); }
  function openTrail(on) { state.open = on; shutAt.forEach(([x, z, s, a], i) => { M4.compose(V(x, 0, z), qt.setFromEuler(eu.set(0, a, 0)), on ? V(0, 0, 0) : V(s, s, s)); bush.setMatrixAt(bushes.length + i, M4); }); bush.instanceMatrix.needsUpdate = true; } openTrail(false);
  let ferns; { // ferns and grass on the open ground, thin in the middle where people fight
    const blade = [], SEG = [2, 4, 5][Q]; for (let i = 0; i < 7; i++) { // long thin blades that bend over, dark at the foot and pale at the tip
      const g = new THREE.BufferGeometry(), a = i / 7 * 6.283 + (i % 2) * 0.35, h = 0.27 + (i * 5 % 7) * 0.028, o = 0.1 + (i * 3 % 7) * 0.028, w = 0.02, c = Math.cos(a), s = Math.sin(a), P = [], K = [], row = t => { const k = w * (1 - t * t) * (0.7 + t * 1.1), x = c * o * t * t, z = s * o * t * t, y = h * (1.25 * t - 0.25 * t * t * t); return [[x - s * k, y, z + c * k], [x + s * k, y, z - c * k], 0.3 + 0.85 * t]; };
      const I = []; for (let j = 0; j < SEG; j++) { const [l, r, k] = row(j / SEG), n = j * 2; P.push(...l, ...r); K.push(k, k, k, k, k, k); if (j < SEG - 1) I.push(n, n + 1, n + 3, n, n + 3, n + 2); else I.push(n, n + 1, n + 2); } const [l, , k] = row(1); P.push(...l); K.push(k, k, k);
      g.setIndex(I); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: P.length / 3 }, () => [-0.3, 0.9, -0.3]).flat(), 3)); blade.push(g); }
    const N = [520, 1500, 2800][Q], f = inst(mergeGeometries(blade, false), cheap({ side: THREE.DoubleSide, vertexColors: true }, { sway: 0.16, up: 1 }), N, 'ferns'); ferns = f; let n = 0; state.open = true;
    for (let t = 0; n < N && t < N * 20; t++) { const x = R(-20, 20), z = R(-86, 32), d = room(x, z); if (d < -0.4) continue; const core = Math.min(Math.hypot(x, z) / 11, Math.hypot(x, z - CAMP.z) / 15); if (core < 1 && rnd() > core * core * 0.5) continue; if (d > 1.6 && z < -18 && z > -48) continue; const s = R(0.8, 1.9); M4.compose(V(x, 0, z), qt.setFromEuler(eu.set(0, R(0, 6.28), 0)), V(s, s * R(0.8, 1.3), s)); f.setMatrixAt(n, M4); f.setColorAt(n++, col.setHSL(R(0.27, 0.42), R(0.3, 0.55), R(0.36, 0.6))); } f.count = n; state.open = false; }

  /* ---------- the five old trees: each can be cut through and come down ---------- */
  const heroG = trunkG([20, 26, 34][Q], 9, 0.95), HN = HERO.length, tops = inst(heroG, barkMat, HN, 'old sal trees'), stumps = inst((() => { const g = trunkG([16, 20, 26][Q], 2, 0.06); return g; })(), barkMat, HN, 'stumps');
  const crownG = (() => { const l = []; for (let i = 0; i < [11, 16, 22][Q]; i++) { const g = new THREE.PlaneGeometry(1, 1), s = R(4.6, 7.4), a = R(0, 6.28), r = R(0.4, 3.6); g.scale(s, s * 0.82, 1); l.push(put(g, Math.cos(a) * r, R(9.5, 17.5), Math.sin(a) * r, R(-0.5, 0.5), R(0, 6.28), R(-0.4, 0.4))); } return mergeGeometries(l, false); })();
  const heads = inst(crownG, leafMat, HN, 'old crowns'), cuts = inst(new THREE.CylinderGeometry(0.985, 0.985, 1, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffc27a }), HN, 'axe cuts');
  const hero = HERO.map(([x, z], i) => { const s = { x, z, r: 0.95, i, hp: 100, fall: 0, v: 0, shake: 0, dir: Math.atan2(x, z) + (i % 2 ? 0.5 : -0.5), R: 0.66 + (i % 3) * 0.07, H: 19 + i % 3 }; solids.push(s); tops.setColorAt(i, col.setHSL(0.07, 0.26, 0.5)); stumps.setColorAt(i, col.setHSL(0.07, 0.26, 0.46)); heads.setColorAt(i, col.setHSL(0.37 + i * 0.008, 0.42, 0.52)); return s; });
  function layHero(s) { const i = s.i, ax = V(Math.cos(s.dir), 0, -Math.sin(s.dir)), sh = s.shake > 0 ? Math.sin(state.t * 46) * s.shake * 0.012 : 0; qt.setFromAxisAngle(ax, s.fall + sh); const at = V(s.x, s.fall > 0.01 ? 0.75 : 0, s.z);
    M4.compose(at, qt, V(s.R, s.H, s.R)); tops.setMatrixAt(i, M4); M4.compose(at, qt, V(1, s.fall > 1.4 ? 0.55 : 1, 1)); heads.setMatrixAt(i, M4); qt.identity();
    M4.compose(V(s.x, 0, s.z), qt, s.fall > 0.01 ? V(s.R * 1.5, 0.78, s.R * 1.5) : V(0, 0, 0)); stumps.setMatrixAt(i, M4); const c = clamp(1 - s.hp / 100, 0, 1); M4.compose(V(s.x, 0.86, s.z), qt, c > 0.02 && s.fall < 0.01 ? V(s.R * 1.12, 0.05 + c * 0.26, s.R * 1.12) : V(0, 0, 0)); cuts.setMatrixAt(i, M4);
    for (const m of [tops, heads, stumps, cuts]) m.instanceMatrix.needsUpdate = true; } hero.forEach(layHero);
  const caps = new THREE.Mesh(new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8b27a })); caps.visible = false; // the top of the last stump, where the sapling goes at the end
  function resetTrees() { for (const s of hero) { s.hp = 100; s.fall = 0; s.v = 0; s.shake = 0; s.off = false; s.r = 0.95; layHero(s); } }

  /* ---------- the thieves' camp ---------- */
  const posts = POSTS.map(([x, z]) => ({ x, z, r: 0.28 })), big = BIG.map(([x, z], i) => ({ x, z, r: 0.85, big: 1, i }));
  { const L = [], box = (w, h, d, c, x, y, z, ry = 0, rx = 0, rz = 0) => L.push(tinted(put(new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz), c)), cyl = (r1, r2, h, c, x, y, z, rx = 0, ry = 0, rz = 0, n = 9) => L.push(tinted(put(new THREE.CylinderGeometry(r1, r2, h, n), x, y, z, rx, ry, rz), c));
    const log = (x, y, z, len, r, ry) => { const g = new THREE.CylinderGeometry(r, r, len, [12, 18, 22][Q]), a = new Float32Array(g.attributes.position.count * 3), N = g.attributes.normal, body = C3(0x6d4b34), cut = C3(0xe9b782); for (let i = 0; i < N.count; i++) (Math.abs(N.getY(i)) > 0.9 ? cut : body).toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); L.push(put(g.index ? g.toNonIndexed() : g, x, y, z, 0, ry, Math.PI / 2)); };
    const Z = CAMP.z; // cut sal, stacked for the lorry
    for (const [x, z, ry, n] of [[-3.2, Z - 12.5, 0.1, 4], [13.2, Z + 3.5, 1.35, 3]]) { for (let row = 0; row < n; row++) for (let i = 0; i < n - row; i++) { const o = (i - (n - row - 1) / 2) * 0.74; log(x + Math.sin(ry) * o, 0.36 + row * 0.63, z + Math.cos(ry) * o, 4.4 - row * 0.2, 0.36, ry); } for (const k of [-1.3, 0, 1.3]) solids.push({ x: x + Math.cos(ry) * k, z: z - Math.sin(ry) * k, r: 1.25 }); }
    // plastic tarpaulin shelters
    for (const [x, z, ry, c] of [[-13.4, Z + 3.2, 1.1, 0x2f7fd0], [-5.2, Z + 14.6, 2.6, 0xe0702c], [10.6, Z + 11.8, -2.2, 0x2f7fd0]]) { const g = new THREE.BufferGeometry(), w = 1.7, h = 1.9, l = 2.1; g.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, -l, 0, h, -l, 0, h, l, -w, 0, -l, 0, h, l, -w, 0, l, w, 0, l, 0, h, l, 0, h, -l, w, 0, l, 0, h, -l, w, 0, -l, w, 0, -l, 0, h, -l, -w, 0, -l], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(30), 2)); g.computeVertexNormals(); L.push(tinted(put(g, x, 0, z, 0, ry, 0), c)); cyl(0.05, 0.06, 2.1, 0x8a6a42, x + Math.sin(ry) * 2.1, 1.05, z + Math.cos(ry) * 2.1); solids.push({ x, z, r: 1.75 }); }
    // the lorry, its nose to the clearing
    { const x = 1.2, z = Z - 17.6, B = 0xd8a12a, K = 0x1d2230; box(2.3, 1.5, 1.7, B, x, 1.75, z + 1.9); box(2.1, 0.6, 0.06, 0x9fd4ee, x, 2.15, z + 2.77); box(2.36, 0.34, 0.4, 0x8e2f22, x, 0.9, z + 2.72); box(2.4, 0.22, 6, K, x, 0.95, z - 0.6); for (const s of [-1, 1]) { box(0.08, 0.9, 4, 0x8e2f22, x + s * 1.16, 1.5, z - 1.6); for (const q of [1.9, -1.2, -2.6]) cyl(0.52, 0.52, 0.34, 0x14161f, x + s * 1.05, 0.52, z + q, 0, 0, Math.PI / 2, 12); } for (let i = 0; i < 5; i++) log(x + (i % 3 - 1) * 0.68, 1.4 + (i / 3 | 0) * 0.6, z - 1.6, 4.2, 0.33, Math.PI / 2); for (const s of [-0.9, 0, 0.9]) solids.push({ x: x + s, z: z + 1.6, r: 1.3 }); }
    for (const [x, z, c] of [[-13.3, Z - 9.3, 0xc23a2a], [-12.7, Z - 8.5, 0x2c6f8e], [6.2, Z - 13.4, 0xc23a2a], [13.4, Z - 2.4, 0x2c6f8e]]) { cyl(0.36, 0.36, 1, c, x, 0.5, z, 0, 0, 0, 12); cyl(0.3, 0.3, 0.02, 0x14161f, x, 1.01, z, 0, 0, 0, 12); solids.push({ x, z, r: 0.42 }); }
    for (const [x, z, r] of [[8.8, Z - 12.2, 0.3], [9.6, Z - 11.5, 0.9], [-11.8, Z - 1.2, 0.5]]) { box(0.8, 0.6, 0.6, 0xa87c46, x, 0.3, z, r); solids.push({ x, z, r: 0.55 }); }
    for (const p of posts) { cyl(0.1, 0.13, 2.1, 0x7d5a38, p.x, 1.05, p.z); solids.push(p); }
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; cyl(0.17, 0.2, 0.22, 0x77706a, Math.cos(a) * 0.85, 0.1, Z + Math.sin(a) * 0.85, 0, 0, 0, 6); } for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; cyl(0.06, 0.09, 1.1, 0x3d2619, Math.cos(a) * 0.24, 0.35, Z + Math.sin(a) * 0.24, Math.sin(a) * 0.75, 0, -Math.cos(a) * 0.75, 6); } solids.push({ x: 0, z: Z, r: 0.95, fire: 1 });
    for (const [x, z, ry] of [[-2.4, Z + 1.2, 1.2], [2.3, Z + 1.5, -1]]) log(x, 0.22, z, 1.9, 0.22, ry);
    const m = new THREE.Mesh(join(L), ink({ vertexColors: true }, { edge: 0.22 })); m.name = 'camp'; scene.add(m);
    const bt = inst(heroG, barkMat, 3, 'camp trees'); big.forEach((s, i) => { solids.push(s); M4.compose(V(s.x, 0, s.z), qt.setFromEuler(eu.set(0, i * 2, 0)), V(0.78, 20, 0.78)); bt.setMatrixAt(i, M4); bt.setColorAt(i, col.setHSL(0.07, 0.26, 0.5)); });
    const bc = inst(crownG, leafMat, 3, 'camp crowns'); big.forEach((s, i) => { M4.compose(V(s.x, 1, s.z), qt.setFromEuler(eu.set(0, i * 2, 0)), V(1, 1, 1)); bc.setMatrixAt(i, M4); bc.setColorAt(i, col.setHSL(0.38, 0.4, 0.5)); }); }

  /* ---------- light you can see: shafts of moon, mist, fireflies, the fire, the lorry's lamps ---------- */
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false };
  const shaftMat = new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: { c: edgeU.edgeCol, tm: edgeU.tm }, vertexShader: 'varying vec2 u; varying float k; void main(){ u = uv; vec4 w = instanceMatrix * vec4(position, 1.); k = instanceMatrix[3].x; vec4 v = modelViewMatrix * w; gl_Position = projectionMatrix * v; }',
    fragmentShader: 'uniform vec3 c; uniform float tm; varying vec2 u; varying float k; void main(){ float a = smoothstep(0., .28, u.x) * smoothstep(1., .72, u.x) * smoothstep(0., .12, u.y) * (1. - u.y * .55); float s = .55 + .45 * sin(u.x * 17. + k * 3. + tm * .25); gl_FragColor = vec4(c * a * s * .2, 1.); }' });
  const NS = [7, 10, 14][Q], shafts = inst(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), shaftMat, NS, 'moon shafts'); shafts.renderOrder = 7;
  const shaftAt = Array.from({ length: NS }, (_, i) => i < NS * 0.6 ? [R(-13, 13), R(-14, 4)] : [R(-12, 12), CAMP.z + R(-12, 10)]);
  const mistMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { c: { value: scene.fog.color }, t: { value: softTex }, tm: edgeU.tm }, vertexShader: 'uniform float tm; varying vec2 u; varying float far; void main(){ u = uv; vec4 v = viewMatrix * vec4(instanceMatrix[3].xyz + vec3(sin(tm * .09 + instanceMatrix[3].z) * 2.5, 0., 0.), 1.); v.xy += (uv - .5) * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz)); far = smoothstep(4., 13., -v.z); gl_Position = projectionMatrix * v; }',
    fragmentShader: 'uniform vec3 c; uniform sampler2D t; varying vec2 u; varying float far; void main(){ gl_FragColor = vec4(c * 1.15, texture2D(t, u).a * .42 * far);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' });
  const mist = inst(new THREE.PlaneGeometry(1, 1), mistMat, [12, 18, 26][Q], 'mist'); mist.renderOrder = 6; for (let i = 0; i < mist.count; i++) { const camp = i % 5 > 2, a = R(0, 6.28), r = R(11, 19); M4.compose(V(Math.cos(a) * r, R(0.4, 1.3), (camp ? CAMP.z : 0) + Math.sin(a) * r), qt.identity(), V(R(11, 17), R(2, 3.6), 1)); mist.setMatrixAt(i, M4); }
  const NF = calm ? 0 : [36, 60, 90][Q]; if (NF) { const g = new THREE.BufferGeometry(), p = new Float32Array(NF * 3); for (let i = 0; i < NF; i++) { const c = i % 3 === 2; p.set([R(-16, 16), R(0.5, 3.4), (c ? CAMP.z : 0) + R(-16, 16)], i * 3); } g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const f = new THREE.Points(g, new THREE.ShaderMaterial({ ...add, uniforms: { tm: edgeU.tm, dawn: skyU.dawn }, vertexShader: 'uniform float tm; varying float a; void main(){ vec3 p = position; float s = p.x * 7. + p.z * 3.; p += vec3(sin(tm * .5 + s), .35 * sin(tm * .8 + s * 2.), cos(tm * .4 + s * 1.3)) * .8; a = pow(.5 + .5 * sin(tm * 1.7 + s * 5.), 3.); vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(90. / -v.z, 2., 16.); }',
      fragmentShader: 'uniform float dawn; varying float a; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(.75, 1., .35) * (smoothstep(.5, .05, d) * .6 + smoothstep(.2, .1, d)) * a * (1. - dawn), 1.); }' })); f.frustumCulled = false; f.name = 'fireflies'; f.renderOrder = 8; scene.add(f); }
  const flameMat = new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: { tm: edgeU.tm, grainTex: { value: grainTex } }, vertexShader: 'varying vec2 u; void main(){ u = uv; vec4 v = viewMatrix * vec4(modelMatrix[3].xyz, 1.); v.xy += vec2((uv.x - .5) * 1.5, uv.y * 2.1); gl_Position = projectionMatrix * v; }',
    fragmentShader: 'uniform float tm; uniform sampler2D grainTex; varying vec2 u; void main(){ float n = texture2D(grainTex, vec2(u.x * .5, u.y * .42 - tm * .55)).r; float w = (1. - u.y) * .5; float f = smoothstep(w, w * .2, abs(u.x - .5 + (n - .5) * .34 * u.y)) * smoothstep(1., .25, u.y + (n - .5) * .9); vec3 c = mix(vec3(1., .3, .06), vec3(1., .8, .3), step(.42, f)); c = mix(c, vec3(1., .97, .8), step(.78, f)); gl_FragColor = vec4(c * step(.16, f) * 1.1, 1.); }' });
  const flame = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flameMat); flame.position.set(0, 0.18, CAMP.z); flame.frustumCulled = false; flame.renderOrder = 7; scene.add(flame); fire.position.set(0, 1.5, CAMP.z);
  const beams = new THREE.Mesh(mergeGeometries([-0.8, 0.8].map(s => { const g = new THREE.ConeGeometry(3, 15, 14, 1, true); g.translate(0, -7.5, 0); return put(g, 1.2 + s, 1.25, CAMP.z - 14.7, -Math.PI / 2 - 0.05, 0, s * 0.1); }), false), new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec2 u; varying vec3 n, v; void main(){ u = uv; n = normalMatrix * normal; vec4 q = modelViewMatrix * vec4(position, 1.); v = q.xyz; gl_Position = projectionMatrix * q; }', fragmentShader: 'uniform float k; varying vec2 u; varying vec3 n, v; void main(){ float e = abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(vec3(1., .86, .55) * pow(u.y, 2.2) * .4 * k * smoothstep(0., .55, e) * smoothstep(1.5, 7., -v.z), 1.); }' })); beams.visible = false; beams.frustumCulled = false; beams.renderOrder = 7; beams.name = 'lorry lamps'; scene.add(beams);
  const bulbs = new THREE.Mesh(mergeGeometries([-0.8, 0.8].map(s => new THREE.CircleGeometry(0.2, 28).translate(1.2 + s, 1.25, CAMP.z - 14.66)), false), new THREE.MeshBasicMaterial({ color: 0xfff0c0, fog: false })); scene.add(bulbs);

  /* ---------- every frame ---------- */
  const U = V(0, 1, 0), d3 = V(0, 0, 0); let lastDawn = -1;
  function update(dt, cam, at) { state.t += dt; edgeU.tm.value = state.t;
    if (lastDawn !== state.dawn) { lastDawn = state.dawn; scene.fog.color.copy(mix('fog')); scene.fog.far = lerp(56, 92, state.dawn); skyU.top.value.copy(mix('top')); skyU.mid.value.copy(mix('mid')); skyU.low.value.copy(mix('low')); skyU.dawn.value = state.dawn; moon.color.copy(mix('moon')); hemi.color.copy(mix('sky')); hemi.groundColor.copy(mix('soil')); edgeU.edgeCol.value.copy(mix('edge')); moon.intensity = lerp(2.3, 3.2, state.dawn); hemi.intensity = lerp(1.5, 2, state.dawn); }
    sky.position.copy(cam.position); edgeU.edgeDir.value.copy(moonDir).transformDirection(cam.matrixWorldInverse); moon.position.copy(at).addScaledVector(moonDir, 40); moon.target.position.copy(at); fill.position.copy(cam.position).y += 2; fill.target.position.copy(at); fill.intensity = lerp(0.75, 0.5, state.dawn);
    litU.mI.value = moon.intensity; litU.hI.value = hemi.intensity; litU.eI.value = fill.intensity; litU.eD.value.copy(fill.position).sub(at).normalize(); litU.lI.value = lamp.intensity;
    const camp = at.z < -34, fl = 0.85 + 0.15 * Math.sin(state.t * 11) * Math.sin(state.t * 7.3); fire.intensity = litU.fI.value = camp ? 46 * fl * (1 - state.dawn) : 0; flame.visible = camp;
    beams.visible = bulbs.visible = camp; beams.material.uniforms.k.value = state.lamps ? 1 - state.dawn : 0; bulbs.visible = camp && !!state.lamps;
    shaftAt.forEach(([x, z], i) => { d3.set(cam.position.x - x, 0, cam.position.z - z); const near = d3.length(), w = near < 3 ? 0 : 2.2 + (i % 3) * 0.9; M4.makeRotationAxis(U, Math.atan2(d3.x, d3.z)); M4.multiply(new THREE.Matrix4().makeRotationZ(0.2)); M4.scale(V(w, 15, 1)); M4.setPosition(x, -0.3, z); shafts.setMatrixAt(i, M4); }); shafts.instanceMatrix.needsUpdate = true;
    for (const s of hero) { if (s.shake > 0 || s.v) { s.shake = Math.max(0, s.shake - dt * 5); if (s.v) { s.v += dt * (0.25 + Math.sin(s.fall) * 1.9); s.fall += s.v * dt; if (s.fall > 1.5) { s.fall = 1.5; s.v = 0; s.r = 0.7; s.landed?.(s); } } layHero(s); } } }
  const all = [[ferns, 0.6, 0.35], [deep, 0.7, 0.45], [crowns, 0.82, 0.64], [mist, 1, 0.5], [shafts, 1, 0.6]].map(([o, ...k]) => [o, o.count, [1, ...k]]);
  function thin(k) { for (const [o, n, l] of all) o.count = Math.round(n * l[k] / (o === crowns ? CARDS : 1)) * (o === crowns ? CARDS : 1); } // less forest for a phone that cannot keep up: the trees furthest in go first
  function fell(s, landed) { if (s.v || s.fall) return; s.hp = 0; s.v = 0.12; s.fall = 0.02; s.landed = landed; }
  return { THREE, scene, state, thin, room, keep, solids, hero, posts, big, ink, tinted, join, put, ramp, rampP, softTex, edgeU, moonDir, lamp, fire, update, fell, resetTrees, openTrail, bend, leaves, grainTex, sky, caps };
}
