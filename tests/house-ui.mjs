import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer';
import {SW} from './check.mjs';
const browser=await puppeteer.launch({protocolTimeout:180000,args:[...SW,'--no-sandbox','--mute-audio']});
const page=await browser.newPage(), errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.log(e.message);});
const ev=(f,...args)=>page.evaluate(f,...args);
const until=(f,...args)=>page.waitForFunction(f,{timeout:80000},...args);
const tap=async sel=>{await page.waitForSelector(sel,{visible:true});await page.tap(sel);};
const shot=async name=>{
  await ev(async()=>{for(let i=0;i<6;i++)await new Promise(requestAnimationFrame);});
  await page.screenshot({path:'tests/out/house-'+name+'.jpg',quality:85});
};
const balance=()=>ev(()=>__k.story.debug.W.farm.balance());
const saved=()=>ev(()=>JSON.parse(localStorage.getItem('khuntau-meta')));
const visible=id=>ev(id=>__k.story.debug.W.room.getObjectByName('Home '+id)?.visible,id);
async function start() {
  await until(()=>document.getElementById('startBtn').dataset.village==='ready' && (!window.__k || __k.drawn));
  await tap('#startBtn');
  await until(()=>__k.game.mode==='story' && __k.story.debug.S.lock<=0);
  await ev(()=>{__k.story.debug.S.dlg=null;document.getElementById('dlg').hidden=true;});
}
async function enter() {
  await tap('#pauseBtn');await tap('#dirBtn');await tap('#farmGo2');
  await until(()=>__k.story.debug.W.farm.target()?.pos);
  await ev(()=>__k.game.p.pos.copy(__k.story.debug.W.farm.target().pos));
  await until(()=>__k.story.debug.S.label==='ENTER');
  await tap('#actBtn');await tap('#decorateBtn');
  await until(()=>document.getElementById('homeDecor').open);
}
async function choose(tab,id) {
  await tap('#decorTabs button:nth-child('+tab+')');
  await tap('[data-item="'+id+'"]');
}
try {
  fs.mkdirSync('tests/out',{recursive:true});
  await page.setViewport({width:780,height:390,isMobile:true,hasTouch:true,isLandscape:true});
  await page.evaluateOnNewDocument(hi=>{
    if(hi)localStorage.setItem('khuntau-lang','hi');
    localStorage.setItem('khuntau-seen-tips','1');
    if(!localStorage.getItem('khuntau-story')){
      localStorage.setItem('khuntau-story',JSON.stringify({ch:3,painted:[1,1,1],chosen:1,oiled:1,garland:1}));
      localStorage.setItem('khuntau-meta',JSON.stringify({farm:{coins:30,stock:[2],seeds:[0,1]}}));
    }
  },!!process.env.HI);
  await page.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
  await start();await enter();
  assert.equal(await ev(()=>document.getElementById('decorTitle').textContent),process.env.HI?'मेरा घर':'My house');
  await choose(1,'sunrise');assert(await visible('sunrise'));
  await choose(1,'indigo');await shot('bed');
  assert(await visible('indigo'));assert.equal(await balance(),30);
  await ev(()=>{window.originalSave=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('full');};});
  await tap('#decorApply');assert.equal(await balance(),30);
  assert(!(await saved()).house);
  await ev(()=>Storage.prototype.setItem=window.originalSave);
  await tap('#decorApply');assert.equal(await balance(),21);
  console.log('OK: route home, preview, failed storage rollback and purchase');
  await choose(2,'leaf');await tap('#decorApply');await shot('rug');
  await choose(3,'flowers');await tap('#decorApply');await shot('wall');
  await choose(4,'painted');await shot('floor');
  assert(await ev(()=>document.getElementById('decorApply').disabled));
  assert.equal(await balance(),10);
  await ev(()=>window.__appBack());
  assert(!(await visible('painted')));
  await until(()=>__k.story.debug.S.mode==='walk');
  await shot('room');
  assert.deepEqual((await saved()).house.active,['indigo','leaf','flowers','earth']);
  console.log('OK: combined furnishings, insufficient funds, Back discards preview');
  await page.reload({waitUntil:'domcontentloaded'});
  await start();await enter();
  assert(await visible('indigo')&&await visible('flowers')&&await visible('leaf'));
  await page.setViewport({width:390,height:780,isMobile:true,hasTouch:true});
  await choose(1,'bed');await tap('#decorApply');
  await choose(1,'indigo');await tap('#decorApply');await shot('portrait');
  await page.keyboard.press('Escape');
  assert.equal(await balance(),10);
  const meta=await saved();
  assert.equal(meta.farm.coins,10);assert.equal(meta.farm.stock[0],2);assert.equal(meta.farm.seeds[1],1);
  assert(await ev(()=>__k.story.debug.save.ch===3 && !document.getElementById('homeDecor').open));
  await until(()=>__k.story.debug.S.label==='GO OUT');
  await tap('#actBtn');await until(()=>!__k.story.debug.S.inside);
  assert.deepEqual(errors,[]);
  console.log('OK: reload, portrait, free re-equip, unchanged farm stock, story and exit');
} catch(e) {
  console.log(await ev(()=>[window.__k?.game.mode,window.__k?.story?.debug.S.mode,window.__k?.story?.debug.S.label]));
  await page.screenshot({path:'tests/out/house-failure.jpg'});
  throw e;
} finally {await browser.close();}
