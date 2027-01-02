import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import {SW} from './check.mjs';
const browser=await puppeteer.launch({protocolTimeout:180000,args:[...SW,'--no-sandbox','--mute-audio']});
try{
  const page=await browser.newPage(),errors=[],events=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:780,height:390,isLandscape:true,isMobile:true,hasTouch:true,deviceScaleFactor:1});
  await page.setRequestInterception(true);
  page.on('request',r=>{
    const {pathname}=new URL(r.url());
    if(pathname==='/api/stats')return r.respond({status:200,contentType:'application/json',body:JSON.stringify({
      days:{'2025-01-01':{'u.new':8,'u.day':12,'keep.eligible':10,'keep.sent':1},'2025-01-02':{'u.day':6,'u.back':2}}
    })});
    if(pathname==='/api/ev'||pathname==='/api/here')events.push(pathname);
    return r.continue();
  });
  const wait=fn=>page.waitForFunction(fn,{timeout:120000,polling:120});
  await page.goto('http://127.0.0.1:8791/?debug&q=low&bench&build=abc1234',{waitUntil:'domcontentloaded'});
  await wait(()=>document.getElementById('deviceReport'));
  await page.evaluate(()=>document.getElementById('quickBtn').click());
  await wait(()=>document.getElementById('deviceReport').textContent.includes('/3600'));
  const moved=await page.evaluate(async()=>{
    const {game:g}=window.__k;
    await new Promise(requestAnimationFrame);
    g.p.pos.set(0,0,6);g.p.state='free';g.p.boost=0;g.slow=0;
    g.b.pos.set(0,0,-6);g.b.state='watch';g.b.t=0;g.b.dur=10;
    const start=g.p.pos.clone();
    dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));
    // Hold one frame well past the catch-up cap to imitate a stalled driver.
    const until=performance.now()+150;
    while(performance.now()<until){}
    await new Promise(requestAnimationFrame);
    dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));
    return start.distanceTo(g.p.pos);
  });
  assert(moved>0.50 && moved<=0.541,'solo ring movement after a stall: '+moved+' m');
  const dodge=await page.evaluate(async()=>{
    await new Promise(requestAnimationFrame);
    const {game:g,input}=window.__k, {p,b}=g;
    p.pos.set(3,0,3);p.state='free';p.invuln=0;p.rollCd=0;g.slow=0;
    b.pos.set(3,0,0.25);b.dir.set(0,0,1);
    Object.assign(b,{state:'charge',speed:9,dist:6,t:0,hitDone:false});
    const lives=g.lives, until=performance.now()+150;
    while(performance.now()<until){}
    await new Promise(requestAnimationFrame);
    const gap=p.pos.distanceTo(b.pos);
    input.roll=true;
    await new Promise(requestAnimationFrame);
    return {gap,rolled:p.state==='roll',safe:g.lives===lives};
  });
  assert(dodge.gap>2.05 && dodge.gap<2.6 && dodge.rolled && dodge.safe,
    'a stalled frame still leaves time to roll before contact: '+JSON.stringify(dodge));
  const report=await page.evaluate(()=>{
    document.getElementById('deviceReport').click();
    const pre=document.querySelector('#fpsReport pre'),select=document.querySelector('#testFriction');
    if(JSON.parse(pre.textContent).feedback!==null)throw Error('An unanswered question must stay blank');
    for(const [key,value] of Object.entries({device:'desktop',neighbours:'unclear',review:'wording',help:'solo',again:'maybe'})){
      if(JSON.parse(pre.textContent)[key]!==null)throw Error('Unexpected default answer');
      const menu=document.getElementById('test-'+key);
      menu.value=value;menu.dispatchEvent(new Event('change'));
      if(JSON.parse(pre.textContent)[key]!==value)throw Error('Missing '+key);
    }
    select.value='camera';select.dispatchEvent(new Event('change'));
    const text=pre.textContent;
    if(JSON.parse(text).feedback!=='camera')throw Error('Missing local feedback');
    if(!window.__appBack()||document.getElementById('fpsReport').open)throw Error('Back');
    return JSON.parse(text);
  });
  assert(report.ring.frames>=1&&report.ring.worst_ms>=report.ring.p95_ms&&report.village===null);
  assert(report.play_ms>0&&report.village_ms>=report.play_ms);
  assert.equal(report.build,'abc1234');
  assert(report.frame_ms>=report.tap_ms && report.tap_ms>=report.play_ms);
  assert.equal(report.tap_to_frame_ms,report.frame_ms-report.tap_ms);
  assert(await page.evaluate(()=>['first','new','uday','cohort-v1','did0'].every(key=>localStorage.getItem('khuntau-'+key)===null)));
  await page.goto('http://127.0.0.1:8791/stats.html',{waitUntil:'domcontentloaded'});
  await wait(()=>document.getElementById('funnel').textContent.includes('2 / 8'));
  assert(await page.evaluate(()=>document.getElementById('funnel').textContent.includes('1 / 10')));
  assert.equal(await page.$$eval('#daily td',cells=>cells.length),7);
  assert(await page.evaluate(()=>document.querySelector('#retention').textContent.includes('Unknown')));
  assert.deepEqual(events,[]);assert.deepEqual(errors,[]);
  console.log('ok   device report, Back, no analytics, complete-day rates and share denominators');
}finally{await browser.close();}
