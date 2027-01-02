import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer';
import { SW, phoneViewport } from './check.mjs';
import { lanes, aim, rollingBall, rollStep } from '../public/courtyard.js';
for (const fps of [20,30,60,120]) {
  const [left,centre,right] = [3,4,5].map(lane => {
    const b = rollingBall(lane);
    for (let frame = 0; frame < fps; frame++) rollStep(b,1/fps,0);
    return b;
  });
  assert(left.tipZ > .5 && right.tipZ < -.5);
  assert(left.force < centre.force && right.force < centre.force);
  assert(Math.abs(left.tipZ + right.tipZ) < 1e-8);
  for (const [i,z] of lanes.entries()) {
    const b = rollingBall(aim(z)), repeat = rollingBall(aim(z));
    for (let frame = 0; frame < fps; frame++) {
      rollStep(b,1/fps,0); rollStep(repeat,1/fps,1 << i);
    }
    assert.equal(b.hit,i);
    assert.equal(repeat.hit,-1);
    assert(b.vx < 0);
  }
}
console.log('OK: aim, rebound and fallen pots at 20–120 FPS');
const browser = await puppeteer.launch({args:[...SW,'--no-sandbox','--mute-audio'],protocolTimeout:180000});
const page = await browser.newPage();
const errors = [];
page.on('pageerror',e => { errors.push(e.message); console.log(e.message); });
const ev = (fn,...args) => page.evaluate(fn,...args);
const until = (fn,...args) => page.waitForFunction(fn,{timeout:90000},...args);
const mobile = !process.env.DESKTOP;
const act = async (label,touch=false) => {
  await until(l => __k.story.debug.S.near?.label === l,label);
  console.log('Action',label);
  if (touch && mobile) await page.tap('#actBtn'); else await page.keyboard.press('e');
};
try {
  fs.mkdirSync('tests/out',{recursive:true});
  await page.setViewport(mobile ? phoneViewport : {width:1100,height:700});
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('khuntau-seen-tips','1');
    localStorage.setItem('khuntau-story', JSON.stringify({ch:3,kh:1,w:1,painted:[1,1,1],chosen:1,oiled:1,garland:1}));
  });
  const base = process.argv[2] || 'http://127.0.0.1:8791';
  await page.goto(base+'/?debug&q=low',{waitUntil:'domcontentloaded',timeout:90000});
  await until(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn));
  await ev(() => document.getElementById('startBtn').click());
  await until(() => __k.game.mode === 'story' && __k.story.debug.W.court && __k.life);
  await ev(() => {
    const d = __k.story.debug;
    d.S.dlg = null; document.getElementById('dlg').hidden = true;
    window.yard = d.W.court.state;
    window.positionAt = p => __k.game.p.pos.copy(p);
    positionAt(yard.marks[1]);
    const dir = yard.pots[1].clone().sub(yard.origin);
    __k.game.p.yaw = Math.atan2(dir.x,dir.z);
    d.S.camYaw = __k.game.p.yaw + Math.PI; d.S.camPitch = .51;
  });
  await until(() => __k.story.debug.S.near?.label === 'BOWL');
  await ev(async () => { for (let i=0;i<15;i++) await new Promise(requestAnimationFrame); });
  await page.screenshot({path:'tests/out/yard.jpg'});
  for (const i of [1,0,2]) {
    await ev(i => positionAt(yard.marks[i]),i);
    await ev(() => new Promise(requestAnimationFrame));
    await act('BOWL',i===1);
    await until(i => (yard.down & (1 << i)) && __k.crowd.some(c => c.curName === 'Victory'),i);
    await until(() => !yard.ball);
    console.log('OK: pot',i,'falls and villagers celebrate');
  }
  assert.equal(await ev(() => yard.down),7);
  await ev(() => positionAt(yard.pots[1]));
  await act('LIFT');
  await until(() => yard.down === 5);
  await ev(() => positionAt(yard.marks[0]));
  await act('BOWL');
  await until(() => __k.crowd.some(c => c.curName === 'Defeat'));
  assert.equal(await ev(() => yard.down),5);
  console.log('OK: reset one pot and miss a fallen one');
  await until(()=>!yard.ball);
  const broken=await ev(()=>{
    const court=__k.story.debug.W.court;
    court.reset();
    const a=yard.pots[1],dir=a.clone().sub(yard.origin).normalize();
    positionAt(a.clone().addScaledVector(dir,-.94));
    const shot=(power,offset)=>{
      const b=a.clone().addScaledVector(dir,offset),v=dir.clone().multiplyScalar(power);
      b.y=.19;
      const hit=court.football(b,v,b.x-.38*dir.x,b.z-.38*dir.z);
      court.update(1,true,true);
      return hit>0 && v.dot(dir)<0;
    };
    if(!shot(5,-.26) || yard.down!==2 || yard.broken)return 'tip';
    if(!shot(6,.21) || yard.broken)return 'fallen';
    court.action(a).go();
    if(!shot(11,-.26))return 'strike';
    const chips=__k.scene.getObjectByName('Practice pot pieces');
    return [yard.broken,chips?.count,chips?.visible,Array.from(chips.instanceMatrix.array).every(Number.isFinite)];
  });
  assert.deepEqual(broken,[2,8,true,true]);
  await until(()=>__k.story.debug.S.near?.label==='FIX');
  await page.screenshot({path:'tests/out/yard-repair.jpg'});
  await act('FIX',true);
  await until(()=>!yard.broken && !yard.down && !__k.scene.getObjectByName('Practice pot pieces').visible);
  console.log('OK: low pass hits a fallen pot, hard kick breaks it and a fresh action repairs it');
  await ev(() => {
    const c = __k.crowd.find(c => c.sBase && c.wrap.visible);
    positionAt(c.sBase.clone().multiplyScalar(16.38 / 15.4));
  });
  await act('DANCE');
  await until(() => __k.story.debug.dance.energy > .3 && __k.story.debug.S.join > 0);
  await page.keyboard.down('d');
  await until(() => !__k.story.debug.S.join);
  await page.keyboard.up('d');
  console.log('OK: join the dance and leave by moving');
  await ev(() => {
    const a = .35 + 2*Math.PI/9 * 2.5;
    __k.game.p.pos.set(Math.cos(a)*21,0,Math.sin(a)*21);
  });
  await act('PUMP',true); await act('SPLASH');
  await until(() => __k.story.debug.S.near?.label === 'PUMP');
  console.log('OK: fill, splash and refill');
  await ev(() => {
    const goat = __k.life.goats[0];
    goat.p.set(0,0,14.2); goat.w = 30;
    __k.game.p.pos.set(.65,0,14.2);
  });
  await act('PET');
  await until(() => __k.life.goats[0].w <= 2);
  assert(await ev(() => !__k.life.goats[0].friend));
  await ev(() => {
    const d = __k.story.debug;
    window.clumps = [];
    for (const plant of __k.cutWorld.plants) {
      if (plant.kind || Math.hypot(plant.x,plant.z) < 31 || Math.hypot(plant.x,plant.z) > 34.5 || Math.hypot(plant.x-__k.market.couple.x,plant.z-__k.market.couple.z)<9) continue;
      const v = new __k.THREE.Vector3(plant.x,0,plant.z-.75);
      d.collide(v);
      if (Math.hypot(plant.x-v.x,plant.z-v.z-.75)<.2 && !__k.villageProps.some(o => Math.hypot(o.x-v.x,o.z-v.z)<2.5)) {
        clumps.push(v);
      }
    }
  });
  // The village is laid out at random: a clump can stand beside a neighbour's door or a talking villager, and there the
  // button rightly offers that instead (CI, 26 Dec). Go on to the next clump until cutting grass is what is offered (not paddy: it is for the goat).
  await ev(() => {
    let i = -1, frames = 0;
    const next = () => {
      if (__k.story.debug.S.near?.text === 'Cut the grass' && frames > 2) { window.stood = true; return; }
      if (i < 0 || ++frames > 6) { if (++i >= clumps.length) return; frames = 0; positionAt(clumps[i]); __k.game.p.yaw = 0; }
      requestAnimationFrame(next);
    };
    next();
  });
  await until(() => window.stood); // the walk from clump to clump is over: cutting earlier let it carry the player off, away from the goat (CI, 28 Dec)
  await act('CUT');
  await until(() => __k.story.debug.S.grass && !__k.story.debug.S.cut);
  await ev(() => {
    const goat = __k.life.goats[0];
    goat.p.set(0,0,14.2); goat.w = 30;
    __k.game.p.pos.copy(goat.p).add(new __k.THREE.Vector3(.65,0,0));
  });
  await act('FEED');
  await until(() => __k.life.goats[0].friend > 0 && !__k.story.debug.S.grass);
  await ev(() => __k.game.p.pos.set(3,0,14.2));
  await until(() => __k.life.goats[0].p.x > 1 && __k.life.goats[0].friend > 0);
  console.log('OK: pet, cut grass, feed and lead the goat');
  await ev(() => __k.game.p.pos.set(0,0,6));
  await act('RING');
  await until(() => __k.game.mode === 'play');
  assert(await ev(() => !__k.life.goats[0].friend && !yard.down && !__k.scene.getObjectByName('Akhra courtyard').visible && __k.story.debug.save.ch === 3));
  assert.deepEqual(errors,[]);
  console.log('OK: ring cleanup and unchanged festival progress');
} catch (e) {
  console.log(await ev(() => ({p:__k.game.p.pos.toArray(),mode:__k.game.mode, action:__k.story?.debug.S.label, down:window.yard?.down})));
  throw e;
} finally { await browser.close(); }
