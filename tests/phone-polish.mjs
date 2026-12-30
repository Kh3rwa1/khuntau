// First round on a landscape phone. Keep the story import pending through
// the actual tap, so the renderer cannot depend on the village finishing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer';
import {SW} from './check.mjs';
fs.mkdirSync('tests/out',{recursive:true});
const browser=await puppeteer.launch({protocolTimeout:240000,args:[...SW,'--no-sandbox','--mute-audio']});
try {
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/Shader Error|VALIDATE_STATUS|ERROR: 0:/.test(m.text()))errors.push(m.text());});
  await page.setViewport({width:780,height:390,isMobile:true,isLandscape:true,hasTouch:true,deviceScaleFactor:1});
  let release;
  const hold=new Promise(r=>release=r);
  await page.setRequestInterception(true);
  page.on('request',async r=>{
    if(new URL(r.url()).pathname==='/story.js')await hold;
    if(!r.isInterceptResolutionHandled())await r.continue();
  });
  const until=fn=>page.waitForFunction(fn,{timeout:120000,polling:100});
  await page.goto('http://127.0.0.1:8791/?debug&still&bull&coach&test&q=low',{waitUntil:'domcontentloaded',timeout:120000});
  await until(()=>!document.getElementById('startBtn').disabled);
  assert(await page.evaluate(()=>document.getElementById('controls').hidden && document.getElementById('stage').classList.contains('starting')));
  await page.screenshot({path:'tests/out/phone-loading.jpg',type:'jpeg',quality:80});
  await page.tap('#startBtn');
  await until(()=>window.__k?.game.mode==='play' && !document.getElementById('stage').classList.contains('starting'));
  console.log('ok   a tap during the village download opens a rendered round');
  release();
  await until(()=>__k.story && __k.crowd.length && __k.scene.getObjectByName('villageGrove'));
  const stats=await page.evaluate(()=>{
    const {player:a,game,scene,draw,THREE:T,story,weather,camera,crowd}=__k;
    const grove=scene.getObjectByName('villageGrove').geometry;
    const shadows=scene.getObjectByName('contactShadows');
    const bindings=crowd.reduce((n,c)=>n+c.mixer.stats.actions.total,0);
    const possible=crowd.reduce((n,c)=>n+Object.keys(c.actions).length,0);
    const action=a.actions.Shoot_OneHanded;
    const reuse=action===a.actions.Shoot_OneHanded;
    story.restorePose();
    const p=game.p;
    p.state='grab';p.t=.42;p.pos.set(0,0,1);p.yaw=Math.PI;p.impact=p.flair=null;
    a.wrap.visible=true;a.wrap.position.copy(p.pos);a.wrap.rotation.y=p.yaw;
    a.play('Idle',{fade:0});a.mixer.update(.1);
    const hand=a.root.getObjectByName('FistR');
    const pose=hand.quaternion.clone(), elbow=a.root.getObjectByName('LowerArmR');
    const base=elbow.quaternion.clone(),goal=new T.Object3D();
    goal.position.set(0,2.15,.32);
    const distance=()=>hand.getWorldPosition(new T.Vector3()).distanceTo(goal.position);
    const before=distance();
    story.ringPose(1/30,goal);
    const after=distance();
    story.restorePose();
    const restored=hand.quaternion.equals(pose) && elbow.quaternion.equals(base);
    const rows=[];
    // Hold the clock: every 280 ms a drawn frame also decides again which small far things to leave out, and one such
    // decision between the two pictures made them differ (15 of 24 pairs with nothing at all changed; 0 of 24 held).
    const t0=performance.now();performance.now=()=>t0;
    camera.position.set(0,2.4,5);
    for(const angle of [0,Math.PI*.73]){
      camera.lookAt(6*Math.sin(angle),1.4,5-6*Math.cos(angle));
      draw();
      const count=grove.drawRange.count, full=grove.attributes.position.count;
      const index=grove.index, canvas=__k.renderer.domElement;
      const cut=canvas.toDataURL();
      // Same camera, same scene, no intervening simulation step.
      grove.setIndex(null);grove.setDrawRange(0,full);draw();
      const same=canvas.toDataURL()===cut && cut.length>3000;
      grove.setIndex(index);grove.setDrawRange(0,count);
      rows.push({count,full,same});
    }
    delete performance.now;
    weather.cloud=weather.night=0; draw(); const lit=shadows.count;
    weather.night=1;draw();const night=shadows.count;
    weather.night=0;
    return {bindings,possible,reuse,before,after,restored,rows,lit,night};
  });
  console.log('phone measurements',JSON.stringify(stats));
  assert(stats.reuse && stats.bindings<stats.possible/2);
  assert(stats.after<stats.before && stats.restored);
  assert(stats.rows.every(r=>r.count>0 && r.count<r.full && r.same));
  assert(stats.night>0 && stats.lit>stats.night);
  console.log('ok   lazy bindings, reversible reach, identical grove pixels and daylight projections');

  // Returning to Friends should not compile a 3D world behind the buttons.
  await page.reload({waitUntil:'domcontentloaded',timeout:120000});
  await until(()=>document.getElementById('startBtn').dataset.village==='ready');
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  assert(await page.evaluate(()=>document.getElementById('stage').classList.contains('starting') &&
    __k.renderer.info.render.calls===0));
  await page.tap('#friendsBtn');
  await page.waitForSelector('#joinBtn',{visible:true,timeout:20000});
  await page.screenshot({path:'tests/out/phone-friends.jpg',type:'jpeg',quality:80});
  assert.deepEqual(errors,[]);
  console.log('ok   a returning budget phone opens Friends before rendering a world');
} finally { await browser.close(); }
