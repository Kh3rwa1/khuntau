import assert from 'node:assert/strict';
import { villageFriends } from '../public/friendships.js';

const day = 86400000, start = new Date(2026, 1, 3, 12).getTime();
let now = start, disk = '{"farm":{"coins":17}}', fail = false, backups = 0;
let C, friends, dialog, lastHint, rank;
function reload() {
  C = { meta: JSON.parse(disk), backupProgress() { backups++; },
    saveMeta() {
      if (fail) return false;
      disk = JSON.stringify(this.meta);
      return true;
    } };
  friends = villageFriends(C, {}, { tr: s => s, say(lines, then) { dialog = { lines, then }; },
    pop(big, small) { rank = small; }, hint(t) { lastHint = t; } });
}
function visit(id) {
  friends.visit(id, null, null, now);
  dialog.then();
  return dialog.lines.map(l => l[1]).join(' ');
}
reload();
friends.event('paddy');
friends.visit('gogo', null, null, now);
assert.equal(C.meta.bonds, undefined, 'an unfinished conversation makes no promise');
dialog.then();
assert.equal(C.meta.bonds.gogo.hearts, 1);
const first = disk;
assert.match(visit('gogo'), /sickle/);
assert.equal(disk, first);
assert.equal(backups, 1);
assert.match(visit('mala'), /I’m Mala/);
assert.match(visit('bini'), /little beaks/i);
friends.event('scale');
friends.event('dance');
assert(!C.meta.bonds.bini.ready && !C.meta.bonds.gogo.ready);
friends.event('water', 1);
reload();
assert(C.meta.bonds.mala.ready);
assert.match(visit('mala'), /Every drop.*other one/);
assert.equal(rank, 'Mala · Friend');
assert.equal(C.meta.bonds.mala.hearts, 3);
friends.event('pet', 1);
assert.equal(lastHint, 'Try the other dog');
assert.equal(C.meta.bonds.mala.ready, false);
friends.event('pet', 0);
reload();
fail = true;
const before = disk;
visit('mala');
assert.equal(disk, before);
assert(C.meta.bonds.mala.ready);
assert.match(lastHint, /Could not save/);
fail = false;
assert.match(visit('mala'), /A wag/);
assert.equal(rank, 'Mala · Close friend');
friends.event('pet', 0);
assert.match(visit('mala'), /first little wag/);
assert.equal(C.meta.bonds.mala.done, 2);
console.log('ok   two linked dog favours, specific dog, reload, failed hand-in and retry');

now += day;
reload();
assert.match(visit('bini'), /hoping/);
assert.equal(C.meta.bonds.bini.hearts, 2);
now -= day;
visit('bini');
assert.equal(C.meta.bonds.bini.hearts, 2);
now += 3 * day;
assert.match(visit('mala'), /Both dogs/);
assert.equal(C.meta.bonds.mala.hearts, 5);
friends.event('grain');
friends.event('paddy');
reload();
assert.match(visit('bini'), /sister/);
assert.match(visit('gogo'), /grandmother.*dance/);
friends.event('scale');
friends.event('dance');
reload();
assert.match(visit('gogo'), /keeping time/);
assert.match(visit('bini'), /home in time/);
for (const id of ['mala', 'bini', 'gogo']) {
  assert.equal(C.meta.bonds[id].hearts, 5);
  assert.equal(C.meta.bonds[id].done, 2);
  assert.equal(C.meta.bonds[id].ready, false);
}
assert.equal(C.meta.farm.coins, 17);
assert.equal(friends.remember(4, 'field'), null);
reload();
assert.equal(friends.remember(2, 'pump'), null);
assert.match(friends.remember(4, 'eave'), /paddy/);
assert.match(friends.remember(4), /sheltered/);
assert.match(friends.remember(2), /pump/);
friends.remember(4, 'water');
friends.remember(2, 'rice');
reload();
assert.match(friends.remember(4, 'visit'), /spilling/);
assert.match(friends.remember(2), /rice/);
assert.match(friends.remember(4), /tea/);
console.log('ok   simultaneous favours, daily visits, clock rollback, lasting memories and independent walkers');
