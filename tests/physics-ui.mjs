// Stage the approaches, then use the same controls, collisions and poses as real play.
import fs from 'node:fs';
import puppeteer from 'puppeteer';
import {check, finish, realErrors, SW} from './check.mjs';
fs.mkdirSync('tests/out',{recursive:true});
const browser=await puppeteer.launch({protocolTimeout:180000,args:[...SW,'--no-sandbox','--mute-audio']});
const page=await browser.newPage(), logs=[];
page.on('pageerror',e=>logs.push(e.message));
page.on('console',m=>{if(m.type()==='error')logs.push(m.text());});
await page.setViewport({width:780,height:390,isMobile:true,hasTouch:true,isLandscape:true});
const boot=async()=>{
  await page.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__k?.drawn && document.getElementById('startBtn').dataset.village==='ready',{timeout:90000});
};
const shot=name=>page.screenshot({path:'tests/out/physics-'+name+'.jpg',quality:83});
try {
  await page.evaluateOnNewDocument(()=>{
    localStorage.setItem('khuntau-played','1');
    localStorage.setItem('khuntau-name','Ride Test');
    localStorage.setItem('khuntau-seen-tips','1');
    localStorage.setItem('khuntau-story',JSON.stringify({ch:3,w:1,kh:1,painted:[1,1,1],chosen:1,oiled:1,garland:1}));
  });
  await boot();
  await page.evaluate(()=>document.getElementById('startBtn').click());
  await page.waitForFunction(()=>__k.game.mode==='story' && !__k.story.debug.W.routes.stub && __k.story.debug.S.lock<=0,{timeout:60000});
  check(await page.evaluate(()=>!performance.getEntriesByType('resource').some(r=>r.name.includes('/vendor/rapier/'))),'village startup does not execute the engine');
  const crash=await page.evaluate(async()=>{
    const {story,game,input,player}=__k, {W,S,snapCam}=story.debug, {p}=game;
    const rides=W.rides, [cycle,moto]=rides.fleet;
    const step=(count=1)=>{
      for(let i=0;i<count;i++){
        story.restorePose(); story.update(.05); player.mixer.update(.05); story.riderPose(); story.finishPose(.05);
      }
    };
    const put=(x,z)=>{
      p.pos.set(x,0,z); p.vel.set(0,0,0); input.x=input.y=0;
      Object.assign(S,{lock:0,dlg:null,dayCard:false,inside:false,mode:'walk'});
    };
    window.driveTest={step,put};
    put(0,-173.3);
    moto.mesh.position.copy(p.pos); moto.mesh.rotation.y=0;
    cycle.mesh.position.set(0,0,-170); cycle.mesh.rotation.y=Math.PI/2;
    rides.action(p.pos).go();
    const module=await import('/ride-physics.js');
    const ready=await module.preparePhysics();
    const night=__k.weather.night;
    __k.weather.night=1;
    rides.show(true);
    const beam=__k.scene.getObjectByName('Motorcycle headlight'),tail=__k.scene.getObjectByName('Motorcycle tail light');
    const light=beam?.visible && beam.scale.z<3.3 && tail?.visible;
    __k.weather.night=0;rides.show(true);
    const dark=!beam?.visible && !tail?.visible;
    __k.weather.night=night;
    input.y=-1; moto.speed=12;
    for(let i=0;i<10 && !cycle.down;i++)step();
    const gap=cycle.mesh.position.z-p.pos.z;
    input.y=0; step(2);
    const articulated=moto.fall?.rig?.angles.length===9 && !!cycle.down?.rig;
    const previous=player.wrap.position.clone();
    let biggest=0,landed=false;
    for(let i=0;i<36;i++){
      step();
      if(moto.fall?.t>.55 && player.wrap.position.distanceTo(p.pos)>.8)landed=true;
      biggest=Math.max(biggest,previous.distanceTo(player.wrap.position));
      previous.copy(player.wrap.position);
    }
    S.camYaw=1.3; S.lookT=1e8; snapCam();
    return {ready,gap,articulated,landed,biggest,light,dark,parked:!rides.current,
      tipped:rides.fleet.every(v=>Math.abs(v.mesh.rotation.z)>1.2 && v.down && !v.down.rig),
      clear:p.pos.distanceTo(moto.mesh.position)>.8};
  });
  console.log(crash);
  check(crash.light && crash.dark,'night lights stop short of the bicycle and go out in daylight');
  check(crash.landed && crash.biggest<.5,'the rider lands beside the frame without snapping off the saddle');
  check(crash.ready && crash.gap>=1.38 && crash.gap<1.55,'the motorcycle stops at the middle of a sideways bicycle');
  check(crash.articulated && crash.tipped && crash.parked && crash.clear,'a hard hit moves the rider, tips both frames, dismounts and frees the rigs');
  await page.waitForFunction(()=>!document.getElementById('hint').classList.contains('show'),{timeout:12000});
  await shot('bikes');
  check(await page.evaluate(()=>{
    const {step,put}=window.driveTest, {W}=__k.story.debug, rides=W.rides, v=rides.fleet[0];
    const q=v.mesh.position.clone(); rides.avoidBikes(q);
    if(q.distanceTo(v.mesh.position)<.6)return false;
    rides.action(v.mesh.position).go(); step();
    const ok=rides.current===v && !v.down && Math.abs(v.mesh.rotation.z)<.01;
    rides.action(__k.game.p.pos).go();
    put(-33,-107); step(3);
    return ok;
  }),'a fallen bicycle blocks a walker and stands up for its next rider');
  const visits=await page.evaluate(async()=>{
    const {roads}=await import('/routes.js');
    const {step}=window.driveTest, {story,game,input}=__k, {W,S,snapCam}=story.debug;
    const tap=label=>{
      step();
      if(S.label!==label)throw Error('Expected '+label+', saw '+S.label+' at '+game.p.pos.toArray());
      S.act=true; step();
    };
    tap('RIDE');
    const result=[];
    const [valley,river,hill]=roads;
    for(const path of [
      [[-32,-112],[-22,-112],...valley.slice(3),...river.slice(1)],
      [...river.slice(0,-1).reverse(),...hill.slice(1)]
    ]){
      const q=game.p.pos;
      for(const [x,z] of path){
        let frames=0;
        while(Math.hypot(q.x-x,q.z-z)>3){
          if(++frames>540)throw Error('Cart blocked at '+q.toArray()+' on the way to '+[x,z]);
          // the stick steers the team now, as on the bicycle (1 Jan): sideways toward where the next point lies
          const yaw=W.outdoors.cart.yaw, e=Math.atan2(x-q.x,z-q.z)-yaw, turn=Math.atan2(Math.sin(e),Math.cos(e));
          input.x=Math.max(-1,Math.min(1,-1.8*turn)); input.y=Math.abs(turn)>1.2?-.45:-1; step();
        }
      }
      input.x=input.y=0; step(40);
      const area=W.routes.area, pos=game.p.pos.clone();
      tap('STOP'); step(8);
      const off=!W.outdoors.active && game.p.pos.distanceTo(pos)>1;
      tap('RIDE'); step(3);
      const controls=S.label==='STOP' && document.getElementById('kickBtn').hidden;
      result.push({area,off,controls,back:W.outdoors.mode==='cart',z:pos.z});
    }
    snapCam();
    return result;
  });
  console.log(visits);
  check(visits.every((v,i)=>v.area===3+i && v.off && v.back),'drive from the farm to River and across the bridge to Hill, stopping and remounting in both villages');
  check(visits.every(v=>v.controls),'only the cart controls are offered at both stops');
  await page.waitForFunction(()=>!document.getElementById('toast').classList.contains('show'),{timeout:10000});
  await shot('cart');
  await boot();
  check(await page.evaluate(async()=>(await __k.setAnimal('redcow')).id==='redcow'),'the cow model is active');
  await page.evaluate(()=>document.getElementById('quickBtn').click());
  await page.waitForFunction(()=>__k.game.mode==='play',{timeout:60000});
  await page.evaluate(()=>{
    const g=__k.game; g.coach=null; g.p.pos.set(0,0,4); g.p.invuln=999;
    g.b.pos.set(-3,0,0); g.b.dir.set(1,0,0);
    Object.assign(g.b,{state:'charge',yaw:Math.PI/2,speed:13,dist:7,t:0,hoof:1,hitDone:false});
  });
  await page.waitForFunction(()=>__k.game.b.state==='stunned',{timeout:6000});
  check(await page.evaluate(()=>Math.abs(__k.game.b.pos.x+1.81)<.01),'the cow strikes the khunt with her head and stops on the approach side');
  await shot('post');
  const errors=realErrors(logs);
  check(!errors.length,'no page errors '+errors.slice(0,3).join(', '));
} finally { await browser.close(); }
await finish();
