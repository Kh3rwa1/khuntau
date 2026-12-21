// A market visit on a phone. The player has gathered produce on an earlier day.
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SW, phoneViewport } from './check.mjs';
fs.mkdirSync('tests/out',{recursive:true});
const browser=await puppeteer.launch({protocolTimeout:180000,args:[...SW,'--no-sandbox','--mute-audio']});
try {
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.emulate({viewport:phoneViewport,userAgent:'Mozilla/5.0 (Linux; Android 13) Mobile'});
  await page.evaluateOnNewDocument(()=>{
    localStorage.setItem('khuntau-story',JSON.stringify({ch:3,w:1,kh:1,painted:[1,1,1],chosen:1,oiled:1,garland:1}));
    localStorage.setItem('khuntau-set',JSON.stringify({sky:'Rain'}));
    localStorage.setItem('khuntau-seen-tips','1');
    localStorage.setItem('khuntau-meta',JSON.stringify({farm:{coins:25,stock:[5,4,12],
      market:{at:Date.now(),stock:[1,13,4],supplied:[7,2,10]}}}));
  });
  const ev=(fn,...args)=>page.evaluate(fn,...args);
  const wait=fn=>page.waitForFunction(fn,{timeout:120000});
  const saved=()=>ev(()=>JSON.parse(localStorage.getItem('khuntau-meta')).farm);
  const shot=name=>page.screenshot({path:'tests/out/market-'+name+'.jpg',quality:92});
  const fits=()=>ev(()=>{
    const panel=document.getElementById('farmPanel');
    return panel.scrollWidth<=panel.clientWidth+1 && [...panel.querySelectorAll('button')].every(b=>b.offsetHeight>=40);
  });
  await page.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
  await wait(()=>document.getElementById('startBtn').dataset.village==='ready');
  await ev(()=>document.getElementById('startBtn').click());
  await wait(()=>__k.game.mode==='story' && __k.story.debug.W.errands && __k.weather.rain>.5);
  await ev(()=>{
    const d=__k.story.debug, farm=d.W.farm;
    d.S.dlg=null;document.getElementById('dlg').hidden=true;d.S.mode='walk';
    __k.game.p.pos.copy(farm.sites[1]);d.snapCam();
    farm.action(__k.game.p.pos).go();
  });
  await wait(()=>document.getElementById('farmPanel').open);
  assert(await fits());
  // Twelve pumpkins earn 4×16 in rain, 4×12, 2×9, then 2×12 at the new partner rate.
  assert.deepEqual(await ev(()=>[0,1,2].map(i=>document.getElementById('sell'+i).innerText.match(/\d+$/)[0])),['17','16','154']);
  await shot('rain');
  // A rice delivery and a shopper arrive as the player reads the card.
  assert(await ev(()=>{
    const farm=__k.story.debug.W.farm;
    farm.visitMarket(true);farm.visitMarket(false);
    const before=JSON.stringify(farm.state());
    const put=Storage.prototype.setItem;
    try {
      Storage.prototype.setItem=()=>{throw new Error('full');};
      document.getElementById('sellOne0').click();
    } finally {Storage.prototype.setItem=put;}
    return JSON.stringify(farm.state())===before && document.querySelector('#farmPanel output').textContent.includes('Could not save');
  }));
  await page.tap('#sellOne0');
  let f=await saved();
  assert.deepEqual([f.coins,f.stock[0],f.market.stock[0],f.market.supplied[0]],[29,4,2,8]);
  assert(await ev(()=>document.getElementById('cropQuote0').innerText.includes('Regular buyer')));
  await page.tap('#sell2');
  f=await saved();
  assert.deepEqual([f.coins,f.stock[2],f.market.stock[2],f.market.supplied[2]],[183,0,16,20]);
  assert(await ev(()=>document.getElementById('cropQuote2').innerText.includes('Partner')));
  await ev(()=>__k.story.debug.W.farm.close());
  f=await saved();
  assert.deepEqual(f.market.stock,[5,13,15]);
  assert.deepEqual(f.stock,[4,4,0]);
  console.log('ok   prices held while browsing, failed save rolled back, buyer upgrades and deferred shopping saved');
  await page.setViewport({...phoneViewport,width:780,height:390,isLandscape:true});
  await ev(()=>{
    __k.story.setLang('hi');
    const farm=__k.story.debug.W.farm;
    farm.action(farm.sites[1]).go();
    document.querySelector('#farmPanel details').open=true;
  });
  assert(await fits());
  assert.equal(await ev(()=>/[A-Za-z]{2,}/.test(document.querySelector('#farmPanel .trays').innerText+document.querySelector('#farmPanel details').innerText)),false);
  await shot('buyers-hi');
  assert.deepEqual(errors,[]);
  console.log('ok   market fits the phone, Hindi prices and buyer details, no page errors');
} finally {await browser.close();}
