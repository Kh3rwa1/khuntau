import assert from 'node:assert/strict';
import { villageSuppers, readSuppers } from '../public/supper.js';
import { villagePeople } from '../public/people.js';
import { rebound, busyWithWork } from '../public/courtyard.js';
import { dayNo } from '../public/farm.js';

for(const sign of [-1,1]){
  const v={x:sign*15,z:0}, b={x:sign*2,y:.19,z:0};
  assert.equal(rebound(b,v,-2*sign,0,0,0,.04,1.38),15);
  assert(v.x*sign<0 && Math.abs(v.x)<15 && b.x*sign<-.23);
  assert.equal(rebound(b,v,b.x,b.z,0,0,.04,1.38),0);
  const shot={x:2,y:.19,z:.2}, speed={x:12,z:0};
  assert(rebound(shot,speed,-1,.2,0,0,.04,1.38)>0);
  assert(speed.z>0 && Math.hypot(speed.x,speed.z)<12);
}
const high={x:1,z:0,y:1.6}, loft={x:9,z:0};
assert.equal(rebound(high,loft,-1,0,0,0,.04,1.38),0);
assert.equal(loft.x,9);
const overlap={x:0,y:.19,z:0};
rebound(overlap,{x:0,z:0},0,0,0,0,.23,.49);
assert(Math.hypot(overlap.x,overlap.z)>.42);
for(const r of [{st:'do',spot:{kind:'field'}},{load:'rice'},{visit:{}},{wetMode:true},{talk:true}])
  assert(busyWithWork(r));
assert(!busyWithWork({st:'go',spot:{kind:'field'}}));
console.log('ok   glancing shots, tunnelling, lobs, embedded ball and occupied neighbours');

const corrupt=readSuppers({guest:'2',sold:NaN,points:99,guests:{'2':{visits:Infinity},42:{played:true}}});
assert.equal(corrupt.guest,null);
assert.equal(corrupt.points,0);
assert.deepEqual(corrupt.guests,{});
const meta={bonds:{walker3:{hearts:2},walker4:{hearts:1}}};
let shared=false,fail=false,writes=0,meals=0,rows,choices,route;
const f={stock:[2,0,0],coins:0};
const farm={
  extend:x=>{rows=x;},state:()=>f,way:i=>{route=i;},paintMarket(){},
  credit(n){if(fail)return false;f.coins+=n;writes++;return true;}
};
const C={meta,shared:()=>shared}, S={on:true,inside:false};
const init=()=>villageSuppers(C,S,{},farm,{name:String,tr:s=>s,hint(){},pop(){},
  say:(lines,then,subject,{options})=>{choices=options;},eat(){meals++;},unlocked:()=>true});
