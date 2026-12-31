import puppeteer from 'puppeteer';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {SW} from './check.mjs';
import {readClearing} from '../public/outdoors.js';

const bad=readClearing({size:9,props:[[-57,-111],['x',0]],flock:[{stage:8}],beds:[Infinity]});
assert.deepEqual(bad,readClearing(null));
assert.deepEqual(readClearing(JSON.parse(JSON.stringify(bad))),bad);
fs.mkdirSync('tests/out',{recursive:true});
const browser=await puppeteer.launch({protocolTimeout:180000,args:[...SW,'--no-sandbox','--mute-audio']});
const page=await browser.newPage(), errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text().slice(-360));});
const ev=(fn,...args)=>page.evaluate(fn,...args);
const wait=(fn,...args)=>page.waitForFunction(fn,{timeout:120000},...args);
try{
  await page.setViewport({width:780,height:390,isMobile:true,hasTouch:true,isLandscape:true});
  await page.evaluateOnNewDocument(hi=>{
    localStorage.setItem('khuntau-seen-tips','1');
    if(hi)localStorage.setItem('khuntau-lang','hi');
    localStorage.setItem('khuntau-story',JSON.stringify({ch:3,painted:[1,1,1],chosen:1,oiled:1,garland:1}));
    if(!localStorage.getItem('khuntau-meta'))localStorage.setItem('khuntau-meta',JSON.stringify({farm:{coins:7,stock:[2]}}));
  },!!process.env.HI);
  await page.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
  await wait(()=>document.getElementById('startBtn').dataset.village==='ready' && (!window.__k || __k.drawn));
  await page.tap('#startBtn');
  await wait(()=>__k.story?.debug.W.routes?.canTravel?.());
  const report=await ev(()=>{
    const {game,story,player,input}=__k,{S,W}=story.debug,q=game.p.pos,a=W.outdoors;
    Object.assign(S,{lock:0,dlg:null,dayCard:false,inside:false,mode:'walk'});
    input.x=input.y=0;
    const check=(ok,msg)=>{if(!ok)throw Error(msg+' at '+q.toArray()+' in '+a.mode);};
    const step=(n=1)=>{
      while(n--){
        story.restorePose();story.update(.05);player.mixer.update(.05);story.riderPose();story.finishPose(.05);
      }
    };
    const at=(x,z)=>{q.set(x,0,z);step();};
    const tap=label=>{
      step();check(S.label===label,'Wanted '+label+' got '+S.label);S.act=true;step();
    };
    const saved=()=>JSON.parse(localStorage.getItem('khuntau-meta')).clearing;
    const before=W.farm.balance();
    story.farmLabels();document.getElementById('lakeGuide').click();
    check(W.farm.target()?.pos.x===-36,'Directions');
    for(let x=-16;x>=-32;x-=.25){at(x,-112);check(Math.abs(x-q.x)<.01,'Discontinuous trail');}
    at(-33,-107);tap('RIDE');input.y=-1;step(11);input.y=0;
    check(a.mode==='cart' && Math.hypot(q.x+33,q.z+107)>.4,'Cart stuck');
    tap('STOP');
    at(-39,-112);tap('CLIMB');step(34);check(q.y>3,'Tree');tap('DOWN');step(34);check(!q.y,'Descend');
    at(-44,-120.6);tap('CLIMB');step(34);check(q.y===3,'Roof');tap('DOWN');step(34);
    const probe=q.clone();
    for(const [x,z,min] of [[-35,-115,.59],[-42,-119,.65],[-33,-117,.75],[-45,-95.35,.38]]){
      probe.set(x,0,z);a.bound(probe,true);
      check(Math.hypot(probe.x-x,probe.z-z)>=min,'Missing tyre contact at '+[x,z]);
    }
    at(-35,-115);tap('LIFT');
    probe.set(-35,0,-115);a.bound(probe,true);
    check(probe.x===-35 && probe.z===-115,'Carried pot left an invisible obstacle');
    at(-36,-118);tap('PLACE');
    check(saved().props[0][1]<-117,'Carry');
    at(-36,-99);tap('BUILD');tap('SOW');check(saved().beds[0]>Date.now(),'Rice timer');
    const now=Date.now;let add=65000;Date.now=()=>now()+add;
    tap('REAP');at(-41,-99);
    const write=Storage.prototype.setItem;
    try {
      Storage.prototype.setItem=function(k,v){
        if(k==='khuntau-meta')throw Error('quota');
        return write.call(this,k,v);
      };
      tap('BUILD');
    } finally {Storage.prototype.setItem=write;}
    check(saved().size===1 && W.farm.balance()===before+3,'Failed save charged coins');
    tap('BUILD');
    check(saved().size===2 && W.farm.balance()===before-1,'Harvest or expansion');
    for(let x=-19;x>=-32;x-=.25){at(x,-96);check(Math.abs(x-q.x)<.01,'Footpath');}
    check(saved().found===1,'Shortcut');
    for(let x=-69;x>=-82;x-=.25){at(x,-123);check(Math.abs(x-q.x)<.01,'Cave');}
    check(saved().found===3 && W.farm.balance()===before+3,'Discovery');
    at(-72,-123);at(-82,-123);check(W.farm.balance()===before+3,'Duplicate discovery');
    let caught=false;
    for(let x=-40;x<-33 && !caught;x+=.75)for(let z=-106;z<=-102 && !caught;z+=.75){
      at(x,z);if(S.label==='CATCH'){S.act=true;step();caught=true;}
    }
    check(caught && saved().flock[0].stage===1,'Catch');
    at(-42,-94);tap('FEED');step();check(S.label==='CHECK','Rest');
    add+=31000;tap('FEED');add+=31000;tap('EGGS');
    check(saved().flock[0].stage===3 && W.farm.balance()===before+5,'Hen');
    at(-48,-111);tap('ROW');input.y=-1;step(19);input.y=0;
    check(a.mode==='boat'&&Math.hypot(q.x+57,q.z+111)<7.66,'Boat');
    tap('EXIT');
    if(!a.active)at(-57,-111);
    check(a.mode==='swim','Swimming');input.y=-1;step(210);input.y=0;check(!a.active,'Shore');
    at(-57,-101.4);tap('FISH');S.tap=true;step(3);
    check(S.mode==='fish'&&W.float.visible&&W.float.position.z<-102,'Fishing');
    document.getElementById('tapQuit').click();Date.now=now;
    at(-66.6,-111);tap('FISH');S.tap=true;step(3);
    check(saved().found===15 && W.float.position.x>-66.5,'West bank');
    document.getElementById('tapQuit').click();
    at(-46,-99);tap('BUILD');tap('SOW');
    check(saved().size===3 && saved().beds[2]>Date.now(),'Last bed');
    at(-42,-106);S.camYaw=0;S.camPitch=.54;
    return [a.mode,saved(),W.farm.balance()];
  });
  assert.equal(report[1].size,3);
  assert.equal(report[1].flock[0].stage,3);
  console.log('ok   trails, cave, boat, swimming, both fishing spots, climbing, cart, props, hens and all three rice beds');
  await new Promise(r=>setTimeout(r,1700));
  await page.screenshot({path:'tests/out/lake.jpg'});
  await ev(()=>{
    const {game,story}=__k,{S,snapCam}=story.debug;
    game.p.pos.set(-39,0,-112);story.update(.05);
    S.act=true;
    for(let i=0;i<36;i++)story.update(.05);
    snapCam();
  });
  await wait(()=>__k.story.debug.S.label==='DOWN');
  await page.screenshot({path:'tests/out/lake-perch.jpg'});
  await page.reload({waitUntil:'domcontentloaded'});
  await wait(()=>document.getElementById('startBtn').dataset.village==='ready' && (!window.__k || __k.drawn));
  await page.tap('#startBtn');
  await wait(()=>__k.story?.debug.W.routes?.canTravel?.());
  const restored=await ev(()=>{
    const {W,S}=__k.story.debug;
    Object.assign(S,{lock:0,dlg:null,dayCard:false,inside:false,mode:'walk'});
    __k.game.p.pos.set(-46,0,-99);__k.story.update(.05);
    return [S.label,W.farm.balance()];
  });
  assert(['CHECK','REAP'].includes(restored[0]));
  assert.equal(restored[1],report[2]);
  assert.deepEqual(errors,[]);
  console.log('ok   failed write rolled back and planted bed survived reload');
}finally{await browser.close();}
