import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer';
import { SW, phoneViewport } from "./check.mjs";
const mobile = !process.env.DESKTOP;
import { goalCrossing } from "../public/courtyard.js";
const goal = { x:0,z:0,nx:0,nz:1 };
for (const sign of [-1,1]) {
  assert(goalCrossing(goal,0,sign,{x:0,y:.2,z:-sign}));
  assert(!goalCrossing(goal,2,sign,{x:2,y:.2,z:-sign}));
  assert(!goalCrossing(goal,0,sign,{x:0,y:2,z:-sign}));
  assert(!goalCrossing(goal,0,sign,{x:0,y:.2,z:2*sign}));
}
const browser = await puppeteer.launch({args:[...SW,'--no-sandbox','--mute-audio'],protocolTimeout:180000});
const page = await browser.newPage();
const errors = [];
page.on('pageerror',e => { errors.push(e.message); console.log(e.message); });
const ev = (fn,...args) => page.evaluate(fn,...args);
const until = (fn,...args) => page.waitForFunction(fn,{timeout:90000},...args);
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
    d.S.dlg=null; document.getElementById('dlg').hidden=true;
    window.kit=d.W.kickabout.state;
    window.stand = x => {
      __k.game.p.pos.set(x,0,6);
      __k.game.p.yaw=Math.PI/2;
      d.S.camYaw=1.5*Math.PI; d.S.camPitch=.42; d.snapCam();
    };
    stand(3);
  });
  // Give a quick tap real event timestamps. A software-rendered frame between
  // Puppeteer's two commands can otherwise turn a tap into a long press.
  const cdp=await page.createCDPSession();
  const tap = async (id, duration=.08) => {
    if (!mobile) return page.click('#'+id);
    const point = await ev(id=>{
      const r=document.getElementById(id).getBoundingClientRect();
      return {x:r.left+r.width/2,y:r.top+r.height/2};
    },id);
    const timestamp=Date.now()/1000-duration;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point],timestamp});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[],timestamp:timestamp+duration});
  };
  await until(()=>!document.getElementById('kickBtn').hidden);
  await tap('kickBtn');
  await until(()=>kit.area===1 && !document.getElementById('flagsBtn').hidden);
  assert(await ev(()=>kit.v.lengthSq()===0),'one touch sets down the ball without kicking it');
  assert(await ev(()=>['kickBtn','flagsBtn','actBtn'].every(id=>{
    const el=document.getElementById(id), r=el.getBoundingClientRect();
    return r.width>=48 && r.height>=48 && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  })), 'ball, goal and normal action can all be reached');
  await tap('flagsBtn');
  assert(await ev(()=>!!kit.goal),'a short tap sets a goal');
  await ev(()=>stand(-3));
  await until(()=>document.querySelector('#kickBtn span').textContent==='RESET');
  await tap('kickBtn');
  await until(()=>kit.b.x<0);
  await page.screenshot({path:'tests/out/pickup.jpg'});
  assert(await ev(()=>kit.v.lengthSq()===0 && kit.goals===0),'reset cannot kick or score');
  await tap('kickBtn');
  await until(()=>kit.goals>0);
  assert.equal(await ev(()=>kit.goals),1);
  console.log('OK: place a goal, reset and kick through the flags');

  // Isolate a short pass from changes in NPC schedules and weather.
  assert(await ev(()=>{
    const a=__k.crowd.find(c=>c.sBase && !c.rt && c.wrap.visible);
    const home=a.wrap.position.clone(), play=__k.story.debug.W.kickabout;
    a.wrap.position.set(1,0,6);
    kit.b.set(-1,.19,6); kit.v.set(7,0,0);
    for(let i=0;i<16;i++)play.update(.025,true);
    a.wrap.position.copy(home);
    return kit.passes===1 && kit.v.x<0 && __k.life.looseBall===kit.b;
  }), 'a villager returns a pass and the moving ball can scatter chickens');
  assert(await ev(()=>{
    const play=__k.story.debug.W.kickabout;
    kit.b.set(0,.19,1.1); kit.v.set(0,0,-8);
    play.update(.1,true);
    return kit.v.z>0;
  }), 'rebound off the khunt');
  console.log('OK: one-two, chicken reaction trigger and bank shot');
  await ev(()=>{kit.b.copy(__k.game.p.pos);kit.b.y=.19;kit.v.set(0,0,0)});
  if (mobile) await tap('kickBtn',.48);
  else await page.keyboard.press('b',{delay:450});
  await until(()=>kit.b.y>.6);
  console.log('OK: hold to chip the ball');
  await page.keyboard.down('g');await new Promise(r=>setTimeout(r,750));await page.keyboard.up('g');
  await until(()=>!kit.area && !document.getElementById('kickBtn').hidden);
  console.log('OK: held G packs up');
  assert(await ev(()=>!kit.goal && !kit.goals && !__k.life.looseBall));
  await page.keyboard.press('b');
  await until(()=>kit.area===1);
  await until(()=>__k.story.debug.W.routes.canTravel());
  for(const id of [3,4,1]){
    await ev(id=>__k.story.debug.W.routes.travel(id),id);
    await until(id=>__k.story.area()===id && !kit.area && !document.getElementById('kickBtn').hidden,id);
    await tap('kickBtn');
    await until(id=>kit.area===id,id);
    assert(await ev(()=>Math.abs(kit.b.z-__k.game.p.pos.z)<2),'local ball position after travel');
    await until(()=>__k.story.debug.W.routes.canTravel());
  }
  console.log('OK: local ball and cleanup in all three villages');
  await ev(()=>__k.story.debug.enterHouse());
  await until(()=>__k.story.area()===2 && !kit.area);
  assert(await ev(()=>!kit.area && !__k.story.err && !__k.life.err && __k.story.debug.save.ch===3));
  console.log('OK: pack, restart and enter a house with the story unchanged');
  assert.deepEqual(errors,[]);
} finally {await browser.close()}
