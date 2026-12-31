import assert from 'node:assert/strict';
import { reward, villageErrands } from '../public/errands.js';
import { dayNo } from '../public/farm.js';
import { SPEECH, WORDS } from '../public/voices.js';

const now = new Date(2026, 11, 20, 12).getTime(), tomorrow = now + 86400000;
let coins = 0, save;
const meta = {};
const farm = { credit(n) {
  coins += n;
  save = JSON.stringify({ ...meta, coins });
  return true;
} };
assert.equal(reward(meta, farm, 1, now), 3);
assert.deepEqual(JSON.parse(save), { errands: { d: dayNo(now), n: 1, ever: 1 }, coins: 3 });
assert.equal(reward(JSON.parse(save), farm, 1, now), 0);
assert.equal(reward(meta, farm, 2, now), 3);
assert.equal(reward(meta, farm, 4, now), 6);
assert.equal(reward(meta, farm, 4, now - 86400000), 0);
assert.equal(coins, 12);
assert.equal(reward(meta, { credit: () => false }, 4, tomorrow), -1);
assert.deepEqual(meta.errands, { d: dayNo(now), n: 7, ever: 7 });
assert.equal(reward(meta, farm, 4, tomorrow), 6);
assert.equal(reward(meta, farm, 4, now), 0);
assert.equal(reward(meta, farm, 2, tomorrow), 3);
assert.equal(reward({ errands: { d: dayNo(now), n: 'bad' } }, farm, 1, now), 3);
console.log('ok   daily village jobs, reload, clock changes, failed save and retry');

// A walker in the field turns to talk and offers grain. A visit to the same
// spot skips the introduction. A different destination gets a new line.
import { Vector3 } from '../public/vendor/three/build/three.module.min.js';
const p = { pos: new Vector3() }, state = {}, places = [];
const actor = { wrap: { position: new Vector3(1,0,0), visible: true }, root: { visible: true }, rt: true, rtRec: { spot: { kind: 'field' } } };
const bird = { p: new Vector3(0,0,5) };
const life = { dogPos: [new Vector3(10,0,0)], flock: [bird], clearCare() {} };
const market = { carrier: { a: { wrap: { position: new Vector3(20,0,0) } } }, scale: { position: new Vector3(25,1,0) } };
const shelves = { stock: [4,4,4], supplied: [0,0,0] };
let route;
const jobs = villageErrands({ market, meta: {}, THREE: { Vector3 }, game: { p }, life: () => life }, state, {
  state: () => ({ plots: [null], market: shelves }), extend() {}, addPlace(place) { places.push(place); return { show() { route = place; } }; }
}, {
  tr: s => s, dancers: () => [actor],
  say(lines, then) { state.dlg = { lines, then }; }
});
actor.root.visible = false;
assert.equal(jobs.action(p.pos), undefined);
actor.root.visible = true;
jobs.action(p.pos).go();
assert.equal(state.dlg.speaker, actor);
// what they say is Santali about what they are doing; the game's note says what to do
const says = (what, note) => { const [, text, sets] = state.dlg.lines[0]; assert.equal(sets, SPEECH[what]); assert(sets.flat().every(k => WORDS[k])); if (note) assert.match(text, note); };
says('field', /scatter it near the chickens/);
state.dlg.then();
assert.equal(route.pos(), bird.p);
jobs.action(p.pos).go();
assert.equal(state.dlg.lines.length, 1);
says('greet', /Hold out that grain/);   // the same spot again: something else to say
actor.rtRec.spot.kind = 'pump';
jobs.action(p.pos).go();
says('pump');
for (const [load,kind] of [['rice','stall'],['water','door']]) {
  actor.rtRec.load = load;
  actor.rtRec.spot.kind = kind;
  jobs.action(p.pos).go();
  says(load);
}
actor.rtRec.load = null;
actor.rtRec.visit = {};
jobs.action(p.pos).go();
says('visit');
actor.rtRec.visit = null;
actor.rtRec.spot.kind = 'stall';
shelves.stock[1] = 1;
jobs.action(p.pos).go();
says('stall', /paying extra for maize/);
assert.equal(places.length, 3);
jobs.stop();
assert.equal(route.title, 'Grain at the market');
console.log('ok   visible neighbours, activity dialogue, grain handoff and cleanup');

// The second friendship favour asks for a pet, but an independent family
// promise may still need water. Collect it again after a reload.
const player = { pos: market.carrier.a.wrap.position.clone() };
const carrierMeta = {
  bonds: { mala: { day: dayNo(), hearts: 3, done: 1, dog: 0 } },
  family: { mala: { stage: 'pledge', path: 0, day: dayNo() } }
};
const carrierJobs = villageErrands({
  market, meta: carrierMeta, THREE: { Vector3 }, game: { p: player }, life: () => life
}, state, {
  state: () => ({ plots: [null], market: shelves }), extend() {},
  addPlace(place) { return { show() { route = place; } }; }
}, {
  tr: s => s, dancers: () => [],
  say(lines, then) { state.dlg = { lines, then }; }
});
carrierJobs.action(player.pos).go();
state.dlg.then();
assert.equal(route.title, 'Village dogs');
player.pos.copy(life.dogPos[0]);
assert.equal(carrierJobs.action(player.pos).label, 'GIVE');
assert.equal(carrierMeta.bonds.mala.done, 1);
console.log('ok   Dumni can replace a bowl without completing the separate pet favour');
