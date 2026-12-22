import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';
import {credentials,villageBook} from '../src/kept-village.js';
import {DatabaseSync} from 'node:sqlite';
import {together} from '../src/together.js';

// A cold Durable Object must be able to reopen the same database. Use real
// SQLite here to advance the expiry clock without a month-long test.
{
  const db=new DatabaseSync(':memory:');
  let alarm;
  const ctx={waitUntil(){},storage:{
    transactionSync:fn=>fn(),
    setAlarm(t){alarm=t;},
    sql:{exec(query,...params){
      const rows=db.prepare(query).all(...params);
      return {one:()=>rows[0],toArray:()=>rows};
    }}
  }};
  const book=villageBook(ctx);
  book.build('shelter',2,'owner');
  for(let i=0;i<10;i++)book.add('owner','Biru',String(i));
  const reopened=villageBook(ctx);
  assert.equal(reopened.photos().length,8);assert.equal(reopened.photos()[0].pixels,'9');
  assert.equal(reopened.buildings()[0].stage,2);
  assert(alarm-Date.now()>29*86400000);
  assert(!reopened.expire(alarm-1));
  // A connection outliving the alarm cannot see a photo that just expired.
  const p={id:1,v:1,member:'owner'},messages=[];
  const work=together({book:reopened,players:new Map([[1,p]]),send:(_,m)=>messages.push(m)});
  work.handle(p,{k:'sync'},alarm-1);
  const id=messages.at(-1).album[0].id;
  work.handle(p,{k:'view',seq:1,id},alarm);
  assert.equal(messages.at(-1).jobs.shelter.n,0);
  assert.equal(messages.at(-1).album.length,0);
  assert(!messages.some(m=>m.t==='picture'));
  assert.equal(reopened.photos().length+reopened.buildings().length,0);
  assert(!reopened.expire(alarm+1));
  reopened.build('bench',1,'owner');
  assert(reopened.expire(alarm));
  assert.equal(reopened.buildings().length,0);
  db.close();
  console.log('ok   SQLite reopen, eight-photo limit and scheduled expiry');
}
const random=()=>crypto.randomUUID().replaceAll('-','');
const invite=random(),owner=random(),other=random(),peers=new Set();
assert(!credentials(new Request('https://local/',{headers:{'Sec-WebSocket-Protocol':'sohrai.short.invalid'}})));
async function join(member,link=invite){
  const ws=new WebSocket('ws://127.0.0.1:8787/ws/saved-village','sohrai.'+link+'.'+member);
  const send=m=>ws.send(JSON.stringify(m));
  let seq=0;
  const q={ws,send,do:(k,m={})=>send({t:'work',seq:++seq,k,...m})};
  peers.add(q);
  ws.onmessage=e=>{
    assert(![link,owner,other,member].some(value=>e.data.includes(value)));
    const m=JSON.parse(e.data);q[m.t]=m;
  };
  q.wait=async check=>{
    for(let n=0;n<200;n++){if(q.error)throw q.error;if(check())return;await sleep(50);}
    throw Error('no room update: '+check+' (socket '+ws.readyState+')');
  };
  const receive=ws.onmessage;ws.onmessage=e=>{try{receive(e);}catch(e){q.error=e;}};
  await q.wait(()=>q.welcome);
  send({t:'hello',name:'Mina'});send({t:'p',x:27,z:7,v:1});q.do('sync');
  await q.wait(()=>q.work?.kept);
  assert.equal(q.roster.open,false);
  return q;
}
async function leaveAll(){
  for(const q of peers){if(q.ws.readyState===1){q.send({t:'bye'});q.ws.close();}}
  await Promise.all([...peers].map(q=>q.wait(()=>q.ws.readyState===3)));
  peers.clear();await sleep(250);
}
try {
  const a=await join(owner),b=await join(other);
  a.do('build',{project:'bench'});await b.wait(()=>b.work.jobs.bench.n===1);
  b.do('build',{project:'bench'});await a.wait(()=>a.work.jobs.bench.n===2);
  a.do('photo',{pixels:'A'.repeat(31104)});await b.wait(()=>b.work.album.length===1);
  const id=b.work.album[0].id;
  assert(!b.work.album[0].mine);
  a.send({t:'start'});await a.wait(()=>a.s?.ph==='play');
  await leaveAll();
  const c=await join(other);
  assert.equal(c.work.jobs.bench.n,2);assert.equal(c.work.album.length,1);
  c.do('build',{project:'bench'});await c.wait(()=>c.work.note==='retry');
  assert.equal(c.work.jobs.bench.n,2);
  c.do('remove',{id});c.do('view',{id});
  await c.wait(()=>c.picture);assert.equal(c.picture.pixels,'A'.repeat(31104));
  const d=await join(owner);
  assert(d.work.album[0].mine);assert.equal(d.work.album[0].caption,'Mina');
  d.do('build',{project:'bench'});await c.wait(()=>c.work.jobs.bench.n===3);
  d.do('remove',{id});await c.wait(()=>c.work.album.length===0);
  await leaveAll();
  const e=await join(owner);
  assert.equal(e.work.album.length,0);assert.equal(e.work.jobs.bench.n,3);
  const isolated=await join(other,random());assert.equal(isolated.work.jobs.bench.n,0);
  console.log('ok   saved villages survive rounds and empty rooms, enforce turns, isolate invitations and preserve photo ownership');
}finally{await leaveAll();}
