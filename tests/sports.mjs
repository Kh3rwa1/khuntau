import assert from 'node:assert/strict';
import {startSports,sportsTick,inputFor} from '../public/sports.js';
const pair=[{id:1,name:'A'},{id:2,name:'B'}],none=new Map();
assert.equal(startSports('bad',pair),null);
const game=startSports('football',pair);
assert.equal(inputFor(game,3,{}),undefined);
assert.deepEqual(inputFor(game,2,{x:99,y:NaN,fire:1,score:5}),{x:1,y:0,fire:false});
for(let t=0;t<60;t++)sportsTick(game,none);
for(let goal=1;goal<=3;goal++){
  const controls=new Map([[1,{y:-1,fire:true}],[2,{x:1}]]);
  for(let t=0;t<150&&game.score[0]<goal;t++)sportsTick(game,controls);
  assert.deepEqual(game.score,[goal,0]);
}
assert.equal(game.phase,'done');
assert.deepEqual(game.players.map(p=>p.points),[3,0]);
const cup=startSports('cup',pair);
const seen=new Set();
for(let t=0;t<3500&&cup.phase!=='done';t++){
  seen.add(cup.event);
  sportsTick(cup,new Map([[1,{fire:true}]]));
}
assert.deepEqual([...seen],['football','cycle','moto']);
assert.equal(cup.phase,'done');
assert.deepEqual(cup.players.map(p=>p.points),[7,5]);
assert.equal(cup.players[0].dist,2);
const solo=startSports('cup',pair.slice(0,1));
for(let t=0;t<3500;t++)sportsTick(solo,none);
assert.equal(solo.phase,'done');
assert(solo.players[1].bot&&solo.players[1].points>=7);
console.log('ok   goals, input limits, draws, race finishes, solo and full cup');
