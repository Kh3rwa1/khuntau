import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {SW} from './check.mjs';
fs.mkdirSync('tests/out',{recursive:true});
const browser=await puppeteer.launch({protocolTimeout:180000,args:[...SW,'--no-sandbox','--mute-audio']});
try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
  await page.setViewport({width:390,height:780,isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const ev=(fn,...args)=>page.evaluate(fn,...args);
  const wait=fn=>page.waitForFunction(fn,{timeout:120000});
  const shot=name=>page.screenshot({path:'tests/out/year-'+name+'.jpg',type:'jpeg',quality:85});
  const click=id=>ev(id=>{
    const button=document.getElementById(id);
    if(!button||button.disabled)throw Error(id+' unavailable');
    button.click();
  },id);
  await page.evaluateOnNewDocument(()=>{
    if(!localStorage.getItem('khuntau-story')){
      localStorage.setItem('khuntau-story',JSON.stringify({ch:5,done:1,chosen:1,oiled:1,garland:1,painted:[1,1,1],fest:{fin:1,day:5}}));
      localStorage.setItem('khuntau-meta',JSON.stringify({farm:{coins:555,stock:[38,9,4]},live:{coop:1,hens:1,eggs:3}}));
    }
  });
  const start=async()=>{
    await page.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
    await wait(()=>document.getElementById('startBtn').dataset.village==='ready' && (!window.__k || __k.drawn));
    await click('startBtn');
    await wait(()=>__k.game.mode==='story'&&__k.story.debug.W.year?.active()&&__k.story.debug.S.lock<=0&&__k.soundscape);
  };
  const open=async i=>{
    await ev(i=>{
      const {W,S}=__k.story.debug;
      S.dlg=null;document.getElementById('dlg').hidden=true;
      __k.game.p.pos.copy(W.farm.sites[i]);W.farm.action(__k.game.p.pos).go();
    },i);
    await click('yearOpen');
  };
  await start();
  await open(0);
  for(const id of ['field0','room0','craft0','craft1','room0','craft2'])await click('year-'+id);
  await shot('home');
  const fits=()=>ev(()=>{const d=document.getElementById('farmPanel');return d.scrollWidth<=d.clientWidth+1;});
  assert.ok(await fits());
  await click('yearTab1');await click('year-shop0');await click('year-list0');
  await click('year-shop0');await click('year-premium3');await shot('stalls');
  await click('yearTab2');await click('year-rooster0');await click('year-breed0');
  await click('yearTab3');await shot('cup');
  assert.ok(await fits());
  await click('farmClose');
  await page.setViewport({width:780,height:390,isMobile:true,isLandscape:true,hasTouch:true,deviceScaleFactor:1});
  await start();
  assert.deepEqual(await ev(()=>{
    const d=__k.story.debug,{W}=d, y=W.year.state();
    return [y.room,y.land,y.shop,y.craft,y.orders[1].kind,!!y.hatch,W.extension,W.furnishings.length,W.stock.state().eggs];
  }),[2,1,2,7,3,true,3,3,0]);
  await open(1);await click('yearTab1');assert.ok(await fits());await shot('landscape');await click('farmClose');
  await ev(()=>{
    const d=__k.story.debug,{W,S}=d;
    S.inside=true;W.room.visible=true;__k.game.p.pos.set(0,-40,4.35);d.snapCam();
    const sc=__k.soundscape;sc.tick();sc.sfx.step(.7,true);
  });
  await wait(()=>__k.soundscape.state.inside);
  assert.equal(await ev(()=>__k.soundscape.state.surface),'wood');
  assert.ok(await ev(()=>__k.game.p.pos.z>3.5));
  await shot('veranda');
  await ev(()=>{
    const d=__k.story.debug,{W,S}=d;
    S.inside=false;W.room.visible=false;__k.game.p.pos.copy(W.water.position);d.snapCam();
    const sc=__k.soundscape;sc.tick();sc.sfx.chatter(.5,W.drumStand);
  });
  assert.deepEqual(await ev(()=>[__k.soundscape.state.inside,__k.soundscape.state.animal,Number.isFinite(__k.soundscape.state.pan)]),[false,'quack',true]);
  assert.deepEqual(errors,[]);
  console.log('Homestead upgrades, shop orders, breeding, saved room, phone layouts and spatial audio passed.');
}finally{await browser.close();}
