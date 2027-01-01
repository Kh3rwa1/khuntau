// Phone controls, physical doors, shop transactions and a return visit.
import puppeteer from 'puppeteer';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {SW,phoneViewport} from './check.mjs';
fs.mkdirSync('tests/out',{recursive:true});
const browser=await puppeteer.launch({protocolTimeout:180000,args:[...SW,'--no-sandbox','--mute-audio']});
const page=await browser.newPage(), errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
const ev=(fn,...args)=>page.evaluate(fn,...args);
const wait=(fn,...args)=>page.waitForFunction(fn,{timeout:100000},...args);
const shot=name=>page.screenshot({path:'tests/out/interior-'+name+'.jpg',quality:90});
const tap=async sel=>{await page.waitForSelector(sel,{visible:true,timeout:40000});await page.tap(sel);};
const act=async label=>{await wait(l=>d.S.near?.label===l,label);await tap('#actBtn');};
const move=(x,z)=>ev((x,z)=>{p.pos.x=x;p.pos.z=z;d.snapCam();},x,z);
async function doors(n) {
  const names=await ev(()=>{
    const original=p.pos.clone();
    const names=v.places().map(a=>{
      p.pos.copy(a.pos);
      d.collide(p.pos);
      return v.entrance(p.pos)?.text===a.name?a.name:null;
    });
    p.pos.copy(original);
    return names;
  });
  assert.equal(names.length,n);
  assert(!names.includes(null),'blocked door '+JSON.stringify(names));
  console.log('Reachable doors',names.join(', '));
}
async function enter(i){
  const where=await ev(i=>{
    const a=v.places()[i];
    p.pos.copy(a.pos);p.yaw=a.rot+Math.PI;d.S.camYaw=a.rot;
    d.collide(p.pos);d.snapCam();return p.pos.toArray();
  },i);
  await wait(i=>d.S.near?.text===v.places()[i].name,i);
  assert.equal(await ev(()=>document.getElementById('actBtn').dataset.door),await ev(i=>v.places()[i].name,i));
  await act('ENTER');
  await wait(()=>v.active && d.S.lock<=0);
  assert(await ev(()=>__k.story.area()===2 && !__k.story.canTravel() && !d.W.room.visible && d.S.inside && __k.story.roadOffset()===0));
  return where;
}
async function leave(where){
  await move(3,1.15);await act('GO OUT');
  await wait(()=>!v.active && !d.S.inside && d.S.lock<=0);
  assert(await ev(a=>p.pos.distanceTo(p.pos.clone().fromArray(a))<.05,where),'returned to the same threshold');
}
async function visit(id,n){
  await ev(id=>__k.story.travel(id),id);
  await wait(id=>__k.story.area()===id && d.W.routes.built && d.S.lock<=0,id);
  await doors(n);
}
try {
  await page.setViewport(phoneViewport);
  await page.evaluateOnNewDocument(()=>{
    localStorage.setItem('khuntau-seen-tips','1');
    localStorage.setItem('khuntau-story',JSON.stringify({ch:3,w:1,kh:1,painted:[1,1,1],chosen:1,oiled:1,garland:1}));
  });
  await page.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
  await wait(()=>document.getElementById('startBtn').dataset.village==='ready' && (!window.__k || __k.drawn));
  await tap('#startBtn');
  await wait(()=>__k.game.mode==='story' && __k.story.debug.W.visits && __k.story.debug.S.lock<=0);
  await ev(()=>{
    const d=__k.story.debug;
    d.S.dlg=null;document.getElementById('dlg').hidden=true;d.S.mode='walk';
    Object.assign(window,{d,p:__k.game.p,v:d.W.visits});
  });
  await doors(10);
  await tap('#pauseBtn');await tap('#dirBtn');await tap('#interiorGuide');
  await wait(()=>document.getElementById('visitList')?.open);
  assert(await ev(()=>{
    const list=document.getElementById('visitList');
    return list.scrollWidth<=list.clientWidth+1 && list.querySelectorAll('section button').length===10;
  }));
  await shot('list');
  await tap('[data-place="1-5"]');
  await wait(()=>!__k.game.menuOpen && document.getElementById('objText').textContent==='Indigo loom');
  let where=await enter(5);
  await shot('loom');
  await wait(()=>!!v.host);
  const hostWork=await ev(()=>{
    const original=p.pos.clone(), a=v.host.wrap, at=a.position.clone();
    p.pos.set(-2.7,p.pos.y,1.3);
    let shelf=false, bench=false;
    for(let i=0;i<210;i++){
      v.update(.05);
      shelf ||= Math.cos(a.rotation.y)<-.93;
      bench ||= Math.sin(a.rotation.y)<-.96;
    }
    p.pos.set(.91,p.pos.y,-.1);
    for(let i=0;i<24;i++)v.update(.05);
    const ready=Math.cos(a.rotation.y)>.99;
    p.pos.copy(original);
    return shelf && bench && ready && at.equals(a.position);
  });
  assert(hostWork,'the host checks the shelf and workbench and turns to a visitor without obstructing the door');
  await move(-1.62,-.08);await act('WEAVE');
  await wait(()=>JSON.parse(localStorage.getItem('khuntau-meta')).visits['1-5']===2);
  await move(.9,-.33);await act('TALK');
  await wait(()=>d.S.dlg);
  assert(await ev(()=>d.S.dlg.body===v.host && v.host.wrap.visible),'the current host speaks after the weave');
  assert.match(await ev(()=>document.getElementById('dlgNote').textContent),/Your stripe/);
  assert.match(await ev(()=>document.getElementById('dlgText').textContent),/I made clothes\./); assert.match(await ev(()=>document.getElementById('dlgSat').textContent),/ᱞᱩᱜᱽᱲᱤ/);   // and says a whole Santali speech
  await ev(()=>{d.S.dlg.t-=1;});await page.keyboard.press('Enter');
  await wait(()=>!d.S.dlg);
  await leave(where);
  await wait(()=>d.S.near?.label==='ENTER');
  assert.equal(await ev(()=>document.getElementById('objText').textContent),'Beat the tamak',
    'the nearby door still offers entry while the story points to the drum');
  assert(await ev(()=>d.W.marker.visible && d.W.marker.position.equals(d.W.drumStand)));
  for(const [i,label,selector] of [[8,'TRADE','#farmClose'],[9,'WEIGH','#scaleClose']]){
    where=await enter(i);await move(-1.62,-.08);await act(label);
    await tap(selector);await leave(where);
  }
  await visit(3,6);
  where=await enter(5);await move(-1.62,-.08);await act('COLLECT');
  await wait(()=>d.W.routes.target().pos===d.W.routes.gate);
  await leave(where);
  await visit(4,12);
  const coins=await ev(()=>d.W.farm.balance());
  where=await enter(11);await move(-1.62,-.08);await act('DELIVER');
  await wait(n=>d.W.farm.balance()===n+6,coins);
  await leave(where);
  where=await enter(8);await leave(where);
  await ev(()=>__k.story.setLang('hi'));
  await tap('#pauseBtn');await tap('#dirBtn');await tap('#interiorGuide');
  await wait(()=>document.getElementById('visitList')?.open);
  assert.doesNotMatch(await ev(()=>document.getElementById('visitList').innerText),/[a-z]{3,}/i);
  assert.deepEqual(errors,[]);
  console.log('OK guest rooms, local trade and inter-village shops');
} finally {await browser.close();}
