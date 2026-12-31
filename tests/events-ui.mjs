// Play the four events on a touch phone. Time moves in local calendar days.
import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SW, phoneViewport } from './check.mjs';
fs.mkdirSync('tests/out',{recursive:true});
const browser=await puppeteer.launch({protocolTimeout:180000,args:[...SW,'--no-sandbox','--mute-audio']});
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
  const ev=(f,...args)=>page.evaluate(f,...args);
  const wait=async(f,...args)=>{
    try{await page.waitForFunction(f,{timeout:90000},...args);}
    catch(err){
      console.error('Waiting for',String(f),args,await ev(()=>({
        mode:window.__k?.game?.mode,story:window.d?.S.mode,near:window.d?.S.near?.label,
        rain:window.__k?.weather?.rain,day:localStorage.eventDay,event:window.__k?.meta?.events
      })));
      throw err;
    }
  };
  const tap=async sel=>{await page.waitForSelector(sel,{visible:true,timeout:40000});await page.tap(sel);};
  const shot=name=>page.screenshot({path:'tests/out/events-'+name+'.jpg',quality:93});
  const saved=()=>ev(()=>JSON.parse(localStorage.getItem('khuntau-meta')));
  const act=async label=>{
    await wait(l=>d.S.lock<=0&&d.S.near?.label===l,label);
    await tap('#actBtn');
  };
  const closeTalk=async()=>{
    await wait(()=>!!d.S.dlg);
    for(let i=0;i<4 && await ev(()=>!!d.S.dlg);i++){   // they greet you in Santali first, then tell the news
      await ev(()=>{d.S.dlg.t-=1;});
      await page.keyboard.press('Enter');
    }
    await wait(()=>!d.S.dlg);
  };
  const boot=async()=>{
    await page.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
    await wait(()=>document.getElementById('startBtn').dataset.village==='ready' && (!window.__k || __k.drawn));
    await tap('#startBtn');
    await wait(()=>__k.game.mode==='story'&&__k.story.debug.W.errands&&__k.life);
    await ev(()=>{
      const d=__k.story.debug;
      d.S.dlg=null;document.getElementById('dlg').hidden=true;
      Object.assign(window,{d,p:__k.game.p.pos,farm:d.W.farm});
    });
    await wait(()=>d.S.lock<=0&&__k.meta.events);
    console.log('ok   village ready with', (await saved()).events.kind);
  };
  const market=async()=>{
    await ev(()=>{p.copy(farm.sites[1]);d.snapCam();});
    await act('TRADE');await tap('#marketEvent');
    await wait(()=>document.getElementById('eventNotice')?.open);
  };
  const day=async(n,kind)=>{
    await ev(n=>{localStorage.eventDay=n;},n);
    await wait(k=>__k.meta.events?.kind===k,kind);
    console.log('ok   calendar reached',kind);
  };
  await page.setViewport(phoneViewport);
  await page.evaluateOnNewDocument(()=>{
    localStorage.setItem('khuntau-seen-tips','1');
    localStorage.setItem('khuntau-set',JSON.stringify({sky:'Daylight'}));
    localStorage.eventDay ||= 1;
    Date.now=()=>new Date(2026,2,Number(localStorage.eventDay),12).getTime();
    if(!localStorage.getItem('khuntau-story'))localStorage.setItem('khuntau-story',JSON.stringify({
      ch:3,w:1,kh:1,painted:[1,1,1],chosen:1,oiled:1,garland:1
    }));
    if(!localStorage.getItem('khuntau-meta'))localStorage.setItem('khuntau-meta',JSON.stringify({
      farm:{coins:9,stock:[3,2,1],market:{stock:[7,5,4]}},
      bonds:{gogo:{hearts:3,done:1}}
    }));
  });
  await boot();
  assert.equal((await saved()).events.kind,'wedding');
  await tap('#pauseBtn');await tap('#dirBtn');await tap('#villageEvents');
  await wait(()=>document.getElementById('eventTask'));
  await shot('wedding');
  await tap('#eventTask');
  await wait(()=>!__k.game.menuOpen&&farm.target()?.text==='Join the dancers');
  await ev(()=>{p.copy(farm.target().pos);d.snapCam();});
  await act('DANCE');
  await wait(()=>__k.meta.events.work);
  await market();
  await tap('#eventFinish');await closeTalk();
  const first=await saved();
  assert.equal(first.events.done,'work');
  assert.equal(first.bonds.gogo.hearts,4);
  assert.equal(first.bonds.gogo.done,1);
  assert.equal(first.farm.coins,9+first.events.paid);
  console.log('ok   wedding dance, real directions, host heart and paid once');
  await boot();
  await market();
  assert(!await ev(()=>document.getElementById('eventFinish')||document.getElementById('eventGive')));
  assert(await ev(()=>window.__appBack()&&!document.getElementById('eventNotice').open));
  console.log('ok   saved wedding, back and no second claim');
  await ev(()=>{__k.SET.sky='Rain';});
  await wait(()=>__k.weather.rain>.3);
  await day(2,'failure');
  await market();
  await shot('failure');
  const before=await saved();
  await ev(()=>{
    const put=Storage.prototype.setItem;
    try{Storage.prototype.setItem=()=>{throw Error('full');};document.getElementById('eventGive').click();}
    finally{Storage.prototype.setItem=put;}
  });
  assert.deepEqual(await ev(()=>[farm.balance(),farm.state().stock[0],__k.meta.events.done||null]),[before.farm.coins,3,null]);
  await tap('#eventGive');await closeTalk();
  const rescue=await saved();
  assert.equal(rescue.farm.stock[0],2);
  assert.equal(rescue.events.added,3);
  assert.equal(rescue.events.sky,'wet');
  console.log('ok   reload, rain, a failed donation and a saved rescue harvest');
  await day(3,'project');
  await market();
  await tap('#eventNotice input[value=water]');
  assert(await ev(()=>document.querySelector('#eventNotice input[value=water]').checked));
  await shot('project');
  await tap('#eventGive');await closeTalk();
  assert.equal((await saved()).events.water,true);
  assert.equal((await saved()).events.level,0);
  await ev(()=>{__k.SET.sky='Daylight';});
  await wait(()=>__k.weather.rain<.2);
  await day(4,'fair');
  await ev(()=>{
    const [x,z]=__k.market.B(5.55,2.1);
    p.set(x,0,z);d.S.camYaw=__k.market.rot;d.S.lookT=1e8;d.snapCam();
  });
  await shot('stall');
  await ev(()=>__k.story.setLang('hi'));
  await page.setViewport({...phoneViewport,width:780,height:390,isLandscape:true});
  await market();
  await shot('fair-hi');
  assert(await ev(()=>{
    const ui=document.getElementById('eventNotice');
    return !/[a-z]/i.test(ui.innerText)&&ui.scrollWidth<=ui.clientWidth;
  }));
  await tap('#eventGive');await closeTalk();
  assert.equal((await saved()).events.memories,15);
  assert.deepEqual(errors,[]);
  const fair=await saved();
  assert.equal(fair.events.paid,13+(fair.events.helper?2:0));
  console.log('ok   water stand, extra fair earnings, Hindi and all four contributions saved');
}finally{await browser.close();}