let dinner=init();
assert(!dinner.invite(2) && !dinner.invite(99));
shared=true;
assert(!dinner.played(2) && !dinner.invite(3));
shared=false;
fail=true;
assert(!dinner.played(2) && !('suppers' in meta));
fail=false;
assert(dinner.played(2) && !dinner.played(2) && writes===1);
assert(dinner.invite(2));
assert.equal(route,2);
assert(!dinner.invite(3));
dinner=init(); // resume an outstanding invitation
assert(!dinner.ready());
S.inside=true;
assert(dinner.ready());
dinner.serve();
assert.equal(choices.length,2);
const accept=choices[1].choose;
fail=true;
const old=meta.suppers;
accept();
assert.equal(meta.suppers,old);
assert.equal(f.stock[0],2);
assert.equal(meals,0);
fail=false;
shared=true;
accept();
assert.equal(meta.suppers,old);
shared=false;
accept();accept();
assert.equal(meals,1);
assert.equal(f.stock[0],1);
assert.equal(meta.suppers.points,2);
assert.equal(meta.suppers.guests[2].visits,1);
assert(!dinner.invite(3));
assert.match(dinner.memory(2),/favourite/);
let sale;
const render=()=>rows.market({section(){},button:(row,label,fn,id,disabled)=>{sale={fn,id,disabled};},render});
render();
assert(!sale.disabled);
fail=true;sale.fn();
assert.deepEqual(f,{stock:[1,0,0],coins:0});
fail=false;
const sell=sale.fn;sell();sell();
assert(sale.disabled);
assert.deepEqual(f,{stock:[0,0,0],coins:5});
meta.suppers.served=dayNo()+1;
assert(!init().invite(3));
meta.suppers.served=dayNo()-1;
dinner=init();
assert(dinner.request(3,2) && !dinner.request(3,4));
const people=villagePeople(C,{dancers:()=>[],suppers:dinner});
const r={i:3,pal:2,c:{rt:true},st:'go'};
assert.match(people.propose(r),/cooking/);
assert(people.respond(r,r.offer,'join'));
assert.equal(meta.suppers.guest,3);
dinner.serve();
assert.equal(choices.length,1);
choices[0].choose();
assert.equal(meals,2);
assert.equal(meta.suppers.points,3);
assert.equal(meta.suppers.guests[2].visits,1);
let tins=0;
rows.art(true,()=>tins++);
assert.equal(tins,6);
assert.deepEqual(f,{stock:[0,0,0],coins:5});
console.log('ok   old saves, network boundary, lost storage, one meal and sale per day, word of mouth and stall progress');

// A completed supper belongs to that guest even after somebody else eats.
// Keep only a local farm day and a bit for each place, never live actors.
{
  const now=Date.now(), day=86400000, yesterday=dayNo(now-day);
  const meta={bonds:{walker2:{hearts:2,met:'stall'}},suppers:{
    last:2,served:yesterday,guests:{2:{visits:1,played:true},3:{visits:1}}}};
  const ctx={meta,shared:()=>room}, r={c:{rt:true},st:'go',i:2,gr:0,rx:0};
  let room=false,fail=false;
  function load(){
    const suppers=villageSuppers(ctx,{on:true},{},farm,{unlocked:()=>true});
    assert.equal(suppers.previousMeal(3,now),undefined,'do not date another guest’s meal');
    return villagePeople(ctx,{suppers,recollections:{},dancers:()=>[],
      pop(){},hint(){},tr:x=>x,rank:String,meter:String,
      write:(id,b)=>{if(fail)return false;meta.bonds[id]=b;return true;}});
  }
  let friends=load();
  assert(!friends.freeTrip(r,now-2*day) && !friends.freeTrip(r,now-day));
  for(const flag of ['wetMode','load','talk','visit','waterRun','want','meet','follow']){
    r[flag]=true;assert(!friends.freeTrip(r,now));delete r[flag];
  }
  room=true;assert(!friends.freeTrip(r,now));room=false;
  assert.match(friends.propose(r,now),/ring/);
  assert(friends.respond(r,r.offer,'later',now));
  friends=load();
  assert(!friends.freeTrip(r,now));
  assert(friends.propose(r,now+day));
  assert(friends.respond(r,r.offer,'join',now+day));
  assert.equal(r.meet.kind,'watch');
  r.meet.waiting=true;
  const story=friends.conversation(r,now+day);
  assert.match(story.line,/dust/);
  fail=true;assert.equal(story.finish(),false);assert(r.meet);
  assert(!meta.bonds.walker2.trip);
  fail=false;story.finish();
  const after=JSON.stringify(meta);story.finish();
  assert.equal(JSON.stringify(meta),after);
  assert.equal(meta.bonds.walker2.places,5);
  assert.equal(meta.bonds.walker2.returned,yesterday);
  friends=load();
  assert(!friends.freeTrip(r,now+2*day));
  // The next supper leads to the last unvisited place.
  meta.suppers.guests[2].mealDay=dayNo(now+day);
  friends=load();
  assert.equal(friends.freeTrip(r,now+2*day).kind,'pump');
  console.log('ok   return invitations respect work, old saves, postponement, missed writes, shared rooms and remembered places');
}
