import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../public/vendor/three/build/three.module.min.js';

import { tossSystem } from '../public/toss.js';
import { impact, trajectory, advance, launch, rollStep, flightStep, crowdResponse } from '../public/impacts.js';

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
  const actor = { root, wrap };
  const { makeToss, queueToss, peerToss } = tossSystem({ THREE, game, reduceMotion, emit, dustPool: {}, onLanding() {} });
  return { ...makeToss(actor), actor, queueToss, peerToss };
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
  const moving=bones.filter((b,i) => b.quaternion.angleTo(base[i]) > 0.005);
  assert.equal(moving.length, 13);
  assert.deepEqual(moving.filter(b=>b.name.startsWith('Shoulder')).map(b=>b.name).sort(),['ShoulderL','ShoulderR']);
  assert(!fx.queueToss(r, m, 1250, 0));
  fx.peerToss(r, 1580);
  fx.peerToss(r, 1650);
  assert.equal(dust, 6);
  fx.peerToss(r, 1790);
  assert.equal(fx.toss.position.y, 0);
  assert(bones.every((b,i) => b.quaternion.equals(base[i])));
  assert(!fx.queueToss(r, { ...m, ts: 2000 }, 2900, 0));
  game.mode = 'over';
  fx.startToss({yaw: 0, state:'dead'}, {x:0,z:1});
  fx.updateToss({state:'dead', t:0.28});
  assert(fx.toss.position.y > 1);
  fx.stop();
  game.mode = 'play';
}
console.log('OK: both rigs, duplicate and late events, bone recovery and final lamp');

const V = THREE.Vector3;
const near = (a,b) => assert(Math.abs(a - b) < 1e-9, a + ' != ' + b);
const cases = [
  ['stumble', 6, 0, Math.PI, false],
  ['backward', 10, 0, Math.PI, false],
  ['forward', 10, 0, 0, false],
  ['side', 10, -.8, Math.PI, false],
  ['high', 12, 0, Math.PI, false],
  ['high', 14, 0, Math.PI, false],
  ['collapse', 14, .9, 0, true]
];
for (const [name, speed, offset, facing, dead] of cases) {
  const hit = impact(speed, offset, facing, dead, 17);
  assert.equal(hit.reaction, name);
  const profile = trajectory(hit);
  assert.equal(profile.flip, name === 'high' && speed === 14);
  assert(profile.duration < .9);
  let dust = 0;
  const fx = setup(false, () => dust++);
  const peer = setup(false, () => {});
  const r = { a: peer.actor, fx: peer };
  const p = { state: dead ? 'dead' : 'hit', yaw: facing, pos: new V() };
  r.a.wrap.rotation.y = facing;
  fx.startToss(p, new V(0,0,1), profile);
  assert(peer.queueToss(r, { ts: 500, yaw: 0, lives: dead ? 0 : 1, impact: JSON.parse(JSON.stringify(hit)) }, 450, 0));
  for (const t of [profile.flight / 2, profile.flight + .02, profile.duration + .001]) {
    p.t = t;
    fx.updateToss(p);
    peer.peerToss(r, 500 + 1000 * t);
    near(fx.toss.position.distanceTo(peer.toss.position), 0);
    near(Math.abs(fx.toss.quaternion.dot(peer.toss.quaternion)), 1);
    if (t < profile.flight) {
      const waist = new V(0,.82,0).applyQuaternion(fx.toss.quaternion).add(fx.toss.position);
      near(waist.y, .82 + profile.height);
    }
  }
  assert.equal(dust, 6);
  assert.equal(fx.toss.position.length(), 0);
  assert.equal(r.impact, null);
}
console.log('OK: six reactions including extreme flip, matching peer transforms and one landing');

