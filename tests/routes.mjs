import assert from 'node:assert/strict';
import {crossesScenery,hillSupport,hillWalk,routeState,nextStop,exchange,nextSceneryStep} from '../public/routes.js';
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

// A slow paint must not hold up the village or run a build step twice.
for(const first of ['frame','timer','hidden']){
  let frame,timer,steps=0;
  const clock={
    document:{hidden:first==='hidden'},
    requestAnimationFrame(f){frame=f;return 1;},
    cancelAnimationFrame(id){assert.equal(id,1);frame=null;},
    setTimeout(f,ms){assert.equal(ms,80);timer=f;return 2;},
    clearTimeout(id){assert.equal(id,2);timer=null;}
  };
  nextSceneryStep(()=>++steps,clock);
  if(first==='frame'){frame();assert.equal(timer,null);}
  else {
    timer();
    if(first==='hidden'){assert.equal(steps,0);clock.document.hidden=false;frame();}
    else assert.equal(frame,null);
  }
  assert.equal(steps,1);
}
console.log('OK village scenery advances once per step on fast frames, stalled frames and resume');

for (const [x,z,level,west] of [[-1.2,-19,1,false],[-.5,-24,2,false],[-16.5,0,1,true]]) {
  for(let i=0;i<5;i++){
    const d=1.35-i*.3;
    const p={x:x+(west?d:0),y:(level-1)*1.1,z:z+(west?0:d),
      set(x,y,z){Object.assign(this,{x,y,z});}};
    hillWalk(p,0);
    const y=hillSupport(p.x,p.z,p.y);
    assert(Math.abs(y-((level-1)*1.1+.22*(i+1)))<1e-6);
    assert(Math.abs(y-p.y-.11)<1e-6);
  }
}
assert.equal(hillSupport(5,-18,0),0);
console.log('OK soles follow all fifteen treads without moving the controller off its incline');

// Nearer than the old first camera sample. Reversing direction, running
// parallel and looking below the canopy must all obey the same bounds.
const rack={walls:[[-7.5,-3,2.65,.15,3]],roofs:[[0,1,2,1,3,5]]};
const at=(x,z,y=0)=>({x,y,z:z-840});
assert(crossesScenery(rack,-840,at(-5.902,-3.752),at(-7.485,1.129,3.242)));
assert(crossesScenery(rack,-840,at(-7,-2.5),at(-7,-8,2)));
assert(!crossesScenery(rack,-840,at(-7,-2.5),at(-9,-2.5,2)));
assert(!crossesScenery(rack,-840,at(0,-1),at(0,3,2)));
assert(crossesScenery(rack,-840,at(0,1),at(0,1,6)));
assert(!crossesScenery(rack,-840,at(0,1,4),at(0,1,6)));
console.log('ok   continuous camera clearance at thin racks and above and below canopies');
