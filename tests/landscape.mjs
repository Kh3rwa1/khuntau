// Exercise a trusted phone tap. Headless Chrome cannot rotate the physical
// device, so record the platform calls and deliver the resulting resize.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer';
import { SW } from './check.mjs';
const read = f => fs.readFileSync(f,'utf8');
for (const file of ['public/manifest.webmanifest','twa/twa-manifest.json'])
  assert.equal(JSON.parse(read(file)).orientation, 'landscape');
assert.match(read('android/app/src/main/AndroidManifest.xml'), /android:screenOrientation="sensorLandscape"/);
fs.mkdirSync('tests/out',{recursive:true});
const browser = await puppeteer.launch({args:[...SW,'--no-sandbox','--mute-audio'],protocolTimeout:180000});
const screenSize = (width,height) => ({width,height,isMobile:true,hasTouch:true,isLandscape:width>height});
try {
  for (const denied of [false,true]) {
    const page = await browser.newPage(), errors = [];
    page.on('pageerror',e => { errors.push(e.message); console.log(e.message); });
    await page.setViewport(screenSize(390,780));
    await page.evaluateOnNewDocument(deny => {
      localStorage.setItem('khuntau-played','1');
      if (deny) localStorage.setItem('khuntau-lang','hi');
      window.requests = [];
      Object.defineProperty(document,'fullscreenEnabled',{value:true});
      Element.prototype.requestFullscreen = async () => { requests.push('fullscreen'); };
      Object.getPrototypeOf(screen.orientation).lock = async mode => {
        requests.push(mode);
        if (deny) throw new DOMException('unsupported','NotSupportedError');
      };
    },denied);
    await page.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
    const wait = f => page.waitForFunction(f,{timeout:120000});
    await wait(() => document.getElementById('startBtn').dataset.village === 'ready');
    const visible = (...ids) => page.evaluate(list => list.every(id => {
      const b = document.getElementById(id), r = b.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight &&
        r.left >= 0 && r.right <= innerWidth && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),ids);
    if (!denied) {
      for (const [w,h] of [[640,360],[780,390]]) {
        await page.setViewport(screenSize(w,h));
        await page.screenshot({path:'tests/out/home-'+w+'.jpg'});
        assert(await visible('startBtn','quickBtn'),'Play and Quick round reachable at '+w);
        assert(await page.evaluate(()=>!document.getElementById('gamesBtn').getClientRects().length),'Village Cup is not on the home screen at '+w);
      }
      await page.setViewport(screenSize(390,780));
    }
    if (denied) await page.evaluate(() => {
      const toast = document.getElementById('toast');
      window.hints = [];
      new MutationObserver(records => {
        for (const record of records) for (const node of record.addedNodes) hints.push(node.textContent);
      }).observe(toast,{childList:true});
    });
    // upright, a phone that has never played keeps the quick round behind More (18 Dec)
    if (await page.evaluate(()=>document.getElementById('moreBtn').getClientRects().length>0)) await page.tap('#moreBtn');
    await page.tap('#quickBtn');
    await wait(() => __k.game.mode === 'play');
    assert.deepEqual(await page.evaluate(()=>requests),['fullscreen','landscape']);
    if (denied) assert((await page.evaluate(()=>hints)).includes('खेलने के लिए फ़ोन को आड़ा करें'), 'Hindi orientation hint before entering story mode');
    else await page.setViewport(screenSize(780,390));
    await wait(() => Math.abs(__k.camera.aspect-innerWidth/innerHeight)<.02);
    await wait(() => !document.getElementById('controls').hidden);
    await page.screenshot({path:'tests/out/ring-'+(denied?'portrait':'landscape')+'.jpg'});
    assert(await visible('grabBtn','rollBtn','hideBtn'),'ring controls usable after launch');
    assert(await page.evaluate(() => ['grabBtn','rollBtn','hideBtn'].every((id,i) => {
      const r = document.getElementById(id).getBoundingClientRect();
      return Math.min(r.width,r.height) >= (i ? 80 : 100);
    })), 'large ring targets in both orientations at 390px short edge');
    assert.deepEqual(errors,[]);
    console.log('OK:',denied?'rotation denied, portrait stays playable':'landscape requested, both phone sizes and resized ring controls pass');
    await page.close();
  }
} finally { await browser.close(); }