for (const fps of [20,30,60,90,120]) {
  const pos = new V(), vel = new V(9,0,0);
  for (let i = 0; i < fps * .9; i++) advance(pos, vel, 1 / fps);
  near(pos.x, 2.1605683536218585);
  for (const [kind,x,v,bx] of [['post',1,-9,5], ['edge',11,9,5], ['bull',3,9,4.5]]) {
    const p = { pos: new V(x,0,0), vel: new V(v,0,0), impact: trajectory(impact(10,0,0,false)) };
    const contacts = [];
    for (let i = 1; i <= fps / 2; i++) {
      p.t = i / fps;
      flightStep(p, new V(bx,0,0), 11.5, 1 / fps, k => contacts.push(k));
      assert(p.pos.x >= .45 && p.pos.x <= 11.5);
      assert(Math.abs(p.pos.x - bx) >= .95 - 1e-9);
    }
    assert.deepEqual(contacts, [kind]);
    assert(p.vel.x * v < 0);
  }
}
const high = { pos: new V(4,0,0), vel: new V(2,0,0), t: .34, impact: trajectory(impact(14,0,Math.PI,false)) };
flightStep(high, new V(4.5,0,0), 11.5, .05, () => assert.fail('clear of the bull'));
assert(high.pos.x > 4 && high.pos.x < 4.5);
assert.deepEqual([3, 3.5, 5, 8].map(d => crowdResponse(d, 2)), ['jump','step','cheer',null]);
console.log('OK: equal travel at 20–120 FPS, post/edge/bull rebounds, aerial clearance and crowd tiers');

// The throw follows the horn that caught you and the way you faced; the seed varies the picture, never the flight.
{
  let n = 0;
  const side = new V(1, 0, 0), dir = new V(0, 0, 1); // charging along +z: offset > 0 means you stood on his +x side
  for (const speed of [8, 10, 12.5, 14]) for (const offset of [-1, -.7, -.3, -.1, .1, .3, .7, 1]) for (const facing of [0, 1, Math.PI / 2, 2.4, Math.PI, -2]) {
    const hit = impact(speed, offset, facing, false, 7), old = { ...hit }; delete old.glance;
    assert.equal(hit.sign, Math.sign(offset));
    const pr = trajectory(hit), again = trajectory(impact(speed, offset, facing, false, 7));
    assert.deepEqual(pr, again); // same seed, same toss
    assert.deepEqual(trajectory(JSON.parse(JSON.stringify(hit))), pr); // and after the trip through the room
    const other = trajectory(impact(speed, offset, facing, false, 8));
    for (const k of ['reaction', 'strength', 'height', 'flight', 'bounce', 'duration', 'flip', 'lateral'])
      assert.equal(other[k], pr[k], k + ' must not depend on the seed');
    assert(other.lean !== pr.lean || other.twist !== pr.twist || other.sway !== pr.sway);
    const legacy = trajectory(old); // a room still on old code sends no glance
    for (const k of ['height', 'flight', 'bounce', 'duration', 'flip']) assert.equal(legacy[k], pr[k]);
    assert(Number.isFinite(legacy.lateral) && legacy.lateral * offset >= 0);
    assert(pr.duration < .9 && pr.lean >= 0 && pr.lean < .7 && Math.abs(pr.lateral) <= .8);
    const fx = setup(false, () => {}), p = { state: 'hit', yaw: facing, pos: new V(2, 0, -3) };
    fx.startToss(p, dir, pr);
    p.t = pr.flight / 2; fx.updateToss(p);
    const upW = new V(0, 1, 0).applyQuaternion(fx.toss.quaternion).applyAxisAngle(new V(0, 1, 0), facing);
    if (!pr.flip) {
      assert(upW.dot(dir) > .1, 'thrown along his charge');
      assert(upW.dot(side) * offset > 0, `thrown toward the horn that caught you (offset ${offset}, facing ${facing}: ${upW.dot(side)})`);
      if (Math.abs(offset) >= .7) assert(Math.abs(upW.dot(side)) > .25 * upW.dot(dir));
    }
    // feet on the ground the moment he lands, body still leaning; upright and at rest when the toss ends
    p.t = pr.flight; fx.updateToss(p);
    assert(Math.abs(fx.toss.position.y) < .02 && fx.toss.position.length() < .02);
    if (pr.lean > .1) assert(fx.toss.quaternion.w < .9999);
    p.t = pr.flight + pr.bounce / 2; fx.updateToss(p);
    assert(new V(0, .82, 0).applyQuaternion(fx.toss.quaternion).add(fx.toss.position).y > .6);
    p.t = pr.duration; fx.updateToss(p);
    assert.equal(fx.toss.position.length(), 0); assert.equal(fx.toss.quaternion.w, 1);
    assert.deepEqual(p.pos.toArray(), [2, 0, -3]);
    n++;
  }
  // old numbers, pinned: what decides where the body may touch must not move with this change
  const pin = trajectory(impact(10, 0, Math.PI, false, 3));
  near(pin.flight, .56); near(pin.height, .82); near(pin.bounce, .22); near(pin.lateral, 0);
  console.log(`OK: ${n} hits: horn side, same seed same toss, seed never changes the flight, feet down at landing, upright at the end`);
}
// The collision point stays on the ground, inside the ring and off the post, whatever the hit.
{
  let n = 0;
  for (const fps of [15, 30, 60]) for (let i = 0; i < 60; i++) {
    const a = i * 2.399963, r = .6 + (i * 37 % 100) / 100 * 10.6, d = i * 1.7;
    const p = { pos: new V(Math.cos(a) * r, 0, Math.sin(a) * r), vel: new V(Math.cos(d) * 9 * 1.2, 0, Math.sin(d) * 9 * 1.2), t: 0,
      impact: trajectory(impact(8 + i % 9, (i % 7 - 3) / 3, d, i % 11 === 0, i)) };
    const bull = new V(p.pos.x - Math.cos(d) * 1.2, 0, p.pos.z - Math.sin(d) * 1.2);
    while (p.t < .9) { p.t = Math.min(.9, p.t + 1 / fps); flightStep(p, bull, 11.5, 1 / fps, () => {});
      assert.equal(p.pos.y, 0); assert(p.pos.length() <= 11.5 + 1e-9 && p.pos.length() >= .45 - 1e-9); }
    n++;
  }
  console.log(`OK: ${n} flights stay on the plane, in the ring and off the post`);
}

