import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../public/vendor/three/build/three.module.min.js';

// Exercise the actual transform with the game's pinned Three.js build.
const source = fs.readFileSync('public/index.html', 'utf8');
const code = source.slice(source.indexOf('function makeToss('), source.indexOf('function hitPlayer()'));
const game = { mode: 'play' };
function setup(reduceMotion, emit, model = 'casual_male') {
  const root = new THREE.Group(), wrap = new THREE.Group();
  const rig = JSON.parse(fs.readFileSync('public/models/' + model + '.json'));
  for (const n of rig.nodes) {
    const b = new THREE.Bone();
    b.name = n.name.replaceAll('.', '');
    if (n.rotation) b.quaternion.fromArray(n.rotation);
    root.add(b);
  }
  return new Function('THREE', 'game', 'reduceMotion', 'emit', 'dustPool', 'tmpV2', 'actor',
    code + '\nreturn { ...makeToss(actor), actor, queueToss, peerToss };')(THREE, game, reduceMotion, emit, {}, new THREE.Vector3(), { root, wrap });
}
for (const reduced of [true, false]) for (const state of ['hit', 'dead']) {
  for (const yaw of [0, 1.1, Math.PI, -2.6]) for (const fps of [20, 60]) {
    let dust = 0;
    const { toss, startToss, updateToss } = setup(reduced, () => dust++);
    const p = { state, yaw, pos: new THREE.Vector3(1, 0, 3) };
    const dir = new THREE.Vector3(0.6, 0, -0.8);
    startToss(p, dir);
    for (let frame = 0; frame <= fps; frame++) {
      p.t = frame / fps;
      updateToss(p);
      assert.deepEqual(p.pos.toArray(), [1, 0, 3]);
      if (reduced || p.t >= 0.78) {
        assert.equal(toss.position.length(), 0);
        assert.equal(toss.quaternion.w, 1);
      } else if (p.t >= 0.25 && p.t <= 0.30) {
        const waist = new THREE.Vector3(0, 0.82, 0).applyQuaternion(toss.quaternion).add(toss.position);
        assert(waist.y > (state === 'dead' ? 1.85 : 1.62));
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(toss.quaternion);
        up.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        assert(up.dot(dir) > 0.45);
      }
    }
    assert.equal(dust, reduced ? 0 : 6);
    startToss(p, dir);
    p.t = 0.28;
    updateToss(p);
    game.mode = 'story';
    updateToss(p);
    assert.equal(toss.position.length(), 0);
    assert.equal(toss.quaternion.w, 1);
    game.mode = 'play';
  }
}
console.log('OK: 32 impact cases including reduced motion, landing and interrupted rounds');
for (const model of ['casual_male', 'casual_female']) {
  let dust = 0;
  const fx = setup(false, () => dust++, model);
  const r = { a: fx.actor, fx };
  const bones = r.a.root.children, base = bones.map(b => b.quaternion.clone());
  const m = { ts: 1000, yaw: 0.9, lives: 2 };
  assert(fx.queueToss(r, m, 900, 0));
  fx.peerToss(r, 950);
  assert.equal(fx.toss.position.y, 0);
  fx.peerToss(r, 1140);
  assert.equal(bones.filter((b,i) => b.quaternion.angleTo(base[i]) > 0.005).length, 11);
  assert(!fx.queueToss(r, m, 1250, 0));
  fx.peerToss(r, 1580);
  fx.peerToss(r, 1650);
  assert.equal(dust, 6);
  fx.peerToss(r, 1790);
  assert.equal(fx.toss.position.y, 0);
  assert(bones.every((b,i) => b.quaternion.equals(base[i])));
  assert(!fx.queueToss(r, { ...m, ts: 2000 }, 2900, 0));
  game.mode = 'over';
  fx.startToss({yaw: 0}, {x:0,z:1});
  fx.updateToss({state:'dead', t:0.28});
  assert(fx.toss.position.y > 1);
  fx.stop();
  game.mode = 'play';
}
console.log('OK: both rigs, duplicate and late events, bone recovery and final lamp');
