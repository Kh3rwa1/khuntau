import assert from 'node:assert/strict';
import { dayNo, readFarm, reap, trade } from '../public/farm.js';
import { reward } from '../public/errands.js';
import { villageFriends } from '../public/friendships.js';
import { projects, takeSeed, villageGrowth, WATER, GRAIN, SCALE } from '../public/growth.js';

const now = new Date(2026, 11, 20, 12).getTime(), tomorrow = now + 86400000;
const meta = {}, friend = { hearts: 5, done: 2 };
let f = readFarm({ coins: 18 }, now);
const farm = { state: () => f, credit: n => { f.coins += n; return true; } };
const fail = { state: farm.state, credit: () => false };
const levels = () => projects(meta, f).map(p => p.level);
assert.deepEqual(levels(), [0, 0, 0]);
assert(!trade(f, 'sell', 0));
assert(trade(f, 'expand', 1));
assert.deepEqual(levels(), [1, 0, 0]);
assert(trade(f, 'plant', 0, 0, now));
assert(!trade(f, 'harvest', 0, 0, now));
assert(trade(f, 'harvest', 0, 0, f.plots[0].end));
assert.equal(reap(f, 2, now), 2);
assert.deepEqual(levels(), [2, 0, 0]);
assert(trade(f, 'sell', 0));
f = readFarm(JSON.parse(JSON.stringify(f)), tomorrow);
assert.deepEqual(levels(), [2, 0, 1]);
assert.deepEqual(f.stock, [0, 0, 0]);
assert.equal(f.coins, 15);
assert(!takeSeed(meta, farm, now));
console.log('ok   distinct actions in either order, empty basket and a fresh day keep improvements');

meta.errands = { d: dayNo(now), n: GRAIN }; // an older save
assert.equal(reward(meta, fail, WATER, tomorrow), -1);
assert.deepEqual(levels(), [2, 1, 1]);
assert.equal(reward(meta, farm, WATER, tomorrow), 3);
assert.equal(reward(meta, farm, WATER, tomorrow), 0);
assert.deepEqual(levels(), [2, 2, 1]);
assert.equal(reward(meta, farm, SCALE, tomorrow), 6);
assert.deepEqual(levels(), [2, 2, 2]);
meta.bonds = { gogo: friend, mala: friend, bini: { hearts: 3, done: 1, ready: true } };
assert.deepEqual(levels(), [3, 3, 2]);
assert(!takeSeed(meta, farm, now));
meta.bonds.bini = friend;
assert.deepEqual(levels(), [3, 3, 3]);
console.log('ok   old errands carry over, failed payments and unfinished favours do not count');

const coins = f.coins;
assert(!takeSeed(meta, fail, now));
assert.equal(f.gift, undefined);
assert.equal(f.seeds[1], 0);
assert(takeSeed(meta, farm, now));
f = readFarm(JSON.parse(JSON.stringify(f)), now);
assert(!takeSeed(meta, farm, now));
assert(!takeSeed(meta, farm, now - 86400000));
assert(takeSeed(meta, farm, tomorrow));
assert.equal(f.seeds[1], 2);
assert.equal(f.coins, coins);
f.seeds[1] = 1e9;
assert(!takeSeed(meta, farm, tomorrow + 86400000));
console.log('ok   daily maize handles full baskets, retries, reloads and clock changes');

assert(readFarm({ reap: { d: dayNo(now), n: 1 } }, tomorrow).picked);
assert.deepEqual(projects({ errands: { ever: -1, n: '7' }, bonds: { mala: { done: 2 } } },
  readFarm({ sold: '1', picked: 'true' })).map(p => p.level), [0, 0, 0]);
console.log('ok   legacy sheaves count, invalid progress is ignored');

// The last favour is turned in through the normal conversation. It only
// changes the village once that conversation saves successfully.
const bonds = { gogo: { hearts: 3, done: 1, ready: true }, bini: friend, mala: friend };
let saved = false, dialog;
const C = { meta: { bonds }, saveMeta: () => saved, backupProgress() {} };
const tr = s => s;
const growth = villageGrowth(C, {}, { ...farm, extend() {} }, tr);
const friends = villageFriends(C, {}, { growth, tr, pop() {}, hint() {},
  say(lines, then) { dialog = { lines, then }; } });
friends.visit('gogo', null, null, now);
dialog.then();
assert.equal(growth.total(), 8);
saved = true;
friends.visit('gogo', null, null, now);
dialog.then();
assert.equal(growth.total(), 9);
for (const [name, memory] of [['gogo', /flowers over our door/], ['bini', /maize seed/], ['mala', /under their roofs/]]) {
  friends.visit(name, null, null, tomorrow);
  assert.match(dialog.lines.at(-1)[1], memory);
  dialog.then();
  friends.visit(name, null, null, tomorrow);
  assert.doesNotMatch(dialog.lines.flat().join(' '), memory);
}
console.log('ok   only saved favours change the village and friends notice the results on a new day');
