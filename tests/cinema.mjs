// Camera motion is sampled by elapsed time, not by the browser's render speed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer';
import {SW,phoneViewport} from './check.mjs';
import * as T from '../public/vendor/three/build/three.module.min.js';
import {follow,orbit,lens,conversationShot} from '../public/director.js';

const v=(...xyz)=>new T.Vector3(...xyz);
function sample(hz) {
  const c=new T.PerspectiveCamera(62,.5), look=v(0,1,0);
  c.position.set(0,3,6);
  for(let i=1;i<=hz/2;i++) {
    const k=follow(i/hz,1/hz,6);
    orbit(c,look,v(0,2,-4),v(0,1,0),k);
    assert.ok(Math.hypot(c.position.x,c.position.z)>=4,'no shortcut through the player');
    const prev=c.fov;
    lens(c,42,k);
    assert.ok(c.fov<=prev && c.fov>=42);
  }
  return [...c.position.toArray(),c.fov];
}
const ref=sample(120);
for (const hz of [24,30,60]) sample(hz).forEach((x,i)=>assert.ok(Math.abs(x-ref[i])<1e-8));
assert.ok(follow(.01,.01,6)<follow(.3,.01,6));
for (const aspect of [.45,.5,1,1.78,2.16]) {
  for (const p of [v(-1.9,-40,-.7),v(.1,-40,-1.2),v(2.3,-40,1.15)]) {
    const s=v(1.75,-40,-1.2), c=new T.PerspectiveCamera(60,aspect), look=v();
    lens(c,conversationShot(p,s,v(0,-35,8),aspect,true,1,c.position,look));
    c.lookAt(look); c.updateMatrixWorld();
    const face=s.clone().add(v(0,1.48,0)).project(c);
    assert.ok(c.position.z>s.z && Math.abs(face.x)<.87 && face.y>0 && face.y<.8,
      'speaker above the caption in the open room at '+aspect);
  }
}
console.log('Camera timing, orbit clearance and portrait/landscape composition passed');
fs.mkdirSync('tests/out',{recursive:true});
const browser=await puppeteer.launch({protocolTimeout:180000,args:[...SW,'--no-sandbox','--mute-audio']});
try {
  for (const reduced of [false,true]) {
    const page=await browser.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const ev=fn=>page.evaluate(fn);
    const until=fn=>page.waitForFunction(fn,{timeout:90000,polling:100});
    await page.setViewport({...phoneViewport,width:390,height:780});
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:reduced?'reduce':'no-preference'}]);
    await page.evaluateOnNewDocument(()=>{
      localStorage.setItem('khuntau-seen-tips','1');
      localStorage.setItem('khuntau-name','Cinema');
      localStorage.setItem('khuntau-story',JSON.stringify({ch:0,done:0}));
    });
    await page.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
    await until(()=>document.getElementById('startBtn').dataset.village==='ready' && (!window.__k || __k.drawn));
    await ev(()=>document.getElementById('startBtn').click());
    await until(()=>!!window.__k?.story?.debug.S.dlg);
    const wake=await ev(()=>{
      const {story,camera}=__k,d=story.debug;
      d.snapCam();
      const start=camera.position.clone();
      story.cam(1/60,true);
      const first=camera.position.distanceTo(start);
      for(let i=0;i<100;i++) story.cam(.03,true);
      return {first,travel:camera.position.distanceTo(start),fov:camera.fov};
    });
    if (reduced) {
      assert.equal(wake.travel,0);assert.equal(wake.fov,62);
    } else {
      assert.ok(wake.first<.1 && wake.travel>2 && wake.fov<52);
    }
    // Use the actual tap handler without depending on the 250 ms double-tap guard.
    const next=()=>ev(()=>{
      __k.story.debug.S.dlg.t-=1;
      document.getElementById('dlg').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
    });
    await next();await next();
    assert.ok(await ev(()=>__k.story.wantsControls()));
    if (!reduced) {
      await ev(()=>{
        const {story,game}=__k,d=story.debug;
        d.setChapter(4);story.stop(true);game.mode='over';story.afterRing(true);
      });
      await until(()=>__k.story.debug.S.dlg?.subject==='ring');
      await next();await next();
      assert.equal(await ev(()=>JSON.parse(localStorage.getItem('khuntau-story')).bringHome),1);
      await ev(()=>__k.story.debug.enterHouse());
      await until(()=>__k.story.debug.S.dlg?.subject==='homecoming');
      await next();
      await until(()=>__k.story.debug.W.bite.visible && __k.camera.fov<51);
      await page.screenshot({path:'tests/out/homecoming.jpg',quality:86});
      await next();
      await until(()=>!__k.story.debug.W.bite.visible);
      assert.ok(await ev(()=>{
        const {story,camera}=__k;
        for(let i=0;i<95;i++) story.cam(.03,true);
        return !JSON.parse(localStorage.getItem('khuntau-story')).bringHome &&
          story.wantsControls() && camera.fov===62 && story.debug.W.cakes.every(c=>c.visible);
      }));
    }
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(reduced?'Reduced motion keeps the room view':'Wake, win, offer, skip, restore controls and lens passed');
  }
} finally { await browser.close(); }
