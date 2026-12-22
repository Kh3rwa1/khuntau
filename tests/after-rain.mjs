import assert from 'node:assert/strict';
import {sceneFor,choosePage,checkpoint} from '../public/after-rain.js';
import puppeteer from 'puppeteer';
import fs from 'node:fs';
import {SW} from './check.mjs';
const outcomes=new Set();
for(const friend of [0,1])for(const boards of [0,1]){
  const C={meta:{family:{kept:1}},saveMeta:()=>true};
  const scenes=[];
  for(let i=0;i<9;i++){
    const before=checkpoint(C.meta.afterRain),choice=!i?friend:i===5?boards:0;
    scenes.push(sceneFor(before).index);
    assert(!choosePage({...C,saveMeta:()=>false},before,choice));
    assert.deepEqual(checkpoint(C.meta.afterRain),before);
    assert(choosePage(C,before,choice));
    assert(!choosePage(C,before,choice));
    C.meta=JSON.parse(JSON.stringify(C.meta));
  }
  assert.deepEqual(scenes.slice(6,8),boards?[6,7]:[7,6]);
  assert.equal(C.meta.family.kept,1);
  outcomes.add(sceneFor(C.meta.afterRain).ending);
}
assert.equal(outcomes.size,4);assert.equal(checkpoint({step:7}).step,0);
console.log('ok   four story endings, both rebuild orders, malformed saves, failed writes and replay');

fs.mkdirSync('tests/out',{recursive:true});
const browser=await puppeteer.launch({protocolTimeout:180000,args:[...SW,'--no-sandbox','--mute-audio']});
try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/TypeError|ReferenceError|Shader Error/.test(m.text()))errors.push(m.text());});
  await page.setViewport({width:780,height:390,isMobile:true,isLandscape:true,hasTouch:true,deviceScaleFactor:1});
  await page.evaluateOnNewDocument(()=>{
    localStorage.setItem('khuntau-seen-tips','1');
    localStorage.setItem('khuntau-story',JSON.stringify({ch:3,w:1,kh:1,painted:[1,1,1],chosen:1,oiled:1,garland:1}));
  });
  const wait=f=>page.waitForFunction(f,{timeout:120000,polling:100});
  await page.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
  await wait(()=>document.getElementById('startBtn').dataset.village==='ready');
  await page.tap('#startBtn');
  await wait(()=>__k.game.mode==='story' && __k.story.debug.W.errands?.rain && __k.story.debug.S.lock<=0);
  await page.evaluate(()=>{
    const {S,W}=__k.story.debug;S.dlg=null;document.getElementById('dlg').hidden=true;
    for(const id of ['pauseBtn','dirBtn','neighbourBook','showFamily'])document.getElementById(id).click();
    document.querySelector('#rainCard button').click();
  });
  await wait(()=>__k.story.debug.W.errands.rain.target());
  for(let i=0;i<9;i++){
    await page.evaluate(i=>{
      const {story,game}=__k,{W,S,snapCam,collide}=story.debug;
      game.p.pos.copy(W.errands.rain.target().pos);
      game.p.pos.z+=.42;
      collide(game.p.pos);snapCam();
      S.act=true;story.update(.05);
      if(!S.dlg?.options.length)throw Error(i+' got '+S.label);
    },i);
    if([0,3,5].includes(i))await page.screenshot({path:'tests/out/after-rain-'+i+'.jpg'});
    if(i===0)await page.tap('#dlgChoices button:last-child');
    else await page.evaluate(()=>document.querySelector('#dlgChoices button').click());
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('khuntau-meta')).afterRain?.step),i+1);
  }
  assert.equal(await page.evaluate(()=>__k.story.debug.S.dlg.lines[0][1]),sceneFor({step:9,friend:1,boards:0}).ending);
  assert.deepEqual(errors,[]);
  console.log('ok   family journal to rescue, repairs and ending via live dialogues');
}finally{await browser.close();}
