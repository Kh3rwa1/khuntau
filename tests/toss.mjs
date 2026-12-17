import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../public/vendor/three/build/three.module.min.js';

// Exercise the actual transform with the game's pinned Three.js build.
const source = fs.readFileSync('public/index.html', 'utf8');
const code = source.slice(source.indexOf('const toss ='), source.indexOf('function hitPlayer()'));
const game = { mode: 'play' };
function setup(reduceMotion, emit) {
  return new Function('THREE', 'game', 'reduceMotion', 'emit', 'dustPool', 'tmpV2',
    code + '\nreturn { toss, startToss, updateToss };')(THREE, game, reduceMotion, emit, {}, new THREE.Vector3());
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
