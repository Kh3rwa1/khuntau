// A two-walker village on a budget device. Use the real grid and the
// normal scheduler, with no player commands to launch jobs or visits.
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three/build/three.module.min.js';
import { initRoutines } from '../public/routines.js';
import { readMarket, marketVisit } from '../public/economy.js';

let subtitle;
globalThis.innerWidth = 780;
globalThis.innerHeight = 390;
const camera = new THREE.PerspectiveCamera(60, 2, .1, 100);
camera.position.set(16, 2, 8);
camera.updateMatrixWorld();
globalThis.document = {
  createElement: () => ({
    style: {}, offsetWidth: 160, setAttribute() {}, classList: { add() {} }, children: [],
    replaceChildren(...items) { this.children = items; },
    append(item) { this.children.push(item); }
  }),
  body: { appendChild(el) { if (el.id === 'villSay') subtitle = el; } }, head: { appendChild() {} }
};
const houses = Array.from({length:9},(_,i)=>{
  const a = i*2*Math.PI/9+.35;
  return {x:24*Math.cos(a),z:24*Math.sin(a),w:5,d:4,rot:-Math.PI/2-a};
});
const dancers = Array.from({length:4},(_,i)=>{
  const sBase = new THREE.Vector3(i*.85,0,-18);
  return { root:{scale:{x:.52},visible:true},wrap:{visible:true,position:sBase.clone(),rotation:{y:0}},
    actions:{},sBase,sYaw:0,play(name){this.curName=name;} };
});
const p = {pos: new THREE.Vector3(0,0,0)};
const weather = {active:true,hour:8,rain:0};
const S = {mode:'walk',on:true};
const places = {pond:[-24,-8,3], hard:[],soft:[],lanes:[],softLanes:[],tight:[],talk:[13,11],akhra:[3,-19]};
const routine = {S, W:{gR:{},rides:{fleet:[]},drumStand:{x:5,z:-20}},dancers,dance:{energy:0},
  fences:()=>[],places:()=>places};
const turnTo = (a,b,s,dt) => a+THREE.MathUtils.clamp(Math.atan2(Math.sin(b-a),Math.cos(b-a)),-s*dt,s*dt);
const village = initRoutines({ THREE, camera, turnTo, game:{p,b:{pos:{x:0,z:0}}}, QUALITY:0,
  houses,props:[],perf:{},weather,story:()=>({routine,tr:s=>s}),pose(){},sfx:{near:()=>0},
  $:()=>null,market:{produce:true,B:(x,z)=>[x-4,-22-z]} });
const D=village.debug;
const market=readMarket(null), visits=[];
routine.W.farm={
  state:()=>({market}),
  visitMarket(delivery){visits.push(delivery);marketVisit(market,delivery);}
};
Object.assign(D.dbg,{hold:true,all:true,cool:1e9});
let seed=43;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
village.update(0,true);
assert.equal(visits.length,0);
assert.equal(D.part(),'morning');
assert.equal(new Set(D.R.map(r=>r.home.house)).size,2);
const delivered = new Set(), hosts = new Set(), speakers = new Set();
let arrivals=0;
for(let frame=0;frame<30000;frame++){
  if(frame===12000)weather.hour=18;
  const heading=D.R.filter(r=>r.st==='go'&&r.spot?.kind==='stall');
  D.step(.05);
  for(const r of heading)if(r.st==='do'&&r.spot?.kind==='stall'){
    assert.equal(visits[arrivals++],r.load==='rice');
  }
  assert.equal(visits.length,arrivals);
  for(const r of D.R) {
    if(r.spot)assert.equal(r.spot.by,r);
    if(r.load && r.st==='do'){
      if(r.load==='water')assert.equal(r.spot,r.home);
      else assert.equal(r.spot.kind,'stall');
      delivered.add(r.load);
    }
    const v=r.visit;
    if(!v?.start || v.host!==r)continue;
    assert.equal(v.guest.visit,v);
    assert(!(v.host.speaking && v.guest.speaking));
    if(v.host.speaking)assert(v.guest.listening);
    if(v.guest.speaking)assert(v.host.listening);
    assert.equal(r.spot,r.home);
    assert.equal(v.guest.spot,r.home.mate);
    assert.notEqual(v.guest.home.house,r.home.house);
    assert(Math.hypot(v.guest.x-r.x,v.guest.z-r.z)<1.9);
    if(v.turn>=0)speakers.add(v.speaker===v.host?'host':'guest');
    hosts.add(r.i);
  }
  if(frame>12000 && D.R[0].visit?.start && speakers.size===2 && hosts.size===2 && delivered.size===2)break;
}
assert.equal(D.part(),'evening');
assert.deepEqual(delivered,new Set(['rice','water']));
assert.deepEqual(speakers,new Set(['host','guest']));
assert.equal(hosts.size,2);
assert(D.R[0].visit?.start);
assert(visits.includes(true) && visits.includes(false));
assert.deepEqual(market.supplied,[0,0,0]);
console.log('ok   one stock change per market arrival, no credit for other villagers’ deliveries');
console.log('ok   workers finish both deliveries, visit each other and take turns speaking');
weather.rain=1;
D.step(.05);
assert(D.R.every(r=>!r.visit && !r.load && !r.talk));
for(let i=0;i<1800;i++)D.step(.05);
assert(D.R.every(r=>r.spot?.kind==='eave' && r.st==='do'));
weather.rain=0;
for(let i=0;i<200;i++)D.step(.05);
assert(!D.wet && D.R.every(r=>r.spot?.kind!=='eave'));
village.update(.05,false);
assert(D.spots.every(s=>!s.by));
console.log('ok   sudden rain interrupts a visit, then routines resume and release their places');

