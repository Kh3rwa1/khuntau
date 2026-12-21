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
assert.match(visit('mala'), /I’m Dumni/);
assert.match(visit('bini'), /little beaks/i);
friends.event('scale');
friends.event('dance');
assert(!C.meta.bonds.bini.ready && !C.meta.bonds.gogo.ready);
friends.event('water', 1);
reload();
assert(C.meta.bonds.mala.ready);
assert.match(visit('mala'), /Every drop.*other one/);
assert.equal(rank, 'Dumni · Friend');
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
assert.equal(rank, 'Dumni · Close friend');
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

// News travels from an eyewitness to a visitor, never to the entire cast.
const walkers=[2,3,4].map(i=>{
  const c={rt:true}; c.rtRec={i,c,x:i===2?4:10,z:0,st:'do',tm:10,shown:true,spot:{kind:'watch'}};
  return c;
});
function meetPeople(){
  reload();
  C.game={p:{pos:{x:0,z:0}}};
  friends=villageFriends(C,{},{
    dancers:()=>walkers,tr:s=>s,pop(){},hint(t){lastHint=t;}
  });
  return friends.people;
}
let people=meetPeople();
const [salge,supai,salkhan]=walkers.map(c=>c.rtRec);
assert.match(people.remember(2),/rice/);
assert.equal(people.conversation(salge,now).who,'Salge');
friends.event('grain');
assert.equal(C.meta.bonds.walker2.saw,'grain');
assert.equal(salge.interest,'stall');
assert.equal(C.meta.bonds.walker3,undefined);
const beforeVisit=disk;
people.exchange(salge,supai);
assert.equal(disk,beforeVisit);
assert.equal(supai.news,'grain');
assert.equal(salkhan.news,undefined);
const chat=people.conversation(supai,now);
assert.match(chat.line,/Someone told me/);
assert.equal(disk,beforeVisit);
chat.finish();
assert.equal(C.meta.bonds.walker3.hearts,1);
people=meetPeople();
assert.equal(people.pal(3),2);
assert.equal(C.meta.bonds.walker3.heard,'grain');
people.invite(supai);
assert(supai.meet.waiting);
fail=true;
people.conversation(supai,now).finish();
assert.equal(C.meta.bonds.walker3.hearts,1);
assert(supai.meet);
fail=false;
people.conversation(supai,now).finish();
assert.equal(supai.meet,null);
assert.equal(C.meta.bonds.walker3.hearts,2);
assert.equal(C.meta.bonds.walker3.met,'watch');
for(const t of [now,now-day,now+day,now+2*day,now+3*day]){
  people.invite(supai);
  people.conversation(supai,t).finish();
  assert.equal(C.meta.bonds.walker3.hearts,t<=now?2:t===now+day?4:5);
}
people.invite(supai);
assert.equal(supai.meet.patience,75);
people.stop();
assert.equal(supai.meet,null);
C.meta.bonds.walker4={saw:'constructor',last:[],met:'__proto__',hearts:Infinity,pal:5555};
assert.equal(people.remember(4),null);
assert.equal(people.pal(4),undefined);
assert.equal(people.conversation(salkhan).who,'Salkhan');
console.log('ok   local witnesses, shared news, saved visits, daily caps, retry and longer waits for friends');

// A greeting can lead to a walk, an outing, or a rain check. Save only
// the choice, never actors or pending UI. One walk and one reply per day.
now+=8*day;
C.meta.bonds.walker2={hearts:3};
C.meta.bonds.walker3={hearts:4};
Object.assign(salge,{st:'do',spot:{kind:'watch'},gr:0,rx:0,news:null});
assert.match(people.propose(salge,now),/seeds/);
const invitation=people.conversation(salge,now);
assert.equal(invitation.canWalk,true);
assert.equal(invitation.offer,salge.offer);
invitation.finish();
fail=true;
assert(!people.respond(salge,invitation.offer,'walk',now));
assert(!salge.follow && salge.offer);
fail=false;
assert(people.respond(salge,invitation.offer,'walk',now));
assert(salge.follow);
assert(!people.respond(salge,invitation.offer,'later',now));
assert(people.accompany(supai));
assert(!salge.follow && supai.follow);
people.stop();
assert(!supai.follow);
people=meetPeople();
assert(!people.propose(salge,now));
assert(!people.propose(salge,now-day));
now+=2*day;
assert.match(people.conversation(salge,now).line,/walking/);
people.propose(salge,now);
assert(people.respond(salge,salge.offer,'later',now));
assert(!salge.meet);
people=meetPeople();
now+=day;
assert.match(people.conversation(salge,now).line,/another day/);
for(const busy of ['visit','load','wetMode','talk','want']){
  salge[busy]=true;
  assert(!people.propose(salge,now));
  assert(!people.accompany(salge));
  salge[busy]=false;
}
for(let i=0;i<2;i++,now+=day){
  assert(people.propose(salge,now));
  assert(people.respond(salge,salge.offer,'join',now));
  assert.equal(salge.meet.kind,'stall');
  salge.meet.waiting=true;
  const chat=people.conversation(salge,now);
  chat.finish();chat.finish();
  assert.equal(C.meta.bonds.walker2.kept,i+1);
  assert.equal(C.meta.bonds.walker2.hearts,5);
}
people=meetPeople();
assert.match(people.greet(salge),/by heart/);
C.meta.shirt=2;
C.meta.days=4;
C.meta.house={active:['bed','leaf','plain','earth']};
C.meta.family={gogo:{stage:'done',repaired:true}};
for(const pattern of [/peace/,/song/,/festival/,/house/,/colours/]){
  const chat=people.conversation(salge,now);
  assert.match(chat.line,pattern);
  chat.finish();
  people=meetPeople();
}
assert.match(people.conversation(salge,now+day).line,/by heart/);
console.log('ok   invitations, one companion, choices across days, recognitions and kept plans');
