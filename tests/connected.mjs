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
  const result=await ev(async()=>{
    const {roads,ROAD_Z}=await import('./routes.js');
    const {game,input,story}=__k,{W,S}=story.debug,{rides, routes}=W,p=game.p;
    const reports=[];
    const startCoins=W.farm.balance();
    const stop=label=>{
      input.x=input.y=0;
      rides.action(p.pos).go();
      const task=routes.action();
      if(task?.label!==label)throw Error('Missing '+label+' at '+p.pos.toArray());
      task.go();
      rides.action(p.pos).go();
    };
    for(const v of rides.fleet){
      // Start the vehicle at the edge of the home village. From here only
      // throttle and steering move it. No direct village travel calls.
      v.mesh.position.set(-7,0,-33);p.pos.copy(v.mesh.position);
      v.mesh.rotation.y=Math.PI;
      rides.action(p.pos).go();
      const run=(path,goal)=>{
        const prev=p.pos.clone();
        let frames=0;
        for(const [x,z] of path){
          while(Math.hypot(p.pos.x-x,p.pos.z-z)>1){
            const a=Math.atan2(x-p.pos.x,z-p.pos.z)-p.yaw;
            const turn=Math.atan2(Math.sin(a),Math.cos(a));
            input.x=Math.max(-1,Math.min(1,-turn*12));
            input.y=Math.abs(turn)>.6?0:-.48;
            prev.copy(p.pos);
            rides.drive(.05,true);routes.follow();
            if(p.pos.distanceTo(prev)>.66 || rides.current!==v || p.pos.distanceTo(v.mesh.position)>.001)
              throw Error('Discontinuous ride');
            if(++frames>7500)throw Error('Blocked at '+p.pos.toArray()+' heading to '+[x,z]+' in '+story.area());
          }
        }
        if(story.area()!==goal)throw Error('Expected '+goal+' at '+p.pos.toArray());
        reports.push([v.motor,goal,frames]);
        v.speed=0;
      };
      const [home,river,hill]=roads,reverse=a=>[...a].reverse();
      run([...home,...river,[0,river.at(-1)[1]-13]],3);
      if(!v.motor)stop('COLLECT');
      run([...reverse(river),...hill,[0,hill.at(-1)[1]-13]],4);
      if(!v.motor){
        stop('DELIVER');
        if(W.farm.balance()!==startCoins+6)throw Error('Delivery reward missing');
      }
      run([...reverse(hill),...reverse(home)],1);
      input.x=input.y=0;
      rides.action(p.pos).go();
      v.mesh.position.set(0,0,0);
    }
    // Beside the bridge the river stops you at its bank, on the bridge its rails keep you on the planks, and there is
    // no jump between the two.
    for(const side of [-1,1])for(const dir of [-1,1])for(const off of [2.4,5.9]){
      p.pos.set(72+side*off,0,ROAD_Z-15-dir*19);
      for(let i=0;i<190;i++){
        const before=p.pos.clone();
        p.pos.z+=dir*.2;
        story.debug.collide(p.pos);
        routes.follow();
        if(p.pos.distanceTo(before)>.25 || !routes.onRoad())throw Error('Discontinuity at the river');
        if(off<3 && Math.abs(p.pos.z-ROAD_Z+15)<8 && Math.abs(p.pos.x-72)>2.96)throw Error('Walked through bridge rail');
      }
      const crossed=dir*(p.pos.z-ROAD_Z+15)>0;
      if(crossed!==(off<3))throw Error(off<3?'Stuck on the bridge':'Walked through the river');
    }
    return reports;
  });
  assert.equal(result.length,6);
  console.log('Continuous trips',result);
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
