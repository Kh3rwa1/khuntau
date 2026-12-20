// Village projects are built from evidence of things the player did. A task
// counts once, in any order. Daily payouts and supplies stay independent.
import { daily } from './farm.js';

export const WATER = 1, GRAIN = 2, SCALE = 4;
export function pastJobs(raw) {
  const flags = v => Number.isInteger(v) && v >= 0 && v <= 7 ? v : 0;
  return flags(raw?.ever) | flags(raw?.n);
}

export function projects(meta, f) {
  const jobs = pastJobs(meta.errands);
  // Older saves have no lifetime ledger. A returned favour (or one awaiting
  // thanks) is also proof that the corresponding errand was done.
  function helped(name, count) {
    const b = meta.bonds?.[name];
    return Number.isInteger(b?.hearts) && b.hearts > 0 && [0, 1, 2].includes(b.done)
      && b.done + Number(b.ready === true) >= count;
  }
  const finished = name => helped(name, 2) && meta.bonds[name].done === 2;
  const places = [
    {
      id: 'gogo', title: 'Gogo’s garden', visit: 'gogo',
      stages: ['Clay pots by the door', 'Marigolds in bloom', 'A flowering doorway'],
      tasks: [
        [f.picked, 'Harvest a crop or gather a sheaf', 'farm'],
        [f.plots.length > 1, 'Unlock a second plot', 'bini'],
        [finished('gogo'), 'Finish both favours for Gogo', 'favour']
      ]
    },
    {
      id: 'mala', title: 'Rest stops for the dogs', visit: 'dogs',
      stages: ['Water bowls for both dogs', 'Woven sleeping mats', 'Shady roofs and a wagging welcome'],
      tasks: [
        [jobs & WATER || helped('mala', 1), 'Give a dog water', 'water'],
        [jobs & GRAIN || helped('bini', 1), 'Scatter grain for the chickens', 'grain'],
        [finished('mala'), 'Finish both favours for Mala', 'favour']
      ]
    },
    {
      id: 'bini', title: 'Bini’s stall', visit: 'bini',
      stages: ['A new woven counter cloth', 'Baskets of fresh produce', 'A new canopy and a daily maize seed'],
      tasks: [
        [f.sold, 'Sell a crop at the market', 'bini'],
        [jobs & SCALE || helped('bini', 2), 'Pack three orders at the pork stall', 'scale'],
        [finished('bini'), 'Finish both favours for Bini', 'favour']
      ]
    }
  ];
  for (const p of places) p.level = p.tasks.filter(([done]) => done).length;
  return places;
}

// Store the gift and the seed together. No dialog or saved UI state can
// grant a seed unless the stall is still complete when the player taps.
export function takeSeed(meta, farm, now = Date.now()) {
  const f = farm.state(), gift = daily(f.gift, now);
  if (gift.n || f.seeds[1] >= 1e9 || projects(meta, f).find(p => p.id === 'bini').level !== 3) return false;
  const prev = f.gift;
  f.gift = { d: gift.d, n: 1 };
  f.seeds[1]++;
  if (farm.credit(0)) return true;
  f.seeds[1]--;
  f.gift = prev;
  return false;
}

