// Separate saves and separate sockets, with the actual Worker and Durable Object.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer';
import {SW} from './check.mjs';
const url='http://127.0.0.1:8787/?debug&q=low';
fs.mkdirSync('tests/out',{recursive:true});
const errors=[],browser=await puppeteer.launch({protocolTimeout:180000,args:[...SW,'--no-sandbox','--mute-audio','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function phone(name){
  const ctx=await browser.createBrowserContext(),page=await ctx.newPage();
  const landscape=name==='Asha';
  await page.setViewport({width:landscape?780:390,height:landscape?390:780,deviceScaleFactor:1,isMobile:true,isLandscape:landscape,hasTouch:true});
  const ev=(...a)=>page.evaluate(...a),wait=(f,...args)=>page.waitForFunction(f,{timeout:100000,polling:100},...args);
  page.on('pageerror',e=>{console.log(e.message);errors.push(e.message);});
  page.on('console',m=>{if(/TypeError|ReferenceError|shader error/i.test(m.text())){errors.push(m.text());console.log(m.text());}});
  await page.evaluateOnNewDocument(n=>{
    localStorage.setItem('khuntau-name',n);
    if(n==='Biru')localStorage.setItem('khuntau-lang','hi');
    localStorage.setItem('khuntau-seen-tips','1');
    localStorage.setItem('khuntau-story',JSON.stringify({ch:3,kh:1,w:1,painted:[1,1,1],chosen:1,oiled:1,garland:1}));
    if(n==='Asha')localStorage.setItem('khuntau-meta',JSON.stringify({house:{owned:['indigo','flags'],active:['indigo','bare','flags','earth']}}));
  },name);
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await wait(()=>document.getElementById('startBtn').dataset.village==='ready' && (!window.__k || __k.drawn));
  await ev(n=>{
    window.el=id=>document.getElementById(id);
    window.btn=key=>document.querySelector('[data-work="'+key+'"]');
    window.debug=()=>__k.story.debug;
    el('friendsBtn').click();el('nameIn').value=n;
  },name);
  const open=async()=>{
    await ev(()=>{
      if(!__k.game.menuOpen)el('pauseBtn').click();
      if(!el('teamMenu').open)el('teamBtn').click();
    });
    await wait(()=>el('teamMenu').open&&btn('home')||el('teamMenu').open&&btn('exit'));
  };
  const click=async id=>{
    await wait(k=>btn(k)&&!btn(k).disabled,id);
    await sleep(180);
    await ev(k=>btn(k).click(),id);
  };
  const resume=()=>ev(()=>{
    if(el('teamMenu')?.open)el('teamClose').click();
    if(__k.game.menuOpen)el('resumeBtn').click();
  });
  const shot=title=>page.screenshot({path:'tests/out/team-'+title+'.jpg'});
  return {page,open,ev,wait,click,resume,shot};
}
let a,b;
try{
  a=await phone('Asha');
  await a.ev(()=>el('createBtn').click());
  await a.wait(()=>__k.net.id&&!el('lobbyScreen').hidden);
  const code=await a.ev(()=>__k.net.code);
  b=await phone('Biru');
  await b.ev(code=>{el('codeIn').value=code;el('joinBtn').click();},code);
  for(const p of [a,b])await p.wait(()=>__k.net.roster.length===2&&!el('walkBtn').hidden);
  for(const p of [a,b])await p.ev(()=>el('walkBtn').click());
  for(const p of [a,b]){
    await p.wait(()=>__k.game.mode==='story'&&debug().W.team&&debug().W.routes.canTravel());
    await p.open();
  }
  const aid=await a.ev(()=>__k.net.id),bid=await b.ev(()=>__k.net.id);
  await a.shot('directory');
  console.log('ok   both members in the Together panel');
  await a.click('home');
  await b.click('visit'+aid);
  await b.wait(()=>debug().S.inside && debug().W.team.guest && !__k.game.menuOpen);
  // Wait until the door transition finishes. Check the actual visible meshes
  // separately from the guest's save, then put both players in the same room.
  await b.wait(()=>debug().S.lock<=0 && Number(getComputedStyle(el('fade')).opacity)===0);
  assert(await b.ev(()=>['Home indigo','Home flags'].every(n=>debug().W.room.getObjectByName(n)?.visible)));
  await a.resume();
  await a.ev(()=>debug().enterHouse());
  await a.wait(id=>debug().S.inside && __k.net.remotes.get(id)?.a.wrap.visible,bid);
  await b.wait(id=>__k.net.remotes.get(id)?.a.wrap.visible,aid);
  await b.shot('house');
  assert(await b.ev(()=>el('decorateBtn').hidden && !JSON.parse(localStorage.getItem('khuntau-meta')).house));
  await b.ev(()=>debug().leaveHouse());
  await b.wait(()=>!debug().S.inside&&!debug().W.team.guest&&debug().S.lock<=0);
  assert(await b.ev(()=>['Home indigo','Home flags'].every(n=>!debug().W.room.getObjectByName(n)?.visible)));
  await a.ev(()=>debug().leaveHouse());
  await a.wait(()=>!debug().S.inside&&debug().S.lock<=0);
  console.log('ok   host and visitor see each other, borrowed decorations and read-only return home');
  await a.resume();
  await a.ev(()=>{
    const {W}=debug(),v=W.rides.fleet[1];
    W.rides.action(v.mesh.position).go();
  });
  const bike=await a.ev(()=>__k.game.p.pos.toArray());
  await b.ev(pos=>{__k.game.p.pos.fromArray(pos);__k.game.p.pos.x+=.5;},bike);
  await b.wait(id=>__k.net.remotes.get(id)?.bike,aid);
  await a.open();await a.click('seat');await b.open();await b.click('ride'+aid);
  await b.wait(()=>debug().W.team.passenger);
  await a.resume();
  await a.ev(()=>{
    const {game}=__k,v=debug().W.rides.current;
    game.p.pos.set(12,0,0);v.mesh.position.copy(game.p.pos);
  });
  await b.wait(()=>Math.abs(__k.game.p.pos.x-12)<1);
  await b.shot('passenger');
  // Sample the road, both village gates and the return home. Only the driver
  // moves in the test. The passenger must change maps through real snapshots.
  for(const [x,z,area] of [[-13,-66,1],[0,-407,3],[0,-400,1],[0,-827,4],[0,-780,1],[12,0,1]]){
    await a.ev((x,z)=>{
      const {game}=__k,v=debug().W.rides.current;
      game.p.pos.set(x,0,z);v.mesh.position.copy(game.p.pos);
    },x,z);
    await a.wait(area=>debug().W.routes.area===area,area);
    await b.wait((z,area)=>debug().W.routes.area===area&&Math.abs(__k.game.p.pos.z-z)<2&&debug().W.team.passenger,z,area);
  }
  console.log('ok   both players reached River, Hill and home on the motorcycle');
  await b.ev(()=>{debug().S.act=true;});
  await b.wait(()=>!debug().W.team.passenger);
  await a.ev(()=>debug().W.rides.action(__k.game.p.pos).go());
  console.log('ok   offered seat, boarding, following a driver and getting off');
  const meet=async(x,z)=>{
    for(const p of [a,b]){
      await p.resume();
      await p.ev((x,z)=>{__k.game.p.pos.set(x,0,z);debug().snapCam();},x+(p===a?-.84:.84),z+.88);
    }
    for(const p of [a,b]){
      await p.wait((x,z)=>__k.net.snaps.at(-1).ps.every(r=>Math.hypot(r[1]-x,r[2]-z)<3.9),x,z);
      await p.open();
    }
  };
  await meet(28,12);
  await a.click('field');await b.click('field');
  await a.wait(()=>btn('field').textContent.includes('Harvest together'));
  await a.click('field');await a.click('giftrice'+bid);
  await b.wait(()=>el('teamMenu').textContent.includes('चावल 2'));
  await b.click('giftflowers'+aid);
  await a.wait(()=>el('teamMenu').textContent.includes('Flowers 2'));
  console.log('ok   cooperative harvest and gifts in both directions');
  await meet(-19.44,-7.1);
  await a.click('pond');await b.click('pond');
  await a.wait(()=>btn('pond').textContent.includes('Pull the net'));
  await a.click('pond');await b.wait(()=>el('teamMenu').textContent.includes('मछली 1'));
  console.log('ok   group fishing');
  await meet(27,7);
  for(const job of ['shelter','bench']){
    await a.click(job);await b.click(job);await a.click(job);
    await b.wait(k=>btn(k).textContent.includes('3/3'),job);
  }
  await a.click('party');await b.click('party');
  await a.wait(()=>btn('party').textContent.includes('Dancing together'));
  await a.resume();await b.resume();
  await a.shot('celebration');
  console.log('ok   two construction projects and celebration');
  await a.open();await a.click('photo');await b.open();
  await b.click('view1');await b.wait(()=>el('teamMenu').querySelector('canvas'));
  assert(await b.ev(()=>{
    const cv=el('teamMenu').querySelector('canvas');
    cv.scrollIntoView();return new Set(cv.getContext('2d').getImageData(0,0,144,81).data).size>20;
  }));
  await b.shot('photo');
  await a.click('remove1');await b.wait(()=>!btn('view1'));
  assert(await b.ev(()=>window.__appBack()&&!el('teamMenu').open&&__k.game.menuOpen));
  console.log('ok   room photo, viewing on the other phone, removal and Back');
  assert.deepEqual(errors,[]);
}catch(e){
  for(const p of [a,b])if(p){
    console.log(await p.ev(()=>({mode:__k.game.mode,here:__k.game.p.pos,inside:debug()?.S.inside,
      buttons:el('teamMenu')?.innerText?.slice(0,650)})).catch(()=>null));
  }
  throw e;
}finally{await browser.close();}
