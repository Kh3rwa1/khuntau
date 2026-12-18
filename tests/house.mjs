import assert from 'node:assert/strict';
import { readHouse, selectItem, rooms } from '../public/house.js';
import { readFarm, trade } from '../public/farm.js';

const empty=readHouse();
assert.deepEqual(readHouse({owned:['fake'],active:['leaf','harvest','flags','painted']}),empty);
assert.deepEqual(readHouse({owned:42,active:null}),empty);
const farm=readFarm({stock:[3]});
assert(trade(farm,'sell',0));
const first=selectItem(empty,farm.coins,0,'indigo');
assert.equal(first.coins,0);
assert.deepEqual(empty,readHouse());
assert.equal(selectItem(first.house,0,1,'leaf'),undefined);
assert.equal(selectItem(first.house,0,0,'sunrise').coins,0);
for(const [i,id] of [[0,'clay'],[2,'bad'],[-1,'bed'],[99,'bed']]) assert(!selectItem(empty,50,i,id));
for(const bad of [NaN,-1,Infinity,1.1,'100']) assert(!selectItem(empty,bad,0,'indigo'));
let state={house:empty,coins:100};
for (const [slot,[,...items]] of rooms.entries()) for(const [,id,cost] of items) {
  const before=state.coins;
  if (cost) assert(!selectItem(state.house,cost-1,slot,id));
  state=selectItem(state.house,before,slot,id);
  assert.equal(state.coins,before-cost);
  assert.deepEqual(selectItem(state.house,state.coins,slot,id),state);
  assert.deepEqual(readHouse(JSON.parse(JSON.stringify(state.house))),state.house);
}
assert.equal(state.house.owned.length,12);
console.log('OK: all house choices, prices, ownership, invalid saves and duplicate purchases');
