// Collision invariants shared by the solo game and the room.
import assert from 'node:assert/strict';
import {clearPost, postTravel} from '../public/impacts.js';
import {bikeContact, preparePhysics, riderRig, tipRig} from '../public/ride-physics.js';

const same = (a,b,eps=1e-6) => assert.ok(Math.abs(a-b)<eps, a+' vs '+b);
for (let i=0;i<32;i++) {
  const yaw=i*Math.PI/16, x=Math.sin(yaw), z=Math.cos(yaw);
  for (const dt of [1/120,1/60,1/30,1/15,.6]) {
    const p={x:-5*x,z:-5*z};
    for (let t=0;t<1;t+=dt) {
      const travel=postTravel(p,x,z,18*dt);
      p.x+=x*travel; p.z+=z*travel;
      if (travel<18*dt) break;
    }
    same(p.x,-1.81*x); same(p.z,-1.81*z);
    same(postTravel(p,-x,-z,.7),.7); // free to pull away
    same(postTravel(p,x,z,.7),0); // a feint can't go any farther
  }
  for (const d of [-1.4,-1,-.6,0,.3,1.3]) {
    const p={x:0,z:d};
    clearPost(p,yaw);
    const t=Math.max(-.83, Math.min(1.12,-(p.x*x+p.z*z)));
    assert.ok(Math.hypot(p.x+x*t,p.z+z*t)>=.69-1e-6);
  }
}
same(postTravel({x:.7,z:-4},0,1,9),9);
same(postTravel({x:.5,z:-4},0,1,9),4-1.12-Math.sqrt(.69**2-.5**2));
console.log('ok   charges, feints, turns and glancing passes at the post, including a 600 ms frame');

function contacts() {
  for (let i=0;i<400;i++) {
    const a=i*Math.PI/200, x=Math.sin(a), z=Math.cos(a);
    for (const [other,dist] of [[a,2.08],[a+Math.PI,2.08],[a+Math.PI/2,1.39]]) {
      const contact=d=>bikeContact(34-d*x,-332-d*z,a,34,-332,other);
      assert.equal(contact(dist+.01),null);
      const c=contact(dist-.08);
      same(c.depth,.08,1e-4); same(c.x,-x,.001); same(c.z,-z,.001);
    }
  }
}
contacts();
assert.equal(tipRig(1,10),null);
assert.ok(await preparePhysics());
contacts();
console.log('ok   broadside, rear and head-on contacts before and after loading Rapier');
for (const side of [-1,1]) {
  let first;
  for (const fps of [15,30,60,120]) {
    const r=riderRig(11,side), b=tipRig(side,11);
    let peak=0;
    for(let frame=1;frame<fps*.75;frame++){
      const t=frame/fps;
      r.sample(t); b.sample(t);
      assert.equal(r.angles.length,9);
      assert.ok(r.angles.every(a=>Number.isFinite(a) && Math.abs(a)<=.85));
      peak=Math.max(peak,...r.angles.map(Math.abs));
    }
    b.sample(.75);
    const roll=side*b.angles[0];
    assert.ok(roll>1.2 && roll<1.37);
    same(roll,first??=roll);
    assert.ok(peak>.05);
    r.free(); b.free();
  }
}
console.log('ok   both sides settle, rider joints respond and stay within limits at 15–120 FPS');

import {landingPath} from '../public/rides.js';
{
  const p={pos:{x:0,z:0},yaw:0};
  // The far side of a fence would be clear if only the end were tested.
  const safe=landingPath(p,1,(x,z)=>x<.3 || x>.7);
  assert(safe.x<0 && Math.abs(safe.z)<.001);
  assert.equal(landingPath(p,-1,()=>false),undefined);
  for(let i=0;i<32;i++)for(const side of [-1,1]){
    p.yaw=i*Math.PI/16;
    const to=landingPath(p,side,()=>true);
    same(to.x,1.12*Math.cos(p.yaw)*side);
    same(to.z,-1.12*Math.sin(p.yaw)*side);
  }
  console.log('ok   dismount crosses no fence, with fallback for either side and no free landing');
}
