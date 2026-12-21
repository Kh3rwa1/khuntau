import assert from 'node:assert/strict';
import { events, nextEvent, settleEvent, villageEvents } from '../public/events.js';
import { readFarm, dayNo } from '../public/farm.js';
import { offer } from '../public/economy.js';

const at=d=>new Date(2026,2,d,12).getTime();
const shelves=[5,5,5], storm={rain:.8}, oldBond={day:dayNo(at(1)),hearts:3,ready:true,done:1,dog:1};
const close={bonds:{gogo:oldBond}};
const choose=(meta={},stock=shelves,weather={})=>nextEvent(meta,stock,weather,at(1));
assert.equal(choose().kind,'fair');
assert.equal(choose(close).kind,'wedding');
assert.equal(choose(close,[9,12,5]).kind,'fair');
assert.equal(choose({events:{...choose(close),level:1e9}}).level,0);
assert.equal(choose({family:{bini:{stage:'done'}}}).kind,'wedding');
assert.equal(choose({},[1,8,2]).kind,'failure');
assert.equal(choose(close,shelves,{temp:36}).kind,'failure');
assert.equal(choose(close,shelves,{active:false,rain:1}).kind,'wedding');
assert.equal(choose(close,shelves,storm).sky,'wet');
assert.equal(choose({events:{day:88,kind:'bad'}}).kind,'fair');
const meta={...close};
for(let d=1;d<=20;d+=4){
  const cycle=new Set();
  for(let n=d;n<d+4;n++){
    const e=nextEvent(meta,shelves,storm,at(n));
    assert.notEqual(e.kind,meta.events?.kind);
    cycle.add(e.kind);
    meta.events=JSON.parse(JSON.stringify(e));
    assert.deepEqual(nextEvent(meta,[0,0,0],{},at(n)),e);
    assert.deepEqual(nextEvent(meta,shelves,{},at(n-1)),e);
    assert.deepEqual(nextEvent(meta,shelves,{},at(n-10)),{...e,day:dayNo(at(n-10))});
  }
  assert.equal(cycle.size,4);
}
console.log('ok   rain, heat, shortages, friendships and rotation with no repeated day on reload or rewind');

for(const [kind,{host,crop}] of Object.entries(events)){
  const e={...choose(),kind}, m={events:e,bonds:{[host]:oldBond}}, f=readFarm({stock:[1,1,1],coins:7},at(1));
  const original=JSON.stringify([m,f]);
  assert.equal(settleEvent(m,f,'work',at(1)),undefined);
  assert.equal(settleEvent(m,f,'give',at(2)),undefined);
  assert.equal(settleEvent(m,f,'unknown',at(1)),undefined);
  assert.equal(settleEvent(m,{...f,coins:1e9},'give',at(1)),undefined);
  assert.equal(settleEvent(m,{...f,stock:[0,0,0]},'give',at(1)),undefined);
  const r=settleEvent(m,f,'give',at(1));
  assert.equal(r.stock[crop],0);
  assert.equal(r.stock.reduce((a,b)=>a+b),2);
  assert.deepEqual(r.bonds[host],{...oldBond,hearts:4});
  assert.equal(r.event.level,Number(kind==='project'));
  assert.equal(r.event.added,kind==='failure'?3:0);
  assert.equal(settleEvent({events:r.event},f,'give',at(1)),undefined);
  assert.equal(JSON.stringify([m,f]),original);
  const work=settleEvent({events:{...e,helper:3,work:true}},f,'work',at(1));
  assert.equal(work.coins,14);
  assert.deepEqual(work.stock,f.stock);
}
for(let level=0;level<=3;level++){
  const prev={...choose(),kind:'project',day:dayNo(at(0)),level,bag:8};
  assert.equal(choose({events:prev},shelves,storm).taken,3-level);
}
const project={...choose(),kind:'project',work:true}, budget=readFarm({coins:10},at(1));
const stand=settleEvent({events:project},budget,'work',at(1),'water');
assert.equal(stand.event.water,true);
assert.equal(stand.event.level,0);
for(const kind of ['wedding','fair','project','failure']){
  const e={...stand.event,done:false,kind};
  const result=settleEvent({events:e},budget,'work',at(1));
  assert.equal(result.coins,kind==='wedding'||kind==='fair'?17:15);
  assert.equal(result.event.level,Number(kind==='project'));
}
const full=settleEvent({events:{...project,level:3}},budget,'work',at(1));
assert.equal(full.event.level,3);
assert.equal(full.event.water,true);
assert.equal(nextEvent({events:full.event},shelves,storm,at(2)).water,true);
console.log('ok   both ways to help, prices, heart and quest preservation, granary protection and one claim per day');

// Use the actual calendar with a fake display. A blocked write must roll back
// both the daily withdrawal and the event record. A quote stays frozen.
const f=readFarm({market:{stock:[5,7,4]}});
let fail=true,backups=0,painted=0;
const C={meta:{bonds:{mala:oldBond}},game:{p:{pos:{distanceToSquared:()=>9999}}},weather:storm,
  saveMeta:()=>!fail,backupProgress(){backups++;}};
const farm={sites:[],state:()=>f,extend(){},paintMarket(){painted++;},ui:{open:false}};
const S={mode:'walk'};
const api=villageEvents(C,S,farm,{tr:x=>x,hint(){}});
const real=Date.now;
try{
  let now=at(1);
  Date.now=()=>now;
  api.update(false);
  assert.equal(C.meta.events,undefined);
  assert.equal(f.market.stock[0],5);
  fail=false;farm.ui.open=true;now+=3000;api.update(false);
  assert.equal(C.meta.events,undefined);
  farm.ui.open=false;C.weather.checking=true;now+=3000;api.update(false);
  assert.equal(C.meta.events,undefined);
  C.weather.checking=false;now+=3000;api.update(false);
  assert.equal(f.market.stock[0],2);
  assert.equal(offer(f.market,0,1).unit,4);
  assert.equal(api.shift(true),'field');
  assert.equal(api.shift(false),'stall');
  const r={i:2,spot:{kind:'field'}};
  api.arrive({...r,meet:{}},true);api.arrive({...r,load:'rice'},true);
  api.arrive({...r,spot:{kind:'door'}},true);
  assert(!C.meta.events.helper);
  api.arrive(r,true);api.arrive({...r,i:3},true);
  assert.equal(C.meta.events.helper,2);
  assert.equal(api.shift(true),undefined);
  api.deed('scale');assert(!C.meta.events.work);
  fail=true;api.deed('paddy');assert(!C.meta.events.work);
  fail=false;api.deed('paddy');assert(C.meta.events.work);
  assert.equal(backups,3);
  assert.equal(painted,1);
  const result=settleEvent(C.meta,f,'work');
  C.meta.events=result.event;
  now=at(4);api.update(false);
  assert.equal(C.meta.events.kind,'project');
  assert.equal(api.line('mala'),events.failure.memory);
  assert.equal(api.shift(true),'pump');
  assert.equal(painted,2);
}finally{Date.now=real;}
console.log('ok   failed saves, market holds, NPC arrivals, on-task work, memory and no offline catch-up cost');
