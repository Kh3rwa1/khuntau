// Real village actions, one low-tier phone, one shared wallet.
import puppeteer from 'puppeteer';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { SW, phoneViewport } from './check.mjs';
const TAB = id => { const p = document.getElementById(id)?.closest('#farmPanel .page[hidden]'); if (p) document.querySelectorAll('#farmPanel .ptabs button')[[...p.parentElement.querySelectorAll('.page')].indexOf(p)].click(); }; // the farm and the market show one page at a time: open the one this button is on
fs.mkdirSync('tests/out', { recursive: true });
const browser = await puppeteer.launch({ protocolTimeout: 180000, args: [...SW, '--no-sandbox', '--mute-audio'] });
const page = await browser.newPage(), errors = [];
try {
  page.on('pageerror', e => errors.push(e.message));
  await page.emulate({ viewport: {...phoneViewport,width:780,height:390,isLandscape:true}, userAgent: 'Mozilla/5.0 (Linux; Android 13) Mobile' });
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('khuntau-seen-tips', '1');
    localStorage.setItem('khuntau-meta', JSON.stringify({farm:{stock:[2,0,0]}}));
    localStorage.setItem('khuntau-story', JSON.stringify({ ch: 3, w: 1, kh: 1, painted: [1,1,1], chosen: 1, oiled: 1, garland: 1 }));
  });
  const ev = (fn, ...args) => page.evaluate(fn, ...args);
  const wait = (fn, ...args) => page.waitForFunction(fn, { timeout: 90000 }, ...args);
  const shot = name => page.screenshot({ path: 'tests/out/supper-' + name + '.jpg', quality: 84 });
  const saved = () => ev(() => JSON.parse(localStorage.getItem('khuntau-meta')));
  const press = async label => {
    await wait(l => __k.story.debug.S.near?.label === l, label);
    await page.tap('#actBtn');
  };
  await page.goto('http://127.0.0.1:8791/?debug&q=low', { waitUntil: 'domcontentloaded' });
  await wait(() => document.getElementById('startBtn').dataset.village === 'ready' && (!window.__k || __k.drawn));
  await ev(() => document.getElementById('startBtn').click());
  await wait(() => __k.game.mode === 'story' && __k.story.debug.W.errands && __k.life);
  await ev(()=>{
    window.d=__k.story.debug;
    d.S.dlg=null;document.getElementById('dlg').hidden=true;
    __k.game.p.pos.set(3,0,6);__k.game.p.yaw=Math.PI/2;
  });
  await wait(()=>!document.getElementById('kickBtn').hidden && __k.crowd.some(c=>c.rtRec?.i===2));
  await page.tap('#kickBtn');
  await wait(()=>d.W.kickabout.state.area===1);
  const pass=await ev(()=>{
    const actor=__k.crowd.find(c=>c.rtRec?.i===2), old=actor.rtRec;
    const {rt,wrap}=actor,pos=wrap.position.clone(), visible=wrap.visible;
    const play=d.W.kickabout, kit=play.state;
    actor.rt=true;actor.rtRec={i:2,st:'go',load:'grain'};
    wrap.visible=true;wrap.position.set(-1,0,6);
    kit.b.set(1,.19,6);kit.v.set(-7,0,0);
    for(let i=0;i<15;i++)play.update(.02,true);
    const busy=kit.passes===0 && kit.v.x>0;
    actor.rtRec.load=null;
    kit.b.set(1,.19,6);kit.v.set(-7,0,0);
    for(let i=0;i<11;i++)play.update(.02,true);
    const early=!!JSON.parse(localStorage.getItem('khuntau-meta')).suppers;
    for(let i=0;i<30;i++)play.update(.02,true);
    const passes=kit.passes;
    actor.rt=rt;actor.rtRec=old;wrap.position.copy(pos);wrap.visible=visible;
    // Isolate the moving obstacles in the same open stretch of the square.
    const bike=d.W.rides.fleet[0], at=bike.mesh.position.clone(), yaw=bike.mesh.rotation.y;
    bike.mesh.position.set(0,0,6);bike.mesh.rotation.y=0;
    const shoot=()=>{
      kit.b.set(1,.19,6);kit.v.set(-7,0,0);
      for(let i=0;i<7;i++)play.update(.02,true);
      return kit.v.x>0;
    };
    if(!shoot())throw Error('Bicycle frame failed to rebound the ball');
    bike.mesh.position.copy(at);bike.mesh.rotation.y=yaw;
    const bodies=d.W.outdoors.cartBodies;
    d.W.outdoors.cartBodies=visit=>visit(-1,6,1.12);
    if(!shoot())throw Error('Cart failed to rebound the ball');
    d.W.outdoors.cartBodies=bodies;
    kit.goal={x:0,z:4.4,nx:1,nz:0};
    if(!shoot() || kit.goals!==0)throw Error('Post contact must not score');
    kit.goal=null;
    const court=d.W.court, pot=court.state.pots[1];
    kit.b.set(pot.x+.3,.19,pot.z);kit.v.set(-6,0,0);
    court.football(kit.b,kit.v,pot.x+.53,pot.z);
    if(court.state.down!==2 || kit.v.x<=0)throw Error('Struck pot should fall');
    court.update(.1,true,true);
    court.action(pot).go();
    if(court.state.down)throw Error('The player can stand the pot up again');
    play.reset();
    return {busy,early,passes};
  });
  assert.deepEqual(pass,{busy:true,early:false,passes:1});
  assert((await saved()).suppers.guests[2].played);
  console.log('ok   a busy carrier deflects the ball, a free neighbour remembers a completed return pass');
  await page.tap('#pauseBtn');await page.tap('#dirBtn');await page.tap('#neighbourBook');
  await wait(()=>document.getElementById('friendBook')?.open);
  await page.tap('#showPeople');
  const invite=await ev(()=>{
    const row=document.querySelector('[data-walker="2"]');
    const b=[...row.querySelectorAll('button')].find(b=>b.innerText==='Invite for supper');
    if(!b)return row.innerText;
    b.scrollIntoView({block:'center'});b.id='testInvite';
    return true;
  });
  assert.equal(invite,true);
  await shot('book');
  await page.tap('#testInvite');
  await wait(()=>!__k.game.menuOpen);
  assert.equal((await saved()).suppers.guest,2);
  console.log('ok   invitation saved');
  await ev(()=>d.enterHouse());
  await wait(()=>d.S.inside && d.W.errands.suppers.guest);
  await ev(()=>{
    const p=__k.game.p.pos;
    p.copy(d.W.inside.pitha);p.z+=.78;p.x-=.16;
    d.S.camYaw=0;d.snapCam();
  });
  console.log('ok   guest arrived');
  await press('SUPPER');
  await wait(()=>!!d.S.dlg);
  assert.equal(await ev(()=>document.querySelectorAll('#dlgChoices button').length),2);
  await ev(()=>{
    const choice=document.querySelector('#dlgChoices button:last-child');
    choice.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));
  });
  assert.equal((await saved()).suppers.guest,2,'the tap opening a choice must not also spend produce');
  await shot('choice');
  assert(await ev(()=>d.S.dlg.speaker===d.W.errands.suppers.guest));
  await page.tap('#dlgChoices button:last-child');
  await wait(()=>d.W.portions?.count===4);
  assert(await ev(()=>!document.querySelector('#pop.show') &&
    document.getElementById('hint').getBoundingClientRect().bottom<innerHeight/3));
  await shot('meal');
  const m=await saved();
  assert.equal(m.suppers.points,2);
  assert.equal(m.suppers.guests[2].visits,1);
  assert.equal(m.farm.stock[0],1);
  assert.equal(m.suppers.guest,null);
  console.log('ok   invited from the book, shared a favourite and joined the family animation');
  await ev(()=>d.leaveHouse());
  await wait(()=>!d.S.inside && !d.W.errands.suppers.guest);
  assert(await ev(()=>!document.querySelector('#hint.at-supper')));
  await ev(()=>__k.game.p.pos.copy(d.W.farm.sites[1]));
  await press('TRADE');
  await wait(()=>document.getElementById('supperSell'));
  await page.evaluate(TAB,'supperSell');
  await ev(()=>document.getElementById('supperSell').scrollIntoView({block:'center'}));
  await shot('market');
  await page.tap('#supperSell');
  await wait(()=>document.getElementById('supperSell').disabled);
  const next=await saved();
  assert.equal(next.farm.coins,m.farm.coins+5);
  assert.equal(next.farm.stock[0],0);
  assert.deepEqual(errors,[]);
  console.log('ok   sold a single supper order at the market');

  // Reopen the guest's book on the next farm day. Only this page's
  // clock changes. The meal and football history came from real actions.
  const plan=await ev(()=>{
    const guest=__k.crowd.find(c=>c.rtRec?.i===2);
    const r=guest.rtRec, friends=d.W.errands.friends;
    friends.people.conversation(r).finish();
    const realNow=Date.now, now=Date.now();
    try {
      Date.now=()=>now+86400000;
      if(document.getElementById('farmPanel').open)window.__appBack();
      const active=guest.rt, shown=guest.wrap.visible, st=r.st;
      guest.rt=guest.wrap.visible=true;
      r.st='do';
      document.getElementById('showPeople').click();
      guest.rt=active;guest.wrap.visible=shown;r.st=st;
      const row=document.querySelector('[data-walker="2"]');
      row.scrollIntoView({block:'center'});
      return row.innerText;
    } finally { Date.now=realNow; }
  });
  assert.match(plan,/show you a trick by the ring/);
  assert.match(plan,/Meet by the ring/);
  await shot('return-trip');
  assert.deepEqual(errors,[]);
  console.log('ok   next-day invitation in the guest’s book');
} catch(e){
  console.log(errors,await page.evaluate(()=>window.d && ({inside:d.S.inside,label:d.S.near?.label,guest:!!d.W.errands.suppers.guest})));
  await page.screenshot({path:'tests/out/supper-failure.jpg'});
  throw e;
} finally { await browser.close(); }
