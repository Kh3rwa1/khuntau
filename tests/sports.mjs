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

// Contact conserves the pair's sideways motion. A second tick with the
// players separating must not repeat the hit.
const tackle=startSports('football',pair);
tackle.phase='live';
const [left,right]=tackle.players;
Object.assign(left,{x:-.8,y:5,vx:6,vy:2});
Object.assign(right,{x:.8,y:5,vx:-6,vy:2});
const run=new Map([[1,{x:1}],[2,{x:-1}]]);
sportsTick(tackle,run);
assert(left.vx<0 && right.vx>0 && right.x-left.x>=1.419);
assert.equal(left.vy,right.vy);
assert(left.jolt<0 && right.jolt>0);
sportsTick(tackle,none);
assert.equal(right.jolt,7);
const copy=JSON.parse(JSON.stringify(tackle));
for(let i=0;i<30;i++){sportsTick(tackle,run);sportsTick(copy,run);}
assert.deepEqual(copy,JSON.parse(JSON.stringify(tackle)));
for(const mode of ['cycle','moto']){
  const race=startSports(mode,pair);
  race.phase='live';
  for(const p of race.players)Object.assign(p,{dist:.099,speed:.1});
  sportsTick(race,none);
  assert(!race.players[0].jolt && race.players[1].jolt);
  assert(race.players[0].speed>race.players[1].speed);
  for(let i=0;i<9;i++)sportsTick(race,none);
  assert.equal(race.players[1].jolt,0);
}
console.log('ok   glancing tackles, separating bodies, deterministic replay and recovery after a rut');
for(const event of ['cycle','moto']){
  const race=startSports(event,pair);
  for(let t=0;t<60;t++)sportsTick(race,none);
  const [p,q]=race.players;
  for(const r of [p,q]) Object.assign(r,{speed:.11,lane:0});
  sportsTick(race,new Map([[1,{x:1,y:1}],[2,{y:1}]]));
  assert(p.slide && p.lateral>0 && p.lateral<.16 && p.speed<.11);
  assert(!q.slide && q.speed<p.speed);
  const side=p.lateral;
  sportsTick(race,none);
  assert(!p.slide && p.lateral>0 && p.lateral<side);
  sportsTick(race,new Map([[1,{x:-1}]]));
  assert(p.lateral<0);
  Object.assign(p,{lane:.99,lateral:.16,speed:.11});
  sportsTick(race,new Map([[1,{x:1}]]));
  assert.equal(p.lane,1);
  assert(p.jolt && p.lateral===0 && p.speed<.11);
}
console.log('ok   both races brake, slide, countersteer and scrub speed on the edge');