// Glancing hits steer the actual collision point. Cosmetic variation cannot
// move it, even inside the centre dead zone where sign is chosen by the seed.
for (const yaw of [0, .73, -2.2]) {
  const dir = new V(Math.sin(yaw),0,Math.cos(yaw)), side = new V(dir.z,0,-dir.x);
  for (const offset of [-.95,-.04,0,.04,.95]) {
    const throwAt = seed => launch(new V(),dir,trajectory(impact(12,offset,yaw,false,seed)),9);
    const v = throwAt(1);
    near(v.length(),9);
    near(v.distanceTo(throwAt(2)),0);
    if (Math.abs(offset) < .05) near(v.dot(side),0);
    else assert(v.dot(side)*offset > 4);
    assert(v.dot(dir) > 6);
  }
}
const rebound = (speed,dead=false) => trajectory(impact(speed,0,0,dead)).rebound;
assert(rebound(6) < rebound(10) && rebound(10) < rebound(14));
assert.equal(rebound(14,true),0);
for (const fps of [15,30,60,120]) {
  for (const [kind,x,v,bx] of [['post',.9,-1,5],['edge',11,1,5],['bull',3,1,4.5]]) {
    const p = {pos:new V(x,0,0),rollDir:new V(v,0,0),vel:new V()};
    const contacts = [];
    for (let frame=1; frame<=fps*.6; frame++) {
      p.t = frame/fps;
      rollStep(p,new V(bx,0,0),11.5,1/fps,k => contacts.push(k));
      assert(p.pos.x >= .45 && p.pos.x <= 11.5);
      assert(p.rollDir.length() <= 1+1e-9);
    }
    assert.deepEqual(contacts,[kind]);
    assert(p.rollDir.x*v < 0);
  }
}
console.log('OK: horn impulse, landing energy and one clean roll rebound at 15–120 FPS');
