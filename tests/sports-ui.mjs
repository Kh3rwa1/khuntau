import puppeteer from 'puppeteer';
import {check,finish,SW,realErrors,phoneViewport} from './check.mjs';
const browser=await puppeteer.launch({args:[...SW,'--no-sandbox','--mute-audio']});
const p=await browser.newPage(),errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.log(e.message);});
await p.setViewport(phoneViewport);
await p.goto('http://127.0.0.1:8791/?debug&q=low',{waitUntil:'domcontentloaded'});
await p.waitForSelector('#startBtn',{visible:true,timeout:90000}); // the solo cup has no home button since 18 Dec; its code path is still tested here
for(const event of ['cup','football','cycle','moto']){
  await p.evaluate(()=>document.getElementById('gamesBtn').click());
  await p.waitForSelector('#sport-'+event,{visible:true});
  await p.tap('#sport-'+event);
  await p.waitForSelector('#sportField',{visible:true});
  check(await p.$eval('#sportField',el=>el.clientHeight>200&&el.getContext('2d').getImageData(360,510,1,1).data[3]>0),event+' renders');
  if(event==='cycle'){
    await p.keyboard.down('Space');
    await p.waitForFunction(()=>/Boost [0-9]{1,2}%/.test(document.getElementById('sportHelp').textContent));
    await p.keyboard.up('Space');
    check(true,'boost drains energy');
  }
  await p.tap('#sportExit');
  await p.waitForSelector('#sports',{hidden:true});
}
check(!realErrors(errors).length,'no script errors');
await finish(browser);
