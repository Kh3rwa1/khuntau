import puppeteer from 'puppeteer';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {SW} from './check.mjs';
fs.mkdirSync('tests/out',{recursive:true});
const browser=await puppeteer.launch({protocolTimeout:180000,args:[...SW,'--no-sandbox','--mute-audio']});
const page=await browser.newPage(), errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))console.log(m.text());});
const ev=(fn,...args)=>page.evaluate(fn,...args);
const wait=(fn,...args)=>page.waitForFunction(fn,{timeout:60000},...args);
async function tap(selector){
  await page.waitForSelector(selector,{visible:true,timeout:25000});
  await page.tap(selector);
}
const shot=async name=>{
  await ev(async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
  await page.screenshot({path:'tests/out/route-'+name+'.jpg',quality:87});
};
const ready=id=>wait(id=>__k.game.mode==='story'&&__k.story.area()===id&&__k.story.debug.S.lock<=0,id);
async function start(){
  await wait(()=>document.getElementById('startBtn').dataset.village==='ready');
  await tap('#startBtn');await ready(1);
  await ev(()=>{__k.story.debug.S.dlg=null;document.getElementById('dlg').hidden=true;});
}
async function visit(id){
  await tap('#pauseBtn');await tap('#dirBtn');await tap('#travel'+id);await ready(id);
}
async function approach(label){
  await ev(()=>{const r=__k.story.debug.W.routes;__k.game.p.pos.copy(r.target().pos);__k.story.debug.snapCam();});
  await wait(label=>__k.story.debug.S.label===label,label);
}
const coins=()=>ev(()=>__k.story.debug.W.farm.balance());
try{
  await page.setViewport({width:780,height:390,isMobile:true,hasTouch:true,isLandscape:true});
  await page.evaluateOnNewDocument(hi=>{
    localStorage.setItem('khuntau-seen-tips','1');
    if(hi)localStorage.setItem('khuntau-lang','hi');
    localStorage.setItem('khuntau-story',JSON.stringify({ch:3,painted:[1,1,1],chosen:1,oiled:1,garland:1}));
    if(!localStorage.getItem('khuntau-meta'))localStorage.setItem('khuntau-meta',JSON.stringify({farm:{coins:7,stock:[2]}}));
  },!!process.env.HI);
  await page.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
  await start();await visit(3);await shot('river');
  assert.equal(await ev(()=>document.getElementById('objText').textContent),
    process.env.HI?'ले लो · मिट्टी के घड़े':'COLLECT · Clay pots');
  assert(await ev(()=>{
    const {W,collide}=__k.story.debug;
    const point=W.routes.counter.clone();
    point.z-=1.3;collide(point);
    if(point.z<W.routes.counter.z-.5)return false;
    point.x=-10;point.z-=12;collide(point);
    return point.z>W.routes.counter.z-8;
  }));
  // Walk the first leg with real inputs. Later legs start at their marker.
  await page.keyboard.down('w');
  try{await wait(()=>__k.story.debug.S.label==='COLLECT');}
  finally{await page.keyboard.up('w');}
  await shot('stall');await tap('#actBtn');
  await wait(()=>__k.story.debug.W.routes.target().pos===__k.story.debug.W.routes.gate);
  assert.equal(await coins(),7);
  await approach('TRAVEL');await tap('#actBtn');await ready(4);await shot('hill');
  console.log('OK river to hill through the gate with clay pots');
  await approach('DELIVER');
  await ev(()=>{window.saveFn=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('full')};});
  await tap('#actBtn');await wait(()=>!__k.story.debug.S.act);
  assert.equal(await coins(),7);
  await ev(()=>Storage.prototype.setItem=window.saveFn);
  await tap('#actBtn');await wait(()=>__k.story.debug.S.label==='COLLECT');
  assert.equal(await coins(),13);
  await tap('#actBtn');await wait(()=>__k.story.debug.W.routes.target().pos===__k.story.debug.W.routes.gate);
  console.log('OK storage rollback, payment and cloth collection');
  await page.reload({waitUntil:'domcontentloaded'});await start();
  const home=await ev(()=>__k.game.p.pos.toArray());
  await page.setViewport({width:390,height:780,isMobile:true,hasTouch:true});
  await visit(3);await shot('portrait');
  await approach('DELIVER');await tap('#actBtn');await wait(()=>__k.story.debug.W.farm.balance()===19);
  await approach('TRAVEL');await tap('#actBtn');await ready(1);
  assert.deepEqual(await ev(()=>__k.game.p.pos.toArray()),home);
  await visit(4);await visit(1);
  assert.equal(await coins(),19);
  assert.equal(await ev(()=>JSON.parse(localStorage.getItem('khuntau-meta')).farm.stock[0]),2);
  assert(await ev(()=>!__k.story.err&&__k.story.debug.save.ch===3));
  assert.deepEqual(errors,[]);
  console.log('OK saved parcel, portrait, return home, correct balance and story');
} catch(e){
  console.log(errors,await ev(()=>[window.__k?.game.mode,__k.story?.area(),__k.story?.debug.S.label,__k.story?.debug.S.lock]));
  await shot('failure');throw e;
} finally{await browser.close();}