// Use the same scheduler and real grid with an invitation pending.
import { villageFriends } from '../public/friendships.js';
const meta={bonds:{walker2:{hearts:1}}};
const friends=villageFriends({meta,game:{p},saveMeta:()=>true,backupProgress(){}},S,{
  dancers:()=>dancers,tr:s=>s,hint(){},pop(){}
});
routine.W.errands={friends};
weather.hour=8;
village.update(.05,true);
const [person,other]=D.R;
function until(test) {
  for(let i=0;i<18000;i++){if(test())return;D.step(.05);}
  assert.fail('person did not reach destination: '+person.spot?.kind);
}
until(()=>person.load && person.st==='go');
const load=person.load, destination=person.spot;
friends.people.invite(person);
assert.equal(person.load,load);
assert.equal(person.spot,destination);
until(()=>person.st==='do' && person.load===load);
assert(!person.meet.waiting);
weather.rain=1;
until(()=>person.st==='do' && person.spot?.kind==='eave');
assert(person.meet && !person.meet.waiting);
weather.rain=0;
until(()=>person.meet?.waiting);
assert.equal(person.spot.kind,'stall');
assert.equal(person.st,'do');
friends.people.conversation(person).finish();
assert.equal(meta.bonds.walker2.hearts,3);
assert.equal(person.meet,null);
until(()=>person.visit?.start);
const visit=person.visit;
until(()=>!person.visit);
assert(visit.start && person.pal===other.i && other.pal===person.i);
assert.equal(D.chooseActivity('',.5,'pump'),'pump');
console.log('ok   delivery before meeting, rain delay, meet at the market and remember a completed visit');

// The team reaches a walker before the axle. At 3.4 m/s the axle
// alone would not prompt a reaction until roughly a second later.
Object.assign(person,{x:16,z:0,yaw:0,st:'do',tm:30,rx:0,gr:0,ph:0});
const target=person.spot;
p.pos.set(9,0,-.25);p.vel=new THREE.Vector3(3.4,0,0);
routine.W.outdoors={mode:'cart',cartBodies(visit){
  for(const dx of [-.25,1.22,2.64])visit(p.pos.x+dx,p.pos.z,1.12);
}};
D.step(.05);
assert(person.rx>0 && person.rxT>1);
assert(!subtitle.hidden && !subtitle.style.transform.includes('NaN'));
assert.equal(subtitle.children[0].lang, 'sat');
assert(subtitle.children[0].textContent && subtitle.children[0].textContent === D.dbg.sat);
assert.equal(D.dbg.by, person.i);
for(let i=0;i<23;i++){
  p.pos.addScaledVector(p.vel,.05);
  D.step(.05);
  assert(!D.solid(person.x,person.z));
}
assert(person.z>1.4 && !person.hop);
p.pos.set(25,0,-.25);p.vel.set(0,0,0);
for(let i=0;i<20;i++)D.step(.05);
assert(person.rx<=0 && person.spot===target);
console.log('ok   a pedestrian yields to the oxen, keeps both feet down and resumes the same task');

