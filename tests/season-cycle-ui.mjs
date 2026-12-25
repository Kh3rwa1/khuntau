import puppeteer from 'puppeteer';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {SW} from './check.mjs';
const TAB = id => { const p = document.getElementById(id)?.closest('#farmPanel .page[hidden]'); if (p) document.querySelectorAll('#farmPanel .ptabs button')[[...p.parentElement.querySelectorAll('.page')].indexOf(p)].click(); }; // the farm and the market show one page at a time: open the one this button is on
fs.mkdirSync('tests/out',{recursive:true});
const browser=await puppeteer.launch({protocolTimeout:180000,args:[...SW,'--no-sandbox','--mute-audio']});
try{
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
  page.on('console',m=>{if(/THREE.WebGLProgram: Shader Error/.test(m.text()))errors.push(m.text());});
  const screen=(width,height)=>page.setViewport({width,height,isMobile:true,isLandscape:width>height,hasTouch:true,deviceScaleFactor:1});
  const ev=(f,...args)=>page.evaluate(f,...args);
  const wait=(f,...args)=>page.waitForFunction(f,{timeout:120000},...args);
  const shot=name=>page.screenshot({path:'tests/out/season-'+name+'.jpg',type:'jpeg',quality:90});
  const tap=async sel=>{
    await page.waitForSelector(sel,{visible:true,timeout:30000});
    await page.tap(sel);
  };
  await screen(780,390);
  await page.evaluateOnNewDocument(()=>{
    const clock=Date.now, offset=Date.parse('2026-12-22T08:00:00Z')-clock();
    window.week=0;Date.now=()=>clock()+offset+week*604800000;
    localStorage.setItem('khuntau-seen-tips','1');
    localStorage.setItem('khuntau-story',JSON.stringify({ch:3,chosen:1,oiled:1,garland:1,painted:[1,1,1]}));
    localStorage.setItem('khuntau-meta',JSON.stringify({farm:{coins:20,seeds:[0,1,1]},gatherings:{ribbons:1}}));
  });
  await page.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
  await wait(()=>document.getElementById('startBtn').dataset.village==='ready' && (!window.__k || __k.drawn));
  await tap('#startBtn');
  await wait(()=>__k.game.mode==='story'&&__k.routines?.debug.R.length>1&&__k.story.debug.S.lock<=0&&!__k.story.debug.W.games.stub);
  await ev(()=>{
    const d=__k.story.debug, p=__k.game.p, site=d.W.farm.sites[0];
    d.S.dlg=null;document.getElementById('dlg').hidden=true;
    const yaw=Math.atan2(site.x,site.z);
    p.pos.copy(site).multiplyScalar(1-2.45/site.length());p.vel.set(0,0,0);p.yaw=yaw;
    d.S.camYaw=yaw+Math.PI;d.snapCam();
  });
  const names=['Winter','Summer','Monsoon','Harvest season'], rows=[];
  for(let i=0;i<4;i++){
    await ev(i=>{window.week=i;},i);
    await wait(i=>__k.surfaces.climate.value.w===i,i);
    rows.push(await ev(()=>{
      const d=__k.routines.debug, counts={};
      d.dbg.hour=8;
      for(let i=0;i<600;i++){
        const kind=d.chooseActivity('',(i+.5)/600);
        counts[kind]=(counts[kind]||0)+1;
      }
      d.dbg.hour=null;
      return counts;
    }));
    await shot(names[i].split(' ')[0].toLowerCase());
  }
  for(const [i,kind] of ['talk','pump','door','field'].entries())
    assert.equal(rows[i][kind],Math.max(...rows.map(r=>r[kind])));
  console.log('OK changing scenery and morning activities across four seasons');
  await ev(()=>{
    const {W}=__k.story.debug;
    __k.game.p.pos.copy(W.farm.sites[0]);W.farm.action(__k.game.p.pos).go();
  });
  await wait(()=>document.querySelector('#farmCalendar')?.textContent.includes('All crops'));
  const fast=()=>ev(()=>[...document.querySelectorAll('[id^="plant0-"]')].filter(b=>b.textContent.includes('★')).map(b=>b.id));
  assert.equal((await fast()).length,3);
  await ev(()=>{window.week=4;});
  await wait(()=>document.querySelector('#farmCalendar')?.textContent.includes('Winter'));
  assert.deepEqual(await fast(),['plant0-2']);
  await page.waitForFunction(id => document.getElementById(id), {}, 'farmCalendar'); await page.evaluate(TAB, 'farmCalendar'); await tap('#farmCalendar');
  await wait(()=>document.querySelector('#almanac[open] nav .earned'));
  await shot('wide');
  await page.keyboard.press('Escape');
  await wait(()=>!document.getElementById('almanac').open&&document.getElementById('farmPanel').open);
  await tap('#farmClose');
  await wait(()=>__k.story.debug.S.lock<=0);
  await screen(390,780);
  await tap('#pauseBtn');await tap('#dirBtn');await tap('#seasonOpen');
  const fits=()=>ev(()=>{const d=document.getElementById('almanac');return d.open&&d.scrollWidth<=d.clientWidth+1;});
  for(let i=0;i<4;i++){
    await tap('#almanac nav button:nth-child('+(i+1)+')');
    assert(await fits());
    assert.equal(await ev(()=>document.querySelector('#almanac h2').firstChild.textContent),names[i]);
    assert.equal(await ev(()=>document.querySelectorAll('#almanac section button').length),i===0?1:0);
    await shot('calendar-'+i);
  }
  await ev(()=>window.__appBack());
  assert(await ev(()=>!document.getElementById('almanac').open&&__k.game.menuOpen));
  await ev(()=>__k.story.setLang('hi'));
  await tap('#seasonOpen');
  await tap('#almanac nav button:nth-child(4)');
  assert(await fits());
  assert(!/[a-z]{3}/i.test(await ev(()=>document.getElementById('almanac').innerText)));
  await shot('hi');
  await tap('#almanac nav button:first-child');await tap('#almanac section button');
  await wait(()=>__k.story.debug.W.games.active==='tusu');
  assert.deepEqual(errors,[]);
  console.log('OK open farm rollover, saved ribbon, four illustrated previews, Hindi, Back and festival travel');
}finally{await browser.close();}
