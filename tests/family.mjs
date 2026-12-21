import assert from 'node:assert/strict';
import { advance, chapter, familyStories, stories } from '../public/family.js';
import { dayNo } from '../public/farm.js';

const at = (day, hour = 12) => new Date(2026, 2, day, hour).getTime();
const reload = state => JSON.parse(JSON.stringify(state));
const gifts = new Set(), deeds = new Set();
for (const [id, story] of Object.entries(stories)) {
  const read = (state, day) => chapter(id, state, at(day));
  const move = (state, event, day) => advance(id, reload(state), event, at(day));
  for (const invalid of [null, 1, 'bad', {}, { path: 2, stage: 'kept', day: 1 },
    { path: 0, stage: 'bad', day: 1 }, { path: 1, stage: 'rift', day: 'tomorrow' }]) {
    assert.equal(read(invalid, 1).phase, 'start');
  }
  assert.equal(move(null, 'celebrate', 1), undefined);
  for (const [index, path] of story.paths.entries()) {
    gifts.add(path.gift); deeds.add(path.event);
    const promise = advance(id, null, index, at(7, 23));
    assert.equal(read(promise, 7).action, path.event);
    assert.equal(move(promise, story.paths[1 - index].event, 7), undefined);
    assert.equal(move(promise, 1 - index, 7), undefined);
    const kept = move(promise, path.event, 7);
    assert.equal(read(kept, 7).phase, 'wait');
    assert.equal(read(kept, 6).phase, 'wait');
    assert.equal(move(kept, path.event, 7), undefined);
    const second = chapter(id, kept, at(8, 0));
    assert.equal(second.phase, 'listen');
    assert.equal(second.who, story.other);
    assert.equal(second.path.challenge, path.challenge);
    const invite = move(kept, 'together', 8);
    assert.equal(read(invite, 8).phase, 'eve');
    assert.equal(move(invite, 'celebrate', 8), undefined);
    assert.equal(read(invite, 20).phase, 'party');
    const done = move(invite, 'celebrate', 20);
    assert.equal(read(done, 31).path.gift, path.gift);
    assert.equal(read(done, 31).phase, 'done');
    assert.equal(move(done, 'celebrate', 31), undefined);
    assert.equal(read(promise, 8).phase, 'overdue');
    for (const rift of [move(kept, 'insist', 8), move(promise, path.event, 8)]) {
      assert.equal(read(rift, 8).phase, 'hurt');
      assert.equal(move(rift, 'apology', 8), undefined);
      assert.equal(move(rift, 'celebrate', 9), undefined);
      assert.equal(read(rift, 9).phase, 'repair');
      const peace = move(rift, 'apology', 9);
      assert.equal(read(peace, 9).phase, 'eve');
      const supper = move(peace, 'celebrate', 10);
      assert(supper.repaired);
      assert.equal(supper.path, index);
    }
  }
}
assert.equal(gifts.size, 6);
assert.equal(deeds.size, 6);
console.log('ok   six promises, distinct responses, missed days, conflict, making peace, and no repeat celebrations');

// A failed write cannot manufacture a promise, erase another one or trigger a party.
let fail = true, backed = 0, sound = 0, dialog;
const S = {};
const C = { meta: { farm: { coins: 30 }, bonds: { gogo: { hearts: 3 } } }, reduceMotion: true,
  saveMeta: () => !fail, backupProgress() { backed++; }, play() { sound++; }, crowdCheer() {} };
const family = familyStories(C, S, { tr: t => t, guide() {}, hint() {}, pop() {},
  say(lines, then, subject, { options } = {}) { dialog = { lines, then, options }; } });
function choose(id, path) {
  family.topics(id).options[0].choose();
  dialog.options[path].choose();
}
choose('bini', 0);
assert.equal(C.meta.family, undefined);
assert.equal(backed, 0);
fail = false;
choose('bini', 0); choose('mala', 1);
assert.equal(backed, 2);
fail = true;
family.deed('scale');
assert.equal(C.meta.family.bini.stage, 'pledge');
fail = false;
family.deed('grain'); family.deed('scale');
assert.equal(C.meta.family.mala.stage, 'kept');
assert.equal(C.meta.family.bini.stage, 'kept');
C.meta.family.bini.day = dayNo() - 1;
family.rupi();
dialog.options[0].choose();
assert.match(dialog.lines[0][1], /cook for everyone/);
dialog.options[0].choose();
assert.equal(C.meta.family.bini.stage, 'invite');
C.meta.family.bini.day = dayNo() - 1;
fail = true;
choose('bini', 0);
assert.equal(sound, 0);
assert.equal(C.meta.family.bini.stage, 'invite');
fail = false;
choose('bini', 0);
assert.equal(sound, 1);
assert.equal(C.meta.family.bini.stage, 'done');
assert.equal(C.meta.farm.coins, 30);
assert.equal(C.meta.bonds.gogo.hearts, 3);
assert.equal(family.topics('bini').options.length, 0);
console.log('ok   failed saves, multiple households, celebration retry and separate friendship progress');