// Both villagers choose their own path. Only the one at the lever can move it.
delete routine.W.outdoors;
delete routine.W.errands;
p.pos.set(0,0,0);
let stroke=null;
routine.pumpStroke=value=>{stroke=value;return value!=null;};
function waterRun(){
  village.update(0,false);
  village.update(0,true);
  for(const r of D.R){
    D.toLine(r);
    Object.assign(r,{last:'',shift:Infinity,interest:null,st:'do',rx:0,gr:0});
    r.c.rt=true;
  }
  const spots=D.spots.filter(s=>s.kind==='pump');
  for(const [i,r] of D.R.entries()){
    Object.assign(r,{x:spots[i].x,z:spots[i].z});
    if(i===0)r.interest='pump';
    D.next(r);
  }
  assert(person.waterRun && person.waterRun===other.waterRun);
  assert.notEqual(person.spot,other.spot);
  until(()=>person.waterRun?.started && stroke!=null);
  assert.equal(D.R.filter(r=>r.pumping).length,1);
  assert(D.R.find(r=>r.pumping).spot.handle);
}
waterRun();
const firstStroke=stroke;
for(let i=0;i<9;i++)D.step(.05);
assert(Math.abs(firstStroke-stroke)>.5);
until(()=>D.R.every(r=>r.load==='water' && r.st==='go'));
assert(D.R.every(r=>!r.waterRun && r.spot===r.home));
assert.equal(stroke,null);
waterRun();
weather.rain=1;
D.step(.05);
assert(D.R.every(r=>!r.waterRun && !r.pumping && r.wetMode));
assert.equal(stroke,null);
console.log('ok   shared water runs, one moving handle, separate trips home and cancellation in rain');

weather.rain=0;
for(let i=0;i<60;i++)D.step(.05);
for(const [i,r] of D.R.entries()){
  D.toLine(r);
  r.c.rt=true;
  const dir=i ? -1:1;
  Object.assign(r,{x:16,z:-2*dir,yaw:i ? Math.PI:0,n:1,k:0,st:'go',sp:1.08,
    whole:true,mt:0,wait:0,nextLook:0,ghost:0});
  r.path.set([16,4*dir]);
}
const nods=[];
for(let t=0;t<20;t++){
  D.step(.05);
  for(const [i,r] of D.R.entries())if(r.nod>.08 && nods[i]==null)nods[i]=t;
}
assert(nods[0]<nods[1] && D.R.every(r=>r.v>0 && r.st==='go' && r.k===0));
assert.equal(person.path[1],4);
assert.equal(other.path[1],-4);
S.dlg={};
D.step(.05);
assert(D.R.every(r=>!r.glance && !r.speaking));
console.log('ok   two walkers nod a beat apart without stopping or changing course');

// A former supper guest plans a trip without a menu tap. Let the real
// scheduler finish its other jobs, then follow the route through rain.
{
  S.dlg=null; weather.rain=0; weather.hour=12;
  village.update(.05,false);
  const meta={bonds:{walker2:{hearts:2,met:'stall'}}};
  const guest=villageFriends({meta,game:{p},saveMeta:()=>true,backupProgress(){}},S,{
    dancers:()=>dancers,tr:s=>s,hint(){},pop(){},
    suppers:{previousMeal:i=>i===2?{day:1,played:true}:undefined}
  });
  routine.W.errands={friends:guest};
  village.update(.05,true);
  until(()=>person.meet?.mealDay===1);
  assert.equal(person.meet.kind,'watch');
  assert(!person.load && !person.visit && !person.meet.waiting);
  weather.rain=1;
  until(()=>person.wetMode && person.st==='do');
  assert.equal(person.spot.kind,'eave');
  assert(!person.meet.waiting && !meta.bonds.walker2.returned);
  weather.rain=0;
  until(()=>person.meet?.waiting);
  assert.equal(person.spot.kind,'watch');
  const trip=guest.people.conversation(person);
  assert.match(trip.line,/dust/);
  trip.finish();
  assert.equal(meta.bonds.walker2.returned,1);
  assert(!person.meet);
  console.log('ok   a past guest makes a plan, shelters, resumes and remembers the meeting');
}
