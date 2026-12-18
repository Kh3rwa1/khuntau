import assert from 'node:assert/strict';
import {routeState,nextStop,exchange} from '../public/routes.js';
const day='2026-12-18';
assert.deepEqual(routeState({day,3:1,4:1},day),{day,3:1,4:0});
assert.deepEqual(routeState({day,3:-1,4:'2'},day),{day,3:0,4:0});
assert.equal(exchange(null,1,'COLLECT',day),null);
for(const start of [3,4]){
  const other=7-start;
  let state=routeState(null,day),total=0;
  for(const id of [start,other]){
    assert.equal(exchange(state,id,'DELIVER',day),null);
    const parcel=exchange(state,id,'COLLECT',day);
    assert.equal(parcel.reward,0);
    assert.equal(exchange(parcel.state,id,'COLLECT',day),null);
    assert.equal(nextStop(parcel.state,id,day).to,7-id);
    assert.equal(exchange(parcel.state,7-id,'COLLECT',day),null);
    const sale=exchange(parcel.state,7-id,'DELIVER',day);
    assert.equal(exchange(sale.state,7-id,'DELIVER',day),null);
    state=JSON.parse(JSON.stringify(sale.state));total+=sale.reward;
  }
  assert.equal(total,12);
  assert.equal(nextStop(state,start,day).to,1);
  assert.equal(exchange(state,start,'COLLECT',day),null);
  assert.equal(nextStop(state,other,'2026-12-19').type,'COLLECT');
}
console.log('OK both routes, rewards, duplicate actions, malformed saves and day rollover');
