// Both rides on the phone preset, using the real action button and keys.
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import { wheelContact, resetHandling, handleRide, suspension, groundAt } from '../public/rides.js';

for (const speed of [12,-2]) for (const side of [-1,1]) {
  const nz = -.3*Math.sign(speed), nx = side*Math.sqrt(1-nz*nz);
  const scrape = wheelContact(speed,0,nx,nz);
  assert(Math.abs(scrape.force - .3*Math.abs(speed)) < 1e-9);
  assert(scrape.speed/speed > .65 && scrape.speed/speed < 1);
  assert(Math.abs(Math.sin(scrape.turn)*nx + Math.cos(scrape.turn)*nz) < 1e-9);
  const square = wheelContact(speed,0,0,-Math.sign(speed));
  assert.equal(square.force,Math.abs(speed));
  assert(square.speed*speed < 0 && Math.abs(square.speed) <= 1);
}
function bike(motor, speed=0) {
  const v={motor,top:motor?13:8,speed};
  resetHandling(v);
  return v;
}
function run(v,seconds,gas,steer=0,brake=false,wet=0) {
  for(let i=0;i<Math.round(seconds*120);i++)handleRide(v,1/120,gas,steer,brake,wet);
}
for(const motor of [false,true]) {
  const v=bike(motor);
  run(v,.5,1);
  assert(v.speed>1 && v.speed<v.top);
  run(v,2.5,1);
  assert.equal(v.speed,v.top);
  const coast={...v}, straight={...v}, rain={...v};
  run(coast,.25,0);
  run(straight,.25,0,0,true);
  assert(!straight.drifting && straight.speed<coast.speed && coast.speed<v.top);
  run(v,.25,0,1,true);
  run(rain,.25,0,1,true,1);
  assert(v.drifting && v.slip>.2 && v.speed>straight.speed);
  assert(rain.slip>v.slip && rain.speed>v.speed);
  const neutral={...v};
  run(neutral,.1,0);
  run(v,.1,0,-1);
  assert(!v.drifting && Math.abs(v.slip)<Math.abs(neutral.slip));
  run(v,.4,0);
  assert(Math.abs(v.slip)<.01);
  run(v,2,-1);
  assert.equal(v.speed,-2.6);
  run(v,.1,0,1,true);
  assert(!v.drifting && v.slip===0);
  // The same brake dive and rebound at phone and desktop frame rates.
  let reference;
  for(const fps of [20,30,60,120]) {
    const frame=bike(motor);
    frame.accel=-16;
    for(let i=0;i<fps/5;i++)suspension(frame,1/fps,0,0);
    assert(frame.front<0 && frame.rear>0 && frame.load>0);
    reference??=frame.load;
    assert(Math.abs(frame.load-reference)<1e-9);
    frame.accel=0;
    for(let i=0;i<fps;i++)suspension(frame,1/fps,0,0);
    assert(Math.abs(frame.load)<1e-6);
  }
}
assert(Math.abs(groundAt(72,.5,'bridge')-groundAt(72,0,'bridge'))<1e-9);
assert(groundAt(72,.25,'bridge')>groundAt(72,0,'bridge'));
import fs from 'node:fs';
import { check, finish, SW, phoneViewport } from './check.mjs';
fs.mkdirSync('tests/out', {recursive:true});
const browser = await puppeteer.launch({protocolTimeout:180000, args:[...SW,'--no-sandbox','--mute-audio']});
const page = await browser.newPage(), errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) console.log(m.text().slice(0,250)); });
await page.setViewport(phoneViewport);
await page.evaluateOnNewDocument(() => {
  localStorage.setItem('khuntau-story', JSON.stringify({ch:3, w:1, kh:1, painted:[1,1,1], chosen:1, oiled:1, garland:1}));
  localStorage.setItem('khuntau-seen-tips','1');
});
const ev = (f,...args) => page.evaluate(f,...args);
const wait = (f,...args) => page.waitForFunction(f, {timeout:60000},...args);
const shot = name => page.screenshot({path:'tests/out/rides-'+name+'.jpg',quality:80});
const tap = () => ev(() => document.getElementById('actBtn').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})));
async function label(name) {
  try { await wait(n => __k.story.debug.S.label === n, name); }
  catch(e) { console.log(await ev(()=>[__k.story.debug.S.label, __k.game.p.pos.toArray(),__k.game.mode]),errors); throw e; }
  check(true,'action available: '+name);
}
try {
  await page.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
  await wait(()=>window.__k?.life && document.getElementById('startBtn').dataset.village==='ready' && (!window.__k || __k.drawn));
  await ev(()=>document.getElementById('startBtn').click());
  await wait(()=>__k.game.mode==='story' && __k.story.debug.S.lock<=0);
  for(const [i,name] of ['CYCLE','MOTO'].entries()){
    await ev(i=>{
      const d=__k.story.debug,v=d.W.rides.fleet[i],p=__k.game.p;
      p.pos.copy(v.mesh.position); p.vel.set(0,0,0);

    },i);
    await wait(()=>__k.story.debug.S.lock<=0);

    await label(name); await tap(); await label('PARK');
    await ev(()=>{const d=__k.story.debug;d.S.camYaw=__k.game.p.yaw+1.5;d.S.lookT=1e8;d.snapCam()});
    await shot(name);
    const yaw=await ev(()=>__k.game.p.yaw);
    await page.keyboard.down('d');
    await wait(y=>Math.abs(__k.game.p.yaw-y)>.12,yaw);
    await page.keyboard.up('d');
    // Exercise acceleration on a clear stretch, independent of random yard props.
    await ev(()=>{const p=__k.game.p;p.pos.set(0,0,8);p.yaw=Math.PI/2;});
    await page.keyboard.down('w');
    await wait(()=>__k.story.debug.W.rides.current.speed>1.1);
    await page.keyboard.up('w');
    await page.keyboard.down('Space');
    await wait(()=>__k.story.debug.W.rides.current.speed===0);
    await page.keyboard.up('Space');
    check(await ev(()=>!__k.story.debug.S.jy && __k.story.debug.W.rides.current.angle>0),'wheels turn and Space brakes');
    const drift=await ev(()=>{
      const {story,input,game}=__k, rides=story.debug.W.rides, v=rides.current, p=game.p;
      const brake=document.getElementById('jumpBtn');
      p.pos.set(0,0,8); p.yaw=Math.PI/2; v.speed=v.top;
      input.x=1; input.y=0;
      brake.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
      for(let j=0;j<5;j++)rides.drive(.05,true);
      const sideways=p.vel.x*Math.cos(p.yaw)-p.vel.z*Math.sin(p.yaw);
      const sliding=v.drifting && Math.abs(sideways)>.4 && brake.classList.contains('skidding');
      brake.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}));
      input.x=0;
      for(let j=0;j<8;j++)rides.drive(.05,true);
      return {sliding,sideways,caught:!v.drifting && Math.abs(v.slip)<.05 && !brake.classList.contains('skidding')};
    });
    check(drift.sliding && drift.caught,name+' touch brake slides then grips again '+JSON.stringify(drift));
    await page.keyboard.press('e');
    await wait(()=>!__k.story.debug.W.rides.current);
    check(await ev(()=>document.getElementById('jumpBtn').textContent==='JUMP'),'jump restored');
  }
  check(!errors.length && await ev(()=>!__k.story.err),'no browser errors');
} catch(e) {console.log(errors);await shot('failure');await browser.close();throw e;} // as the old finally did: a failure must not leave the browser up
await page.close();

