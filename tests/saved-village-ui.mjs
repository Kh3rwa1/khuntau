import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {SW} from './check.mjs';
const url='http://127.0.0.1:8787/?debug&q=low',errors=[];
fs.mkdirSync('tests/out',{recursive:true});
const browser=await puppeteer.launch({protocolTimeout:200000,args:[...SW,'--no-sandbox','--mute-audio']});
try{
  const page=await browser.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:780,height:390,isLandscape:true,isMobile:true,hasTouch:true,deviceScaleFactor:1});
  await page.evaluateOnNewDocument(()=>{
    localStorage.setItem('khuntau-name','Biru');
    localStorage.setItem('khuntau-seen-tips','1');
    localStorage.setItem('khuntau-lang','hi');
    localStorage.setItem('khuntau-story',JSON.stringify({ch:3,kh:1,w:1,painted:[1,1,1],chosen:1,oiled:1,garland:1}));
    window.el=id=>document.getElementById(id);
    window.button=key=>document.querySelector('[data-work="'+key+'"]');
  });
  const ev=(...args)=>page.evaluate(...args);
  const wait=f=>page.waitForFunction(f,{timeout:140000,polling:120});
  const load=async path=>{
    await page.goto(path,{waitUntil:'domcontentloaded'});
    await wait(()=>!el('savedBtn').disabled);
  };
  async function walk(){
    await wait(()=>__k.net.id&&!el('lobbyScreen').hidden&&!el('walkBtn').hidden);
    assert(await ev(()=>el('openBtn').hidden&&!location.href.includes(__k.net.kept.invite)));
    await ev(()=>el('walkBtn').click());
    await wait(()=>__k.game.mode==='story'&&__k.story.debug.W.team&&__k.story.debug.W.routes.canTravel());
    await ev(()=>{el('pauseBtn').click();el('teamBtn').click();});
    await wait(()=>el('teamMenu')?.open&&button('photo'));
  }
  await load(url);
  await ev(()=>{el('friendsBtn').click();el('savedBtn').click();});
  await wait(()=>el('savedMenu')?.open);
  assert(await ev(()=>el('savedHeading').textContent.includes('गाँव')&&window.__appBack()&&!el('savedMenu').open));
  await ev(()=>el('savedBtn').click());await wait(()=>el('savedMenu').open);
  await page.screenshot({path:'tests/out/saved-private.jpg'});
  await page.tap('[data-saved="new"]');
  await walk();
  const link=await ev(()=>__k.net.kept.invite);
  await ev(()=>button('photo').click());
  await wait(()=>button('remove1'));
  await ev(()=>__k.net.ws.send(JSON.stringify({t:'bye'})));
  await load(url+'#village='+link);
  await wait(()=>el('savedMenu')?.open);
  assert(await ev(()=>!__k.net.ws&&document.querySelector('[data-saved="return0"]')!==null));
  await page.tap('[data-saved="return0"]');
  await walk();
  await wait(()=>button('remove1'));
  await ev(()=>button('remove1').click());await wait(()=>!button('remove1'));
  assert.deepEqual(errors,[]);
  console.log('ok   Hindi private invitation, Back, hidden listing, reload and removing an earlier photo');
}finally{await browser.close();}

