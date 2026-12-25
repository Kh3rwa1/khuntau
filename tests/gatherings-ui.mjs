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
  await page.screenshot({path:'tests/out/gather-'+name+'.jpg',quality:87});
};
const ready=id=>wait(id=>__k.game.mode==='story'&&__k.story.area()===id&&__k.story.debug.S.lock<=0,id);
async function start(){
  await wait(()=>document.getElementById('startBtn').dataset.village==='ready' && (!window.__k || __k.drawn));
  await tap('#startBtn');await ready(1);
  await ev(()=>{__k.story.debug.S.dlg=null;document.getElementById('dlg').hidden=true;});
}
const coins=()=>ev(()=>__k.story.debug.W.farm.balance());
async function open(id){
  await wait(()=>__k.story.debug.S.lock<=0);
  await tap('#pauseBtn');await tap('#dirBtn');await tap('#play-'+id);
  await wait(id=>__k.story.debug.W.games.active===id,id);
}
const completed=()=>wait(()=>!__k.story.debug.W.games.active);
// What a festival stage is drawn with: its meshes, how many are people (skinned character models), and how many
// materials it has that nothing else in the game uses.
const stage=id=>ev(id=>{
  const root=__k.scene.children.find(o=>o.name==='festival '+id),here=new Set(),rest=new Set();let meshes=0,people=0;
  __k.scene.traverse(o=>{
    if(!o.isMesh)return;
    let inside=false;for(let p=o;p;p=p.parent)if(p===root)inside=true;
    (inside?here:rest).add(o.material);
    if(inside&&o.visible){meshes++;if(o.isSkinnedMesh)people++;}
  });
  return {meshes,people,own:[...here].filter(m=>!rest.has(m)).length};
},id);
const pad=i=>tap('#gatherPads button:nth-child('+i+')');
const data=()=>ev(()=>JSON.parse(localStorage.getItem('khuntau-meta')));
try{
  await page.setViewport({width:780,height:390,isMobile:true,hasTouch:true,isLandscape:true});
  await page.evaluateOnNewDocument(hi=>{
    const start=Date.now(), winter=Date.parse('2026-12-22T08:00:00Z'), clock=Date.now;
    Date.now=()=>winter+clock()-start;
    localStorage.setItem('khuntau-seen-tips','1');
    if(hi)localStorage.setItem('khuntau-lang','hi');
    localStorage.setItem('khuntau-story',JSON.stringify({ch:3,painted:[1,1,1],chosen:1,oiled:1,garland:1}));
    if(!localStorage.getItem('khuntau-meta'))localStorage.setItem('khuntau-meta',JSON.stringify({farm:{coins:7,stock:[2]},house:{owned:['indigo']},routes:{3:1}}));
  },!!process.env.HI);
  await page.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
  await start();
  await wait(()=>__k.crowd.length>0);   // the villagers' models are in: the stages use them
  await open('baha');await shot('baha');
  assert.deepEqual(await stage('baha'),{meshes:3,people:0,own:0});
  for(let i=0;i<3;i++){
    // Follow the marker with the same collision checks as a walker. Stop at the first chance to gather.
    const remaining=await ev(()=>{
      const d=__k.story.debug, p=__k.game.p.pos, goal=d.W.games.target().pos, dir=p.clone();
      for(let n=0;n<160 && p.distanceTo(goal)>1.85;n++) {
        dir.subVectors(goal,p).normalize(); p.addScaledVector(dir,.09); d.collide(p);
      }
      return p.distanceTo(goal);
    });
    assert(remaining<=1.85,'walk to flower '+(i+1)+' stopped '+remaining+' m away');
    await wait(()=>__k.story.debug.S.label==='GATHER'&&__k.story.debug.S.lock<=0);
    await tap('#actBtn');
    await wait(i=>!__k.story.debug.W.games.active||__k.story.debug.W.games.target().text.endsWith((i+1)+'/3'),i);
  }
  await completed();assert.equal(await coins(),12);
  console.log('OK Baha trail');
  await open('karam');
  assert.equal(await ev(()=>document.getElementById('gatherName').textContent),process.env.HI?'करम · ढोल की ताल दोहराएँ':'Karam · Echo the drum rhythm');
  await tap('#gatherListen');await pad(2);
  assert(await ev(()=>document.getElementById('gatherCue').textContent.includes('1/3')));
  await shot('karam');
  assert.deepEqual(await stage('karam'),{meshes:5,people:4,own:0});   // the branch and four villagers (a budget phone), every one a real character model
  for(const side of 'LRLRLLRLRRLL')await pad(side==='L'?1:2);
  await completed();assert.equal(await coins(),17);
  console.log('OK Karam echo and retry');
  await open('tusu');await pad(1);await pad(2);await pad(1);await tap('#gatherUndo');await pad(3);await shot('tusu');
  assert.deepEqual(await stage('tusu'),{meshes:4,people:0,own:0});    // the frame and three tiers: four draws (it was 22)
  await ev(()=>{window.saveFn=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('full')};});
  await tap('#gatherDone');assert.equal(await coins(),17);
  assert.equal((await data()).gatherings.stamps.length,2);
  await ev(()=>Storage.prototype.setItem=window.saveFn);
  await tap('#gatherDone');await completed();assert.equal(await coins(),22);
  const meta=await data();
  assert.deepEqual(meta.gatherings,{stamps:['baha','karam','tusu'],paper:[0,1,2],ribbons:1});
  assert.equal(meta.routes[3],1);assert.equal(meta.house.owned[0],'indigo');assert.equal(meta.farm.stock[0],2);
  console.log('OK Tusu undo, failed storage, stamps and existing saves');
  await page.reload({waitUntil:'domcontentloaded'});await start();
  await page.setViewport({width:390,height:780,isMobile:true,hasTouch:true});
  await open('tusu');await tap('#gatherLast');await shot('portrait');
  await tap('#gatherDone');await completed();assert.equal(await coins(),22);
  await open('karam');await ev(()=>window.__appBack());await completed();
  await open('baha');await page.keyboard.press('Escape');await completed();
  assert(await ev(()=>__k.story.debug.S.mode==='walk'&&__k.story.debug.save.ch===3&&!__k.story.err));
  assert.deepEqual(errors,[]);
  console.log('OK reload, free replay, portrait, Back and Escape');
}catch(e){
  console.log(errors,await ev(()=>[window.__k?.game.mode,__k.story?.debug.S.mode,__k.story?.debug.S.label,__k.story?.debug.W.games?.active]));
  await shot('failure');throw e;
}finally{await browser.close();}