// Riding into things: the speed is lost, the frame shudders, the rider is bucked off the saddle and lands back on it,
// and nothing is taken away. Everything is watched frame by frame on the game's own frames, not on the wall clock.
for (const reduced of [false, true]) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport(phoneViewport);
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }]);
  await page.evaluateOnNewDocument(() => {
    // The ten things to find are seen already: when the layout sends the ride to house 1, it startles the couple there,
    // and the 5 XP for finding them are rightly saved (31 Dec). Anything else that is saved still fails the check below.
    const seen = Object.fromEntries(['nest','kite','tortoise','cat','toy','hive','couple','dogs','carrier','stall'].map(k => [k,1]));
    localStorage.setItem('khuntau-story', JSON.stringify({ch:3, w:1, kh:1, painted:[1,1,1], chosen:1, oiled:1, garland:1, seen}));
    localStorage.setItem('khuntau-seen-tips','1');
  });
  const ev = (f,...args) => page.evaluate(f,...args), tag = reduced ? 'reduced motion: ' : '';
  await page.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__k?.life && __k.routines && document.getElementById('startBtn').dataset.village==='ready' && (!window.__k || __k.drawn),{timeout:60000});
  await ev(()=>document.getElementById('startBtn').click());
  await page.waitForFunction(()=>__k.game.mode==='story' && __k.story.debug.S.lock<=0,{timeout:60000});
  // mount the motorcycle and listen for bumps
  await ev(() => { const d=__k.story.debug, p=__k.game.p; p.pos.copy(d.W.rides.fleet[1].mesh.position); d.W.rides.action(p.pos).go();
    window.__bumps=[]; window.__evs=[]; d.W.rides.onBump(b=>__bumps.push(b)); addEventListener('sohrai:ridebump',e=>__evs.push(e.detail)); });
  // A shopper or two-minute market tick can legitimately save progress
  // during a long run. Hold those clocks while checking collisions. Motion
  // and impacts still advance on the game's own animation frames.
  const meta = await ev(()=>{
    __k.routines.debug.dbg.hold=true; // there for sure: waited for above (26 Dec, CI: on a slow machine it was not, the hold was skipped and a shopper's purchase was saved)
    const now=Date.now(); Date.now=()=>now;
    return localStorage.getItem('khuntau-meta');
  });
  // ride at something from `from` metres; watch until `frames` game frames after the bump
  const crash = (target, from) => ev(async (target, from) => {
    const k=__k, d=k.story.debug, W=d.W, p=k.game.p, v=W.rides.current, pl=k.player, T=target;
    const dx=T.x-T.fx, dz=T.z-T.fz, L=Math.hypot(dx,dz);
    p.pos.set(T.x-dx/L*from,0,T.z-dz/L*from); p.yaw=Math.atan2(dx,dz); v.speed=0; d.S.camYaw=p.yaw+Math.PI; d.snapCam();
    const n0=__bumps.length, log0=__sfxLog.length, probe=new k.THREE.Vector3();
    const o={top:0, rise:0, off:0, wob:0, nose:0, kick:0, dust:0, inside:0, frames:0, after:-1};
    for (let i=0;i<900;i++) {
      await new Promise(requestAnimationFrame);
      const hit=__bumps.length>n0;
      if (!hit) o.top=Math.max(o.top,v.speed); else o.after++;
      if (hit && o.after===0) o.back=v.speed;
      // where you are must always be a place the village lets you stand: never in or through what was hit
      probe.copy(p.pos); d.collide(probe,undefined,0,true); o.inside=Math.max(o.inside,Math.hypot(probe.x-p.pos.x,probe.z-p.pos.z));
      if (hit) {
        o.rise=Math.max(o.rise,pl.wrap.position.y-.31);
        o.off=Math.max(o.off,Math.hypot(pl.wrap.position.x-p.pos.x,pl.wrap.position.z-p.pos.z));
        o.wob=Math.max(o.wob,Math.abs(v.mesh.rotation.z)); o.nose=Math.max(o.nose,Math.abs(v.mesh.rotation.x));
        o.kick=Math.max(o.kick,Math.abs(W.rides.kick)); o.dust=Math.max(o.dust,k.dustPool.live);
        if (!v.fall && !v.bump && o.after>20) break;
      }
    }
    await new Promise(requestAnimationFrame); // the frame on which the shudder ends still draws its last 0.002 rad of nose dip; the next one is level. Read then (19 Dec: read a frame early, this failed about every other run)
    o.bump=__bumps[n0]; o.same=__evs.length===__bumps.length; o.sounds=__sfxLog.slice(log0).filter(x=>x==='thud').length;
    o.seated=Math.abs(pl.wrap.position.y-.31)<1e-6 && pl.wrap.rotation.x===0 && v.mesh.rotation.x===0;
    o.riding=W.rides.current===v; o.speed=v.speed;
    return o;
  }, target, from);
  // Houses and scenery vary between villages. Check the entire run-up,
  // including the rear axle, before placing the rider. Probing a wheel must
  // not update the player's previous position for the garden fences.
  const wall = await ev(() => {
    const k=__k, d=k.story.debug, probe=new k.THREE.Vector3();
    for(const h of [k.houses[4],...k.houses.filter((_,i)=>i!==4)]) {
      for(const side of [-1,1]) {
        const dx=side*Math.cos(h.rot), dz=-side*Math.sin(h.rot);
        let clear=true;
        for(let r=12.7;r>h.w/2+.4;r-=.1) {
          const x=h.x+r*dx, z=h.z+r*dz;
          probe.set(x,0,z); d.collide(probe,undefined,0,true);
          if(Math.hypot(probe.x-x,probe.z-z)>1e-6){clear=false;break;}
        }
        if(clear)return {x:h.x,z:h.z,fx:h.x+12*dx,fz:h.z+12*dz};
      }
    }
    throw new Error('No clear approach to a house wall');
  });
  await page.keyboard.down('w');
  const fast = await crash(wall, 12);
  await page.keyboard.up('w');
  console.log(JSON.stringify(fast));
  check(fast.bump && fast.bump.speed > 7 && fast.bump.motor && fast.same, tag+'a fast ride into a wall is reported once to listeners and as a window event (speed '+(fast.bump && fast.bump.speed.toFixed(1))+')');
  check(fast.back <= 0 && fast.back >= -1 && fast.inside < 1e-6, tag+'the speed is lost in a small bounce back and you are never inside the wall');
  check(fast.dust > 0 && fast.sounds >= 1, tag+'dust off the wheel and a thud');
  check(fast.riding && fast.seated, tag+'still riding, back in the saddle, the frame level again');
  check(reduced ? fast.rise < 1e-6 && fast.wob < 1e-6 && fast.nose === 0 && fast.kick === 0
    : fast.rise > .3 && fast.rise < .75 && fast.off < .7 && fast.wob > .05 && fast.nose > .05 && fast.kick > .2,
    tag+(reduced ? 'no buck, no shudder, no camera nod' : 'the rider is bucked off the saddle (stays over the bike), the frame shudders, the view nods'));
  if (!reduced) await page.screenshot({path:'tests/out/rides-bump.jpg',quality:80,type:'jpeg'});
  // a slow nudge: stops you, nothing more
  const slow = await ev(async (target) => { const k=__k,d=k.story.debug,p=k.game.p,v=d.W.rides.current,T=target;
    const dx=T.x-T.fx, dz=T.z-T.fz, L=Math.hypot(dx,dz), n0=__bumps.length;
    for (let from=12; from>2; from-=.05) { p.pos.set(T.x-dx/L*from,0,T.z-dz/L*from); const q=p.pos.clone(); d.collide(q,undefined,0,true); if (q.distanceTo(p.pos)>1e-6) { from+=1.2; p.pos.set(T.x-dx/L*from,0,T.z-dz/L*from); break; } }
    p.yaw=Math.atan2(dx,dz); v.speed=1.6; v.fall=v.bump=null;
    let stopped=false; for (let i=0;i<600 && !stopped;i++) { v.speed=Math.max(v.speed, v.speed>0?1.6:v.speed); await new Promise(requestAnimationFrame); stopped=v.speed<=0; }
    return { stopped, told:__bumps.length-n0, fall:!!v.fall, wob:!!v.bump }; }, wall);
  check(slow.stopped && !slow.told && !slow.fall && !slow.wob, tag+'a slow nudge only stops you '+JSON.stringify(slow));
  // the pots at the akhra: a wheel going by fast rocks them; they do not fall for it
  const pots = await ev(async () => { const k=__k,d=k.story.debug,p=k.game.p,v=d.W.rides.current,c=d.W.court.state;
    const a=c.origin,b=c.pots[1],dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz); let pot; k.scene.traverse(o=>{ if(o.name==='Akhra courtyard') pot=o.children[1]; });
    let rock=0, still=0;
    for (let i=0;i<400;i++) { p.pos.set(b.x-dx/L*(1.5-i*.05),0,b.z-dz/L*(1.5-i*.05)+.3); p.yaw=Math.atan2(dx,dz); v.speed=12;
      await new Promise(requestAnimationFrame); rock=Math.max(rock,Math.abs(pot.rotation.x)+Math.abs(pot.rotation.z)); if (i>80) break; }
    v.speed=0; p.vel.set(0,0,0); p.pos.set(a.x-dx/L*4,0,a.z-dz/L*4);
    for (let i=0;i<300;i++) { await new Promise(requestAnimationFrame); still=Math.abs(pot.rotation.x)+Math.abs(pot.rotation.z); if (i>30 && still===0) break; }
    return { rock, still, down:c.down }; });
  check(pots.down === 0 && pots.still === 0 && (reduced ? pots.rock === 0 : pots.rock > .03), tag+(reduced ? 'the pots stand still' : 'a fast wheel rocks a pot and it settles, standing')+' '+JSON.stringify(pots));
  check(await ev(()=>localStorage.getItem('khuntau-meta')) === meta, tag+'nothing saved was changed by any of it');
  await page.keyboard.press('e');
  await page.waitForFunction(()=>!__k.story.debug.W.rides.current);
  check(await ev(()=>{ const w=__k.player.wrap; return w.rotation.x===0 && w.rotation.z===0; }), tag+'parked: the rider stands straight');
  check(!errors.length, tag+'no browser errors '+errors.join(' '));
  await ctx.close();
}
await browser.close();
await finish();