// All pieces use the village's own flat-shaded material. Each site costs one
// draw nearby. Rebuild only the site that changed, never the walking grid.
function build(C, kind, level) {
  const { THREE: T, kit } = C, pieces = [];
  const gold = 0xffb42e, ivory = 0xffedab, rust = 0xc93f24, teal = 0x157469, dark = 0x53291d, bamboo = 0xd1984e;
  function put(g, colour, x, y, z, rz = 0, ry = 0) {
    g.rotateZ(rz).rotateY(ry).translate(x, y, z);
    pieces.push(kit.vc(g, colour));
  }
  const box = (x, y, z, w, h, d, col, rot) => put(new T.BoxGeometry(w, h, d), col, x, y, z, rot);
  const round = (x, y, z, top, bottom, h, col) => put(new T.CylinderGeometry(top, bottom, h, 10), col, x, y, z);
  const orb = (x, y, z, r, col) => put(new T.SphereGeometry(r, 6, 4), col, x, y, z);
  const leaf = (x, y, z, rot) => put(new T.SphereGeometry(1, 5, 3).scale(.055, .17, .07), 0x639137, x, y, z, rot);
  function swag(x, y, z, width, drop) {
    for (let i = 0; i <= 14; i++) {
      const u = i / 14, px = x + (u - .5) * width, py = y - drop * Math.sin(Math.PI * u);
      orb(px, py, z, width / 24, [rust, gold, ivory, gold][i % 4]);
      if (i % 4 === 1) leaf(px, py - .1, z - .05, .4);
    }
  }
  if (kind === 'garden') {
    for (const side of [-1, 1]) {
      const x = side * .93;
      round(x, .38, .24, .24, .16, .32, 0xbc542d);
      round(x, .53, .24, .26, .26, .07, 0x934021);
      round(x, .4, .24, .22, .22, .045, ivory);
      for (let i = -1; i <= 1; i++) {
        const h = level > 1 ? (i ? .31 : .51) : .13;
        box(x + i * .09, .55 + h / 2, .23, .023, h, .025, 0x4f7629, -i * .4);
        leaf(x + i * .18, .61 + h * .4, .25, -i * .93);
        if (level > 1) {
          const px = x + i * .16, py = .55 + h;
          for (let j = 0; j < 6; j++) orb(px + .06 * Math.cos(j * Math.PI / 3), py + .06 * Math.sin(j * Math.PI / 3), .26, .054, i ? gold : 0xff6517);
          orb(px, py, .31, .05, i ? rust : gold);
        }
      }
      if (level === 3) for (let j = 0; j < 7; j++) {
        const px = side * .63, py = 2.37 - .18 * j;
        leaf(px, py, .16, side * .46);
        orb(px, py, .22, .073, j % 2 ? gold : 0xe9491e);
      }
    }
  }
  if (kind === 'garland' || (kind === 'garden' && level === 3)) {
    for (const x of [-.91, .91]) swag(x, 2.5, .21, 1.82, .34);
    box(0, 2.28, .24, .24, .24, .07, rust, Math.PI / 4);
    box(0, 2.28, .29, .14, .14, .04, gold, Math.PI / 4);
  }
  if (kind === 'dogs') {
    round(.1, .075, .85, .27, .18, .15, 0xbd572d);
    round(.1, .152, .85, .278, .278, .04, gold);
    round(.1, .175, .85, .237, .237, .012, 0x49bcdc);
    if (level >= 2) {
      box(0, .012, 0, 1.35, .024, 1.55, bamboo);
      for (let i = -4; i <= 4; i++) box(0, .027, i * .16, 1.35, .01, .065, i % 2 ? rust : ivory);
      for (const side of [-1, 1]) box(side * .6, .035, 0, .07, .01, 1.55, teal);
    }
    if (level === 3) {
      for (const side of [-1, 1]) {
        for (const end of [-1, 1]) {
          box(side * .55, .5, end * .51, .065, 1, .065, dark);
          box(side * .55, .79, end * .51, .08, .12, .08, gold);
        }
        for (let j = -3; j <= 3; j++) box(side * .39, 1.08, j * .21, .88, .07, .212, j % 2 ? teal : 0x47a388, -side * .37);
        box(side * .39, 1.08, .76, .88, .1, .065, ivory, -side * .37);
      }
      box(0, 1.25, 0, .09, .09, 1.59, bamboo);
    }
  }
  if (kind === 'market') {
    box(0, .68, -.23, 2.75, .66, .035, teal);
    for (const y of [.39, .48, .91]) box(0, y, -.203, 2.75, .042, .024, ivory);
    for (let j = -4; j <= 4; j++) {
      box(j * .29, .69, -.19, .17, .17, .02, gold, Math.PI / 4);
      box(j * .29, .69, -.17, .08, .08, .02, rust, Math.PI / 4);
    }
    if (level >= 2) for (let i = -1; i <= 1; i++) {
      const x = i * .9;
      round(x, 1.19, -.72, .42, .31, .3, bamboo);
      for (const y of [1.22, 1.33]) round(x, y, -.72, y > 1.3 ? .44 : .415, y > 1.3 ? .44 : .415, .045, dark);
      for (let j = 0; j < 7; j++) orb(x + .25 * Math.cos(j), 1.37, -.72 + .25 * Math.sin(j), .136, [gold, 0x94af43, 0xf67522][i + 1]);
      orb(x, 1.51, -.72, .15, i ? 0xffaa29 : 0xb9d835);
    }
    if (level === 3) {
      for (let j = -6; j <= 6; j++) {
        const col = j % 2 ? teal : 0x269987;
        box(j * .28, 2.55, -.74, .28, .065, 1.93, col);
        box(j * .28, 2.34, .21, .28, .41, .055, col);
        put(new T.ConeGeometry(.16, .19, 4), gold, j * .28, 2.05, .21, Math.PI);
      }
      for (const x of [-.82, .82]) swag(x, 2.52, .27, 1.64, .2);
      box(0, 2.72, -.04, .51, .51, .09, dark, Math.PI / 4);
      put(new T.CylinderGeometry(.23, .23, .1, 12).rotateX(Math.PI / 2), gold, 0, 2.72, .02);
      for (let i = -2; i <= 2; i++) box(i * .07, 2.73, .08, .047, .19 - Math.abs(i) * .03, .03, teal, -i * .32);
    }
  }
  const geo = C.mergeGeometries(pieces);
  pieces.forEach(g => g.dispose());
  return geo;
}

