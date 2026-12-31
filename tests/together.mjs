import assert from 'node:assert/strict';
import {together,validPhoto,validRoom} from '../src/together.js';
import {encodePhoto,decodePhoto} from '../public/together.js';

const pixels=new Uint8ClampedArray(144*81*4).map((_,i)=>i%256);
const shot=encodePhoto(pixels),copy=decodePhoto(shot);
assert(validPhoto(shot)&&!validPhoto(shot+'!'));
assert(copy.every((v,i)=>i%4===3?v===255:Math.abs(v-pixels[i])<8));
assert(!validRoom([0,1,3,4])&&!validRoom([0,0,1,{}]));
const room={phase:'lobby',players:new Map(),send(p,m){p.last=m;}};
const work=together(room);
let now=Date.now(),seq=0;
function user(id){
  const p={id,x:28,z:12,v:1};room.players.set(id,p);
  send(p,'sync');return p;
}
function send(p,k,opts={}){
  now+=200;work.handle(p,{k,seq:++seq,...opts},now);
}
const a=user(1),b=user(2),c=user(3);
send(a,'plant');send(a,'water');assert.equal(work.state().garden.n,1);
send(b,'water');send(a,'reap');assert.equal(a.bag.rice,0);
now+=10001;b.x=0;send(a,'reap');assert.equal(a.bag.rice,0);
b.x=28;send(b,'reap');send(a,'reap');assert.equal(a.bag.rice,1);assert.equal(b.bag.rice,1);
send(b,'gift',{to:1,item:'rice'});send(b,'gift',{to:1,item:'rice'});
assert.equal(a.bag.rice,2);assert.equal(b.bag.rice,0);
send(a,'gift',{to:3,item:'rice',seq:1});assert.equal(a.bag.rice,2);
send(a,'gift',{to:3,item:'coins'});assert.equal(c.bag.coins,undefined);
for(const p of [a,b])Object.assign(p,{x:27,z:7});
for(const project of ['bench','shelter']){
  for(const p of [a,a,b])send(p,'build',{project});
  assert.equal(work.state().jobs[project].n,2);
  send(a,'build',{project});assert.equal(work.state().jobs[project].n,3);
}
send(a,'party');send(a,'party');assert(!work.state().party);
send(b,'party');assert(work.state().party>now);
for(const p of [a,b])Object.assign(p,{x:-19,z:-7});
send(a,'cast');send(b,'cast');send(a,'pull');assert.equal(a.bag.fish,0);
now+=2500;send(b,'pull');send(b,'pull');assert.equal(b.bag.fish,1);assert.equal(a.bag.fish,1);
send(a,'share',{home:[0,1,2,1]});send(b,'visit',{to:1});assert.equal(b.visiting,1);
// The room hides a quiet member until the same socket wakes up.
b.v=2; work.moved(b,1,0);
const quiet=()=>{ b.away=now; work.remove(b); assert(!work.state().people.some(p=>p.id===b.id)); };
const wake=()=>{ now+=14000; b.away=0; send(b,'sync'); };
quiet(); wake();
assert.equal(b.last.people.find(p=>p.id===2).visiting,1);
quiet(); send(a,'close'); assert.equal(b.visiting,0);
send(a,'share',{home:[0,1,2,1]}); wake(); assert.equal(b.visiting,0);
// A disconnected socket and a pending visit outside both lose access.
b.v=1;send(b,'visit',{to:1});assert.equal(b.visiting,1);
quiet();wake();assert.equal(b.visiting,0);
send(b,'visit',{to:1});assert.equal(b.visiting,1);
b.v=2;b.gone=true;quiet();b.gone=false;wake();assert.equal(b.visiting,0);
b.v=1;send(b,'visit',{to:1});assert.equal(b.visiting,1);
send(a,'close');assert.equal(b.visiting,0);
a.ride=2;a.speed=0;send(b,'board',{to:1});assert(!b.driver);
send(a,'seat');send(b,'board',{to:1});assert.equal(work.passenger(b),a);
Object.assign(c,{x:a.x,z:a.z});send(c,'board',{to:1});assert(!c.driver);
a.v=5;work.moved(a,1,2);assert.equal(work.passenger(b).v,5);
a.ride=0;work.moved(a,5,2);assert(!b.driver);
// Waking after a quiet connection must not replay a previous action.
send(a,'share',{home:[1,0,1,0]});
const lastSeq=a.workSeq;
work.remove(a);send(a,'sync');assert(a.work&&!a.home);
send(a,'share',{home:[1,0,1,0],seq:lastSeq});assert(!a.home);
send(a,'photo',{pixels:'x'});assert(!work.state().album.length);
for(let i=0;i<10;i++){now+=5200;send(a,'photo',{pixels:shot});}
assert.equal(work.state().album.length,8);
assert(!JSON.stringify(work.state()).includes(shot));
send(b,'remove',{id:10});send(b,'view',{id:10});assert.equal(b.last.pixels,shot);
send(a,'remove',{id:10});assert.equal(work.state().album.length,7);
work.remove(a,true);assert.equal(work.state().album.length,0);
room.phase='play';send(b,'photo',{pixels:shot});assert(!work.state().album.length);
console.log('ok   bounded room state, crop partners, gifts, construction, timed fishing, dance, consent, cleanup and photo ownership');
