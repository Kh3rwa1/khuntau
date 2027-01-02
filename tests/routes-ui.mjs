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
const ready=id=>wait(id=>__k.game.mode==='story'&&__k.story.area()===id&&__k.story.debug.S.lock<=0&&__k.story.debug.W.routes.built,id);
// What the village the player stands in is made of: its meshes, how many of them are people (skinned character models),
// and how many materials it has that the home village does not use.
const made=()=>ev(()=>{
  const root=__k.scene.children.find(o=>o.name===[0,0,0,'River village','Hill village'][__k.story.area()]);
  const here=new Set(),home=new Set();let meshes=0,people=0,tris=0;
  __k.scene.traverse(o=>{
    if(!o.isMesh)return;
    let inside=false;for(let p=o;p;p=p.parent)if(p===root)inside=true;
    (inside?here:home).add(o.material);
    if(inside){meshes++;if(o.isSkinnedMesh)people++;else tris+=(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);}
  });
  return {meshes,people,tris:Math.round(tris),own:[...here].filter(m=>!home.has(m)).length,river:[...here].includes(root.getObjectByName('river')?.material),steps:__k.story.debug.W.routes.steps};
});
const frames=n=>ev(async n=>{for(let i=0;i<n;i++)await new Promise(requestAnimationFrame);},n);
async function start(){
  await wait(()=>document.getElementById('startBtn').dataset.village==='ready' && (!window.__k || __k.drawn));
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
async function watchKeeper(){
  const result=await ev(()=>{
    const {game,story}=__k, r=story.debug.W.routes, p=game.p.pos, old=p.clone();
    const shift=r.stall, a=shift.keeper, w=a.wrap;
    p.copy(r.gate);
    let min=2,max=-2,work=0,slip=0;
    for(let i=0;i<400;i++){
      const x=w.position.x;
      r.update(.05);
      min=Math.min(min,w.position.x); max=Math.max(max,w.position.x);
      work=Math.max(work,shift.reach);
      if(x!==w.position.x && (a.curName!=='Walk' || Math.abs(x-w.position.x)>.045))slip++;
    }
    p.copy(r.counter);
    r.update(.05);
    const greeted=shift.near && shift.welcome>0 && a.curName==='Idle';
    const at=w.position.clone();
    for(let i=0;i<90;i++)r.update(.05);
    const ready=shift.near && !shift.welcome && !shift.reach && w.position.equals(at);
    p.copy(old);
    r.update(.05);
    return {min,max,work,slip,greeted,ready,behind:at.z<-3.2,reset:!shift.near};
  });
  assert(result.min>=-1.11 && result.max<=1.11 && result.max-result.min>1.8 && result.work>.9 &&
    !result.slip && result.greeted && result.ready && result.behind && result.reset,JSON.stringify(result));
  console.log('OK an attendant checks both ends of the counter, greets once and waits to serve');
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
  // 2 Jan: the river and the leopard have shaders of their own. They must be built ahead (prepare() in index.html), never in the picture that first shows them: that stops a phone for a moment
await page.evaluateOnNewDocument(() => { window.__late = []; window.__early = []; Error.stackTraceLimit = 60; const P = WebGL2RenderingContext.prototype, link = P.linkProgram, src = P.shaderSource; P.shaderSource = function (s, t) { s.t_ = t; return src.call(this, s, t); };
    P.linkProgram = function (q) { const a = (this.getAttachedShaders(q) || []).map(s => s.t_ || '').join(''), n = a.includes('vWay') ? 'river' : a.includes('vFleck') ? 'leopard' : ''; if (n) (/compileAsync|warmDraw/.test(new Error().stack) ? window.__early : window.__late).push(n); return link.call(this, q); }; });
  await page.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
  await start();
  await wait(()=>__k.crowd.length>0&&__k.murals);   // the villagers' models and the wall paintings are in: the other villages use both
  await visit(3);await shot('river');await watchKeeper();
  {
    const v=await made();
    assert(v.own===1&&v.river,'only the river has a material the home village does not use ('+v.own+')');
    assert.deepEqual(await ev(()=>[window.__early,window.__late]),[['river'],[]],'and its shader was built before it was seen');
    assert.equal(v.people,1,'one villager at the stall, a real character model');
    assert(v.meshes>=10&&v.meshes<=16,'merged by material: '+v.meshes+' meshes');
    assert(v.tris>15000&&v.tris<70000,v.tris+' triangles');
    assert(v.steps.length>8,'built in steps: '+v.steps);
    console.log('OK River village: '+v.meshes+' meshes in the home village\'s materials, '+v.tris+' triangles, built in '+v.steps.length+' steps (ms: '+v.steps+')');
  }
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
  // Walk at the water with a held key, straight north and then into the bend: the bank stops you both times.
  for(const [x,z,yaw] of [[3.2,-6.5,0],[-7,-5.5,Math.PI/4]]){   // looking north; looking north-west into the bend
    await ev((x,z,yaw)=>{const d=__k.story.debug;__k.game.p.pos.set(x,0,d.W.routes.gate.z-12+z);d.S.camYaw=yaw;d.snapCam();},x,z,yaw);
    await page.keyboard.down('w');
    try{
      await wait((x,z)=>{const p=__k.game.p.pos,g=__k.story.debug.W.routes.gate;return Math.hypot(p.x-x,p.z-g.z+12-z)>1.5;},x,z);
      // The first poll may read the same render twice. Keep walking until three distinct frames agree.
      await ev(()=>{const p=__k.game.p.pos;window.bankStep={x:p.x,z:p.z,still:0,frame:__k.renderer.info.render.frame};});
      await wait(()=>{
        const s=window.bankStep, p=__k.game.p.pos, frame=__k.renderer.info.render.frame;
        if(frame===s.frame)return false;
        s.still=Math.hypot(p.x-s.x,p.z-s.z)<.002?s.still+1:0;
        s.frame=frame;s.x=p.x;s.z=p.z;
        return s.still>=3;
      });
    }finally{await page.keyboard.up('w');}
    const [px,pz]=await ev(()=>{const p=__k.game.p.pos;return [p.x,p.z-__k.story.debug.W.routes.gate.z+12];});
    const edge=px<-5.6&&pz<-.4?Math.hypot(px+5.6,pz+.4):-.4-pz;
    assert(edge>7.6&&edge<8.45,'stopped at the bank, '+edge.toFixed(2)+' m from the middle of the bend (the water starts at 9)');
  }
  console.log('OK the river bank stops a walking player, straight on and round the bend');
  await approach('TRAVEL');await tap('#actBtn');await ready(4);await shot('hill');await watchKeeper();
  {
    const v=await made();
    assert.equal(v.own,1,'the Hill village has one material of its own (the walls of the houses up on the steps)');
    assert.equal(v.people,1);assert(v.meshes>=10&&v.meshes<=16,'merged by material: '+v.meshes+' meshes');
    assert(v.tris>15000&&v.tris<80000,v.tris+' triangles');
    console.log('OK Hill village: '+v.meshes+' meshes, '+v.tris+' triangles, built in '+v.steps.length+' steps (ms: '+v.steps+')');
  }
  console.log('OK river to hill through the gate with clay pots');
  await approach('DELIVER');
  await ev(()=>{window.saveFn=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('full')};});
  await tap('#actBtn');await wait(()=>!__k.story.debug.S.act);
  assert.equal(await coins(),7);
  assert.equal(await ev(()=>__k.story.debug.W.routes.stall.exchange),0,'failed sale has no handover');
  await ev(()=>Storage.prototype.setItem=window.saveFn);
  await tap('#actBtn');await wait(()=>__k.story.debug.S.label==='COLLECT');
  assert.equal(await coins(),13);
  assert(await ev(()=>__k.story.debug.W.routes.stall.exchange>0),'attendant responds to the completed sale');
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
  // Ten round trips home, river, hill: every village is built once and reused, so nothing may pile up on the GPU.
  const held=()=>ev(()=>({...__k.renderer.info.memory,programs:__k.renderer.info.programs.length,scene:__k.scene.children.length}));
  const trip=async id=>{await ev(id=>__k.story.debug.W.routes.travel(id),id);await ready(id);await frames(4);};
  const before=await held();
  for(let i=0;i<10;i++)for(const id of [3,4,1])await trip(id);
  assert.deepEqual(await held(),before);
  assert.deepEqual(errors,[]);
  console.log('OK ten round trips: '+JSON.stringify(before)+' before and after');
} catch(e){
  console.log(errors,await ev(()=>[window.__k?.game.mode,__k.story?.area(),__k.story?.debug.S.label,__k.story?.debug.S.lock]));
  await shot('failure');throw e;
} finally{await browser.close();}