export function villageGrowth(C, S, farm, tr) {
  const { THREE: T, meta } = C;
  let places = projects(meta, farm.state()), dirty = true, dogs, pending = [];
  const total = () => places.reduce((n, p) => n + p.level, 0);
  const meshes = new Map();
  function refresh() {
    const next = projects(meta, farm.state());
    for (const [i, p] of next.entries()) {
      if (p.level <= places[i].level) continue;
      pending.push([p.title, p.stages[p.level - 1]]);
      dirty = true;
    }
    const last = total();
    places = next;
    if (last < 9 && total() === 9) pending.push(['Our village', 'Every house now has a garland']);
  }

  // Positions are taken from the actual village. House dimensions vary by
  // save and the animals may finish loading after the story has started.
  function place(kind, level, sites) {
    const old = meshes.get(kind);
    if (!level || !sites.length || old?.userData.level === level) return;
    if (old) { old.removeFromParent(); old.geometry.dispose(); old.dispose?.(); }
    const geometry = build(C, kind, level), mat = C.kit.houseVC;
    const m = sites.length === 1 ? new T.Mesh(geometry, mat) : new T.InstancedMesh(geometry, mat, sites.length);
    const anchor = new T.Object3D();
    sites.forEach(({ x, z, rot, d = 0 }, i) => {
      anchor.position.set(x, 0, z);
      anchor.rotation.y = rot;
      anchor.translateZ(d / 2);
      anchor.updateMatrix();
      if (m.isInstancedMesh) m.setMatrixAt(i, anchor.matrix);
      else { m.position.copy(anchor.position); m.rotation.copy(anchor.rotation); }
    });
    m.name = 'village-' + kind;
    m.userData.level = level;
    m.receiveShadow = true;
    meshes.set(kind, m);
    C.scene.add(m);
  }
  function update(away) {
    const life = C.life();
    if (dirty || dogs !== life?.dogPos) {
      const [garden, rest, market] = places;
      place('garden', garden.level, [C.houses[0]]);
      place('market', market.level, [{ ...farm.sites[1], rot: C.market.rot }]);
      dogs = life?.dogPos;
      if (dogs && rest.level) {
        for (const d of dogs) d.restLevel = rest.level;
        place('dogs', rest.level, dogs.map(d => ({ x: d.x, z: d.z, rot: d.ry })));
      }
      if (total() === 9) place('garland', 1, C.houses.slice(1));
      dirty = false;
    }
    const outside = !S.inside && !away;
    for (const [kind, mesh] of meshes) {
      mesh.visible = outside && (kind === 'market' ? C.game.p.pos.distanceToSquared(mesh.position) < 16 ** 2
        : kind === 'dogs' ? !!life?.dogs.visible : true);
    }
    if (pending.length && !away && !S.dlg && !S.dayCard && S.mode === 'walk' && !C.game.menuOpen && !C.$('hint').classList.contains('show')) {
      const [title, change] = pending.shift();
      C.hint(tr(title) + ' · ' + tr(change), 3700);
    }
  }
  function stop() {
    for (const mesh of meshes.values()) mesh.visible = false;
    pending = [];
  }
  farm.extend({ saved: refresh, market({ f, section, button, render, say }) {
    if (places[2].level !== 3) return;
    const row = section(tr('Bini’s seed basket'));
    const claimed = daily(f.gift).n > 0;
    button(row, tr(claimed ? 'Come back tomorrow' : 'Take a free maize seed'), () => {
      if (takeSeed(meta, farm)) {
        say(tr('Maize seed') + ' +1');
        render();
      } else say(tr('Could not save. Try again.'));
    }, 'dailyMaize', claimed || f.seeds[1] >= 1e9);
  } });
  return { update, stop, refresh, total, places: () => places };
}
