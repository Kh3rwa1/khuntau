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
  await page.goto('http://127.0.0.1:8791/?debug&q=low&bench',{waitUntil:'domcontentloaded'});
  await wait(()=>document.getElementById('deviceReport'));
  await page.evaluate(()=>document.getElementById('quickBtn').click());
  await wait(()=>document.getElementById('deviceReport').textContent.includes('/3600'));
  const report=await page.evaluate(()=>{
    document.getElementById('deviceReport').click();
    const text=document.querySelector('#fpsReport pre').textContent;
    if(!window.__appBack()||document.getElementById('fpsReport').open)throw Error('Back');
    return JSON.parse(text);
  });
  assert(report.ring.frames>=1&&report.ring.worst_ms>=report.ring.p95_ms&&report.village===null);
  assert(report.play_ms>0&&report.village_ms>=report.play_ms);
  assert(await page.evaluate(()=>['first','new','uday','cohort-v1','did0'].every(key=>localStorage.getItem('khuntau-'+key)===null)));
  await page.goto('http://127.0.0.1:8791/stats.html',{waitUntil:'domcontentloaded'});
  await wait(()=>document.getElementById('funnel').textContent.includes('2 / 8'));
  assert(await page.evaluate(()=>document.getElementById('funnel').textContent.includes('1 / 10')));
  assert.deepEqual(events,[]);assert.deepEqual(errors,[]);
  console.log('ok   device report, Back, no analytics, complete-day rates and share denominators');
}finally{await browser.close();}
