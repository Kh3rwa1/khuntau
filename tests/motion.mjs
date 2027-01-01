// Sample the real skeleton between render frames, independent of GPU speed.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import { SW } from './check.mjs';
import * as T from '../public/vendor/three/build/three.module.min.js';
import { surfaceKit } from '../public/surfaces.js';

const field=surfaceKit(T), wind={windX:0,windZ:5,rain:1}, point=new T.Vector3(4,0,1);
field.tick(.05,wind,point);
field.landStep(point,1);
for (let i=0;i<20;i++) { point.x+=.2; field.tick(.05,wind,point); }
assert(field.wind.value.y>.95 && field.wind.value.z>1.4);
assert(field.track.value.z<point.x && field.track.value.z>point.x-1);
assert(field.steps.value[0].w>0 && field.steps.value[0].w<1);
point.z=-420;
field.tick(.05,wind,point);
assert.equal(field.track.value.w,-420);
field.tick(.05,wind,null);
assert(field.steps.value.every(mark=>!mark.w));
console.log('ok   wind follows weather, plants rebound and footsteps fade');

const browser=await puppeteer.launch({protocolTimeout:180000,args:[...SW,'--no-sandbox','--mute-audio']});
try {
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if (/shader error|validate_status|error: 0:|TypeError|ReferenceError/i.test(m.text())) errors.push(m.text().slice(-500));});
  await page.setViewport({width:690,height:390,isLandscape:true,isMobile:true,hasTouch:true,deviceScaleFactor:1});
  await page.evaluateOnNewDocument(()=>{
    localStorage.setItem('khuntau-story',JSON.stringify({ch:5,done:1,w:1,painted:[1,1,1],chosen:1,oiled:1,garland:1}));
  });
  await page.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.getElementById('startBtn').dataset.village==='ready' && (!window.__k || __k.drawn),{timeout:120000});
  await page.evaluate(()=>document.getElementById('startBtn').click());
  await page.waitForFunction(()=>__k.game.mode==='story' && __k.story.debug.W.water,{timeout:90000});
  // A late shopkeeper can be cloned from a model that is already posed
  // during a passenger's first ride to another village.
  assert(await page.evaluate(()=>{
    const {THREE,poseFrame}=__k, source={root:new THREE.Bone()};
    source.root.name='Neck';
    poseFrame(source,[['Neck','x',.23]]);
    const original=source.root.quaternion.clone(), copy={root:source.root.clone()};
    copy.root.quaternion.identity();
    const gesture=[['Neck','y',.42]];
    poseFrame(copy,gesture);
    const turned=copy.root.quaternion.clone();
    for(let i=0;i<10;i++)poseFrame(copy,gesture);
    if(!turned.equals(copy.root.quaternion) || !original.equals(source.root.quaternion))return false;
    poseFrame(copy,[['Neck','y',0]]);
    return Math.abs(turned.y)>.1 && copy.root.quaternion.equals(new THREE.Quaternion());
  }),'a copied character keeps independent, non-accumulating joint rotations');
  const result=await page.evaluate(()=>{
    const {story,game,player,THREE}=__k, {S,W,fish,strike,today}=story.debug;
    const joint=n=>player.root.getObjectByName(n), vec=()=>new THREE.Vector3();
    const hand=joint('FistR'), neck=joint('Neck'), dt=1/60;
    // Sample a complete stride on both sari meshes. The two coloured
    // bands must stay joined even at the extremes of knee flexion.
    for (const kind of ['woman','worker']) {
      const actor=__k.crowd.find(c=>c.kind===kind);
      const main=actor.mats.Sari.part, hem=actor.mats.SariBorder.part;
      const body=actor.body, {skinIndex,skinWeight}=body.geometry.attributes;
      const driven=new Set();
      for (let i=hem.start;i<hem.start+hem.count;i++) for(let j=0;j<4;j++) {
        if(skinWeight.getComponent(i,j)>.4)
          driven.add(body.skeleton.bones[skinIndex.getComponent(i,j)].name);
      }
      if (!driven.has('LowerLegL') || !driven.has('LowerLegR')) throw Error(kind+' hem does not follow both legs');
      // the hem's top edge and the cloth above it share their places in the rest pose
      const at=body.geometry.attributes.position, seam=[];
      for (let i=hem.start;i<hem.start+hem.count;i++) for (let j=main.start;j<main.start+main.count;j++)
        if (Math.hypot(at.getX(i)-at.getX(j),at.getY(i)-at.getY(j),at.getZ(i)-at.getZ(j))<1e-5) { seam.push([j,i]); break; }
      if (seam.length<20) throw Error(kind+' hem is not sewn on ('+seam.length+')');
      actor.play('Walk',{fade:0});
      for(let sample=0;sample<16;sample++) {
        actor.mixer.update(actor.current.getClip().duration/16);
        actor.wrap.updateMatrixWorld(true);
        for (const [f,t] of seam) {
          const fabric=body.getVertexPosition(f,vec());
          const trim=body.getVertexPosition(t,vec());
          if (!(fabric.distanceTo(trim)<.0001)) throw Error(kind+' separated hem');
        }
      }
      actor.play('Idle',{fade:0});
    }
    const step=(n=1)=>{
      for (let i=0;i<n;i++) {
        story.restorePose(); story.update(dt); player.mixer.update(dt); story.riderPose(); story.finishPose(dt);
      }
    };
    Object.assign(S,{lock:0,dlg:null,dayCard:false,inside:false,mode:'walk'});
    game.p.pos.copy(W.water.position).addScaledVector(W.fIn,3.9).setY(0);
    step();
    if (S.near?.label!=='FISH') throw Error('pond prompt '+S.near?.label);
    S.act=true; step(16);
    const before=hand.getWorldPosition(vec());
    S.tap=true; step(10);
    const cast=hand.getWorldPosition(vec());
    const error=cast.distanceTo(W.rod.position);
    const ducks=W.duckS.some(d=>d.alarm>0);
    step(38);
    const settled=hand.getWorldPosition(vec());
    fish.st='bite'; fish.t=0; step(4);
    const tense=neck.quaternion.clone();
    S.tap=true; step(10);
    const pull=hand.getWorldPosition(vec()).y-settled.y;
    const nod=tense.angleTo(neck.quaternion);
    // Same sample, no mixer tick. A second pose must be exactly reversible.
    story.restorePose();
    const q=joint('UpperArmR').quaternion.clone();
    for(let i=0;i<100;i++) { story.finishPose(dt);story.restorePose(); }
    const restored=q.equals(joint('UpperArmR').quaternion);
    document.getElementById('tapQuit').click();
    game.p.pos.copy(W.drumStand); today().drum=1;
    S.lock=0; S.dlg=null; step();
    if (S.near?.label!=='BEAT') throw Error('drum prompt '+S.near?.label);
    S.act=true;step(20);
    const tip=i=>player.sticks[i].localToWorld(vec().set(0,.4,0)).y;
    const r=tip(0),l=tip(1);
    strike('T');step(4);
    const tamak=r-tip(0),other=l-tip(1);
    step(24);
    strike('U');step(5);
    const tumdak=l-tip(1);
    return {cast:cast.distanceTo(before),error,pull,nod,restored,ducks,tamak,other,tumdak};
  });
  console.log(result);
  assert(result.cast>.12 && result.error<.001 && result.pull>.12 && result.nod>.06);
  assert(result.restored && result.ducks);
  assert(result.tamak>.24 && Math.abs(result.other)<.1 && result.tumdak>.24);
  const anatomy=await page.evaluate(()=>{
    const {story,player:a,game,THREE:T}=__k, {W,S}=story.debug;
    story.restorePose();
    const {lid}=a.body.geometry.attributes;
    // a vertex of the lower lip, and the cloth round his neck (his hair is short: it does not sway)
    const mouth=a.body.geometry.userData.mo.reduce((m,v)=>Math.abs(v[3])>Math.abs(m[3])?v:m)[0], hair=a.mats.Gamchha.part;
    const offset=lid.getX(mouth);
    a.express(.9,.8);
    const changed=Math.abs(lid.getX(mouth)-offset);
    a.express();
    let loose=0;
    for(let i=hair.start;i<hair.start+hair.count;i++) if (lid.getY(i)<=-2 && lid.getX(i)>0) loose++;
    a.play('Walk',{fade:0});
    a.current.time=.43*a.current.getClip().duration;
    a.play('Run');
    const phase=a.current.time/a.current.getClip().duration;
    a.play('Idle',{fade:0});a.mixer.update(.5);
    // Sample a raised tread on one side, then a continuous grade.
    const routes=W.routes, hip=a.root.getObjectByName('Hips').parent, foot=a.root.getObjectByName('FootR');
    const pos=()=>foot.getWorldPosition(new T.Vector3());
    const base=hip.position.clone(), rotation=foot.quaternion.clone();
    Object.assign(S,{mode:'walk',dlg:null,brace:null,jy:0,join:0,cut:null,inside:false});
    a.wrap.position.copy(game.p.pos); a.wrap.rotation.set(0,0,0);
    const x0=a.wrap.position.x,y0=a.wrap.position.y, at=pos();
    W.routes={area:4,support:x=>(x-x0)*(at.x-x0)>0?y0+.16:y0};
    story.finishPose(.016);
    const lift=pos().y-at.y;
    story.restorePose();
    W.routes.support=x=>y0+.23*(x-x0);
    story.finishPose(.016);
    const slope=rotation.angleTo(foot.quaternion);
    story.restorePose();W.routes=routes;
    return {changed,loose,phase,lift,slope,restored:hip.position.equals(base)&&foot.quaternion.equals(rotation)&&pos().distanceTo(at)<1e-6};
  });
  console.log(anatomy);
  assert(anatomy.changed>.01 && anatomy.loose>0 && Math.abs(anatomy.phase-.56)<1e-6);
  assert(anatomy.lift>.1 && anatomy.slope>.03 && anatomy.restored);
  await page.evaluate(()=>__k.story.debug.enterHouse());
  await page.waitForFunction(()=>__k.story.debug.W.cousins?.length===2,{timeout:60000});
  const shared=await page.evaluate(()=>{
    const {story,game,player}=__k, {W,S}=story.debug;
    const advance=()=>{
      story.restorePose(); story.update(.025); player.mixer.update(.025);
      story.riderPose(); story.finishPose(.025);
    };
    S.lock=0; S.dlg=null;
    game.p.pos.copy(W.inside.pitha); game.p.pos.z+=.64;
    let lo=Infinity,hi=-Infinity;
    for(let i=0;i<110;i++) {
      advance();
      lo=Math.min(lo,W.ball.position.x); hi=Math.max(hi,W.ball.position.x);
    }
    if (S.near?.label!=='EAT') throw Error('pitha prompt '+S.near?.label);
    S.act=true;
    for(let i=0;i<16;i++)advance();
    return {pass:hi-lo,portions:W.portions.count,eating:W.portions.visible&&!W.ball.visible};
  });
  console.log(shared);
  assert(shared.pass>.5 && shared.portions===3 && shared.eating);
  assert.deepEqual(errors,[]);
  console.log('ok   cast, bite, pull, duck reaction, clip restoration and independent drum strokes');
} finally { await browser.close(); }
