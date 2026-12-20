import puppeteer from 'puppeteer';
import fs from 'fs'; import { check, finish } from './check.mjs';
fs.mkdirSync('tests/out',{recursive:true});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...(process.env.SWGL ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []), '--no-sandbox', '--mute-audio'] });
const page = await browser.newPage(); const logs = []; page.on('console',m=>{if(/shader error|validate_status|error: 0:/i.test(m.text()))logs.push(m.text())}); page.on('pageerror', e => logs.push(e.message));
await page.emulate({ viewport: { width: 390, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' });
await page.evaluateOnNewDocument(() => { localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, painted: [1, 1, 1], chosen: 1, oiled: 1, garland: 1 })); });
await page.goto('http://127.0.0.1:8791/?debug&q=low', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => document.getElementById('startBtn').dataset.village === 'ready', { timeout: 90000 });
const click=id=>page.evaluate(id=>document.getElementById(id).click(),id);
const until=f=>page.waitForFunction(f,{timeout:30000});
await click('startBtn');
await until(()=>__k.game.mode==='story');
await sleep(2000);
await page.evaluate(()=>{
  const d=__k.story.debug;
  d.S.dlg=null;document.getElementById('dlg').hidden=true;d.S.mode='walk';
  __k.game.p.pos.set(0,0,14);d.S.camYaw=0;d.snapCam();
});
// A weather round trip should restore the chosen device's original daylight.
const lighting=()=>page.evaluate(()=>__k.scene.children.filter(o=>o.isLight).map(o=>o.intensity));
const daylight=await lighting();
for(const mode of ['Night','Thunderstorm','Rain','Daylight','Auto']){
  await click('pauseBtn');
  await page.waitForSelector('#skyMode',{visible:true});
  await page.select('#skyMode',mode);
  await click('resumeBtn');
  await page.waitForFunction(m=>__k.weather.mode===m&&__k.game.mode==='story',{timeout:15000},mode);
  await sleep(700);
  const w=await page.evaluate(()=>__k.weather);
  check(w.active&&w.mode===mode,mode+' selected');
  if(mode==='Night')check(w.night===1&&!w.drops,'clear moonlit sky');
  if(mode==='Rain'||mode==='Thunderstorm')check(w.drops>0&&w.drops<=420,'rain stays within phone budget');
  if(mode==='Daylight'){
    check(!w.drops&&!w.night,'daylight restored');
    const restored=await lighting();
    check(daylight.length>=3 && daylight.every((v,i)=>Math.abs(restored[i]-v)<1e-6),
      'sun, sky fill and bounce return to their initial intensities');
  }
  if(mode==='Rain'){
    await page.evaluate(()=>__k.story.debug.enterHouse());
    await until(()=>__k.weather.inside&&!__k.weather.drops);
    check(true,'no drops inside the house');
    check(await page.evaluate(()=>__k.story.debug.W.dglow.material.opacity<.15),
      'overcast light softens the doorway');
    await sleep(900);
    await page.evaluate(()=>__k.story.debug.leaveHouse());
    await until(()=>!__k.weather.inside&&__k.weather.drops>0);
    check(true,'rain resumes outdoors');
  }
  await page.screenshot({path:'tests/out/weather-'+mode+'.jpg',type:'jpeg'});
}
// 18 Dec: a new player gets daylight, and the Khuntau is always held by day
await click('pauseBtn'); await page.select('#skyMode','Night'); await click('resumeBtn');
await page.waitForFunction(()=>__k.weather.night===1&&__k.game.mode==='story',{timeout:15000});
await page.evaluate(()=>__k.startGame());
await page.waitForFunction(()=>__k.game.mode==='play'&&__k.weather.mode==='Daylight'&&__k.weather.night===0&&!__k.weather.drops,{timeout:20000});
check(true,'night chosen in the village, but the ring round is played by day');
await page.screenshot({path:'tests/out/weather-ring.jpg',type:'jpeg'});
const fresh=await (await browser.createBrowserContext()).newPage(); // a phone with nothing saved
await fresh.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
await fresh.waitForFunction(()=>document.getElementById('startBtn').dataset.village==='ready',{timeout:90000});
const asked=[]; fresh.on('request',r=>{if(/weather\.js|games\.js|sports\.js/.test(r.url()))asked.push(r.url());});
check(await fresh.evaluate(()=>performance.getEntriesByType('resource').every(e=>!/weather\.js|games\.js|sports\.js/.test(e.name))),'a new player has not fetched the weather or the Village Cup');
await fresh.evaluate(()=>document.getElementById('startBtn').click());
await fresh.waitForFunction(()=>__k.game.mode==='story',{timeout:60000});
await sleep(2500);
check(!asked.length&&await fresh.evaluate(()=>__k.weather.mode===undefined),'daylight by default: no weather code runs in the village');
await fresh.close();
check(!logs.length,'no script or shader errors '+logs.join(' ').slice(0,500));
await finish(browser);
