import assert from 'node:assert/strict';
import { hillWalk } from '../public/routes.js';
import { homes } from '../public/visits.js';

const names=Object.values(homes).flat().map(([name])=>name);
assert.equal(new Set(names).size,24);
assert.deepEqual(Object.values(homes).map(h=>h.length),[8,5,11]);

// Exercise the ramps one small step at a time, at the village's world offset.
// A player must be able to turn on either landing, but cannot walk through
// the retaining wall or fall down the side of a terrace.
const offset=-840;
const p={set(x,y,z){Object.assign(this,{x,y,z});}};
function walk(x,z,y){
  for(let i=0;i<400;i++){
    const dx=x-p.x,dz=offset+z-p.z,d=Math.hypot(dx,dz);
    if(d<.08)break;
    const prev=p.y;
    p.x+=.08*dx/d;p.z+=.08*dz/d;
    hillWalk(p,offset);
    assert(Math.abs(p.y-prev)<.07,'no sudden change of elevation');
  }
  assert(Math.hypot(x-p.x,offset+z-p.z)<.09,'cannot reach '+[x,z]);
  assert.equal(p.y,y);
}
p.set(-1.2,0,offset-16);
walk(-1.2,-19.7,1.1);
walk(-7.5,-19.7,1.1);
p.z=offset-18.98;hillWalk(p,offset);
assert(p.z<offset-19 && p.y===1.1);
walk(6.5,-19.7,1.1);
walk(-.5,-19.7,1.1);
walk(-.5,-25,2.2);
walk(-.5,-20,1.1);
walk(-1.2,-20,1.1);
walk(-1.2,-17,0);
p.set(5,0,offset-19.1);hillWalk(p,offset);
assert(p.z>offset-19 && p.y===0);

p.set(-13.6,0,offset);
walk(-17.4,0,1.1);
walk(-17.4,-5.5,1.1);
walk(-17.4,5.2,1.1);
walk(-17.4,0,1.1);
walk(-14,0,0);
p.set(-16.6,0,offset+2);hillWalk(p,offset);
assert(p.x>-16.5 && p.y===0);
console.log('OK neighbouring houses and all five terrace approaches, up and back down');
