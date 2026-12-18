import assert from 'node:assert/strict';
import {awards,finishGame,beat} from '../public/gatherings.js';
assert.deepEqual(awards({stamps:['baha','baha','x'],paper:[1,-1,2]}),{stamps:['baha'],paper:[]});
assert.equal(finishGame(null,'bad'),null);
assert.equal(finishGame(null,'tusu',[1,3,2]),null);
assert.equal(finishGame(null,'tusu',[0,1]),null);
let raw;
for(const id of ['baha','karam','tusu']){
  const result=finishGame(raw,id,[0,1,2]);
  assert.equal(result.reward,5);
  raw=JSON.parse(JSON.stringify(result.data));
  assert.equal(finishGame(raw,id,[2,1,0]).reward,0);
}
assert.deepEqual(raw.stamps,['baha','karam','tusu']);
assert.deepEqual(finishGame(raw,'tusu',[2,1,0]).data.paper,[2,1,0]);
assert.deepEqual(raw.paper,[0,1,2]);
assert.equal(beat(3,'','L'),null);
assert.equal(beat(1,'','L').miss,true);
let state={round:0,prefix:''};
for(const side of 'LRLRLLRLRRLL')state=beat(state.round,state.prefix,side);
assert.equal(state.round,3);
console.log('OK festival stamps, paper, rhythms and one-time rewards');
