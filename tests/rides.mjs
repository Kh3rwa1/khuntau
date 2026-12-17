// Both rides on the phone preset, using the real action button and keys.
import puppeteer from 'puppeteer';
import fs from 'node:fs';
import { check, finish, SW } from './check.mjs';
fs.mkdirSync('tests/out', {recursive:true});
const browser = await puppeteer.launch({protocolTimeout:180000, args:[...SW,'--no-sandbox','--mute-audio']});
const page = await browser.newPage(), errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) console.log(m.text().slice(0,250)); });
await page.setViewport({width:390,height:780,isMobile:true,hasTouch:true,deviceScaleFactor:1});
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
  await wait(()=>window.__k?.life && document.getElementById('startBtn').dataset.village==='ready');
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
    await page.keyboard.press('e');
    await wait(()=>!__k.story.debug.W.rides.current);
    check(await ev(()=>document.getElementById('jumpBtn').textContent==='JUMP'),'jump restored');
  }
  check(!errors.length && await ev(()=>!__k.story.err),'no browser errors');
} catch(e) {console.log(errors);await shot('failure');throw e;}
finally {await browser.close();}
await finish();
